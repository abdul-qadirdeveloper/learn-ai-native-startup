# SPEC.md — Bank Reconciliation Matcher

## 1. Function Signature & Input
```text
matchBankLines(bankLines, transactions) -> results
```
* **Ordering Guarantee:** `results` is returned in the **exact same order** as `bankLines` (1 result object per input bank line). If `bankLines` is empty, return `[]`.
* **No Input Mutation:** Neither `bankLines` nor `transactions` is mutated in place.

### Input Shapes
* **`bankLines` (list of bank statement entries):**
  * `bank_line_id` (string, unique row ID)
  * `date` (string `YYYY-MM-DD`, posting date on statement)
  * `amount_paisa` (exact signed integer in paisa: e.g., `+4500000` for `+PKR 45,000.00`, `-12000000` for `-PKR 120,000.00`)
  * `currency` (string, e.g., `"PKR"`, `"pkr"`, `"USD"`)
  * `description` (string, raw bank narration/memo text)
  * `reference` (optional string or `null` — cheque number, IBFT/Raast ID, or deposit slip number)

* **`transactions` (list of recorded Ledger Desk entries):**
  * `tx_id` (string, unique ledger entry ID)
  * `date` (string `YYYY-MM-DD`, date recorded by shop owner)
  * `amount_paisa` (exact signed integer in paisa: positive for money in, negative for money out)
  * `currency` (string, business base currency: `"PKR"`)
  * `party_name` (string, customer or supplier name)
  * `reference` (optional string or `null` — invoice number, cheque number, or transfer ID)
  * `status` (string: `"unreconciled"` or `"reconciled"`)

---

## 2. Output
For every item in `bankLines` (in input order), return one object:

* **`MATCH`:** Confident 1-to-1 match. Returns `{ bank_line_id, status: "MATCH", tx_id, reason }`.
* **`NO_MATCH`:** Nothing in the unreconciled ledger meets any match or near-match trigger. Returns `{ bank_line_id, status: "NO_MATCH", reason }`.
* **`NEEDS_HUMAN`:** Ambiguous, conflicting, or partial signals where guessing could corrupt the books. Returns `{ bank_line_id, status: "NEEDS_HUMAN", candidate_tx_ids, reason }`, where `candidate_tx_ids` are listed in the exact order those transactions appear in `transactions` (with no duplicates).

---

## 3. Rules (Exact Precedence & Testable Definitions)

### Pre-Processing & Helpers
* **Ignore Reconciled Entries:** Only transactions with `status == "unreconciled"` are ever checked. `reconciled` entries are completely invisible to the matcher.
* **Reference Normalization:** For a non-empty string:
  1. Trim leading/trailing whitespace and lowercase the string.
  2. Strip common prefixes **only at the start** of the string (`cheque`, `chq`, `ibft`, `ref`, followed by optional spaces, `-`, `_`, `:` or immediately followed by a digit). Example: `"CHQ-8841"`, `"chq 8841"`, and `"8841"` all normalize to `"8841"`, while `"REFUND-12"` stays `"refund12"` (not `"und12"`).
  3. Strip remaining spaces, hyphens (`-`), and underscores (`_`). If empty (or `null`), treat as no reference.
* **Date Window Definition:** `abs(bank_date - ledger_date) <= 3 calendar days` (inclusive—0, 1, 2, or 3 days apart in *either* direction counts as within the window).
* **Order-Independent Conflict Check (Global Pass):** After determining each bank line's winning candidate match (via Rules 1–5 below), check across the entire batch: if **two or more bank lines** select the **same single `tx_id`** as their winning candidate, do not let row order pick a winner—convert **all competing bank lines** to **`NEEDS_HUMAN`** (`"competing_bank_lines"`).

### Decision Order (Evaluated Top to Bottom per Bank Line)
1. **Hard Gate — Non-PKR Currency (Case-Insensitive):** Normalize currency via `currency.trim().toUpperCase()`. If normalized currency `!= "PKR"`, immediately return **`NEEDS_HUMAN`** (`candidate_tx_ids: []`, `"non_pkr_currency"`).
2. **Tier 1 Match — Exact Amount + Matching Normalized Reference (Strongest Signal):** Find all unreconciled transactions where `amount_paisa` is identical AND both sides have a non-empty normalized `reference` that matches (regardless of date gap).
   * If **exactly 1** transaction qualifies → select it as candidate **`MATCH`** (`"exact_amount_and_ref"`). **Note:** A Tier 1 reference match beats any Tier 2 date-window-only candidates.
   * If **2 or more** transactions qualify → return **`NEEDS_HUMAN`** (`"multiple_candidates"`).
3. **Conflicting References Guard:** If both the bank line and an unreconciled transaction have non-empty normalized references that **do not match**, AND they have the **exact same `amount_paisa`** within **±3 calendar days**, never auto-match—flag as **`NEEDS_HUMAN`** (`"conflicting_references"`). *(Transactions with different amounts do not trigger this rule.)*
4. **Tier 2 Match — Exact Amount + Date Window (Missing Reference):** Only if Rule 2 found 0 matches and Rule 3 did not trigger: find all unreconciled transactions where at least one side has no reference, `amount_paisa` is identical, and dates are within **±3 calendar days inclusive**.
   * If **exactly 1** transaction qualifies → select it as candidate **`MATCH`** (`"exact_amount_and_date_window"`).
   * If **2 or more** transactions qualify → return **`NEEDS_HUMAN`** (`"multiple_candidates"`).
5. **Measurable `NEEDS_HUMAN` Triggers (When No `MATCH` Exists):** Return **`NEEDS_HUMAN`** (instead of `NO_MATCH`) *only* if at least one unreconciled transaction with the **same sign** (`+` or `-`) satisfies any of these exact conditions:
   * **Same Reference, Different Amount:** Normalized non-empty `reference` matches, but `amount_paisa` differs (`"ref_match_amount_mismatch"`).
   * **Same Amount, Outside Date Window:** `amount_paisa` is identical, no conflicting reference, but date gap is **> 3 days** (`"amount_match_outside_window"`).
   * **Near Amount Within Date Window (Directional Fee Deduction Tolerance):** Within **±3 calendar days**, no conflicting reference, and the difference is strictly in the **fee's direction** (`bank_amount_paisa < ledger_amount_paisa` for both money in and money out—i.e., slightly less received on positive receipts, or slightly more deducted on negative payments; overpayments received like `+50,150` vs `+50,000` do **not** trigger this), with `abs(bank_amount - ledger_amount)` within **PKR 500 (`50000` paisa) or 2% of the ledger amount (whichever is smaller)** (`"possible_bank_fee_deduction"`).
   * **Exact Two-Transaction Split Sum (All Pairs, No Conflicting References):** Within **±3 calendar days**, collect **all** pairs of unreconciled transactions `(tx_a, tx_b)` where neither transaction has a conflicting normalized reference with the bank line, both share the **exact same `party_name`** (case-insensitive), and `tx_a.amount_paisa + tx_b.amount_paisa === bank_line.amount_paisa`. If at least one valid pair exists, return **`NEEDS_HUMAN`** (`"possible_two_invoice_split"`) with `candidate_tx_ids` containing **every transaction that belongs to at least one valid pair**, listed in input order with no duplicates.
6. **Default Fallback:** If none of Rules 1–5 apply, return **`NO_MATCH`** (`"no_candidate_found"`).

---

## 4. Test Cases (`matchBankLines(bankLines, transactions)`)

* **Case 1: Clean standard transfer (Happy Path)**
  * *Input:* `BL-1` (`+4500000`, `2026-05-12`, no ref); `TX-1` (`+4500000`, `2026-05-10`, no ref).
  * *Expected Result:* `MATCH` (`TX-1`, `"exact_amount_and_date_window"`).

* **Case 2: Late-presented supplier cheque + start-only prefix normalization**
  * *Input:* `BL-2` (`-12000000`, `2026-05-20`, ref `"CHQ-8841"`); `TX-2` (`-12000000`, `2026-05-05`, ref `"chq 8841"`).
  * *Expected Result:* `MATCH` (`TX-2`, `"exact_amount_and_ref"` — normalized ref `"8841"` matches and overrides 15-day gap).

* **Case 3: Two identical transactions on the same day (Ambiguity)**
  * *Input:* `BL-3` (`+1500000`, `2026-05-14`, no ref); `TX-3` (`+1500000`, `2026-05-14`, no ref) and `TX-4` (`+1500000`, `2026-05-14`, no ref).
  * *Expected Result:* `NEEDS_HUMAN` (`["TX-3", "TX-4"]`, `"multiple_candidates"`).

* **Case 4: Two bank lines competing for one ledger entry (Order Independence)**
  * *Input:* `BL-4A` (`+1500000`, `2026-05-14`, no ref) and `BL-4B` (`+1500000`, `2026-05-15`, no ref); single ledger entry `TX-5` (`+1500000`, `2026-05-14`, no ref).
  * *Expected Result:* `[BL-4A -> NEEDS_HUMAN (["TX-5"], "competing_bank_lines"), BL-4B -> NEEDS_HUMAN (["TX-5"], "competing_bank_lines")]`.

* **Case 5: Conflicting references when amount and date agree (ignores unrelated refs)**
  * *Input:* `BL-5` (`+2500000`, `2026-05-16`, ref `"IBFT-901"`); `TX-6` (`+2500000`, `2026-05-16`, ref `"IBFT-902"`) and unrelated `TX-6B` (`+9900000`, `2026-05-16`, ref `"IBFT-999"`).
  * *Expected Result:* `NEEDS_HUMAN` (`["TX-6"]`, `"conflicting_references"` — `TX-6B` is ignored because its amount differs).

* **Case 6: Split payment (One bank line pays two invoices from same party)**
  * *Input:* `BL-6` (`+5000000`, `2026-05-18`, no ref); `TX-7` (`+3000000`, `2026-05-15`, party `"Khan Hardware"`) and `TX-8` (`+2000000`, `2026-05-17`, party `"khan hardware"`).
  * *Expected Result:* `NEEDS_HUMAN` (`["TX-7", "TX-8"]`, `"possible_two_invoice_split"`).

* **Case 7: Bank fee deducted in transit (Near-amount within tolerance)**
  * *Input:* `BL-7` (`+4985000`, `2026-05-19`, no ref); `TX-9` (`+5000000`, `2026-05-19`, no ref).
  * *Expected Result:* `NEEDS_HUMAN` (`["TX-9"]`, `"possible_bank_fee_deduction"`).

* **Case 8: Customer refund / reversal (Opposite sign)**
  * *Input:* `BL-8` (`-850000`, `2026-05-22`, no ref); `TX-10` (`+850000`, `2026-05-20`, no ref).
  * *Expected Result:* `NO_MATCH` (`"no_candidate_found"`).

* **Case 9: Bounced cheque (`+X` followed by `-X` on bank statement)**
  * *Input:* `BL-9A` (`+3000000`, `2026-05-10`, ref `"CHQ-441"`) and `BL-9B` (`-3000000`, `2026-05-13`, ref `"CHQ-441 RETURN"`); `TX-11` (`+3000000`, `2026-05-10`, ref `"CHQ-441"`).
  * *Expected Result:* `[BL-9A -> MATCH (TX-11, "exact_amount_and_ref"), BL-9B -> NO_MATCH ("no_candidate_found")]`.

* **Case 10: Foreign currency transaction (Non-PKR)**
	* *Input:* BL-10 (-5000, 2026-05-19, currency "USD"); TX-12 (-1400000, 2026-05-19, currency "PKR").
	* *Expected Result:* NEEDS_HUMAN ([], "non_pkr_currency").
* **Case 11: Already reconciled transaction ignored + exact 3-day boundary**
	* *Input:* BL-11 (+1000000, 2026-05-25, no ref); TX-13 (+1000000, 2026-05-25, status: "reconciled") and TX-14 (+1000000, 2026-05-28, status: "unreconciled").
	* *Expected Result:* MATCH (TX-14, "exact_amount_and_date_window").
* **Case 12: Empty input lists**
	* *Input:* bankLines = [], transactions = [TX-1].
	* *Expected Result:* [].
* **Case 13: Reference match beats a competing date-window match**
	* *Input:* BL-13 (+2000000, 2026-05-20, ref "8841"); TX-15 (+2000000, 2026-05-12, ref "CHQ-8841") and TX-16 (+2000000, 2026-05-20, no ref).
	* *Expected Result:* MATCH (TX-15, "exact_amount_and_ref").
* **Case 14: Split payment with three invoices and two valid pairs (Bug A — all pairs returned)**
	* *Input:* BL-14 (+5000000, 2026-05-18, no ref); TX-17 (+3000000, 2026-05-15, "Khan Hardware"), TX-18 (+2000000, 2026-05-16, "Khan Hardware"), and TX-19 (+3000000, 2026-05-17, "Khan Hardware").
	* *Expected Result:* NEEDS_HUMAN (["TX-17", "TX-18", "TX-19"], "possible_two_invoice_split").
* **Case 15: Split payment ignores pairs with conflicting references (Bug B)**
	* *Input:* BL-15 (+5000000, 2026-05-18, ref "IBFT-999"); TX-20 (+3000000, 2026-05-15, "Khan Hardware", ref "CHQ-101") and TX-21 (+2000000, 2026-05-17, "Khan Hardware", ref "CHQ-102").
	* *Expected Result:* NO_MATCH ("no_candidate_found").
* **Case 16: Overpayment received is not flagged as a bank fee deduction (Finding 3)**
	* *Input:* BL-16 (+5015000, 2026-05-19, no ref); TX-22 (+5000000, 2026-05-19, no ref).
	* *Expected Result:* NO_MATCH ("no_candidate_found").
* **Case 17: Lowercase "pkr" currency is accepted as PKR (R2)**
	* *Input:* BL-17 (+4500000, 2026-05-12, currency "pkr", no ref); TX-23 (+4500000, 2026-05-10, currency "PKR", no ref).
	* *Expected Result:* MATCH (TX-23, "exact_amount_and_date_window").
* **Case 18: Same reference with different amount triggers ref_match_amount_mismatch (Rule 5a)**
	* *Input:* BL-18 (+4200000, 2026-05-15, ref "IBFT-700"); TX-24 (+4500000, 2026-05-15, ref "IBFT-700").
	* *Expected Result:* NEEDS_HUMAN (["TX-24"], "ref_match_amount_mismatch").
* **Case 19: Same amount outside ±3 day window triggers amount_match_outside_window (Rule 5b)**
	* *Input:* BL-19 (+3500000, 2026-05-25, no ref); TX-25 (+3500000, 2026-05-10, no ref).
	* *Expected Result:* NEEDS_HUMAN (["TX-25"], "amount_match_outside_window").
* **Case 20: Two ledger entries matching same amount and reference trigger multiple_candidates (Rule 2)**
	* *Input:* BL-20 (+2500000, 2026-05-15, ref "CHQ-555"); TX-26 (+2500000, 2026-05-14, ref "CHQ-555") and TX-27 (+2500000, 2026-05-15, ref "chq 555").
	* *Expected Result:* NEEDS_HUMAN (["TX-26", "TX-27"], "multiple_candidates").
* **Case 21: Prefix stripping does not mangle "REFUND-12"**
	* *Input:* BL-21 (-1500000, 2026-05-20, ref "REFUND-12"); TX-28 (-1500000, 2026-05-12, ref "refund 12").
	* *Expected Result:* MATCH (TX-28, "exact_amount_and_ref").

* **Case 22: Invariant over random inputs (the four promises of every MATCH)**
	* *Input:* 10 rounds of 20 bank lines and 20 transactions each (200 bank lines), built from a seeded random generator (seed 42, so every run uses the same inputs), with 8 amounts (±1,000, ±2,500, ±4,000, ±7,500 PKR), dates over 28 days in May, references from `null`, `"CHQ-1"`, `"chq 1"`, `"IBFT-2"` and `"CHQ-3"`, and about 1 in 4 transactions already `reconciled`.
	* *Expected Result:* every `MATCH` keeps four promises: (1) the signed amounts are identical; (2) the transaction was `unreconciled`; (3) the normalized references match, or the dates are at most 3 days apart; (4) no `tx_id` is matched by two bank lines. At least one `MATCH` must occur, so the check is never empty. This test doesn't know the right answer for each line; it only proves nothing dangerous comes back. It reduces the risk of a false `MATCH`; it does not guarantee there is none.


## 5. Deferred / Later Items (Out of Scope for Step 3)

* Global pass across NEEDS_HUMAN candidates (Finding 4): Deferred to avoid coupling auto-matches with fuzzy near-misses until real workflow volume proves it necessary.
* Whitespace trimming on party_name (Finding C): Deferred to the transaction creation/import sanitization layer so stored party names stay clean at write time.
* Alphanumeric prefix stripping without separator (Finding 2): Deferred as an unverified assumption until Step 11+ when we inspect real Pakistani bank statement exports.
* Zero-amount lines, ledger currency check, and duplicate bank_line_id detection (R1, R3, R4): Deferred to the CSV/ledger import validator before data ever reaches matchBankLines.
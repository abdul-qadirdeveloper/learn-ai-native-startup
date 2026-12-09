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
  * `currency` (string, e.g., `"PKR"`, `"USD"`)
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

* If `bank_lines` is empty, return an empty list `[]`.
* For every **Bank Line**, the function returns one object (in input order):
  * **`MATCH`:** Confident 1-to-1 match. Returns `{ bank_line_id, status: "MATCH", tx_id, reason }`.
  * **`NO_MATCH`:** Nothing in the unreconciled ledger meets any match or near-match trigger. Returns `{ bank_line_id, status: "NO_MATCH", reason }`.
  * **`NEEDS_HUMAN`:** Ambiguous, conflicting, or partial signals where guessing could corrupt the books. Returns `{ bank_line_id, status: "NEEDS_HUMAN", candidate_tx_ids, reason }`, where `candidate_tx_ids` are listed in the exact order those transactions appear in `transactions` (with no duplicates).

---

## 3. Rules (Exact Precedence & Testable Definitions)

### Pre-Processing & Helpers
* **Ignore Reconciled Entries:** Only transactions with `status == "unreconciled"` are ever checked. `reconciled` entries are completely invisible to the matcher.
* **Reference Normalization:** For a non-empty string:
  1. Trim leading/trailing whitespace and lowercase the string.
  2. Strip common prefixes **only at the start** of the string (`cheque`, `chq`, `ibft`, `ref`, followed by optional spaces, `-`, `_`, or `:`). Example: `"CHQ-8841"`, `"chq 8841"`, and `"8841"` all normalize to `"8841"`, while `"REFUND-12"` stays `"refund12"` (not `"und12"`).
  3. Strip remaining spaces, hyphens (`-`), and underscores (`_`). If empty (or `null`), treat as no reference.
* **Date Window Definition:** `abs(bank_date - ledger_date) <= 3 calendar days` (inclusive—0, 1, 2, or 3 days apart in *either* direction counts as within the window).
* **Order-Independent Conflict Check (Global Pass):** After determining each bank line's winning candidate match (via Rules 1–5 below), check across the entire batch: if **two or more bank lines** select the **same single `tx_id`** as their winning candidate, do not let row order pick a winner—convert **all competing bank lines** to **`NEEDS_HUMAN`** (`"competing_bank_lines"`).

### Decision Order (Evaluated Top to Bottom per Bank Line)
1. **Hard Gate — Non-PKR Currency:** If `currency != "PKR"`, immediately return **`NEEDS_HUMAN`** (`candidate_tx_ids: []`, `"non_pkr_currency"`).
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
   * **Near Amount Within Date Window (Fee/Deduction Tolerance):** Within **±3 calendar days**, no conflicting reference, and `abs(bank_amount - ledger_amount)` is within **PKR 500 (`50000` paisa) or 2% of the ledger amount (whichever is smaller)** (`"possible_bank_fee_deduction"`).
   * **Exact Two-Transaction Split Sum:** Within **±3 calendar days**, two unreconciled transactions with the **exact same `party_name`** (case-insensitive) sum to the exact `bank_line.amount_paisa` (`"possible_two_invoice_split"`).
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
  * *Input:* `BL-10` (`-5000`, `2026-05-19`, currency `"USD"`); `TX-12` (`-1400000`, `2026-05-19`, currency `"PKR"`).
  * *Expected Result:* `NEEDS_HUMAN` (`[]`, `"non_pkr_currency"`).

* **Case 11: Already reconciled transaction ignored + exact 3-day boundary**
  * *Input:* `BL-11` (`+1000000`, `2026-05-25`, no ref); `TX-13` (`+1000000`, `2026-05-25`, `status: "reconciled"`) and `TX-14` (`+1000000`, `2026-05-28`, `status: "unreconciled"`).
  * *Expected Result:* `MATCH` (`TX-14`, `"exact_amount_and_date_window"`).

* **Case 12: Empty input lists**
  * *Input:* `bankLines = []`, `transactions = [TX-1]`.
  * *Expected Result:* `[]`.

* **Case 13: Reference match beats a competing date-window match**
  * *Input:* `BL-13` (`+2000000`, `2026-05-20`, ref `"8841"`); `TX-15` (`+2000000`, `2026-05-12`, ref `"CHQ-8841"`) and `TX-16` (`+2000000`, `2026-05-20`, no ref).

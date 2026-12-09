# REVIEW.md — Code Review of `match.ts`

## 1. Does the code do only what the spec says?
Mostly yes—it follows Rules 1–6 and the global conflict pass in the exact order defined in `SPEC.md`. However, it adds one subtle behavior not written in the spec:
* In `normalizeReference`, it requires a separator (`-`, `_`, `:`, space) **or a digit** right after prefixes like `chq`/`ref`/`ibft` (`(?:[\s\-_:]+|(?=\d))`) so `"refund-12"` isn't stripped. That's smart, though the spec only said "followed by optional spaces, `-`, `_`, or `:`" without mentioning digits.

## 2. Did you change a test to make it pass?
No—`match.test.ts` was not touched, and all 13 original tests pass against `match.ts` as written.

## 3. Is any rule in the spec untested?
Here is the rule-by-rule check against `match.test.ts`:
* **Pre-processing (Ignore `reconciled` & ±3 day inclusive boundary):** Tested in **Case 11** (`TX-13` ignored, `TX-14` at `+3` days matched).
* **Pre-processing (`normalizeReference`):** Tested in **Case 2** (`"CHQ-8841"` vs `"chq 8841"`), though `"REFUND-12"` staying `"refund12"` is **not** tested.
* **Global Pass (`competing_bank_lines`):** Tested in **Case 4** (`BL-4A` and `BL-4B` both matching `TX-5`).
* **Rule 1 (`non_pkr_currency`):** Tested in **Case 10** (`USD` bank line).
* **Rule 2 (`exact_amount_and_ref`):** Tested in **Case 2** and **Case 13**. **Gap:** The `tier1.length > 1` branch (`multiple_candidates` when two ledger entries share the same reference and amount) is **untested**.
* **Rule 3 (`conflicting_references`):** Tested in **Case 5**.
* **Rule 4 (`exact_amount_and_date_window` & `multiple_candidates`):** Tested in **Case 1** (single match) and **Case 3** (multiple candidates).
* **Rule 5a (`ref_match_amount_mismatch`):** **Untested**—no test case covers matching normalized reference with differing `amount_paisa`.
* **Rule 5b (`amount_match_outside_window`):** **Untested**—no test case covers identical amount with >3 days gap and no reference.
* **Rule 5c (`possible_bank_fee_deduction`):** Tested in **Case 7** (`4985000` vs `5000000`), though the `PKR 500` absolute cap vs `2%` cap boundary is only partially tested.
* **Rule 5d (`possible_two_invoice_split`):** Tested in **Case 6**.
* **Rule 6 (`no_candidate_found`):** Tested in **Case 8** and **Case 9**.

## 4. What happens with empty input, a wrong type, or a huge list?
* **Empty input (`bankLines = []` or `transactions = []`):** Works safely and returns `[]` (or all `NO_MATCH`/`NEEDS_HUMAN`) without crashing.
* **Invalid date like `"2026-13-45"`:** `Date.parse("2026-13-45T00:00:00Z")` returns `NaN`, so `daysApart` returns `NaN`, and `v.days <= 3` silently evaluates to `false` instead of throwing an error. That means bad dates quietly miss matches without warning.
* **Non-integer amount like `4500.5`:** TypeScript `number` allows floats at runtime. Because of IEEE-754 float math, `(0.1 + 0.2) === 0.3` can fail, or `a.amount_paisa + b.amount_paisa === line.amount_paisa` in the split check could silently fail on decimal inputs. There is no runtime `Number.isInteger()` guard.
* **Huge list (e.g., 50,000 transactions):** The nested `for (let i...) / for (let j...)` split-payment loop is $O(N^2)$ per unmatched bank line. If a busy shop has thousands of unreconciled entries within a 3-day window, performance will degrade sharply.

## 5. Any line I couldn't explain at first glance?
* `const human = (ids: string[], reason: Extract<MatchResult, { status: "NEEDS_HUMAN" }>["reason"]): MatchResult => ...`
  * The TypeScript utility type `Extract<MatchResult, { status: "NEEDS_HUMAN" }>["reason"]` took a second to read—it pulls only the valid `NEEDS_HUMAN` reason strings out of the `MatchResult` union so you can't accidentally pass `"no_candidate_found"` to `human(...)`.

---

## Real Mistakes & Gaps Found in `match.ts`

1. **Split-payment loop returns on the *first* pair and ignores conflicting references (`matchOne`, lines 124–131):**
   * **Bug A (Early return hides other valid pairs):** The loop immediately does `return human([a.tx_id, b.tx_id], "possible_two_invoice_split")` on the first pair `(i, j)` it finds. If `Khan Hardware` has *three* invoices (`30,000`, `20,000`, and `30,000`) where two different pairs sum to `50,000`, it silently drops the third invoice from `candidate_tx_ids` instead of showing all matching split candidates.
   * **Bug B (Ignores `refsConflict`):** Unlike `outside` and `nearFee` right above it, the split loop checks `windowed = signed.filter(inWindow)` without checking `!refsConflict(v)`. If the bank line has `IBFT-901` and the ledger entries have completely different references `IBFT-555` and `IBFT-666`, it still flags them as a split payment.
   * **Bug C (Whitespace in `party_name`):** It checks `a.party_name.toLowerCase() === b.party_name.toLowerCase()` without `.trim()`, so `"Khan Hardware "` vs `"Khan Hardware"` fails to match.
2. **`normalizeReference` fails on alphanumeric references after a prefix (`match.ts`, line 45):**
   * The regex `/^(cheque|chq|ibft|ref)(?:[\s\-_:]+|(?=\d))/` only strips a prefix if followed by punctuation/space OR a digit (`(?=\d)`). If a bank formats a reference without a space like `"CHQA123"` or `"IBFTX99"`, it won't strip `"chq"` or `"ibft"`, whereas `"CHQ8841"` does—making normalization inconsistent for alphanumeric cheque/IBFT codes.
3. **Rule 5c (`possible_bank_fee_deduction`) allows the bank amount to be *higher* than the ledger amount (`match.ts`, line 117):**
   * `const diff = Math.abs(line.amount_paisa - v.tx.amount_paisa)` checks absolute difference. If a customer invoice is `PKR 50,000` (`+5000000`) and the bank receives `PKR 50,150` (`+5015000`), a bank *deduction* shouldn't increase money received—it treats an overpayment the same as a fee deduction.
4. **Global pass only checks `MATCH`, not `NEEDS_HUMAN` candidates:**
   * If `BL-1` auto-matches `TX-1` (`MATCH`) and `BL-2` also lists `TX-1` as a near-miss (`NEEDS_HUMAN`), `BL-1` still auto-reconciles `TX-1` without warning that `BL-2` might actually belong to `TX-1`.

---

## Resolution

| Finding | Decision | Where |
| --- | --- | --- |
| A. Split loop returned only the first pair (the mistake Claude made) | Fixed: every transaction in any valid pair is returned, in input order | Spec and test 14 first (`2e77d86`), then `match.ts` |
| B. Split ignored conflicting references | Fixed: entries whose reference conflicts with the bank line are skipped | Test 15 (`2e77d86`), then `match.ts` |
| 3. An overpayment counted as a bank fee | Fixed: the fee rule fires only when the bank amount is below the ledger amount (less money in, or more money out) | Test 16 (`2e77d86`), then `match.ts` |
| R2. Lowercase "pkr" treated as foreign currency | Fixed: currency is trimmed and upper-cased before the check | Test 17 (`2e77d86`), then `match.ts` |
| Untested: rule 5a, rule 5b, rule 2 with two candidates, `REFUND-12` | Tested: tests 18 to 21 (they passed at once: the code existed but was untested) | `2e77d86` |
| No test for a false MATCH across combinations | Added: test 22, an invariant over 200 seeded random bank lines; it failed when the date window was widened to 30 days, so it works | Final step-03 commit |
| 4. Global pass ignores NEEDS_HUMAN candidates | Deferred | SPEC.md section 5 |
| C. `party_name` whitespace | Deferred to import cleaning | SPEC.md section 5 |
| 2. Prefixes without a separator ("CHQA123") | Deferred: an assumption to check against real bank statements | SPEC.md section 5, decision log |
| R1, R3, R4. Zero amounts, ledger currency, duplicate bank lines | Deferred to the import validator | SPEC.md section 5 |

Every test passed on the final version (22/22) and the type check is clean. `match.test.ts` was never changed by Claude: the diffs of `dd7a290` and `2e77d86` show all test changes were made before each code change.

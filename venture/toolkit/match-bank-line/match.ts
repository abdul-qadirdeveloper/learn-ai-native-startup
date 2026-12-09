// Step 3: match each bank line to one recorded transaction, or say why not.
// Written by Claude to the founder's SPEC.md and match.test.ts. The rule numbers
// in the comments are the numbers in SPEC.md section 3.

export type BankLine = {
  bank_line_id: string;
  date: string; // YYYY-MM-DD
  amount_paisa: number; // signed whole paisa: + money in, - money out
  currency: string;
  description: string;
  reference: string | null;
};

export type Transaction = {
  tx_id: string;
  date: string; // YYYY-MM-DD
  amount_paisa: number;
  currency: string;
  party_name: string;
  reference: string | null;
  status: "unreconciled" | "reconciled";
};

export type MatchResult =
  | { bank_line_id: string; status: "MATCH"; tx_id: string; reason: "exact_amount_and_ref" | "exact_amount_and_date_window" }
  | { bank_line_id: string; status: "NO_MATCH"; reason: "no_candidate_found" }
  | {
      bank_line_id: string;
      status: "NEEDS_HUMAN";
      candidate_tx_ids: string[];
      reason:
        | "non_pkr_currency"
        | "multiple_candidates"
        | "conflicting_references"
        | "competing_bank_lines"
        | "ref_match_amount_mismatch"
        | "amount_match_outside_window"
        | "possible_bank_fee_deduction"
        | "possible_two_invoice_split";
    };

const WINDOW_DAYS = 3;
const FEE_CAP_PAISA = 50000; // PKR 500
const FEE_CAP_PERCENT = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

// Reference normalization: lowercase and trim, strip a known prefix only at the start
// (and only when a separator or a digit follows it, so "refund-12" keeps its "ref"),
// then strip spaces, hyphens and underscores. Empty means "no reference".
export function normalizeReference(ref: string | null): string | null {
  if (ref === null) return null;
  let s = ref.trim().toLowerCase();
  s = s.replace(/^(cheque|chq|ibft|ref)(?:[\s\-_:]+|(?=\d))/, "");
  s = s.replace(/[\s\-_]/g, "");
  return s === "" ? null : s;
}

function daysApart(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
}

function sameSign(a: number, b: number): boolean {
  return Math.sign(a) === Math.sign(b);
}

function matchOne(line: BankLine, open: Transaction[]): MatchResult {
  const id = line.bank_line_id;

  // Rule 1: anything not in PKR goes to a human.
  if (line.currency.trim().toUpperCase() !== "PKR") {
    return { bank_line_id: id, status: "NEEDS_HUMAN", candidate_tx_ids: [], reason: "non_pkr_currency" };
  }

  const lineRef = normalizeReference(line.reference);
  const view = open.map((tx) => ({
    tx,
    ref: normalizeReference(tx.reference),
    days: daysApart(line.date, tx.date),
    sameAmount: tx.amount_paisa === line.amount_paisa,
  }));
  const inWindow = (v: (typeof view)[number]) => v.days <= WINDOW_DAYS;
  const refsConflict = (v: (typeof view)[number]) => lineRef !== null && v.ref !== null && v.ref !== lineRef;

  // Rule 2: exact amount and matching reference, whatever the date gap.
  const tier1 = view.filter((v) => v.sameAmount && lineRef !== null && v.ref === lineRef);
  if (tier1.length === 1) {
    return { bank_line_id: id, status: "MATCH", tx_id: tier1[0]!.tx.tx_id, reason: "exact_amount_and_ref" };
  }
  if (tier1.length > 1) {
    return { bank_line_id: id, status: "NEEDS_HUMAN", candidate_tx_ids: tier1.map((v) => v.tx.tx_id), reason: "multiple_candidates" };
  }

  // Rule 3: same amount, inside the window, but the two references disagree.
  const conflicting = view.filter((v) => v.sameAmount && inWindow(v) && refsConflict(v));
  if (conflicting.length > 0) {
    return { bank_line_id: id, status: "NEEDS_HUMAN", candidate_tx_ids: conflicting.map((v) => v.tx.tx_id), reason: "conflicting_references" };
  }

  // Rule 4: exact amount inside the window, where at least one side has no reference.
  const tier2 = view.filter((v) => v.sameAmount && inWindow(v) && (lineRef === null || v.ref === null));
  if (tier2.length === 1) {
    return { bank_line_id: id, status: "MATCH", tx_id: tier2[0]!.tx.tx_id, reason: "exact_amount_and_date_window" };
  }
  if (tier2.length > 1) {
    return { bank_line_id: id, status: "NEEDS_HUMAN", candidate_tx_ids: tier2.map((v) => v.tx.tx_id), reason: "multiple_candidates" };
  }

  // Rule 5: near misses go to a human, but only with the same sign.
  const signed = view.filter((v) => sameSign(v.tx.amount_paisa, line.amount_paisa));
  const human = (ids: string[], reason: Extract<MatchResult, { status: "NEEDS_HUMAN" }>["reason"]): MatchResult => ({
    bank_line_id: id,
    status: "NEEDS_HUMAN",
    candidate_tx_ids: ids,
    reason,
  });

  const refMismatch = signed.filter((v) => lineRef !== null && v.ref === lineRef && !v.sameAmount);
  if (refMismatch.length > 0) return human(refMismatch.map((v) => v.tx.tx_id), "ref_match_amount_mismatch");

  const outside = signed.filter((v) => v.sameAmount && !inWindow(v) && !refsConflict(v));
  if (outside.length > 0) return human(outside.map((v) => v.tx.tx_id), "amount_match_outside_window");

  const nearFee = signed.filter((v) => {
    // Only in the fee's direction: the bank amount is lower than the ledger's
    // (less money in, or more money out). An overpayment is not a fee.
    if (!inWindow(v) || refsConflict(v) || line.amount_paisa >= v.tx.amount_paisa) return false;
    const diff = v.tx.amount_paisa - line.amount_paisa;
    const cap = Math.min(FEE_CAP_PAISA, (Math.abs(v.tx.amount_paisa) * FEE_CAP_PERCENT) / 100);
    return diff <= cap;
  });
  if (nearFee.length > 0) return human(nearFee.map((v) => v.tx.tx_id), "possible_bank_fee_deduction");

  // Split: collect EVERY pair from the same party that sums to the bank line, never just the
  // first, and skip entries whose reference conflicts with the bank line's.
  const splittable = signed.filter((v) => inWindow(v) && !refsConflict(v)).map((v) => v.tx);
  const inPair = new Set<string>();
  for (let i = 0; i < splittable.length; i++) {
    for (let j = i + 1; j < splittable.length; j++) {
      const a = splittable[i]!;
      const b = splittable[j]!;
      if (a.party_name.toLowerCase() === b.party_name.toLowerCase() && a.amount_paisa + b.amount_paisa === line.amount_paisa) {
        inPair.add(a.tx_id);
        inPair.add(b.tx_id);
      }
    }
  }
  if (inPair.size > 0) {
    // In input order, no duplicates.
    return human(splittable.filter((tx) => inPair.has(tx.tx_id)).map((tx) => tx.tx_id), "possible_two_invoice_split");
  }

  // Rule 6: nothing close.
  return { bank_line_id: id, status: "NO_MATCH", reason: "no_candidate_found" };
}

export function matchBankLines(bankLines: BankLine[], transactions: Transaction[]): MatchResult[] {
  // Reconciled entries are invisible. filter() makes a new list, so the inputs are not changed.
  const open = transactions.filter((tx) => tx.status === "unreconciled");
  const results = bankLines.map((line) => matchOne(line, open));

  // Global pass: if two or more bank lines picked the same transaction, row order must not
  // decide the winner, so every one of them goes to a human.
  const picks = new Map<string, number>();
  for (const r of results) if (r.status === "MATCH") picks.set(r.tx_id, (picks.get(r.tx_id) ?? 0) + 1);
  return results.map((r) =>
    r.status === "MATCH" && (picks.get(r.tx_id) ?? 0) > 1
      ? { bank_line_id: r.bank_line_id, status: "NEEDS_HUMAN", candidate_tx_ids: [r.tx_id], reason: "competing_bank_lines" }
      : r,
  );
}

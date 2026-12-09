import { describe, expect, it } from "vitest";
import { matchBankLines, normalizeReference } from "./match.ts";


describe("matchBankLines", () => {
    it("case 1: matches exact amount within the 3-day window", () => {
        const bankLines = [
            {
                bank_line_id: "BL-1",
                date: "2026-05-12",
                amount_paisa: 4500000,
                currency: "PKR",
                description: "IBFT RAAST ALI TRADERS",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-1",
                date: "2026-05-10",
                amount_paisa: 4500000,
                currency: "PKR",
                party_name: "Ali Traders",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-1",
                status: "MATCH",
                tx_id: "TX-1",
                reason: "exact_amount_and_date_window",
            },
        ]);
    });

    it("case 2: matches late-presented supplier cheque using start-only prefix normalization", () => {
        const bankLines = [
            {
                bank_line_id: "BL-2",
                date: "2026-05-20",
                amount_paisa: -12000000,
                currency: "PKR",
                description: "CLG CHQ-8841",
                reference: "CHQ-8841",
            },
        ];
        const transactions = [
            {
                tx_id: "TX-2",
                date: "2026-05-05",
                amount_paisa: -12000000,
                currency: "PKR",
                party_name: "Fictional Steel Co",
                reference: "chq 8841",
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-2",
                status: "MATCH",
                tx_id: "TX-2",
                reason: "exact_amount_and_ref",
            },
        ]);
    });

    it("case 3: sends two identical transactions on the same day to NEEDS_HUMAN", () => {
        const bankLines = [
            {
                bank_line_id: "BL-3",
                date: "2026-05-14",
                amount_paisa: 1500000,
                currency: "PKR",
                description: "CASH DEPOSIT",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-3",
                date: "2026-05-14",
                amount_paisa: 1500000,
                currency: "PKR",
                party_name: "Customer A",
                reference: null,
                status: "unreconciled" as const,
            },
            {
                tx_id: "TX-4",
                date: "2026-05-14",
                amount_paisa: 1500000,
                currency: "PKR",
                party_name: "Customer B",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-3",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-3", "TX-4"],
                reason: "multiple_candidates",
            },
        ]);
    });

    it("case 4: sends two bank lines competing for one ledger entry to NEEDS_HUMAN regardless of order", () => {
        const bankLines = [
            {
                bank_line_id: "BL-4A",
                date: "2026-05-14",
                amount_paisa: 1500000,
                currency: "PKR",
                description: "IBFT TRANSFER 1",
                reference: null,
            },
            {
                bank_line_id: "BL-4B",
                date: "2026-05-15",
                amount_paisa: 1500000,
                currency: "PKR",
                description: "IBFT TRANSFER 2",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-5",
                date: "2026-05-14",
                amount_paisa: 1500000,
                currency: "PKR",
                party_name: "Bilal Traders",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-4A",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-5"],
                reason: "competing_bank_lines",
            },
            {
                bank_line_id: "BL-4B",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-5"],
                reason: "competing_bank_lines",
            },
        ]);
    });

    it("case 5: flags conflicting references when amount and date agree while ignoring unrelated transactions", () => {
        const bankLines = [
            {
                bank_line_id: "BL-5",
                date: "2026-05-16",
                amount_paisa: 2500000,
                currency: "PKR",
                description: "IBFT-901",
                reference: "IBFT-901",
            },
        ];
        const transactions = [
            {
                tx_id: "TX-6",
                date: "2026-05-16",
                amount_paisa: 2500000,
                currency: "PKR",
                party_name: "Zain Hardware",
                reference: "IBFT-902",
                status: "unreconciled" as const,
            },
            {
                tx_id: "TX-6B",
                date: "2026-05-16",
                amount_paisa: 9900000,
                currency: "PKR",
                party_name: "Unrelated Corp",
                reference: "IBFT-999",
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-5",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-6"],
                reason: "conflicting_references",
            },
        ]);
    });

    it("case 6: flags a split payment when two invoices from the same party sum to the bank line", () => {
        const bankLines = [
            {
                bank_line_id: "BL-6",
                date: "2026-05-18",
                amount_paisa: 5000000,
                currency: "PKR",
                description: "RAAST KHAN HARDWARE",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-7",
                date: "2026-05-15",
                amount_paisa: 3000000,
                currency: "PKR",
                party_name: "Khan Hardware",
                reference: null,
                status: "unreconciled" as const,
            },
            {
                tx_id: "TX-8",
                date: "2026-05-17",
                amount_paisa: 2000000,
                currency: "PKR",
                party_name: "khan hardware",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-6",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-7", "TX-8"],
                reason: "possible_two_invoice_split",
            },
        ]);
    });

    it("case 7: flags a near-amount match within tolerance as possible bank fee deduction", () => {
        const bankLines = [
            {
                bank_line_id: "BL-7",
                date: "2026-05-19",
                amount_paisa: 4985000,
                currency: "PKR",
                description: "IBFT NET OF CHARGES",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-9",
                date: "2026-05-19",
                amount_paisa: 5000000,
                currency: "PKR",
                party_name: "Usman Enterprises",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-7",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: ["TX-9"],
                reason: "possible_bank_fee_deduction",
            },
        ]);
    });

    it("case 8: returns NO_MATCH for an opposite-sign refund against an original sale", () => {
        const bankLines = [
            {
                bank_line_id: "BL-8",
                date: "2026-05-22",
                amount_paisa: -850000,
                currency: "PKR",
                description: "IBFT REFUND TO CUSTOMER",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-10",
                date: "2026-05-20",
                amount_paisa: 850000,
                currency: "PKR",
                party_name: "Walk-in Customer",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-8",
                status: "NO_MATCH",
                reason: "no_candidate_found",
            },
        ]);
    });

    it("case 9: matches initial cheque deposit and returns NO_MATCH for bounced cheque reversal", () => {
        const bankLines = [
            {
                bank_line_id: "BL-9A",
                date: "2026-05-10",
                amount_paisa: 3000000,
                currency: "PKR",
                description: "CHQ DEPOSIT 441",
                reference: "CHQ-441",
            },
            {
                bank_line_id: "BL-9B",
                date: "2026-05-13",
                amount_paisa: -3000000,
                currency: "PKR",
                description: "CHQ-441 RETURN INSUFFICIENT FUNDS",
                reference: "CHQ-441 RETURN",
            },
        ];
        const transactions = [
            {
                tx_id: "TX-11",
                date: "2026-05-10",
                amount_paisa: 3000000,
                currency: "PKR",
                party_name: "Tariq Builders",
                reference: "CHQ-441",
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-9A",
                status: "MATCH",
                tx_id: "TX-11",
                reason: "exact_amount_and_ref",
            },
            {
                bank_line_id: "BL-9B",
                status: "NO_MATCH",
                reason: "no_candidate_found",
            },
        ]);
    });

    it("case 10: sends non-PKR currency bank lines straight to NEEDS_HUMAN", () => {
        const bankLines = [
            {
                bank_line_id: "BL-10",
                date: "2026-05-19",
                amount_paisa: -5000,
                currency: "USD",
                description: "CARD SUBSCRIPTION USD 50.00",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-12",
                date: "2026-05-19",
                amount_paisa: -1400000,
                currency: "PKR",
                party_name: "Cloud Software",
                reference: null,
                status: "unreconciled" as const,
            },
        ];

        const result = matchBankLines(bankLines, transactions);

        expect(result).toEqual([
            {
                bank_line_id: "BL-10",
                status: "NEEDS_HUMAN",
                candidate_tx_ids: [],
                reason: "non_pkr_currency",
            },
        ]);
    });

    it("case 11: ignores already reconciled transactions and matches on exact +3 day boundary", () => {
        const bankLines = [
            {
                bank_line_id: "BL-11",
                date: "2026-05-25",
                amount_paisa: 1000000,
                currency: "PKR",
                description: "RAAST RECEIPT",
                reference: null,
            },
        ];
        const transactions = [
            {
                tx_id: "TX-13",
                date: "2026-05-25",
                amount_paisa: 1000000,
                currency: "PKR",
                party_name: "Already Closed Customer",
                reference: null,
                status: "reconciled" as const,
            },
            {
                tx_id: "TX-14",
                date: "2026-05-28",
                amount_paisa: 1000000,
                currency: "PKR",
                party_name: "Boundary Customer",
                reference: null,
                status: "unreconciled" as const,
            },
        ];
        const result = matchBankLines(bankLines, transactions);
        expect(result).toEqual([
            {
                bank_line_id: "BL-11",
                status: "MATCH",
                tx_id: "TX-14",
                reason: "exact_amount_and_date_window",
            },
        ]);
    });

    it("case 12: returns an empty array when bankLines is empty", () => {
        const bankLines: [] = [];
        const transactions = [
            {
                tx_id: "TX-1",
                date: "2026-05-10",
                amount_paisa: 4500000,
                currency: "PKR",
                party_name: "Ali Traders",
                reference: null,
                status: "unreconciled" as const,
            },
        ];
        const result = matchBankLines(bankLines, transactions);
        expect(result).toEqual([]);
    });

    it("case 13: prioritizes an exact reference match over a competing date-window match", () => {
        const bankLines = [
            {
                bank_line_id: "BL-13",
                date: "2026-05-20",
                amount_paisa: 2000000,
                currency: "PKR",
                description: "CHQ 8841",
                reference: "8841",
            },
        ];
        const transactions = [
            {
                tx_id: "TX-15",
                date: "2026-05-12",
                amount_paisa: 2000000,
                currency: "PKR",
                party_name: "Hafiz & Sons",
                reference: "CHQ-8841",
                status: "unreconciled" as const,
            },
            {
                tx_id: "TX-16",
                date: "2026-05-20",
                amount_paisa: 2000000,
                currency: "PKR",
                party_name: "Walk-in Cash",
                reference: null,
                status: "unreconciled" as const,
            },
        ];
        const result = matchBankLines(bankLines, transactions);
        expect(result).toEqual([
            {
                bank_line_id: "BL-13",
                status: "MATCH",
                tx_id: "TX-15",
                reason: "exact_amount_and_ref",
            },
        ]);
    });

      it("case 14: returns all unique transactions across multiple valid split pairs in input order", () => {
    const bankLines = [
      {
        bank_line_id: "BL-14",
        date: "2026-05-18",
        amount_paisa: 5000000,
        currency: "PKR",
        description: "RAAST KHAN HARDWARE",
        reference: null,
      },
    ];
    const transactions = [
      {
        tx_id: "TX-17",
        date: "2026-05-15",
        amount_paisa: 3000000,
        currency: "PKR",
        party_name: "Khan Hardware",
        reference: null,
        status: "unreconciled" as const,
      },
      {
        tx_id: "TX-18",
        date: "2026-05-16",
        amount_paisa: 2000000,
        currency: "PKR",
        party_name: "Khan Hardware",
        reference: null,
        status: "unreconciled" as const,
      },
      {
        tx_id: "TX-19",
        date: "2026-05-17",
        amount_paisa: 3000000,
        currency: "PKR",
        party_name: "Khan Hardware",
        reference: null,
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-14",
        status: "NEEDS_HUMAN",
        candidate_tx_ids: ["TX-17", "TX-18", "TX-19"],
        reason: "possible_two_invoice_split",
      },
    ]);
  });

  it("case 15: ignores split payment pairs when transactions have conflicting references", () => {
    const bankLines = [
      {
        bank_line_id: "BL-15",
        date: "2026-05-18",
        amount_paisa: 5000000,
        currency: "PKR",
        description: "IBFT-999 KHAN HARDWARE",
        reference: "IBFT-999",
      },
    ];
    const transactions = [
      {
        tx_id: "TX-20",
        date: "2026-05-15",
        amount_paisa: 3000000,
        currency: "PKR",
        party_name: "Khan Hardware",
        reference: "CHQ-101",
        status: "unreconciled" as const,
      },
      {
        tx_id: "TX-21",
        date: "2026-05-17",
        amount_paisa: 2000000,
        currency: "PKR",
        party_name: "Khan Hardware",
        reference: "CHQ-102",
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-15",
        status: "NO_MATCH",
        reason: "no_candidate_found",
      },
    ]);
  });

  it("case 16: does not treat an overpayment received as a bank fee deduction", () => {
    const bankLines = [
      {
        bank_line_id: "BL-16",
        date: "2026-05-19",
        amount_paisa: 5015000,
        currency: "PKR",
        description: "IBFT EXCESS RECEIPT",
        reference: null,
      },
    ];
    const transactions = [
      {
        tx_id: "TX-22",
        date: "2026-05-19",
        amount_paisa: 5000000,
        currency: "PKR",
        party_name: "Usman Enterprises",
        reference: null,
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-16",
        status: "NO_MATCH",
        reason: "no_candidate_found",
      },
    ]);
  });

  it("case 17: accepts lowercase 'pkr' currency as PKR", () => {
    const bankLines = [
      {
        bank_line_id: "BL-17",
        date: "2026-05-12",
        amount_paisa: 4500000,
        currency: "pkr",
        description: "RAAST ALI TRADERS",
        reference: null,
      },
    ];
    const transactions = [
      {
        tx_id: "TX-23",
        date: "2026-05-10",
        amount_paisa: 4500000,
        currency: "PKR",
        party_name: "Ali Traders",
        reference: null,
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-17",
        status: "MATCH",
        tx_id: "TX-23",
        reason: "exact_amount_and_date_window",
      },
    ]);
  });

  it("case 18: flags same reference with different amount as ref_match_amount_mismatch", () => {
    const bankLines = [
      {
        bank_line_id: "BL-18",
        date: "2026-05-15",
        amount_paisa: 4200000,
        currency: "PKR",
        description: "IBFT-700 PARTIAL",
        reference: "IBFT-700",
      },
    ];
    const transactions = [
      {
        tx_id: "TX-24",
        date: "2026-05-15",
        amount_paisa: 4500000,
        currency: "PKR",
        party_name: "Saeed & Co",
        reference: "IBFT-700",
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-18",
        status: "NEEDS_HUMAN",
        candidate_tx_ids: ["TX-24"],
        reason: "ref_match_amount_mismatch",
      },
    ]);
  });

  it("case 19: flags exact amount outside the 3-day window as amount_match_outside_window", () => {
    const bankLines = [
      {
        bank_line_id: "BL-19",
        date: "2026-05-25",
        amount_paisa: 3500000,
        currency: "PKR",
        description: "RAAST DELAYED",
        reference: null,
      },
    ];
    const transactions = [
      {
        tx_id: "TX-25",
        date: "2026-05-10",
        amount_paisa: 3500000,
        currency: "PKR",
        party_name: "Nadeem Steel",
        reference: null,
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-19",
        status: "NEEDS_HUMAN",
        candidate_tx_ids: ["TX-25"],
        reason: "amount_match_outside_window",
      },
    ]);
  });

  it("case 20: flags multiple ledger entries matching the same amount and reference as multiple_candidates", () => {
    const bankLines = [
      {
        bank_line_id: "BL-20",
        date: "2026-05-15",
        amount_paisa: 2500000,
        currency: "PKR",
        description: "CHQ-555",
        reference: "CHQ-555",
      },
    ];
    const transactions = [
      {
        tx_id: "TX-26",
        date: "2026-05-14",
        amount_paisa: 2500000,
        currency: "PKR",
        party_name: "Kamran Traders",
        reference: "CHQ-555",
        status: "unreconciled" as const,
      },
      {
        tx_id: "TX-27",
        date: "2026-05-15",
        amount_paisa: 2500000,
        currency: "PKR",
        party_name: "Kamran Traders",
        reference: "chq 555",
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-20",
        status: "NEEDS_HUMAN",
        candidate_tx_ids: ["TX-26", "TX-27"],
        reason: "multiple_candidates",
      },
    ]);
  });

  it("case 21: preserves 'REFUND-12' without stripping 'ref' from the middle of a word", () => {
    const bankLines = [
      {
        bank_line_id: "BL-21",
        date: "2026-05-20",
        amount_paisa: -1500000,
        currency: "PKR",
        description: "REFUND-12",
        reference: "REFUND-12",
      },
    ];
    const transactions = [
      {
        tx_id: "TX-28",
        date: "2026-05-12",
        amount_paisa: -1500000,
        currency: "PKR",
        party_name: "Tariq Builders",
        reference: "refund 12",
        status: "unreconciled" as const,
      },
    ];

    const result = matchBankLines(bankLines, transactions);

    expect(result).toEqual([
      {
        bank_line_id: "BL-21",
        status: "MATCH",
        tx_id: "TX-28",
        reason: "exact_amount_and_ref",
      },
    ]);
  });

    it("case 22 (invariant): every MATCH keeps the four promises across 200 random inputs", () => {
    let seed = 42;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;

    const amounts = [100000, 250000, 400000, 750000, -100000, -250000, -400000, -750000];
    const refs = [null, null, "CHQ-1", "chq 1", "IBFT-2", "CHQ-3"];
    const statuses = ["unreconciled", "unreconciled", "unreconciled", "reconciled"] as const;
    const parties = ["Khan Hardware", "Ali Traders", "Bilal Steel", "Zain Store"];
    const DAY_MS = 24 * 60 * 60 * 1000;

    let totalMatches = 0;

    for (let round = 0; round < 10; round++) {
      const bankLines = Array.from({ length: 20 }, (_, i) => {
        const day = String(1 + Math.floor(rand() * 28)).padStart(2, "0");
        return {
          bank_line_id: `R${round}-BL-${i}`,
          date: `2026-05-${day}`,
          amount_paisa: pick(amounts),
          currency: "PKR",
          description: `RANDOM LINE ${i}`,
          reference: pick(refs),
        };
      });

      const transactions = Array.from({ length: 20 }, (_, i) => {
        const day = String(1 + Math.floor(rand() * 28)).padStart(2, "0");
        return {
          tx_id: `R${round}-TX-${i}`,
          date: `2026-05-${day}`,
          amount_paisa: pick(amounts),
          currency: "PKR",
          party_name: pick(parties),
          reference: pick(refs),
          status: pick([...statuses]),
        };
      });

      const results = matchBankLines(bankLines, transactions);
      const bankById = new Map(bankLines.map((b) => [b.bank_line_id, b]));
      const txById = new Map(transactions.map((t) => [t.tx_id, t]));
      const matchedTxIds = new Set<string>();

      for (const r of results) {
        if (r.status !== "MATCH") continue;
        totalMatches++;

        const bl = bankById.get(r.bank_line_id)!;
        const tx = txById.get(r.tx_id)!;

        // Promise 1: exact identical signed amount
        expect(bl.amount_paisa).toBe(tx.amount_paisa);

        // Promise 2: transaction was unreconciled
        expect(tx.status).toBe("unreconciled");

        // Promise 3: normalized references match OR dates are within 3 calendar days
        const normBlRef = normalizeReference(bl.reference);
        const normTxRef = normalizeReference(tx.reference);
        const refsMatch = normBlRef !== null && normBlRef === normTxRef;
        const daysApart =
          Math.abs(Date.parse(`${bl.date}T00:00:00Z`) - Date.parse(`${tx.date}T00:00:00Z`)) / DAY_MS;
        expect(refsMatch || daysApart <= 3).toBe(true);

        // Promise 4: no transaction is MATCHed by two bank lines
        expect(matchedTxIds.has(r.tx_id)).toBe(false);
        matchedTxIds.add(r.tx_id);
      }
    }

    // Ensure non-trivial matching occurred so the invariant was actually exercised
    expect(totalMatches).toBeGreaterThan(0);
  });

});
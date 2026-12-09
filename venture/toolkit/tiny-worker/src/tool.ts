// The worker's one tool. The model can't know a business's own categories,
// so it has to ask for them. All data here is made up.

// The chart of accounts for one made-up business: Sunrise Bakery.
const CHARTS: Record<string, { code: string; name: string; note: string }[]> = {
  "sunrise bakery": [
    { code: "4000", name: "Sales - Bread and cakes", note: "Money in from customers" },
    { code: "5000", name: "Cost of goods - Flour and grains", note: "Flour, atta, maida, grains" },
    { code: "5010", name: "Cost of goods - Dairy and eggs", note: "Milk, butter, eggs" },
    { code: "5020", name: "Cost of goods - Packaging", note: "Boxes, bags, labels" },
    { code: "6000", name: "Rent", note: "Shop rent" },
    { code: "6100", name: "Utilities - Gas and electricity", note: "Oven gas, electricity bills" },
    { code: "6200", name: "Wages", note: "Staff salaries" },
    { code: "6900", name: "Bank charges", note: "Fees charged by the bank" },
  ],
};

// What the model is told about the tool: its name, what it does, and its input.
// This JSON Schema is sent to the model with every call.
export const lookupCategoriesTool = {
  type: "function",
  function: {
    name: "lookupCategories",
    description:
      "Look up a business's chart of accounts: the categories its bookkeeper uses. Call this before suggesting a category.",
    parameters: {
      type: "object",
      properties: {
        business: { type: "string", description: "The business's name, for example 'Sunrise Bakery'" },
      },
      required: ["business"],
    },
  },
} as const;

// What our code does when the model asks for the tool. The model only asks;
// this code decides what actually runs.
export function lookupCategories(input: { business?: unknown }): string {
  const key = String(input.business ?? "").trim().toLowerCase();
  const chart = CHARTS[key];
  if (!chart) {
    // A clear error goes back to the model, so it can correct itself instead of guessing.
    return JSON.stringify({ error: `No chart of accounts for '${input.business}'. Known: Sunrise Bakery.` });
  }
  return JSON.stringify({ business: "Sunrise Bakery", categories: chart });
}

// One real run: read settings from .env, run the worker on a task, print the trace,
// and save trace.json plus the raw answers (fixtures/real-run.json) for the tests.
import { writeFileSync } from "node:fs";
import { httpModel } from "./model.ts";
import { runWorker } from "./loop.ts";

const env = (name: string): string => {
  const v = process.env[name];
  if (!v || v.includes("paste-your")) throw new Error(`Set ${name} in .env (see .env.example)`);
  return v;
};

const task =
  process.argv[2] ??
  "Suggest a category for the bank line 'METRO FLOUR SUPPLY 4,250.00 DR' for Sunrise Bakery and say why.";
const model = env("MODEL_NAME");
const pricePerMTok = { input: Number(env("PRICE_INPUT_PER_MTOK")), output: Number(env("PRICE_OUTPUT_PER_MTOK")) };

const result = await runWorker(task, httpModel(env("MODEL_BASE_URL"), model, env("MODEL_API_KEY")), {
  maxTurns: 5,
  maxCostUsd: 0.05,
  pricePerMTok,
});

// The trace holds tokens, cost, time and tool calls. It never holds the key.
const report = {
  ranAt: new Date().toISOString(),
  model,
  task,
  pricedAt: { ...pricePerMTok, note: "list price per million tokens; the free tier billed $0" },
  stopReason: result.stopReason,
  totalCostUsd: Number(result.totalCostUsd.toFixed(6)),
  answer: result.answer,
  calls: result.trace,
};
writeFileSync("trace.json", JSON.stringify(report, null, 2) + "\n");
writeFileSync("fixtures/real-run.json", JSON.stringify(result.responses, null, 2) + "\n");

for (const t of result.trace) {
  const tools = t.toolCalls.map((c) => `${c.name}(${JSON.stringify(c.input)})`).join(", ") || "none";
  console.log(`call ${t.turn}: ${t.inputTokens} in, ${t.outputTokens} out, $${t.costUsd.toFixed(5)}, ${t.ms} ms, finish=${t.finishReason}, tool=${tools}`);
}
console.log(`\nstopped: ${result.stopReason}, total $${result.totalCostUsd.toFixed(5)} at list price`);
console.log(`answer: ${result.answer ?? "(none)"}`);
console.log("\nSaved trace.json and fixtures/real-run.json");

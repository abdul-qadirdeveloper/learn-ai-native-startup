// These tests replay saved model answers instead of calling a model:
// no key, no network, no cost, and the same result every time.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runWorker } from "../src/loop.ts";
import type { CallModel, ModelResponse } from "../src/model.ts";

const PRICES = { input: 3, output: 15 };
const TASK = "Suggest a category for the bank line 'METRO FLOUR SUPPLY 4,250.00 DR' for Sunrise Bakery and say why.";

// A fake model: hands back the recorded answers in order, and counts the calls.
function replay(file: string): { model: CallModel; calls: () => number } {
  const answers = JSON.parse(readFileSync(new URL(`../fixtures/${file}`, import.meta.url), "utf8")) as ModelResponse[];
  let calls = 0;
  const model: CallModel = async () => {
    const next = answers[calls++];
    if (!next) throw new Error(`The loop asked for call ${calls}, but ${file} has only ${answers.length}`);
    return next;
  };
  return { model, calls: () => calls };
}

describe("the real run, replayed", () => {
  const recorded = new URL("../fixtures/real-run.json", import.meta.url);

  it("has a recorded real run to replay", () => {
    expect(existsSync(recorded), "Run `npm start` once with your key to record fixtures/real-run.json").toBe(true);
  });

  it.runIf(existsSync(recorded))("calls lookupCategories once, for Sunrise Bakery, then stops on the answer", async () => {
    const result = await runWorker(TASK, replay("real-run.json").model, { pricePerMTok: PRICES });
    const toolCalls = result.trace.flatMap((t) => t.toolCalls);
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0]?.name).toBe("lookupCategories");
    expect(String((toolCalls[0]?.input as { business?: string }).business)).toMatch(/sunrise bakery/i);
    expect(result.stopReason).toBe("answered");
    expect(result.answer).toMatch(/5000|flour/i);
  });
});

describe("the caps", () => {
  it("stops at the turn cap when the model keeps asking for the tool", async () => {
    // keeps-asking.json is made up: ten answers that all ask for the tool again.
    const fake = replay("keeps-asking.json");
    const result = await runWorker(TASK, fake.model, { maxTurns: 5, pricePerMTok: PRICES });
    expect(result.stopReason).toBe("turn_cap");
    expect(result.answer).toBeNull();
    expect(fake.calls()).toBe(5); // exactly five calls, never a sixth
  });

  it("stops at the dollar cap before calling again", async () => {
    // Same answers, but priced as if each call cost about 3 cents: the cap trips on call 2.
    const fake = replay("keeps-asking.json");
    const result = await runWorker(TASK, fake.model, { maxTurns: 5, maxCostUsd: 0.05, pricePerMTok: { input: 40, output: 150 } });
    expect(result.stopReason).toBe("cost_cap");
    expect(result.totalCostUsd).toBeGreaterThanOrEqual(0.05);
    expect(fake.calls()).toBe(2);
  });
});

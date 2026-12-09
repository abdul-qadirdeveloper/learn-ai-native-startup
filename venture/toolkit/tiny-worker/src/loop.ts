// The agent loop: call the model; if it asks for a tool, run it and send the result back;
// stop when it answers, or when OUR caps say stop. The caps live in code, not in the prompt,
// because a confused model can ignore a prompt but can't ignore an if-statement.
import { lookupCategories, lookupCategoriesTool } from "./tool.ts";
import type { CallModel, Message } from "./model.ts";

export type StopReason = "answered" | "turn_cap" | "cost_cap";

export type TraceEntry = {
  turn: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  ms: number;
  finishReason: string;
  toolCalls: { name: string; input: unknown }[];
};

export type RunResult = {
  stopReason: StopReason;
  answer: string | null;
  totalCostUsd: number;
  trace: TraceEntry[];
  responses: unknown[]; // the raw model answers, saved so a test can replay this run
};

export type Options = {
  maxTurns?: number; // the turn cap
  maxCostUsd?: number; // the dollar cap
  pricePerMTok: { input: number; output: number }; // dollars per million tokens
};

const SYSTEM =
  "You are a bookkeeping assistant for small shops. Suggest one category for a bank line, " +
  "using only the business's own chart of accounts (look it up with the tool). Give the code, " +
  "the name, and one sentence on why. If nothing fits, say so; don't invent a category.";

export async function runWorker(task: string, callModel: CallModel, opts: Options): Promise<RunResult> {
  const maxTurns = opts.maxTurns ?? 5;
  const maxCostUsd = opts.maxCostUsd ?? 0.05;
  const tools = [lookupCategoriesTool];
  // The whole conversation is resent on every call: the model remembers nothing between calls.
  const messages: Message[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content: task },
  ];
  const trace: TraceEntry[] = [];
  const responses: unknown[] = [];
  let totalCostUsd = 0;

  for (let turn = 1; turn <= maxTurns; turn++) {
    const started = Date.now();
    const res = await callModel(messages, tools);
    responses.push(res);

    // Tokens are what we pay for: input (everything we sent) and output (what it wrote).
    const inputTokens = res.usage?.prompt_tokens ?? 0;
    const outputTokens = res.usage?.completion_tokens ?? 0;
    const costUsd = (inputTokens * opts.pricePerMTok.input + outputTokens * opts.pricePerMTok.output) / 1_000_000;
    totalCostUsd += costUsd;

    const choice = res.choices[0];
    if (!choice) throw new Error("Model response had no choices");
    const toolCalls = choice.message.tool_calls ?? [];
    trace.push({
      turn,
      inputTokens,
      outputTokens,
      costUsd,
      ms: Date.now() - started,
      finishReason: choice.finish_reason,
      toolCalls: toolCalls.map((c) => ({ name: c.function.name, input: safeParse(c.function.arguments) })),
    });
    messages.push(choice.message); // keep the model's turn in the conversation

    // Stop reason 1: the model answered (it asked for no tool).
    if (toolCalls.length === 0) {
      return { stopReason: "answered", answer: choice.message.content ?? "", totalCostUsd, trace, responses };
    }
    // Stop reason 2: the money cap. Checked before running more tools or calling again.
    if (totalCostUsd >= maxCostUsd) {
      return { stopReason: "cost_cap", answer: null, totalCostUsd, trace, responses };
    }
    // The model asked for a tool: our code runs it and sends the result back in the next call.
    for (const call of toolCalls) {
      const result =
        call.function.name === "lookupCategories"
          ? lookupCategories(safeParse(call.function.arguments) as { business?: unknown })
          : JSON.stringify({ error: `Unknown tool ${call.function.name}` });
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  // Stop reason 3: the turn cap. The model kept asking for tools and never answered.
  return { stopReason: "turn_cap", answer: null, totalCostUsd, trace, responses };
}

// Models sometimes send malformed tool input; we don't crash on it, we pass it on as-is.
function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return { unparsed: s };
  }
}

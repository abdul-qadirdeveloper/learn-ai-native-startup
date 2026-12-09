// One model call. Gemini and Groq both offer the OpenAI-style "chat completions" API,
// so the same code reaches either; only the URL, model name and key change.

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

// The parts of the response the loop reads. A real response has more fields; we keep them.
export type ModelResponse = {
  choices: { message: Message & { role: "assistant" }; finish_reason: string }[];
  usage?: { prompt_tokens: number; completion_tokens: number };
};

// The loop only depends on this shape, so a test can pass a fake that replays recorded answers.
export type CallModel = (messages: Message[], tools: readonly unknown[]) => Promise<ModelResponse>;

export function httpModel(baseUrl: string, model: string, apiKey: string): CallModel {
  return async (messages, tools) => {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, tools }),
    });
    // Never print the key or the request headers: only the status and the body of the error.
    if (!res.ok) throw new Error(`Model call failed: HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as ModelResponse;
  };
}

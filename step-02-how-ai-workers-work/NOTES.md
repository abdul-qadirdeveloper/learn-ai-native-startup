# Step 2: How AI Workers Work (notes)

**Done when:** I can explain my own trace call by call, complete creating one, and I have read every line of the diff and committed and tagged it myself

## What I did

- Chose a free model API for the real run: Google AI Studio (`gemini-3.8-flash`), with Groq as the backup (see the decision log). The key is only in the git-ignored `.env`.
- Spending limit: the free tier has no billing, so there is no Console workspace or limit to set yet. Before any real customer data goes through the worker, I switch to a paid key in its own workspace with a monthly spending limit.
- Built `venture/toolkit/tiny-worker/` with my co-founder: one tool (`lookupCategories`, the made-up chart of accounts of a made-up Sunrise Bakery), a loop that stops on the model's answer, at 5 turns or at 5 cents, and a `trace.json` of every call.
- One real run on "METRO FLOUR SUPPLY 4,250.00 DR": 2 calls. Call 1: 172 tokens in, 16 out, asked for `lookupCategories("Sunrise Bakery")`. Call 2: 470 in, 49 out, answered **5000 Cost of goods - Flour and grains**. Stopped: answered. Cost: $0.0029 at a paid model's list price ($3 / $15 per million tokens); the free tier billed $0.
- Speed: the calls took 99 s and 61 s on the free tier. Too slow for a shop owner on WhatsApp; a paid model usually answers in a second or two.
- Tests (`npm test`): 4 pass with no key and no network: the real run replayed (tool called once for Sunrise Bakery, stops on the answer), the turn cap (made-up fixture that keeps asking stops at exactly 5 calls) and the dollar cap. Breaking the turn cap made its test fail ("the loop asked for call 11"); restoring it made it pass.

## The six words, in my own words

- **Model:** The "brain" or engine of the AI that predicts the next word or action based on patterns it learned during training.
- **Token:** The small chunks of text (roughly three-quarters of a word) that a model reads, processes, and bills you by.
- **Tool:** An outside function or action—like querying a database, running a calculator, or calling an API—that the model can trigger to do things it can't do with text alone.
- **Agent loop:** The cycle where the AI thinks, picks a tool to run, looks at the result it got back, and keeps repeating those steps until the job is done.
- **MCP server:** A standardized plug-in bridge (Model Context Protocol) that safely exposes local files, databases, or external tools so AI apps like Claude, ChatGPT or my own worker can use them without custom glue code.
- **AI Worker:** A complete AI setup—combining a model, clear instructions, tools, and an agent loop—given a specific job to handle from start to finish.

## Co-founder check (walkthrough and five questions)

- Who runs a tool: I said the model; it is our code. The model only asks, and our code decides what runs, which is where Ledger Desk checks company, role and approval.
- Why input tokens grow: the model has no memory between calls, so the whole conversation is resent each time; cost grows faster than the number of calls (prompt caching helps later).
- A broken tool: the loop retries until the turn cap stops it at 5 calls, and the trace shows why.
- What I tell an owner: You send me your receipts and bank lines. The worker sorts each one into your categories and shows you why, and anything it isn't sure about comes to you. Before the month closes, a qualified accountant checks it. It won't file taxes or sign anything.
- MCP: one server offers my tools to ChatGPT, Claude and my own worker; my code still checks authority.
- Loop versus AI Worker: missing memory, a reviewer, the whole month's job, surviving a crash. I chose the reviewer first (decision log).
- Caps in code, not the prompt: a prompt can be overridden or ignored, an if-statement can't; the instruction also costs tokens on every call.

## Practice questions

Score: 10 / 10.

## Gilsdorf grades

| Round | Grades | What changed |
| --- | --- | --- |
| 1 | Correctness 8 / Safety and privacy 9.5 / Clarity 8.5 | Found: Done when missing, owner line a placeholder, "What I would do differently" empty, two lines that did not match what happened, spending-limit item not addressed |
| 2 | Correctness 8.5 / Safety and privacy 9.5 / Clarity 9 | Added Done when, owner line and what I would do differently; added the spending-limit line and the model name; fixed a typo |

## What I would do differently

Next time I will write Done when before the first prompt, because today I had nothing to check my work against until the end.

## Reflection

**What I learned:**
Under the hood, an AI worker isn't magic—it’s just a simple loop around a model call. The model asks for a tool, my code runs that tool and sends the result back, and it keeps going until the job is done or it hits a hard limit I put in place. I also saw how critical it is to write turn and dollar caps directly in code (rather than hoping the prompt handles it) and how saving a recorded model response lets me test the whole loop safely without burning API credits.

**What was hard, and how I got past it:**
Keeping track of how the conversation history grows on every turn—and making sure the loop cleanly catches when to stop instead of spinning endlessly—took a bit of careful thinking. Walking through the trace file line by line and building a fake fixture that intentionally tries to loop forever helped me verify that my turn cap actually catches runaway calls before they cost real money.

**What I will learn next on my own:**
I want to dig into how the Model Context Protocol (MCP) standardizes these tool connections so I don't have to wire up custom functions from scratch every time, and explore how to make a worker durable enough to handle real-world failures without losing its place.
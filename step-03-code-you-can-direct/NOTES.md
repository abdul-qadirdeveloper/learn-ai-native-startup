# Step 3 notes: Code You Can Direct

**Done when** SPEC.md and my failing tests are committed before any code, match.ts passes every test without Claude changing them, REVIEW.md names a mistake I caught, and step-03-done is tagged and pushed.

## What I did

- Built `venture/toolkit/match-bank-line/`: match each bank line to one recorded transaction, or return NO_MATCH or NEEDS_HUMAN.
- `SPEC.md`: inputs, outputs, rules in a fixed order, 21 cases plus a list of items deferred with reasons. Claude checked it twice for missed cases and unclear rules; I decided what to add. Help I used: I used help from AI assistant in writing this.
- `match.test.ts`: 13 tests, committed and pushed **before any code** (`dd7a290 step-03: spec and failing tests`). The run failed with "Cannot find module ./match.ts".
- `match.ts`: written by Claude; 13/13 passed, typecheck clean, test file unchanged.
- `REVIEW.md`: the checklist, plus the mistake I caught: the split-payment loop returned the **first** pair it found, so with three invoices it guessed, which breaks "never guess". Also: references ignored in splits, an overpayment counted as a "bank fee", and rule 5a, rule 5b, rule 2 with two candidates and `REFUND-12` were untested.
- Fixes: I updated the spec and wrote tests 14 to 21 first (4 failed, 4 passed because the code existed but was untested), committed them (`2e77d86`), then Claude fixed `match.ts`: 21/21.
- Talk-through: a false MATCH is the worst failure. I added test 22, an invariant over 200 seeded random bank lines. It passes, and it failed when I widened the date window to 30 days, so the guard works.
- Decision log: 4 rows (three outcomes, what to fix now and later, the invariant test, the bank reference format assumption).

## TypeScript reading exercises

Six ideas (types, type shapes and unions, async/await, modules, Vitest tests, reading a failing test). Strong on syntax; I had to learn to say what a type *means*, not only what it is called. My first test copied the worker's test (model, async) when the matcher needs neither.

## Gilsdorf grades

- Round 1: correctness 9.0 (22/22 tests and type check clean, but SPEC.md didn't describe test 22 and REVIEW.md didn't say what happened to each finding); safety and privacy 9.0 (no secrets, synthetic data, but one test name looked like a real brand); clarity 9.0 (grades and missed domains not recorded).
- Round 2: I renamed the test party to "Fictional Steel Co" and confirmed no test name is a real contact; Claude added case 22 to SPEC.md, a Resolution table to REVIEW.md and these grades. Tests 22/22, type check clean.
- Final: correctness 9.5, safety and privacy 9.5, clarity 9.5. Tenant isolation: not applicable yet (no product or companies until step 19).

## Practice questions
10 out of 10, answered without AI before opening the answers. No misses (all ten are Domain 1, objective 1.2).
## What I would do differently

Next time, I wouldn't jump straight into writing the tests right after drafting my first version of SPEC.md. I'd spend a bit more time pressure-testing the spec first—thinking through weird, real-world bookkeeping edge cases like duplicate transactions on the same day or partial refunds before locking anything in. Having a tighter spec upfront saves a lot of back-and-forth later when reviewing the AI's code.

I'd also make sure to run just the specific failing tests while iterating on fixes instead of running the whole suite every time, and save the full test run for right before I'm ready to commit.

## Reflection

**What I learned:**
I learned that when an AI writes most of the code, my real job isn't typing—it's writing a clear one-page spec and failing tests *before* any code exists. That way, I stay in control of what "done" actually looks like, and the AI can't quietly cut corners or change my tests just to make them pass.

**What was hard, and how I got past it:**
Thinking through all the messy edge cases upfront—like duplicate amounts, split payments, or wrong currencies—before seeing any code was tough, and it was tempting to just let the AI generate everything at once. I got past it by sticking to the checklist: writing the tests by hand first, watching them fail, and carefully reviewing the AI's code against my spec to catch what it missed.

**What I will learn next on my own:**
Next, I'm going to read through [The TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html) and the [Vitest](https://vitest.dev/guide/) docs to get much faster at spotting type mismatches and reading complex async functions without needing the AI to translate every line for me.
# Step 1: Your founder workspace (notes)

**Done when:** my `venture/` folder has its `CLAUDE.md`, decision log and founder bio, Claude Code can't commit or push, and I have read every line of the diff and committed and tagged it myself.

## What I did

- Learned what a fork, a clone, a diff, a commit and a push are, using this repo as the example.
- Set least access in `.claude/settings.json` (see below).
- Created `venture/`: `CLAUDE.md` (name, two sentences, rules, how Claude works with me), `AGENTS.md` (points Codex to `CLAUDE.md`), `docs/decision-log.md`, `evidence/.gitkeep`.
- Wrote a four-part brief and improved my founder bio in Dr. Gilsdorf rounds.
- Was interviewed by my co-founder (ten questions); the agreements and three biggest unknowns are in the decision log.

## Least access: what Claude may do

- **Without asking:** read files, edit files (`acceptEdits` mode), run tests (`npm test`, `npm run test`, `npx vitest`).
- **Must ask first:** deleting (`rm`, `rmdir`, `git rm`, `git clean`, `Remove-Item`), installing (`npm install`, `npm i`, `npm add`), deploying (`wrangler deploy`).
- **Never:** `git commit`, `git push` (deny rules).
- **Limit:** these rules match the usual command text, so a different form (such as `git -C . push`) could slip past. My real check is reading every diff in GitHub Desktop before I commit.
- Checked with `/permissions` in Claude Code: _yes / not yet_

## Founder bio: Dr. Gilsdorf grades (clear / specific / honest about gaps)

| Round | Grades | What changed |
| --- | --- | --- |
| 1 | 7 / 7 / 7 | First draft: full tech stack, a revenue figure and an expired certificate, over 400 words |
| 2 | 8.5 / 8.5 / 8.5 | Cut to what matters for Ledger Desk; removed the expired AWS certificate and the revenue figure |
| 3 | 9 / 9 / 9.5 | Added concrete gaps (no accountant, no owners spoken to, pricing unknown); under 300 words |
| 4 | 9 / 9.5 / 9.5 | Added what I saw on my projects: shops keep registers or Excel and try to keep double entry |

Evidence: each section makes one point (clear); real numbers such as 2006, a team of six, 80+ engagements, 34 tenant companies (specific); "I'm not an accountant" and "I haven't yet spoken to a single small-business owner" (honest). Still short: "Who I am" is one dense paragraph.

## What I would do differently

- Write my four-part brief myself before asking for any example, then ask AI only to critique it.
- Keep the owner's exact words separate from my own interpretation, from the first conversation.

## Practice questions

Score: 10 / 10

## Reflection

**What I learned:** I learned how to set up my founder workspace using GitHub Desktop and Claude Code so I stay in full control of every change. Instead of letting the AI push code blindly, I learned to enforce least-access permissions, define standing rules in `CLAUDE.md`, and read every line of a diff before committing it myself.

**What was hard, and how I got past it:** It was tricky at first to balance giving Claude enough freedom to work quickly without letting it take risky actions like committing or deleting files on its own. I got past this by separating what the AI is allowed to do (reading and editing) from what requires my explicit approval, and by using structured four-part briefs with graded rounds instead of vague prompts.

**What I will learn next on my own:** Next, I want to explore how to connect a second AI model like Codex in a fresh session to get an unbiased, independent review of my plans and drafts before I finalize them.
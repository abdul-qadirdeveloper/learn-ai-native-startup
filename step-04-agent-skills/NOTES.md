# Step 4 notes: Agent Skills

**Done when:** Both the founder and expert skills are written and tested so Claude loads each skill on its three matching inputs, skips it on the look-alike request, and produces outputs matching rules and examples that the expert has approved.

## What I did

- **Founder skill: `interview-debrief`** (`venture/skills/interview-debrief/`). I first picked `competitor-teardown` and switched; see the decision log.
- **Expert skill: `business-or-personal`** (`venture/skills/business-or-personal/`). Our accountant (a practising ACCA accountant; name kept out of the repo, with their permission to be described this way) answered my question sheet (`accountant-questions.md`) in writing (`accountant-ansewrs.md`). Claude drafted the skill from those answers and marked every inferred line. The accountant then:
  - added the evidence policy for rule 5 (prepared with the help of AI, and sent by the accountant as their own statement);
  - corrected an earlier answer: a bank statement line alone is not evidence, so the skill asks for the receipt;
  - set the small-amount limit as per business (usually about PKR 2,000);
  - confirmed that every rule's source is their experience.
- **Expert approval:** the accountant approved the whole skill on 12 Dec 2026.
- Both skills are copied to `.claude/skills/` (Claude Code) and `.agents/skills/` (Codex).

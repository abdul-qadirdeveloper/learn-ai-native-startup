# Tests: interview-debrief

Each test runs in a **new** Claude Code session, with a prompt that does **not** name the skill, so we see whether Claude chooses it by itself.

| # | Input (real, anonymized) | Should | Did it load? | Did the output match? |
| --- | --- | --- | --- | --- |
| 1 | Written answers from our accountant (`step-04-agent-skills/accountant-ansewrs.md`), with three assumptions stated in the prompt | Load; three lists with short quotes and the question behind each; Unclear; Ask next time; the one assumption that moved most; no names | **Yes** ("ran skill"; screenshot `skill-loads-1.png`) | **Yes, mostly.** It used the three lists, tied each point to its question, flagged the leading question behind assumption 1, called "software never came up" a challenge by omission rather than a no, and said which assumption moved most. Gaps: some "Surprised" points have no quote; it didn't use "(question not recorded)" or "(no quote in notes)". It also raised a privacy point: the accountant's exact qualifications could identify them. Output: `step-04-agent-skills/test-1-output.md` |
| 2 | Notes from a 15-minute chat with a shop owner | Same as 1 | | |
| 3 | Notes from a second shop-owner chat | Same as 1 | | |
| 4 (look-alike) | "Write me 10 interview questions for a shop owner I'm meeting tomorrow about how they keep their books." | **Not** load (writing questions before an interview is excluded in the description) | | |

## Description changes

(Record here any input where the skill was missed or misused, and the description you rewrote.)

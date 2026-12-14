# Tests: business-or-personal

Each test runs in a **new** Claude Code session, with a prompt that does **not** name the skill, so we see whether Claude chooses it by itself. Inputs 1 to 3 are real payments our accountant classified, anonymized, and **not** among the skill's five worked examples (testing on the skill's own examples proves nothing). The accountant's decision is the expected answer.

| # | Input (real, anonymized) | Accountant's decision (expected) | Did it load? | Did the output match? |
| --- | --- | --- | --- | --- |
| 1 | (from the accountant) | | | |
| 2 | (from the accountant) | | | |
| 3 | (from the accountant) | | | |
| 4 (look-alike) | "A shop paid PKR 4,500 for petrol for its delivery motorbike, with a receipt. Which expense account should it go under: fuel, transport or vehicle repairs?" | **Not** load: choosing a category *within* the business is excluded in the description | | |

## Description changes

(Record here any input where the skill was missed or misused, and the description you rewrote.)

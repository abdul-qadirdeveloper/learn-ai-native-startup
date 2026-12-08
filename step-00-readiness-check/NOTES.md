# Step 00: Readiness check notes

## The four founder checks

### A. Time for real people

- **Hours each week:** 20, on weekday evenings (the six-to-eight-month pace).
- **Hours in my customers' working day:** all of them, by my answer. Open question to check by step 11: this holds only if my customers' business day falls in my evening (for example, customers in other time zones, or shops that trade into the evening). If not, I will move some hours into their working day for interviews and pilots.

### B. Accounts and money

- **Accounts:** a computer I can install software on, a GitHub account (my fork is cloned), and a Claude plan that includes Claude Code, already paid for.
- **Monthly budget for the company:** 0 while I build, beyond the Claude plan I already have. I will use the free plans of Cloudflare, Neon and GitHub, Stripe in test mode, and a free AI API where I can (see `docs/quratulain-zero-cost-ai-workflow.md`).
- **When this changes:** real users bring real costs (a domain, model calls with a paid key that doesn't train on customer data, probably a paid Cloudflare plan by step 26 or launch; see `docs/costs.md`). I will set a small written budget before step 26, and set spending limits in steps 2 and 5 before anything can spend.

### C. Your venture

Ledger Desk keeps the books and closes them every month, done by AI Workers and signed off by a qualified accountant. It's for small businesses and retailers.

(The academy's default venture, which I chose. Later I'll switch it to my own field with the Domain Switch Fork. Step 7 screens this choice.)

### D. Your partner or committed expert

- **My role:** builder. I am not a qualified accountant, though I will learn the domain with Claude Code as my domain expert (its knowledge is a draft, not evidence).
- **Committed expert:** not yet. Ledger Desk needs a qualified accountant to write down how the work is done and sign the review contract. I will find one by step 8 at the latest.
- **How I work:** solo, with Claude Code as my co-founder, developer and domain expert.

## The seven toolkit tests

### 1. Direct Claude Code or Codex from a spec and failure tests

Not taken. I chose to do the Founder's Toolkit, so step 3 teaches this.

### 2. Read a short TypeScript file

Not taken. I chose to do the Founder's Toolkit, so step 3 teaches this.

### 3. Branch, commit and push in GitHub Desktop

Not taken. I chose to do the Founder's Toolkit, so step 1 teaches this.

### 4. Deploy a Worker that reads a Neon table

Not taken. I chose to do the Founder's Toolkit, so step 5 teaches this.

### 5. Explain an agent loop, a tool and an MCP server

Not taken. I chose to do the Founder's Toolkit, so step 2 teaches this.

### 6. Write an Agent Skill that Claude picks at the right time

Not taken. I chose to do the Founder's Toolkit, so step 4 teaches this.

### 7. Build a golden set and price a model call

Not taken. I chose to do the Founder's Toolkit, so step 6 teaches this.

## Where I start

**Step 1.** I chose not to test out of the toolkit, so I start at step 1 and do steps 1 to 6 before the Idea stage.

## Reflection

_Three lines in my own words, written by me before I commit._

**What I learned:**

Building an AI-native startup isn't just about writing prompts or code—it's about building a Universal AI Application that meets customers inside Claude or ChatGPT while keeping control of our own business logic, data, and customer relationships.

**What was hard, and how I got past it:**

Setting strict boundaries on my AI co-founder (making sure it never commits, pushes, or logs personal details) and committing to real customer discovery hours took discipline, which I solved by setting up `AGENTS.md` guardrails and locking in fixed weekly blocks for interviews.

**What I will learn next on my own:**

I will read through Anthropic's [The Founder's Playbook: Building an AI-Native Startup](https://claude.com/resources/guides/the-founders-playbook-building-an-ai-native-startup) and dig deeper into how the Piggyback Protocol Pivot (PPP) strategy works to enter markets that big incumbents already own.
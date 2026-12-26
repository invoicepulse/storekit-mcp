# Storefront MCP toolkit

An open-source online store that a merchant runs by talking to an AI assistant. Each merchant deploys their own copy into their own Cloudflare account and sells worldwide. It is built on [minshop](https://github.com/ddyy/minshop) (MIT) and goes further: more designs, switchable without a rebuild, and full store management over MCP. The name "StoreKit MCP" is being replaced.

## One orchestrator, one chat per task

- **The orchestrator chat** plans. It splits the project into tickets, tells the maintainer which chats to open, in what order and which can run in parallel, and hands over a paste-ready prompt for each. It leaves the building to the other chats.
- **Every other chat does one ticket**, then stops. Tickets whose blockers are all closed run in parallel; a blocked ticket waits for its blockers to be merged.
- **The ticket and this file are the handover.** A new chat starts from them, with no summary of earlier chats needed. When finished, comment on the ticket with what changed and what the next chat should know.

`gh issue list` shows where the project stands.

## Keep the maintainer posted

- **Do your one task, then stop and report**: what is done, what is not, and what should go to another chat.
- **Report at least every 10 minutes while working**, in a line or two: what just finished, what is next.
- **Being given a ticket is the go-ahead to finish that ticket.** Anything beyond it that could run longer than 10 minutes needs a yes first, with an estimate.
- **Give every background job and subagent a 10-minute limit.** At the limit, stop it and report what it produced.
- **Research only what blocks the ticket.** Answer it with a quick check of the code or official docs, then build.

## Subagents and skills

- **Run subagents in parallel** when a ticket has independent parts, such as separate files, or code and its review. Give each its own files to change. Do small or sequential work yourself.
- **Use a skill when it fits the work**, and carry on without one when it would not help. `/ask-matt` maps which skill suits which situation. Usual fits: `/implement` for a ticket, `/tdd` for logic, `/impeccable` for storefront design, `/diagnosing-bugs` for a stubborn bug, `/code-review` before merging, `/security-review` for admin access, payments and MCP tokens.
- Some skills only run when the maintainer types them. When one of those would help, say which and why.

## Read before you

- **plan or write a ticket**: `docs/brief.md`, the goal, scope and decisions.
- **name something or revisit a choice**: `CONTEXT.md` (the glossary) and `docs/adr/` (decisions and their reasons), where they exist.
- **rely on a Cloudflare or MCP limit**: `docs/research/`, first-pass notes that nobody has double-checked. They predate the move to minshop, so where they disagree with the working code, follow the code.

## Working alongside other chats

Several chats work on this repo at once, some in Claude Code and some in Codex, and none can see another's transcript. The repo and its issues are the only shared memory.

- **Claim a ticket before anything else.** Take an open, unassigned ticket whose blockers are all closed, then run `gh issue edit <number> --add-assignee @me`. An assigned ticket is taken.
- **Build in your own worktree**, on a branch named `ticket/<number>-<slug>` cut from the latest `origin/main`. Finish with a pull request that says `Closes #<number>`.
- **Write down what you settle, in the same piece of work.** A term goes in `CONTEXT.md`, a hard-to-reverse choice in `docs/adr/`, a change of scope in `docs/brief.md`.
- **When you find work outside your ticket**, open an issue for it and carry on.
- **Merge your own pull request** once tests and code review pass. Changes to admin access or the database wait for the maintainer.

## Rules for this project

- **Everything committed here becomes public, history included.** Tokens, real merchant or customer data, and the maintainer's personal details stay out of the repo and its issues.
- **Credit what we reuse.** minshop is credited in the README and its licence notice stays in the repo. Adapted template code keeps its licence notice, and `THIRD_PARTY_NOTICES.md` records its source and commit.
- **Describe only what works.** The README, the storefront and the tool descriptions claim only what has been tested, and say what has not.
- **Build for every country.** Currencies, addresses, phone numbers and dates work worldwide.

## Agent skills

### Issue tracker

Specs and tickets are GitHub issues, handled with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: one `CONTEXT.md` and one `docs/adr/` at the root. See `docs/agents/domain.md`.

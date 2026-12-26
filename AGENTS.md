# Storefront MCP toolkit

An open-source toolkit for running a small online store by talking to an AI assistant. Each merchant deploys their own copy into their own Cloudflare account, manages it over MCP, and receives orders as prefilled WhatsApp messages. "StoreKit MCP" is a working title.

## Stages

| Stage | Skill | What it leaves behind |
| --- | --- | --- |
| 1. Decide | `/grill-with-docs` | `CONTEXT.md`, `docs/adr/` |
| 2. Specify | `/to-spec` | the spec, as a GitHub issue |
| 3. Split | `/to-tickets` | one GitHub issue per ticket, linked by what blocks what |
| 4. Build | `/implement`, one ticket per chat | one pull request per ticket |
| 5. Release | `/code-review` against the spec | `v0.1.0` |

Application code starts at stage 4, from a ticket. Run `gh issue list` to see where the project stands: until tickets exist, the output of a chat is a decision, a research note or a throwaway prototype.

## Read before you

- **plan, design or write a ticket**: `docs/brief.md`, the original requirements for v0.1.
- **name something or revisit a choice**: `CONTEXT.md` (the glossary) and `docs/adr/` (decisions and their reasons).
- **rely on a limit, version or behaviour of Cloudflare, MCP or WhatsApp**: `docs/research/`, facts checked against official sources, each file dated.

## Working alongside other chats

Several chats work on this repo at once, some in Claude Code and some in Codex, and none can see another's transcript. The repo and its issues are the only shared memory.

- **Claim a ticket before anything else.** Take an open, unassigned ticket whose blockers are all closed, then run `gh issue edit <number> --add-assignee @me`. An assigned ticket is taken.
- **Build in your own worktree**, on a branch named `ticket/<number>-<slug>` cut from the latest `origin/main`. Finish with a pull request that says `Closes #<number>`.
- **Write down what you settle, in the same piece of work.** A term goes in `CONTEXT.md`, a hard-to-reverse choice in `docs/adr/`, a change of scope in a comment on the spec issue.
- **When you find work outside your ticket**, open an issue for it and carry on.

## Rules for this project

- **Everything committed here becomes public, history included.** Tokens, real merchant or customer data, and the maintainer's personal details stay out of the repo and its issues.
- **Credit what we reuse.** Adapted template code keeps its licence notice, and `THIRD_PARTY_NOTICES.md` records its source and commit.
- **Describe only what works.** v0.1 hands an order request to WhatsApp: the merchant confirms stock, delivery and payment in the chat. The README, the storefront and the tool descriptions say exactly that.

## Agent skills

### Issue tracker

Specs and tickets are GitHub issues, handled with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: one `CONTEXT.md` and one `docs/adr/` at the root. See `docs/agents/domain.md`.

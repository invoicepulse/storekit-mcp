# Domain docs

This repo has a single context: one glossary and one set of decisions at the root.

- **`CONTEXT.md`** is the glossary. Read it before exploring the code or naming anything.
- **`docs/adr/`** holds decisions and their reasons. Read the ones that touch the area you are about to work in.

If either is missing, carry on without mentioning it. `/domain-modeling` creates them when a term or decision is settled.

## Use the glossary's words

When you name a domain concept (an issue title, a test name, a tool name, a UI label), use the term as `CONTEXT.md` defines it, not a synonym it lists under _Avoid_. A concept with no entry is a signal: either the project has another word for it, or the glossary has a gap to fill with `/domain-modeling`.

## Flag conflicts with a decision

When your work contradicts an ADR, say so openly instead of overriding it:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_

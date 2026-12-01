# 0007. Public repository, all rights reserved

- **Status:** Accepted
- **Date:** 2026-12-01
- **Supersedes:** the licence part of [0006](0006-english-mit-no-personal-data.md) ("MIT if public").
  Its other decisions (English in the repo, personal data never in the repo) still stand.

## Context

Protecting `main` (plan step 0.4: no direct pushes, a PR and green CI to merge) needs a branch ruleset.
GitHub only enforces rulesets on private repositories on paid plans (Pro, Team, Enterprise); on GitHub
Free they are enforced on public repositories only. So the repository goes public now, earlier than planned.

0006 said "MIT if public". MIT lets anyone use, copy, modify and sell the code, including in a competing
app, as long as the copyright notice is kept. That does not fit the owner's goals: the code is his, and he
may sell the product to a company one day, which is worth more if nobody else holds a free licence to it.

Options considered:
- **MIT** (0006): fully open. Rejected for the reasons above.
- **AGPL-3.0**: open source with copyleft; anyone who uses it must publish their code too, and the owner
  can still relicense it. Still lets others run and change the code freely.
- **PolyForm Noncommercial**: free use, no commercial use without permission. Source-available, not open
  source.
- **No licence, all rights reserved**: the code can be read, and nothing else is allowed without permission.

## Decision

The repository is public with **no licence granted: all rights reserved**. A `LICENSE` file says so in
plain words; the README's licence section points to it. The bundled fonts keep their own SIL Open Font
License, with each licence text next to its font.

Before going public, the whole git history and the issues were checked for personal data: no file from
`data/`, no database, backup, log, export or secret was ever committed, and the screenshots in `docs/` come
from the demo.

## Consequences

- Anyone can read the code; nobody may reuse it without the owner's written permission. A licence protects
  legally, not technically: ideas and approaches visible in the code can still be learned from.
- Outside contributions are not expected. If they come, each needs the owner's explicit agreement, since a
  contributor keeps the rights to their own work unless they assign or license them.
- Moving later to a more open licence (MIT, AGPL) is easy and can be done any time with a new ADR. The
  reverse is not: code once released under an open licence stays usable under it.
- Everything pushed is public from now on, so the personal-data rules (0006, `.gitignore`, the pre-commit
  hook and the CI check) matter even more. Issues and PRs are public too: describe metrics in general terms,
  never with the owner's own values.
- This is not legal advice; the wording can be reviewed by a lawyer before a sale or a public release.

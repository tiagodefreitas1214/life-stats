# 0006. English in the repo, MIT if public, personal data never in the repo

- **Status:** Accepted; the licence part ("MIT if public") is superseded by
  [0007](0007-public-source-all-rights-reserved.md)
- **Date:** 2026-12-01

## Context

The repository may go public one day, and future contributors (including AI coding sessions) will read it.
It needs one working language, a clear licence if it is published, and a firm line between code and the
user's personal log.

Today:
- Code, docs and commits are in English.
- The README says "All rights reserved", because the repository is private.
- `data/` (the log, config, settings, backups) is kept out by `.gitignore`, and a pre-commit hook
  (`.githooks/pre-commit`) refuses commits holding personal data even when added with `git add -f`.

## Decision

- **English** for everything in the repo: code, comments, identifiers, commit messages, branches, issues, PRs
  and documentation.
- **MIT licence if the repository goes public.** Until then it stays private and all rights are reserved.
  Going public means: add a `LICENSE` file (MIT), update the README's licence section, and check that the
  bundled fonts' SIL Open Font License texts are still next to them.
- **Personal data never enters the repo.** That covers `data/`, databases, backups, logs, exports, `.env` files
  and secrets. `.gitignore` and the pre-commit hook enforce it and are never weakened. Tests and the demo use
  made-up data in temporary folders only. Screenshots in `docs/` come from the demo.

## Consequences

- One language makes the repo readable for anyone, and keeps issues and commits searchable.
- MIT is simple and permissive: anyone may reuse the code, with no warranty. The fonts keep their own
  licence (OFL).
- Before going public, the git history must be checked for anything personal, since a commit is public
  forever once pushed.
- The hook only runs where it is turned on (`git config core.hooksPath .githooks`, once per clone). A CI check
  that does the same on every PR would close that gap; that is left for later.

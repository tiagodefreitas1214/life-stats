---
name: work-a-phase
description: How to work a whole phase of the engineering plan, or several of its steps, handed over in one prompt - one plan round with every question, then issue, branch, tests, PR and merge for each step, and a report at the end. Use it when the user pastes a phase's prompt, names a phase or a milestone to build, or asks to carry on with one.
---

# Working a whole phase

The user may hand over a whole phase of the engineering plan in one prompt. Do everything you can yourself (commands,
code, tests, issues, PRs, merges); leave to the user only what truly needs them. The hard rules of the root `CLAUDE.md`
hold in every step.

1. **Plan round, nothing written yet.** Read the root `CLAUDE.md`, the index of decisions (`docs/adr/README.md`) and
   only the ADRs the phase touches, `docs/dev-setup.md`, the phase's file in `docs/plans/` and its issues
   (`gh issue list --milestone "<phase>" --state all`); skip steps whose issue is closed. For each screen the phase
   changes, read `docs/specs/design.md`, its file in `docs/specs/design/` and its guide. Give one plan for the whole phase: the steps in order,
   each with the files it changes, its tests and what you will run; then what only the user can do (an admin prompt, a
   window, a command on their own data, a decision). Ask every question at once, then wait for the OK.
2. **Run** every step without pausing between them:
   - the issue (create it if missing: label `plan-step`, milestone = the phase) and a branch;
   - code and tests. **A step that changes how a folder works updates that folder's `CLAUDE.md` in the same PR**, and one
     that decides how a screen looks or behaves updates its document in `docs/specs/`;
   - before pushing, `npm run check:quick` in `web/`; **when the step changes a screen, also that screen's end-to-end
     spec** (`npm run e2e -- e2e/<screen>.spec.ts`); `cargo test` when it changes `desktop/`. CI runs every suite;
   - Conventional Commits, push, a PR with `Closes #N`, and `gh pr merge --auto --squash --delete-branch` (it merges only
     when every check is green); once merged, `git switch main` and `git pull`.

   Fix a red check on the same branch; after two failed fixes, stop and report.
3. **Stop and ask first** before anything that would read or change the user's data (see the hard rules), installing
   software (say what and why, so the user can accept the admin prompt), changing repository or account settings,
   deleting anything outside the repo, and any dependency or decision not in the approved plan (it needs an ADR).
4. **Report** one line after each merged PR (step, PR, what changed); at the end, what the user must check by hand and
   anything left open.
5. **Long sessions:** if the context is filling up, finish the current PR and say so. A new session with the same prompt
   resumes from the issues still open.

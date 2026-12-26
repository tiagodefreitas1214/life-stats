# 0023. A yes or no can stay blank

- **Status:** Accepted
- **Date:** 2026-12-26
- **Extends** [0015](0015-goals-defaults-and-schema-version-2.md): what each answer offers on a day with nothing
  logged. How a day is read, and what is stored, don't change.
- The design is "When nothing is logged" in [`docs/specs/metric-creator.md`](../specs/metric-creator.md).

## Context

ADR 0015 gives an optional yes or no a single rule: a day with nothing logged is a No. That is right for "Exercise",
where not saying anything means it didn't happen. It is wrong for "Did my back hurt?" or "Slept at home": a week away
from the app becomes a week of answers nobody gave, and Stats, the weekdays and the links between metrics all count
them. The only way out was to make the metric required, which then asks for every one of those days.

The other answers already have the choice: an amount, a rating and levels can stay blank. And the creator asked it in
two controls, "Required" and "If nothing is logged", though it is one question.

## Decision

We will let an optional yes or no stay blank, and ask one question for every answer: **what if you log nothing one
day?** It counts as something, it stays blank, it repeats the last value, or an answer is required.

- **A blank yes or no reads like any other blank.** It is left out of averages, weekdays and links; it neither adds to
  a streak nor breaks it; under "none at all" it is neither a clean day nor a slip; it is not listed in the days to
  fill in. A week that asks for three days still asks for three.
- **On the Log it has both answers,** as a required one does. With one tap, a No couldn't be told from a blank.
- **Nothing changes by itself.** A new yes or no still starts as No. Existing metrics and templates keep their rule.
  An edit starts from a day, and the days before it keep theirs.
- **Levels where more is better start blank,** so a forgotten night isn't the worst one. This is only where a new
  metric starts: the user can pick either.
- **"None at all" still starts as required,** as before, unless the user picked another choice.

It is stored in the two columns that exist, `required` and `when_blank`. The schema already allowed `blank` for any
answer: only the check of a definition refused it for a yes or no. There is no new schema version.

## Consequences

- A yes or no can say "I don't know" about a day, and its share of days is over the days with an answer.
- A file exported with such a metric is refused by a version of the app from before this one.
- With a blank rule, a user who only ever answers the days it happened sees "10 of 10 days". That is what the choice
  means, and the creator says it beside it: in Stats those days have no information.
- History has one entry in words for the two columns, and its Undo brings both back.

# 0001. Supabase in the EU (Frankfurt) as the backend

- **Status:** Accepted (target, not built yet)
- **Date:** 2026-12-01

## Context

Life Stats today is a single-computer app: a local Python server and one SQLite file in `data/`. The user
wants the same log on several devices (desktop and phone), which needs a server that holds each user's data
and knows who they are.

The log is personal and can include health and mood data, so where it is stored and who can reach it matter.
The user is in the EU, so EU hosting keeps the data under GDPR and avoids transfers outside the EU.

What the backend has to provide:
- a relational database that fits the existing model (days, metrics, events)
- user accounts and sign-in
- per-user isolation enforced by the database itself, not only by app code
- a managed service, so one developer doesn't have to run servers

Options considered:
- **Self-hosting Postgres** with a custom API: full control, but auth, backups and security are all ours.
- **Firebase**: a NoSQL model that fits the data poorly, and Google-specific.
- **Supabase**: managed Postgres with auth and row level security built in, an EU region, open source
  (can be self-hosted later if needed), and supported by PowerSync (see 0002).

## Decision

We will use **Supabase**, hosted in the **EU (Frankfurt, `eu-central-1`)**, as the backend:

- **Postgres** holds each user's entries, events, skipped values, config and settings.
- **Supabase Auth** handles accounts and sign-in.
- **Row level security (RLS)** is on for every table that holds user data. Every row carries its owner's user
  id, and policies only let a user read and write their own rows.

This comes later in the plan. The app stays fully local until then, and must keep working without an account.

## Consequences

- Sync across devices becomes possible, and accounts and backups are handled by the provider.
- Isolation between users is enforced in the database, so a bug in app code can't leak another user's rows,
  as long as the RLS policies are right. **RLS policies need tests**, like any other code.
- Data stays in the EU.
- We depend on a third-party service, with its pricing, limits and availability. The data is still plain
  Postgres, so moving away (or self-hosting Supabase) stays possible.
- The provider can technically read the data. See 0005 for why we accept that.
- A schema for Postgres has to be designed from the current SQLite tables. The `entries.data` JSON column
  needs a decision then: keep JSON or normalise. That will be its own ADR.

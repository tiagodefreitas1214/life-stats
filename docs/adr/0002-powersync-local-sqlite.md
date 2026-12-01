# 0002. PowerSync: SQLite on every device, synced with Supabase

- **Status:** Accepted (target, not built yet)
- **Date:** 2026-12-01

## Context

Life Stats is used every evening, often on a phone, so it must work **offline** and feel instant. Saving
a day must never wait on the network. Today the app is offline by nature: one SQLite file on one computer.

With several devices (see 0001) the same log has to live on each of them and stay in step, including edits
made offline on two devices.

Options considered:
- **Online only**, every read and write goes to Supabase: simple, but no offline use and slow on bad
  connections.
- **Our own sync** between local SQLite and Postgres: full control, but sync with conflicts is hard to get
  right, and a bug could lose data.
- **PowerSync**: a sync layer built for Postgres/Supabase that keeps a local SQLite database on each device,
  queues local writes and uploads them, and streams server changes down. It has SDKs for web, React and
  Capacitor/mobile.

## Decision

We will use **PowerSync** so that every device keeps a **local SQLite** database, synced with Supabase.

- The app reads and writes the local database, and sync runs in the background.
- The UI never talks to PowerSync, Supabase or the network directly. It goes through a **Repository
  interface** (for example `getEntries(from, to)`, `saveDay(day, values)`, `addEvent(...)`).
- The first implementation of that interface wraps today's HTTP API, so the UI can move over before sync
  exists. The PowerSync implementation replaces it later, without UI changes.

## Consequences

- Offline use and instant saves, on every device.
- The Repository interface makes storage swappable and lets the UI be tested with an in-memory fake.
- The UI moves away from calling `/api/...` with `fetch` over time. The Python server becomes one
  implementation behind the interface, then is retired once the apps replace it.
- Conflicts need a rule. Default: the last write to a day wins, per day. Anything finer is its own ADR.
- Another dependency and service to learn, configure and pay for. Sync rules must stay in line with the RLS
  policies (0001), so users only ever receive their own rows.
- The local database is a second copy of personal data on each device (see 0005).

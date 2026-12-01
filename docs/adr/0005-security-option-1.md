# 0005. Security: option 1, with no end-to-end encryption

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Once data syncs (0001, 0002), a personal log (habits, sleep, mood, health and life events) leaves the
user's computer. We need a security level that fits that data and that one developer can build and keep
correct.

Two broad options:
1. **Standard protection**: encryption in transit and at rest, strict per-user isolation, and strong sign-in.
   The provider could technically read the data, but access is controlled and the data stays in the EU.
2. **End-to-end encryption (E2EE)**: data is encrypted on the device with a key only the user holds, so the
   server only stores ciphertext. This brings key management and recovery (a lost key means lost data), and
   the server can't query, filter or check data. It also clashes with row-based sync rules (0002) and makes
   every feature harder.

## Decision

We take **option 1**:

- **TLS** for all traffic between apps, PowerSync and Supabase. Never plain HTTP to a remote host.
- **Encryption at rest** from the provider's disk encryption (Supabase, PowerSync).
- **Per-user isolation** with row level security on every table holding user data (0001), and sync rules that
  match it (0002). Both are tested.
- **Optional 2FA** (TOTP) for accounts.
- **No end-to-end encryption.**

The local app keeps today's protections: it listens on 127.0.0.1 only, rejects other `Host` headers, and needs a
JSON body for actions such as shutdown.

## Consequences

- Simple to build and run, and features that need the server to read data (sync rules, queries) keep working.
- Users can recover their account without losing data.
- **The provider can technically read the data.** RLS, EU hosting (0001) and access controls limit that, but
  don't remove it. This should be stated plainly in the privacy notes when accounts arrive.
- The local SQLite copy on each device (0002) is protected only by the device's own security (its lock
  screen and disk encryption).
- Moving to E2EE later is possible but would be a large change. It would need its own ADR superseding this one.
- Secrets (API keys, signing keys) live in environment files or the platform's secret store, never in the repo
  (0006).

# Readiness, recovery and CI

## Why this change matters

Before this follow-up, the Book Store API started its listener immediately and logged MongoDB connection errors asynchronously. A successful `GET /` did not mean a database-backed route could serve traffic. The app also started a periodic GET to an environment-configured URL every 14 minutes even though it provides no business feature. This candidate addresses the deploy-readiness failure and removes the outbound keepalive and its three lockfile entries (`cron`, `luxon`, `@types/luxon`). No database schema, identity token, book API, or real Cloudinary operation is changed.

## Behavior and configuration

- `index.js` awaits `mongoose.connect` before binding; initial server selection has a 10-second timeout. Missing or unavailable MongoDB causes process exit 1 without exposing the connection string.
- `/` remains the previous plain-text legacy response. `GET /healthz` is the new, minimal, `Cache-Control: no-store` readiness endpoint: `{ "status": "ready", "database": true }` (200), or `{ "status": "unavailable", "database": false }` (503). It follows the driver's connection state, not a roundtrip on every request; outage detection depends on the driver heartbeat. A successful health response is not evidence of cloud image storage, authorization, or business data correctness.
- `/api/...` returns a generic 503 when the connection is known unavailable or shutting down rather than queueing additional work. There remains a race between checking connection state and a database operation; route-level failures are still handled by existing logic.
- SIGTERM/SIGINT stop accepting HTTP and disconnect the database within a 10-second overall deadline. Failure/timeout exits nonzero. Host-specific process termination periods must allow the drain.
- The obsolete `API_URL` setting is no longer used, and no periodic keepalive call remains. Do not add a scheduled ping to keep a free application awake.

## Local reproduction and test record

Exact starting PR #3 head: `999b40f35558f0bb8d434b52c464f73772bad462` (prior Mongoose 9 security candidate, not deployed). Baseline reproduction: started the exact prior app against an unused loopback database port; `/` returned HTTP 200 while the process logged a MongoDB connection error and remained alive. The test set the old periodic target to loopback only and terminated the disposable process. Candidate tested with Node 24.24.0, pnpm 11.25.0, frozen lockfile and dependency install scripts disabled, actual official MongoDB Community 7.0.24 Debian 12 x86_64 binary. Archive SHA256 independently matched the publisher checksum: `b798422c3c22b7fe9b2a8d1a8cc99a7c88fc88479ef8891da935a010f20cec18`.

| Check | Local result |
|---|---|
| Existing isolated HTTP/auth regression | 14/14 passed |
| Real root, readiness (200/no-store) and unauthenticated books (401) | Passed |
| Real registration and hash persistence; duplicate denial | Passed |
| Existing bcrypt credential and wrong password denial | Passed |
| Password-update and unchanged-password save behavior | Passed |
| Book persistence, list/filter, owner-only deletion | Passed |
| Deleted account token denied | Passed |
| Stop real database, readiness 503 and protected route 503 | Passed |
| Restart same disposable database, readiness recovers, second account's book persists | Passed |
| SIGTERM shuts down actual listener, process exit 0 | Passed |
| Missing/unavailable database refusal, no HTTP listener, no URI logging, process exit 1 | Passed |
| Integration aggregate (node:test includes parent suite) | 11/11 passed, no skips |
| Production dependency audit | 0 known vulnerabilities at check time |
| Proposed GitHub workflow YAML and Bash syntax | Locally checked; GitHub runner not yet executed |

All test records are fictional. The outage stops a disposable loopback server started only by the test. Recovery restarts that same temporary server; no hosted connection string, actual customer record, or cloud credential is used. There is no test of actual production database availability or Cloudinary, nor an independent security assurance claim.

## CI and rollout

The proposed `.github/workflows/verify.yml` uses the verified official Node 24.24.0 Debian 12 image pinned by manifest digest, the official MongoDB binary pinned by SHA256, and the pnpm lockfile. It uses read-only GitHub permissions, no repository secrets, no third-party cloud access, no deploy job, and does not trigger a production change. CI must actually run on the exact published PR before merge; local YAML syntax and the subprocess test evidence are not CI execution.

For Render deployment, confirm the actual service uses a supported Node version and MongoDB version first, a usable backup or authorized isolated staging copy, correct environment variable names and backend/frontend compatibility. Verify the candidate on disposable data. Only after the service exposes working `/healthz`, set the host's health check path to `/healthz`; using it against the old app would return 404. Verify root and readiness, fictional authentication and owner scoping, and observe shutdown. Roll back application version only with an appropriate supported dependency/security plan; do not automatically restore production data or downgrade MongoDB. The new readiness code does not remove the existing Mongoose 9 deployment gates.

# Dependency security review — 27 December 2026

## Scope and result

Candidate based on merged main `c0c75c2acd32f7a0895d4232f3540ea92ede9dc4`. No remote commit, deployment, real database or Cloudinary call was performed in this review. The package manager generated the lockfile; no lockfile hand edits. Existing app code and major versions preserved.

A simpler explanation: update the libraries the API relies on, keep the current API behavior, and reduce known vulnerabilities identified by the package registry. Some MongoDB issues still require a larger, separately verified migration.

| Audit | Low | Moderate | High | Critical | Total |
|---|---:|---:|---:|---:|---:|
| Baseline production | 3 | 17 | 19 | 3 | 42 |
| Candidate production | 0 | 1 | 1 | 1 | 3 |
| Candidate all dependencies (includes dev) | 0 | 3 | 1 | 1 | 5 |

Registry audit snapshot; advisory feeds can change. Three baseline findings remain in production; the two additional development-only minimatch findings are not counted as resolved. No claim of an entirely secure app.

## Dependency changes

| Package | Prior resolved | Candidate resolved | Reason |
|---|---|---|---|
| body-parser | 2.2.0 | 2.4.0 | Compressed request, URL encoding and limit DoS fixes |
| cloudinary | 2.6.0 | 2.12.1 | Argument-injection fix |
| express | 5.1.0 | 5.3.0 | Updates proxy address trust and HTTP middleware tree |
| jsonwebtoken | 9.0.2 | 9.0.3 | Updates signature-verification and version parsing dependencies |
| mongoose | 8.13.2 | 8.24.15 | Same-major NoSQL filtering / projection / prototype safety fixes |
| nodemon | 3.1.9 | 3.1.14 | Same-major refresh; moved to devDependencies (not required for production start) |
| proxy-addr | 2.0.7 | 2.0.8 | IPv4-mapped IPv6 trust spoofing fix |
| path-to-regexp | 8.2.0 | 8.4.2 | Route-pattern DoS fixes |
| semver | 7.7.1 | 7.8.6 | Regular-expression DoS fix |
| qs | 6.14.0 | 6.17.2 | Parsing/stringifying DoS fixes |
| jws | 3.2.2 | 4.0.1 | Updated JWT verification dependency |
| lodash | 4.17.21 | 4.18.1 | Template code injection and prototype pollution fixes |
| brace-expansion | 1.1.11 | 5.1.6 | Updated through watcher dependency tree |
| picomatch | 2.3.1 | 2.3.2 | Glob method injection / ReDoS fixes |
| minimatch | 3.1.2 | 10.2.6 | Newer watcher dependency; two dev-only moderate findings remain |
| mongodb | 6.15.0 | 6.20.0 | Indirect driver changed as part of Mongoose 8; three findings remain |

## Advisory traceability

Every baseline advisory below was returned by the fresh production audit. “Absent” means absent from the candidate full dependency scan (not a claim that all application attack paths are safe).

| Package | Severity | Advisory | Candidate result |
|---|---|---|---|
| brace-expansion | low | [GHSA-v6h2-p8h4-qcjw](https://github.com/advisories/GHSA-v6h2-p8h4-qcjw) | Absent |
| cloudinary | high | [GHSA-g4mf-96x5-5m2c](https://github.com/advisories/GHSA-g4mf-96x5-5m2c) | Absent |
| body-parser | moderate | [GHSA-wqch-xfxh-vrr4](https://github.com/advisories/GHSA-wqch-xfxh-vrr4) | Absent |
| jws | high | [GHSA-869p-cjfg-cm3x](https://github.com/advisories/GHSA-869p-cjfg-cm3x) | Absent |
| qs | low | [GHSA-w7fw-mjwx-w883](https://github.com/advisories/GHSA-w7fw-mjwx-w883) | Absent |
| minimatch | high | [GHSA-3ppc-4f35-3m26](https://github.com/advisories/GHSA-3ppc-4f35-3m26) | Absent |
| minimatch | high | [GHSA-7r86-cg39-jmmj](https://github.com/advisories/GHSA-7r86-cg39-jmmj) | Absent |
| minimatch | high | [GHSA-23c5-xmqv-rm74](https://github.com/advisories/GHSA-23c5-xmqv-rm74) | Absent |
| qs | moderate | [GHSA-6rw7-vpxm-498p](https://github.com/advisories/GHSA-6rw7-vpxm-498p) | Absent |
| brace-expansion | moderate | [GHSA-f886-m6hf-6m8v](https://github.com/advisories/GHSA-f886-m6hf-6m8v) | Absent |
| picomatch | moderate | [GHSA-3v7f-55p6-f55p](https://github.com/advisories/GHSA-3v7f-55p6-f55p) | Absent |
| picomatch | high | [GHSA-c2c7-rcm5-vvqj](https://github.com/advisories/GHSA-c2c7-rcm5-vvqj) | Absent |
| path-to-regexp | high | [GHSA-j3q9-mxjg-w52f](https://github.com/advisories/GHSA-j3q9-mxjg-w52f) | Absent |
| path-to-regexp | moderate | [GHSA-27v5-c462-wpq7](https://github.com/advisories/GHSA-27v5-c462-wpq7) | Absent |
| lodash | high | [GHSA-r5fr-rjxr-66jc](https://github.com/advisories/GHSA-r5fr-rjxr-66jc) | Absent |
| mongoose | high | [GHSA-wpg9-53fq-2r8h](https://github.com/advisories/GHSA-wpg9-53fq-2r8h) | Absent |
| qs | moderate | [GHSA-q8mj-m7cp-5q26](https://github.com/advisories/GHSA-q8mj-m7cp-5q26) | Absent |
| brace-expansion | high | [GHSA-3jxr-9vmj-r5cp](https://github.com/advisories/GHSA-3jxr-9vmj-r5cp) | Absent |
| body-parser | low | [GHSA-v422-hmwv-36x6](https://github.com/advisories/GHSA-v422-hmwv-36x6) | Absent |
| brace-expansion | high | [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg) | Absent |
| brace-expansion | high | [GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895) | Absent |
| mongoose | moderate | [GHSA-664h-wqgq-64gw](https://github.com/advisories/GHSA-664h-wqgq-64gw) | Absent |
| qs | moderate | [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g) | Absent |
| brace-expansion | moderate | [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) | Absent |
| brace-expansion | high | [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7) | Absent |
| brace-expansion | high | [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) | Absent |
| proxy-addr | critical | [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) | Absent |
| body-parser | high | [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828) | Absent |
| qs | moderate | [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) | Absent |
| lodash | moderate | [GHSA-xxjr-mmjv-4gpg](https://github.com/advisories/GHSA-xxjr-mmjv-4gpg) | Absent |
| mongoose | high | [GHSA-gg4r-jv3p-qx3c](https://github.com/advisories/GHSA-gg4r-jv3p-qx3c) | Absent |
| mongoose | critical | [GHSA-pcrw-h46h-c93h](https://github.com/advisories/GHSA-pcrw-h46h-c93h) | Absent |
| mongoose | moderate | [GHSA-wr5m-5jph-8m96](https://github.com/advisories/GHSA-wr5m-5jph-8m96) | Absent |
| mongoose | high | [GHSA-8332-j7wj-wjw4](https://github.com/advisories/GHSA-8332-j7wj-wjw4) | Absent |
| mongoose | moderate | [GHSA-6972-9mcm-vhwj](https://github.com/advisories/GHSA-6972-9mcm-vhwj) | Absent |
| mongoose | moderate | [GHSA-25v4-hrwm-qj9f](https://github.com/advisories/GHSA-25v4-hrwm-qj9f) | Absent |
| mongoose | high | [GHSA-xfcm-rmv3-crmq](https://github.com/advisories/GHSA-xfcm-rmv3-crmq) | Absent |
| mongodb | critical | [GHSA-qmhq-mh7j-xr7c](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) | Remaining in production |
| mongodb | high | [GHSA-77w5-j825-v4qm](https://github.com/advisories/GHSA-77w5-j825-v4qm) | Remaining in production |
| mongodb | moderate | [GHSA-c5cf-gf4q-92vj](https://github.com/advisories/GHSA-c5cf-gf4q-92vj) | Remaining in production |
| semver | moderate | [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) | Absent |
| mongoose | moderate | [GHSA-5554-xpxf-j3jr](https://github.com/advisories/GHSA-5554-xpxf-j3jr) | Absent |

## Remaining findings

| Package/version | Severity | Advisory and patched range | Scope |
|---|---|---|---|
| minimatch 10.2.6 | moderate | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) (>=11.0.1) | Development-only |
| minimatch 10.2.6 | moderate | [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) (>=11.0.8) | Development-only |
| mongodb 6.20.0 | critical | [GHSA-qmhq-mh7j-xr7c](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) (>=7.8.0) | Production |
| mongodb 6.20.0 | high | [GHSA-77w5-j825-v4qm](https://github.com/advisories/GHSA-77w5-j825-v4qm) (>=6.22.0) | Production |
| mongodb 6.20.0 | moderate | [GHSA-c5cf-gf4q-92vj](https://github.com/advisories/GHSA-c5cf-gf4q-92vj) (>=7.9.0) | Production |

Mongoose 8.24.15 requires MongoDB driver ~6.20.0. Forcing 7.9+ outside that supported range is not safe; Mongoose 9 is a major migration with middleware and compatibility changes (e.g., the existing pre-save hook uses next callback). A separate candidate should test a real disposable MongoDB instance, migration, authentication, CRUD and data compatibility. Until then, keep the production findings open. Avoid untrusted database URI/DNS configuration and do not claim risk is eliminated. The watcher pins minimatch 10 and remains development-only; evaluate a compatible watcher update separately.

## Reproduce and verify

Tested Node 24.24.0 and pnpm 11.25.0. No database credentials needed for the 14 auth regression tests (mocked persistence). Use pnpm rather than replacing the committed lockfile with a different package manager.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm audit --prod
pnpm audit
pnpm install --prod --frozen-lockfile
node --test
```

Observed: frozen install succeeded, 14/14 tests passed before and after (including production-only install). Audits return nonzero while advisories remain. A local server launch with intentionally unreachable dummy MongoDB returned HTTP 200 at / (Server is running successfully) and HTTP 401 on unauthenticated /api/books; DB connection was expectedly refused and CRUD was not exercised. No actual Cloudinary upload or delete. This is API startup smoke, not database readiness or production sign-off.

## Running and deployment

Use `pnpm dev` after a full development install. For production, `pnpm install --prod --frozen-lockfile` then `pnpm start` (new stable start command, no watcher required). If a deployment previously used the dev command with production-only dependencies, update the start command. Local configuration requires PORT, MONGODB_URI, JWT_SECRET, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, API_URL; use synthetic local settings or secure environment secrets, never commit a .env file. Existing Cloudinary configuration typo and cron keepalive behavior are unchanged; use loopback API_URL for local smoke and never use synthetic values against a real service. Verify successful DB connectivity and login/register with disposable accounts, authenticated book list/create/delete and Cloudinary sandbox operations before real deployment. No database schema changes are made.

Rollback: retain the previous approved revision and immutable lockfile. If staging checks regress, redeploy previous build and previous start settings; do not restore a live database unnecessarily. Previous build retains known vulnerabilities, so treat rollback as temporary and track remediation.

## Remaining non-dependency issues

Cloudinary configuration spelling, early deletion return, request pagination validation and real DB-backed tests remain separate application changes. This review concerns dependency versions and execution commands only.

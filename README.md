# Book Store Backend

A Node.js REST API for a book-sharing application. Users can register, sign in, browse book records, view their own records and delete their own books. The API stores records in MongoDB and contains a Cloudinary image-upload integration.

## Stack and local requirements

- Node.js **20.19.0 or newer** (tested 24.24.0), pnpm (tested 11.25.0)
- Express 5, Mongoose 9.13.6 with MongoDB Node driver 7.9.1
- MongoDB-compatible database (integration-tested on Community Server 7.0.24)
- bcrypt password hashing and signed HS256 bearer JWTs
- Cloudinary configuration for optional image operations

Use a disposable database and fictitious accounts for development. No real credentials are included in this repository.

## Local setup

Windows PowerShell:

```powershell
git clone https://github.com/Deepak-cell311/Book-Store-Backend.git
Set-Location Book-Store-Backend
pnpm install --frozen-lockfile
New-Item .env -ItemType File -ErrorAction SilentlyContinue
# Set local/test environment variables in .env before starting.
pnpm dev
```

Linux / WSL:

```sh
git clone https://github.com/Deepak-cell311/Book-Store-Backend.git
cd Book-Store-Backend
pnpm install --frozen-lockfile
touch .env
# Set local/test environment variables in .env before starting.
pnpm dev
```

Environment variable names (use your own authorized local values; never commit secrets):

| Variable | Purpose |
| --- | --- |
| PORT | Local HTTP port, defaults to 5000 |
| HOST | Optional bind address; use 127.0.0.1 for local-only testing |
| MONGODB_URI | Connection string for your disposable database |
| JWT_SECRET | Long random signing secret, server-only |
| CLOUDINARY_CLOUD_NAME | Test Cloudinary cloud name |
| CLOUDINARY_API_KEY | Authorized test Cloudinary API key |
| CLOUDINARY_API_SECRET | Authorized test Cloudinary secret |

The API binds its HTTP port only after the initial MongoDB connection succeeds, with a 10-second server-selection timeout. Missing or unreachable database configuration causes a nonzero startup exit instead of advertising readiness. `GET /healthz` reports 200 when the database driver is connected and 503 when unavailable; `/` remains a legacy smoke route. Configure the host health check to `/healthz` only after the candidate is deployed and tested. Protected API routes return a generic 503 while the driver reports unavailable. The old 14-minute scheduled outbound GET and `API_URL` setting are no longer used; do not use requests merely to prevent free hosting from sleeping. For production-style local start use `pnpm start`; the development command uses Node's native watch mode and does not need nodemon.

## Routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | / | Legacy server smoke (not a database readiness test) |
| GET | /healthz | Database driver readiness, HTTP 200 or 503, no-store |
| POST | /api/auth/register | Synthetic account registration |
| POST | /api/auth/login | Password authentication |
| GET | /api/books | Authenticated list with pagination |
| GET | /api/books/user | Authenticated current user's books |
| POST | /api/books | Authenticated create with Cloudinary image upload |
| DELETE | /api/books/:id | Owner-only deletion |

Protected routes use the Authorization header with a valid bearer token. Do not place tokens in shared logs or example files.

## Tests

```sh
pnpm test
pnpm audit --prod
pnpm audit
```

For real database integration, install a trusted local MongoDB Community Server executable from the [official source](https://www.mongodb.com/try/download/community) and point the opt-in test at its absolute path:

```sh
MONGOD_BINARY=/absolute/path/to/mongod pnpm test:integration
```

PowerShell:

```powershell
$env:MONGOD_BINARY = "<absolute-path-to-mongod.exe>"
pnpm test:integration
```

The integration suite automatically creates a new loopback-only MongoDB process, fresh temporary database, fictitious test users, and a local subprocess running the actual API entry point. It tests readiness, outage and recovery, startup failure, and SIGTERM shutdown as well as authenticated storage. It does not read or modify an existing server, access Cloudinary, or reuse production credentials. It fails if MongoDB is missing; it does not silently mark the database integration passed.

The proposed [CI workflow](.github/workflows/verify.yml) runs the regression suite, actual disposable MongoDB integration, and production dependency audit on pull requests and main pushes; it does not deploy. See [readiness and CI evidence](docs/readiness-and-ci.md) for the verified local commands and what is still pending in GitHub CI.

## Current review scope and limitations

- [Readiness, recovery and proposed CI](docs/readiness-and-ci.md)
- [Mongoose 9 dependency migration and actual test evidence](docs/mongoose9-security-migration.md)
- [Historical dependency security review](docs/dependency-security-review.md)

The database upgrade removes the three remaining reported production dependency advisories in this reviewed install and removes the old dev-only watcher dependency. Audits may change and do not prove application security. Cloudinary create/delete behavior, route validation and pagination hardening, production database connectivity, and staging/hosting verification remain separate work; no production sign-off is claimed.

# CodeONE API

Base URL: `http://localhost:5000/api/v1`

The endpoints below require `Authorization: Bearer <access-token>` unless marked otherwise. JSON responses use a success envelope:

## Endpoints

| Method | Path | Request | Success response |
|---|---|---|---|
| POST | `/auth/signup` | `{ "name", "email", "handle", "password", "timezone" }` | `201`, `{ user, accessToken }`, refresh cookie |
| POST | `/auth/register` | Same as signup (compatibility alias) | Same as signup |
| POST | `/auth/login` | `{ "email", "password" }` | `200`, `{ user, accessToken }`, refresh cookie |
| POST | `/auth/refresh` | Refresh cookie | `200`, `{ accessToken }`, rotated refresh cookie |
| POST | `/auth/logout` | Bearer access token + refresh cookie | `200`, cookie cleared |
| GET | `/auth/google` | Browser redirect | Google OAuth consent |
| GET | `/auth/google/callback` | OAuth callback | Redirect to frontend `/auth/callback#access_token=...` |
| GET | `/auth/github` | Browser redirect | GitHub OAuth consent |
| GET | `/auth/github/callback` | OAuth callback | Redirect to frontend `/auth/callback#access_token=...` |
| GET | `/admin/users?page=1&limit=20` | Admin Bearer token | Paginated users with masked emails |
| PATCH | `/admin/users/:id/role` | `{ "role": "user" \| "admin" }` | Updated user role |
| GET | `/admin/audit-logs?page=1&limit=20&action=LOGIN_FAILED&status=failure&userId=...` | Admin Bearer token | Paginated matching audit logs |
| GET | `/contests/upcoming?platform=codeforces&limit=50` | Bearer access token | Upcoming and live contests, including the caller's reminder state |
| POST | `/contests/:contestId/reminder` | `{ "enabled": true }` | Creates or removes the caller's reminder and its in-app notification |
| GET | `/notifications?page=1&limit=20&unreadOnly=false` | Bearer access token | Notifications, unread count, and total |
| PATCH | `/notifications/:id/read` | Bearer access token | Marks one caller-owned notification as read |
| PATCH | `/notifications/read-all` | Bearer access token | Marks all caller-owned notifications as read |

Signup accepts `handle` (or `username`) and an IANA `timezone`; these are saved to the
user's settings. Signup passwords must contain at least 12 characters, including lowercase,
uppercase, a number, and a symbol. Five consecutive failed password attempts lock the account for
15 minutes. Access JWTs last exactly 15 minutes; refresh tokens are random opaque values,
stored only as hashes, and rotated on every refresh. Reusing an old token revokes its
entire token family.

## Verification with curl

Run these commands from PowerShell with `curl.exe`. The examples assume the server is
running and `.env` has been configured.

```powershell
# Signup; save the HttpOnly refresh cookie and capture the access token from JSON.
curl.exe -i -c cookies.txt -H "Content-Type: application/json" `
  -d '{"name":"Test User","email":"test@example.com","password":"StrongPass123!"}' `
  http://localhost:5000/api/v1/auth/signup

# Five incorrect passwords should lock the account on the fifth request (423 + Retry-After).
# Run this after the auth rate-limit window has reset (signup also consumes one auth request).
1..5 | ForEach-Object {
  curl.exe -i -H "Content-Type: application/json" `
    -d '{"email":"test@example.com","password":"WrongPassword123!"}' `
    http://localhost:5000/api/v1/auth/login
}
```

```json
{
  "success": true,
  "data": {}
}
```

Errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`.

## Platform accounts

Phase 1 supports Codeforces account linking and profile sync. No Codeforces password or cookie is requested or stored.

### `GET /platform-accounts`

Returns the caller's linked accounts. Verification hashes and challenge codes are never included.

```json
{
  "success": true,
  "data": [
    {
      "id": "7ebd8a0a-5e76-4f15-9c89-546f0aad49dd",
      "platformName": "codeforces",
      "username": "tourist",
      "verificationStatus": "verified",
      "verifiedAt": "2026-11-27T04:20:00.000Z",
      "rating": 3850,
      "rank": "legendary grandmaster",
      "lastSynced": "2026-11-27T04:22:00.000Z",
      "isActive": true,
      "syncFrequency": 3600
    }
  ]
}
```

### `POST /platform-accounts`

Links a Codeforces handle and creates a 15-minute ownership challenge. The one-time code is returned only in this response; the database stores its SHA-256 hash.

Request:

```json
{
  "platform": "codeforces",
  "username": "tourist"
}
```

Response: `201 Created`

```json
{
  "success": true,
  "data": {
    "id": "7ebd8a0a-5e76-4f15-9c89-546f0aad49dd",
    "platformName": "codeforces",
    "username": "tourist",
    "verificationStatus": "unverified",
    "isActive": true,
    "syncFrequency": 3600,
    "verificationCode": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "verificationExpiresAt": "2026-11-27T04:35:00.000Z"
  }
}
```

Place the exact code in a public Codeforces profile field exposed by `user.info` (for example, `city` or `organization`), then submit it for verification. Remove the code from the profile after verification.

### `POST /platform-accounts/:id/verify`

Verifies the caller-owned account. Send the one-time code from the link response:

```json
{
  "verificationCode": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
}
```

Response: `200 OK`

```json
{
  "success": true,
  "data": {
    "id": "7ebd8a0a-5e76-4f15-9c89-546f0aad49dd",
    "platformName": "codeforces",
    "username": "tourist",
    "verificationStatus": "verified",
    "verifiedAt": "2026-11-27T04:20:00.000Z",
    "rating": 3850,
    "rank": "legendary grandmaster",
    "isActive": true,
    "syncFrequency": 3600,
    "verified": true
  }
}
```

To replace a missing or expired challenge, send `{}` to the same endpoint. A new code and expiry are returned. Invalid codes return `400`; expired codes return `409`. If Codeforces does not show the valid challenge in a public profile field, verification returns `verified: false` and marks the attempt `failed`; request a new code with `{}` to retry. A handle already verified by another account returns `409`.

### `DELETE /platform-accounts/:id`

Unlinks an account owned by the caller and cascades its sync logs. Returns `200` with:

```json
{
  "success": true,
  "message": "Platform account unlinked."
}
```

## Sync

Sync requests are asynchronous. Phase 1 fetches and stores the public Codeforces profile snapshot (rating and rank); bulk submission/rating-history ingestion is a later phase.

### `POST /sync/platform-accounts/:id`

Queues a sync for an active, verified account owned by the caller.

Response: `202 Accepted`

```json
{
  "success": true,
  "data": {
    "syncLogId": "865a9f29-638f-49fd-b7ef-a08af4288394",
    "status": "running",
    "alreadyRunning": false
  }
}
```

If a sync is already running for that account, its log ID is returned and no duplicate job is started.

### `POST /sync/platform-accounts`

Queues syncs for all active, verified accounts owned by the caller. Returns `202 Accepted` with `enqueuedCount` and a `syncs` array containing each log ID and status.

### `GET /sync/logs`

Returns up to the latest 50 sync logs belonging to the caller. Optionally filter by `platformAccountId`:

```text
GET /sync/logs?platformAccountId=7ebd8a0a-5e76-4f15-9c89-546f0aad49dd
```

Example response:

```json
{
  "success": true,
  "data": [
    {
      "id": "865a9f29-638f-49fd-b7ef-a08af4288394",
      "platformAccountId": "7ebd8a0a-5e76-4f15-9c89-546f0aad49dd",
      "status": "success",
      "startedAt": "2026-11-27T04:21:00.000Z",
      "finishedAt": "2026-11-27T04:21:02.000Z",
      "recordsFetched": 1,
      "errorMessage": null
    }
  ]
}
```

The status is `running`, `success`, `failed`, or `rate_limited`. Poll this endpoint using the returned `syncLogId` as the log `id`.

## Common errors

| HTTP | Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid request or verification code |
| `401` | `AUTHENTICATION_ERROR` | Missing or invalid access token |
| `404` | `NOT_FOUND` | Account/log target does not exist or is not owned by the caller |
| `409` | `CONFLICT` | Duplicate link, expired challenge, or account is not eligible for sync |
| `429` | `RATE_LIMIT_EXCEEDED` | Codeforces rate limit was reached |
| `502` | `SOURCE_UNAVAILABLE` | Codeforces API is unavailable or returned an unsuccessful response |

## Live Codeforces end-to-end check

The opt-in live check uses a real PostgreSQL database and the official Codeforces API. It creates a temporary CodeONE user and account, then runs in two phases so you can add the challenge code to the profile between commands. The verification phase removes the temporary database user and linked account.

Run only against a dedicated test database whose database name contains `test` or `e2e`, from the `server` directory:

```powershell
$env:DATABASE_URL = "postgresql://<user>:<password>@localhost:5432/codeone_e2e"
$env:CODEONE_E2E_CONFIRM = "YES"
$env:CODEFORCES_E2E_HANDLE = "a-handle-you-control"
npm run test:e2e:codeforces -- prepare
```

Copy the printed one-time code to the Codeforces profile `city` or `organization` field. Then run:

```powershell
$env:CODEONE_E2E_VERIFICATION_CODE = "<temporary-code>"
npm run test:e2e:codeforces -- verify
```

The database schema and verification migration must already be deployed. The state file contains only temporary test IDs/handle, not the challenge code, and is removed after verification. Remove the code from the public profile when the check completes.

## Authentication and security

The API also exposes signup, login, refresh, logout, and Google/GitHub OAuth endpoints.
Authenticated requests use a bearer access token. Access tokens expire after 15 minutes;
refresh tokens are sent only as an HttpOnly cookie, stored as hashes, and rotated on
refresh. Reuse of a rotated refresh token revokes its token family. Production cookies
are Secure, SameSite=Lax, scoped to `/api/v1/auth`, and expire after seven days.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/signup` or `/auth/register` | Create an account |
| POST | `/auth/login` | Authenticate with email and password |
| POST | `/auth/refresh` | Rotate the refresh token and issue an access token |
| POST | `/auth/logout` | Revoke the session and clear the refresh cookie |
| GET | `/auth/google` and `/auth/google/callback` | Google OAuth |
| GET | `/auth/github` and `/auth/github/callback` | GitHub OAuth |
| GET | `/admin/users` | Paginated user list; requires an admin token |
| PATCH | `/admin/users/:id/role` | Update a user's role; requires an admin token |
| GET | `/admin/audit-logs` | Paginated audit logs; requires an admin token |

Passwords must be at least 12 characters and include lowercase, uppercase, a number,
and a symbol. Five consecutive failed password attempts lock the account for 15 minutes.

## Manual submission import

Use **Connected platforms → Import submissions** with a UTF-8 CodeONE import file for LeetCode or CodeChef. The file can contain up to 500 submissions and 100 KiB. For one user, a submission ID must uniquely identify a submission on the selected platform. Reimporting the same ID skips it and preserves the previously stored submission.

Required fields are `submissionId`, `problemId`, `title`, `verdict`, and `submittedAt`. IDs are strings. Use the LeetCode problem slug or the CodeChef practice problem code as `problemId`. Use an ISO 8601 timestamp with seconds and an explicit UTC offset or `Z`. Optional fields are `language` and `difficulty` (`easy`, `medium`, or `hard`). Accepted verdicts include `AC`, `OK`, and `accepted`. Other supported results include `wrong_answer`, `time_limit_exceeded`, `memory_limit_exceeded`, `runtime_error`, `compilation_error`, `partial`, and `other`.

A LeetCode JSON example:

```json
[
  {
    "submissionId": "12345678",
    "problemId": "two-sum",
    "title": "Two Sum",
    "verdict": "accepted",
    "submittedAt": "2026-01-15T09:30:00+05:30",
    "language": "Python",
    "difficulty": "easy"
  }
]
```

A CodeChef CSV example:

```csv
submissionId,problemId,title,verdict,submittedAt,language,difficulty
12345678,FLOW001,Add Two Numbers,AC,2026-01-15T04:00:00Z,C++,easy
```

The authenticated UI calls `POST /api/v1/submissions/import?platform=leetcode&format=json` with the file bytes and `Content-Type: application/octet-stream`. Use `platform=codechef` for CodeChef or `format=csv` for a CSV file. The success response includes `platform`, `imported`, and `duplicates`. A malformed file or invalid record returns a validation error before any records are saved. Imported data is available through the existing submission and dashboard endpoints.

# Admin MVP

## Authentication model

The browser app uses the Music Server's `POST /api/v1/auth/login`, `GET /api/v1/auth/session`, and `POST /api/v1/auth/logout` endpoints. The server sets an HttpOnly, Secure, SameSite=Lax cookie. The API client keeps the session-bound CSRF token in memory and sends it with state-changing requests.

The app refuses access for accounts whose server-side role is not `owner`. This client-side check is for user experience only; every Admin operation is independently authorized by the server.

## Screens and API calls

| Screen | API |
|---|---|
| Overview | `GET /admin/overview`, `GET /admin/libraries` |
| Libraries | `GET /admin/libraries`, `GET/POST /admin/libraries/{libraryId}/roots`, `PATCH/DELETE /admin/libraries/{libraryId}/roots/{rootId}` |
| Scan activity | `GET/POST /admin/libraries/{libraryId}/scans`, `GET/DELETE /admin/scans/{scanId}`, `GET /admin/scans/{scanId}/errors`, `GET /admin/scans/{scanId}/events` |
| Devices | `GET /admin/devices`, `DELETE /admin/devices/{deviceId}/sessions/{sessionId}` |
| Database | `GET /admin/database/status`, `POST /admin/database/check` |

Scan progress is received through Server-Sent Events. REST polling every 2.5 seconds remains enabled as a fallback and to recover state after reconnects.

## Safety boundaries

- Absolute library paths are submitted to the server only when creating a root. The API does not return them to the browser.
- Root removal requires a confirmation header and removes indexed records, not original audio files.
- Root removal/disable is blocked while a scan is active.
- Scan cancellation is a request; the UI waits for the server to report the resulting state.
- Backup and restore operations are not exposed.
- The frontend does not contain secrets, database credentials, or native bearer-token storage.

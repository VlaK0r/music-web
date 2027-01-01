# Music Web Workspace

Private browser applications for the self-hosted Music platform.

## Repository layout

- `apps/admin` — owner-only server and library administration console.
- `apps/web` — reserved for the separate browser music player.
- `packages/api-client` — shared typed client for the Music Server API.

The browser applications communicate with the Go server over its HTTP API. They never access SQLite, the artwork cache, or the music filesystem directly.

## Requirements

- Node.js 20 or newer (Node.js 22 recommended).
- npm 10 or newer.
- Music Server with the authentication and Admin APIs enabled.
- HTTPS in production. The server uses a Secure, HttpOnly browser session cookie.

## Run locally

From the repository root:

```sh
cp .env.example .env
# Edit MUSIC_SERVER_PROXY_TARGET if the server is not at 127.0.0.1:8080.
npm install
npm run dev:admin
```

Open the local address printed by Vite (normally http://127.0.0.1:5173). Sign in using the owner account provisioned through the Music Server CLI. There is no public registration or browser-based first-owner setup.

The development server proxies `/api` to `MUSIC_SERVER_PROXY_TARGET` so browser requests remain same-origin. For a local HTTP server, use localhost/127.0.0.1; modern browsers treat loopback as a secure context for Secure cookies.

## Validate and build

```sh
npm run typecheck
npm run build
```

The build output is written to `apps/admin/dist`.

## Production deployment

Serve the Admin static files and reverse-proxy `/api/` to the Music Server through the **same HTTPS origin**. Do not expose native bearer tokens to browser JavaScript. The browser uses the server-managed HttpOnly cookie and X-CSRF-Token flow.

Keep the Go server behind the trusted reverse proxy; do not expose its internal port directly to the public internet unless that is an intentional network design.

## Run the container with Docker Compose / Komodo

The repository includes a multi-architecture GHCR image and `compose.example.yml`.

1. The Music Server Compose file has `name: music-server`, so its default network is `music-server_default`. Set `MUSIC_SERVER_DOCKER_NETWORK=music-server_default` (or the actual external network name if Komodo uses another project name).
2. Keep `MUSIC_SERVER_UPSTREAM=music-server:8080`; this uses Docker DNS for the Music Server service inside the shared network. The Music Server can keep its host port bound to `127.0.0.1`; it does not need to be exposed on all host interfaces.
3. Deploy `compose.example.yml` through Komodo or Docker Compose. The Admin container joins the existing Music Server network and binds only to `127.0.0.1:8090` on the host.
4. Configure the host's Nginx/Caddy reverse proxy to serve the Admin hostname over HTTPS and forward requests to `http://127.0.0.1:8090`. An Nginx vhost example is provided at `deploy/nginx-admin.example.conf`; it disables buffering for scan SSE and forwards the HTTPS scheme.
5. Keep `/api/` on the same public HTTPS origin. The Admin container forwards it internally to Music Server, preserving the HttpOnly cookie and CSRF flow.
6. Sign in with the existing server-owner account.

The publish workflow creates `ghcr.io/vlak0r/music-web:latest` for `linux/amd64` and `linux/arm64`. No Music Server database volume is mounted into this container.

## Admin MVP scope

Implemented screens:
- Server overview, identity, uptime, database status, library counts.
- Library listing and root add/enable/disable/remove.
- Scan start, cancellation, live progress via SSE, polling fallback, scan history and file errors.
- Device/session listing and session revocation.
- Database migration status and SQLite integrity check.

Backup/restore controls are intentionally absent until the server has a tested backup and recovery procedure.

## Separate Web player

`apps/web` remains a separate future application. It will share the API client but will not inherit Admin navigation or destructive server controls. The planned player scope includes browsing, search, artwork, browser playback, queue, seeking, and server playlists.

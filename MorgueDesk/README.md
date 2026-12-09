# MorgueDesk — Selack Mortuary

Private, single-facility mortuary operations software. The monorepo contains a React/TypeScript/Vite client and an Express/TypeScript API using PostgreSQL and Drizzle. It intentionally defines **exactly two roles: Administrator and Staff**. No billing or financial features are present.

## Run locally

Requirements: Node.js 20+, npm, and Docker Compose.

1. `cd MorgueDesk && cp .env.example .env`
2. Set a strong `POSTGRES_PASSWORD`, a random `BETTER_AUTH_SECRET` (32+ characters), and the matching database password in `DATABASE_URL`.
   - On Unix-like hosts, restrict the secrets file with `chmod 600 .env`.
3. `docker compose up -d postgres`
4. `npm install`
5. From `backend`, run `npm run db:migrate`; set `ADMIN_EMAIL` and an `ADMIN_PASSWORD` of at least 6 characters in `.env` (optionally set `ADMIN_NAME`, which defaults to `Admin`), then run `npm run db:seed`. Bootstrap refuses to create a second administrator. After successful provisioning, remove `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and any legacy `INITIAL_ADMIN_EMAIL` or `INITIAL_ADMIN_PASSWORD` values from `.env`.
6. `npm run dev`, then visit `http://localhost:5173`.

The API and Vite development server bind to loopback by default. For LAN/production access, put an HTTPS reverse proxy in front of the API (preferably on the same host) and set `BETTER_AUTH_URL` and `FRONTEND_ORIGIN` to the exact HTTPS URL/origin employees will use. Keep the API bound to loopback when the proxy is on the same host. If the proxy must connect from another host or container, bind the API only to a private interface and firewall-allowlist that proxy; never expose it directly to the public internet. PostgreSQL is bound to loopback in Compose; do not expose it on the LAN. Use secure secrets, a persistent protected uploads volume, and a private network.

## Project structure

- `backend/src/app.ts` configures Express middleware, authentication handling, and static frontend serving.
- `backend/src/routes/index.ts` mounts the route groups. `public.ts` contains public endpoints; `api.ts` contains authenticated operations; `shared.ts` holds shared authorization, validation, and audit helpers.
- `backend/src/lib/` contains reusable business logic and filesystem paths; `backend/src/schema.ts` defines the database schema.
- `frontend/src/App.tsx` contains the application views and login flow; `frontend/src/lib/` contains the shared API client. App-wide styles live in `style.css`, with login-specific styles in `login.css`.

## Capabilities

The application has real database-backed employee authentication, role-checked APIs, deceased-person records with concurrency-safe annual Mortuary IDs, VIP/Standard storage categories and assignment history, immediate Staff-operated custody releases with inclusive admission-to-collection day counts, private document uploads, reports and CSV/PDF exports, immutable-by-interface audit entries, and facility settings. The Reports page provides filtered reports and a complete deceased-person register PDF. Legacy family-contact, body-preservation, coded storage-space, release-review, and backup metadata remain in the database but are no longer part of the user-facing workflow. The new schema migration preserves those tables and existing records. Audit events are committed atomically with database mutations and retain event metadata only; sensitive details and IP addresses are not exposed through audit APIs, and existing stored details/IP addresses are cleared by migration `0005`. Login/logout and database-provider recovery operations cannot share a transaction with the audit write. After restoring a database snapshot made before migration `0005`, reapply migrations to clear historical audit details/IP addresses again. Date of birth is not collected or stored. Data and audit history are not demo seeded; only the explicitly requested first administrator bootstrap is supported.

Private uploads are stored outside the served frontend and can only be accessed through authenticated endpoints. Database backup and recovery are managed outside MorgueDesk through the configured PostgreSQL provider. For Neon, use `sslmode=verify-full`; the backend forces IPv4 sockets because some hosts cannot route IPv6. Drizzle, Better Auth, and the migration runner share the same PostgreSQL pool. The server validates file size/type, input schemas, session cookies, CORS origin, and role permissions. The sign-in slideshow uses a database-backed `login_slide` table and serves active slide metadata publicly from `GET /api/login-slides`. The table stores a local image path, alt text, label, title, description, display order, and active state; its seeded illustrations are local, non-graphic assets. If the database is temporarily unavailable, the login page displays local illustrations with a notice. See `.env.example` for configuration. Migration source is in `backend/drizzle/`.

From **Deceased Persons**, open a record and choose **Download PDF** to print or save a case dossier. The dossier includes case details, storage-category history, release history, and document metadata. Choose **Save as PDF** in the browser print dialog. Uploaded file contents remain available separately and are not embedded in the dossier.

The **Reports** page provides filtered PDF and CSV downloads plus a complete deceased-person register PDF containing all current records and entry details.

## Checks

`npm run build` builds both workspaces; `npm test` runs backend unit tests. Apply schema changes with `npm run db:migrate`.

## Production-style local-network run

1. Set `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=8000`, and the real internal HTTPS `BETTER_AUTH_URL` and `FRONTEND_ORIGIN`.
   - Use only the exact HTTPS facility origin(s) in `FRONTEND_ORIGIN`.
2. Use a long random `BETTER_AUTH_SECRET`; never commit `.env`.
3. Apply migrations: `npm run db:migrate`.
4. Build and start the backend, which serves the built frontend: `npm start`.
5. Place a reverse proxy using HTTPS in front of the application for production LAN use. Keep the API on loopback; if the proxy is on another host, bind only to a private interface and restrict access to that proxy with a firewall.
6. Restrict PostgreSQL and reverse-proxy firewall access to the facility network.
7. Keep `backend/uploads/private/` on a persistent volume outside the database volume.
8. Remove bootstrap credential variables after the first administrator has been created.

The health endpoint is `GET /api/health` and verifies both the API process and PostgreSQL connectivity.

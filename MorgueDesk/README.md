# MorgueDesk — Selack Mortuary

Private, single-facility mortuary operations software.

MorgueDesk is a mortuary management system built for facility operations. It provides secure employee authentication, deceased-person records, storage allocation, custody releases, reporting, and audit history.

The application contains exactly two roles: **Administrator and Staff**. No billing or financial features are present.

## Technology Stack

- **Frontend:** React, TypeScript, Vite
- **Backend:** Node.js, Express, TypeScript
- **Database:** PostgreSQL
- **ORM and migrations:** Drizzle ORM
- **Authentication:** Better Auth
- **Containerization:** Docker and Docker Compose

## Run with Docker (Recommended)

Docker is the easiest way to run MorgueDesk.

You do not need to install Node.js, npm, or PostgreSQL separately. Docker runs the application and database in separate containers.

### Requirements

- Docker Engine
- Docker Compose plugin
- Git

### 1. Clone the repository

```bash
git clone https://github.com/christian7812/Selack-Mortuary.git
cd Selack-Mortuary
```

### 2. Create your environment file

```bash
cp .env.example .env
chmod 600 .env
```

Open the environment file:

```bash
nano .env
```

Configure these variables:

```env
POSTGRES_PASSWORD=your_random_database_password
DATABASE_URL=postgres://morguedesk:your_random_database_password@postgres:5432/morguedesk

BETTER_AUTH_SECRET=your_long_random_secret

ADMIN_NAME=Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_secure_admin_password
```

Important:

- Replace all placeholder credentials.
- The password in `POSTGRES_PASSWORD` must match the password in `DATABASE_URL`.
- Use a long random `BETTER_AUTH_SECRET` of at least 32 characters.
- Set your own initial administrator email and password.
- Never commit `.env` to GitHub.

You can generate random values using:

```bash
openssl rand -hex 24
```

Use the generated value for the PostgreSQL password in both locations.

Generate the authentication secret separately:

```bash
openssl rand -hex 32
```

### 3. Start MorgueDesk

From the project root, run:

```bash
docker compose up --build -d
```

Docker will:

1. Download the required base images.
2. Install application dependencies inside the image.
3. Build the frontend and backend.
4. Start PostgreSQL.
5. Wait for PostgreSQL to become healthy.
6. Apply database migrations.
7. Start the MorgueDesk application.
8. Provision the initial administrator using the configured environment credentials.

No separate database migration or seed command is required for this Docker startup process.

### 4. Open MorgueDesk

Visit:

**http://localhost:8000**

Log in using the administrator credentials configured in `.env`.

### 5. Check application status

```bash
docker compose ps
```

Check application logs:

```bash
docker compose logs -f app
```

Check the API and database health:

```bash
curl http://localhost:8000/api/health
```

A successful response looks like:

```json
{
  "status": "ok",
  "database": "ok"
}
```

## Docker Management

### Stop MorgueDesk

```bash
docker compose down
```

This stops and removes the containers but preserves database and upload data.

### Start again

```bash
docker compose up -d
```

### Rebuild after code changes

```bash
docker compose up --build -d
```

### View logs

```bash
docker compose logs -f
```

### Restart the application

```bash
docker compose restart app
```

### Important: Persistent Data

MorgueDesk uses Docker volumes to persist:

- PostgreSQL database records.
- Private uploaded documents.

Stopping or removing containers does not delete these volumes.

**Do not run `docker compose down -v` unless you intentionally want to delete the database and uploaded files.**

## Native Development (Without Docker)

For developers who prefer running the frontend and backend directly:

### Requirements

- Node.js 20+
- npm
- PostgreSQL

### Setup

```bash
cp .env.example .env
npm install
```

Configure `.env` with your local PostgreSQL connection string and authentication credentials.

Apply migrations:

```bash
npm run db:migrate
```

Start development:

```bash
npm run dev
```

The frontend and backend run separately:

- Frontend: http://localhost:5173
- Backend: http://localhost:8000

## Project Structure

```text
MorgueDesk/
├── backend/
│   ├── src/
│   ├── drizzle/
│   ├── uploads/
│   └── package.json
├── frontend/
│   ├── src/
│   └── package.json
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .gitignore
└── package.json
```

## Capabilities

- Employee authentication and role-based access.
- Administrator and Staff roles.
- Deceased-person records.
- Concurrency-safe annual Mortuary IDs.
- VIP and Standard storage categories.
- Storage assignment history.
- Custody releases.
- Inclusive admission-to-collection day counts.
- Private document uploads.
- PDF and CSV reports.
- Complete deceased-person register PDF.
- Audit history.
- Facility settings.
- Database-backed login slideshow.

Date of birth is not collected or stored.

Data and audit history are not demo seeded. Only the explicitly configured initial administrator is provisioned automatically.

## Security and Data Protection

- Authentication is handled through Better Auth.
- API routes enforce role-based permissions.
- Private uploads are served through authenticated endpoints.
- File uploads are validated for size and type.
- CORS origins are restricted.
- Database connections use PostgreSQL.
- Docker PostgreSQL data is stored in a persistent volume.
- Private uploads are stored separately from the database volume.
- Environment secrets are excluded from Git.

After initial administrator provisioning, remove bootstrap administrator credentials from `.env` if they are no longer needed. Do not expose the environment file or its contents.

## Production-Style Local-Network Deployment

For production facility use:

1. Set `NODE_ENV=production`.
2. Set `HOST=127.0.0.1` when the reverse proxy runs on the same host.
3. Use the real internal HTTPS `BETTER_AUTH_URL`.
4. Set `FRONTEND_ORIGIN` to the exact HTTPS facility origin(s).
5. Use a long random `BETTER_AUTH_SECRET`.
6. Apply database migrations before starting the application.
7. Place an HTTPS reverse proxy in front of the application.
8. Restrict PostgreSQL and reverse-proxy firewall access to the facility network.
9. Keep private uploads on a persistent volume.
10. Never expose the application or PostgreSQL directly to the public internet.

If the reverse proxy runs on another host, bind the application only to a private interface and restrict access to that proxy using a firewall.

For production deployment using the native Node.js setup:

```bash
npm run db:migrate
npm start
```

See `.env.example` for environment configuration.

## Database Migrations

Migration source files are located in:

```text
backend/drizzle/
```

For native development:

```bash
npm run db:migrate
```

For Docker, migrations are applied automatically when the application container starts.

## Checks

Build both workspaces:

```bash
npm run build
```

Run backend tests:

```bash
npm test
```

Check application health:

```bash
curl http://localhost:8000/api/health
```

## Documentation

The API health endpoint is:

```text
GET /api/health
```

It verifies both the API process and PostgreSQL connectivity.

---

**MorgueDesk — Selack Mortuary**

Private mortuary operations management software.

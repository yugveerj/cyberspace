# Department handover

## Current status

Feature 1 is a working local capstone implementation with fictional data. Department deployment requires its hosting, identity, backup, and data-handling decisions. The backend uses Node.js 24+, Express, the standard `pg` client, and PostgreSQL SQL migrations. No paid service or AI API is required.

Automated integration checks in this coding environment use PGlite with one connection. Native PostgreSQL startup is blocked by this environment's shared-memory restriction. Run `TEST_DB_ENGINE=native npm test` on an unrestricted machine before handover; include separate multi-client load/concurrency testing for expected cohort size. The optional Docker configuration is supplied but has not been run here because Docker is not installed.

## Configure standard PostgreSQL

1. Obtain an empty PostgreSQL database (the schema uses standard features available in PostgreSQL 16+). Create a dedicated database role; do not use the database superuser for the application. For a mature deployment, separate migration privileges from runtime privileges.
2. Install source dependencies with `npm ci --omit=dev`. Set `DATABASE_URL`, `DATA_DIR` (persistent private storage), `NODE_ENV=production`, `DEMO_MODE=false`, and the desired `HOST`/`PORT`.
3. For a remote database, use `PG_SSL=true` and optionally `PG_SSL_CA_FILE` for the department's CA certificate. Certificate verification stays enabled. Let the department supply the connection string; do not copy local demo credentials.
4. Run `npm run db:migrate`. Migrations have checksums and run once. Do not edit an applied migration; add a new numbered SQL file.
5. Provision a first pilot instructor with `npm run account:create -- --cohort "Pilot cohort" --name "Instructor Name" --email "instructor@university.edu" --role instructor --alias "Instructor"`. The command prompts privately for a password. Use the same command with `--role student` and a unique cohort alias for pilot students.
6. Run `npm start`. Put it behind department-managed HTTPS. Configure reverse proxy forwarding and Express `trust proxy` deliberately if needed; the prototype does not automatically trust arbitrary proxies. Login rate limits otherwise see the proxy's IP. Keep the Host header aligned with the public site for origin checks.
7. Verify `/api/health`, both roles, a revision cycle, private files, CSV exports, and restart persistence on the actual host.

Normal startup does not expose demo accounts or seed fictional users. The development database helpers are dev dependencies only. Production cookies are Secure and will not work over plain HTTP; HTTPS is required.

## Optional container configuration

`Dockerfile` builds a non-root application image with production dependencies only. `compose.yaml` connects it to a PostgreSQL 17 container and persistent upload storage. Set `POSTGRES_PASSWORD` to a long random hexadecimal string in an ignored `.env` (hexadecimal avoids URL-reserved characters in the staging connection string). Start with `docker compose up --build -d` on a host with Docker.

The compose app runs with normal demo-disabled settings and development HTTP for local staging; it starts with no users or activities. Provision users inside it using `docker compose exec app npm run account:create -- ...`. The container's initial database user is a bootstrap superuser, so create separate migration/runtime roles before real deployment. It is a staging starting point; configure HTTPS, production environment settings, monitoring, and backup ownership for a real departmental service.

## Backup and transfer

Both the database **and evidence files** are required. The database stores upload references, not file bytes. Back up the upload directory under `DATA_DIR/uploads` with restricted access. Back up PostgreSQL with the department's standard `pg_dump`/managed backup system and verify a restore to a separate environment.

For a consistent manual snapshot, stop application writes, make the database dump, copy the private uploads folder, then resume the application. Restore both together; verify file downloads and point totals. Migrate a local development dataset using a logical SQL dump rather than copying native/PGlite database internals across engines. The [PGlite export tools](https://pglite.dev/docs/pgdump) can create a logical dump for a PGlite dataset; review it and restore only intended data. Fictional demo accounts should normally be discarded when moving to a clean department database.

Never transfer `.env`, generated demo password files, session tokens, or real student evidence through a public repository. A new deployment should invalidate old sessions. Source transfer should include `package-lock.json`, migrations, public screens, backend, tests, and these guides.

## Decisions remaining for real users

- University SSO and account/cohort lifecycle, including deactivation and password recovery. The included local password login is a pilot implementation; public registration is intentionally absent.
- Activity content, point adjustments, milestone grouping, whether zero-point approvals are allowed, and who can reverse a mistaken approval. Current reviews/awards are immutable; there is no correction workflow yet.
- Approved hosting, storage quotas, file retention/deletion, and malware scanning. Signature validation is not antivirus. Links open in the instructor's browser and are not fetched automatically.
- Whether the alias leaderboard should be optional. Aliases do not guarantee anonymity.
- Accessibility and user testing with the department, operational monitoring, native PostgreSQL performance checks, and named maintenance/backup owners.

## References

- [Express security practices](https://expressjs.com/en/advanced/best-practice-security/)
- [node-postgres transactions](https://node-postgres.com/features/transactions)
- [PGlite socket and development limitations](https://pglite.dev/docs/pglite-socket)
- [PostgreSQL backup documentation](https://www.postgresql.org/docs/current/backup.html)

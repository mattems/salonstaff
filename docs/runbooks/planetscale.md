# Runbook: PlanetScale Postgres + Hyperdrive

1. **Create the database.** PlanetScale → New database → **Postgres**, named `salonstaff-production` (room for a staging one later). Region: AWS Sydney (`ap-southeast-2`) is
   closest to Australian users; use the same region in each Worker's `placement.region`.
2. **Two roles** (PlanetScale → Roles):
   - `migrator`: permission to change the schema. Used only by `bun run deploy` to run migrations.
   - `app`: `pg_read_all_data` + `pg_write_all_data`. Used only by the Workers, through Hyperdrive.
3. **Hyperdrive**, with the `app` role's direct connection string (port 5432; Hyperdrive does the pooling,
   so not PlanetScale's PgBouncer port). Cloudflare dashboard (Salon Staff's account) → Hyperdrive →
   Create, named `salonstaff-production`, with caching off (`cf hyperdrive create` would take the
   password as an argument).
   Caching stays off: Hyperdrive would otherwise answer repeated reads from a cache for up to a minute, so
   a new message, an unread count or a just-posted job could show the old answer.
   Put its ID in `apps/api/cloudflare.config.ts` → the production `HYPERDRIVE` binding.
4. **Migrations** run from your machine with the migrator URL (`PRODUCTION_DATABASE_URL`) during `bun run deploy`.
   `packages/db/scripts/migrate.ts` turns on TLS verification for any non-local host.

Rotating a password: [rotate-a-secret.md](rotate-a-secret.md).

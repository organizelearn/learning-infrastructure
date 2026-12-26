-- Runs as migrator after every prisma migrate deploy.
-- The app has no reason to touch the list of applied migrations.
REVOKE ALL ON TABLE "_prisma_migrations" FROM runtime;

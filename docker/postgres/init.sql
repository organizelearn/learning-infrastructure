-- Runs once, when the data folder is empty. Creates two accounts with different rights:
--   migrator  owns the tables, used only for prisma migrate deploy
--   runtime   reads and writes rows, used by the web app, seed, publish, export and restore
\set ON_ERROR_STOP on
\getenv migrator_password STUDY_MIGRATOR_PASSWORD
\getenv runtime_password STUDY_RUNTIME_PASSWORD

CREATE ROLE migrator LOGIN PASSWORD :'migrator_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE runtime LOGIN PASSWORD :'runtime_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- The first migration asks for these too, and finds them already there.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO migrator, runtime;

ALTER SCHEMA public OWNER TO migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO runtime;

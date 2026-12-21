# Database tests (practice copy of the live database)

`live-schema-2026-12-21.sql` is a copy of the live Supabase database's design
(tables, rules, functions) exported on 21 Dec 2026. It holds no shop data and no keys.

`sql-files.test.mjs` loads it into an in-memory Postgres (PGlite), runs the three
2026-12-17 files from `sql/` twice each, and checks sales, returns, returns to
suppliers, roles, other shops, the GST report and the Tally export.

To run it (from the project folder):

    cd tests/db && npm init -y >/dev/null && npm install --legacy-peer-deps @electric-sql/pglite && node sql-files.test.mjs

It is not part of the app build.

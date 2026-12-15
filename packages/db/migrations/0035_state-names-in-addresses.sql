-- Addresses name the state, /jobs/victoria/…, where they had its code, /jobs/vic/… (D-74). A
-- renamed job's or salon's old address is looked up as the new code builds it, so each one gets
-- a copy in the new form. The code-form rows stay for the code already deployed.
INSERT INTO "slug_redirects" ("path", "kind", "target_id", "created_at")
SELECT
  regexp_replace(r."path", '^/(jobs|salons)/[a-z]+/', '/\1/' || s."name" || '/'),
  r."kind",
  r."target_id",
  r."created_at"
FROM "slug_redirects" r
JOIN (VALUES
  ('nsw', 'new-south-wales'),
  ('vic', 'victoria'),
  ('qld', 'queensland'),
  ('wa', 'western-australia'),
  ('sa', 'south-australia'),
  ('tas', 'tasmania'),
  ('act', 'australian-capital-territory'),
  ('nt', 'northern-territory')
) AS s ("code", "name") ON r."path" ~ ('^/(jobs|salons)/' || s."code" || '/')
ON CONFLICT ("path") DO NOTHING;

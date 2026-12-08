-- ==============================================================================
-- CHUSE - LEAST-PRIVILEGE SCRAPER DATABASE ROLE
-- ==============================================================================
-- IMPORTANT: Never hardcode or commit a real password in this file!
-- Replace <SET_STRONG_RANDOM_PASSWORD> in psql or pass via psql variable before running.
-- If you previously created `scraper_user` with a committed password, rotate it immediately:
--   ALTER ROLE scraper_user WITH PASSWORD '<NEW_STRONG_RANDOM_PASSWORD>';

CREATE ROLE scraper_user WITH LOGIN PASSWORD '<SET_STRONG_RANDOM_PASSWORD>';

-- 1. Grant basic connection usage to the public schema
GRANT USAGE ON SCHEMA public TO scraper_user;

-- 2. Least-privilege: grant access ONLY to public catalog tables (NEVER user PII tables
--    such as profiles, baskets, or shopping_lists)
GRANT SELECT, INSERT, UPDATE ON public.stores, public.products, public.prices, public.price_history TO scraper_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scraper_user;

-- 3. Explicitly revoke any accidental access to user data tables
REVOKE ALL ON public.profiles, public.baskets, public.shopping_lists FROM scraper_user;

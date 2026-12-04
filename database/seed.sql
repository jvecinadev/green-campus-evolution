-- ==============================================================================
-- SEED DATA — INFRASTRUCTURE ONLY
-- Sections + configurable settings. Deliberately contains NO users:
--   * the original seed users were bcrypt-hashed, but FR-AUTH-03 mandates Argon2id;
--   * keeping accounts in one place avoids two competing demo account sets.
-- Run order:  schema.sql  ->  seed.sql  ->  python seed_demo.py
-- ==============================================================================

-- 1. Section gardens. Names carry no grade prefix (grade_level is its own column).
INSERT INTO section_gardens (section_name, grade_level, school_year) VALUES
('Narra',  7, '2025-2026'),
('Molave', 8, '2025-2026'),
('Acacia', 9, '2025-2026');


-- 2. Default configurable settings (FR-ADM-04).
-- Every value uses the {"value": ...} envelope the application stores and that
-- `_get_endorsement_allowance()` unwraps. A bare scalar such as '10'::jsonb
-- reproduces the ValueError that crashed GET /endorsements/allowance.
INSERT INTO system_settings (setting_key, setting_value) VALUES
('daily_submission_limit',  '{"value": 10}'::jsonb),
('daily_endorsement_limit', '{"value": 5}'::jsonb),
('backdating_days',         '{"value": 7}'::jsonb),
('certificates_top_n',      '{"value": 3}'::jsonb),
('ai_prescreening_enabled', '{"value": true}'::jsonb),
('ai_bands',                '{"value": {"high_min": 0.750, "review_min": 0.400}}'::jsonb);
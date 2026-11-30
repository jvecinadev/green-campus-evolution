-- ==============================================================================
-- SEED DATA (Aligned with SRS Section 5 Schema)
-- ==============================================================================

-- 1. Insert Section Gardens (school_year 2025-2026)
INSERT INTO section_gardens (section_name, grade_level, school_year) VALUES
('Grade 7 - Rizal', 7, '2025-2026'),
('Grade 8 - Bonifacio', 8, '2025-2026'),
('Grade 9 - Mabini', 9, '2025-2026');

-- 2. Insert Users (Deterministic UUIDs for development & testing)
-- Admin
INSERT INTO users (user_id, username, password_hash, full_name, role, section_id, must_change_password) VALUES
('00000000-0000-0000-0000-000000000001', 'admin@school.edu.ph', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Principal Cruz', 'ADMIN', NULL, FALSE);

-- Officers
INSERT INTO users (user_id, username, password_hash, full_name, role, section_id, must_change_password) VALUES
('00000000-0000-0000-0000-000000000002', 'officer1@school.edu.ph', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Teacher Dela Cruz', 'OFFICER', NULL, FALSE),
('00000000-0000-0000-0000-000000000003', 'officer2@school.edu.ph', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Teacher Santos', 'OFFICER', NULL, FALSE);

-- Assign Officers to Sections via officer_sections
INSERT INTO officer_sections (user_id, section_id) VALUES
('00000000-0000-0000-0000-000000000002', 1),
('00000000-0000-0000-0000-000000000003', 2);

-- Learners (trg_users_after_insert automatically creates eco_profiles rows!)
INSERT INTO users (user_id, username, password_hash, full_name, role, section_id, must_change_password) VALUES
('00000000-0000-0000-0000-000000000004', '12345678901', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Juan Dela Cruz', 'LEARNER', 1, FALSE),
('00000000-0000-0000-0000-000000000005', '12345678902', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Maria Clara', 'LEARNER', 1, FALSE),
('00000000-0000-0000-0000-000000000006', '12345678903', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Jose Rizal', 'LEARNER', 2, FALSE),
('00000000-0000-0000-0000-000000000007', '12345678904', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Andres Bonifacio', 'LEARNER', 3, FALSE);

-- 3. Default Configurable Settings (FR-ADM-04)
INSERT INTO system_settings (setting_key, setting_value) VALUES
('ai_bands', '{"high_min": 0.750, "review_min": 0.400}'::jsonb),
('daily_submission_limit', '10'::jsonb),
('backdating_days', '7'::jsonb),
('certificates_top_n', '3'::jsonb);

-- 4. Insert Mock Pending Eco Logs (trg_eco_logs_before_insert sets section_id & points_value)
INSERT INTO eco_logs (user_id, section_id, activity_type, points_value, photo_path, photo_sha256, description) VALUES
('00000000-0000-0000-0000-000000000004', 1, 'Segregation', 5, 'mock1.jpg', '1111111111111111111111111111111111111111111111111111111111111111', 'Sorted plastics in the cafeteria.'),
('00000000-0000-0000-0000-000000000005', 1, 'Gardening', 15, 'mock2.jpg', '2222222222222222222222222222222222222222222222222222222222222222', 'Planted tomatoes in the Gulayan.'),
('00000000-0000-0000-0000-000000000006', 2, 'Clean_Up', 20, 'mock3.jpg', '3333333333333333333333333333333333333333333333333333333333333333', 'Cleaned the school quadrangle.');
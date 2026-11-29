-- ==============================================================================
-- SEED DATA (Mock Data for Development)
-- ==============================================================================

-- 1. Insert Sections
INSERT INTO sections (name, grade_level) VALUES 
('Grade 7 - Rizal', 7),
('Grade 8 - Bonifacio', 8),
('Grade 9 - Mabini', 9);

-- 2. Insert Users (Passwords are all 'password123' hashed with bcrypt for testing)
-- Admin
INSERT INTO users (username, password_hash, full_name, role, section_id) VALUES 
('admin@school.edu.ph', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Principal Cruz', 'ADMIN', NULL);

-- Officers
INSERT INTO users (username, password_hash, full_name, role, section_id) VALUES 
('officer1@school.edu.ph', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Teacher Dela Cruz', 'OFFICER', 1),
('officer2@school.edu.ph', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Teacher Santos', 'OFFICER', 2);

-- Learners (LRN as username)
INSERT INTO users (username, password_hash, full_name, role, section_id) VALUES 
('12345678901', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Juan Dela Cruz', 'LEARNER', 1),
('12345678902', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Maria Clara', 'LEARNER', 1),
('12345678903', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Jose Rizal', 'LEARNER', 2),
('12345678904', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/HS.8Y.G', 'Andres Bonifacio', 'LEARNER', 3);

-- 3. Initialize Eco Profiles and Gardens
-- (Triggers are not attached to INSERT, so we manually initialize them)
INSERT INTO eco_profiles (learner_id, eco_points, eco_rank) 
SELECT id, 0, 'Eco_Seed' FROM users WHERE role = 'LEARNER';

INSERT INTO section_gardens (section_id, total_section_points, garden_stage) 
SELECT id, 0, 'Barren_Plot' FROM sections;

-- 4. Insert Mock Eco Logs (Note: 'is_verified' is FALSE so the trigger won't fire yet)
INSERT INTO eco_logs (learner_id, section_id, activity_type, photo_path, description, points_earned) VALUES 
(4, 1, 'Segregation', '/uploads/mock1.jpg', 'Sorted plastics in the cafeteria.', 5),
(5, 1, 'Gardening', '/uploads/mock2.jpg', 'Planted tomatoes in the Gulayan.', 15),
(6, 2, 'Clean_Up', '/uploads/mock3.jpg', 'Cleaned the school quadrangle.', 20);

-- ==============================================================================
-- TEST THE TRIGGER!
-- ==============================================================================
-- Run this UPDATE to verify the trigger works. 
-- It should verify the log, give Juan (id:4) 5 points, and give Section 1 5 points.
-- UPDATE eco_logs SET is_verified = TRUE, status = 'VERIFIED' WHERE id = 1;
-- 
-- Check the results:
-- SELECT * FROM eco_profiles;
-- SELECT * FROM section_gardens;
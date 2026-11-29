-- ==============================================================================
-- ENUM TYPES
-- ==============================================================================
CREATE TYPE user_role AS ENUM ('LEARNER', 'OFFICER', 'ADMIN');
CREATE TYPE activity_type AS ENUM ('Segregation', 'Recycling', 'Gardening', 'Clean_Up');
CREATE TYPE log_status AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- ==============================================================================
-- TABLES
-- ==============================================================================

-- 1. Sections Table
CREATE TABLE sections (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    grade_level INT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(150) UNIQUE NOT NULL, -- LRN for students, email for staff
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role user_role NOT NULL DEFAULT 'LEARNER',
    section_id INT REFERENCES sections(id) ON DELETE SET NULL, -- Nullable for Admins
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Eco Logs Table
CREATE TABLE eco_logs (
    id SERIAL PRIMARY KEY,
    learner_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    section_id INT REFERENCES sections(id) ON DELETE CASCADE NOT NULL, -- Immutable at creation
    activity_type activity_type NOT NULL,
    photo_path VARCHAR(255) NOT NULL,
    description VARCHAR(280),
    status log_status DEFAULT 'PENDING',
    points_earned INT NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    reviewed_by INT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    rejection_reason VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraint: Ensure points match the activity type (Business Logic Security)
    CONSTRAINT valid_points CHECK (
        (activity_type = 'Segregation' AND points_earned = 5) OR
        (activity_type = 'Recycling' AND points_earned = 10) OR
        (activity_type = 'Gardening' AND points_earned = 15) OR
        (activity_type = 'Clean_Up' AND points_earned = 20)
    )
);

-- 4. Eco Profiles Table (Individual Gamification)
CREATE TABLE eco_profiles (
    learner_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    eco_points INT DEFAULT 0,
    eco_rank VARCHAR(50) DEFAULT 'Eco_Seed'
);

-- 5. Section Gardens Table (Collective Gamification)
CREATE TABLE section_gardens (
    section_id INT PRIMARY KEY REFERENCES sections(id) ON DELETE CASCADE,
    total_section_points INT DEFAULT 0,
    garden_stage VARCHAR(50) DEFAULT 'Barren_Plot'
);

-- 6. Endorsements Table (Peer Validation)
CREATE TABLE endorsements (
    id SERIAL PRIMARY KEY,
    log_id INT REFERENCES eco_logs(id) ON DELETE CASCADE NOT NULL,
    endorser_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- A learner can only endorse a specific log once
    UNIQUE(log_id, endorser_id)
);

-- ==============================================================================
-- INDEXES (For Performance)
-- ==============================================================================
CREATE INDEX idx_users_section ON users(section_id);
CREATE INDEX idx_eco_logs_status ON eco_logs(status);
CREATE INDEX idx_eco_logs_learner ON eco_logs(learner_id);
CREATE INDEX idx_eco_logs_section ON eco_logs(section_id);
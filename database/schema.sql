-- ==============================================================================
-- 5.3 ENUMERATED TYPES
-- ==============================================================================
CREATE TYPE user_role AS ENUM ('LEARNER', 'OFFICER', 'ADMIN');
CREATE TYPE activity_type AS ENUM ('Segregation', 'Recycling', 'Gardening', 'Clean_Up');
CREATE TYPE log_status AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE eco_rank_t AS ENUM ('Eco_Seed', 'Sprout', 'Forest_Guardian');
CREATE TYPE garden_stage_t AS ENUM ('Barren_Plot', 'Seedling_Bed', 'Blooming_Garden', 'Eco_Sanctuary');

-- ==============================================================================
-- 5.4 TABLE DEFINITIONS
-- ==============================================================================

-- 5.4.1 section_gardens
CREATE TABLE section_gardens (
    section_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    section_name VARCHAR(80) NOT NULL,
    grade_level SMALLINT NOT NULL CHECK (grade_level BETWEEN 7 AND 12),
    school_year VARCHAR(9) NOT NULL CHECK (school_year ~ '^[0-9]{4}-[0-9]{4}$'),
    total_points INTEGER NOT NULL DEFAULT 0 CHECK (total_points >= 0),
    garden_stage garden_stage_t NOT NULL DEFAULT 'Barren_Plot',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_section_year UNIQUE (section_name, grade_level, school_year)
);

-- 5.4.2 users & officer_sections
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(64) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    role user_role NOT NULL,
    section_id INTEGER REFERENCES section_gardens (section_id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
    failed_login_count SMALLINT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_learner_has_section CHECK (role <> 'LEARNER' OR section_id IS NOT NULL)
);

CREATE UNIQUE INDEX uq_users_username ON users (lower(username));
CREATE INDEX ix_users_section ON users (section_id) WHERE role = 'LEARNER';

CREATE TABLE officer_sections (
    user_id UUID NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    section_id INTEGER NOT NULL REFERENCES section_gardens (section_id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, section_id)
);

-- 5.4.3 eco_profiles
CREATE TABLE eco_profiles (
    user_id UUID PRIMARY KEY REFERENCES users (user_id) ON DELETE CASCADE,
    total_points INTEGER NOT NULL DEFAULT 0 CHECK (total_points >= 0),
    eco_rank eco_rank_t NOT NULL DEFAULT 'Eco_Seed',
    verified_log_count INTEGER NOT NULL DEFAULT 0,
    endorsements_received INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_eco_profiles_points ON eco_profiles (total_points DESC);

-- 5.4.4 eco_logs
CREATE TABLE eco_logs (
    log_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    section_id INTEGER NOT NULL REFERENCES section_gardens (section_id),
    activity_type activity_type NOT NULL,
    points_value SMALLINT NOT NULL CHECK (points_value IN (5, 10, 15, 20)),
    description VARCHAR(280),
    photo_path VARCHAR(255) NOT NULL,
    photo_sha256 CHAR(64) NOT NULL,
    activity_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Manila')::date),
    status log_status NOT NULL DEFAULT 'PENDING',
    is_verified SMALLINT NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
    ai_status VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK (ai_status IN ('PENDING', 'COMPLETED', 'UNAVAILABLE')),
    ai_confidence NUMERIC(4,3) CHECK (ai_confidence BETWEEN 0 AND 1),
    ai_labels JSONB,
    ai_model VARCHAR(60),
    ai_evaluated_at TIMESTAMPTZ,
    reviewed_by UUID REFERENCES users (user_id),
    reviewed_at TIMESTAMPTZ,
    rejection_reason VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_status_flag CHECK ((status = 'VERIFIED') = (is_verified = 1)),
    CONSTRAINT ck_review_fields CHECK (
        (status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
        (status <> 'PENDING' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    ),
    CONSTRAINT ck_reject_reason CHECK (status <> 'REJECTED' OR rejection_reason IS NOT NULL),
    CONSTRAINT ck_no_self_review CHECK (reviewed_by IS DISTINCT FROM user_id),
    CONSTRAINT ck_points_match CHECK (
        (activity_type = 'Segregation' AND points_value = 5) OR
        (activity_type = 'Recycling' AND points_value = 10) OR
        (activity_type = 'Gardening' AND points_value = 15) OR
        (activity_type = 'Clean_Up' AND points_value = 20)
    )
);

CREATE INDEX ix_eco_logs_queue ON eco_logs (section_id, created_at) WHERE status = 'PENDING';
CREATE INDEX ix_eco_logs_user ON eco_logs (user_id, created_at DESC);
CREATE INDEX ix_eco_logs_verified_month ON eco_logs (section_id, reviewed_at) WHERE status = 'VERIFIED';
CREATE INDEX ix_eco_logs_photo ON eco_logs (photo_sha256);
CREATE UNIQUE INDEX uq_eco_logs_user_photo ON eco_logs (user_id, photo_sha256) WHERE status <> 'REJECTED';

-- 5.4.5 endorsements
CREATE TABLE endorsements (
    endorsement_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    log_id BIGINT NOT NULL REFERENCES eco_logs (log_id) ON DELETE RESTRICT,
    endorser_id UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    recipient_id UUID NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
    section_id INTEGER NOT NULL REFERENCES section_gardens (section_id),
    points_awarded SMALLINT NOT NULL DEFAULT 1 CHECK (points_awarded = 1),
    endorsed_on DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Manila')::date),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_endorser_log UNIQUE (endorser_id, log_id),
    CONSTRAINT ck_no_self_endorse CHECK (endorser_id <> recipient_id)
);

CREATE INDEX ix_endorsements_endorser_day ON endorsements (endorser_id, endorsed_on);
CREATE INDEX ix_endorsements_log ON endorsements (log_id);
CREATE INDEX ix_endorsements_section_month ON endorsements (section_id, created_at);

-- 5.4.6 Supporting tables
CREATE TABLE notifications (
    notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_notifications_unread ON notifications (user_id, created_at DESC) WHERE NOT is_read;

CREATE TABLE certificates (
    certificate_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    section_id INTEGER NOT NULL REFERENCES section_gardens (section_id),
    period_month DATE NOT NULL CHECK (EXTRACT(DAY FROM period_month) = 1),
    placement SMALLINT NOT NULL CHECK (placement BETWEEN 1 AND 10),
    total_points INTEGER NOT NULL CHECK (total_points > 0),
    ranking_basis VARCHAR(20) NOT NULL DEFAULT 'TOTAL_POINTS',
    revision SMALLINT NOT NULL DEFAULT 1,
    certificate_no VARCHAR(40) NOT NULL UNIQUE,
    file_path VARCHAR(255) NOT NULL,
    generated_by UUID NOT NULL REFERENCES users (user_id),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_certificate_revision UNIQUE (section_id, period_month, revision)
);

CREATE TABLE audit_logs (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id UUID REFERENCES users (user_id) ON DELETE SET NULL,
    action VARCHAR(60) NOT NULL,
    entity_type VARCHAR(40),
    entity_id VARCHAR(64),
    detail JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supporting Auth & Configurable Settings Tables (FR-AUTH-04 & FR-ADM-04)
CREATE TABLE refresh_tokens (
    token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE system_settings (
    setting_key VARCHAR(60) PRIMARY KEY,
    setting_value JSONB NOT NULL,
    updated_by UUID REFERENCES users (user_id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
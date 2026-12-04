-- ==============================================================================
-- GREEN CAMPUS EVOLUTION — SCHEMA (SRS §5)
-- PostgreSQL 16. NOT idempotent: run against a freshly created database.
--   dropdb/createdb  ->  \i schema.sql  ->  \i seed.sql  ->  python seed_demo.py
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid(), gen_random_bytes()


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
-- section_name carries NO grade prefix: grade_level is its own column and
-- uq_section_year is (section_name, grade_level, school_year), so "Narra"
-- may legitimately exist for grade 7 in SY 2025-2026 and grade 8 in 2026-2027.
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
        (activity_type = 'Recycling'   AND points_value = 10) OR
        (activity_type = 'Gardening'   AND points_value = 15) OR
        (activity_type = 'Clean_Up'    AND points_value = 20)
    )
);

CREATE INDEX ix_eco_logs_queue ON eco_logs (section_id, created_at) WHERE status = 'PENDING';
CREATE INDEX ix_eco_logs_user ON eco_logs (user_id, created_at DESC);
CREATE INDEX ix_eco_logs_verified_month ON eco_logs (section_id, reviewed_at) WHERE status = 'VERIFIED';
CREATE INDEX ix_eco_logs_photo ON eco_logs (photo_sha256);
CREATE INDEX ix_eco_logs_overdue ON eco_logs (activity_date) WHERE status = 'PENDING';   -- FR-VER-08
-- Same learner re-uploading identical bytes -> 409 (FR-LOG-08).
-- REJECTED is excluded so a learner may resubmit after rejection.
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
    CONSTRAINT uq_endorser_log UNIQUE (endorser_id, log_id),   -- once per log (FR-END-03)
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
    CONSTRAINT uq_certificate_revision UNIQUE (section_id, period_month, revision),
    CONSTRAINT ck_ranking_basis CHECK (ranking_basis IN ('TOTAL_POINTS', 'PER_LEARNER'))   -- SRS 5.7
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


-- Supporting Auth & Configurable Settings tables (FR-AUTH-04, FR-ADM-04)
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


-- ==============================================================================
-- 5.5.1 TIER-RESOLUTION HELPER FUNCTIONS
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_activity_points(p activity_type)
RETURNS SMALLINT LANGUAGE sql IMMUTABLE AS $$
    SELECT (CASE p
        WHEN 'Segregation' THEN 5
        WHEN 'Recycling'   THEN 10
        WHEN 'Gardening'   THEN 15
        WHEN 'Clean_Up'    THEN 20
    END)::smallint
$$;

CREATE OR REPLACE FUNCTION fn_resolve_eco_rank(p_points INTEGER)
RETURNS eco_rank_t LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN p_points >= 150 THEN 'Forest_Guardian'::eco_rank_t
        WHEN p_points >=  50 THEN 'Sprout'::eco_rank_t
        ELSE 'Eco_Seed'::eco_rank_t
    END
$$;

CREATE OR REPLACE FUNCTION fn_resolve_garden_stage(p_points INTEGER)
RETURNS garden_stage_t LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN p_points >= 3000 THEN 'Eco_Sanctuary'::garden_stage_t
        WHEN p_points >= 1500 THEN 'Blooming_Garden'::garden_stage_t
        WHEN p_points >=  500 THEN 'Seedling_Bed'::garden_stage_t
        ELSE 'Barren_Plot'::garden_stage_t
    END
$$;


-- ==============================================================================
-- 5.5.2 VERIFICATION TRIGGER (CORE GAMIFICATION LOGIC)
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_eco_logs_after_verify()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE eco_profiles
    SET total_points = total_points + NEW.points_value,
        eco_rank = fn_resolve_eco_rank(total_points + NEW.points_value),
        verified_log_count = verified_log_count + 1,
        updated_at = now()
    WHERE user_id = NEW.user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No eco_profile exists for user %', NEW.user_id
            USING ERRCODE = 'UE422';
    END IF;

    UPDATE section_gardens
    SET total_points = total_points + NEW.points_value,
        garden_stage = fn_resolve_garden_stage(total_points + NEW.points_value),
        updated_at = now()
    WHERE section_id = NEW.section_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No section_garden exists for section %', NEW.section_id
            USING ERRCODE = 'UE422';
    END IF;

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_eco_logs_after_verify
AFTER UPDATE OF is_verified ON eco_logs
FOR EACH ROW
WHEN (OLD.is_verified = 0 AND NEW.is_verified = 1)
EXECUTE FUNCTION fn_eco_logs_after_verify();


-- ==============================================================================
-- 5.5.3 ENDORSEMENT TRIGGERS
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_endorsements_before_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_end_role user_role;
    v_end_section INTEGER;
    v_end_active BOOLEAN;
    v_log_author UUID;
    v_log_section INTEGER;
    v_log_status log_status;
    v_today DATE := (now() AT TIME ZONE 'Asia/Manila')::date;
    v_given_today INTEGER;
BEGIN
    -- Serialise concurrent endorsements by the same user so the daily cap
    -- cannot be exceeded by two simultaneous requests.
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.endorser_id::text, 0));

    SELECT role, section_id, is_active
    INTO v_end_role, v_end_section, v_end_active
    FROM users WHERE user_id = NEW.endorser_id;

    IF NOT FOUND OR v_end_role <> 'LEARNER' OR NOT v_end_active THEN
        RAISE EXCEPTION 'Endorser must be an active learner'
            USING ERRCODE = 'UE403';
    END IF;

    SELECT user_id, section_id, status
    INTO v_log_author, v_log_section, v_log_status
    FROM eco_logs WHERE log_id = NEW.log_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Log % does not exist', NEW.log_id
            USING ERRCODE = 'UE422';
    END IF;

    IF v_log_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Only verified logs may be endorsed'
            USING ERRCODE = 'UE422';
    END IF;

    IF v_log_author = NEW.endorser_id THEN
        RAISE EXCEPTION 'A learner may not endorse their own log'
            USING ERRCODE = 'UE422';
    END IF;

    IF v_log_section IS DISTINCT FROM v_end_section THEN
        RAISE EXCEPTION 'Endorser and author must belong to the same section'
            USING ERRCODE = 'UE422';
    END IF;

    SELECT count(*) INTO v_given_today
    FROM endorsements
    WHERE endorser_id = NEW.endorser_id AND endorsed_on = v_today;

    IF v_given_today >= 5 THEN
        RAISE EXCEPTION 'Daily endorsement limit of 5 reached'
            USING ERRCODE = 'UE429';
    END IF;

    NEW.recipient_id   := v_log_author;
    NEW.section_id     := v_log_section;
    NEW.endorsed_on    := v_today;
    NEW.points_awarded := 1;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION fn_endorsements_after_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE eco_profiles
    SET total_points = total_points + NEW.points_awarded,
        eco_rank = fn_resolve_eco_rank(total_points + NEW.points_awarded),
        endorsements_received = endorsements_received + 1,
        updated_at = now()
    WHERE user_id = NEW.recipient_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No eco_profile exists for user %', NEW.recipient_id
            USING ERRCODE = 'UE422';
    END IF;

    UPDATE section_gardens
    SET total_points = total_points + NEW.points_awarded,
        garden_stage = fn_resolve_garden_stage(total_points + NEW.points_awarded),
        updated_at = now()
    WHERE section_id = NEW.section_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No section_garden exists for section %', NEW.section_id
            USING ERRCODE = 'UE422';
    END IF;

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_endorsements_before_insert
BEFORE INSERT ON endorsements
FOR EACH ROW EXECUTE FUNCTION fn_endorsements_before_insert();

CREATE TRIGGER trg_endorsements_after_insert
AFTER INSERT ON endorsements
FOR EACH ROW EXECUTE FUNCTION fn_endorsements_after_insert();


-- ==============================================================================
-- 5.5.4 INTEGRITY GUARDS
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_eco_logs_before_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_section INTEGER;
    v_role user_role;
    v_active BOOLEAN;
BEGIN
    SELECT section_id, role, is_active
    INTO v_section, v_role, v_active
    FROM users WHERE user_id = NEW.user_id;

    IF NOT FOUND OR v_role <> 'LEARNER' OR NOT v_active THEN
        RAISE EXCEPTION 'A log may only be created by an active learner'
            USING ERRCODE = 'UE403';
    END IF;

    -- FR-LOG-02: default to Manila "today".
    NEW.activity_date := COALESCE(NEW.activity_date, (NOW() AT TIME ZONE 'Asia/Manila')::DATE);
    NEW.section_id    := v_section;
    NEW.points_value  := fn_activity_points(NEW.activity_type);
    NEW.status        := 'PENDING';
    NEW.is_verified   := 0;
    NEW.reviewed_by   := NULL;
    NEW.reviewed_at   := NULL;
    NEW.rejection_reason := NULL;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION fn_eco_logs_before_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.user_id      <> OLD.user_id
       OR NEW.section_id <> OLD.section_id
       OR NEW.activity_type <> OLD.activity_type
       OR NEW.points_value  <> OLD.points_value
       OR NEW.photo_path    <> OLD.photo_path
       OR NEW.photo_sha256  <> OLD.photo_sha256 THEN
        RAISE EXCEPTION 'Immutable column of eco_logs modified (log %)', OLD.log_id
            USING ERRCODE = '55000';
    END IF;

    -- FR-VER-05: a finalised log can never transition again.
    IF OLD.status <> 'PENDING'
       AND (NEW.status <> OLD.status OR NEW.is_verified <> OLD.is_verified) THEN
        RAISE EXCEPTION 'Log % is already finalised as %', OLD.log_id, OLD.status
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION fn_forbid_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% on % is not permitted', TG_OP, TG_TABLE_NAME
        USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_eco_logs_before_insert
BEFORE INSERT ON eco_logs
FOR EACH ROW EXECUTE FUNCTION fn_eco_logs_before_insert();

CREATE TRIGGER trg_eco_logs_before_update
BEFORE UPDATE ON eco_logs
FOR EACH ROW EXECUTE FUNCTION fn_eco_logs_before_update();

CREATE TRIGGER trg_eco_logs_no_delete
BEFORE DELETE ON eco_logs
FOR EACH ROW EXECUTE FUNCTION fn_forbid_mutation();

CREATE TRIGGER trg_endorsements_immutable
BEFORE UPDATE OR DELETE ON endorsements
FOR EACH ROW EXECUTE FUNCTION fn_forbid_mutation();

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION fn_forbid_mutation();


-- ==============================================================================
-- 5.5.5 PROVISIONING AND NOTIFICATION TRIGGERS
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_users_after_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.role = 'LEARNER' THEN
        INSERT INTO eco_profiles (user_id) VALUES (NEW.user_id)
        ON CONFLICT (user_id) DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_users_after_insert
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION fn_users_after_insert();

CREATE OR REPLACE FUNCTION fn_notify_rank_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notifications (user_id, type, payload)
    VALUES (
        NEW.user_id,
        'RANK_CHANGED',
        jsonb_build_object(
            'from', OLD.eco_rank::text,
            'to', NEW.eco_rank::text,
            'total_points', NEW.total_points
        )
    );
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_eco_profiles_rank_change
AFTER UPDATE OF eco_rank ON eco_profiles
FOR EACH ROW
WHEN (OLD.eco_rank IS DISTINCT FROM NEW.eco_rank)
EXECUTE FUNCTION fn_notify_rank_change();

CREATE OR REPLACE FUNCTION fn_notify_stage_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notifications (user_id, type, payload)
    SELECT u.user_id,
           'STAGE_CHANGED',
           jsonb_build_object(
               'section_id', NEW.section_id,
               'from', OLD.garden_stage::text,
               'to', NEW.garden_stage::text,
               'total_points', NEW.total_points
           )
    FROM users u
    WHERE u.is_active
      AND (
          u.section_id = NEW.section_id
          OR u.user_id IN (
              SELECT os.user_id FROM officer_sections os WHERE os.section_id = NEW.section_id
          )
      );
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_section_gardens_stage_change
AFTER UPDATE OF garden_stage ON section_gardens
FOR EACH ROW
WHEN (OLD.garden_stage IS DISTINCT FROM NEW.garden_stage)
EXECUTE FUNCTION fn_notify_stage_change();


-- ==============================================================================
-- 5.5.6 CONSISTENCY CONSTRAINTS
-- ==============================================================================
ALTER TABLE eco_profiles
    ADD CONSTRAINT ck_rank_matches_points
    CHECK (eco_rank = fn_resolve_eco_rank(total_points));

ALTER TABLE section_gardens
    ADD CONSTRAINT ck_stage_matches_points
    CHECK (garden_stage = fn_resolve_garden_stage(total_points));
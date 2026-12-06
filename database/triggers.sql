-- ==============================================================================
-- REFERENCE COPY: functions and triggers (SRS 5.5)
-- These definitions are ALREADY included in schema.sql, which is the single
-- source of truth. Do NOT load this file after schema.sql (CREATE TRIGGER would
-- fail with "already exists"). Keep it in sync when schema.sql changes; it is
-- kept for readability and code review of the business rules.
-- ==============================================================================

-- ==============================================================================
-- 5.5.1 TIER-RESOLUTION HELPER FUNCTIONS
-- ==============================================================================
CREATE OR REPLACE FUNCTION fn_activity_points(p activity_type)
RETURNS SMALLINT LANGUAGE sql IMMUTABLE AS $$
    SELECT (CASE p
        WHEN 'Segregation' THEN 5
        WHEN 'Recycling' THEN 10
        WHEN 'Gardening' THEN 15
        WHEN 'Clean_Up' THEN 20
    END)::smallint
$$;

CREATE OR REPLACE FUNCTION fn_resolve_eco_rank(p_points INTEGER)
RETURNS eco_rank_t LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN p_points >= 150 THEN 'Forest_Guardian'::eco_rank_t
        WHEN p_points >= 50 THEN 'Sprout'::eco_rank_t
        ELSE 'Eco_Seed'::eco_rank_t
    END
$$;

CREATE OR REPLACE FUNCTION fn_resolve_garden_stage(p_points INTEGER)
RETURNS garden_stage_t LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN p_points >= 3000 THEN 'Eco_Sanctuary'::garden_stage_t
        WHEN p_points >= 1500 THEN 'Blooming_Garden'::garden_stage_t
        WHEN p_points >= 500 THEN 'Seedling_Bed'::garden_stage_t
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

    NEW.recipient_id := v_log_author;
    NEW.section_id := v_log_section;
    NEW.endorsed_on := v_today;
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

    NEW.activity_date := COALESCE(NEW.activity_date, (NOW() AT TIME ZONE 'Asia/Manila')::DATE);
    NEW.section_id := v_section;
    NEW.points_value := fn_activity_points(NEW.activity_type);
    NEW.status := 'PENDING';
    NEW.is_verified := 0;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.rejection_reason := NULL;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION fn_eco_logs_before_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.user_id <> OLD.user_id
       OR NEW.section_id <> OLD.section_id
       OR NEW.activity_type <> OLD.activity_type
       OR NEW.points_value <> OLD.points_value
       OR NEW.photo_path <> OLD.photo_path
       OR NEW.photo_sha256 <> OLD.photo_sha256 THEN
        RAISE EXCEPTION 'Immutable column of eco_logs modified (log %)', OLD.log_id
            USING ERRCODE = '55000';
    END IF;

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
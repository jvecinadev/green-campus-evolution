-- ==============================================================================
-- GAMIFICATION TRIGGER FUNCTION
-- ==============================================================================
CREATE OR REPLACE FUNCTION process_verified_eco_log()
RETURNS TRIGGER AS $$
DECLARE
    new_learner_points INT;
    new_section_points INT;
    v_new_rank VARCHAR(50);
    v_new_stage VARCHAR(50);
BEGIN
    -- Only execute if the log is transitioning from unverified to verified
    IF NEW.is_verified = TRUE AND OLD.is_verified = FALSE THEN
        
        -- 1. UPDATE LEARNER PROFILE
        UPDATE eco_profiles
        SET eco_points = eco_points + NEW.points_earned
        WHERE learner_id = NEW.learner_id
        RETURNING eco_points INTO new_learner_points;

        -- Determine Learner Rank based on new points
        IF new_learner_points >= 150 THEN
            v_new_rank := 'Forest_Guardian';
        ELSIF new_learner_points >= 50 THEN
            v_new_rank := 'Sprout';
        ELSE
            v_new_rank := 'Eco_Seed';
        END IF;

        UPDATE eco_profiles
        SET eco_rank = v_new_rank
        WHERE learner_id = NEW.learner_id;

        -- 2. UPDATE SECTION GARDEN
        UPDATE section_gardens
        SET total_section_points = total_section_points + NEW.points_earned
        WHERE section_id = NEW.section_id
        RETURNING total_section_points INTO new_section_points;

        -- Determine Garden Stage based on new section points
        IF new_section_points >= 3000 THEN
            v_new_stage := 'Eco_Sanctuary';
        ELSIF new_section_points >= 1500 THEN
            v_new_stage := 'Blooming_Garden';
        ELSIF new_section_points >= 500 THEN
            v_new_stage := 'Seedling_Bed';
        ELSE
            v_new_stage := 'Barren_Plot';
        END IF;

        UPDATE section_gardens
        SET garden_stage = v_new_stage
        WHERE section_id = NEW.section_id;
        
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==============================================================================
-- TRIGGER DEFINITION
-- ==============================================================================
CREATE TRIGGER trigger_eco_log_verified
AFTER UPDATE ON eco_logs
FOR EACH ROW
EXECUTE FUNCTION process_verified_eco_log();
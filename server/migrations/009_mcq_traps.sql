-- Multiple-choice traps: which trap a wrong answer fell into, and which traps the question offered.
-- Filled from the exercise's annotations (traps / reasoning); NULL for questions without annotations.
ALTER TABLE item_responses ADD COLUMN trap TEXT;          -- trap of the distractor chosen
ALTER TABLE item_responses ADD COLUMN traps_json TEXT;    -- JSON array of the traps present among the distractors
CREATE INDEX idx_item_responses_trap ON item_responses(user_id, trap, created_at);

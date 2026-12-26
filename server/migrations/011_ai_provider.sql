-- AI service chosen by the profile for corrections (anthropic | gemini). NULL = default of the server (.env).
ALTER TABLE users ADD COLUMN ai_provider TEXT;

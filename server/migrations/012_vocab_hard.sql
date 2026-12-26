-- "My hard words": a group each user fills by hand. Separate from vocab_cards, so marking a word never moves its schedule.
CREATE TABLE vocab_hard (
  user_id TEXT NOT NULL,
  word_id TEXT NOT NULL,            -- bank entry id, or card id for a personal card
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, word_id)
);

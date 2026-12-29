-- Reading page: which texts each profile has read, and the translation kept with a word saved from a text.
CREATE TABLE library_reads (
  user_id TEXT NOT NULL,
  text_id TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, text_id)
);
ALTER TABLE vocab_cards ADD COLUMN translation_fr TEXT;   -- personal cards only; a bank entry has its own
ALTER TABLE vocab_cards ADD COLUMN sense TEXT;

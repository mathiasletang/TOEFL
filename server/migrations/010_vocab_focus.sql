-- Selection of the bank (tag, see VOCAB_SELECTIONS) whose words are introduced first in the daily session. NULL = normal order.
ALTER TABLE users ADD COLUMN vocab_focus TEXT;

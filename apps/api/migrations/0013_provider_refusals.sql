-- A refused grant's provider_tokens row is dropped; this keeps every device prompting to reconnect,
-- not only the one whose request saw the refusal. Cleared by a reconnect or disconnect.
CREATE TABLE provider_refusals (
  user_id    TEXT NOT NULL REFERENCES users(id),
  provider   TEXT NOT NULL,
  refused_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider)
);

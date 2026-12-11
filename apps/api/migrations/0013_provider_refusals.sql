-- A grant the provider refused (ENG-217): its row is gone, but every device must still be told to
-- reconnect, not only the one whose request saw the refusal. Cleared by a reconnect or disconnect.
CREATE TABLE provider_refusals (
  user_id    TEXT NOT NULL REFERENCES users(id),
  provider   TEXT NOT NULL,
  refused_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider)
);

-- Synthetic inputs for the design test. Run only in a disposable database.
INSERT INTO workflows (id, name, description, steps, "createdAt", "updatedAt")
VALUES
  ('example', 'Research brief', 'Test migration', '["Extract facts","Summarize","Summarize"]', now(), now()),
  ('empty', 'Blank draft', '', '[]', now(), now());

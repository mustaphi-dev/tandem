CREATE TABLE draft_images (
  owner TEXT NOT NULL,
  session TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (owner, session, id)
);

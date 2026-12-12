CREATE TABLE sessions (owner TEXT NOT NULL, id TEXT NOT NULL, revision TEXT NOT NULL, metadata TEXT, updated INTEGER NOT NULL, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE turns (owner TEXT NOT NULL, session TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,session,id));
--> statement-breakpoint
CREATE TABLE versions (owner TEXT NOT NULL, session TEXT NOT NULL, number INTEGER NOT NULL, tag TEXT NOT NULL, created INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,session,number));
--> statement-breakpoint
CREATE TABLE accounts (owner TEXT NOT NULL, id TEXT NOT NULL, sealed TEXT NOT NULL, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE challenges (owner TEXT NOT NULL, state TEXT NOT NULL, account TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(owner,state));

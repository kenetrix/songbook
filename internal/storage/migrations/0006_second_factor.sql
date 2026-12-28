-- Second factor by authenticator app. Without a secret it is turned off.
ALTER TABLE users ADD COLUMN totp_secret BLOB;
-- Time step of the last accepted code, so that no code works twice.
ALTER TABLE users ADD COLUMN totp_last_step INTEGER NOT NULL DEFAULT 0;

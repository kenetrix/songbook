-- Login through an OpenID Connect provider. Without a row it is turned off.
CREATE TABLE sso_settings (
    id            INTEGER PRIMARY KEY CHECK (id = 1),
    name          TEXT    NOT NULL,
    issuer        TEXT    NOT NULL,
    client_id     TEXT    NOT NULL,
    client_secret TEXT    NOT NULL,
    origin        TEXT    NOT NULL,
    create_users  INTEGER NOT NULL
);

-- The account at the provider that may log in as this user.
ALTER TABLE users ADD COLUMN sso_issuer TEXT;
ALTER TABLE users ADD COLUMN sso_subject TEXT;
CREATE UNIQUE INDEX users_sso ON users (sso_issuer, sso_subject);

-- Arab Lounge durable data model (also initialized automatically by server.js)
CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, username VARCHAR(24) NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, password_salt TEXT NOT NULL,
 avatar TEXT DEFAULT '', status VARCHAR(80) DEFAULT '', bio VARCHAR(240) DEFAULT '',
 created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS friendships (
 id BIGSERIAL PRIMARY KEY, requester BIGINT REFERENCES users(id) ON DELETE CASCADE,
 addressee BIGINT REFERENCES users(id) ON DELETE CASCADE,
 status VARCHAR(12) NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ DEFAULT now(),
 UNIQUE(requester,addressee)
);
CREATE TABLE IF NOT EXISTS messages (
 id BIGSERIAL PRIMARY KEY, room VARCHAR(60), sender BIGINT REFERENCES users(id) ON DELETE SET NULL,
 recipient BIGINT REFERENCES users(id) ON DELETE SET NULL, guest_name VARCHAR(24),
 body TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_room_created_idx ON messages(room,created_at DESC);
CREATE TABLE IF NOT EXISTS diary_posts (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
 body VARCHAR(1200) NOT NULL, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reports (
 id BIGSERIAL PRIMARY KEY, reporter BIGINT REFERENCES users(id) ON DELETE SET NULL,
 target_name VARCHAR(24), reason VARCHAR(500) NOT NULL, status VARCHAR(16) DEFAULT 'open',
 created_at TIMESTAMPTZ DEFAULT now()
);
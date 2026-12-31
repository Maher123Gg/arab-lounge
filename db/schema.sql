CREATE TABLE IF NOT EXISTS users(id BIGSERIAL PRIMARY KEY,username VARCHAR(24) NOT NULL UNIQUE,password_hash TEXT NOT NULL,password_salt TEXT NOT NULL,avatar TEXT DEFAULT '',status VARCHAR(80) DEFAULT '',bio VARCHAR(240) DEFAULT '',created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS friendships(id BIGSERIAL PRIMARY KEY,requester BIGINT REFERENCES users(id) ON DELETE CASCADE,addressee BIGINT REFERENCES users(id) ON DELETE CASCADE,status VARCHAR(12) NOT NULL DEFAULT 'pending',created_at TIMESTAMPTZ DEFAULT now(),UNIQUE(requester,addressee));
CREATE UNIQUE INDEX IF NOT EXISTS friendships_canonical_unique ON friendships ((LEAST(requester,addressee)), (GREATEST(requester,addressee)));
CREATE TABLE IF NOT EXISTS messages(id BIGSERIAL PRIMARY KEY,room VARCHAR(60),sender BIGINT REFERENCES users(id) ON DELETE SET NULL,recipient BIGINT REFERENCES users(id) ON DELETE SET NULL,guest_name VARCHAR(24),body TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS messages_room_created_idx ON messages(room,created_at DESC);
CREATE TABLE IF NOT EXISTS diary_posts(id BIGSERIAL PRIMARY KEY,user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,body VARCHAR(1200) NOT NULL,created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS reports(id BIGSERIAL PRIMARY KEY,reporter BIGINT REFERENCES users(id) ON DELETE SET NULL,target_name VARCHAR(24),reason VARCHAR(500) NOT NULL,status VARCHAR(16) DEFAULT 'open',created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS blocks(user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,target_id BIGINT REFERENCES users(id) ON DELETE CASCADE,created_at TIMESTAMPTZ DEFAULT now(),PRIMARY KEY(user_id,target_id));
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_vip BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'purple';
ALTER TABLE users ADD COLUMN IF NOT EXISTS age SMALLINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(32);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(lower(email)) WHERE email IS NOT NULL;
CREATE TABLE IF NOT EXISTS rooms(id BIGSERIAL PRIMARY KEY,name TEXT UNIQUE NOT NULL,slug TEXT UNIQUE NOT NULL,category TEXT DEFAULT 'general',description TEXT DEFAULT '');
ALTER TABLE messages ADD COLUMN IF NOT EXISTS room_id BIGINT REFERENCES rooms(id);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'text';
CREATE TABLE IF NOT EXISTS favorites(user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,room_id BIGINT REFERENCES rooms(id) ON DELETE CASCADE,PRIMARY KEY(user_id,room_id));
CREATE TABLE IF NOT EXISTS presence(user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,room_id BIGINT REFERENCES rooms(id),online BOOLEAN DEFAULT false,last_seen TIMESTAMPTZ DEFAULT now());

INSERT INTO rooms(name,slug) VALUES ('العامة','room-1'),
('سوريا','room-2'),
('لبنان','room-3'),
('العراق','room-4'),
('مصر','room-5'),
('الخليج','room-6'),
('المغرب العربي','room-7'),
('السعودية','room-8'),
('الأردن','room-9'),
('فلسطين','room-10'),
('اليمن','room-11'),
('الإمارات','room-12'),
('الكويت','room-13'),
('قطر','room-14'),
('البحرين','room-15'),
('عمان','room-16'),
('السودان','room-17'),
('الصومال','room-18'),
('موريتانيا','room-19'),
('جيبوتي','room-20'),
('جزر القمر','room-21'),
('الجزائر','room-22'),
('تونس','room-23'),
('ليبيا','room-24'),
('المغرب','room-25'),
('القاهرة','room-26'),
('الرياض','room-27'),
('جدة','room-28'),
('بغداد','room-29'),
('دمشق','room-30'),
('بيروت','room-31'),
('المغتربون','room-32'),
('الموسيقى','room-33'),
('الألعاب','room-34'),
('التعارف','room-35') ON CONFLICT(name) DO NOTHING;
UPDATE messages SET room_id=rooms.id FROM rooms WHERE messages.room=rooms.name AND messages.room_id IS NULL;

CREATE TABLE IF NOT EXISTS diary_likes(post_id BIGINT REFERENCES diary_posts(id) ON DELETE CASCADE,user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,created_at TIMESTAMPTZ DEFAULT now(),PRIMARY KEY(post_id,user_id));
CREATE INDEX IF NOT EXISTS diary_posts_created_idx ON diary_posts(created_at DESC);

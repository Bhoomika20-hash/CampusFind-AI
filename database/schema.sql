-- CampusFind Smart Item Recovery System
-- Complete PostgreSQL Relational Schema Reference

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  student_id TEXT,
  department TEXT NOT NULL DEFAULT 'General',
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'student',
  preferred_lang TEXT NOT NULL DEFAULT 'en',
  recovery_points INTEGER NOT NULL DEFAULT 0,
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  color TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL,
  event_date TEXT NOT NULL,
  description TEXT NOT NULL,
  identifying_features TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Reported',
  public_image_url TEXT NOT NULL DEFAULT '',
  original_image_url TEXT NOT NULL DEFAULT '',
  has_privacy_mask BOOLEAN NOT NULL DEFAULT FALSE,
  reported_via_voice BOOLEAN NOT NULL DEFAULT FALSE,
  language TEXT NOT NULL DEFAULT 'en',
  expires_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS item_fingerprints (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL UNIQUE REFERENCES items(id) ON DELETE CASCADE,
  fingerprint_code TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL,
  stickers TEXT NOT NULL DEFAULT '',
  patterns TEXT NOT NULL DEFAULT '',
  unique_marks TEXT NOT NULL DEFAULT '',
  qr_target_path TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS privacy_mask_records (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  masked_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  regions JSONB NOT NULL DEFAULT '[]'::jsonb,
  protected_image_url TEXT NOT NULL,
  original_image_url TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS item_matches (
  id SERIAL PRIMARY KEY,
  lost_item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  found_item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  confidence_score INTEGER NOT NULL,
  match_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  reviewed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  review_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (lost_item_id, found_item_id)
);

CREATE TABLE IF NOT EXISTS duplicate_detection_records (
  id SERIAL PRIMARY KEY,
  new_item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
  existing_item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  similarity_score INTEGER NOT NULL,
  matched_attributes JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_proceeded BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approved_handover_locations (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  name_ta TEXT NOT NULL,
  building TEXT NOT NULL,
  desk_hours TEXT NOT NULL,
  instructions TEXT NOT NULL,
  security_level TEXT NOT NULL DEFAULT 'Staff Supervised',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claims (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claimant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ownership_proof TEXT NOT NULL,
  identifying_details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Verification Pending',
  staff_reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  staff_notes TEXT NOT NULL DEFAULT '',
  dispute_reason TEXT NOT NULL DEFAULT '',
  handover_location_id INTEGER REFERENCES approved_handover_locations(id) ON DELETE SET NULL,
  handover_code_hash TEXT NOT NULL DEFAULT '',
  handover_code_preview TEXT NOT NULL DEFAULT '',
  handover_code_expires_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS handover_confirmations (
  id SERIAL PRIMARY KEY,
  claim_id INTEGER NOT NULL UNIQUE REFERENCES claims(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  owner_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  owner_confirmed_at TIMESTAMP,
  staff_or_finder_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  staff_or_finder_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  staff_or_finder_confirmed_at TIMESTAMP,
  code_validated_at TIMESTAMP,
  handover_location_id INTEGER REFERENCES approved_handover_locations(id) ON DELETE SET NULL,
  completed_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recovery_history (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claim_id INTEGER REFERENCES claims(id) ON DELETE SET NULL,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  title_ta TEXT NOT NULL,
  message TEXT NOT NULL,
  message_ta TEXT NOT NULL,
  type TEXT NOT NULL,
  related_item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recovery_points (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  badge_awarded TEXT,
  related_item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_health (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  steps INTEGER DEFAULT 0,
  sleep_minutes INTEGER DEFAULT 0,
  sleep_deep_minutes INTEGER DEFAULT 0,
  sleep_rem_minutes INTEGER DEFAULT 0,
  sleep_light_minutes INTEGER DEFAULT 0,
  sleep_awake_minutes INTEGER,
  sleep_start_at TEXT,
  sleep_end_at TEXT,
  sleep_efficiency_pct REAL,
  sleep_consistency_pct REAL,
  sleep_score INTEGER,
  recovery_score INTEGER,
  strain_score REAL,
  rhr_bpm INTEGER,
  hrv_ms REAL,
  avg_heart_rate INTEGER,
  resp_rate_rpm REAL,
  spo2_avg REAL,
  stress_score INTEGER,
  calories_burned INTEGER DEFAULT 0,
  food_kcal INTEGER,
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  water_ml INTEGER,
  weight_kg REAL,
  notes TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, date)
);

CREATE TABLE IF NOT EXISTS workouts (
  user_id TEXT NOT NULL,
  workout_key TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  start_at TEXT NOT NULL,
  type TEXT NOT NULL,
  duration_minutes REAL DEFAULT 0,
  calories INTEGER,
  avg_bpm INTEGER,
  max_bpm INTEGER,
  distance_m REAL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, workout_key)
);

CREATE TABLE IF NOT EXISTS meals (
  user_id TEXT NOT NULL,
  meal_key TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  logged_at TEXT NOT NULL,
  name TEXT NOT NULL,
  kcal INTEGER DEFAULT 0,
  protein_g REAL DEFAULT 0,
  carbs_g REAL DEFAULT 0,
  fat_g REAL DEFAULT 0,
  fiber_g REAL,
  added_sugar_g REAL,
  ultra_processed INTEGER,
  source TEXT,
  deleted INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, meal_key)
);

CREATE TABLE IF NOT EXISTS water_events (
  user_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  logged_at TEXT NOT NULL,
  ml INTEGER NOT NULL,
  source TEXT DEFAULT 'phone',
  deleted INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, event_key)
);

CREATE TABLE IF NOT EXISTS medications (
  user_id TEXT NOT NULL,
  med_key TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'medicine', -- medicine | supplement
  dose TEXT DEFAULT '',
  times_json TEXT DEFAULT '[]',
  notes TEXT,
  added_at_ms INTEGER,
  ended_at_ms INTEGER,
  source TEXT DEFAULT 'manual',
  deleted INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, med_key)
);

CREATE TABLE IF NOT EXISTS medication_intakes (
  user_id TEXT NOT NULL,
  intake_key TEXT NOT NULL,
  med_key TEXT NOT NULL,
  med_name TEXT,
  date TEXT NOT NULL,
  scheduled_at_ms INTEGER NOT NULL,
  logged_at_ms INTEGER NOT NULL,
  status TEXT NOT NULL, -- taken | skipped
  source TEXT DEFAULT 'phone',
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, intake_key)
);

CREATE TABLE IF NOT EXISTS conditions (
  user_id TEXT NOT NULL,
  cond_key TEXT NOT NULL,
  kind TEXT DEFAULT 'condition', -- condition | injury | hospital
  region TEXT,
  title TEXT NOT NULL,
  date TEXT,
  until_date TEXT,
  status TEXT DEFAULT 'active', -- active | resolved
  notes TEXT,
  source TEXT DEFAULT 'manual',
  deleted INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, cond_key)
);

CREATE TABLE IF NOT EXISTS lab_records (
  user_id TEXT NOT NULL,
  record_key TEXT NOT NULL,
  panel_code TEXT,
  panel_name TEXT,
  date TEXT,
  marker_name TEXT NOT NULL,
  value TEXT NOT NULL,
  unit TEXT,
  ref_lo REAL,
  ref_hi REAL,
  ref_range TEXT,
  status TEXT,
  source TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, record_key)
);

CREATE TABLE IF NOT EXISTS body_scans (
  user_id TEXT NOT NULL,
  scan_key TEXT NOT NULL,
  date TEXT NOT NULL,
  at_ms INTEGER,
  weight_kg REAL,
  bmi REAL,
  body_fat_pct REAL,
  muscle_rate_pct REAL,
  body_water_pct REAL,
  bone_mass_kg REAL,
  bmr_kcal REAL,
  metabolic_age REAL,
  visceral_fat REAL,
  subcutaneous_fat_pct REAL,
  protein_mass_kg REAL,
  muscle_mass_kg REAL,
  fat_free_weight_kg REAL,
  skeletal_muscle_mass_kg REAL,
  ideal_weight_kg REAL,
  water_weight_kg REAL,
  fat_mass_kg REAL,
  body_score REAL,
  obesity_level TEXT,
  obesity_grade TEXT,
  labels_json TEXT,
  about_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, scan_key)
);

CREATE TABLE IF NOT EXISTS user_profile_context (
  user_id TEXT PRIMARY KEY,
  goals_json TEXT,
  medications_json TEXT,
  notes_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sync_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  device_label TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_daily_health_user_date ON daily_health (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_water_events_user_date ON water_events (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_medications_user ON medications (user_id, deleted);
CREATE INDEX IF NOT EXISTS idx_med_intakes_user_date ON medication_intakes (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_conditions_user ON conditions (user_id, deleted, status);
CREATE INDEX IF NOT EXISTS idx_lab_records_user ON lab_records (user_id, status);
CREATE INDEX IF NOT EXISTS idx_body_scans_user_date ON body_scans (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_sync_tokens_user ON sync_tokens (user_id);

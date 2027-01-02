CREATE TABLE IF NOT EXISTS daily_health (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  steps INTEGER DEFAULT 0,
  sleep_minutes INTEGER DEFAULT 0,
  sleep_deep_minutes INTEGER DEFAULT 0,
  sleep_rem_minutes INTEGER DEFAULT 0,
  sleep_light_minutes INTEGER DEFAULT 0,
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
  source TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, meal_key)
);

CREATE INDEX IF NOT EXISTS idx_daily_health_user_date ON daily_health (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals (user_id, date DESC);

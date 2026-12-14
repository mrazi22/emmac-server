-- Day-based admission records (used by /admission-day, /daily-vitals, /nursing-notes).
-- Safe to re-run: every statement is IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS admission_days (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admission   uuid NOT NULL REFERENCES admissions(id) ON DELETE CASCADE,
    day_date    date NOT NULL DEFAULT CURRENT_DATE,
    created_by  uuid NOT NULL REFERENCES users(id),
    created_at  timestamp DEFAULT now(),
    updated_at  timestamp DEFAULT now(),
    -- required by the ON CONFLICT (admission, day_date) upsert in admission_day_model.js
    CONSTRAINT admission_days_admission_day_date_key UNIQUE (admission, day_date)
);

CREATE TABLE IF NOT EXISTS admission_day_vitals (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admission_day    uuid NOT NULL REFERENCES admission_days(id) ON DELETE CASCADE,
    recorded_by      uuid NOT NULL REFERENCES users(id),
    temperature_c    numeric,
    bp_systolic      integer,
    bp_diastolic     integer,
    pulse_bpm        integer,
    respiratory_rate integer,
    spo2_percent     numeric,
    notes            text,
    recorded_at      timestamp DEFAULT now(),
    created_at       timestamp DEFAULT now(),
    updated_at       timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nursing_notes (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admission_day uuid NOT NULL REFERENCES admission_days(id) ON DELETE CASCADE,
    created_by    uuid NOT NULL REFERENCES users(id),
    observation   text,
    intervention  text,
    progress      text,
    created_at    timestamp DEFAULT now(),
    updated_at    timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admission_days_admission  ON admission_days (admission);
CREATE INDEX IF NOT EXISTS idx_admission_day_vitals_day  ON admission_day_vitals (admission_day);
CREATE INDEX IF NOT EXISTS idx_nursing_notes_day         ON nursing_notes (admission_day);

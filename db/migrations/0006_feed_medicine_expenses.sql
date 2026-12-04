-- =============================================================================
-- Migration: 0006_feed_medicine_expenses.sql
-- Purpose: Feed, Medicine, Animal Register, Dairy Expenses, Audit & Permissions
-- Safety: Strictly additive migration. Does not modify existing financial data.
-- =============================================================================

ALTER TABLE dairy_settings
  ADD COLUMN manager_can_record_expenses INTEGER NOT NULL DEFAULT 0
  CHECK (manager_can_record_expenses IN (0, 1));

CREATE TABLE IF NOT EXISTS expense_categories (
  id TEXT PRIMARY KEY NOT NULL,
  group_type TEXT NOT NULL CHECK (group_type IN ('FEED', 'MEDICINE', 'OTHER')),
  name TEXT NOT NULL,
  telugu_name TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(group_type, name)
);

CREATE INDEX IF NOT EXISTS idx_expense_categories_group_active
  ON expense_categories(group_type, is_active, sort_order, name);

INSERT INTO expense_categories (id, group_type, name, telugu_name, is_system, is_active, sort_order)
VALUES
  ('cat-feed-rice-straw', 'FEED', 'Rice straw', 'వరి గడ్డి', 1, 1, 10),
  ('cat-feed-groundnut-fodder', 'FEED', 'Groundnut fodder', 'వేరుశనగ పొట్టు / గడ్డి', 1, 1, 20),
  ('cat-feed-dry-fodder', 'FEED', 'Dry fodder', 'ఎండు గడ్డి', 1, 1, 30),
  ('cat-feed-green-fodder', 'FEED', 'Green fodder', 'పచ్చి గడ్డి', 1, 1, 40),
  ('cat-feed-concentrate-dhana', 'FEED', 'Concentrate feed / Dhana', 'దాణా / మిశ్రమ మేత', 1, 1, 50),
  ('cat-feed-mineral-mixture', 'FEED', 'Mineral mixture', 'ఖనిజ లవణాల మిశ్రమం', 1, 1, 60),
  ('cat-feed-oil-cake', 'FEED', 'Oil cake', 'తెలగపిండి / గానుగ పిండి', 1, 1, 70),
  ('cat-feed-other', 'FEED', 'Other feed', 'ఇతర పశుగ్రాసం', 1, 1, 80),
  ('cat-med-veterinary-medicines', 'MEDICINE', 'Veterinary medicines', 'పశువుల మందులు', 1, 1, 10),
  ('cat-med-vaccination', 'MEDICINE', 'Vaccination', 'టీకాలు / వ్యాక్సిన్లు', 1, 1, 20),
  ('cat-med-doctor-fees', 'MEDICINE', 'Veterinary doctor fees', 'పశువైద్యుని ఫీజు', 1, 1, 30),
  ('cat-med-supplements', 'MEDICINE', 'Supplements', 'సప్లిమెంట్లు / టానిక్', 1, 1, 40),
  ('cat-med-treatment', 'MEDICINE', 'Treatment expenses', 'వైద్య చికిత్స ఖర్చులు', 1, 1, 50),
  ('cat-med-other', 'MEDICINE', 'Other medical expenses', 'ఇతర వైద్య ఖర్చులు', 1, 1, 60),
  ('cat-other-labour', 'OTHER', 'Labour', 'కూలీ / సిబ్బంది ఖర్చు', 1, 1, 10),
  ('cat-other-transportation', 'OTHER', 'Transportation', 'రవాణా ఖర్చు', 1, 1, 20),
  ('cat-other-electricity', 'OTHER', 'Electricity', 'కరెంటు బిల్లు', 1, 1, 30),
  ('cat-other-water', 'OTHER', 'Water', 'నీటి ఖర్చు', 1, 1, 40),
  ('cat-other-equipment', 'OTHER', 'Equipment maintenance', 'పరికరాల మరమ్మతు', 1, 1, 50),
  ('cat-other-misc', 'OTHER', 'Other dairy expenses', 'ఇతర డెయిరీ ఖర్చులు', 1, 1, 60)
ON CONFLICT(group_type, name) DO NOTHING;

CREATE TABLE IF NOT EXISTS animals (
  id TEXT PRIMARY KEY NOT NULL,
  tag_or_name TEXT NOT NULL UNIQUE,
  animal_type TEXT NOT NULL,
  purchase_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_animals_active_name
  ON animals(is_active, tag_or_name);

CREATE TABLE IF NOT EXISTS dairy_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  category_id TEXT NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
  group_type TEXT NOT NULL CHECK (group_type IN ('FEED', 'MEDICINE', 'OTHER')),
  item_name TEXT NOT NULL,
  purchase_date TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'gram', 'litre', 'bag', 'katta', 'piece', 'other')),
  unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
  total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise >= 0),
  paid_amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount_paise >= 0 AND paid_amount_paise <= total_amount_paise),
  supplier_name TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'unpaid')),
  animal_scope TEXT NOT NULL DEFAULT 'dairy' CHECK (animal_scope IN ('dairy', 'single', 'multiple')),
  doctor_name TEXT NOT NULL DEFAULT '',
  treatment_purpose TEXT NOT NULL DEFAULT '',
  follow_up_date TEXT,
  is_finalized INTEGER NOT NULL DEFAULT 0 CHECK (is_finalized IN (0, 1)),
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_dairy_expenses_date_group
  ON dairy_expenses(is_deleted, purchase_date, group_type);
CREATE INDEX IF NOT EXISTS idx_dairy_expenses_payment_status
  ON dairy_expenses(is_deleted, payment_status, purchase_date);
CREATE INDEX IF NOT EXISTS idx_dairy_expenses_supplier
  ON dairy_expenses(is_deleted, supplier_name);

CREATE TABLE IF NOT EXISTS expense_animals (
  expense_id TEXT NOT NULL REFERENCES dairy_expenses(id) ON DELETE CASCADE,
  animal_id TEXT NOT NULL REFERENCES animals(id) ON DELETE RESTRICT,
  PRIMARY KEY (expense_id, animal_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_animals_animal_id
  ON expense_animals(animal_id);

CREATE TABLE IF NOT EXISTS expense_audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  expense_id TEXT NOT NULL REFERENCES dairy_expenses(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'MARK_PAID', 'FINALIZE', 'UNFINALIZE', 'DELETE')),
  previous_snapshot_json TEXT,
  new_snapshot_json TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_expense_audit_logs_expense_id
  ON expense_audit_logs(expense_id, created_at DESC);

INSERT INTO app_metadata (key, value)
VALUES ('schema_phase', '3')
ON CONFLICT(key) DO UPDATE SET
  value = excluded.value,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');

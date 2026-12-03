ALTER TABLE products
  ADD COLUMN IF NOT EXISTS returnable_crates_per_unit INTEGER NOT NULL DEFAULT 0
  CHECK (returnable_crates_per_unit >= 0);

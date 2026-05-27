-- =============================================================
-- CASHIER SYSTEM DATABASE SCHEMA
-- Run this entire file in Supabase SQL Editor
-- =============================================================

-- Enable realtime for all tables
-- (done via dashboard or CLI; SQL below sets up tables)

-- ---------------------------------------------------------------
-- 1. DAYS table — tracks each of the 7 expo days
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS days (
  id SERIAL PRIMARY KEY,
  day_number INTEGER NOT NULL UNIQUE CHECK (day_number BETWEEN 1 AND 7),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ---------------------------------------------------------------
-- 2. PRODUCTS table — all menu items (static reference)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name_mn TEXT NOT NULL,        -- Mongolian display name
  name_en TEXT NOT NULL,        -- English internal name
  category TEXT NOT NULL,       -- 'pepero' | 'nongshim'
  cost_price INTEGER NOT NULL DEFAULT 0,    -- tugrug
  sell_price INTEGER NOT NULL DEFAULT 0,    -- tugrug
  is_promo BOOLEAN NOT NULL DEFAULT FALSE,  -- has 2+1 promo?
  promo_type TEXT,              -- 'buy2get1' | NULL
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------
-- 3. DAILY_STOCK table — stock entered at start of each day
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_stock (
  id SERIAL PRIMARY KEY,
  day_id INTEGER NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  opening_stock INTEGER NOT NULL DEFAULT 0,
  UNIQUE (day_id, product_id)
);

-- ---------------------------------------------------------------
-- 4. CASHIERS table — cashier profiles
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cashiers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ---------------------------------------------------------------
-- 5. TRANSACTIONS table — each checkout/sale event
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  day_id INTEGER NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  cashier_id INTEGER NOT NULL REFERENCES cashiers(id) ON DELETE CASCADE,
  total_amount INTEGER NOT NULL DEFAULT 0,   -- selling price total
  promo_tier TEXT,   -- NULL | '10k' | '20k'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ---------------------------------------------------------------
-- 6. TRANSACTION_ITEMS table — line items per transaction
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transaction_items (
  id SERIAL PRIMARY KEY,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 0,       -- qty cashier entered
  free_quantity INTEGER NOT NULL DEFAULT 0,  -- free units from promo
  unit_price INTEGER NOT NULL DEFAULT 0,     -- sell_price snapshot
  subtotal INTEGER NOT NULL DEFAULT 0        -- quantity * unit_price
);

-- ---------------------------------------------------------------
-- 7. Seed PRODUCTS data
-- ---------------------------------------------------------------
INSERT INTO products (name_mn, name_en, category, cost_price, sell_price, is_promo, promo_type, sort_order) VALUES
-- PEPERO (9 flavors)
('Пеперо Оригинал', 'Pepero Original', 'pepero', 1500, 2500, FALSE, NULL, 1),
('Пеперо Чоколейт', 'Pepero Chocolate', 'pepero', 1500, 2500, FALSE, NULL, 2),
('Пеперо Алмонд', 'Pepero Almond', 'pepero', 1800, 3000, FALSE, NULL, 3),
('Пеперо Нуди', 'Pepero Nude', 'pepero', 1800, 3000, FALSE, NULL, 4),
('Пеперо Стик', 'Pepero Stick', 'pepero', 1500, 2500, FALSE, NULL, 5),
('Пеперо Карамел', 'Pepero Caramel', 'pepero', 1800, 3000, FALSE, NULL, 6),
('Пеперо Матча', 'Pepero Matcha', 'pepero', 1800, 3000, FALSE, NULL, 7),
('Пеперо Уайт Чоколейт', 'Pepero White Chocolate', 'pepero', 1800, 3000, FALSE, NULL, 8),
('Пеперо Фанзелс', 'Pepero Funzels', 'pepero', 2000, 3500, TRUE, 'buy2get1', 9),
-- NONGSHIM (13 flavors/sizes)
('Нонгшим Шин Рамен S', 'Nongshim Shin Ramen S', 'nongshim', 2000, 3500, FALSE, NULL, 10),
('Нонгшим Шин Рамен L', 'Nongshim Shin Ramen L', 'nongshim', 3500, 5500, FALSE, NULL, 11),
('Нонгшим Ангри Чикен S', 'Nongshim Angry Chicken S', 'nongshim', 2000, 3500, FALSE, NULL, 12),
('Нонгшим Ангри Чикен L', 'Nongshim Angry Chicken L', 'nongshim', 3500, 5500, FALSE, NULL, 13),
('Нонгшим Чапагети S', 'Nongshim Chapagetti S', 'nongshim', 2000, 3500, FALSE, NULL, 14),
('Нонгшим Чапагети L', 'Nongshim Chapagetti L', 'nongshim', 3500, 5500, FALSE, NULL, 15),
('Нонгшим Үхэр Шөл S', 'Nongshim Beef Broth S', 'nongshim', 2000, 3500, FALSE, NULL, 16),
('Нонгшим Үхэр Шөл L', 'Nongshim Beef Broth L', 'nongshim', 3500, 5500, FALSE, NULL, 17),
('Нонгшим Далайн Хоол S', 'Nongshim Seafood S', 'nongshim', 2000, 3500, FALSE, NULL, 18),
('Нонгшим Далайн Хоол L', 'Nongshim Seafood L', 'nongshim', 3500, 5500, FALSE, NULL, 19),
('Нонгшим Kimchi S', 'Nongshim Kimchi S', 'nongshim', 2000, 3500, FALSE, NULL, 20),
('Нонгшим Kimchi L', 'Nongshim Kimchi L', 'nongshim', 3500, 5500, FALSE, NULL, 21),
('Нонгшим Снэкбол', 'Nongshim Snackball', 'nongshim', 1500, 2500, FALSE, NULL, 22)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 8. Enable Row Level Security (open for anon since no auth)
-- ---------------------------------------------------------------
ALTER TABLE days ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow all days" ON days FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow all products" ON products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow all daily_stock" ON daily_stock FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow all cashiers" ON cashiers FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE cashiers DISABLE ROW LEVEL SECURITY;
CREATE POLICY "allow all transactions" ON transactions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow all transaction_items" ON transaction_items FOR ALL USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------
-- 9. Enable Realtime publication
-- ---------------------------------------------------------------
-- In Supabase Dashboard → Database → Replication, 
-- enable replication for: daily_stock, transactions, transaction_items
-- OR run:
ALTER PUBLICATION supabase_realtime ADD TABLE daily_stock;
ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE transaction_items;
ALTER PUBLICATION supabase_realtime ADD TABLE days;

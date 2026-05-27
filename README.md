# 🛍️ Кассын Систем — Pepero & Nongshim Expo

Real-time cashier system for a 7-day expo, built with **Next.js** + **Supabase** (free tier).

## Features

- 🇲🇳 **Mongolian UI** — fully localized
- 📱 **Responsive** — works on mobile, tablet, laptop
- 🔄 **Real-time stock** — updates across all cashier sessions instantly via Supabase Realtime
- 👤 **Multi-cashier** — each cashier logs in with their name; shared stock pool
- 📦 **Daily stock entry** — admin enters stock at the start of each day
- 🎁 **Promo system** — Funzels 2+1: buy 2, get 1 free (auto-deducts 3 from stock)
- 💰 **Promo tiers** — tracks 10,000₮ and 20,000₮+ purchases
- 📊 **Day summary** — per-cashier earnings, funzels sold vs free, remaining stock
- 📅 **7-day tracking** — separate data per expo day

---

## Stack

| Layer | Tech | Cost |
|-------|------|------|
| Framework | Next.js 14 (App Router, JS) | Free |
| Database | Supabase (Postgres + Realtime) | Free tier |
| Hosting | Vercel | Free tier |

---

## Setup

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Name it (e.g. `cashier-expo`)
3. Note your **Project URL** and **anon public** API key

### 2. Run the Database Schema

1. In Supabase Dashboard → **SQL Editor**
2. Paste the entire contents of `supabase-schema.sql`
3. Click **Run**

This will:
- Create all tables (days, products, daily_stock, cashiers, transactions, transaction_items)
- Seed all 22 products (9 Pepero + 13 Nongshim)
- Set up Row Level Security policies
- Enable Realtime on key tables

### 3. Enable Realtime (if not auto-enabled)

In Supabase Dashboard → **Database → Replication**, toggle ON for:
- `daily_stock`
- `transactions`
- `transaction_items`
- `days`

### 4. Configure Environment Variables

Copy `.env.local.example` to `.env.local`:

```bash
cp .env.local.example .env.local
```

Fill in your values:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 5. Install & Run

```bash
npm install
npm run dev
```

Visit `http://localhost:3000`

---

## Deploy to Vercel

1. Push your repo to GitHub
2. Go to [vercel.com](https://vercel.com) → **New Project** → Import your repo
3. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Click **Deploy**

---

## Usage Guide

### Admin Flow (Start of Day)

1. Open the app → click **⚙️ Удирдлага**
2. Select which day (1–7) to activate → click the day button
3. Click **📦 Нөөц оруулах** to enter today's opening stock for all products
4. Click **Хадгалах** — stock is now shared across all cashiers

### Cashier Flow

1. Open the app on any device
2. Enter your name → click **Нэвтрэх**
3. Select products with `−` / `+` buttons
4. When done, click **Баталгаажуулах** to review the cart
5. Click **✓ Худалдаа хийх** to confirm — stock updates in real time for all cashiers
6. Log out with **Гарах**

### Promo Logic

**Funzels 2+1:**
- Cashier enters quantity sold (e.g. 4)
- System calculates 2 free units (floor(4/2) = 2)
- Cart shows: `4 + 2 үнэгүй = нийт 6 ш`
- Stock deducted: 6 units

**Purchase tiers:**
- 10,000₮–19,999₮ → tagged as `10k` tier
- 20,000₮+ → tagged as `20k` tier
- Visible in day summary counts

### Day Summary (Admin)

Go to **📊 Тайлан**:
- Select a day
- See: total earnings, per-cashier breakdown, promo tier counts, funzels sold/free, remaining stock per product
- Click **Өдөр хаах** to close the day (irreversible)

---

## Product List

### Pepero (9)
1. Пеперо Оригинал
2. Пеперо Чоколейт
3. Пеперо Алмонд
4. Пеперо Нуди
5. Пеперо Стик
6. Пеперо Карамел
7. Пеперо Матча
8. Пеперо Уайт Чоколейт
9. **Пеперо Фанзелс** ← 2+1 promo

### Nongshim (13)
10. Шин Рамен S/L
12. Ангри Чикен S/L
14. Чапагети S/L
16. Үхэр Шөл S/L
18. Далайн Хоол S/L
20. Kimchi S/L
22. Снэкбол

---

## Customizing Prices

Update product prices in `supabase-schema.sql` before running, or edit directly in Supabase Dashboard → **Table Editor → products**.

Fields:
- `cost_price` — cost (used for end-of-day profit calculation)
- `sell_price` — what customers pay (shown to cashiers)

---

## Project Structure

```
cashier-system/
├── app/
│   ├── page.js          # Home: login + admin panel
│   ├── setup/page.js    # Daily stock entry
│   ├── cashier/page.js  # Main cashier selling screen
│   └── summary/page.js  # Day summary & reports
├── components/
│   ├── Toast.js         # Toast notification system
│   └── useRealTimeStock.js  # Supabase Realtime hook
├── lib/
│   ├── supabase.js      # Supabase client
│   ├── db.js            # All DB helper functions
│   └── promoLogic.js    # Promo calculations
└── supabase-schema.sql  # Run this in Supabase SQL Editor
```

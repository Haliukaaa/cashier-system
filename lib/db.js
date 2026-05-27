import { supabase } from './supabase'
import { calcFreeUnits, calcStockDeducted, getPromoTier } from './promoLogic'

// ---------------------------------------------------------------
// DAYS
// ---------------------------------------------------------------
export async function getOrCreateDay(dayNumber) {
  const { data, error } = await supabase
    .from('days')
    .select('*')
    .eq('day_number', dayNumber)
    .single()
  if (error && error.code === 'PGRST116') {
    // Not found, create it
    const { data: newDay, error: insertError } = await supabase
      .from('days')
      .insert({ day_number: dayNumber, date: new Date().toISOString().split('T')[0] })
      .select()
      .single()
    if (insertError) throw insertError
    return newDay
  }
  if (error) throw error
  return data
}

export async function getActiveDay() {
  const { data, error } = await supabase
    .from('days')
    .select('*')
    .eq('is_active', true)
    .single()
  if (error && error.code === 'PGRST116') return null
  if (error) throw error
  return data
}

export async function getAllDays() {
  const { data, error } = await supabase
    .from('days')
    .select('*')
    .order('day_number')
  if (error) throw error
  return data
}

export async function activateDay(dayId) {
  // Deactivate all first
  await supabase.from('days').update({ is_active: false }).neq('id', 0)
  // Activate selected
  const { data, error } = await supabase
    .from('days')
    .update({ is_active: true })
    .eq('id', dayId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function closeDay(dayId) {
  const { data, error } = await supabase
    .from('days')
    .update({ is_active: false, is_closed: true })
    .eq('id', dayId)
    .select()
    .single()
  if (error) throw error
  return data
}

// ---------------------------------------------------------------
// PRODUCTS
// ---------------------------------------------------------------
export async function getProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('sort_order')
  if (error) throw error
  return data
}

// ---------------------------------------------------------------
// DAILY STOCK
// ---------------------------------------------------------------
export async function getDailyStock(dayId) {
  const { data, error } = await supabase
    .from('daily_stock')
    .select('*, products(*)')
    .eq('day_id', dayId)
  if (error) throw error
  return data
}

export async function setDailyStock(dayId, stockEntries) {
  // stockEntries: [{ product_id, opening_stock }]
  const rows = stockEntries.map(e => ({
    day_id: dayId,
    product_id: e.product_id,
    opening_stock: e.opening_stock
  }))
  const { data, error } = await supabase
    .from('daily_stock')
    .upsert(rows, { onConflict: 'day_id,product_id' })
    .select()
  if (error) throw error
  return data
}

// ---------------------------------------------------------------
// CASHIERS
// ---------------------------------------------------------------
export async function getCashierByName(name) {
  const { data, error } = await supabase
    .from('cashiers')
    .select('*')
    .eq('name', name)
    .single()
  if (error && error.code === 'PGRST116') return null
  if (error) throw error
  return data
}

export async function createCashier(name) {
  const { data, error } = await supabase
    .from('cashiers')
    .insert({ name })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function getOrCreateCashier(name) {
  const existing = await getCashierByName(name)
  if (existing) return existing
  return createCashier(name)
}

export async function getAllCashiers() {
  const { data, error } = await supabase
    .from('cashiers')
    .select('*')
    .order('created_at')
  if (error) throw error
  return data
}

// ---------------------------------------------------------------
// TRANSACTIONS
// ---------------------------------------------------------------
export async function submitTransaction(dayId, cashierId, items, products) {
  /**
   * items: [{ product_id, quantity }]
   * products: product list (for price/promo lookup)
   */
  const productMap = {}
  products.forEach(p => { productMap[p.id] = p })

  let totalAmount = 0
  const lineItems = []

  for (const item of items) {
    if (!item.quantity || item.quantity <= 0) continue
    const prod = productMap[item.product_id]
    if (!prod) continue

    const freeQty = prod.is_promo ? calcFreeUnits(item.quantity) : 0
    const subtotal = item.quantity * prod.sell_price
    totalAmount += subtotal

    lineItems.push({
      product_id: item.product_id,
      quantity: item.quantity,
      free_quantity: freeQty,
      unit_price: prod.sell_price,
      subtotal
    })
  }

  if (lineItems.length === 0) throw new Error('Хоосон захиалга')

  const promoTier = getPromoTier(totalAmount)

  // Insert transaction
  const { data: txn, error: txnError } = await supabase
    .from('transactions')
    .insert({ day_id: dayId, cashier_id: cashierId, total_amount: totalAmount, promo_tier: promoTier })
    .select()
    .single()
  if (txnError) throw txnError

  // Insert line items
  const itemsToInsert = lineItems.map(li => ({ ...li, transaction_id: txn.id }))
  const { error: itemsError } = await supabase
    .from('transaction_items')
    .insert(itemsToInsert)
  if (itemsError) throw itemsError

  return { transaction: txn, lineItems }
}

// ---------------------------------------------------------------
// STOCK CALCULATIONS (computed from transactions)
// ---------------------------------------------------------------
export async function getRemainingStock(dayId) {
  const stockRows = await getDailyStock(dayId)
  const stockMap = {}
  stockRows.forEach(s => { stockMap[s.product_id] = s.opening_stock })

  // Get all sold quantities for this day
  const { data: txns, error } = await supabase
    .from('transactions')
    .select('id')
    .eq('day_id', dayId)
  if (error) throw error

  if (!txns || txns.length === 0) return stockMap

  const txnIds = txns.map(t => t.id)
  const { data: items, error: itemsError } = await supabase
    .from('transaction_items')
    .select('product_id, quantity, free_quantity')
    .in('transaction_id', txnIds)
  if (itemsError) throw itemsError

  const soldMap = {}
  items.forEach(item => {
    const total = item.quantity + item.free_quantity
    soldMap[item.product_id] = (soldMap[item.product_id] || 0) + total
  })

  const remaining = {}
  Object.keys(stockMap).forEach(pid => {
    remaining[pid] = stockMap[pid] - (soldMap[pid] || 0)
  })

  return remaining
}

// ---------------------------------------------------------------
// DAY SUMMARY
// ---------------------------------------------------------------
export async function getDaySummary(dayId) {
  const stockRows = await getDailyStock(dayId)
  const stockMap = {}
  stockRows.forEach(s => { stockMap[s.product_id] = { opening: s.opening_stock, product: s.products } })

  const { data: txns, error } = await supabase
    .from('transactions')
    .select('*, cashiers(*)')
    .eq('day_id', dayId)
  if (error) throw error

  const txnIds = txns.map(t => t.id)
  let allItems = []
  if (txnIds.length > 0) {
    const { data: items, error: iErr } = await supabase
      .from('transaction_items')
      .select('*, products(*)')
      .in('transaction_id', txnIds)
    if (iErr) throw iErr
    allItems = items
  }

  // Per cashier earnings
  const cashierEarnings = {}
  txns.forEach(txn => {
    const cname = txn.cashiers?.name || 'Unknown'
    if (!cashierEarnings[cname]) cashierEarnings[cname] = 0
    cashierEarnings[cname] += txn.total_amount
  })

  // Promo tier counts
  const tier10k = txns.filter(t => t.promo_tier === '10k').length
  const tier20k = txns.filter(t => t.promo_tier === '20k').length

  // Funzels sold vs given free
  const funzelsItems = allItems.filter(i => i.products?.is_promo)
  const funzelsSold = funzelsItems.reduce((s, i) => s + i.quantity, 0)
  const funzelsFree = funzelsItems.reduce((s, i) => s + i.free_quantity, 0)

  // Sold per product
  const soldPerProduct = {}
  allItems.forEach(item => {
    const total = item.quantity + item.free_quantity
    soldPerProduct[item.product_id] = (soldPerProduct[item.product_id] || 0) + total
  })

  // Remaining stock
  const remaining = {}
  Object.keys(stockMap).forEach(pid => {
    remaining[pid] = {
      product: stockMap[pid].product,
      opening: stockMap[pid].opening,
      sold: soldPerProduct[pid] || 0,
      remaining: stockMap[pid].opening - (soldPerProduct[pid] || 0)
    }
  })

  const totalEarnings = txns.reduce((s, t) => s + t.total_amount, 0)

  return {
    totalEarnings,
    cashierEarnings,
    tier10k,
    tier20k,
    funzelsSold,
    funzelsFree,
    remaining,
    transactionCount: txns.length
  }
}

// ---------------------------------------------------------------
// TRANSACTION LOG — full checkout detail for a day
// ---------------------------------------------------------------
export async function getTransactionLog(dayId) {
  const { data: txns, error } = await supabase
    .from('transactions')
    .select('*, cashiers(*)')
    .eq('day_id', dayId)
    .order('created_at', { ascending: false })
  if (error) throw error

  if (!txns || txns.length === 0) return []

  const txnIds = txns.map(t => t.id)
  const { data: items, error: iErr } = await supabase
    .from('transaction_items')
    .select('*, products(*)')
    .in('transaction_id', txnIds)
  if (iErr) throw iErr

  // Group items by transaction_id
  const itemsByTxn = {}
  items.forEach(item => {
    if (!itemsByTxn[item.transaction_id]) itemsByTxn[item.transaction_id] = []
    itemsByTxn[item.transaction_id].push(item)
  })

  return txns.map((txn, idx) => ({
    ...txn,
    seq: txns.length - idx, // checkout number for the day (newest = highest)
    items: itemsByTxn[txn.id] || []
  }))
}

// ---------------------------------------------------------------
// VOID / REFUND — delete a transaction and its items so stock
// is automatically restored (getRemainingStock recalculates
// from scratch on every call)
// ---------------------------------------------------------------
export async function voidTransaction(transactionId) {
  // Delete items first (FK constraint)
  const { error: itemsErr } = await supabase
    .from('transaction_items')
    .delete()
    .eq('transaction_id', transactionId)
  if (itemsErr) throw itemsErr

  const { error: txnErr } = await supabase
    .from('transactions')
    .delete()
    .eq('id', transactionId)
  if (txnErr) throw txnErr
}

// Fetch recent transactions for a specific cashier on a given day
// with full line items — used to populate the edit/refund modal
export async function getRecentCashierTransactions(dayId, cashierId) {
  const { data: txns, error } = await supabase
    .from('transactions')
    .select('*, cashiers(*)')
    .eq('day_id', dayId)
    .eq('cashier_id', cashierId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  if (!txns || txns.length === 0) return []

  const txnIds = txns.map(t => t.id)
  const { data: items, error: iErr } = await supabase
    .from('transaction_items')
    .select('*, products(*)')
    .in('transaction_id', txnIds)
  if (iErr) throw iErr

  const itemsByTxn = {}
  items.forEach(item => {
    if (!itemsByTxn[item.transaction_id]) itemsByTxn[item.transaction_id] = []
    itemsByTxn[item.transaction_id].push(item)
  })

  return txns.map(txn => ({
    ...txn,
    items: itemsByTxn[txn.id] || []
  }))
}

'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider, toast } from '../../components/Toast'
import { getActiveDay, getProducts, submitTransaction, voidTransaction, getRecentCashierTransactions } from '../../lib/db'
import { useRealTimeStock } from '../../components/useRealTimeStock'
import { calcFreeUnits, calcStockDeducted, getPromoTier, promoTierLabel } from '../../lib/promoLogic'
import styles from './cashier.module.css'

function CashierContent() {
  const router = useRouter()
  const [cashier, setCashier] = useState(null)
  const [activeDay, setActiveDay] = useState(null)
  const [products, setProducts] = useState([])
  const [quantities, setQuantities] = useState({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [tab, setTab] = useState('pepero')
  const [showCart, setShowCart] = useState(false)
  const [txnHistory, setTxnHistory] = useState([]) // local session history

  // Edit/refund state
  const [editingTxn, setEditingTxn] = useState(null)   // transaction being edited
  const [showEditModal, setShowEditModal] = useState(false)
  const [editQty, setEditQty] = useState({})            // { product_id: qty } for edit
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [fullHistory, setFullHistory] = useState([])    // fetched from DB

  const { stock, loading: stockLoading, refetch: refetchStock } = useRealTimeStock(activeDay?.id)

  useEffect(() => {
    const c = sessionStorage.getItem('cashier')
    if (!c) { router.push('/'); return }
    setCashier(JSON.parse(c))
    loadData()
  }, [])

  async function loadData() {
    try {
      const [day, prods] = await Promise.all([getActiveDay(), getProducts()])
      if (!day) { router.push('/'); return }
      setActiveDay(day)
      setProducts(prods)
      const initQty = {}
      prods.forEach(p => { initQty[p.id] = 0 })
      setQuantities(initQty)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  // ── Normal cart ──────────────────────────────────────────────
  function setQty(productId, delta) {
    setQuantities(prev => {
      const cur = prev[productId] || 0
      const prod = products.find(p => p.id === productId)
      const remaining = stock[productId] ?? 999
      const wouldDeduct = prod?.is_promo ? calcStockDeducted(cur + delta, true) : (cur + delta)
      if (delta > 0 && wouldDeduct > remaining) {
        toast('Нөөц хүрэлцэхгүй байна', 'error')
        return prev
      }
      return { ...prev, [productId]: Math.max(0, cur + delta) }
    })
  }

  function resetQty() {
    const initQty = {}
    products.forEach(p => { initQty[p.id] = 0 })
    setQuantities(initQty)
  }

  const cartItems = products.filter(p => quantities[p.id] > 0).map(p => {
    const qty = quantities[p.id]
    const freeQty = p.is_promo ? calcFreeUnits(qty) : 0
    const subtotal = qty * p.sell_price
    return { ...p, qty, freeQty, subtotal }
  })
  const totalAmount = cartItems.reduce((s, i) => s + i.subtotal, 0)
  const promoTier = getPromoTier(totalAmount)
  const cartCount = cartItems.reduce((s, i) => s + i.qty, 0)

  async function handleSubmit() {
    if (cartItems.length === 0) { toast('Бараа сонгоно уу', 'error'); return }
    setSubmitting(true)
    try {
      const items = cartItems.map(i => ({ product_id: i.id, quantity: i.qty }))
      const { transaction } = await submitTransaction(activeDay.id, cashier.id, items, products)
      const entry = {
        id: transaction.id,
        time: new Date().toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' }),
        total: transaction.total_amount,
        tier: transaction.promo_tier,
        rawItems: cartItems.map(i => ({ product_id: i.id, quantity: i.qty, name: i.name_mn, freeQty: i.freeQty })),
        label: cartItems.map(i => `${i.name_mn} x${i.qty}${i.freeQty > 0 ? ` (+${i.freeQty})` : ''}`)
      }
      setTxnHistory(prev => [entry, ...prev])
      toast(`✓ ${transaction.total_amount.toLocaleString()}₮ — Хадгалагдлаа`)
      resetQty()
      setShowCart(false)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // ── History modal (fetch from DB) ────────────────────────────
  async function openHistoryModal() {
    setShowHistoryModal(true)
    setHistoryLoading(true)
    try {
      const rows = await getRecentCashierTransactions(activeDay.id, cashier.id)
      setFullHistory(rows)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setHistoryLoading(false)
    }
  }

  // ── Edit/refund flow ─────────────────────────────────────────
  function openEditModal(txn) {
    // Pre-fill editQty from the transaction's items
    const qty = {}
    products.forEach(p => { qty[p.id] = 0 })
    txn.items.forEach(item => { qty[item.product_id] = item.quantity })
    setEditQty(qty)
    setEditingTxn(txn)
    setShowHistoryModal(false)
    setShowEditModal(true)
  }

  function setEditQtyItem(productId, delta) {
    setEditQty(prev => {
      const cur = prev[productId] || 0
      const prod = products.find(p => p.id === productId)
      // When editing, stock available = current stock + what this txn originally held
      const origItem = editingTxn?.items.find(i => i.product_id === productId)
      const origDeducted = origItem
        ? origItem.quantity + origItem.free_quantity
        : 0
      const currentStock = stock[productId] ?? 0
      const available = currentStock + origDeducted  // restored budget for this edit
      const newQty = Math.max(0, cur + delta)
      const wouldDeduct = prod?.is_promo ? calcStockDeducted(newQty, true) : newQty
      if (delta > 0 && wouldDeduct > available) {
        toast('Нөөц хүрэлцэхгүй байна', 'error')
        return prev
      }
      return { ...prev, [productId]: newQty }
    })
  }

  const editCartItems = products.filter(p => editQty[p.id] > 0).map(p => {
    const qty = editQty[p.id]
    const freeQty = p.is_promo ? calcFreeUnits(qty) : 0
    const subtotal = qty * p.sell_price
    return { ...p, qty, freeQty, subtotal }
  })
  const editTotal = editCartItems.reduce((s, i) => s + i.subtotal, 0)
  const editPromoTier = getPromoTier(editTotal)

  async function handleEditSubmit() {
    if (!editingTxn) return
    setEditSubmitting(true)
    try {
      // 1. Void the original transaction (restores stock)
      await voidTransaction(editingTxn.id)

      if (editCartItems.length === 0) {
        // Full refund — nothing to re-submit
        setTxnHistory(prev => prev.filter(t => t.id !== editingTxn.id))
        setFullHistory(prev => prev.filter(t => t.id !== editingTxn.id))
        toast('✓ Захиалга бүрэн буцаагдлаа')
      } else {
        // 2. Submit corrected transaction
        const items = editCartItems.map(i => ({ product_id: i.id, quantity: i.qty }))
        const { transaction } = await submitTransaction(activeDay.id, cashier.id, items, products)
        const entry = {
          id: transaction.id,
          time: new Date().toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' }),
          total: transaction.total_amount,
          tier: transaction.promo_tier,
          rawItems: editCartItems.map(i => ({ product_id: i.id, quantity: i.qty, name: i.name_mn, freeQty: i.freeQty })),
          label: editCartItems.map(i => `${i.name_mn} x${i.qty}${i.freeQty > 0 ? ` (+${i.freeQty})` : ''}`)
        }
        // Replace old entry in local history
        setTxnHistory(prev => [entry, ...prev.filter(t => t.id !== editingTxn.id)])
        toast(`✓ Засварлагдлаа → ${transaction.total_amount.toLocaleString()}₮`)
      }

      await refetchStock()
      setShowEditModal(false)
      setEditingTxn(null)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setEditSubmitting(false)
    }
  }

  async function handleFullVoid() {
    if (!editingTxn) return
    if (!window.confirm('Энэ захиалгыг бүрэн буцаах уу?')) return
    setEditSubmitting(true)
    try {
      await voidTransaction(editingTxn.id)
      setTxnHistory(prev => prev.filter(t => t.id !== editingTxn.id))
      await refetchStock()
      toast('✓ Захиалга буцаагдлаа')
      setShowEditModal(false)
      setEditingTxn(null)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setEditSubmitting(false)
    }
  }

  const pepero = products.filter(p => p.category === 'pepero')
  const nongshim = products.filter(p => p.category === 'nongshim')
  const currentProducts = tab === 'pepero' ? pepero : nongshim

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div className="spinner" />
    </div>
  )

  return (
    <div className={styles.root}>
      {/* HEADER */}
      <div className={styles.header}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className={styles.cashierName}>👤 {cashier?.name}</span>
          <span className={styles.dayLabel}>{activeDay?.day_number}-р өдөр</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {/* Refund / history button */}
          <button
            className="btn btn-ghost"
            style={{ fontSize: 12, padding: '7px 10px' }}
            onClick={openHistoryModal}
            title="Гүйлгээ засах / буцаах"
          >
            ↩ Буцаах
          </button>
          {cartCount > 0 && (
            <button className="btn btn-primary" style={{ position: 'relative', padding: '8px 14px', fontSize: 13 }} onClick={() => setShowCart(true)}>
              🛒 Сагс
              <span className={styles.cartBadge}>{cartCount}</span>
            </button>
          )}
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => { sessionStorage.clear(); router.push('/') }}>Гарах</button>
        </div>
      </div>

      {/* TABS */}
      <div className={styles.tabs}>
        <button className={`${styles.tab} ${tab === 'pepero' ? styles.tabActive : ''}`} onClick={() => setTab('pepero')}>
          🍫 Пеперо ({pepero.length})
        </button>
        <button className={`${styles.tab} ${tab === 'nongshim' ? styles.tabActive : ''}`} onClick={() => setTab('nongshim')}>
          🍜 Нонгшим ({nongshim.length})
        </button>
      </div>

      {/* PRODUCT LIST */}
      <div className={styles.productList}>
        {currentProducts.map(p => {
          const qty = quantities[p.id] || 0
          const remaining = stock[p.id] ?? '...'
          const freeUnits = p.is_promo ? calcFreeUnits(qty) : 0
          const totalDeducted = p.is_promo ? calcStockDeducted(qty, true) : qty
          const outOfStock = typeof remaining === 'number' && remaining <= 0
          return (
            <div key={p.id} className={`${styles.productRow} ${outOfStock ? styles.outOfStock : ''}`}>
              <div className={styles.productInfo}>
                <div className={styles.productName}>
                  {p.name_mn}
                  {p.is_promo && <span className="badge badge-orange" style={{ marginLeft: 6 }}>2+1</span>}
                </div>
                <div className={styles.productMeta}>
                  <span className={styles.price}>{p.sell_price.toLocaleString()}₮</span>
                  <span className={`${styles.stockLabel} ${outOfStock ? styles.stockOut : remaining < 5 ? styles.stockLow : ''}`}>
                    Нөөц: {stockLoading ? '...' : remaining}
                  </span>
                </div>
                {qty > 0 && (
                  <div className={styles.promoInfo}>
                    {freeUnits > 0 && <span style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 600 }}>+{freeUnits} үнэгүй • нийт -{totalDeducted}</span>}
                    <span style={{ color: 'var(--text2)', fontSize: 11 }}> = {(qty * p.sell_price).toLocaleString()}₮</span>
                  </div>
                )}
              </div>
              <div className="counter">
                <button className="counter-btn" onClick={() => setQty(p.id, -1)} disabled={qty === 0}>−</button>
                <span className="counter-val">{qty}</span>
                <button className="counter-btn" onClick={() => setQty(p.id, 1)} disabled={outOfStock}>+</button>
              </div>
            </div>
          )
        })}
      </div>

      {/* TOTAL BAR */}
      {cartCount > 0 && (
        <div className={styles.totalBar}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>Нийт дүн</div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{totalAmount.toLocaleString()}₮</div>
            {promoTier && <span className="badge badge-orange">{promoTierLabel(promoTier)}</span>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost" onClick={resetQty} style={{ fontSize: 13 }}>Цэвэрлэх</button>
            <button className="btn btn-primary" style={{ fontSize: 14, padding: '10px 20px' }} onClick={() => setShowCart(true)}>
              Баталгаажуулах →
            </button>
          </div>
        </div>
      )}

      {/* SESSION HISTORY (local) */}
      {txnHistory.length > 0 && (
        <div style={{ padding: '12px 16px 100px' }}>
          <div className="section-title">Өнөөдрийн худалдаа ({txnHistory.length})</div>
          <div className="card" style={{ overflow: 'hidden' }}>
            {txnHistory.map(t => (
              <div key={t.id} style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>{t.time}</div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{t.label.slice(0,3).join(', ')}{t.label.length > 3 ? ' ...' : ''}</div>
                  {t.tier && <span className="badge badge-orange" style={{ marginTop: 3 }}>{promoTierLabel(t.tier)}</span>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{t.total.toLocaleString()}₮</span>
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: '4px 8px', color: 'var(--orange)', borderColor: 'var(--orange)' }}
                    onClick={() => openEditModal({ id: t.id, items: t.rawItems.map(i => ({ product_id: i.product_id, quantity: i.quantity, free_quantity: i.freeQty, products: products.find(p => p.id === i.product_id) })) })}
                  >
                    Засах
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── CART MODAL ── */}
      {showCart && (
        <CartModal
          cartItems={cartItems}
          totalAmount={totalAmount}
          promoTier={promoTier}
          submitting={submitting}
          onClose={() => setShowCart(false)}
          onSubmit={handleSubmit}
        />
      )}

      {/* ── HISTORY MODAL (DB fetch, for refund access) ── */}
      {showHistoryModal && (
        <div className={styles.modalOverlay} onClick={() => setShowHistoryModal(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <span style={{ fontWeight: 700, fontSize: 15 }}>↩ Гүйлгээ засах / буцаах</span>
              <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setShowHistoryModal(false)}>✕</button>
            </div>
            <div className={styles.modalBody}>
              {historyLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><div className="spinner" /></div>}
              {!historyLoading && fullHistory.length === 0 && (
                <div style={{ textAlign: 'center', padding: 32, color: 'var(--text3)', fontSize: 13 }}>Гүйлгээ байхгүй</div>
              )}
              {!historyLoading && fullHistory.map(txn => {
                const time = new Date(txn.created_at).toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                return (
                  <div key={txn.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 4 }}>{time}</div>
                        {txn.items.map(item => (
                          <div key={item.id || item.product_id} style={{ fontSize: 12, color: 'var(--text2)' }}>
                            {item.products?.name_mn || `#${item.product_id}`} × {item.quantity}
                            {item.free_quantity > 0 && <span style={{ color: 'var(--accent)' }}> (+{item.free_quantity})</span>}
                          </div>
                        ))}
                        {txn.promo_tier && <span className="badge badge-orange" style={{ marginTop: 4 }}>{promoTierLabel(txn.promo_tier)}</span>}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{txn.total_amount.toLocaleString()}₮</span>
                        <button
                          className="btn"
                          style={{ fontSize: 12, padding: '5px 10px', background: 'var(--orange-light)', color: 'var(--orange)', border: '1px solid var(--orange)', fontWeight: 600 }}
                          onClick={() => openEditModal(txn)}
                        >
                          ✏️ Засах
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT / REFUND MODAL ── */}
      {showEditModal && editingTxn && (
        <EditModal
          editingTxn={editingTxn}
          products={products}
          editQty={editQty}
          setEditQtyItem={setEditQtyItem}
          editCartItems={editCartItems}
          editTotal={editTotal}
          editPromoTier={editPromoTier}
          editSubmitting={editSubmitting}
          stock={stock}
          onClose={() => { setShowEditModal(false); setEditingTxn(null) }}
          onSubmit={handleEditSubmit}
          onVoid={handleFullVoid}
        />
      )}
    </div>
  )
}

// ── Cart confirmation modal ──────────────────────────────────
function CartModal({ cartItems, totalAmount, promoTier, submitting, onClose, onSubmit }) {
  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>🛒 Захиалга баталгаажуулах</span>
          <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: 12 }} onClick={onClose}>✕</button>
        </div>
        <div className={styles.modalBody}>
          {cartItems.map(item => (
            <div key={item.id} className={styles.cartItem}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name_mn}</div>
                {item.freeQty > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                    {item.qty} + {item.freeQty} үнэгүй = нийт {item.qty + item.freeQty} ш
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{item.subtotal.toLocaleString()}₮</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>{item.qty} × {item.sell_price.toLocaleString()}</div>
              </div>
            </div>
          ))}
        </div>
        <div className={styles.modalFooter}>
          {promoTier && (
            <div style={{ background: 'var(--orange-light)', border: '1px solid var(--orange)', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--orange)' }}>🎉 Урамшуулал: {promoTierLabel(promoTier)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 14, color: 'var(--text2)' }}>Нийт:</span>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{totalAmount.toLocaleString()}₮</span>
          </div>
          <button className="btn btn-primary" style={{ width: '100%', height: 48, fontSize: 15 }} onClick={onSubmit} disabled={submitting}>
            {submitting ? <span className="spinner" style={{ width: 16, height: 16 }} /> : '✓ Худалдаа хийх'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Edit / refund modal ──────────────────────────────────────
function EditModal({ editingTxn, products, editQty, setEditQtyItem, editCartItems, editTotal, editPromoTier, editSubmitting, stock, onClose, onSubmit, onVoid }) {
  const [tab, setTab] = useState('pepero')
  const pepero = products.filter(p => p.category === 'pepero')
  const nongshim = products.filter(p => p.category === 'nongshim')
  const currentProducts = tab === 'pepero' ? pepero : nongshim

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxHeight: '92vh' }} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>✏️ Захиалга засах</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>Тоог өөрчилж хадгална уу. 0 болговол бүрэн буцаана.</div>
          </div>
          <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: 12 }} onClick={onClose}>✕</button>
        </div>

        {/* Mini tabs inside edit modal */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
          {[['pepero', '🍫 Пеперо'], ['nongshim', '🍜 Нонгшим']].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              style={{
                flex: 1, padding: '9px', fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
                background: tab === key ? 'var(--surface2)' : 'transparent',
                color: tab === key ? 'var(--accent)' : 'var(--text2)',
                borderBottom: tab === key ? '2px solid var(--accent)' : '2px solid transparent'
              }}
            >{label}</button>
          ))}
        </div>

        <div className={styles.modalBody} style={{ paddingTop: 8 }}>
          {currentProducts.map(p => {
            const qty = editQty[p.id] || 0
            const origItem = editingTxn.items.find(i => i.product_id === p.id)
            const origQty = origItem?.quantity || 0
            const changed = qty !== origQty
            const freeUnits = p.is_promo ? calcFreeUnits(qty) : 0
            // Available = current stock + what original txn held
            const origDeducted = origItem ? origItem.quantity + (origItem.free_quantity || 0) : 0
            const available = (stock[p.id] ?? 0) + origDeducted
            const atMax = p.is_promo ? calcStockDeducted(qty + 1, true) > available : (qty + 1) > available

            // Only show products that were in the original order OR have stock
            if (origQty === 0 && available === 0) return null

            return (
              <div key={p.id} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '9px 4px',
                borderBottom: '1px solid var(--border)',
                background: changed ? 'var(--yellow-light)' : 'transparent',
                borderRadius: 4, marginBottom: 2
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {p.name_mn}
                    {changed && <span style={{ fontSize: 10, color: 'var(--orange)', marginLeft: 6, fontWeight: 700 }}>●</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                    Анхны: {origQty} ш
                    {freeUnits > 0 && <span style={{ color: 'var(--accent)', marginLeft: 6 }}>+{freeUnits} үнэгүй</span>}
                  </div>
                </div>
                <div className="counter">
                  <button className="counter-btn" onClick={() => setEditQtyItem(p.id, -1)} disabled={qty === 0}>−</button>
                  <span className="counter-val">{qty}</span>
                  <button className="counter-btn" onClick={() => setEditQtyItem(p.id, 1)} disabled={atMax}>+</button>
                </div>
              </div>
            )
          })}
        </div>

        <div className={styles.modalFooter}>
          {editCartItems.length === 0 ? (
            <div style={{ background: 'var(--red-light)', border: '1px solid var(--red)', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--red)' }}>⚠ Бүх барааг хассан — бүрэн буцаалт хийгдэнэ</span>
            </div>
          ) : (
            <>
              {editPromoTier && (
                <div style={{ background: 'var(--orange-light)', border: '1px solid var(--orange)', borderRadius: 6, padding: '8px 12px', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--orange)' }}>🎉 {promoTierLabel(editPromoTier)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <span style={{ fontSize: 13, color: 'var(--text2)' }}>Шинэ дүн:</span>
                <span style={{ fontSize: 18, fontWeight: 800 }}>{editTotal.toLocaleString()}₮</span>
              </div>
            </>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-danger"
              style={{ flex: 1, fontSize: 13 }}
              onClick={onVoid}
              disabled={editSubmitting}
            >
              🗑 Бүрэн буцаах
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2, fontSize: 13 }}
              onClick={onSubmit}
              disabled={editSubmitting}
            >
              {editSubmitting
                ? <span className="spinner" style={{ width: 14, height: 14 }} />
                : editCartItems.length === 0 ? '✓ Буцаалт баталгаажуулах' : '✓ Засвар хадгалах'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CashierPage() {
  return <ToastProvider><CashierContent /></ToastProvider>
}

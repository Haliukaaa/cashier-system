'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider, toast } from '../../components/Toast'
import { getActiveDay, getProducts, getDailyStock, setDailyStock } from '../../lib/db'

function SetupContent() {
  const router = useRouter()
  const [activeDay, setActiveDay] = useState(null)
  const [products, setProducts] = useState([])
  const [stock, setStock] = useState({}) // { product_id: quantity }
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      const [day, prods] = await Promise.all([getActiveDay(), getProducts()])
      if (!day) {
        toast('Идэвхтэй өдөр байхгүй', 'error')
        router.push('/')
        return
      }
      setActiveDay(day)
      setProducts(prods)

      // Load existing stock if any
      const existing = await getDailyStock(day.id)
      const map = {}
      existing.forEach(s => { map[s.product_id] = s.opening_stock })
      // Initialize all products to 0 if not set
      prods.forEach(p => {
        if (!(p.id in map)) map[p.id] = 0
      })
      setStock(map)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  function setQty(productId, val) {
    const n = Math.max(0, parseInt(val) || 0)
    setStock(prev => ({ ...prev, [productId]: n }))
  }

  function increment(productId, delta) {
    setStock(prev => ({ ...prev, [productId]: Math.max(0, (prev[productId] || 0) + delta) }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      const entries = Object.entries(stock).map(([pid, qty]) => ({
        product_id: parseInt(pid),
        opening_stock: qty
      }))
      await setDailyStock(activeDay.id, entries)
      toast('Нөөц хадгалагдлаа ✓')
      router.push('/')
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const pepero = products.filter(p => p.category === 'pepero')
  const nongshim = products.filter(p => p.category === 'nongshim')

  if (loading) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}><div className="spinner" /></div>
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      {/* Header */}
      <div className="page-header">
        <button className="btn btn-ghost" onClick={() => router.push('/')} style={{ padding: '6px 10px', fontSize: 13 }}>← Буцах</button>
        <span className="page-title">📦 {activeDay?.day_number}-р өдрийн нөөц</span>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '8px 14px', fontSize: 13 }}>
          {saving ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Хадгалах'}
        </button>
      </div>

      <div style={{ maxWidth: 600, margin: '0 auto', padding: '16px' }}>
        <p style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 16 }}>
          Өнөөдрийн нийт нөөцийг оруулна уу. Энэ нь бүх кассчины хооронд хуваагдах нийт нөөц юм.
        </p>

        {/* Pepero */}
        <div className="section-title">🍫 Пеперо ({pepero.length} төрөл)</div>
        <div className="card" style={{ marginBottom: 16, overflow: 'hidden' }}>
          {pepero.map(p => (
            <div key={p.id} className="product-item">
              <div>
                <div className="product-name">
                  {p.name_mn}
                  {p.is_promo && <span className="badge badge-orange" style={{ marginLeft: 6 }}>2+1</span>}
                </div>
                <div className="product-price">{p.sell_price.toLocaleString()}₮</div>
              </div>
              <div className="counter">
                <button className="counter-btn" onClick={() => increment(p.id, -10)}>−−</button>
                <button className="counter-btn" onClick={() => increment(p.id, -1)}>−</button>
                <input
                  className="counter-val"
                  style={{ border: 'none', background: 'transparent', width: 52, textAlign: 'center' }}
                  type="number"
                  min="0"
                  value={stock[p.id] || 0}
                  onChange={e => setQty(p.id, e.target.value)}
                />
                <button className="counter-btn" onClick={() => increment(p.id, 1)}>+</button>
                <button className="counter-btn" onClick={() => increment(p.id, 10)}>++</button>
              </div>
            </div>
          ))}
        </div>

        {/* Nongshim */}
        <div className="section-title">🍜 Нонгшим ({nongshim.length} төрөл)</div>
        <div className="card" style={{ marginBottom: 16, overflow: 'hidden' }}>
          {nongshim.map(p => (
            <div key={p.id} className="product-item">
              <div>
                <div className="product-name">{p.name_mn}</div>
                <div className="product-price">{p.sell_price.toLocaleString()}₮</div>
              </div>
              <div className="counter">
                <button className="counter-btn" onClick={() => increment(p.id, -10)}>−−</button>
                <button className="counter-btn" onClick={() => increment(p.id, -1)}>−</button>
                <input
                  className="counter-val"
                  style={{ border: 'none', background: 'transparent', width: 52, textAlign: 'center' }}
                  type="number"
                  min="0"
                  value={stock[p.id] || 0}
                  onChange={e => setQty(p.id, e.target.value)}
                />
                <button className="counter-btn" onClick={() => increment(p.id, 1)}>+</button>
                <button className="counter-btn" onClick={() => increment(p.id, 10)}>++</button>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="card" style={{ padding: 16, marginBottom: 80 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ color: 'var(--text2)' }}>Нийт бүртгэсэн:</span>
            <span style={{ fontWeight: 700 }}>{Object.values(stock).reduce((a, b) => a + b, 0)} ширхэг</span>
          </div>
        </div>

        <button className="btn btn-primary" style={{ width: '100%', height: 48, fontSize: 15 }} onClick={handleSave} disabled={saving}>
          {saving ? <span className="spinner" style={{ width: 16, height: 16 }} /> : '✓ Нөөц хадгалж эхлэх'}
        </button>
      </div>
    </div>
  )
}

export default function SetupPage() {
  return <ToastProvider><SetupContent /></ToastProvider>
}

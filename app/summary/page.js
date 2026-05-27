'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider, toast } from '../../components/Toast'
import { getAllDays, getDaySummary, getProducts, closeDay, getTransactionLog } from '../../lib/db'
import { promoTierLabel } from '../../lib/promoLogic'

function SummaryContent() {
  const router = useRouter()
  const [days, setDays] = useState([])
  const [selectedDay, setSelectedDay] = useState(null)
  const [summary, setSummary] = useState(null)
  const [txnLog, setTxnLog] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [closing, setClosing] = useState(false)
  const [activeTab, setActiveTab] = useState('summary') // 'summary' | 'log'
  const [cashierFilter, setCashierFilter] = useState('all')
  const [expandedTxn, setExpandedTxn] = useState(null)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const [d, p] = await Promise.all([getAllDays(), getProducts()])
      setDays(d)
      setProducts(p)
      const active = d.find(x => x.is_active)
      if (active) selectDay(active)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function selectDay(day) {
    setSelectedDay(day)
    setSummaryLoading(true)
    setExpandedTxn(null)
    setCashierFilter('all')
    try {
      const [s, log] = await Promise.all([getDaySummary(day.id), getTransactionLog(day.id)])
      setSummary(s)
      setTxnLog(log)
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setSummaryLoading(false)
    }
  }

  async function handleCloseDay() {
    if (!selectedDay || !window.confirm(`${selectedDay.day_number}-р өдрийг хаах уу? Энэ үйлдлийг буцааж болохгүй.`)) return
    setClosing(true)
    try {
      await closeDay(selectedDay.id)
      toast(`${selectedDay.day_number}-р өдөр хаагдлаа`)
      load()
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setClosing(false)
    }
  }

  const productMap = {}
  products.forEach(p => { productMap[p.id] = p })

  // Cashiers from txn log
  const cashierNames = ['all', ...Array.from(new Set(txnLog.map(t => t.cashiers?.name).filter(Boolean)))]
  const filteredLog = cashierFilter === 'all' ? txnLog : txnLog.filter(t => t.cashiers?.name === cashierFilter)
  const filteredTotal = filteredLog.reduce((s, t) => s + t.total_amount, 0)

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}><div className="spinner" /></div>

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <div className="page-header">
        <button className="btn btn-ghost" onClick={() => router.push('/')} style={{ padding: '6px 10px', fontSize: 13 }}>← Буцах</button>
        <span className="page-title">📊 Тайлан</span>
        {selectedDay?.is_active && (
          <button className="btn btn-danger" style={{ fontSize: 12, padding: '6px 10px' }} onClick={handleCloseDay} disabled={closing}>
            {closing ? <span className="spinner" style={{ width: 12, height: 12 }} /> : 'Өдөр хаах'}
          </button>
        )}
      </div>

      <div style={{ maxWidth: 700, margin: '0 auto', padding: 16 }}>
        {/* Day selector */}
        <div className="section-title">Өдөр сонгох</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {[1,2,3,4,5,6,7].map(n => {
            const d = days.find(x => x.day_number === n)
            const isSelected = selectedDay?.day_number === n
            const isActive = d?.is_active
            const isClosed = d?.is_closed
            const hasData = !!d
            return (
              <button key={n} className="btn"
                style={{
                  padding: '8px 14px', fontSize: 13,
                  background: isSelected ? 'var(--accent)' : hasData ? 'var(--surface)' : 'var(--surface2)',
                  color: isSelected ? 'white' : hasData ? 'var(--text)' : 'var(--text3)',
                  border: '1px solid var(--border)', fontWeight: isSelected ? 700 : 500
                }}
                disabled={!hasData}
                onClick={() => d && selectDay(d)}
              >
                {n}-р өдөр
                {isActive && <span className="badge badge-green" style={{ marginLeft: 4, fontSize: 9 }}>Идэвхтэй</span>}
                {isClosed && <span className="badge badge-orange" style={{ marginLeft: 4, fontSize: 9 }}>Хаасан</span>}
              </button>
            )
          })}
        </div>

        {summaryLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>}

        {!summaryLoading && summary && selectedDay && (
          <>
            {/* Inner tabs */}
            <div style={{ display: 'flex', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden', marginBottom: 16 }}>
              {[['summary', '📊 Тойм'], ['log', `🧾 Гүйлгээ (${txnLog.length})`]].map(([key, label]) => (
                <button key={key} onClick={() => setActiveTab(key)}
                  style={{
                    flex: 1, padding: '10px', fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer',
                    background: activeTab === key ? 'var(--accent)' : 'transparent',
                    color: activeTab === key ? 'white' : 'var(--text2)',
                    transition: 'all 0.15s'
                  }}
                >{label}</button>
              ))}
            </div>

            {/* ---- SUMMARY TAB ---- */}
            {activeTab === 'summary' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 16 }}>
                  <StatCard label="Нийт орлого" value={`${summary.totalEarnings.toLocaleString()}₮`} color="var(--accent)" />
                  <StatCard label="Нийт гүйлгээ" value={`${summary.transactionCount} удаа`} color="var(--blue)" />
                  <StatCard label="10,000₮+ худалдаа" value={`${summary.tier10k} удаа`} color="var(--orange)" />
                  <StatCard label="20,000₮+ худалдаа" value={`${summary.tier20k} удаа`} color="var(--red)" />
                </div>

                {(summary.funzelsSold > 0 || summary.funzelsFree > 0) && (
                  <div className="card" style={{ padding: 16, marginBottom: 16, background: 'var(--orange-light)', border: '1px solid var(--orange)' }}>
                    <div className="section-title" style={{ color: 'var(--orange)' }}>🎁 Промо бараа 2+1</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 22, fontWeight: 800 }}>{summary.funzelsSold}</div>
                        <div style={{ fontSize: 11, color: 'var(--text2)' }}>Худалдсан</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>{summary.funzelsFree}</div>
                        <div style={{ fontSize: 11, color: 'var(--text2)' }}>Үнэгүй өгсөн</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 22, fontWeight: 800 }}>{summary.funzelsSold + summary.funzelsFree}</div>
                        <div style={{ fontSize: 11, color: 'var(--text2)' }}>Нийт зарсан</div>
                      </div>
                    </div>
                  </div>
                )}

                {Object.keys(summary.cashierEarnings).length > 0 && (
                  <div className="card" style={{ marginBottom: 16, overflow: 'hidden' }}>
                    <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
                      <div className="section-title" style={{ marginBottom: 0 }}>💼 Кассчинаар</div>
                    </div>
                    {Object.entries(summary.cashierEarnings).map(([name, amount]) => (
                      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ fontSize: 14, fontWeight: 600 }}>{name}</span>
                        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>{amount.toLocaleString()}₮</span>
                      </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'var(--surface2)' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text2)' }}>НИЙТ</span>
                      <span style={{ fontSize: 16, fontWeight: 800 }}>{summary.totalEarnings.toLocaleString()}₮</span>
                    </div>
                  </div>
                )}

                <div className="section-title">📦 Үлдэгдэл нөөц</div>
                <div className="card" style={{ overflow: 'hidden', marginBottom: 24 }}>
                  {Object.entries(summary.remaining).map(([pid, info]) => {
                    const prod = productMap[pid] || info.product
                    if (!prod) return null
                    const pct = info.opening > 0 ? Math.round((info.remaining / info.opening) * 100) : 0
                    return (
                      <div key={pid} style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{prod?.name_mn || `Бүтээгдэхүүн #${pid}`}</div>
                          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>
                            Эхлэл: {info.opening} → Зарсан: {info.sold} → Үлдэгдэл:{' '}
                            <strong style={{ color: info.remaining <= 0 ? 'var(--red)' : info.remaining < 5 ? 'var(--orange)' : 'var(--accent)' }}>
                              {info.remaining}
                            </strong>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--text3)' }}>{pct}%</div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {/* ---- TRANSACTION LOG TAB ---- */}
            {activeTab === 'log' && (
              <>
                {/* Cashier filter */}
                {cashierNames.length > 2 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                    {cashierNames.map(name => (
                      <button key={name} onClick={() => setCashierFilter(name)}
                        className="btn"
                        style={{
                          padding: '6px 12px', fontSize: 12,
                          background: cashierFilter === name ? 'var(--accent)' : 'var(--surface)',
                          color: cashierFilter === name ? 'white' : 'var(--text2)',
                          border: '1px solid var(--border)', fontWeight: cashierFilter === name ? 700 : 500
                        }}
                      >
                        {name === 'all' ? 'Бүгд' : name}
                      </button>
                    ))}
                  </div>
                )}

                {/* Filtered total */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: 'var(--text2)' }}>
                    {cashierFilter === 'all' ? 'Нийт' : cashierFilter} · {filteredLog.length} гүйлгээ
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent)' }}>{filteredTotal.toLocaleString()}₮</span>
                </div>

                {filteredLog.length === 0 && (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--text3)', fontSize: 14 }}>Гүйлгээ байхгүй</div>
                )}

                {/* Transaction rows */}
                <div className="card" style={{ overflow: 'hidden', marginBottom: 24 }}>
                  {filteredLog.map((txn, idx) => {
                    const isOpen = expandedTxn === txn.id
                    const time = new Date(txn.created_at).toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    const cashierName = txn.cashiers?.name || '?'
                    return (
                      <div key={txn.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        {/* Row header — click to expand */}
                        <button
                          onClick={() => setExpandedTxn(isOpen ? null : txn.id)}
                          style={{
                            width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                            padding: '11px 14px', background: isOpen ? 'var(--surface2)' : 'transparent',
                            border: 'none', cursor: 'pointer', textAlign: 'left', transition: 'background 0.12s'
                          }}
                        >
                          {/* Sequence # */}
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', minWidth: 24 }}>#{txn.seq}</span>

                          {/* Cashier + time */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{cashierName}</div>
                            <div style={{ fontSize: 11, color: 'var(--text3)' }}>{time} · {txn.items.length} бараа</div>
                          </div>

                          {/* Tier badge */}
                          {txn.promo_tier && (
                            <span className={`badge ${txn.promo_tier === '20k' ? 'badge-red' : 'badge-orange'}`}>
                              {txn.promo_tier === '20k' ? '20K+' : '10K+'}
                            </span>
                          )}

                          {/* Amount */}
                          <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                            {txn.total_amount.toLocaleString()}₮
                          </span>

                          {/* Expand arrow */}
                          <span style={{ fontSize: 11, color: 'var(--text3)', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
                        </button>

                        {/* Expanded detail */}
                        {isOpen && (
                          <div style={{ background: 'var(--bg)', padding: '0 14px 12px 48px', borderTop: '1px solid var(--border)' }}>
                            <div style={{ paddingTop: 10 }}>
                              {txn.items.map(item => {
                                const prod = item.products
                                return (
                                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: 8, gap: 8 }}>
                                    <div style={{ flex: 1 }}>
                                      <div style={{ fontSize: 12, fontWeight: 600 }}>{prod?.name_mn || `#${item.product_id}`}</div>
                                      {item.free_quantity > 0 && (
                                        <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                                          {item.quantity} + {item.free_quantity} үнэгүй = нийт {item.quantity + item.free_quantity} ш
                                        </div>
                                      )}
                                      {item.free_quantity === 0 && (
                                        <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                                          {item.quantity} ш × {item.unit_price.toLocaleString()}₮
                                        </div>
                                      )}
                                    </div>
                                    <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>
                                      {item.subtotal.toLocaleString()}₮
                                    </div>
                                  </div>
                                )
                              })}
                              <div style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 8, display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600 }}>Нийт дүн</span>
                                <span style={{ fontSize: 14, fontWeight: 800 }}>{txn.total_amount.toLocaleString()}₮</span>
                              </div>
                              {txn.promo_tier && (
                                <div style={{ marginTop: 6 }}>
                                  <span className="badge badge-orange">{promoTierLabel(txn.promo_tier)}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}

        {!summaryLoading && !summary && (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text3)', fontSize: 14 }}>
            Өдөр сонгон тайланг харна уу
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, color }) {
  return (
    <div className="card" style={{ padding: '14px 16px' }}>
      <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
    </div>
  )
}

export default function SummaryPage() {
  return <ToastProvider><SummaryContent /></ToastProvider>
}

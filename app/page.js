'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider, toast } from '../components/Toast'
import { getActiveDay, getAllDays, getOrCreateDay, activateDay, getOrCreateCashier } from '../lib/db'
import styles from './page.module.css'

function HomeContent() {
  const router = useRouter()
  const [activeDay, setActiveDay] = useState(null)
  const [allDays, setAllDays] = useState([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [logging, setLogging] = useState(false)
  const [view, setView] = useState('login') // 'login' | 'admin'

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    try {
      const [day, days] = await Promise.all([getActiveDay(), getAllDays()])
      setActiveDay(day)
      setAllDays(days)
    } catch (e) {
      toast('Алдаа гарлаа: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleLogin(e) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    if (!activeDay) {
      toast('Өнөөдрийн өдрийг идэвхжүүлж, нөөцийг оруулна уу', 'error')
      return
    }
    setLogging(true)
    try {
      const cashier = await getOrCreateCashier(trimmed)
      // Store in session
      sessionStorage.setItem('cashier', JSON.stringify(cashier))
      sessionStorage.setItem('dayId', activeDay.id)
      router.push('/cashier')
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setLogging(false)
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="spinner" />
      </div>
    )
  }

  return (
    <div className={styles.root}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.logo}>🛍️</div>
        <div>
          <div className={styles.title}>Кассын Систем</div>
          <div className={styles.subtitle}>Pepero & Nongshim Экспо 2024</div>
        </div>
        <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setView(view === 'admin' ? 'login' : 'admin')}>
          {view === 'admin' ? '← Буцах' : '⚙️ Удирдлага'}
        </button>
      </div>

      <div className={styles.content}>
        {view === 'login' ? (
          <LoginView activeDay={activeDay} name={name} setName={setName} handleLogin={handleLogin} logging={logging} />
        ) : (
          <AdminView activeDay={activeDay} allDays={allDays} onRefresh={loadData} />
        )}
      </div>
    </div>
  )
}

function LoginView({ activeDay, name, setName, handleLogin, logging }) {
  const router = useRouter()

  return (
    <div className={styles.loginWrap}>
      <div className="card" style={{ padding: '28px 24px', maxWidth: 400, width: '100%' }}>
        {activeDay ? (
          <div className={styles.dayBadge}>
            <span className="badge badge-green">✓ {activeDay.day_number}-р өдөр идэвхтэй</span>
          </div>
        ) : (
          <div className={styles.dayBadge}>
            <span className="badge badge-red">⚠ Идэвхтэй өдөр байхгүй</span>
          </div>
        )}

        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6, marginTop: 12 }}>Нэвтрэх</h2>
        <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 20 }}>Кассчины нэрээ оруулна уу</p>

        <form onSubmit={handleLogin}>
          <input
            className="input"
            placeholder="Нэр (жш: Болд, Сарнай...)"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
            disabled={logging}
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={!name.trim() || logging || !activeDay}
            style={{ width: '100%', marginTop: 12, height: 44 }}
          >
            {logging ? <span className="spinner" style={{ width: 16, height: 16 }} /> : 'Нэвтрэх →'}
          </button>
        </form>

        {!activeDay && (
          <p style={{ marginTop: 12, fontSize: 12, color: 'var(--text3)', textAlign: 'center' }}>
            Эхлэхийн тулд ⚙️ Удирдлага дээр дарж өдрийг тохируулна уу
          </p>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button className="btn btn-ghost" onClick={() => router.push('/summary')} style={{ fontSize: 12 }}>
          📊 Тайлан үзэх
        </button>
      </div>
    </div>
  )
}

function AdminView({ activeDay, allDays, onRefresh }) {
  const router = useRouter()
  const [activating, setActivating] = useState(null)

  async function handleActivate(dayNumber) {
    setActivating(dayNumber)
    try {
      const day = await getOrCreateDay(dayNumber)
      await activateDay(day.id)
      toast(`${dayNumber}-р өдөр идэвхжүүлэгдлээ`)
      onRefresh()
    } catch (e) {
      toast('Алдаа: ' + e.message, 'error')
    } finally {
      setActivating(null)
    }
  }

  const dayMap = {}
  allDays.forEach(d => { dayMap[d.day_number] = d })

  return (
    <div style={{ maxWidth: 480, width: '100%' }}>
      <div className="card" style={{ padding: 20, marginBottom: 16 }}>
        <div className="section-title">Өдрийн удирдлага</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 16 }}>
          {[1,2,3,4,5,6,7].map(n => {
            const d = dayMap[n]
            const isActive = d?.is_active
            const isClosed = d?.is_closed
            return (
              <button
                key={n}
                className="btn"
                style={{
                  flexDirection: 'column',
                  padding: '10px 6px',
                  fontSize: 12,
                  background: isActive ? 'var(--accent)' : isClosed ? 'var(--surface2)' : 'var(--surface)',
                  color: isActive ? 'white' : isClosed ? 'var(--text3)' : 'var(--text)',
                  border: '1px solid var(--border)',
                  fontWeight: isActive ? 700 : 500
                }}
                onClick={() => handleActivate(n)}
                disabled={activating === n || isClosed}
              >
                {activating === n ? <span className="spinner" style={{ width: 14, height: 14 }} /> : `${n}`}
                <span style={{ fontSize: 10, marginTop: 2 }}>
                  {isActive ? 'Идэвхтэй' : isClosed ? 'Хаасан' : 'Өдөр'}
                </span>
              </button>
            )
          })}
        </div>

        {activeDay && (
          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => router.push('/setup')}
          >
            📦 {activeDay.day_number}-р өдрийн нөөц оруулах
          </button>
        )}
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div className="section-title">Хурдан үсрэх</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => router.push('/summary')} style={{ justifyContent: 'flex-start' }}>
            📊 Тайлан харах
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  return (
    <ToastProvider>
      <HomeContent />
    </ToastProvider>
  )
}

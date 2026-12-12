import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'

export default function NotFound() {
  return (
    <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', textAlign: 'center' }}>
      <Helmet>
        <title>الصفحة غير موجودة | كارنا — CARNA</title>
        <meta name="robots" content="noindex"/>
      </Helmet>
      <div style={{ fontSize: 80, marginBottom: 16 }}>🚗</div>
      <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>الصفحة طارت!</h1>
      <p style={{ fontSize: 16, color: 'var(--text-secondary)', marginBottom: 32 }}>
        اللي بتدور عليه ما لقيناه — ارجع للرئيسية
      </p>
      <Link to="/" className="inline-flex items-center justify-center h-[48px] px-lg bg-primary-container text-on-primary-container font-bold text-[16px] rounded-[12px] hover:brightness-95 transition-all">
        ارجع لكارنا
      </Link>
    </main>
  )
}

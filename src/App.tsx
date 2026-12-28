import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'

export default function App() {
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updateServiceWorker, setUpdateServiceWorker] = useState<(() => Promise<void>) | null>(null)

  useEffect(() => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true)
      }
    })
    setUpdateServiceWorker(() => updateSW)
  }, [])

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/NuData/" aria-label="NuData home">
          <span className="brand-mark">N</span>
          <span>NuData</span>
        </a>
        <span className="workspace-label">PERSONAL REAL ESTATE WORKSPACE</span>
      </header>

      <section className="welcome">
        <div className="eyebrow">YOUR WORKSPACE</div>
        <h1>A clearer space<br />for property work.</h1>
        <p>NuData is ready for its first building block.</p>
        <div className="status">
          <span className="status-dot" />
          Foundation installed
        </div>
      </section>

      <footer className="footer">
        <span>NuData</span>
        <span>Version 0.1.0</span>
      </footer>

      {needRefresh && (
        <aside className="update-notice" role="status">
          <span>A new NuData version is ready.</span>
          <button onClick={() => updateServiceWorker?.()}>Update now</button>
        </aside>
      )}
    </main>
  )
}

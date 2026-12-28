import { useRegisterSW } from 'virtual:pwa-register/react'

export default function App() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({ immediate: true })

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
          <button onClick={() => updateServiceWorker(true)}>Update now</button>
        </aside>
      )}
    </main>
  )
}
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { registerSW } from 'virtual:pwa-register'

type Profile = {
  name: string
  renNumber: string
  agency: string
  contact: string
  otherContact: string
}

const emptyProfile: Profile = { name: '', renNumber: '', agency: '', contact: '', otherContact: '' }
const PROFILE_KEY = 'nudata.profile.v1'
const tools = ['Listing', 'Inspection Sheet', 'Calculator', 'Marketing', 'TBC (To Be Continued)']

function readProfile(): Profile {
  try {
    const saved = localStorage.getItem(PROFILE_KEY)
    return saved ? { ...emptyProfile, ...JSON.parse(saved) } : emptyProfile
  } catch {
    return emptyProfile
  }
}

export default function App() {
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updateServiceWorker, setUpdateServiceWorker] = useState<(() => Promise<void>) | null>(null)
  const [profile, setProfile] = useState<Profile>(readProfile)
  const [page, setPage] = useState<'profile' | 'dashboard'>(() => {
    const saved = readProfile()
    return saved.name.trim() && saved.renNumber.trim() && saved.agency.trim() && saved.contact.trim() ? 'dashboard' : 'profile'
  })

  useEffect(() => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() { setNeedRefresh(true) }
    })
    setUpdateServiceWorker(() => updateSW)
  }, [])

  const requiredComplete = useMemo(
    () => Boolean(profile.name.trim() && profile.renNumber.trim() && profile.agency.trim() && profile.contact.trim()),
    [profile]
  )

  function updateField(field: keyof Profile, value: string) {
    setProfile(current => ({ ...current, [field]: value }))
  }

  function saveAndContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!requiredComplete) return
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
      setPage('dashboard')
    } catch {
      // Stay on the profile page if this device cannot save the details.
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/NuData/" aria-label="NuData home">
          <span className="brand-mark">N</span>
          <span>NuData</span>
        </a>
        <span className="workspace-label">PERSONAL REAL ESTATE WORKSPACE</span>
      </header>

      {page === 'profile' ? (
        <section className="profile-page">
          <div className="page-heading">
            <div className="eyebrow">GETTING STARTED</div>
            <h1>Personal Information</h1>
            <p>Enter your details to set up your NuData workspace.</p>
          </div>

          <form className="profile-form" onSubmit={saveAndContinue}>
            <div className="profile-grid" aria-label="Personal information fields">
              <label className="profile-row" htmlFor="profile-name">
                <span className="row-number">01</span>
                <span className="field-name">Name <span className="required">*</span></span>
                <input id="profile-name" autoComplete="name" value={profile.name} onChange={event => updateField('name', event.target.value)} placeholder="Your full name" required />
              </label>
              <label className="profile-row" htmlFor="profile-ren">
                <span className="row-number">02</span>
                <span className="field-name">REN Number <span className="required">*</span></span>
                <input id="profile-ren" value={profile.renNumber} onChange={event => updateField('renNumber', event.target.value)} placeholder="Your REN number" required />
              </label>
              <label className="profile-row" htmlFor="profile-agency">
                <span className="row-number">03</span>
                <span className="field-name">Agency <span className="required">*</span></span>
                <input id="profile-agency" autoComplete="organization" value={profile.agency} onChange={event => updateField('agency', event.target.value)} placeholder="Agency name" required />
              </label>
              <label className="profile-row" htmlFor="profile-contact">
                <span className="row-number">04</span>
                <span className="field-name">Contact <span className="required">*</span></span>
                <input id="profile-contact" type="tel" autoComplete="tel" value={profile.contact} onChange={event => updateField('contact', event.target.value)} placeholder="+06" required />
              </label>
              <label className="profile-row" htmlFor="profile-other-contact">
                <span className="row-number">05</span>
                <span className="field-name">Other Contact</span>
                <input id="profile-other-contact" type="tel" value={profile.otherContact} onChange={event => updateField('otherContact', event.target.value)} placeholder="+06 (optional)" />
              </label>
            </div>

            <div className="form-bottom">
              <span className="required-note"><span className="required">*</span> Required fields</span>
              <button className="continue-button" type="submit" disabled={!requiredComplete}>Continue <span aria-hidden="true">→</span></button>
            </div>
          </form>
        </section>
      ) : (
        <section className="dashboard-page">
          <div className="dashboard-heading">
            <div className="eyebrow">YOUR WORKSPACE</div>
            <h1>Dashboard</h1>
            <p>Welcome, {profile.name.split(' ')[0]}.</p>
          </div>

          <div className="dashboard-tools">
            {tools.map((tool, index) => (
              <div className="tool-card" key={tool}>
                <span className="tool-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="tool-name">{tool}</span>
              </div>
            ))}
          </div>

          <div className="dashboard-account">
            <div className="profile-summary">
              <div><span className="summary-label">REN NUMBER</span><strong>{profile.renNumber}</strong></div>
              <div><span className="summary-label">AGENCY</span><strong>{profile.agency}</strong></div>
            </div>
            <button className="edit-profile-button" type="button" onClick={() => setPage('profile')}>Edit personal information</button>
          </div>
        </section>
      )}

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

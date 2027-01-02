import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { getListingCover, removeListingCover, saveListingCover } from './listingCover'

type Profile = { name: string; renNumber: string; agency: string; contact: string; otherContact: string; username: string; passwordSalt: string; passwordHash: string; recoverySalt: string; recoveryHash: string }
type InspectionData = Record<string, string | string[]>
type Listing = { id: string; savedAt: string; data: InspectionData; signature: string; externalImageLink?: string; telegramLink?: string }
const emptyProfile: Profile = { name: '', renNumber: '', agency: '', contact: '', otherContact: '', username: '', passwordSalt: '', passwordHash: '', recoverySalt: '', recoveryHash: '' }
const PROFILE_KEY = 'nudata.profile.v1'
const LISTINGS_KEY = 'nudata.listings.v1'
const DRAFT_KEY = 'nudata.inspection.draft.v1'
const tools = ['Listing', 'Inspection', 'Calculator', 'Marketing', 'Payment Structure', 'TBC (To Be Continued)']
const emptyRental = { rent: '', years: '1', security: '', advance: '', utilities: '', agreement: '' }
type RentalData = typeof emptyRental
function money(value: string) { const amount = Number(value || 0); return `RM ${amount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
function propertyAddress(data: InspectionData) { const unit = ['block','floorNo','unitNo'].map(id => String(data[id] || '').trim()).filter(Boolean).join('-'); const address = ['streetNo','streetName','city','postcode','district','state'].map(id => String(data[id] || '').trim()).filter(Boolean); return [unit, ...address].filter(Boolean).join(', ') }
const sections = [
  { title: 'Inspection Information', fields: [
    { id: 'inspectionDate', label: 'Date', type: 'date' }, { id: 'caseNo', label: 'Case No', placeholder: 'Enter case number' },
    { id: 'vendorName', label: "Vendor’s Name", placeholder: 'Enter vendor name' }, { id: 'personalContact', label: 'Contact (Personal)', placeholder: 'Phone number', type: 'tel' },
    { id: 'companyContact', label: 'Contact (Company)', placeholder: 'Phone number', type: 'tel' }, { id: 'ic', label: 'Identification Card (IC)', placeholder: 'Enter IC number' }
  ]},
  { title: 'Property Identification', fields: [
    { id: 'unitNo', label: 'Unit No.', placeholder: 'e.g. 05' }, { id: 'floorNo', label: 'Floor No.', placeholder: 'e.g. 09' },
    { id: 'block', label: 'Block', placeholder: 'e.g. A' }, { id: 'streetNo', label: 'Street No.', placeholder: 'e.g. No. 25' },
    { id: 'propertyName', label: 'Property Name', placeholder: 'e.g. KLCC Condominium' }, { id: 'streetName', label: 'Street Name', placeholder: 'e.g. Jalan Ampang' }, { id: 'city', label: 'City', placeholder: 'Enter city' },
    { id: 'postcode', label: 'Postcode', placeholder: 'e.g. 50450' }, { id: 'district', label: 'District', placeholder: 'Enter district' },
    { id: 'state', label: 'State', placeholder: 'Enter state' },
    { id: 'latitude', label: 'Latitude (DD)', placeholder: 'e.g. 3.1390', type: 'number' }, { id: 'longitude', label: 'Longitude (DD)', placeholder: 'e.g. 101.6869', type: 'number' },
    { id: 'position', label: 'Position', type: 'choice', options: ['Corner', 'Intermediate', 'End'] },
    { id: 'propertyType', label: 'Property Type', type: 'choice', options: ['Apartment','Condominium','Serviced Apartment','Flat','Townhouse','Terrace House','Semi-Detached House','Bungalow','Cluster House','Link House','Villa','Mansion','Commercial Lot','Shoplot','Office','Factory','Warehouse','Residential Land','Industrial Land','Agricultural Land','Development Land'] },
    { id: 'orientation', label: 'Orientation', type: 'compass' }
  ]},
  { title: 'Legal & Ownership', fields: [
    { id: 'vendorCategory', label: 'Vendor Category', type: 'choice', options: ['Malaysian Citizen / PR Individual','Malaysian Company','Non-Citizen / Non-PR Individual / Foreign Company'] },
    { id: 'tenure', label: 'Tenure', type: 'choice', options: ['Freehold','LeaseHold'] }, { id: 'leaseEnd', label: 'Leasehold End', placeholder: 'Enter leasehold end date / year' },
    { id: 'title', label: 'Title', type: 'choice', options: ['Individual','Strata','Master (D.O.A)'] },
    { id: 'lot', label: 'Lot', type: 'choice', options: ['Bumi','Non Bumi','Malay Reserved'] }, { id: 'titleReady', label: 'Title Ready?', type: 'choice', options: ['No','Yes'] },
    { id: 'furnishing', label: 'Furnishing', type: 'choice', options: ['Basic','Partial','Fully'] },
    { id: 'underFinancing', label: 'Under Financing?', type: 'choice', options: ['Encumbered','Unencumbered'] },
    { id: 'underRefinance', label: 'Under Refinance?', type: 'choice', options: ['No','Yes'] },
    { id: 'redemption', label: 'Redemption Statement?', type: 'choice', options: ['No','Yes'] },
    { id: 'discharge', label: 'Discharge of Charge?', type: 'choice', options: ['No','Yes'] },
    { id: 'caveat', label: 'Caveat?', type: 'choice', options: ['No','Private','Registrar'] },
    { id: 'tenancyStatus', label: 'Tenancy Status?', type: 'choice', options: ['Vacant','Rented','Own Stay'] }, { id: 'ownLawyer', label: 'Own Lawyer?', type: 'choice', options: ['No','Yes'] }
  ]},
  { title: 'Property Details & Valuation', fields: [
    { id: 'bedrooms', label: 'Number of Bedrooms', type: 'multiOther', options: ['1','2','3','4','5','6','Others'], otherId: 'bedroomsOther', otherPlaceholder: 'Enter number' },
    { id: 'bathrooms', label: 'Number of Bathrooms', type: 'multiOther', options: ['1','2','3','4','5','6','Others'], otherId: 'bathroomsOther', otherPlaceholder: 'Enter number' },
    { id: 'parking', label: 'Number of Parking', type: 'multiOther', options: ['1','2','3','4','5','6','Others'], otherId: 'parkingOther', otherPlaceholder: 'Enter number' },
    { id: 'parkingLevel', label: 'Parking Level', type: 'multiOther', options: ['1','2','3','4','5','6','Others'], otherId: 'parkingLevelOther', otherPlaceholder: 'Enter number' },
    { id: 'facilityOptions', label: 'Facilities', type: 'multiCustom', options: ['Gated & Guarded','Swimming Pool','Playground','Surau','Convenience Store','Gymnasium','Jogging Track','Badminton Court','Futsal Court','Tennis Court','BBQ Area','Post Hub','Kindergarten'] },
    { id: 'landArea', label: 'Land Area (sqft)', type: 'number', placeholder: '0' }, { id: 'builtUp', label: 'Built-up Size (sqft)', type: 'number', placeholder: '0' },
    { id: 'purchaseDate', label: 'Purchase Date', type: 'date' }, { id: 'marketValue', label: 'Market Value (RM)', type: 'number', placeholder: '0.00' },
    { id: 'askingPrice', label: 'Asking Price (RM)', type: 'number', placeholder: '0.00' }, { id: 'lastPrice', label: 'Last Price (RM)', type: 'number', placeholder: '0.00' },
    { id: 'maintenanceFee', label: 'Maintenance Fee (RM / Month)', type: 'number', placeholder: '0.00' }, { id: 'sinkingFund', label: 'Sinking Fund Fee (RM / Month)', type: 'number', placeholder: '0.00' },
    { id: 'outstandingLoan', label: 'Outstanding Loan (RM)', type: 'number', placeholder: '0.00' }, { id: 'bank', label: 'Bank', placeholder: 'Bank name' },
    { id: 'nettNeeded', label: 'Nett Needed', type: 'choice', options: ['Max','RM'] }, { id: 'nettNeededAmount', label: 'Nett Needed Amount (RM)', type: 'number', placeholder: '0.00' }
  ]},
  { title: 'Financing, Legal & Arrears', fields: [
    { id: 'utilitiesArrears', label: 'Utilities Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'utilitiesAmount', label: 'Utilities Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'assessmentArrears', label: 'Assessment Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'assessmentAmount', label: 'Assessment Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'quitRentArrears', label: 'Quit Rent Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'quitRentAmount', label: 'Quit Rent Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'maintenanceArrears', label: 'Maintenance Fee Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'maintenanceArrearsAmount', label: 'Maintenance Fee Arrears (RM)', type: 'number', placeholder: '0.00' }
  ]},
  { title: 'Condition & Renovation', fields: [
    { id: 'renovation', label: 'Renovation', type: 'choice', options: ['No','Extension','Major Work','Legal Document (CF)'] },
    { id: 'renovationType', label: 'Type of Renovation', type: 'multiCustom', options: ['Structure','Electrical','Plumbing','Waterproofing','Floor / Wall / Ceiling','Doors / Windows','Kitchen','Fixtures','New Paint'] },
    { id: 'defects', label: 'Defects', type: 'multiCustom', options: ['Structural Defects','Roof Leakage / Waterproofing','Major Plumbing / Concealed Leakage','Electrical Defects','Termite Infestation','Serious Mould / Dampness','Sewerage / Drainage Defects'] }
  ]},
  { title: 'Selling Points', fields: [
    { id: 'sellingPoints', label: 'Selling Points', type: 'multi', options: ['Rental Demand','Low Maintenance Fee','Gated & Guarded','Active Community','Near Highway Access','Near Public Transport','Extra Land','Facing Open','Corner Lot','Fully Furnished','New Development Township','Matured Township'] },
    { id: 'otherSellingPoints', label: 'Other Selling Points', type: 'textarea', placeholder: 'Other advantages' }
  ]},
  { title: 'Selling Arrangement', fields: [
    { id: 'agentCommission', label: "Agent's Commission", type: 'choiceOther', options: ['3.24%', 'Others'], otherId: 'agentCommissionOther', otherPlaceholder: 'Enter commission (%)' },
    { id: 'sellingTimeline', label: 'Selling Timeline', type: 'choice', options: ['ASAP','Due'] }, { id: 'sellingDue', label: 'Due Date', type: 'date' },
    { id: 'lowBooking', label: 'Low Booking?', type: 'choice', options: ['3.24%','1%','Lowest'] }, { id: 'lowestBooking', label: 'Lowest Booking (RM)', type: 'number', placeholder: '0.00' },
    { id: 'exclusiveAgent', label: 'Exclusive Agent', type: 'choice', options: ['No','Yes'] },
    { id: 'viewingTime', label: 'Viewing Time', type: 'multi', options: ['Anytime','Non Office Hour','Weekend Only'] },
    { id: 'keyHandOver', label: 'Viewing Key Hand Over', type: 'choice', options: ['No','Collect','Entrusted'] },
    { id: 'sellingOther', label: 'Other Arrangement Notes', type: 'textarea', placeholder: 'Additional arrangement details' }
  ]},
  { title: 'Calculation', fields: [] }
] as const

function estimateRpgtRate(category: string, purchaseDate: string, disposalDate: string): number | null {
  if (!category || !purchaseDate || !disposalDate) return null
  const acquired = new Date(purchaseDate + 'T00:00:00')
  const disposed = new Date(disposalDate + 'T00:00:00')
  if (Number.isNaN(acquired.getTime()) || Number.isNaN(disposed.getTime()) || disposed < acquired) return null
  let completedYears = disposed.getFullYear() - acquired.getFullYear()
  const anniversary = new Date(acquired)
  anniversary.setFullYear(acquired.getFullYear() + completedYears)
  if (disposed < anniversary) completedYears -= 1
  if (category === 'Non-Citizen / Non-PR Individual / Foreign Company') return completedYears >= 5 ? 10 : 30
  if (category === 'Malaysian Company') {
    if (completedYears < 3) return 30
    if (completedYears < 4) return 20
    if (completedYears < 5) return 15
    return 10
  }
  if (completedYears < 3) return 30
  if (completedYears < 4) return 20
  if (completedYears < 5) return 15
  return 0
}
function formatRM(value: number) {
  return 'RM ' + value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function compassDirection(degrees: number) {
  const directions = [
    { short: 'N', full: 'North' }, { short: 'NE', full: 'North-East' },
    { short: 'E', full: 'East' }, { short: 'SE', full: 'South-East' },
    { short: 'S', full: 'South' }, { short: 'SW', full: 'South-West' },
    { short: 'W', full: 'West' }, { short: 'NW', full: 'North-West' }
  ]
  return directions[Math.round(((degrees % 360) + 360) % 360 / 45) % 8]
}
function readProfile(): Profile {
  try { const saved = localStorage.getItem(PROFILE_KEY); return saved ? { ...emptyProfile, ...JSON.parse(saved) } : emptyProfile } catch { return emptyProfile }
}
async function hashPassword(password: string, saltHex?: string): Promise<{ salt: string; hash: string }> {
  const saltBytes = saltHex ? Uint8Array.from(saltHex.match(/.{1,2}/g) || [], byte => parseInt(byte, 16)) : crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: 210000, hash: 'SHA-256' }, key, 256)
  return { salt: Array.from(saltBytes, byte => byte.toString(16).padStart(2, '0')).join(''), hash: Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('') }
}
async function verifyPassword(password: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!salt || !expectedHash) return false
  return (await hashPassword(password, salt)).hash === expectedHash
}

function generateRecoveryKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const raw = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase()
  return raw.match(/.{1,4}/g)?.join('-') || raw
}
function normalizeRecoveryKey(value: string) { return value.toUpperCase().replace(/[^A-F0-9]/g, '') }

function readListings(): Listing[] {
  try { return JSON.parse(localStorage.getItem(LISTINGS_KEY) || '[]') as Listing[] } catch { return [] }
}
function readDraft(): InspectionData {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') as InspectionData } catch { return {} }
}
function CompassField({ value, onChange }: { value: string | string[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [heading, setHeading] = useState<number | null>(null)
  const [sensorError, setSensorError] = useState('')
  useEffect(() => {
    if (!open) return
    const update = (event: Event) => {
      const e = event as DeviceOrientationEvent & { webkitCompassHeading?: number }
      let result = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : typeof e.alpha === 'number' ? (360 - e.alpha + (screen.orientation?.angle || 0)) % 360 : null
      if (result !== null && Number.isFinite(result)) setHeading(Math.round((result + 360) % 360))
    }
    window.addEventListener('deviceorientation', update as EventListener)
    window.addEventListener('deviceorientationabsolute', update as EventListener)
    return () => {
      window.removeEventListener('deviceorientation', update as EventListener)
      window.removeEventListener('deviceorientationabsolute', update as EventListener)
    }
  }, [open])
  async function openCompass() {
    setSensorError('')
    setHeading(null)
    const orientation = DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }
    if (typeof orientation.requestPermission === 'function') {
      try {
        const permission = await orientation.requestPermission()
        if (permission !== 'granted') { setSensorError('Compass access was not allowed.'); return }
      } catch { setSensorError('Unable to access the compass sensor.'); return }
    }
    setOpen(true)
  }
  return <div className="compass-control">
    <button type="button" className="compass-open-button" onClick={openCompass}>◎ <span>{typeof value === 'string' && value ? value : 'Open compass'}</span></button>
    {open && <div className="compass-modal-backdrop"><div className="compass-modal" role="dialog" aria-modal="true" aria-label="Compass">
      <div className="compass-modal-heading"><strong>Compass</strong><button type="button" onClick={() => setOpen(false)}>Close</button></div>
      <div className="live-compass" style={{ transform: `rotate(-${heading ?? 0}deg)` }}><span className="live-compass-n">N</span><span className="live-compass-e">E</span><span className="live-compass-s">S</span><span className="live-compass-w">W</span><div className="live-compass-needle" /></div>
      <div className="compass-reading">{heading === null ? 'Waiting for compass…' : `${heading}°`}</div>
      {sensorError && <p className="compass-error">{sensorError}</p>}
      <p className="compass-hint">Point the top of your phone towards the property’s facing direction.</p>
      <button type="button" className="primary-button" disabled={heading === null} onClick={() => { onChange(`${heading ?? 0}° — ${compassDirection(heading ?? 0).full} (${compassDirection(heading ?? 0).short})`); setOpen(false) }}>Save degree</button>
    </div></div>}
    {sensorError && !open && <span className="compass-error">{sensorError}</span>}
  </div>
}
function normalizePhoneNumber(value: string) {
  const phone = String(value || '').trim().replace(/[()\s.-]/g, '');
  if (!phone) return '';
  if (phone.startsWith('+')) return phone;
  return '+60' + phone.replace(/^0+/, '');
}
function PhoneField({ value, onChange, className = 'field-input', wrapperClassName = 'phone-input', id }: { value: string; onChange: (value: string) => void; className?: string; wrapperClassName?: string; id?: string }) {
  const displayValue = value || '';
  return <span className={wrapperClassName}><input id={id} className={className} type="tel" inputMode="tel" autoComplete="tel" value={displayValue} onFocus={() => { if (!displayValue) onChange('+60'); }} onChange={e => onChange(e.target.value)} placeholder="+60" /></span>;
}

function Field({ field, value, onChange, disabled = false }: { field: any; value: string | string[]; onChange: (v: string | string[]) => void; disabled?: boolean }) {
  const [customDraft, setCustomDraft] = useState('')
  const [showCustomEntry, setShowCustomEntry] = useState(false)
  if (field.type === 'choice' || field.type === 'choiceOther') return <><div className="choice-list">{field.options.map((option: string) => <label className="choice" key={option}><input type="radio" name={field.id} checked={value === option} onChange={() => onChange(option)} /><span>{option}</span></label>)}</div>{field.type === 'choiceOther' && (value === 'Others' || value === 'More') && <input className="field-input choice-other-input" type="number" min="0" max="100" step="0.01" value={typeof field.otherValue === 'string' ? field.otherValue : ''} onChange={e => field.onOtherChange?.(e.target.value)} placeholder={field.otherPlaceholder || 'Enter value'} />}</>
  if (field.type === 'multiCustom') {
    const selected = Array.isArray(value) ? value : []
    const options = [...field.options, ...(field.customOptions || [])]
    function addCustomOption() {
      const next = customDraft.trim()
      if (!next) return
      const existing = (field.customOptions || []).some((item: string) => item.toLowerCase() === next.toLowerCase()) || field.options.some((item: string) => item.toLowerCase() === next.toLowerCase())
      if (!existing) field.onAddCustom?.(next)
      if (!selected.includes(next)) onChange([...selected, next])
      setCustomDraft('')
      setShowCustomEntry(false)
    }
    return <><div className="choice-list">{options.map((option: string) => <label className="choice" key={option}><input type="checkbox" checked={selected.includes(option)} onChange={e => onChange(e.target.checked ? [...selected, option] : selected.filter(item => item !== option))}/><span>{option}</span></label>)}<button type="button" className="choice others-choice" onClick={() => setShowCustomEntry(true)}>Others +</button></div>{showCustomEntry && <div className="custom-choice-form"><input id={`${field.id}-custom-entry`} autoFocus className="field-input choice-other-input" value={customDraft} onChange={e => setCustomDraft(e.target.value)} onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault(); addCustomOption()}}} placeholder={`Enter ${field.label.toLowerCase()}`} aria-label={`Add ${field.label.toLowerCase()}`}/><button type="button" className="edit-profile-button" disabled={!customDraft.trim()} onClick={addCustomOption}>Add</button></div>}</>
  }
  if (field.type === 'multi' || field.type === 'multiOther') return <><div className="choice-list">{field.options.map((option: string) => <label className="choice" key={option}><input type="checkbox" checked={Array.isArray(value) && (value.includes(option) || (option === 'Others' && value.includes('More')))} onChange={e => onChange(e.target.checked ? [...(Array.isArray(value) ? value.filter(x => x !== 'More') : []), option] : (Array.isArray(value) ? value.filter(x => x !== option && !(option === 'Others' && x === 'More')) : []))} /><span>{option}</span></label>)}</div>{field.type === 'multiOther' && Array.isArray(value) && (value.includes('Others') || value.includes('More')) && <input className="field-input choice-other-input" type="number" min="1" step="1" value={field.otherValue || ''} onChange={e => field.onOtherChange?.(e.target.value)} placeholder={field.otherPlaceholder || 'Enter number'} />}</>
  if (field.type === 'compass') return <CompassField value={value} onChange={v => onChange(v)} />
  if (field.type === 'tel') return <PhoneField value={typeof value === 'string' ? value : ''} onChange={onChange} />
  if (field.type === 'textarea') return <textarea className="field-input field-textarea" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} placeholder={field.placeholder || ''} />
  if (field.type === 'date') return <label className="date-field"><span className={value ? 'date-field-value' : 'date-field-placeholder'}>{typeof value === 'string' && value ? new Date(value + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'DD / MM / YYYY'}</span><input className="field-input date-field-native" type="date" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} aria-label={field.label} /></label>
  return <input className="field-input" type={field.type === 'number' ? 'number' : field.type === 'tel' ? 'tel' : 'text'} value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} placeholder={field.placeholder || ''} disabled={disabled} />
}

function ListingCard({ item, index, total, onOpen }: { item: Listing; index: number; total: number; onOpen: () => void }) {
  const [coverUrl, setCoverUrl] = useState('')
  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    getListingCover(item.id).then(cover => {
      if (cancelled || !cover) return
      objectUrl = URL.createObjectURL(cover.thumbnail)
      setCoverUrl(objectUrl)
    }).catch(() => {
      // Keep the listing usable if its optional thumbnail is unavailable.
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [item.id])
  const price = String(item.data.askingPrice || item.data.lastPrice || item.data.marketValue || '').trim()
  const propertyName = String(item.data.propertyName || item.data.streetName || propertyAddress(item.data) || item.data.address || 'Property listing')
  return <button className="listing-record" type="button" onClick={onOpen}>
    {coverUrl ? <img className="listing-record-cover" src={coverUrl} alt="" /> : <span className="listing-record-cover listing-record-cover-empty" aria-hidden="true" />}
    <span className="tool-number">{String(total-index).padStart(2,'0')}</span>
    <span className="listing-record-info">
      <strong>{price ? money(price) : 'Price not set'}</strong>
      <span>{propertyName}</span>
      <small>{String(item.data.propertyType || 'Type not set')} · {item.data.builtUp ? String(item.data.builtUp) + ' sqft' : 'Built-up not set'} · {String(item.data.tenure || 'Tenure not set')}</small>
    </span>
  </button>
}

function SignaturePad({ onChange }: { onChange: (data: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    return { x: (e.clientX - rect.left) * canvas.width / rect.width, y: (e.clientY - rect.top) * canvas.height / rect.height }
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current; const p = point(e); if (!canvas || !p) return
    drawing.current = true; canvas.setPointerCapture(e.pointerId)
    const ctx = canvas.getContext('2d'); if (ctx) { ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#172033' }
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const p = point(e); const ctx = canvasRef.current?.getContext('2d'); if (p && ctx) { ctx.lineTo(p.x,p.y); ctx.stroke() }
  }
  function end() { drawing.current = false; const canvas = canvasRef.current; if (canvas) onChange(canvas.toDataURL('image/png')) }
  function clear() { const canvas = canvasRef.current; if (canvas) { canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height); onChange('') } }
  return <div className="signature-wrap"><canvas ref={canvasRef} width={900} height={260} className="signature-canvas" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} /><div className="signature-tools"><span>Owner signature (optional)</span><button type="button" onClick={clear}>Clear signature</button></div></div>
}

export default function App() {
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updateServiceWorker, setUpdateServiceWorker] = useState<(() => Promise<void>) | null>(null)
  const [profile, setProfile] = useState<Profile>(readProfile)
  const [passwordInput, setPasswordInput] = useState('')
  const [currentPasswordInput, setCurrentPasswordInput] = useState('')
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [recoveryUsername, setRecoveryUsername] = useState('')
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('')
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryKeyDisplay, setRecoveryKeyDisplay] = useState('')
  const [recoveryCopied, setRecoveryCopied] = useState(false)
  const [page, setPage] = useState<'profile' | 'dashboard' | 'inspection' | 'signature' | 'listing' | 'paymentStructure' | 'rental'>(() => {
    const p = readProfile(); return p.name.trim() && p.renNumber.trim() && p.agency.trim() && p.contact.trim() && p.username.trim() && p.passwordSalt && p.passwordHash ? 'dashboard' : 'profile'
  })
  const [data, setData] = useState<InspectionData>(readDraft)
  const [signature, setSignature] = useState('')
  const [listings, setListings] = useState<Listing[]>(readListings)
  const [listingMinPrice, setListingMinPrice] = useState('')
  const [listingMaxPrice, setListingMaxPrice] = useState('')
  const [listingTenureFilter, setListingTenureFilter] = useState('')
  const [listingTypeFilter, setListingTypeFilter] = useState('')
  const [listingAreaFilter, setListingAreaFilter] = useState('')
  const [activeListing, setActiveListing] = useState<Listing | null>(null)
  const [externalImageLink, setExternalImageLink] = useState('')
  const [newCoverFile, setNewCoverFile] = useState<File | null>(null)
  const [newCoverPreview, setNewCoverPreview] = useState('')
  const [coverUploadFile, setCoverUploadFile] = useState<File | null>(null)
  const [coverUploadPreview, setCoverUploadPreview] = useState('')
  const [listingCoverUrl, setListingCoverUrl] = useState('')
  const [coverStatus, setCoverStatus] = useState('')
  const [rental, setRental] = useState<RentalData>(emptyRental)
  const [copyStatus, setCopyStatus] = useState('')
  const [showInspectionExit, setShowInspectionExit] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  useEffect(() => { const updateSW = registerSW({ immediate: true, onNeedRefresh() { setNeedRefresh(true) } }); setUpdateServiceWorker(() => updateSW) }, [])

  useEffect(() => { setExternalImageLink(activeListing?.externalImageLink || activeListing?.telegramLink || '') }, [activeListing?.id])
  useEffect(() => {
    if (!newCoverFile) { setNewCoverPreview(''); return }
    const url = URL.createObjectURL(newCoverFile)
    setNewCoverPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [newCoverFile])
  useEffect(() => {
    if (!coverUploadFile) { setCoverUploadPreview(''); return }
    const url = URL.createObjectURL(coverUploadFile)
    setCoverUploadPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [coverUploadFile])
  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    setListingCoverUrl('')
    if (!activeListing) return () => { cancelled = true }
    getListingCover(activeListing.id).then(cover => {
      if (cancelled || !cover) return
      objectUrl = URL.createObjectURL(cover.thumbnail)
      setListingCoverUrl(objectUrl)
    }).catch(error => {
      if (!cancelled) setCoverStatus(error instanceof Error ? error.message : 'Unable to load the listing image.')
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [activeListing?.id])
  const hasInspectionData = Object.values(data).some(value => Array.isArray(value) ? value.length > 0 : String(value).trim() !== '')
  function requestInspectionExit() { if (hasInspectionData) setShowInspectionExit(true); else setPage('dashboard') }
  function saveInspectionDraftAndExit() { try { const phoneIds = sections.flatMap(section => section.fields.filter(field => 'type' in field && field.type === 'tel').map(field => field.id)); const savedData = { ...data }; phoneIds.forEach(id => { if (typeof savedData[id] === 'string') savedData[id] = normalizePhoneNumber(savedData[id] as string) }); localStorage.setItem(DRAFT_KEY, JSON.stringify(savedData)); setShowInspectionExit(false); setPage('dashboard') } catch { /* keep the form open if storage is unavailable */ } }
  function discardInspectionAndExit() { localStorage.removeItem(DRAFT_KEY); setData({}); setSignature(''); setShowInspectionExit(false); setPage('dashboard') }
  const requiredComplete = useMemo(() => Boolean(profile.name.trim() && profile.renNumber.trim() && profile.agency.trim() && profile.contact.trim() && profile.username.trim() && (profile.passwordHash && profile.passwordSalt || passwordInput.length >= 8)), [profile, passwordInput])
  function updateField(field: keyof Profile, value: string) { setProfile(current => ({ ...current, [field]: value })) }
  async function saveAndContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!requiredComplete) return
    try {
      if (profile.passwordHash && passwordInput && !(await verifyPassword(currentPasswordInput, profile.passwordSalt, profile.passwordHash))) { window.alert('Enter your current password before changing it.'); return }
      let nextProfile = { ...profile, username: profile.username.trim(), contact: normalizePhoneNumber(profile.contact), otherContact: normalizePhoneNumber(profile.otherContact) }
      if (passwordInput) { const credentials = await hashPassword(passwordInput); nextProfile = { ...nextProfile, passwordSalt: credentials.salt, passwordHash: credentials.hash } }
      let newKey = ''
      if (!nextProfile.recoverySalt || !nextProfile.recoveryHash) {
        newKey = generateRecoveryKey()
        const recovery = await hashPassword(normalizeRecoveryKey(newKey))
        nextProfile = { ...nextProfile, recoverySalt: recovery.salt, recoveryHash: recovery.hash }
      }
      localStorage.setItem(PROFILE_KEY, JSON.stringify(nextProfile)); setProfile(nextProfile); setPasswordInput(''); setCurrentPasswordInput('')
      if (newKey) { setRecoveryKeyDisplay(newKey); setRecoveryCopied(false) } else setPage('dashboard')
    } catch { window.alert('Unable to save your profile securely on this device. Please try again.') }
  }
  async function resetForgottenPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setRecoveryError('')
    try {
      const saved = readProfile()
      const validUser = recoveryUsername.trim().toLowerCase() === saved.username.trim().toLowerCase()
      const validKey = await verifyPassword(normalizeRecoveryKey(recoveryKeyInput), saved.recoverySalt, saved.recoveryHash)
      if (!validUser || !validKey) { setRecoveryError('Username or Recovery Key is incorrect.'); return }
      if (recoveryNewPassword.length < 8) { setRecoveryError('Password must be at least 8 characters.'); return }
      const password = await hashPassword(recoveryNewPassword)
      const newKey = generateRecoveryKey()
      const recovery = await hashPassword(normalizeRecoveryKey(newKey))
      const nextProfile = { ...saved, passwordSalt: password.salt, passwordHash: password.hash, recoverySalt: recovery.salt, recoveryHash: recovery.hash }
      localStorage.setItem(PROFILE_KEY, JSON.stringify(nextProfile)); setProfile(nextProfile)
      setRecoveryMode(false); setRecoveryUsername(''); setRecoveryKeyInput(''); setRecoveryNewPassword(''); setRecoveryError('')
      setRecoveryKeyDisplay(newKey); setRecoveryCopied(false)
    } catch { setRecoveryError('Unable to reset password on this device. Please try again.') }
  }
  function finishRecoveryKeyNotice() { setRecoveryKeyDisplay(''); setRecoveryCopied(false); setPage('dashboard') }
  function updateData(id: string, value: string | string[]) { setData(current => ({ ...current, [id]: value })) }
  const today = new Date()
  const localToday = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-')
  const calculationDisposalDate = String(data.inspectionDate || localToday)
  const calculationRate = estimateRpgtRate(String(data.vendorCategory || ''), String(data.purchaseDate || ''), calculationDisposalDate)
  const calculationSellingPrice = Number(data.calcSellingPrice || 0)
  const calculationPurchasePrice = Number(data.calcPurchasePrice || 0)
  const agentFeePriceSource = String(data.agentFeePriceSource || 'askingPrice')
  const calculationAgentFeeBase = Number(data[agentFeePriceSource === 'lastPrice' ? 'lastPrice' : 'askingPrice'] || 0)
  const selectedAgentCommission = String(data.agentCommission || '')
  const calculationAgentFeeRate = selectedAgentCommission === '3.24%' ? 3.24 : (selectedAgentCommission === 'Others' || selectedAgentCommission === 'More' ? Number(data.agentCommissionOther || 0) : 0)
  const calculationAgentFee = calculationAgentFeeBase * (Number.isFinite(calculationAgentFeeRate) ? calculationAgentFeeRate : 0) / 100
  const calculationLegalAndStampDuty = Number(data.calcLegalAndStampDuty ?? (Number(data.calcLegalFee || 0) + Number(data.calcStampDuty || 0)))
  const calculationGain = calculationSellingPrice - calculationPurchasePrice - calculationAgentFee - calculationLegalAndStampDuty
  const calculationRpgt = calculationRate && calculationRate > 0 ? Math.max(0, calculationGain) * calculationRate / 100 : 0
  const calculationLoan = Number(data.outstandingLoan || 0)
  const calculationNettProfit = calculationSellingPrice - calculationLoan - calculationAgentFee - calculationLegalAndStampDuty - calculationRpgt
  const rentalTotal = ['security','advance','utilities','agreement'].reduce((sum,key) => sum + Number(rental[key as keyof RentalData] || 0), 0)
  const bookingTotal = Number(rental.advance || 0) + Number(rental.agreement || 0)
  const handoverTotal = Number(rental.security || 0) + Number(rental.utilities || 0)
  const rentalTemplate = `*DEPOSIT:*

A) *2 Months Security Deposit* – _*Refundable in full / in part* at the end of the tenancy, provided there are no damages, repair costs, or other deductions due to the tenant._
B) *1 Month Advance Rental* – _The first month’s rental, paid in advance as the booking payment._
C) *½ Month Utilities Deposit* – _*Refundable in full / in part* at the end of the tenancy, provided there are no outstanding utility bills (electricity, water, etc.)._
D) *Tenancy Agreement (TA)* – _Fee for preparing and stamping the tenancy agreement at LHDN._

.................................

*PAYMENT STRUCTURE*
_This sum will be paid in *TWO installments* – once upon *BOOKING*, and once *BEFORE / DURING KEY HAND OVER*._

• Monthly rent : *${money(rental.rent)}*
• Rental period : *${rental.years} ${Number(rental.years) === 1 ? 'year' : 'years'}*

1) BOOKING : to agent
• B + D 
• ${money(rental.advance)} + ${money(rental.agreement)}
TOTAL = *${money(String(bookingTotal))}*

2) BEFORE / DURING KEY HAND OVER : to owner
• A + C 
• ${money(rental.security)} + ${money(rental.utilities)}
TOTAL = *${money(String(handoverTotal))}*

# A + B + C + D = *${money(String(rentalTotal))}*`
  const rentalComplete = rental.rent.trim() !== '' && Number(rental.rent) > 0 && rental.years.trim() !== '' && Number(rental.years) >= 1 && Number.isInteger(Number(rental.years)) && ['security','advance','utilities','agreement'].every(key => rental[key as keyof RentalData].trim() !== '' && Number(rental[key as keyof RentalData]) >= 0)
  async function copyRentalTemplate() { try { await navigator.clipboard.writeText(rentalTemplate); setCopyStatus('Copied!') } catch { setCopyStatus('Copy unavailable on this browser.') } }
  function saveExternalImageLink() {
    if (!activeListing) return
    const value = externalImageLink.trim()
    if (value) {
      try {
        const url = new URL(value)
        if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid protocol')
      } catch {
        window.alert('Please enter a valid link beginning with https:// or http://.')
        return
      }
    }
    const updated = { ...activeListing, externalImageLink: value, telegramLink: undefined }
    const next = listings.map(item => item.id === activeListing.id ? updated : item)
    try {
      localStorage.setItem(LISTINGS_KEY, JSON.stringify(next))
      setListings(next)
      setActiveListing(updated)
    } catch {
      window.alert('Unable to save the link on this device.')
    }
  }
  async function confirmDeleteListing() {
    if (!activeListing) return
    setDeleteError('')
    try {
      if (!(await verifyPassword(deletePassword, profile.passwordSalt, profile.passwordHash))) { setDeleteError('Incorrect password. Listing was not deleted.'); return }
      const next = listings.filter(item => item.id !== activeListing.id)
      localStorage.setItem(LISTINGS_KEY, JSON.stringify(next))
      setListings(next); setActiveListing(null); setShowDeleteConfirm(false); setDeletePassword(''); setCoverStatus('')
      await removeListingCover(activeListing.id)
    } catch { setDeleteError('Unable to verify or delete this Listing. Please try again.') }
  }
  async function saveExistingListingCover() {
    if (!activeListing || !coverUploadFile) return
    setCoverStatus('Saving image…')
    try {
      await saveListingCover(activeListing.id, coverUploadFile)
      setCoverUploadFile(null)
      const cover = await getListingCover(activeListing.id)
      if (cover) {
        setListingCoverUrl(current => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(cover.thumbnail) })
      }
      setCoverStatus('Listing image saved.')
    } catch (error) {
      setCoverStatus(error instanceof Error ? error.message : 'Unable to save the listing image.')
    }
  }
  async function saveListing() {
    if (!newCoverFile) { window.alert('Please add at least one property image before saving this Listing.'); return }
    const phoneIds = sections.flatMap(section => section.fields.filter(field => 'type' in field && field.type === 'tel').map(field => field.id)); const savedData = { ...data }; phoneIds.forEach(id => { if (typeof savedData[id] === 'string') savedData[id] = normalizePhoneNumber(savedData[id] as string) }); const record: Listing = { id: crypto.randomUUID?.() || String(Date.now()), savedAt: new Date().toISOString(), data: savedData, signature, externalImageLink: '' }
    try {
      await saveListingCover(record.id, newCoverFile)
      const next = [record, ...listings]
      localStorage.setItem(LISTINGS_KEY, JSON.stringify(next))
      localStorage.removeItem(DRAFT_KEY)
      setListings(next)
      setData({})
      setSignature('')
      setNewCoverFile(null)
      setActiveListing(record)
      setPage('listing')
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to save this Listing. Your inspection is still here.')
    }
  }
  return <main className="app-shell">
    <header className="topbar"><button className="brand" type="button" onClick={() => page === 'inspection' || page === 'signature' ? requestInspectionExit() : setPage('dashboard')}><span className="brand-mark">N</span><span>NuData</span></button><span className="workspace-label">PERSONAL REAL ESTATE WORKSPACE</span></header>
    {page === 'profile' ? <section className="profile-page">{recoveryMode ? <form className="profile-form" onSubmit={resetForgottenPassword}><h1>Reset Password</h1><label className="profile-row">Username<input value={recoveryUsername} onChange={e=>setRecoveryUsername(e.target.value)} required /></label><label className="profile-row">Recovery Key<input value={recoveryKeyInput} onChange={e=>setRecoveryKeyInput(e.target.value)} required /></label><label className="profile-row">New Password<input type="password" minLength={8} value={recoveryNewPassword} onChange={e=>setRecoveryNewPassword(e.target.value)} required /></label>{recoveryError&&<p className="delete-error">{recoveryError}</p>}<button className="continue-button" type="submit">Reset Password</button><button className="edit-profile-button" type="button" onClick={()=>setRecoveryMode(false)}>Back</button></form> : <>
      <div className="page-heading"><div className="eyebrow">GETTING STARTED</div><h1>Personal Information</h1><p>Enter your details to set up your NuData workspace.</p></div>
      <form className="profile-form" onSubmit={saveAndContinue}><div className="profile-grid" aria-label="Personal information fields">
        {([{id:'name',label:'Name',placeholder:'Your full name',type:'text'},{id:'renNumber',label:'REN Number',placeholder:'Your REN number',type:'text'},{id:'agency',label:'Agency',placeholder:'Agency name',type:'text'},{id:'contact',label:'Contact',placeholder:'Phone number',type:'tel'},{id:'otherContact',label:'Other Contact',placeholder:'Phone number (optional)',type:'tel'},{id:'username',label:'Username',placeholder:'Create a username',type:'text'}] as const).map((f,i)=><label className="profile-row" htmlFor={'profile-'+f.id} key={f.id}><span className="row-number">{String(i+1).padStart(2,'0')}</span><span className="field-name">{f.label} {([0,1,2,3,5].includes(i)) && <span className="required">*</span>}</span>{f.type==='tel' ? <PhoneField id={'profile-'+f.id} wrapperClassName="profile-phone-input" value={String(profile[f.id] || '')} onChange={value=>updateField(f.id, value)} className="" /> : <input id={'profile-'+f.id} type={f.type} autoComplete={f.id==='username'?'username':'off'} value={profile[f.id]} onChange={e=>updateField(f.id,e.target.value)} placeholder={f.placeholder} required={[0,1,2,3,5].includes(i)}/>}</label>)}
        <label className="profile-row" htmlFor="profile-password"><span className="row-number">07</span><span className="field-name">{profile.passwordHash ? 'New Password' : 'Password'} <span className="required">*</span></span><input id="profile-password" type="password" autoComplete="new-password" value={passwordInput} onChange={e=>setPasswordInput(e.target.value)} placeholder={profile.passwordHash ? 'Leave blank to keep current password' : 'At least 8 characters'} required={!profile.passwordHash} minLength={8}/></label>
        {profile.passwordHash&&passwordInput&&<label className="profile-row"><span className="row-number" aria-hidden="true"></span><span className="field-name">Current Password</span><input type="password" autoComplete="current-password" value={currentPasswordInput} onChange={e=>setCurrentPasswordInput(e.target.value)} required/></label>}
        <p className="profile-security-note">Changing your password requires your current password. If forgotten, use your Recovery Key.</p>
      </div><div className="form-bottom"><span className="required-note"><span className="required">*</span> Required fields</span><button className="continue-button" type="submit" disabled={!requiredComplete}>Continue <span>→</span></button></div></form><button type="button" className="back-link" onClick={()=>{setRecoveryUsername(profile.username);setRecoveryMode(true)}}>Forgot password?</button>
    </>}
    </section> : page === 'dashboard' ? <section className="dashboard-page">
      <div className="dashboard-heading"><div className="eyebrow">YOUR WORKSPACE</div><h1>Dashboard</h1><p>Welcome, {profile.name.split(' ')[0]}.</p></div>
      <div className="dashboard-tools">{tools.map((tool,index)=><button className="tool-card" key={tool} type="button" onClick={()=>tool==='Inspection'?setPage('inspection'):tool==='Listing'?setPage('listing'):tool==='Payment Structure'?setPage('paymentStructure'):undefined}><span className="tool-number">{String(index+1).padStart(2,'0')}</span>{tool==='Listing'&&<span className="tool-count">{listings.length} saved</span>}<span className="tool-name">{tool}</span></button>)}</div>
      <div className="dashboard-account"><div className="profile-summary"><div><span className="summary-label">REN NUMBER</span><strong>{profile.renNumber}</strong></div><div><span className="summary-label">AGENCY</span><strong>{profile.agency}</strong></div></div><button className="edit-profile-button" type="button" onClick={()=>setPage('profile')}>Edit personal information</button></div>
    </section> : page === 'paymentStructure' ? <section className="workspace-page payment-structure-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('dashboard')}>← Dashboard</button><div className="eyebrow">PROPERTY WORKSPACE</div><h1>Payment Structure</h1><p>Select a payment structure category.</p></div>
      <div className="payment-structure-options">
        {['Rental','Subsale','Project'].map((option,index)=><button className="payment-structure-option" type="button" key={option} onClick={()=>option==='Rental'?setPage('rental'):undefined}><span className="tool-number">{String(index+1).padStart(2,'0')}</span><strong>{option}</strong></button>)}
      </div>
    </section> : page === 'rental' ? <section className="workspace-page rental-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('paymentStructure')}>← Payment Structure</button><div className="eyebrow">PAYMENT STRUCTURE</div><h1>Rental</h1><p>Enter the rental details to generate a ready-to-share payment summary.</p></div>
      <div className="rental-card">
        <div className="rental-fields">
          <label className="rental-field"><span>Monthly Rental</span><div className="currency-input"><span>RM</span><input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={rental.rent} onChange={e=>{const value=e.target.value;const amount=Number(value||0);setRental(v=>({...v,rent:value,security:value.trim()===''?'':(amount*2).toFixed(2),advance:value.trim()===''?'':amount.toFixed(2),utilities:value.trim()===''?'':(amount/2).toFixed(2)}))}}/></div></label>
          <label className="rental-field"><span>Tenancy Period (Years)</span><input type="number" min="1" step="1" inputMode="numeric" value={rental.years} onChange={e=>setRental(v=>({...v,years:e.target.value}))}/><small>Minimum contract period: 1 year</small></label>
        </div>
        <div className="section-heading"><h2>Deposit Breakdown</h2></div>
        <div className="rental-fields">
          {([{key:'security',label:'1. Security Deposit'},{key:'advance',label:'2. Advance Rental'},{key:'utilities',label:'3. Utilities Deposit'},{key:'agreement',label:'4. Tenancy Agreement'}] as const).map(item=><label className="rental-field" key={item.key}><span>{item.label}</span><div className="currency-input"><span>RM</span><input type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={rental[item.key]} onChange={e=>setRental(v=>({...v,[item.key]:e.target.value}))}/></div></label>)}
        </div>
        <div className="rental-total"><span>Total Initial Payment</span><strong>{money(String(rentalTotal))}</strong></div>
      </div>
      <div className="rental-message-box">
        <div className="section-heading"><h2>FOR TENANT</h2><span className="template-live">LIVE PREVIEW</span></div>
        {rentalComplete ? <pre>{rentalTemplate}</pre> : <p className="template-hint">Fill in the rental amount and all four deposit amounts to generate the tenant message. Enter RM 0.00 if a deposit does not apply.</p>}
        <div className="rental-copy-row"><button className="continue-button" type="button" disabled={!rentalComplete} onClick={copyRentalTemplate}>Copy for Tenant <span>⧉</span></button>{copyStatus&&<span className="copy-status" role="status">{copyStatus}</span>}</div>
      </div>
      <div className="rental-message-box rental-vendor-box">
        <div className="section-heading"><h2>FOR VENDOR</h2><span className="template-pending">TEMPLATE PENDING</span></div>
        <p className="template-hint">Vendor message template will be added when you provide the wording.</p>
        <button className="continue-button" type="button" disabled>Copy for Vendor <span>⧉</span></button>
      </div>
    </section> : page === 'inspection' ? <section className="workspace-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={requestInspectionExit}>← Dashboard</button><div className="eyebrow">PROPERTY WORKSPACE</div><h1>Inspection</h1><p>Fill in the property details below. Your progress is saved on this device.</p></div>
      <form onSubmit={e=>{e.preventDefault();setPage('signature')}} className="inspection-form">
        {sections.map((section,index)=><section className="inspection-section" key={section.title}><div className="section-heading"><span className="section-index">{String(index+1).padStart(2,'0')}</span><h2>{section.title}</h2></div>{section.title === 'Calculation' ? <div className="calculation-layout">
          <div className={'calculation-subsection '+(calculationRate === 0 ? 'calculation-disabled' : '')}>
            <div className="calculation-subheading"><h3>Subsection A · RPGT Calculator</h3><span>{calculationRate === 0 ? 'Not applicable' : calculationRate === null ? 'Estimate pending details' : 'Estimated rate: '+calculationRate+'%'}</span></div>
            <div className="calculation-fields">
              <label className="inspection-field"><span className="inspection-label">SPA Selling Price (RM)</span><input className="field-input" type="number" min="0" value={data.calcSellingPrice || ''} onChange={e=>updateData('calcSellingPrice',e.target.value)} placeholder="0.00" disabled={calculationRate === 0}/></label>
              <label className="inspection-field"><span className="inspection-label">SPA Purchase Price (RM)</span><input className="field-input" type="number" min="0" value={data.calcPurchasePrice || ''} onChange={e=>updateData('calcPurchasePrice',e.target.value)} placeholder="0.00" disabled={calculationRate === 0}/></label>
              <div className="calculation-line"><span>Agent Fee ({Number.isFinite(calculationAgentFeeRate) ? calculationAgentFeeRate : 0}% of selected price)</span><strong>{formatRM(calculationAgentFee)}</strong></div>
              <div className="calculation-line"><span>Legal Fee + Stamp Duty</span><strong>{formatRM(calculationLegalAndStampDuty)}</strong></div>
              <div className="calculation-line"><span>Estimated Gain</span><strong>{formatRM(calculationGain)}</strong></div>
              <div className="calculation-line calculation-result"><span>Estimated RPGT Cost</span><strong>{calculationRate === null ? 'Complete Purchase Date & Vendor Category' : formatRM(calculationRpgt)}</strong></div>
            </div>
            {calculationRate === null && <p className="calculation-note">Enter Purchase Date and Vendor Category in the earlier sections. The current Inspection Date is used as the provisional disposal date.</p>}
            {calculationRate === 0 && <p className="calculation-note">Based on the selected category and estimated holding period, no RPGT is estimated. The RPGT calculation is disabled; Nett Profit remains available below.</p>}
          </div>
          <div className="calculation-subsection">
            <div className="calculation-subheading"><h3>Subsection B · Nett Profit</h3></div>
            <div className="calculation-fields">
              <div className="calculation-line"><span>SPA Selling Price</span><strong>{formatRM(calculationSellingPrice)}</strong></div>
              <div className="calculation-line"><span>Outstanding Loan (from Property Details)</span><strong>{formatRM(calculationLoan)}</strong></div>
              <div className="calculation-line"><span>Agent Fee Basis</span><strong>{agentFeePriceSource === 'lastPrice' ? 'Last Price' : 'Asking Price'} · {formatRM(calculationAgentFeeBase)}</strong></div>
              <div className="calculation-fields">
                <div className="inspection-field"><span className="inspection-label">Calculate Agent Fee From</span><div className="choice-list">
                  <label className="choice"><input type="radio" name="agentFeePriceSource" checked={agentFeePriceSource === 'askingPrice'} onChange={() => updateData('agentFeePriceSource', 'askingPrice')} /><span>Asking Price</span></label>
                  <label className="choice"><input type="radio" name="agentFeePriceSource" checked={agentFeePriceSource === 'lastPrice'} onChange={() => updateData('agentFeePriceSource', 'lastPrice')} /><span>Last Price</span></label>
                </div></div>

              </div>
              <div className="calculation-line"><span>Agent Fee ({Number.isFinite(calculationAgentFeeRate) ? calculationAgentFeeRate : 0}%)</span><strong>{formatRM(calculationAgentFee)}</strong></div>
              <label className="inspection-field"><span className="inspection-label">Legal Fee + Stamp Duty (RM)</span><input className="field-input" type="number" min="0" value={data.calcLegalAndStampDuty ?? (data.calcLegalFee || data.calcStampDuty ? String(Number(data.calcLegalFee || 0) + Number(data.calcStampDuty || 0)) : '')} onChange={e=>updateData('calcLegalAndStampDuty',e.target.value)} placeholder="Enter combined amount"/></label>
              <div className={'calculation-line '+(calculationRate === 0 ? 'calculation-excluded' : '')}><span>RPGT Cost {calculationRate === 0 ? '(Not applicable)' : ''}</span><strong>{calculationRate === null ? 'Pending estimate' : formatRM(calculationRpgt)}</strong></div>
              <div className="calculation-line calculation-result"><span>{calculationRate === null ? "Nett Profit (RPGT pending)" : "Nett Profit"}</span><strong>{formatRM(calculationNettProfit)}</strong></div>
            </div>
          </div>
        </div> : <div className="inspection-fields">{section.fields.filter(field => field.id !== 'leaseEnd' || data.tenure === 'LeaseHold').map(field=>{const fieldConfig = 'type' in field && field.type === 'multiCustom' ? {...field, customOptions: Array.isArray(data[`${field.id}CustomOptions`]) ? data[`${field.id}CustomOptions`] : [], onAddCustom: (v: string) => updateData(`${field.id}CustomOptions`, [...(Array.isArray(data[`${field.id}CustomOptions`]) ? data[`${field.id}CustomOptions`] as string[] : []), v])} : 'type' in field && (field.type === 'choiceOther' || field.type === 'multiOther') && 'otherId' in field ? {...field, otherValue: data[field.otherId] || '', onOtherChange: (v: string) => updateData(field.otherId, v)} : field; const fullWidthFields = ['position','propertyType','renovation','renovationType','defects','sellingPoints','facilityOptions']; const arrearsDependencies: Record<string,string> = {utilitiesAmount:'utilitiesArrears',assessmentAmount:'assessmentArrears',quitRentAmount:'quitRentArrears',maintenanceArrearsAmount:'maintenanceArrears'}; const isWide = ('type' in field && field.type === 'textarea') || fullWidthFields.includes(field.id); const isDisabled = Boolean(arrearsDependencies[field.id] && data[arrearsDependencies[field.id]] === 'No'); return <div className={'inspection-field '+(isWide?'wide-field':'')} key={field.id}><label className="inspection-label">{field.label}</label><Field field={fieldConfig} value={data[field.id] ?? ('type' in field && (field.type==='multi' || field.type==='multiOther')?[]:'')} onChange={v=>updateData(field.id,v)} disabled={isDisabled}/></div>})}</div>}</section>)}
        <div className="inspection-actions"><button className="edit-profile-button" type="button" onClick={requestInspectionExit}>Back to dashboard</button><button className="continue-button" type="submit">Proceed to signature <span>→</span></button></div>
      </form>
    </section> : page === 'signature' ? <section className="workspace-page signature-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('inspection')}>← Back to Inspection</button><div className="eyebrow">OWNER VALIDATION</div><h1>Signature</h1><p>Owner signature is optional. You can save this listing without a signature.</p></div>
      <div className="signature-card">
        <div className="listing-cover-upload">
          <div className="signature-title">Property Image <span className="required">*</span></div>
          <p>Add at least one image to represent this Listing. NuData keeps only a small preview thumbnail; your original photo is not stored.</p>
          {newCoverPreview && <img className="listing-cover-preview" src={newCoverPreview} alt="Property image preview"/>}
          <label className="cover-file-button"> {newCoverFile ? 'Change Property Image' : 'Choose Property Image'}
            <input type="file" accept="image/*" onChange={event=>setNewCoverFile(event.target.files?.[0] || null)}/>
          </label>
          {newCoverFile && <span className="cover-file-name">{newCoverFile.name}</span>}
        </div>
        <div className="signature-title">Agreed by Vendor</div><p>Digital signature for owner validation</p><SignaturePad onChange={setSignature}/>
        <div className="signature-actions"><button className="edit-profile-button" type="button" onClick={()=>setPage('inspection')}>Back</button><button className="continue-button" type="button" onClick={saveListing} disabled={!newCoverFile}>Save Listing <span>✓</span></button></div>
      </div>
    </section> : <section className="workspace-page listing-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('dashboard')}>← Dashboard</button><div className="eyebrow">YOUR RECORDS</div><h1>Listing</h1><p>{listings.length} saved {listings.length===1?'listing':'listings'}.</p></div>
      {activeListing && <div className="saved-confirmation"><strong>Listing saved successfully.</strong><span>{String(propertyAddress(activeListing.data) || activeListing.data.address || activeListing.data.vendorName || 'New property listing')}</span></div>}
      {listings.length===0 ? <div className="empty-listings"><strong>No listings yet</strong><p>Complete an Inspection and save it to see the record here.</p><button className="continue-button" type="button" onClick={()=>{setData(readDraft());setPage('inspection')}}>Start Inspection <span>→</span></button></div> : <>
        <section className="listing-filters" aria-label="Filter listings">
          <div className="listing-filter-heading"><h2>Filter Listings</h2><button type="button" className="listing-filter-reset" onClick={()=>{setListingMinPrice('');setListingMaxPrice('');setListingTenureFilter('');setListingTypeFilter('');setListingAreaFilter('')}}>Clear filters</button></div>
          <div className="listing-filter-grid">
            <label className="listing-filter-field"><span>Minimum Price (RM)</span><input type="number" min="0" inputMode="numeric" placeholder="Any" value={listingMinPrice} onChange={e=>setListingMinPrice(e.target.value)}/></label>
            <label className="listing-filter-field"><span>Maximum Price (RM)</span><input type="number" min="0" inputMode="numeric" placeholder="Any" value={listingMaxPrice} onChange={e=>setListingMaxPrice(e.target.value)}/></label>
            <label className="listing-filter-field"><span>Tenure</span><select value={listingTenureFilter} onChange={e=>setListingTenureFilter(e.target.value)}><option value="">All tenures</option>{Array.from(new Set(listings.map(item=>String(item.data.tenure||'').trim()).filter(Boolean))).sort().map(value=><option key={value} value={value}>{value}</option>)}</select></label>
            <label className="listing-filter-field"><span>Type</span><select value={listingTypeFilter} onChange={e=>setListingTypeFilter(e.target.value)}><option value="">All types</option>{Array.from(new Set(listings.map(item=>String(item.data.propertyType||'').trim()).filter(Boolean))).sort().map(value=><option key={value} value={value}>{value}</option>)}</select></label>
            <label className="listing-filter-field listing-filter-area"><span>Area / Property</span><input type="search" placeholder="Property, city, district or state" value={listingAreaFilter} onChange={e=>setListingAreaFilter(e.target.value)}/></label>
          </div>
        </section>
        {(()=>{const min=listingMinPrice.trim()===''?null:Number(listingMinPrice);const max=listingMaxPrice.trim()===''?null:Number(listingMaxPrice);const term=listingAreaFilter.trim().toLocaleLowerCase();const filtered=listings.filter(item=>{const raw=String(item.data.askingPrice||item.data.lastPrice||item.data.marketValue||'').trim();const price=raw===''?null:Number(raw);const area=[item.data.propertyName,item.data.streetName,item.data.city,item.data.district,item.data.state,propertyAddress(item.data)].map(value=>String(value||'')).join(' ').toLocaleLowerCase();return (min===null||(price!==null&&price>=min))&&(max===null||(price!==null&&price<=max))&&(!listingTenureFilter||String(item.data.tenure||'')===listingTenureFilter)&&(!listingTypeFilter||String(item.data.propertyType||'')===listingTypeFilter)&&(!term||area.includes(term))}) ;return <><p className="listing-filter-count">Showing {filtered.length} of {listings.length} listings</p>{filtered.length ? <div className="listing-records">{filtered.map((item,i)=><ListingCard key={item.id} item={item} index={i} total={filtered.length} onOpen={()=>setActiveListing(item)}/>)}</div> : <div className="empty-listings listing-no-results"><strong>No matching listings</strong><p>Try changing or clearing your filters.</p></div>}</>})()}
      </>}
      {activeListing && <div className="listing-detail">
        <div className="section-heading"><h2>Listing Details</h2><div className="listing-detail-actions"><button type="button" className="discard-button" onClick={()=>{setDeletePassword('');setDeleteError('');setShowDeleteConfirm(true)}}>Delete Listing</button><button type="button" className="back-link" onClick={()=>setActiveListing(null)}>Close</button></div></div>
        <div className="detail-grid">{Object.entries(activeListing.data).filter(([,v])=>Array.isArray(v)?v.length>0:Boolean(v)).map(([key,value])=><div className="detail-item" key={key}><span>{key.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase())}</span><strong>{Array.isArray(value)?value.join(', '):value}</strong></div>)}</div>
        {activeListing.signature&&<div className="detail-signature"><span>Vendor Signature</span><img src={activeListing.signature} alt="Vendor digital signature"/></div>}
        <section className="listing-cover-section" aria-label="Property image">
          <div className="section-heading"><div><h2>Property Image</h2><p className="listing-cover-hint">A small preview is stored in NuData. The original image remains in your chosen storage.</p></div></div>
          {listingCoverUrl && <img className="listing-cover-preview listing-cover-saved" src={listingCoverUrl} alt="Property cover"/>}
          {coverUploadPreview && <img className="listing-cover-preview" src={coverUploadPreview} alt="New property image preview"/>}
          <label className="cover-file-button">{coverUploadFile ? 'Change Property Image' : listingCoverUrl ? 'Replace Property Image' : 'Add Property Image'}
            <input type="file" accept="image/*" onChange={event=>{setCoverUploadFile(event.target.files?.[0] || null);setCoverStatus('')}}/>
          </label>
          {coverUploadFile && <button type="button" className="continue-button" onClick={saveExistingListingCover}>Save Image</button>}
          {coverStatus && <p className="cover-status" role="status">{coverStatus}</p>}
        </section>
        <section className="external-link-section" aria-label="External image storage link">
          <div className="section-heading"><div><h2>External Image Link</h2><p className="external-link-hint">Paste a Telegram, Google Drive or other storage link. Tap Open Link to go straight to it.</p></div></div>
          <label className="external-link-label" htmlFor="listing-external-image-link">Image storage link</label>
          <input id="listing-external-image-link" className="field-input external-link-input" type="url" inputMode="url" autoComplete="url" placeholder="Paste your image folder link here" value={externalImageLink} onChange={event=>setExternalImageLink(event.target.value)}/>
          <div className="external-link-actions">
            <button type="button" className="continue-button" onClick={saveExternalImageLink}>Save Link <span>✓</span></button>
            {(activeListing.externalImageLink || activeListing.telegramLink) && <a className="edit-profile-button external-open-link" href={activeListing.externalImageLink || activeListing.telegramLink} target="_blank" rel="noopener noreferrer">Open Link <span>↗</span></a>}
          </div>
        </section>
      </div>}
      <div className="inspection-actions"><button className="continue-button" type="button" onClick={()=>{setData(readDraft());setPage('inspection')}}>New Inspection <span>+</span></button></div>
    </section>}
    {showDeleteConfirm && <div className="modal-backdrop" role="presentation"><section className="inspection-exit-modal" role="dialog" aria-modal="true" aria-labelledby="delete-listing-title"><h2 id="delete-listing-title">Delete Listing?</h2><p>This permanently removes this Listing and its saved thumbnail from this device. Enter your Profile password to confirm.</p><label className="delete-password-field"><span>Password</span><input type="password" autoComplete="current-password" value={deletePassword} onChange={event=>{setDeletePassword(event.target.value);setDeleteError('')}} onKeyDown={event=>{if(event.key==='Enter') void confirmDeleteListing()}}/></label>{deleteError && <p className="delete-error" role="alert">{deleteError}</p>}<div className="inspection-exit-actions"><button type="button" className="edit-profile-button" onClick={()=>setShowDeleteConfirm(false)}>Cancel</button><button type="button" className="discard-button" disabled={!deletePassword} onClick={()=>void confirmDeleteListing()}>Delete Listing</button></div></section></div>}
    {recoveryKeyDisplay && <div className="modal-backdrop"><section className="inspection-exit-modal recovery-key-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-key-title"><h2 id="recovery-key-title">Save Your Recovery Key</h2><p>This key is shown only once. Copy it and store it safely. It is required to reset a forgotten password.</p><strong className="recovery-key-value">{recoveryKeyDisplay}</strong><button type="button" className="continue-button recovery-copy-button" onClick={()=>{navigator.clipboard?.writeText(recoveryKeyDisplay).then(()=>setRecoveryCopied(true)).catch(()=>setRecoveryCopied(false))}}>{recoveryCopied?'Copied ✓':'COPY RECOVERY KEY'}</button>{!recoveryCopied && <p className="recovery-copy-hint">Copy the key before continuing. Keep this screen open until it is safely stored.</p>}<div className="inspection-exit-actions"><button type="button" className="continue-button" disabled={!recoveryCopied} onClick={finishRecoveryKeyNotice}>I’ve Saved It</button></div></section></div>}
    {showInspectionExit && <div className="modal-backdrop" role="presentation"><section className="inspection-exit-modal" role="dialog" aria-modal="true" aria-labelledby="inspection-exit-title"><h2 id="inspection-exit-title">Leave Inspection?</h2><p>Your inspection has entered information. Would you like to save it as a draft before leaving?</p><div className="inspection-exit-actions"><button type="button" className="edit-profile-button" onClick={()=>setShowInspectionExit(false)}>Stay</button><button type="button" className="discard-button" onClick={discardInspectionAndExit}>Don’t Save</button><button type="button" className="continue-button" onClick={saveInspectionDraftAndExit}>Save Draft</button></div></section></div>}
    <footer className="footer"><span>NuData</span><span>Version 0.1.0</span></footer>
    {needRefresh&&<aside className="update-notice" role="status"><span>A new NuData version is ready.</span><button onClick={()=>updateServiceWorker?.()}>Update now</button></aside>}
  </main>
}

import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type ChangeEvent } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { addListingImages, getListingImages, deleteListingImage, type StoredPropertyImage } from './gallery'

type Profile = { name: string; renNumber: string; agency: string; contact: string; otherContact: string }
type InspectionData = Record<string, string | string[]>
type Listing = { id: string; savedAt: string; data: InspectionData; signature: string }
const emptyProfile: Profile = { name: '', renNumber: '', agency: '', contact: '', otherContact: '' }
const PROFILE_KEY = 'nudata.profile.v1'
const LISTINGS_KEY = 'nudata.listings.v1'
const DRAFT_KEY = 'nudata.inspection.draft.v1'
const tools = ['Listing', 'Inspection', 'Calculator', 'Marketing', 'Payment Structure', 'TBC (To Be Continued)']
const emptyRental = { rent: '', years: '1', security: '', advance: '', utilities: '', agreement: '' }
type RentalData = typeof emptyRental
function money(value: string) { const amount = Number(value || 0); return `RM ${amount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
const sections = [
  { title: 'Inspection Information', fields: [
    { id: 'inspectionDate', label: 'Date', type: 'date' }, { id: 'caseNo', label: 'Case No', placeholder: 'Enter case number' },
    { id: 'vendorName', label: "Vendor’s Name", placeholder: 'Enter vendor name' }, { id: 'personalContact', label: 'Contact (Personal)', placeholder: '+60', type: 'tel' },
    { id: 'companyContact', label: 'Contact (Company)', placeholder: '+60', type: 'tel' }, { id: 'ic', label: 'Identification Card (IC)', placeholder: 'Enter IC number' }
  ]},
  { title: 'Property Identification', fields: [
    { id: 'address', label: 'Property Address', placeholder: 'Full property address', type: 'textarea' },
    { id: 'latitude', label: 'Latitude (DD)', placeholder: 'e.g. 3.1390', type: 'number' }, { id: 'longitude', label: 'Longitude (DD)', placeholder: 'e.g. 101.6869', type: 'number' },
    { id: 'position', label: 'Position', type: 'choice', options: ['Corner', 'Intermediate', 'End'] },
    { id: 'propertyType', label: 'Property Type', type: 'choice', options: ['Apartment','Condominium','Serviced Apartment','Flat','Townhouse','Terrace House','Semi-Detached House','Bungalow','Cluster House','Link House','Villa','Mansion','Commercial Lot','Shoplot','Office','Factory','Warehouse','Residential Land','Industrial Land','Agricultural Land','Development Land'] },
    { id: 'orientation', label: 'Orientation', type: 'compass' }
  ]},
  { title: 'Legal & Ownership', fields: [
    { id: 'vendorCategory', label: 'Vendor Category', type: 'choice', options: ['Malaysian Citizen / PR Individual','Malaysian Company','Non-Citizen / Non-PR Individual / Foreign Company'] },
    { id: 'tenure', label: 'Tenure', type: 'choice', options: ['Freehold','LeaseHold'] }, { id: 'leaseEnd', label: 'Leasehold End', placeholder: 'Year / date' },
    { id: 'title', label: 'Title', type: 'choice', options: ['Individual','Strata','Master (D.O.A)'] },
    { id: 'lot', label: 'Lot', type: 'choice', options: ['Bumi','Non Bumi','Malay Reserved'] }, { id: 'titleReady', label: 'Title Ready?', type: 'choice', options: ['No','Yes'] },
    { id: 'furnishing', label: 'Furnishing', type: 'choice', options: ['Basic','Partial','Fully'] },
    { id: 'underFinancing', label: 'Under Financing?', type: 'choice', options: ['Encumbered','Unencumbered'] },
    { id: 'underRefinance', label: 'Under Refinance?', type: 'choice', options: ['No','Yes'] },
    { id: 'redemption', label: 'Redemption Statement?', type: 'choice', options: ['No','Yes'] },
    { id: 'discharge', label: 'Discharge of Charge?', type: 'choice', options: ['No','Yes'] },
    { id: 'caveat', label: 'Caveat?', type: 'choice', options: ['No','Private','Registrar'] }, { id: 'bank', label: 'Bank', placeholder: 'Bank name' },
    { id: 'tenancyStatus', label: 'Tenancy Status?', type: 'choice', options: ['Vacant','Rented','Own Stay'] }, { id: 'ownLawyer', label: 'Own Lawyer?', type: 'choice', options: ['No','Yes'] }
  ]},
  { title: 'Property Details & Valuation', fields: [
    { id: 'landArea', label: 'Land Area (sqft)', type: 'number', placeholder: '0' }, { id: 'builtUp', label: 'Built-up Size (sqft)', type: 'number', placeholder: '0' },
    { id: 'purchaseDate', label: 'Purchase Date', type: 'date' }, { id: 'marketValue', label: 'Market Value (RM)', type: 'number', placeholder: '0.00' },
    { id: 'askingPrice', label: 'Asking Price (RM)', type: 'number', placeholder: '0.00' }, { id: 'lastPrice', label: 'Last Price (RM)', type: 'number', placeholder: '0.00' },
    { id: 'maintenanceFee', label: 'Maintenance Fee (RM / Month)', type: 'number', placeholder: '0.00' }, { id: 'sinkingFund', label: 'Sinking Fund Fee (RM / Month)', type: 'number', placeholder: '0.00' },
    { id: 'outstandingLoan', label: 'Outstanding Loan (RM)', type: 'number', placeholder: '0.00' }, { id: 'nettNeeded', label: 'Nett Needed', type: 'choice', options: ['Max','RM'] },
    { id: 'nettNeededAmount', label: 'Nett Needed Amount (RM)', type: 'number', placeholder: '0.00' }
  ]},
  { title: 'Financing, Legal & Arrears', fields: [
    { id: 'utilitiesArrears', label: 'Utilities Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'utilitiesAmount', label: 'Utilities Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'assessmentArrears', label: 'Assessment Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'assessmentAmount', label: 'Assessment Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'quitRentArrears', label: 'Quit Rent Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'quitRentAmount', label: 'Quit Rent Arrears (RM)', type: 'number', placeholder: '0.00' },
    { id: 'maintenanceArrears', label: 'Maintenance Fee Arrears?', type: 'choice', options: ['No','Yes'] }, { id: 'maintenanceArrearsAmount', label: 'Maintenance Fee Arrears (RM)', type: 'number', placeholder: '0.00' }
  ]},
  { title: 'Condition & Renovation', fields: [
    { id: 'renovation', label: 'Renovation', type: 'choice', options: ['No','Extension','Major Work','Legal Document (CF)'] },
    { id: 'renovationType', label: 'Type of Renovation', type: 'multi', options: ['Structure','Electrical','Plumbing','Waterproofing','Floor / Wall / Ceiling','Doors / Windows','Kitchen','Fixtures','New Paint'] },
    { id: 'renovationNotes', label: 'Other Renovation Notes', type: 'textarea', placeholder: 'Additional renovation details' },
    { id: 'defects', label: 'Defects', type: 'multi', options: ['Structural Defects','Roof Leakage / Waterproofing','Major Plumbing / Concealed Leakage','Electrical Defects','Termite Infestation','Serious Mould / Dampness','Sewerage / Drainage Defects'] },
    { id: 'defectNotes', label: 'Other Defect Notes', type: 'textarea', placeholder: 'Additional defect details' }
  ]},
  { title: 'Selling Points', fields: [
    { id: 'sellingPoints', label: 'Selling Points', type: 'multi', options: ['Rental Demand','Low Maintenance Fee','Gated & Guarded','Active Community','Near Highway Access','Near Public Transport','Extra Land','Facing Open','Corner Lot','Fully Furnished','New Development Township','Matured Township'] },
    { id: 'otherSellingPoints', label: 'Other Selling Points', type: 'textarea', placeholder: 'Other advantages' }
  ]},
  { title: 'Selling Arrangement', fields: [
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
function Field({ field, value, onChange }: { field: any; value: string | string[]; onChange: (v: string | string[]) => void }) {
  if (field.type === 'choice') return <div className="choice-list">{field.options.map((option: string) => <label className="choice" key={option}><input type="radio" name={field.id} checked={value === option} onChange={() => onChange(option)} /><span>{option}</span></label>)}</div>
  if (field.type === 'multi') return <div className="choice-list">{field.options.map((option: string) => <label className="choice" key={option}><input type="checkbox" checked={Array.isArray(value) && value.includes(option)} onChange={e => onChange(e.target.checked ? [...(Array.isArray(value) ? value : []), option] : (Array.isArray(value) ? value : []).filter(x => x !== option))} /><span>{option}</span></label>)}</div>
  if (field.type === 'compass') return <CompassField value={value} onChange={v => onChange(v)} />
  if (field.type === 'textarea') return <textarea className="field-input field-textarea" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} placeholder={field.placeholder || ''} />
  if (field.type === 'date') return <label className="date-field"><span className={value ? 'date-field-value' : 'date-field-placeholder'}>{typeof value === 'string' && value ? new Date(value + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'DD / MM / YYYY'}</span><input className="field-input date-field-native" type="date" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} aria-label={field.label} /></label>
  return <input className="field-input" type={field.type === 'number' ? 'number' : field.type === 'tel' ? 'tel' : 'text'} value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)} placeholder={field.placeholder || ''} />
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
  const [page, setPage] = useState<'profile' | 'dashboard' | 'inspection' | 'signature' | 'listing' | 'paymentStructure' | 'rental'>(() => {
    const p = readProfile(); return p.name.trim() && p.renNumber.trim() && p.agency.trim() && p.contact.trim() ? 'dashboard' : 'profile'
  })
  const [data, setData] = useState<InspectionData>(readDraft)
  const [signature, setSignature] = useState('')
  const [listings, setListings] = useState<Listing[]>(readListings)
  const [activeListing, setActiveListing] = useState<Listing | null>(null)
  const [galleryImages, setGalleryImages] = useState<Array<StoredPropertyImage & { previewUrl: string }>>([])
  const [galleryLoading, setGalleryLoading] = useState(false)
  const [galleryBusy, setGalleryBusy] = useState(false)
  const [galleryError, setGalleryError] = useState('')
  const [galleryNotice, setGalleryNotice] = useState('')
  const [selectedImageIds, setSelectedImageIds] = useState<string[]>([])
  const galleryObjectUrls = useRef<string[]>([])
  const [rental, setRental] = useState<RentalData>(emptyRental)
  const [copyStatus, setCopyStatus] = useState('')
  const [showInspectionExit, setShowInspectionExit] = useState(false)
  useEffect(() => { const updateSW = registerSW({ immediate: true, onNeedRefresh() { setNeedRefresh(true) } }); setUpdateServiceWorker(() => updateSW) }, [])

  useEffect(() => {
    let cancelled = false
    if (!activeListing) {
      galleryObjectUrls.current.forEach(url => URL.revokeObjectURL(url))
      galleryObjectUrls.current = []
      setGalleryImages([])
      setSelectedImageIds([])
      setGalleryError('')
      setGalleryNotice('')
      setGalleryLoading(false)
      return
    }
    setGalleryLoading(true)
    setGalleryError('')
    setGalleryNotice('')
    setSelectedImageIds([])
    getListingImages(activeListing.id).then(records => {
      if (cancelled) return
      const urls: string[] = []
      const views = records.map(record => {
        const previewUrl = URL.createObjectURL(record.thumbnail || record.blob)
        urls.push(previewUrl)
        return { ...record, previewUrl }
      })
      galleryObjectUrls.current = urls
      setGalleryImages(views)
    }).catch(error => {
      if (!cancelled) setGalleryError(error instanceof Error ? error.message : 'Unable to load this gallery.')
    }).finally(() => { if (!cancelled) setGalleryLoading(false) })
    return () => {
      cancelled = true
      galleryObjectUrls.current.forEach(url => URL.revokeObjectURL(url))
      galleryObjectUrls.current = []
    }
  }, [activeListing?.id])
  const hasInspectionData = Object.values(data).some(value => Array.isArray(value) ? value.length > 0 : String(value).trim() !== '')
  function requestInspectionExit() { if (hasInspectionData) setShowInspectionExit(true); else setPage('dashboard') }
  function saveInspectionDraftAndExit() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); setShowInspectionExit(false); setPage('dashboard') } catch { /* keep the form open if storage is unavailable */ } }
  function discardInspectionAndExit() { localStorage.removeItem(DRAFT_KEY); setData({}); setSignature(''); setShowInspectionExit(false); setPage('dashboard') }
  const requiredComplete = useMemo(() => Boolean(profile.name.trim() && profile.renNumber.trim() && profile.agency.trim() && profile.contact.trim()), [profile])
  function updateField(field: keyof Profile, value: string) { setProfile(current => ({ ...current, [field]: value })) }
  function saveAndContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!requiredComplete) return
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); setPage('dashboard') } catch { /* keep form open */ }
  }
  function updateData(id: string, value: string | string[]) { setData(current => ({ ...current, [id]: value })) }
  const today = new Date()
  const localToday = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-')
  const calculationDisposalDate = String(data.inspectionDate || localToday)
  const calculationRate = estimateRpgtRate(String(data.vendorCategory || ''), String(data.purchaseDate || ''), calculationDisposalDate)
  const calculationSellingPrice = Number(data.calcSellingPrice || 0)
  const calculationPurchasePrice = Number(data.calcPurchasePrice || 0)
  const agentFeePriceSource = String(data.agentFeePriceSource || 'askingPrice')
  const calculationAgentFeeBase = Number(data[agentFeePriceSource === 'lastPrice' ? 'lastPrice' : 'askingPrice'] || 0)
  const calculationAgentFeeRate = Number(data.agentFeeRate ?? '3.24')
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
  // Gallery files stay in IndexedDB; only temporary preview URLs live in component memory.
  async function refreshListingGallery(listingId: string) {
    const records = await getListingImages(listingId)
    galleryObjectUrls.current.forEach(url => URL.revokeObjectURL(url))
    const urls: string[] = []
    const views = records.map(record => {
      const previewUrl = URL.createObjectURL(record.thumbnail || record.blob)
      urls.push(previewUrl)
      return { ...record, previewUrl }
    })
    galleryObjectUrls.current = urls
    setGalleryImages(views)
  }
  async function handleGalleryUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!activeListing || files.length === 0) return
    setGalleryBusy(true)
    setGalleryError('')
    setGalleryNotice('')
    try {
      const added = await addListingImages(activeListing.id, files)
      await refreshListingGallery(activeListing.id)
      setGalleryNotice(`${added} image${added === 1 ? '' : 's'} saved in original quality.`)
    } catch (error) {
      setGalleryError(error instanceof Error ? error.message : 'Unable to save the selected images.')
    } finally {
      setGalleryBusy(false)
    }
  }
  function toggleImageSelection(id: string) {
    setSelectedImageIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }
  async function shareSelectedImages() {
    const selected = galleryImages.filter(image => selectedImageIds.includes(image.id))
    if (!selected.length) { setGalleryNotice('Select at least one image first.'); return }
    try {
      const files = selected.map((image, index) => new File([image.blob], image.name || `property-image-${index + 1}.jpg`, { type: image.type || image.blob.type || 'image/jpeg' }))
      if (typeof navigator.share !== 'function' || !navigator.canShare || !navigator.canShare({ files })) {
        setGalleryNotice('Direct multi-image sharing is not supported here. Use Download Selected below to save the originals, then attach them manually.')
        return
      }
      await navigator.share({ files, title: String(activeListing?.data.address || 'Property images') })
      setGalleryNotice('Share sheet opened.')
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setGalleryError('Sharing was unavailable. Your original images remain safely stored in NuData.')
    }
  }
  async function downloadSelectedImages() {
    const selected = galleryImages.filter(image => selectedImageIds.includes(image.id))
    if (!selected.length) { setGalleryNotice('Select at least one image first.'); return }
    setGalleryNotice('Preparing original image files…')
    selected.forEach((image, index) => {
      const url = URL.createObjectURL(image.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = image.name || `property-image-${index + 1}.jpg`
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    })
    setGalleryNotice(`Requested ${selected.length} original image download${selected.length === 1 ? '' : 's'}. iPhone may ask you to confirm or save files individually.`)
  }
  async function removeGalleryImage(id: string) {
    if (!activeListing) return
    setGalleryBusy(true)
    try {
      await deleteListingImage(id)
      setSelectedImageIds(current => current.filter(item => item !== id))
      await refreshListingGallery(activeListing.id)
      setGalleryNotice('Image removed from this Listing.')
    } catch (error) {
      setGalleryError(error instanceof Error ? error.message : 'Unable to remove image.')
    } finally {
      setGalleryBusy(false)
    }
  }
  function saveListing() {
    const record: Listing = { id: crypto.randomUUID?.() || String(Date.now()), savedAt: new Date().toISOString(), data: { ...data }, signature }
    const next = [record, ...listings]
    try { localStorage.setItem(LISTINGS_KEY, JSON.stringify(next)); localStorage.removeItem(DRAFT_KEY); setListings(next); setData({}); setSignature(''); setActiveListing(record); setPage('listing') } catch { /* keep data in the current screen if storage is unavailable */ }
  }
  return <main className="app-shell">
    <header className="topbar"><button className="brand" type="button" onClick={() => page === 'inspection' || page === 'signature' ? requestInspectionExit() : setPage('dashboard')}><span className="brand-mark">N</span><span>NuData</span></button><span className="workspace-label">PERSONAL REAL ESTATE WORKSPACE</span></header>
    {page === 'profile' ? <section className="profile-page">
      <div className="page-heading"><div className="eyebrow">GETTING STARTED</div><h1>Personal Information</h1><p>Enter your details to set up your NuData workspace.</p></div>
      <form className="profile-form" onSubmit={saveAndContinue}><div className="profile-grid" aria-label="Personal information fields">
        {([{id:'name',label:'Name',placeholder:'Your full name',type:'text'},{id:'renNumber',label:'REN Number',placeholder:'Your REN number',type:'text'},{id:'agency',label:'Agency',placeholder:'Agency name',type:'text'},{id:'contact',label:'Contact',placeholder:'+06',type:'tel'},{id:'otherContact',label:'Other Contact',placeholder:'+06 (optional)',type:'tel'}] as const).map((f,i)=><label className="profile-row" htmlFor={'profile-'+f.id} key={f.id}><span className="row-number">{String(i+1).padStart(2,'0')}</span><span className="field-name">{f.label} {i<4 && <span className="required">*</span>}</span><input id={'profile-'+f.id} type={f.type} value={profile[f.id]} onChange={e=>updateField(f.id,e.target.value)} placeholder={f.placeholder} required={i<4}/></label>)}
      </div><div className="form-bottom"><span className="required-note"><span className="required">*</span> Required fields</span><button className="continue-button" type="submit" disabled={!requiredComplete}>Continue <span>→</span></button></div></form>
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
                <label className="inspection-field"><span className="inspection-label">Owner Agreed Agent Fee (%)</span><input className="field-input" type="number" min="0" max="100" step="0.01" value={data.agentFeeRate ?? '3.24'} onChange={e=>updateData('agentFeeRate',e.target.value)} placeholder="3.24" /></label>
              </div>
              <div className="calculation-line"><span>Agent Fee ({Number.isFinite(calculationAgentFeeRate) ? calculationAgentFeeRate : 0}%)</span><strong>{formatRM(calculationAgentFee)}</strong></div>
              <label className="inspection-field"><span className="inspection-label">Legal Fee + Stamp Duty (RM)</span><input className="field-input" type="number" min="0" value={data.calcLegalAndStampDuty ?? (data.calcLegalFee || data.calcStampDuty ? String(Number(data.calcLegalFee || 0) + Number(data.calcStampDuty || 0)) : '')} onChange={e=>updateData('calcLegalAndStampDuty',e.target.value)} placeholder="Enter combined amount"/></label>
              <div className={'calculation-line '+(calculationRate === 0 ? 'calculation-excluded' : '')}><span>RPGT Cost {calculationRate === 0 ? '(Not applicable)' : ''}</span><strong>{calculationRate === null ? 'Pending estimate' : formatRM(calculationRpgt)}</strong></div>
              <div className="calculation-line calculation-result"><span>{calculationRate === null ? "Nett Profit (RPGT pending)" : "Nett Profit"}</span><strong>{formatRM(calculationNettProfit)}</strong></div>
            </div>
          </div>
        </div> : <div className="inspection-fields">{section.fields.map(field=><div className={'inspection-field '+('type' in field && field.type==='textarea'?'wide-field':'')} key={field.id}><label className="inspection-label">{field.label}</label><Field field={field} value={data[field.id] ?? ('type' in field && field.type==='multi'?[]:'')} onChange={v=>updateData(field.id,v)}/></div>)}</div>}</section>)}
        <div className="inspection-actions"><button className="edit-profile-button" type="button" onClick={requestInspectionExit}>Back to dashboard</button><button className="continue-button" type="submit">Proceed to signature <span>→</span></button></div>
      </form>
    </section> : page === 'signature' ? <section className="workspace-page signature-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('inspection')}>← Back to Inspection</button><div className="eyebrow">OWNER VALIDATION</div><h1>Signature</h1><p>Owner signature is optional. You can save this listing without a signature.</p></div>
      <div className="signature-card"><div className="signature-title">Agreed by Vendor</div><p>Digital signature for owner validation</p><SignaturePad onChange={setSignature}/><div className="signature-actions"><button className="edit-profile-button" type="button" onClick={()=>setPage('inspection')}>Back</button><button className="continue-button" type="button" onClick={saveListing}>Save Listing <span>✓</span></button></div></div>
    </section> : <section className="workspace-page listing-page">
      <div className="workspace-heading"><button className="back-link" type="button" onClick={()=>setPage('dashboard')}>← Dashboard</button><div className="eyebrow">YOUR RECORDS</div><h1>Listing</h1><p>{listings.length} saved {listings.length===1?'listing':'listings'}.</p></div>
      {activeListing && <div className="saved-confirmation"><strong>Listing saved successfully.</strong><span>{String(activeListing.data.address || activeListing.data.vendorName || 'New property listing')}</span></div>}
      {listings.length===0 ? <div className="empty-listings"><strong>No listings yet</strong><p>Complete an Inspection and save it to see the record here.</p><button className="continue-button" type="button" onClick={()=>{setData(readDraft());setPage('inspection')}}>Start Inspection <span>→</span></button></div> : <div className="listing-records">{listings.map((item,i)=><button className="listing-record" type="button" key={item.id} onClick={()=>setActiveListing(item)}><span className="tool-number">{String(listings.length-i).padStart(2,'0')}</span><strong>{String(item.data.address || item.data.vendorName || 'Property listing')}</strong><span>{item.data.propertyType || 'Property type not specified'}</span><small>{new Date(item.savedAt).toLocaleDateString()}</small></button>)}</div>}
      {activeListing && <div className="listing-detail">
        <div className="section-heading"><h2>Listing Details</h2><button type="button" className="back-link" onClick={()=>setActiveListing(null)}>Close</button></div>
        <div className="detail-grid">{Object.entries(activeListing.data).filter(([,v])=>Array.isArray(v)?v.length>0:Boolean(v)).map(([key,value])=><div className="detail-item" key={key}><span>{key.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase())}</span><strong>{Array.isArray(value)?value.join(', '):value}</strong></div>)}</div>
        {activeListing.signature&&<div className="detail-signature"><span>Vendor Signature</span><img src={activeListing.signature} alt="Vendor digital signature"/></div>}
        <section className="property-gallery" aria-label="Property photo gallery">
          <div className="section-heading"><div><h2>Property Photos</h2><p className="gallery-subtitle">{galleryImages.length} original {galleryImages.length===1?'image':'images'} stored for this Listing</p></div><label className="gallery-add-button">{galleryBusy?'Saving…':'Add Photos'}<input type="file" accept="image/*" multiple disabled={galleryBusy} onChange={handleGalleryUpload}/></label></div>
          <p className="gallery-quality-note">Original files are kept unchanged. Thumbnails are separate display copies.</p>
          {galleryLoading && <p className="gallery-status">Loading this Listing’s gallery…</p>}
          {galleryError && <p className="gallery-error" role="alert">{galleryError}</p>}
          {galleryNotice && <p className="gallery-status" role="status">{galleryNotice}</p>}
          {!galleryLoading && galleryImages.length===0 && <div className="gallery-empty">No photos saved for this Listing yet. Add photos to keep them with this property.</div>}
          {galleryImages.length>0 && <>
            <div className="gallery-toolbar"><span>{selectedImageIds.length} selected</span><button type="button" className="gallery-text-button" onClick={()=>setSelectedImageIds(selectedImageIds.length===galleryImages.length?[]:galleryImages.map(image=>image.id))}>{selectedImageIds.length===galleryImages.length?'Clear selection':'Select all'}</button></div>
            <div className="gallery-grid">{galleryImages.map(image=><article className={'gallery-item '+(selectedImageIds.includes(image.id)?'is-selected':'')} key={image.id}>
              <button type="button" className="gallery-image-select" onClick={()=>toggleImageSelection(image.id)} aria-pressed={selectedImageIds.includes(image.id)} aria-label={selectedImageIds.includes(image.id)?'Deselect '+image.name:'Select '+image.name}>
                <img src={image.previewUrl} alt={image.name} loading="lazy"/>
                <span className="gallery-check">{selectedImageIds.includes(image.id)?'✓':''}</span>
              </button>
              <div className="gallery-image-meta"><span title={image.name}>{image.name}</span><small>{(image.size/1024/1024).toFixed(1)} MB</small></div>
              <button type="button" className="gallery-remove" disabled={galleryBusy} onClick={()=>removeGalleryImage(image.id)}>Remove</button>
            </article>)}</div>
            <div className="gallery-actions"><button type="button" className="continue-button" disabled={!selectedImageIds.length} onClick={shareSelectedImages}>Share / Save Selected <span>↗</span></button><button type="button" className="edit-profile-button" disabled={!selectedImageIds.length} onClick={downloadSelectedImages}>Download Selected</button></div>
            <p className="gallery-footnote">Share opens the iPhone share sheet when multi-image sharing is supported. Otherwise, download the originals and attach them manually in WhatsApp.</p>
          </>}
        </section>
      </div>}
      <div className="inspection-actions"><button className="continue-button" type="button" onClick={()=>{setData(readDraft());setPage('inspection')}}>New Inspection <span>+</span></button></div>
    </section>}
    {showInspectionExit && <div className="modal-backdrop" role="presentation"><section className="inspection-exit-modal" role="dialog" aria-modal="true" aria-labelledby="inspection-exit-title"><h2 id="inspection-exit-title">Leave Inspection?</h2><p>Your inspection has entered information. Would you like to save it as a draft before leaving?</p><div className="inspection-exit-actions"><button type="button" className="edit-profile-button" onClick={()=>setShowInspectionExit(false)}>Stay</button><button type="button" className="discard-button" onClick={discardInspectionAndExit}>Don’t Save</button><button type="button" className="continue-button" onClick={saveInspectionDraftAndExit}>Save Draft</button></div></section></div>}
    <footer className="footer"><span>NuData</span><span>Version 0.1.0</span></footer>
    {needRefresh&&<aside className="update-notice" role="status"><span>A new NuData version is ready.</span><button onClick={()=>updateServiceWorker?.()}>Update now</button></aside>}
  </main>
}

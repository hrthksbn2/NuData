export type StoredListingCover = {
  listingId: string
  thumbnail: Blob
}

const DB_NAME = 'nudata.gallery.v1' // Existing database retained so saved Listing thumbnails remain available.
const COVER_STORE = 'listingCovers'
let dbPromise: Promise<IDBDatabase> | null = null

function openGalleryDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser does not support local image storage.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 3)
    request.onupgradeneeded = () => {
      const db = request.result
      // Remove the unused legacy Gallery store; NuData now keeps Listing thumbnails only.
      if (db.objectStoreNames.contains('propertyImages')) db.deleteObjectStore('propertyImages')
      if (!db.objectStoreNames.contains(COVER_STORE)) {
        db.createObjectStore(COVER_STORE, { keyPath: 'listingId' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { dbPromise = null; reject(request.error || new Error('Unable to open image storage.')) }
    request.onblocked = () => { dbPromise = null; reject(new Error('Image storage is busy. Close other NuData tabs and try again.')) }
  })
  return dbPromise
}

async function makeThumbnail(file: File): Promise<Blob> {
  const drawThumbnail = (source: CanvasImageSource, width: number, height: number) => {
    const scale = Math.min(1, 320 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to prepare the listing image.')
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Unable to create the listing thumbnail.')), 'image/jpeg', 0.72))
  }
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file)
      try { return await drawThumbnail(bitmap, bitmap.width, bitmap.height) }
      finally { bitmap.close() }
    }
  } catch {
    // Use the Image element fallback for browsers without image bitmap support.
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('This image format cannot be previewed on this device.'))
      image.src = url
    })
    return await drawThumbnail(loaded, loaded.naturalWidth, loaded.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function saveListingCover(listingId: string, file: File): Promise<void> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const thumbnail = await makeThumbnail(file)
  const db = await openGalleryDB()
  const record: StoredListingCover = { listingId, thumbnail }
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(COVER_STORE, 'readwrite')
    transaction.objectStore(COVER_STORE).put(record)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('Unable to save the listing image.'))
    transaction.onabort = () => reject(transaction.error || new Error('Image save was cancelled.'))
  })
}

export async function getListingCover(listingId: string): Promise<StoredListingCover | null> {
  const db = await openGalleryDB()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(COVER_STORE, 'readonly')
    const request = transaction.objectStore(COVER_STORE).get(listingId)
    request.onsuccess = () => resolve((request.result as StoredListingCover | undefined) || null)
    request.onerror = () => reject(request.error || new Error('Unable to load the listing image.'))
  })
}

export async function removeListingCover(listingId: string): Promise<void> {
  const db = await openGalleryDB()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(COVER_STORE, 'readwrite')
    transaction.objectStore(COVER_STORE).delete(listingId)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('Unable to remove the listing thumbnail.'))
    transaction.onabort = () => reject(transaction.error || new Error('Thumbnail removal was cancelled.'))
  })
}

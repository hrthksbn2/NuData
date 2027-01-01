export type StoredPropertyImage = {
  id: string
  listingId: string
  name: string
  type: string
  size: number
  lastModified: number
  blob: Blob
  thumbnail: Blob | null
}

const DB_NAME = 'nudata.gallery.v1'
const STORE_NAME = 'propertyImages'
let dbPromise: Promise<IDBDatabase> | null = null

function openGalleryDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser does not support local image storage.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('listingId', 'listingId', { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { dbPromise = null; reject(request.error || new Error('Unable to open image storage.')) }
    request.onblocked = () => { dbPromise = null; reject(new Error('Image storage is busy. Close other NuData tabs and try again.')) }
  })
  return dbPromise
}

async function makeThumbnail(file: File): Promise<Blob | null> {
  const drawThumbnail = (source: CanvasImageSource, width: number, height: number) => {
    const scale = Math.min(1, 480 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) return Promise.resolve(null)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.76))
  }
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file)
      const thumbnail = await drawThumbnail(bitmap, bitmap.width, bitmap.height)
      bitmap.close()
      return thumbnail
    }
  } catch {
    // Fall through to the iPhone-friendly Image element path.
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('This image format cannot be previewed by this browser.'))
      image.src = url
    })
    return await drawThumbnail(loaded, loaded.naturalWidth, loaded.naturalHeight)
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function addListingImages(listingId: string, files: File[]): Promise<number> {
  const db = await openGalleryDB()
  let added = 0
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue
    const thumbnail = await makeThumbnail(file)
    const record: StoredPropertyImage = {
      id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      listingId,
      name: file.name,
      type: file.type,
      size: file.size,
      lastModified: file.lastModified,
      blob: file,
      thumbnail
    }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(record)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error || new Error('Unable to save an image.'))
      transaction.onabort = () => reject(transaction.error || new Error('Image save was cancelled.'))
    })
    added += 1
  }
  return added
}

export async function getListingImages(listingId: string): Promise<StoredPropertyImage[]> {
  const db = await openGalleryDB()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).index('listingId').getAll(listingId)
    request.onsuccess = () => resolve((request.result as StoredPropertyImage[]).sort((a, b) => a.lastModified - b.lastModified))
    request.onerror = () => reject(request.error || new Error('Unable to load property images.'))
  })
}

export async function deleteListingImage(id: string): Promise<void> {
  const db = await openGalleryDB()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).delete(id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('Unable to delete image.'))
  })
}

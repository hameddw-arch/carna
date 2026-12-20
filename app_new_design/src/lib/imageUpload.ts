/**
 * Image Upload Service using Cloudflare R2
 * Handles image uploads for listings and services
 */

interface UploadResponse {
  success: boolean
  url?: string
  key?: string
  error?: string
}

import { supabase } from './supabase'

const API_ENDPOINT = import.meta.env.VITE_R2_API_URL || 'https://api.carna.online'

/** The Worker rejects requests without a valid Supabase access token (401). */
async function authHeaders(): Promise<Record<string, string> | null> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : null
}

/**
 * Upload single image to R2
 * @param file - Image file to upload
 * @returns {url, key} or null on error
 */
export async function uploadImage(file: File): Promise<{ url: string; key: string } | null> {
  try {
    // Validate file
    if (!file) {
      console.error('No file provided')
      return null
    }

    const headers = await authHeaders()
    if (!headers) {
      console.error('Upload requires a signed-in user')
      return null
    }

    const formData = new FormData()
    formData.append('file', file)

    const response = await fetch(`${API_ENDPOINT}/upload`, {
      method: 'POST',
      headers,
      body: formData,
    })

    if (!response.ok) {
      const error = await response.json()
      console.error('Upload failed:', error.error)
      return null
    }

    const data: UploadResponse = await response.json()
    if (data.url && data.key) {
      return { url: data.url, key: data.key }
    }
    return null
  } catch (error) {
    console.error('Upload error:', error)
    return null
  }
}

/**
 * Upload multiple images
 * @param files - Array of image files
 * @returns Array of {url, key} (null for failed uploads)
 */
export async function uploadImages(files: File[]): Promise<(({ url: string; key: string } | null))[]> {
  return Promise.all(files.map(file => uploadImage(file)))
}

/**
 * Delete image from R2
 * @param key - Image key/path in R2
 * @returns Success status
 */
export async function deleteImage(key: string): Promise<boolean> {
  try {
    const headers = await authHeaders()
    if (!headers) return false

    const response = await fetch(`${API_ENDPOINT}/delete?key=${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers,
    })

    if (!response.ok) {
      console.error('Delete failed')
      return false
    }

    const data: UploadResponse = await response.json()
    return data.success || false
  } catch (error) {
    console.error('Delete error:', error)
    return false
  }
}

/**
 * Validate image before upload
 * @param file - Image file to validate
 * @returns Validation result
 */
export function validateImage(file: File): { valid: boolean; error?: string } {
  const MAX_SIZE = 10 * 1024 * 1024 // 10MB
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

  if (!file) {
    return { valid: false, error: 'No file selected' }
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Invalid file type. Allowed: JPEG, PNG, WebP',
    }
  }

  if (file.size > MAX_SIZE) {
    return { valid: false, error: 'File too large. Maximum 10MB' }
  }

  return { valid: true }
}

/**
 * Convert image file to base64 (for preview only, not upload)
 * @param file - Image file
 * @returns Base64 string
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/**
 * P2-05: a top-up receipt goes to the Worker's PRIVATE bucket. Returns its key
 * (there is no public URL); throws on any failure so the caller can say so.
 */
async function uploadPrivate(file: File, type: 'receipts' | 'licenses'): Promise<string> {
  const check = validateImage(file)
  if (!check.valid) throw new Error('INVALID_FILE')
  const headers = await authHeaders()
  if (!headers) throw new Error('NOT_SIGNED_IN')
  const formData = new FormData()
  formData.append('file', file)
  const response = await fetch(`${API_ENDPOINT}/upload?type=${type}`, { method: 'POST', headers, body: formData })
  const data = (await response.json().catch(() => ({}))) as UploadResponse
  if (!response.ok || !data.key || !data.key.startsWith(`${type}/`)) throw new Error('UPLOAD_FAILED')
  return data.key
}

export function uploadReceipt(file: File): Promise<string> {
  return uploadPrivate(file, 'receipts')
}

/** P3-02: a rental office licence, stored privately like receipts; returns its key. */
export function uploadLicense(file: File): Promise<string> {
  return uploadPrivate(file, 'licenses')
}

/** A receipt or licence image for its owner or an admin, as an object URL (revoke it when done). */
export async function fetchReceiptUrl(key: string): Promise<string> {
  const headers = await authHeaders()
  if (!headers) throw new Error('NOT_SIGNED_IN')
  const response = await fetch(`${API_ENDPOINT}/receipt?key=${encodeURIComponent(key)}`, { headers })
  if (!response.ok) throw new Error(`RECEIPT_${response.status}`)
  return URL.createObjectURL(await response.blob())
}

export { getOptimizedImageUrl, imageSrcSet } from './imageUrl'

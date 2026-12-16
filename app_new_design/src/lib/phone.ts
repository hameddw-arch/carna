// Syrian phone numbers. Stored as 9639xxxxxxxx (set_my_phone, migration 21);
// older rows and settings may hold 09…, 009639… or +963… forms.

/** Digits in international form (9639xxxxxxxx), whatever format an older row was saved in. */
export function toInternationalPhone(phone: string): string | null {
  const d = phone.replace(/\D/g, '')
  if (/^09\d{8}$/.test(d)) return '963' + d.slice(1)
  if (/^009639\d{8}$/.test(d)) return d.slice(2)
  if (/^9639\d{8}$/.test(d)) return d
  return d.length >= 8 ? d : null
}

/** 9639xxxxxxxx → 09xxxxxxxx for display and editing; anything else unchanged. */
export function toLocalPhone(phone: string | null | undefined): string {
  if (!phone) return ''
  const d = phone.replace(/\D/g, '')
  return /^9639\d{8}$/.test(d) ? '0' + d.slice(3) : phone
}

/** wa.me link for a Syrian number written locally (09…) or internationally; null if empty. */
export function whatsappLink(raw: string | null | undefined): string | null {
  const d = (raw ?? '').replace(/\D/g, '').replace(/^00/, '')
  if (d.length < 8) return null
  const intl = d.startsWith('963') ? d : '963' + d.replace(/^0/, '')
  return `https://wa.me/${intl}`
}

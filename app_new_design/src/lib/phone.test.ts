import { describe, expect, it } from 'vitest'
import { toInternationalPhone, toLocalPhone, whatsappLink } from './phone'

describe('toInternationalPhone', () => {
  it('turns the local 09 form into 9639…', () => {
    expect(toInternationalPhone('0944123456')).toBe('963944123456')
    expect(toInternationalPhone('0944 123 456')).toBe('963944123456')
  })
  it('accepts the 00963 and +963 forms', () => {
    expect(toInternationalPhone('00963944123456')).toBe('963944123456')
    expect(toInternationalPhone('+963 944 123 456')).toBe('963944123456')
    expect(toInternationalPhone('963944123456')).toBe('963944123456')
  })
  it('keeps other numbers of 8+ digits as digits', () => {
    expect(toInternationalPhone('+49 30 1234567')).toBe('49301234567')
  })
  it('returns null for too few digits', () => {
    expect(toInternationalPhone('12345')).toBeNull()
    expect(toInternationalPhone('')).toBeNull()
  })
})

describe('toLocalPhone', () => {
  it('turns the stored 9639… form into 09…', () => {
    expect(toLocalPhone('963944123456')).toBe('0944123456')
    expect(toLocalPhone('+963944123456')).toBe('0944123456')
  })
  it('leaves anything else unchanged', () => {
    expect(toLocalPhone('0944123456')).toBe('0944123456')
    expect(toLocalPhone('+49301234567')).toBe('+49301234567')
  })
  it('returns an empty string when there is no number', () => {
    expect(toLocalPhone(null)).toBe('')
    expect(toLocalPhone(undefined)).toBe('')
  })
})

describe('whatsappLink', () => {
  it('builds a wa.me link from the local form', () => {
    expect(whatsappLink('0944123456')).toBe('https://wa.me/963944123456')
  })
  it('builds a wa.me link from the international forms', () => {
    expect(whatsappLink('+963 944 123 456')).toBe('https://wa.me/963944123456')
    expect(whatsappLink('00963944123456')).toBe('https://wa.me/963944123456')
  })
  it('returns null when the number is empty or too short', () => {
    expect(whatsappLink(null)).toBeNull()
    expect(whatsappLink('')).toBeNull()
    expect(whatsappLink('1234')).toBeNull()
  })
})

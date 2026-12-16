import { describe, expect, it } from 'vitest'
import { ALL_DAY, EVERY_DAY, daysText, formatHours, parseHours, parseTime, timeLabel, type Hours } from './openingHours'

describe('timeLabel / parseTime', () => {
  it('labels times on a 12-hour clock with ص/م', () => {
    expect(timeLabel(0)).toBe('12:00 ص')
    expect(timeLabel(9 * 60 + 30)).toBe('9:30 ص')
    expect(timeLabel(12 * 60)).toBe('12:00 م')
    expect(timeLabel(18 * 60)).toBe('6:00 م')
  })
  it('parses every half-hour label back', () => {
    for (let m = 0; m < 24 * 60; m += 30) expect(parseTime(timeLabel(m))).toBe(m)
  })
  it('rejects labels the picker does not write', () => {
    expect(parseTime('13:00 م')).toBeNull()
    expect(parseTime('9:15 ص')).toBeNull()
    expect(parseTime('9:00')).toBeNull()
  })
})

describe('daysText', () => {
  it('says يومياً for all seven days', () => {
    expect(daysText(Array(7).fill(true))).toBe(EVERY_DAY)
  })
  it('writes a range for 3+ consecutive days', () => {
    expect(daysText([true, true, true, true, true, true, false])).toBe('السبت – الخميس')
  })
  it('lists days that are not a range', () => {
    expect(daysText([true, false, true, false, false, false, false])).toBe('السبت، الاثنين')
  })
})

describe('formatHours / parseHours', () => {
  const cases: Hours[] = [
    { days: [true, true, true, true, true, true, false], from: 9 * 60, to: 18 * 60, allDay: false },
    { days: Array(7).fill(true), from: 9 * 60, to: 18 * 60, allDay: true },
    { days: [false, true, false, true, false, false, true], from: 8 * 60 + 30, to: 22 * 60, allDay: false },
  ]
  it('round-trips what the picker writes', () => {
    for (const h of cases) expect(parseHours(formatHours(h))).toEqual(h)
  })
  it('writes nothing when no day is picked', () => {
    expect(formatHours({ days: Array(7).fill(false), from: 0, to: 0, allDay: false })).toBe('')
  })
  it('returns null for older free text', () => {
    expect(parseHours('من 9 الصبح للمسا')).toBeNull()
    expect(parseHours(`الجمعة – السبت، ${ALL_DAY}`)).toBeNull()
  })
})

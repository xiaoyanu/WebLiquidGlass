export type LiquidDateMode = 'datetime' | 'date' | 'time'
export type DatePart = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'period'

export interface ReelSpec {
  field: DatePart | 'option'
  name: string
  min: number
  max: number
  step: number
  current: number
  loop: boolean
  twelveHour?: boolean
  label: (n: number) => string
}

export interface ReelModel {
  value: string
  columns: ReelSpec[]
  select: (field: ReelSpec['field'], n: number) => string
}

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
const pad = (n: number) => String(n).padStart(2, '0')
const days = (year: number, month: number) =>
  month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28)
    : [4, 6, 9, 11].includes(month) ? 30 : 31

interface Parts { year: number; month: number; day: number; hour: number; minute: number }

// Compare padded civil dates directly. Local wall times remain valid independently
// of the browser's time zone and its daylight saving transitions.
function format(p: Parts, mode: LiquidDateMode) {
  const date = String(p.year).padStart(4, '0') + '-' + pad(p.month) + '-' + pad(p.day)
  const time = pad(p.hour) + ':' + pad(p.minute)
  return mode === 'time' ? time : mode === 'date' ? date : date + 'T' + time
}

function parse(raw: string, mode: LiquidDateMode, end = false): Parts | undefined {
  const match = /^(?:(\d{4})-(\d\d)-(\d\d)(?:T|$))?(?:(\d\d):(\d\d))?$/.exec(raw)
  if (!match || (!match[1] && mode !== 'time') || (!match[4] && mode === 'time') || raw.endsWith('T')) return
  const year = mode === 'time' ? 2000 : +match[1]
  const month = mode === 'time' ? 1 : +match[2]
  const day = mode === 'time' ? 1 : +match[3]
  const hour = mode === 'date' || !match[4] ? (end ? 23 : 0) : +match[4]
  const minute = mode === 'date' || !match[5] ? (end ? 59 : 0) : +match[5]
  if (!year || !month || month > 12 || !day || day > days(year, month) || hour > 23 || minute > 59) return
  return { year, month, day, hour, minute }
}

function align(p: Parts, step: number, up = false) {
  p.minute = (up ? Math.ceil : Math.floor)(p.minute / step) * step
  if (p.minute === 60) {
    p.minute = 0
    if (++p.hour === 24) {
      p.hour = 0
      if (++p.day > days(p.year, p.month)) {
        p.day = 1
        if (++p.month === 13) { p.month = 1; p.year++ }
      }
    }
  }
  return p
}

export function localDateValue(mode: LiquidDateMode) {
  const d = new Date()
  return format({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(),
    hour: d.getHours(), minute: d.getMinutes() }, mode)
}

const names = {
  zh: { year: '年', month: '月', day: '日', hour: '小时', minute: '分钟', period: '时段' },
  en: { year: 'Year', month: 'Month', day: 'Day', hour: 'Hour', minute: 'Minute', period: 'AM or PM' },
}

export function dateModel(mode: LiquidDateMode, raw: string, min: string, max: string,
  step: number, twelve: boolean, chinese: boolean): ReelModel {
  const lower = align(parse(min, mode) ?? parse('1900-01-01T00:00', mode)!, step, true)
  const upper = align(parse(max, mode, true) ?? parse('2100-12-31T23:59', mode, true)!, step)
  if (lower.year > 9999 || format(lower, 'datetime') > format(upper, 'datetime'))
    return { value: '', columns: [], select: () => '' }
  const bound = (p: Parts) => {
    p.day = Math.min(p.day, days(p.year, p.month))
    const key = format(align(p, step), mode)
    if (key < format(lower, mode)) return lower
    return key > format(upper, mode) ? upper : p
  }
  const p = bound(parse(raw, mode) ?? parse(localDateValue(mode), mode)!)
  const columns: ReelSpec[] = []
  let atMin = true
  let atMax = true
  const add = (field: DatePart, low: number, high: number, current: number, label: ReelSpec['label'],
    loop: boolean, increment = 1) => {
    columns.push({ field, name: names[chinese ? 'zh' : 'en'][field],
      min: low, max: high, step: increment, current, label, loop: loop && high > low })
  }

  // Each column restricts the next only on the first or last valid path.
  function range(field: keyof Parts, start: number, last: number, label: ReelSpec['label']) {
    const low = atMin ? lower[field] : start
    const high = atMax ? upper[field] : last
    add(field, low, high, p[field], label, field !== 'year' && low === start && high === last,
      field === 'minute' ? step : 1)
    atMin &&= p[field] === lower[field]
    atMax &&= p[field] === upper[field]
  }

  if (mode !== 'time') {
    range('year', 1, 9999, n => String(n).padStart(4, '0'))
    range('month', 1, 12, n => chinese ? n + '月' : pad(n))
    range('day', 1, days(p.year, p.month), n => pad(n) + (chinese ? '日' : ''))
  }
  if (mode !== 'date') {
    if (twelve) {
      const period = Math.floor(p.hour / 12)
      add('period', atMin ? Math.floor(lower.hour / 12) : 0, atMax ? Math.floor(upper.hour / 12) : 1,
        period, n => (chinese ? ['上午', '下午'] : ['AM', 'PM'])[n], false)
      const start = period * 12
      const low = atMin ? Math.max(start, lower.hour) : start
      const high = atMax ? Math.min(start + 11, upper.hour) : start + 11
      add('hour', low, high, p.hour, n => String(n % 12 || 12), high - low === 11)
      columns[columns.length - 1].twelveHour = true
      atMin &&= p.hour === lower.hour
      atMax &&= p.hour === upper.hour
    } else range('hour', 0, 23, pad)
    range('minute', 0, 60 - step, pad)
  }
  return {
    value: format(p, mode), columns,
    select(field, n) {
      const next = { ...p }
      if (field === 'period') next.hour = p.hour % 12 + n * 12
      else if (field !== 'option') next[field] = n
      return format(bound(next), mode)
    },
  }
}

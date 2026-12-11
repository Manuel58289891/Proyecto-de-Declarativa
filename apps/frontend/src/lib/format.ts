const numberFormatter = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 2,
})

const oneDecimalFormatter = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 1,
})

export function fmtNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  if (digits <= 1) return oneDecimalFormatter.format(value)
  return new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: digits,
  }).format(value)
}

export function fmtInteger(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return numberFormatter.format(Math.round(value))
}

export function fmtMinutes(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${fmtNumber(value, 1)} min`
}

export function fmtMeters(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (Math.abs(value) >= 1000) return `${fmtNumber(value / 1000, 2)} km`
  return `${fmtNumber(value, 0)} m`
}

export function fmtPercent(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${fmtNumber(value * 100, 0)}%`
}

export function fmtElapsed(ms: number): string {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${fmtNumber(ms / 1000, 2)} s`
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${fmtInteger(count)} ${count === 1 ? singular : pluralForm}`
}

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function clockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function titleCase(value: string): string {
  return value
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

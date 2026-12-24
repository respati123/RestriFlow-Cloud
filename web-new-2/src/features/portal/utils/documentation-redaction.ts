import { isSensitiveName, redactText as redact } from './redaction'

export { isSensitiveName }
export const MASKED_VALUE = '••••••'

// The docs show JSON indented, with every literal secret hidden.
export function redactText(value: string): string {
  const safe = redact(value, MASKED_VALUE)
  try {
    return JSON.stringify(JSON.parse(safe), null, 2)
  } catch {
    return safe
  }
}

// The value of a header, param or form field, as the docs show it.
export function shownValue(name: string, value: string): string {
  return isSensitiveName(name) ? MASKED_VALUE : redact(value, MASKED_VALUE)
}

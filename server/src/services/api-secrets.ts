// Secrets in API docs. The agent reads them masked and may write only {{variable}} references in their place.
import { redactedMarker, redactText } from '@/lib/redaction'

export { authSecrets, isSensitiveName, maskValue, redactedMarker } from '@/lib/redaction'

export function hasRedactedMarker(text: string): boolean {
  return text.includes(redactedMarker)
}

// What a read would hide is what an agent may not write.
export function holdsSecret(text: string): boolean {
  return redactText(text) !== text
}

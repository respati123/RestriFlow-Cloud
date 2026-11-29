import { AppError } from '@/lib/errors/app-error'

export const USER_NAME_MAX_LENGTH = 80

// Registration may leave the name out, because clients that predate it do not send one. Null means no name.
export function readUserName(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new AppError('NAME_INVALID')
  const name = value.trim()
  if (name === '') return null
  if (Array.from(name).length > USER_NAME_MAX_LENGTH) throw new AppError('NAME_INVALID')
  return name
}

// Changing the name always needs one.
export function requireUserName(value: unknown): string {
  const name = readUserName(value)
  if (name === null) throw new AppError('NAME_INVALID')
  return name
}

import { readFileSync } from 'node:fs'
import { z } from 'zod'

const logLevels = ['debug', 'info', 'warn', 'error'] as const
const emptyToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value)
const optionalText = z.preprocess(emptyToUndefined, z.string().min(1).optional())
const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional())

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PUBLIC_WEB_URL: z.url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)),
  LOG_LEVEL: z.enum(logLevels).default('info'),
  APP_VERSION: z.string().default('dev'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).default(5000),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default('RestriFlow <no-reply@example.test>'),
  OIDC_SIGNING_KEY_B64: z.string().optional(),
  OIDC_SIGNING_KEY_ID: z.string().optional(),
  DBDESIGN_URL: z.url().optional(),
  STITCHKIT_URL: z.url().optional(),
  OTLP_ENDPOINT: z.url().optional(),
  OTLP_AUTHORIZATION: z.string().optional(),
  S3_BUCKET: optionalText,
  S3_REGION: z.preprocess(emptyToUndefined, z.string().min(1).default('auto')),
  S3_ENDPOINT: optionalUrl,
  S3_PUBLIC_ENDPOINT: optionalUrl,
  S3_ACCESS_KEY_ID: optionalText,
  S3_SECRET_ACCESS_KEY: optionalText,
})

export interface AppConfig {
  databaseUrl: string
  publicWebUrl: string
  port: number
  corsOrigins: string[]
  logLevel: (typeof logLevels)[number]
  appVersion: string
  dbPoolMax: number
  dbStatementTimeoutMs: number
  smtp: { host?: string; port: number; secure: boolean; user?: string; password?: string; from: string }
  oidc: OidcConfig | null
  // Where the portal reaches DBDesign and Stitchkit. An app without an address has no integration.
  apps: { dbdesign: string | null; stitchkit: string | null }
  // Where traces and logs are sent. Null turns it off.
  telemetry: TelemetryConfig | null
  // S3-compatible object storage for issue attachments. Null disables attachment uploads.
  storage: StorageConfig | null
}

export interface StorageConfig {
  bucket: string
  region: string
  endpoint?: string
  publicEndpoint?: string
  accessKeyId: string
  secretAccessKey: string
}

export interface TelemetryConfig {
  endpoint: string
  authorization?: string
}

export interface OidcConfig {
  signingKeyPem: string
  keyId: string
  issuer: string
}

export class ConfigError extends Error {
  constructor(invalidKeys: string[]) {
    super(`Invalid configuration: ${invalidKeys.join(', ')}. Check the environment and secret files.`)
    this.name = 'ConfigError'
  }
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const valuesFromFiles = { ...env }
  for (const key of [
    'DATABASE_URL',
    'SMTP_USER',
    'SMTP_PASSWORD',
    'OIDC_SIGNING_KEY_B64',
    'OTLP_AUTHORIZATION',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
  ]) {
    const file = env[`${key}_FILE`]
    if (!file) continue
    try {
      valuesFromFiles[key] = readFileSync(file, 'utf8').replace(/\r?\n$/, '')
    } catch {
      throw new ConfigError([key])
    }
  }
  const parsed = envSchema.safeParse(valuesFromFiles)
  if (!parsed.success) throw new ConfigError([...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))])
  const values = parsed.data
  const oidc = readOidc(values)
  const storage = readStorage(values)
  return {
    databaseUrl: values.DATABASE_URL,
    publicWebUrl: values.PUBLIC_WEB_URL,
    port: values.PORT,
    corsOrigins: values.CORS_ORIGINS,
    logLevel: values.LOG_LEVEL,
    appVersion: values.APP_VERSION,
    dbPoolMax: values.DB_POOL_MAX,
    dbStatementTimeoutMs: values.DB_STATEMENT_TIMEOUT_MS,
    smtp: {
      host: values.SMTP_HOST,
      port: values.SMTP_PORT,
      secure: values.SMTP_SECURE === 'true',
      user: values.SMTP_USER,
      password: values.SMTP_PASSWORD,
      from: values.SMTP_FROM,
    },
    oidc,
    apps: {
      dbdesign: values.DBDESIGN_URL ? values.DBDESIGN_URL.replace(/\/+$/, '') : null,
      stitchkit: values.STITCHKIT_URL ? values.STITCHKIT_URL.replace(/\/+$/, '') : null,
    },
    telemetry: values.OTLP_ENDPOINT ? { endpoint: values.OTLP_ENDPOINT.replace(/\/+$/, ''), authorization: values.OTLP_AUTHORIZATION } : null,
    storage,
  }
}

// Object storage is optional. When configured, bucket, access key, and secret key must all be present.
function readStorage(values: {
  S3_BUCKET?: string
  S3_REGION: string
  S3_ENDPOINT?: string
  S3_PUBLIC_ENDPOINT?: string
  S3_ACCESS_KEY_ID?: string
  S3_SECRET_ACCESS_KEY?: string
}): StorageConfig | null {
  const hasAny = Boolean(values.S3_BUCKET || values.S3_ACCESS_KEY_ID || values.S3_SECRET_ACCESS_KEY || values.S3_ENDPOINT || values.S3_PUBLIC_ENDPOINT)
  if (!hasAny) return null
  const missing: string[] = []
  if (!values.S3_BUCKET) missing.push('S3_BUCKET')
  if (!values.S3_ACCESS_KEY_ID) missing.push('S3_ACCESS_KEY_ID')
  if (!values.S3_SECRET_ACCESS_KEY) missing.push('S3_SECRET_ACCESS_KEY')
  if (missing.length > 0) throw new ConfigError(missing)
  return {
    bucket: values.S3_BUCKET!,
    region: values.S3_REGION,
    endpoint: values.S3_ENDPOINT?.replace(/\/+$/, ''),
    publicEndpoint: values.S3_PUBLIC_ENDPOINT?.replace(/\/+$/, ''),
    accessKeyId: values.S3_ACCESS_KEY_ID!,
    secretAccessKey: values.S3_SECRET_ACCESS_KEY!,
  }
}

// The OIDC key is optional. It is either fully set (key and key id) or not set at all.
function readOidc(values: { PUBLIC_WEB_URL: string; OIDC_SIGNING_KEY_B64?: string; OIDC_SIGNING_KEY_ID?: string }): OidcConfig | null {
  const hasKey = Boolean(values.OIDC_SIGNING_KEY_B64)
  const hasKeyId = Boolean(values.OIDC_SIGNING_KEY_ID)
  if (!hasKey && !hasKeyId) return null
  if (!hasKey) throw new ConfigError(['OIDC_SIGNING_KEY_B64'])
  if (!hasKeyId) throw new ConfigError(['OIDC_SIGNING_KEY_ID'])
  return {
    signingKeyPem: Buffer.from(values.OIDC_SIGNING_KEY_B64!, 'base64').toString('utf8'),
    keyId: values.OIDC_SIGNING_KEY_ID!,
    issuer: `${values.PUBLIC_WEB_URL.replace(/\/+$/, '')}/api/oidc`,
  }
}

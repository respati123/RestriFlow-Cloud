import { S3Client } from 'bun'
import type { StorageConfig } from '@/config'

export interface ObjectStorage {
  presignPut(key: string, input: { expiresInSeconds: number }): string
  presignGet(key: string, input: { fileName: string; expiresInSeconds: number }): string
  stat(key: string): Promise<{ size: number } | null>
  delete(key: string): Promise<void>
}

function safeDownloadName(name: string): string {
  return name.replace(/["\\\r\n]/g, '_').trim() || 'attachment'
}

function isMissingObjectError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: unknown; statusCode?: unknown; status?: unknown; message?: unknown }
  if (candidate.statusCode === 404 || candidate.status === 404) return true
  const code = typeof candidate.code === 'string' ? candidate.code : ''
  return code === 'NoSuchKey' || code === 'NotFound' || code === 'ERR_S3_NOT_FOUND'
}

export function createS3ObjectStorage(config: StorageConfig): ObjectStorage {
  const base = {
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    bucket: config.bucket,
    region: config.region,
  }
  const internalClient = new S3Client({ ...base, ...(config.endpoint ? { endpoint: config.endpoint } : {}) })
  const publicEndpoint = config.publicEndpoint ?? config.endpoint
  const publicClient =
    publicEndpoint === config.endpoint
      ? internalClient
      : new S3Client({ ...base, ...(publicEndpoint ? { endpoint: publicEndpoint } : {}) })

  return {
    presignPut(key, { expiresInSeconds }) {
      return publicClient.presign(key, { method: 'PUT', expiresIn: expiresInSeconds })
    },
    presignGet(key, { fileName, expiresInSeconds }) {
      return publicClient.presign(key, {
        method: 'GET',
        expiresIn: expiresInSeconds,
        contentDisposition: `attachment; filename="${safeDownloadName(fileName)}"`,
      })
    },
    async stat(key) {
      try {
        const info = await internalClient.stat(key)
        return { size: info.size }
      } catch (error) {
        if (isMissingObjectError(error)) return null
        throw error
      }
    },
    async delete(key) {
      try {
        await internalClient.delete(key)
      } catch (error) {
        if (!isMissingObjectError(error)) throw error
      }
    },
  }
}

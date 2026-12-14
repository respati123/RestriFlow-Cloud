import { SQL } from 'bun'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { type KitItemFields, KIT_ROLES, type KitRole, parseKitItem } from '@/models/kit-item'
import { findSkillNames, upsertKitRow } from '@/repositories/kit-items.repository'
import { publishAppDefaults } from '@/services/kit-publish'

// Writes the kit folder into the app defaults of the local database. Run it with the server's env file:
//   bun run api:kit-push
// It refuses any database that is not on this machine, so a production URL cannot be pushed to by mistake.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const DEFAULT_ROOT = new URL('../../../../agent-kit/agent-kit/', import.meta.url).pathname

async function folders(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
}

// Every file under an item's folder, by its path from that folder. Parsing refuses anything that is not Markdown.
async function filesUnder(dir: string, base = dir): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) Object.assign(files, await filesUnder(path, base))
    else files[relative(base, path).split('\\').join('/')] = await readFile(path, 'utf8')
  }
  return files
}

async function roleFiles(dir: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for (const name of ['AGENTS.md', 'rules.md']) {
    if (await stat(join(dir, name)).catch(() => null)) files[name] = await readFile(join(dir, name), 'utf8')
  }
  if (await stat(join(dir, 'rules')).catch(() => null)) {
    for (const [path, text] of Object.entries(await filesUnder(join(dir, 'rules')))) files[`rules/${path}`] = text
  }
  return files
}

// One item per role folder, skill and workflow, and one per stack under stacks/. A bad item names its folder in the error.
export async function readKit(root: string): Promise<KitItemFields[]> {
  const items: KitItemFields[] = []
  for (const role of await folders(root)) {
    if (!(KIT_ROLES as readonly string[]).includes(role)) continue
    const where = join(root, role)
    try {
      items.push(parseKitItem({ kind: 'role', role, name: role, files: await roleFiles(where) }))
      for (const name of await folders(join(where, 'skills'))) {
        items.push(parseKitItem({ kind: 'skill', role, name, files: await filesUnder(join(where, 'skills', name)) }))
      }
      for (const name of await folders(join(where, 'workflows'))) {
        items.push(parseKitItem({ kind: 'workflow', role, name, files: await filesUnder(join(where, 'workflows', name)) }))
      }
    } catch (error) {
      throw new Error(`${where}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  for (const name of await folders(join(root, 'stacks'))) {
    const where = join(root, 'stacks', name)
    try {
      // applies-to lists the roles the stack adds its rules to, one per line.
      const appliesTo = (await readFile(join(where, 'applies-to'), 'utf8')).split('\n').map((role) => role.trim()).filter(Boolean)
      const files = await filesUnder(where)
      delete files['applies-to']
      items.push(parseKitItem({ kind: 'stack', role: 'common', name, appliesTo, files }))
    } catch (error) {
      throw new Error(`${where}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return items
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL is not set.')
  if (!LOCAL_HOSTS.has(new URL(databaseUrl).hostname)) throw new Error('kit-push writes only to a database on this machine: DATABASE_URL must point at localhost.')
  const items = await readKit(process.argv[2] ?? DEFAULT_ROOT)
  const db = new SQL(databaseUrl)
  try {
    // Skills first, so a workflow that uses one finds it in the defaults.
    for (const item of items.filter((item) => item.kind !== 'workflow')) await upsertKitRow(db, null, item, null)
    for (const item of items.filter((item) => item.kind === 'workflow')) {
      const found = await findSkillNames(db, null, item.role as KitRole, item.uses)
      if (found.length !== item.uses.length) throw new Error(`${item.name} uses a skill that is not in the kit`)
      await upsertKitRow(db, null, item, null)
    }
    // The push writes drafts; publishing makes them what agents read.
    await publishAppDefaults(db)
    process.stdout.write(`Pushed ${items.length} kit items to the app defaults and published them.\n`)
  } finally {
    await db.close()
  }
}

if (import.meta.main) await main()

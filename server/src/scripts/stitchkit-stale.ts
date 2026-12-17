import { SQL } from 'bun'
import { markLegacyUiDesignsStale } from '@/services/epic-ui-designs'

// Move day: drops the UI design approval of epics whose screens still link to the old Stitchkit host.
// Usage: bun run api:stitchkit-stale -- <old-host> [--apply]. Without --apply it only lists them.
const [host, ...flags] = process.argv.slice(2)
if (!process.env.DATABASE_URL || !host || host.startsWith('-')) {
  console.error('Set DATABASE_URL and pass the old Stitchkit host, for example: api:stitchkit-stale -- stitchkit.example.com [--apply]')
  process.exit(1)
}
const apply = flags.includes('--apply')
const db = new SQL(process.env.DATABASE_URL)
try {
  const epics = await markLegacyUiDesignsStale(db, host, { apply })
  for (const epic of epics) console.log(`${epic.id}\t${epic.title}`)
  console.log(apply ? `Dropped the UI design approval of ${epics.length} epic(s).` : `${epics.length} epic(s) would lose their approval. Run again with --apply.`)
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The stale script failed.')
  process.exitCode = 1
} finally {
  await db.close()
}

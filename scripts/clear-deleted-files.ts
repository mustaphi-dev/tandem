// Clears files deleted before #224 from old synthesis versions and drafts (ADR-0028).
//   node scripts/clear-deleted-files.ts            counts them and changes nothing
//   node scripts/clear-deleted-files.ts --write    clears them, for good
// It uses the database that AMPLIFY_BACKEND_URL points to. Take a backup first.
import { clearDeletedFiles } from '../server/files.ts'
import { postgres } from '../server/postgres.ts'

const write = process.argv.includes('--write')
const { sessions, versions, drafts, skipped } = await clearDeletedFiles(await postgres(), write)
console.log(
  (write ? 'Cleared ' : 'Would clear ') +
    `${versions} versions and ${drafts} drafts in ${sessions} sessions.` +
    (skipped ? ` Skipped ${skipped} that were being saved. Run it again.` : ''),
)
process.exit(0)

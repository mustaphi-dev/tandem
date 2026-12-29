// Clears files deleted before #224 from old synthesis versions and drafts (ADR-0028).
//   node scripts/clear-deleted-files.ts            counts them and changes nothing
//   node scripts/clear-deleted-files.ts --write    clears them, for good
// Take a backup first. The database is chosen by the same variables the app uses (@aws-amplifygen3/db-js):
// - a deployed branch: AMPLIFY_BACKEND_BRANCH_ARN, AMPLIFY_DATABASE_HOST, AMPLIFY_DATABASE_PORT and
//   AMPLIFY_DATABASE_NAME, with AWS credentials that may sign in to it
// - a local stack: AMPLIFY_BACKEND_URL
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

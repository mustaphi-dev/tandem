// Clears files deleted before #224 from old synthesis versions and drafts, and photos that guests deleted
// while the picture itself was still kept (ADR-0028).
//   node scripts/clear-deleted-files.ts            counts them and changes nothing
//   node scripts/clear-deleted-files.ts --write    clears them, for good
// Take a backup first. Run it at a quiet time: someone with a changed session open must reload before
// they can save, and a guest's open tab can save an old draft back. So count again afterwards.
// The database is chosen by the same variables the app uses (@aws-amplifygen3/db-js):
// - a deployed branch: AMPLIFY_BACKEND_BRANCH_ARN, AMPLIFY_DATABASE_HOST, AMPLIFY_DATABASE_PORT and
//   AMPLIFY_DATABASE_NAME, with AWS credentials that may sign in to it
// - a local stack: AMPLIFY_BACKEND_URL
// It ends with exit code 1 if any session was not finished.
import { clearDeletedFiles } from '../server/files.ts'
import { postgres } from '../server/postgres.ts'

const write = process.argv.includes('--write')
const db = await postgres()
const { AMPLIFY_BACKEND_BRANCH_ARN: branch, AMPLIFY_DATABASE_HOST: host, AMPLIFY_BACKEND_URL: local } = process.env
console.log('Database: ' + (branch ? `${host}, deployed branch ${branch}` : 'local stack ' + local))
const { sessions, versions, drafts, pictures, left, leftIn, skipped, unreadable } = await clearDeletedFiles(db, write)
console.log(
  `${write ? 'Cleared' : 'Would clear'} ${versions} versions and ${drafts} drafts in ${sessions} sessions.`,
)
console.log(`${write ? 'Deleted' : 'Would delete'} ${pictures} photos that guests had deleted.`)
if (left)
  console.log(
    `Left ${left} deleted files that a guest had sent. Their text is still in old versions or drafts of these sessions (owner/session). Only the session’s owner can delete those, in the app:\n` +
      leftIn.join('\n'),
  )
if (skipped) console.log(`Skipped ${skipped} sessions that were being saved. Run it again.`)
if (unreadable.length)
  console.log(
    'Could not read these sessions, so nothing in them changed (owner/session):\n' + unreadable.join('\n'),
  )
process.exit(skipped || unreadable.length ? 1 : 0)

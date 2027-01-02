import { currentUser } from './account.ts'
import { isLanding } from './routes.ts'

// One address, two pages. Visitors get the landing page without downloading the app; people who are
// signed in, and links into the app, get the app. Each page brings its own stylesheets, so moving from
// one to the other loads the address again.
const landing = () => isLanding(location.hash, location.search)
async function start() {
  // When the sign-in can't be checked, the app says so and offers to try again.
  const visitor = landing() && !(await currentUser().catch(() => true))
  // The address may have changed during the check.
  if (!visitor || !landing()) return void (await import('./main.tsx'))
  addEventListener('hashchange', () => landing() || location.reload())
  await import('./landing/main.tsx')
}
void start()

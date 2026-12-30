import { recordVisit } from './activity.ts'
import { api, sessionEnded } from './api.ts'
import { identifier, type Identity } from './identity.ts'
import { postgres } from './postgres.ts'
import { publicRoute, servePublic } from './public.ts'

type Options = {
  hosted: boolean
  secret: () => string
  connect?: typeof postgres
  identify?: (request: Request) => Promise<Identity>
}

// Start listening before contacting Amplify. Share initialization across concurrent
// requests, but never cache a failed credential lookup for the life of the process.
export function createApiHandler({ hosted, secret, connect = postgres, identify }: Options) {
  let database: ReturnType<typeof connect> | undefined
  return async (request: Request) => {
    let stage = 'identity'
    const open = () =>
      (database ??= connect().catch((error) => {
        database = undefined
        throw error
      }))
    try {
      const page = publicRoute.exec(new URL(request.url).pathname)
      if (page) {
        stage = 'public'
        return await servePublic(await open(), request, page[1], page[2])
      }
      if (!identify) {
        if (!process.env.AMPLIFY_BACKEND_URL) throw new Error('Missing backend URL')
        identify = identifier()
      }
      const user = await identify(request)
      if (!user.owner) return sessionEnded()
      stage = 'database'
      const db = await open()
      // Not awaited: a slow or failed visit record never delays or fails the request.
      recordVisit(db, user.owner, new Date().toISOString().slice(0, 10)).catch((error) =>
        console.error('Tandem visit not recorded', error instanceof Error ? error.name : 'Error'),
      )
      stage = 'request'
      return await api.fetch(request, { ...user, db, hosted, secret: secret() })
    } catch (error) {
      // Amplify errors can contain connection details. Only log the stage and error type.
      console.error('Tandem API unavailable', stage, error instanceof Error ? error.name : 'Error')
      return Response.json(
        { error: 'Tandem is temporarily unavailable.' },
        { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '2' } },
      )
    }
  }
}

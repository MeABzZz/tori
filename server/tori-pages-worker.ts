import { handler, type Env } from './tori-auth'

type PagesEnv = Env & { ASSETS: { fetch(request: Request): Promise<Response> } }

// Advanced-mode Pages entry: leave unrelated paths under Pages' normal routing.
export default {
  fetch(request: Request, env: PagesEnv) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/tori-auth' || pathname.startsWith('/api/tori-auth/')) {
      return handler(request, env)
    }
    return env.ASSETS.fetch(request)
  }
}

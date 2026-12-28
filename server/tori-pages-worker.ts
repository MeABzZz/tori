import { handler, type Env } from './tori-auth'
import { handleToriNews } from './tori-news'

type PagesEnv = Env & { ASSETS: { fetch(request: Request): Promise<Response> } }

// Advanced-mode Pages entry: leave unrelated paths under Pages' normal routing.
export default {
  fetch(request: Request, env: PagesEnv) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/tori-auth' || pathname.startsWith('/api/tori-auth/')) {
      return handler(request, env)
    }
    if (pathname === '/api/tori-news') {
      // The standard Cloudflare Cache API is already available; no paid service,
      // new D1 migration or credential is needed.
      const cache = (globalThis.caches as CacheStorage & { default?: Cache })?.default
      return handleToriNews(request, cache)
    }
    return env.ASSETS.fetch(request)
  }
}

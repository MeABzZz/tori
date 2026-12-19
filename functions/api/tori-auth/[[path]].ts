import { handler, type Env } from '../../../server/tori-auth'

export function onRequest({ request, env }: { request: Request; env: Env }) {
  return handler(request, env)
}

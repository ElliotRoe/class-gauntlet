/**
 * The one Cloudflare Worker that hosts Class Gauntlet. Every page is a static
 * file in build/, served by Workers static assets without running this script
 * (see wrangler.jsonc). Only /api/* reaches here, for the TURN relay logins.
 */
import { turnLogins, type TurnKeys } from './turn.ts';

interface Env extends TurnKeys {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/turn') return turnLogins(env);
    if (pathname.startsWith('/api/')) return Response.json({ error: 'Not found' }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
};

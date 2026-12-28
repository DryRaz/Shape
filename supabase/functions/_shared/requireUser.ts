// Shared by every function that calls the paid Anthropic API.
//
// Supabase's own verify_jwt check is not enough: the public anon key shipped in
// the web app is a valid JWT, so on its own it lets anyone spend our AI credits.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { corsHeaders } from './edgeUtils.ts'

const authClient = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } }
)

function reject(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** Deno.serve, but the handler only runs for a signed-in user (CORS preflights pass through). */
export function serveSignedIn(handler: (req: Request) => Promise<Response>): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return handler(req)

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return reject(401, 'Sign in required')

    const { data, error } = await authClient.auth.getUser(token)
    if (error && !(error.status && error.status < 500)) {
      console.error('requireUser: could not reach the auth service', error)
      return reject(503, 'Could not verify the user, try again')
    }
    if (error || !data.user || data.user.is_anonymous) return reject(401, 'Sign in required')

    return handler(req)
  })
}

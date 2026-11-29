import { describe, expect, it } from 'vitest'
import { auth } from '@/systems/backend'

// The e-mailed sign-in link (Supabase Free + its own mail sender can only send
// a link, 11-26) comes back to /admin.html with the session in the fragment.
describe('admin sign-in link', () => {
  it('reads the access token from the fragment', () => {
    expect(auth.sessionFromLink('#access_token=abc.def.ghi&expires_in=3600&refresh_token=r&token_type=bearer&type=magiclink')).toEqual({ token: 'abc.def.ghi' })
  })
  it('reports an expired or wrong link', () => {
    expect(auth.sessionFromLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toEqual({ error: 'Email link is invalid or has expired' })
  })
  it('ignores an ordinary section anchor', () => {
    expect(auth.sessionFromLink('#guestbook')).toBeNull()
    expect(auth.sessionFromLink('')).toBeNull()
  })
})

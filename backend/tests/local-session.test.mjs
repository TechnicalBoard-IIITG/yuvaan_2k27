import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const origin = new URL(process.env.FRONTEND_URL || 'http://localhost:3000');
const viaGateway = process.env.TEST_VIA_GATEWAY === '1';
if (viaGateway && (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname))) {
  throw new Error('Session tests require a loopback gateway.');
}
const base = (viaGateway ? origin.origin : 'http://127.0.0.1:' + (process.env.PORT || 8080)) + '/api/v1';

test('local superadmin session persists across requests and expires on logout', async () => {
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;
  assert.ok(email && password, 'Set the local superadmin credentials before testing');
  const login = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin.origin },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 200);
  const session = login.headers.getSetCookie().find(value => value.startsWith('yuvaan.sid='));
  assert.ok(session, 'Expected a session cookie on successful login');
  const cookie = session.split(';')[0];
  const me = await fetch(base + '/auth/me', { headers: { cookie } });
  assert.equal(me.status, 200);
  const { data } = await me.json();
  assert.equal(data.user.email, email.trim().toLowerCase());
  assert.equal(data.user.role, 'SUPERADMIN');

  const token = await fetch(base + '/auth/csrf-token', { headers: { cookie } });
  assert.equal(token.status, 200);
  const { data: { csrfToken } } = await token.json();
  const missingToken = await fetch(base + '/auth/logout', {
    method: 'POST',
    headers: { cookie, Origin: origin.origin },
  });
  assert.equal(missingToken.status, 403);
  const wrongOrigin = await fetch(base + '/auth/logout', {
    method: 'POST',
    headers: { cookie, Origin: 'https://other.example', 'X-CSRF-Token': csrfToken },
  });
  assert.equal(wrongOrigin.status, 403);
  const logout = await fetch(base + '/auth/logout', {
    method: 'POST',
    headers: { cookie, Origin: origin.origin, 'X-CSRF-Token': csrfToken },
  });
  assert.equal(logout.status, 200);
  const afterLogout = await fetch(base + '/auth/me', { headers: { cookie } });
  assert.equal(afterLogout.status, 401);
});

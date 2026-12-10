import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const base = 'http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/v1';

test('local superadmin session persists across requests and expires on logout', async () => {
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;
  assert.ok(email && password, 'Set the local superadmin credentials before testing');
  const login = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  const logout = await fetch(base + '/auth/logout', {
    method: 'POST',
    headers: { cookie, 'X-CSRF-Token': csrfToken },
  });
  assert.equal(logout.status, 200);
  const afterLogout = await fetch(base + '/auth/me', { headers: { cookie } });
  assert.equal(afterLogout.status, 401);
});

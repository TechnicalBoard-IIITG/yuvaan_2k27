import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOpen, lockedRoute, REVEAL_AT } from '../lib/reveal.ts';

const before = REVEAL_AT - 1;

test('the reveal is 6:30 PM IST in Guwahati on 14 January 2027', () => {
  assert.equal(new Date(REVEAL_AT).toISOString(), '2027-01-14T13:00:00.000Z');
  assert.equal(isOpen({ now: REVEAL_AT - 1000, host: 'www.yuvaan.org.in', env: { NODE_ENV: 'production' } }), false);
  assert.equal(isOpen({ now: REVEAL_AT - 1, host: 'www.yuvaan.org.in', env: { NODE_ENV: 'production' } }), false);
  assert.equal(isOpen({ now: REVEAL_AT, host: 'www.yuvaan.org.in', env: { NODE_ENV: 'production' } }), true);
  assert.equal(isOpen({ now: REVEAL_AT + 1000, host: 'www.yuvaan.org.in', env: { NODE_ENV: 'production' } }), true);
});

test('hosted sites stay shut until the reveal, whatever host they are asked for', () => {
  for (const env of [{ VERCEL: '1' }, { RENDER: 'true' }, { NETLIFY: 'true' }]) {
    assert.equal(isOpen({ now: before, host: 'localhost:3000', env }), false);
    assert.equal(isOpen({ now: REVEAL_AT, host: 'www.yuvaan.org.in', env }), true);
  }
  assert.equal(isOpen({ now: before, host: 'www.yuvaan.org.in', env: { NODE_ENV: 'production' } }), false);
  assert.equal(isOpen({ now: before, host: 'localhost.evil.example', env: {} }), false);
  assert.equal(isOpen({ now: before, host: null, env: {} }), false);
});

test('developers keep the site open on their own machine and can rehearse the lock', () => {
  assert.equal(isOpen({ now: before, host: '127.0.0.1:3001', env: { NODE_ENV: 'production' } }), true);
  assert.equal(isOpen({ now: before, host: '192.168.1.4:3000', env: { NODE_ENV: 'development' } }), true);
  assert.equal(isOpen({ now: before, host: 'localhost:3000', env: { REHEARSE_LOCK: '1' } }), false);
});

test('locked links lead to the clock, to Doom or nowhere', () => {
  for (const path of ['/intro', '/clock', '/doom', '/admin', '/robots.txt']) assert.equal(lockedRoute(path), 'show');
  assert.equal(lockedRoute('/'), 'clock');
  assert.equal(lockedRoute('/doomsday'), 'clock');
  assert.equal(lockedRoute('/api/v1/auth/login'), 'refuse');
  for (const path of ['/about', '/about.rsc', '/administrator', '/introduction', '/events', '/nothing']) assert.equal(lockedRoute(path), 'trap');
});

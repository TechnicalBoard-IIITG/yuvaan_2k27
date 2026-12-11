import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';

export const root = resolve(process.env.PREVIEW_ROOT || fileURLToPath(new URL('../../.preview', import.meta.url)));
export const socket = join(root, 'publish.sock');

export function publicEnv() {
  return Object.fromEntries(['PATH', 'HOME', 'LANG', 'TMPDIR', 'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS']
    .filter(k => process.env[k]).map(k => [k, process.env[k]]));
}

async function startRelease(id) {
  if (!/^release-[a-zA-Z0-9]+$/.test(id)) throw new Error('Invalid release directory');
  const child = fork(fileURLToPath(new URL('worker.mjs', import.meta.url)), [], {
    cwd: join(root, id), execArgv: [], env: { ...publicEnv(), NODE_ENV: 'production' },
  });
  try {
    const ready = once(child, 'message', { signal: AbortSignal.timeout(60000) });
    const exited = once(child, 'exit').then(() => { throw new Error('Next.js worker exited'); });
    const [port] = await Promise.race([ready, exited]);
    const routes = JSON.parse(readFileSync(join(root, id, 'preview-routes.json'), 'utf8'));
    for (const route of routes) {
      const response = await fetch('http://127.0.0.1:' + port + route, { signal: AbortSignal.timeout(15000) });
      await response.arrayBuffer();
      if (response.status !== 200) throw new Error('Preview check failed for ' + route + ': ' + response.status);
    }
    return { port, child, id };
  } catch (error) {
    child.kill();
    throw error;
  }
}

// Only the gateway owns serving workers. Candidate builds never receive HTTP traffic
// until Next.js can serve every generated route. The socket is inside a private directory.
export async function attachPublisher(gateway, fallbackPort) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const stateFile = join(root, 'releases.json');
  let state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
  let active = state.current ? await startRelease(state.current) : null;
  let previous;
  const jobFile = join(root, 'publication.json');
  let job = existsSync(jobFile) ? JSON.parse(readFileSync(jobFile, 'utf8')) : { phase: state.current ? 'published' : 'idle' };
  function saveJob(phase, revision = null) {
    job = { phase, revision };
    writeFileSync(jobFile + '.tmp', JSON.stringify(job));
    renameSync(jobFile + '.tmp', jobFile);
  }
  if (job.phase === 'building') saveJob('failed', job.revision);
  let token;
  let busy = false;
  function revisionOf(id) {
    if (!id) return null;
    const path = join(root, id, 'revision.json');
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  }
  function status() {
    return { ...job, active: revisionOf(state.current), previous: revisionOf(state.previous),
      hasPrevious: Boolean(state.previous), busy: Boolean(token || busy) };
  }
  function build() {
    token = randomUUID();
    saveJob('building');
    const child = fork(fileURLToPath(new URL('publish.mjs', import.meta.url)), [], {
      cwd: fileURLToPath(new URL('../../', import.meta.url)), execArgv: ['--import', 'tsx'],
      env: { ...process.env, PREVIEW_JOB: token, PREVIEW_ROOT: root },
    });
    child.on('message', message => saveJob('building', message.revision));
    return new Promise(resolve => {
      child.once('error', error => console.error('Publisher failed:', error.message));
      child.once('close', code => {
        token = undefined;
        saveJob(code === 0 ? 'published' : 'failed', job.revision);
        resolve(code === 0);
      });
    });
  }
  const control = createServer(async (request, response) => {
    const reply = (code, data) => response.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    if (request.method === 'GET' && request.url === '/status') return reply(200, status());
    if (request.method !== 'POST') return reply(404, {});
    if (request.url === '/publish' || request.url === '/publish?wait') {
      if (token || busy) return reply(409, { message: 'A publication is in progress.' });
      const completion = build();
      if (request.url === '/publish') return reply(202, status());
      return reply(await completion ? 200 : 500, status());
    }
    const rollback = request.url === '/rollback';
    if (rollback && (token || busy || !state.previous)) return reply(409, { message: 'Rollback is unavailable.' });
    if (!rollback && (!/^\/release-[a-zA-Z0-9]+$/.test(request.url) || !token ||
        request.headers['x-preview-job'] !== token)) return reply(403, {});
    if (busy) return reply(409, { message: 'A release is activating.' });
    busy = true;
    let candidate;
    try {
      const id = rollback ? state.previous : request.url.slice(1);
      candidate = await startRelease(id);
      const next = { current: id, previous: state.current ?? null };
      writeFileSync(stateFile + '.tmp', JSON.stringify(next));
      renameSync(stateFile + '.tmp', stateFile);
      const retired = state.previous;
      previous?.child.kill();
      previous = active;
      active = candidate;
      state = next;
      if (rollback) {
        saveJob('published', revisionOf(id));
        reply(200, { ...status(), busy: false });
      } else response.end(id);
      if (retired && retired !== id && retired !== next.previous && /^release-[a-zA-Z0-9]+$/.test(retired)) {
        // Reclaim only superseded generated builds recorded in our own manifest.
        rm(join(root, retired), { recursive: true, force: true })
          .catch(error => console.error('Could not remove retired preview:', error.message));
      }
    } catch (error) {
      candidate?.child.kill();
      if (rollback) saveJob('failed');
      console.error('Preview activation failed:', error.message);
      reply(500, { message: 'Preview activation failed.' });
    } finally {
      busy = false;
    }
  });
  // The gateway has already acquired its TCP listener, so its previous instance
  // cannot still own this local control path for the same deployment.
  if (existsSync(socket)) unlinkSync(socket);
  control.listen(socket);
  await once(control, 'listening');
  gateway.on('close', () => { control.close(); active?.child.kill(); previous?.child.kill(); });
  return url => {
    // Tabs opened before a switch may still request immutable chunks from the prior build.
    const path = url.split('?')[0];
    if (previous && /^\/_next\/static\/[A-Za-z0-9_./~-]+$/.test(path) && !path.includes('..')) {
      const asset = path.slice('/_next/'.length);
      if (!existsSync(join(root, active.id, '.next', asset)) && existsSync(join(root, previous.id, '.next', asset))) {
        return previous.port;
      }
    }
    return active?.port ?? fallbackPort;
  };
}

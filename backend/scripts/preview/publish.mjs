import 'dotenv/config';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { prisma } from '../../src/lib/prisma.ts';
import { snapshot } from './snapshot.mjs';
import { renderFixtures } from './render.mjs';
import { connectContactForm } from './contact.mjs';
import { root, socket, publicEnv } from './runtime.mjs';

const frontend = fileURLToPath(new URL('../../../frontend/', import.meta.url));
mkdirSync(root, { recursive: true, mode: 0o700 });
const dir = mkdtempSync(join(root, 'release-'));
let activationRequested = false;
try {
  const { files, revision } = await snapshot();
  writeFileSync(join(dir, 'revision.json'), JSON.stringify(revision));
  process.send?.({ revision });
  const events = files['lib/data/festivalData.ts'].EVENTS_DATA;
  // Copy only the site's build inputs. Keep installed packages within the workspace
  // so Turbopack can resolve them without following symlinks outside its root.
  for (const input of ['app', 'components', 'lib', 'public', 'package.json', 'package-lock.json',
    'tsconfig.json', 'next.config.ts', 'eslint.config.mjs']) {
    cpSync(join(frontend, input), join(dir, input), { recursive: true });
  }
  execFileSync('cp', ['-a', '--reflink=auto', join(frontend, 'node_modules'), dir]);
  await renderFixtures(dir, files);
  await connectContactForm(dir);
  if (!events.length) {
    // With no public slugs, the generated site has no event-detail route.
    rmSync(join(dir, 'app/events/[slug]'), { recursive: true });
  }
  execFileSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    cwd: dir, stdio: 'inherit', env: { ...publicEnv(), NEXT_TELEMETRY_DISABLED: '1' },
  });
  const routes = ['/', '/events', '/schedule', '/sponsors', '/team', '/gallery', '/merchandise', '/contact',
    ...events.map(e => '/events/' + encodeURIComponent(e.slug))];
  writeFileSync(join(dir, 'preview-routes.json'), JSON.stringify(routes));
  activationRequested = true;
  await new Promise((resolve, reject) => {
    const call = request({ socketPath: socket, path: '/' + basename(dir), method: 'POST', headers: { 'x-preview-job': process.env.PREVIEW_JOB } }, async res => {
      try {
        let body = '';
        for await (const chunk of res) body += chunk;
        if (res.statusCode !== 200) throw new Error(body);
        console.log('Active preview: ' + body);
        resolve();
      } catch (error) { reject(error); }
    });
    call.on('error', reject);
    call.end();
  });
} catch (error) {
  // A lost activation reply can still mean the gateway accepted the release.
  if (!activationRequested) rmSync(dir, { recursive: true, force: true });
  throw error;
} finally {
  await prisma.$disconnect();
}

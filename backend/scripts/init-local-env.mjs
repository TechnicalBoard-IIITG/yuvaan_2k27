import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const secret = () => randomBytes(32).toString('hex');
const password = secret();
const settings = [
  'HOST=127.0.0.1',
  'PORT=8080',
  'FRONTEND_URL=http://localhost:3000',
  'POSTGRES_PASSWORD=' + password,
  'DATABASE_URL=postgresql://yuvaan:' + password + '@127.0.0.1:5433/yuvaan',
  'REDIS_URL=redis://127.0.0.1:6379',
  'SESSION_SECRET=' + secret(),
  'RESEND_API_KEY=re_local_placeholder',
  'SUPERADMIN_NAME="Local Administrator"',
  'SUPERADMIN_EMAIL=admin@yuvaan.test',
  'SUPERADMIN_PASSWORD=' + secret(),
];

try {
  writeFileSync(new URL('../.env', import.meta.url), settings.join('\n') + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  console.log('Created backend/.env with local credentials.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Using the existing backend/.env.');
}

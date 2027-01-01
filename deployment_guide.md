# Deploy the Yuvaan festival site

## Public website

The website in `frontend/` runs on its own. The Log in button also needs the accounts backend below; until that is connected, the login page says accounts are not open yet.

### Vercel

1. Import the repository and set **Root Directory** to `frontend`. Vercel detects Next.js; choose Node 24.
2. Set the production branch to `main`.
3. Add the variables below for Production, then deploy.

### Render

1. Create a **Web Service** from the repository with **Root Directory** `frontend` and the Node runtime.
2. Build command: `npm ci && npm run build`. Start command: `npm run start -- --hostname 0.0.0.0 --port $PORT`.
3. Set `NODE_VERSION` to `24`, add the variables below, then deploy.

### Variables

- `SITE_DATABASE_URL` (Neon's connection string for `site`, with **Connection pooling on**) and `ADMIN_SETUP_CODE`: see `frontend/docs/admin-panel.md`. Without them the contact form cannot save messages and `/admin` stays closed.
- `SITE_URL`: the full `https://` address used in share links and the sitemap. Only needed for a custom domain; the Vercel or Render address is picked up on its own.

After the first deploy, open `/admin` and create the owner account straight away. Check `/`, `/intro`, `/schedule` and `/contact`, then send a test message and find it in the panel.

`netlify.toml` stays for the existing Netlify site.

## Reveal on 14 January 2027

Until 6:30 PM IST on 14 January 2027 the public site only shows the intro and the countdown. Any other link opens Doom's page. `REVEAL_AT` in `frontend/lib/reveal.ts` sets the time, and the site opens by itself.

- Staff see the whole site after signing in at `/admin`. The owner can add people from the panel.
- `npm run dev` and a local production build stay open. Visit `/clock` (legacy `/doomsday` redirects here) and `/doom` to preview the two pages.
- To rehearse the lock locally, run `REHEARSE_LOCK=1 npm run start`.

## Accounts backend on Render

`render.yaml` sets up the API and its session store. Both databases live in one [Neon](https://neon.com) project: `site` for the website and `accounts` for this API.

1. In Render choose **New > Blueprint** and pick this repository.
2. Fill in the values it asks for:
   - `DATABASE_URL`: Neon's connection string for `accounts` with **Connection pooling off**, because migrations need a direct connection.
   - `FRONTEND_URL`: the website's exact address, such as `https://yuvaan.vercel.app`. Email links and login checks use it.
   - `RESEND_API_KEY` and `EMAIL_FROM`: from [Resend](https://resend.com). The sender must use a domain verified there, or mail only reaches the Resend account owner.
3. When it is live, open `https://<your-api>.onrender.com/api/v1/health`.
4. In the website's hosting settings add `BACKEND_URL` (the API address) and `SITE_PROXY_SECRET` (copy the value Render generated), then redeploy the website.
5. Create an account on the website and confirm it from the email.
6. To take registrations, open `/admin` on the website, go to Events, and set an event’s Registration to Open. Sign-ups appear under Registrations, where they can be downloaded.

The website passes account requests on to the API, so visitors only ever use the website's address. If the website moves to a new domain, update `FRONTEND_URL`.

The blueprint uses free plans for testing. Free Render services sleep when idle and Neon's free plan has usage limits, so check both before the fest.

## Festival backend on a Linux machine

This guide brings up a database-backed festival site on a Linux machine. Visitors and staff use the same address, `http://localhost:3000`. The gateway sends public pages to the current Next.js release and sends `/admin` and `/api/v1` to Express.

## First installation

Install Node.js 24 or newer, npm, Docker and the Docker Compose plugin. From the repository root, run the following commands.

```sh
cd backend
node scripts/init-local-env.mjs
docker compose up -d --wait
npm ci
npm --prefix ../frontend ci
npx --no-install prisma generate --config prisma7.config.ts
npx --no-install prisma migrate deploy --config prisma7.config.ts
npm run build
npm run bootstrap:superadmin
```

The initializer creates `backend/.env` on the first run. Keep that file private. The first staff login uses its `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD`. If you are reconnecting an existing PostgreSQL volume, use the password that created it. For real email delivery, set `RESEND_API_KEY` and `EMAIL_FROM` to your sending account and address.

Import the festival listings once you know the date of day one. The example uses February 1 in Asia/Kolkata. Imported events start as drafts. Running the importer again picks up new entries and preserves staff edits and deletions.

```sh
FESTIVAL_DAY_ONE=2027-02-01 npm run import:festival
```

## Start the site

Open two terminals in `backend/`. Run `npm start` in the first and `npm run gateway` in the second. Keep both running. Once the gateway reports that it is listening, use a third terminal in `backend/` to publish the first public release.

```sh
npm run publish:site
curl -fsS http://localhost:3000/api/v1/health
```

Open [the public site](http://localhost:3000/) and [the staff desk](http://localhost:3000/admin). A successful health check reports that the database is connected. To see a public event detail page on a fresh install, open a future event in the desk, change its status to Published and click Publish. The public release needs at least one race schedule slot on each of the two festival days.

## Updates, rollback and shutdown

Before updating an existing installation, back up PostgreSQL, the environment file and the release directory. Install dependencies from both lockfiles, generate the Prisma client, apply pending migrations and rebuild the API with the commands above. Restart the API and gateway. The gateway reads `backend/.preview/releases.json` and serves the last active release. Use Publish when you are ready to release new public content or frontend code. The CLI command `npm run publish:site` can rebuild after a code-only update.

If a publish fails, the previous site stays online. If a successful release needs to be withdrawn, choose **Roll back** in the desk. This switches the public build and keeps the edits in PostgreSQL. If you override `PREVIEW_ROOT`, give the API, CLI and gateway the same persistent directory.

Stop the API and gateway with Ctrl+C in their terminals. Run `docker compose stop` in `backend/` to stop PostgreSQL and Redis and keep their data volumes.

## Hosting and verification

The supplied gateway accepts a loopback HTTP origin. For a remote test, run `ssh -L 3000:127.0.0.1:3000 user@host` on your computer and open localhost:3000 there. A public domain requires gateway support for the external HTTPS origin, TLS termination, and Express proxy settings that allow secure session cookies behind that proxy. Verify sign-in, CSRF-protected writes and the live stream through the public URL before opening access. The GitHub workflow verifies builds and browser behavior. Publishing a release is a separate operator action.

For a full rehearsal, follow the [local testing notes](backend/LOCAL.md).

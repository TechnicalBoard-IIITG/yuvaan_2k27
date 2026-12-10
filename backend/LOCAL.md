# Local backend

From the backend directory, run the following with Node 24 or newer and Docker Compose. The initialization command preserves an existing .env. For an existing database, use the credentials originally used to create its volume.

```sh
node scripts/init-local-env.mjs
docker compose up -d --wait
npm ci
npx prisma generate --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npm run bootstrap:superadmin
npm run dev
```

Run bootstrap only for the first superadmin. Find its generated email and password in the ignored backend/.env. The local email provider key is a placeholder. Configure a working Resend key and sender if testing email delivery.

The API listens on 127.0.0.1:8080 with the generated settings. PostgreSQL listens on 127.0.0.1:5433 and Redis on 127.0.0.1:6379. Use docker compose stop to stop both data services while retaining their volumes.

With the API running, use a second terminal in backend/ to run `npm test`. It logs in using the local superadmin credentials, reads the authenticated user, logs out with a CSRF token and checks that reusing the old cookie returns HTTP 401.

## Festival gateway

Use http://localhost:3000 as the browser origin. With the API running, prepare the public site once with `npm --prefix ../frontend ci` and `npm --prefix ../frontend run build` from backend/. Start `npm run site` and `npm run gateway` in separate terminals in backend/. Use Ctrl+C in each terminal to stop that process. For frontend development, `npm --prefix ../frontend run dev -- --hostname 127.0.0.1 --port 3001` can serve the public site on the same internal port.

The gateway forwards public pages, Next.js assets and development WebSocket upgrades to port 3001. It forwards /api/v1 and /admin, including their subpaths, to Express. The current Express app returns its JSON 404 at /admin until the dashboard is implemented. FRONTEND_URL in backend/.env sets both the gateway origin and the API's accepted browser origin. Open that exact hostname and port for cookie-based actions. A 502 means the chosen upstream could not serve the request.

To verify routing and the complete login/logout flow through the gateway, run `TEST_VIA_GATEWAY=1 npm test` from backend/. CI also checks a real Next.js page and one of its production JavaScript assets through that address.

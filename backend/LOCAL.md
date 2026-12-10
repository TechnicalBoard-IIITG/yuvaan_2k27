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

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

## Import festival content

After generating the Prisma client and applying migrations, run the importer from backend/. Supply a reference date for day one. The frontend specifies February 2027 without exact dates. For example, this local rehearsal uses February 1 in Asia/Kolkata.

```sh
FESTIVAL_DAY_ONE=2027-02-01 npm run import:festival
```

Imported events start as drafts. Review their calendar dates before publishing. Day, time and registration labels retain their original wording. ProgrammeSlot keeps the home and race schedules in distinct ordered views, including slots with no matching competition. Sponsor placeholders are inactive and tagged by view. Gallery items can represent a caption awaiting its photograph.

The importer reads the frontend source literals and commits all tables together. Each fixture has a persistent import key. Re-running imports newly added identities while preserving existing edits and deletions, including renamed event slugs. A conflicting existing primary key or unique slug on the first import aborts the transaction. Changing the reference date on a rerun leaves existing event dates intact.

## Publish a database-backed preview

From backend/, keep the gateway running and use `npm run publish:site` after importing content. The publisher requires Linux, the frontend lockfile dependencies installed under frontend/node_modules, and a populated race schedule for all three days. It reads one PostgreSQL repeatable-read snapshot. Only published events with active categories get public detail URLs. A newly imported database shows zero events until one is published.

The publisher writes a disposable Next.js project under backend/.preview, transforms its data declarations, then builds it and checks each route on a private worker. The gateway switches to the candidate after those checks pass. A failed build leaves the current worker serving. The current and previous release identifiers are in backend/.preview/releases.json. Restarting the gateway loads the current release. Before the first successful publish the gateway uses the original site on port 3001.

Use a separate PREVIEW_ROOT, FRONTEND_URL and database for rehearsals. Set the same PREVIEW_ROOT on that gateway and publisher. Generated projects are local and ignored by Git.

## Public inquiries

The published /contact page posts to /api/v1/contact-inquiries with a session CSRF token and a UUID Idempotency-Key. PostgreSQL stores the sender, email, optional college, inquiry category, message and receipt time. A new submission returns 201 with its ID. Repeating the same payload and key returns the same ID with 200. Reusing that key for different content returns 409. The public form retains its draft when it cannot confirm receipt.

The event registration link opens /contact so staff can respond to an inquiry. Merchandise size selection and Done are local catalog controls for desk pickup. Neither interaction records an event registration or merchandise order.

## Staff dashboard

Open http://localhost:3000/admin and sign in with an admin or superadmin account. The desk shows the open inquiry, published event and registration counts. Select a section, search its records, then open a row for details and available actions. The Live indicator shows when the desk is receiving changes. Search and pagination stay in place as other staff or participants update records. Changes to public copy enter the next preview when staff choose Publish or run `npm run publish:site`.

Use the inquiry status action to track follow-up, registration attendance to check in participants, and the points ledger to apply signed adjustments with a reason. Standings are calculated from ledger entries. A superadmin can change eligible user roles in Users. The browser test exercises staff sign-in, inquiry triage, game creation, points and access boundaries via the gateway.

## Staff live updates

The protected /api/v1/admin/dashboard/stream endpoint uses Server-Sent Events. PostgreSQL triggers write a resource name and record ID in the same transaction as the mutation. The local stream checks for changes and revalidates the Redis session and database role every second. Each tab refreshes the affected view and overview counts through authorized endpoints. An open editor keeps its unsaved input.

Browsers reconnect with Last-Event-ID. The server replays retained changes in batches of 128. An initial connection or a cursor outside the retained 4,096-ID window requests a fresh dashboard snapshot. Session loss or a role change ends the stream and returns the tab to sign-in.

## Save, publish and roll back

The Public site controls at /admin show the active public revision, the latest saved revision and the build result. Admins and superadmins can publish a snapshot or roll back to the previous verified release. A release built before revision tracking shows “No recorded public revision” until a new build is published. Edits saved while a build runs remain pending. Registration, inquiry and other operational activity update the desk independently of publication.

The API, gateway and CLI must share PREVIEW_ROOT. The gateway runs builds against its configured database, accepts one publication at a time, and keeps serving the active release through a failed build. The CLI waits for the same gateway job to finish. Rollback switches the public site and preserves the saved database contents.

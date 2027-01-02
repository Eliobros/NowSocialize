# Project knowledge — SocializeNow

## What this is
A social network (Next.js App Router + React 19 + TypeScript + Tailwind + shadcn/ui, MongoDB).
It has posts, reels, stories, follows, likes, comments, private chat (with E2EE), groups,
notifications, push, live streaming (MediaMTX/OBS/WHIP), a school area, a dashboard, admin,
and payment ("pagamento-selo"). UI text and comments are mostly in Portuguese.

Deployment: the Next app and `/api/*` routes run on Vercel. The Socket.IO server runs on a VPS
under PM2 (`ecosystem.config.js`) in `SOCKET_ONLY=1` mode, which skips loading Next.

## Where code lives
- `app/` — Next App Router pages and `app/api/**/route.ts` API handlers.
- `components/` — React components; `components/ui/` are shadcn primitives on Radix.
- `lib/` — helper modules: `auth.ts` (JWT session), `mongodb.ts` (client promise),
  `push.ts`, `cloudinary*.js`, `s3.ts`, `live/` (streaming), `e2ee/` (crypto core + fingerprint),
  `moderation/`, `socket*.ts`, `pages.ts`, `base-url.ts`.
- `models/` — Mongoose schemas (most routes use the native `mongodb` driver directly).
- `server.js` — custom server for Socket.IO, translation proxy, and live bridge endpoints.
- `mediamtx/` — MediaMTX config snippets, hooks and `README.md` for live streaming.
- `tests/` — node:test files (`.test.mjs`), with `tests/ts-resolve-loader.mjs` to import `.ts` files.
- `scripts/` — cleanup and SQL setup scripts (Supabase collections are created by SQL).

## Commands
- Install: `npm install`
- Dev: `npm run dev` (Next dev)
- Build: `npm run build`
- Lint: `npm run lint`
- Socket server (VPS): `pm2 start ecosystem.config.js`
- Tests (each file has its own script):
  - `npm run test:dashboard`
  - `npm run test:chat-links`
  - `npm run test:moderation`
  - `npm run test:link-preview`
  - `npm run test:e2ee`
  - `npm run test:email-verification`
  - Or directly: `node --test tests/<file>.test.mjs`

## Data and services
- MongoDB URI in `MONGODB_URI`; main database is always `client.db("socializenow")`.
- Collections are written both via the native Mongo driver and Mongoose; prefer the native
  driver pattern used in most routes.
- Auth: JWT in `Authorization: Bearer <token>` (long-lived, 30 days). `lib/auth.ts` verifies
  tokens; some routes still have an inline `verifyToken` with a fallback secret.
  `JWT_SECRET` must be set.
- Storage: AWS S3 and Cloudinary. Email: Brevo/MailerSend via Nodemailer. Push: web-push.
- Live streaming: MediaMTX reads `MEDIA_SERVER_SECRET`, `MTMX_BRIDGE_USER`, `MTMX_BRIDGE_PASS`
  from the app `.env`; the VPS `mediamtx/live.env` must hold the same values. Auth/webhooks
  point at the Vercel URL, not `127.0.0.1:3002`.
- Env files: `.env` and `.env.local` (gitignored; do not commit secrets).

## Conventions and gotchas
- Path alias `@/*` maps to the project root.
- API handlers: Next `NextRequest`/`NextResponse`, `const { userId } = await params` (params is a Promise).
- `next.config.js` has `typescript.ignoreBuildErrors: true`, so `next build` does not catch type errors.
  Run `npx tsc --noEmit` if you need a type check.
- App Router dynamic pages use `app/**/page.tsx`; some API routes are shared with the custom
  `server.js` (translate, socket bridge, live endpoints).
- Tests import TypeScript modules directly with the custom loader in `tests/ts-resolve-loader.mjs`.
  Run them with `node --test` as the package scripts do.
- `components.json` configures shadcn/ui: aliases `@/components`, `@/components/ui`, `@/lib`,
  `@/lib/utils`, `@/hooks`; icon library is Lucide.
- Keep user-visible text in Portuguese to match the rest of the app.

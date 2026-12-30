# StrangerChat BD (placeholder name — rename anytime)

Anonymous, text-only random chat, built with Next.js + Socket.IO (custom Node server).

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000
# production:
npm run build && npm start
```

## Hosting — important
Realtime chat uses WebSockets, which need a **long-lived Node host**: Render, Railway, Fly.io, or a VPS.
**Vercel serverless alone cannot hold Socket.IO connections**, so do not deploy only to Vercel and expect chat to work.

### Split hosting (current setup): Vercel frontend + Render socket server
Frontend is live on Vercel: https://strangerchat-bd-sigma.vercel.app
The Socket.IO server (`server.js`) runs as a free Render web service from this same repo.

1. **Render**: New → Blueprint → select this repo (`render.yaml` is included),
   or New → Web Service with build `npm install --include=dev && npm run build`, start `npm start`,
   health check path `/`, plan **Free**. `server.js` binds `process.env.PORT` (Render sets it).
   Note: the free plan sleeps after ~15 min idle; the first visitor then waits ~30–60s for wake-up.
2. Copy the Render service URL, e.g. `https://strangerchat-bd.onrender.com`.
3. **Vercel**: project `strangerchat-bd` → Settings → Environment Variables →
   add `NEXT_PUBLIC_SOCKET_URL` = the Render URL (Production), then redeploy.
   The frontend connects to that URL when set; unset = same-origin (local dev unchanged).
4. **CORS**: the socket server only accepts connections from
   `https://strangerchat-bd-sigma.vercel.app` and localhost by default.
   Override with the `CORS_ORIGIN` env var on Render (comma-separated) if the frontend domain changes.

Alternative: deploy the whole app (Next + server.js) to Render/Railway/VPS as one service —
then no env vars are needed at all.

## Features
- Landing with live online counter, dark/light theme, EN/Bangla toggle for main UI
- Pre-chat gate: rules, 18+ checkbox, region (Worldwide / Only Bangladesh), up to 3 interests with soft fallback
- Server matching queue (region + interests, blocked-pair avoidance, presence count)
- Chat: Chat ID, icebreakers, typing indicator, Seen receipt, emoji picker, Next (Esc twice), End-chat confirm, ended screen with transcript
- Save chat (localStorage, 72h expiry), copy Chat ID, Report (appended to `data/reports.jsonl`), Block (localStorage + server rematch avoidance)
- Settings: theme, region, auto-connect, sounds, desktop notifications
- Anti-spam: 20 messages / 10s rate limit, 1000-char cap, basic profanity masking
- Terms / Privacy / About / Chat safely pages

## Honest stubs / next steps
- **Account is a local stub**: display name stored on-device only. Real username/password accounts + friends sync across devices are NOT implemented.
- Add-as-friend / friend chat: not implemented (saved chats + block are).
- Auto-translate incoming messages: not implemented.
- Reports are a local JSONL file — use a real database + admin review queue before public launch.
- Before launch: proper moderation, IP ban enforcement, CAPTCHA/anti-bot, legal review of Terms/Privacy.

## Test
```bash
PORT=3100 npm run dev   # in one terminal
PORT=3100 npm run test:socket
```
Proves: match → typing → message → seen → next/partner_left → rematch → blocked pair does not rematch.

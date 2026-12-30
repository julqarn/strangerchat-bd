// StrangerChat BD — custom Node server: Next.js + Socket.IO realtime matching.
// Run: npm run dev  (or npm run build && npm start)
// NOTE: WebSockets need a long-lived Node host (Render/Railway/VPS/Fly).
// Vercel serverless alone cannot hold Socket.IO connections.
const { createServer } = require('http');
const { parse } = require('url');
const fs = require('fs');
const path = require('path');
const next = require('next');
const { Server } = require('socket.io');

const port = parseInt(process.env.PORT || '3000', 10);
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

const PROFANITY = ['fuck', 'shit', 'bitch', 'asshole'];
function clean(text) {
  let t = String(text || '').slice(0, 1000);
  for (const w of PROFANITY) t = t.replace(new RegExp(w, 'gi'), '*'.repeat(w.length));
  return t;
}
function chatId() {
  const h = () => Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `${h()}-${h()}`;
}

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res, parse(req.url, true)));
  // CORS: split hosting — frontend on Vercel, this socket server on Render.
  // Override/extend with CORS_ORIGIN (comma-separated) in the host's env vars.
  const corsOrigins = (process.env.CORS_ORIGIN ||
    'https://strangerchat-bd-sigma.vercel.app,http://localhost:3000,http://127.0.0.1:3000')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const io = new Server(server, { cors: { origin: corsOrigins } });

  // socketId -> { clientId, region, interests:Set, blocked:Set, partner, chatId, queueSince, msgTimes:[] }
  const users = new Map();
  let queue = []; // socketIds waiting

  const broadcastCount = () => io.emit('online_count', users.size);
  const inQueue = (id) => queue.includes(id);
  const removeFromQueue = (id) => { queue = queue.filter((q) => q !== id); };

  function compatible(a, b) {
    if (a === b) return false;
    const ua = users.get(a), ub = users.get(b);
    if (!ua || !ub || ua.partner || ub.partner) return false;
    if (ua.clientId === ub.clientId) return false;
    if (ua.blocked.has(ub.clientId) || ub.blocked.has(ua.clientId)) return false;
    // Region: "bd" users only match each other or "world" users who accept anyone?
    // Keep it simple & predictable: bd matches bd; world matches anyone.
    if (ua.region === 'bd' && ub.region !== 'bd') return false;
    if (ub.region === 'bd' && ua.region !== 'bd') return false;
    return true;
  }
  function sharedInterests(a, b) {
    const ua = users.get(a), ub = users.get(b);
    return [...ua.interests].filter((i) => ub.interests.has(i));
  }

  function tryMatch(socketId) {
    const me = users.get(socketId);
    if (!me || me.partner) return false;
    const candidates = queue.filter((id) => compatible(socketId, id));
    if (!candidates.length) return false;
    // Prefer shared interests; after 8s waiting, soft-fallback to anyone.
    const waited = Date.now() - me.queueSince;
    let pick = candidates.find((id) => sharedInterests(socketId, id).length > 0);
    if (!pick && (me.interests.size === 0 || waited > 8000)) pick = candidates[0];
    if (!pick) return false;

    removeFromQueue(socketId); removeFromQueue(pick);
    const partner = users.get(pick);
    const id = chatId();
    me.partner = pick; partner.partner = socketId;
    me.chatId = id; partner.chatId = id;
    const common = sharedInterests(socketId, pick);
    io.to(socketId).emit('matched', { chatId: id, commonInterests: common, partnerKey: partner.clientId });
    io.to(pick).emit('matched', { chatId: id, commonInterests: common, partnerKey: me.clientId });
    return true;
  }

  // Periodic fallback sweep so interest-waiters eventually match anyone.
  setInterval(() => { [...queue].forEach((id) => tryMatch(id)); }, 2000);

  function endPair(socketId, notifyPartner = true) {
    const me = users.get(socketId);
    if (!me) return;
    removeFromQueue(socketId);
    if (me.partner) {
      const p = users.get(me.partner);
      if (p) { p.partner = null; p.chatId = null; if (notifyPartner) io.to(me.partner).emit('partner_left'); }
      me.partner = null; me.chatId = null;
    }
  }

  io.on('connection', (socket) => {
    users.set(socket.id, {
      clientId: socket.id, region: 'world', interests: new Set(),
      blocked: new Set(), partner: null, chatId: null, queueSince: 0, msgTimes: [],
    });
    broadcastCount();

    socket.on('join_queue', (data = {}) => {
      const me = users.get(socket.id);
      if (!me) return;
      endPair(socket.id);
      me.clientId = String(data.clientId || socket.id).slice(0, 64);
      me.region = data.region === 'bd' ? 'bd' : 'world';
      me.interests = new Set((Array.isArray(data.interests) ? data.interests : []).slice(0, 3).map((s) => String(s).toLowerCase().trim()).filter(Boolean));
      me.blocked = new Set((Array.isArray(data.blocked) ? data.blocked : []).map(String));
      me.queueSince = Date.now();
      if (!inQueue(socket.id)) queue.push(socket.id);
      socket.emit('queued');
      tryMatch(socket.id);
    });

    socket.on('send_message', (data = {}, ack) => {
      const me = users.get(socket.id);
      if (!me || !me.partner) return;
      const now = Date.now();
      me.msgTimes = me.msgTimes.filter((t) => now - t < 10000);
      if (me.msgTimes.length >= 20) { socket.emit('rate_limited'); return; }
      const text = clean(data.text).trim();
      if (!text) return;
      me.msgTimes.push(now);
      const msg = { id: String(data.id || now), text, ts: now };
      io.to(me.partner).emit('receive_message', msg);
      if (typeof ack === 'function') ack({ ok: true, id: msg.id });
    });

    socket.on('typing', (isTyping) => {
      const me = users.get(socket.id);
      if (me && me.partner) io.to(me.partner).emit('partner_typing', !!isTyping);
    });

    socket.on('message_seen', (id) => {
      const me = users.get(socket.id);
      if (me && me.partner) io.to(me.partner).emit('message_seen', String(id));
    });

    socket.on('leave_chat', () => endPair(socket.id));

    socket.on('report', (data = {}) => {
      try {
        const dir = path.join(__dirname, 'data');
        fs.mkdirSync(dir, { recursive: true });
        const entry = {
          at: new Date().toISOString(), chatId: String(data.chatId || ''),
          reason: String(data.reason || '').slice(0, 200),
          transcript: Array.isArray(data.transcript) ? data.transcript.slice(-100) : [],
        };
        fs.appendFileSync(path.join(dir, 'reports.jsonl'), JSON.stringify(entry) + '\n');
        socket.emit('report_saved');
      } catch (e) { socket.emit('report_failed'); }
    });

    socket.on('disconnect', () => {
      endPair(socket.id);
      users.delete(socket.id);
      broadcastCount();
    });
  });

  server.listen(port, () => console.log(`> StrangerChat BD ready on http://localhost:${port} (${dev ? 'dev' : 'production'})`));
});

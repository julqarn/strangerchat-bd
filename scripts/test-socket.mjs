// Two-client socket test: match -> message -> typing -> seen -> next -> rematch -> end.
// Usage: PORT=3100 node scripts/test-socket.mjs  (server must be running on PORT)
import { io } from 'socket.io-client';
const PORT = process.env.PORT || '3000';
const url = `http://localhost:${PORT}`;
const wait = (sock, ev, ms = 8000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error(`timeout waiting ${ev}`)), ms);
  sock.once(ev, (d) => { clearTimeout(t); res(d); });
});
const a = io(url), b = io(url), c = io(url);
const log = [];
try {
  await Promise.all([wait(a, 'connect'), wait(b, 'connect'), wait(c, 'connect')]);
  log.push('connected x3');
  const aMatch = wait(a, 'matched'), bMatch = wait(b, 'matched');
  a.emit('join_queue', { clientId: 'test-a', region: 'bd', interests: ['cricket'], blocked: [] });
  b.emit('join_queue', { clientId: 'test-b', region: 'bd', interests: ['cricket'], blocked: [] });
  const [ma, mb] = await Promise.all([aMatch, bMatch]);
  if (ma.chatId !== mb.chatId) throw new Error('chatId mismatch');
  log.push(`matched ${ma.chatId} common=${ma.commonInterests.join(',')}`);

  const bTyping = wait(b, 'partner_typing');
  a.emit('typing', true);
  if ((await bTyping) !== true) throw new Error('typing failed');
  log.push('typing ok');

  const bMsg = wait(b, 'receive_message');
  const aSeen = wait(a, 'message_seen');
  a.emit('send_message', { id: 'm1', text: 'hello stranger' });
  const msg = await bMsg;
  if (msg.text !== 'hello stranger') throw new Error('message text mismatch');
  b.emit('message_seen', msg.id);
  await aSeen;
  log.push('message + seen ok');

  // A presses Next; B should get partner_left; C waiting should match A.
  const bLeft = wait(b, 'partner_left');
  c.emit('join_queue', { clientId: 'test-c', region: 'bd', interests: [], blocked: [] });
  await new Promise((r) => setTimeout(r, 300));
  const aRematch = wait(a, 'matched'), cMatch = wait(c, 'matched');
  a.emit('leave_chat');
  await bLeft;
  log.push('partner_left ok');
  a.emit('join_queue', { clientId: 'test-a', region: 'bd', interests: [], blocked: [] });
  const [ma2, mc] = await Promise.all([aRematch, cMatch]);
  if (ma2.chatId !== mc.chatId) throw new Error('rematch chatId mismatch');
  log.push(`rematched ${ma2.chatId}`);

  // Blocked pair must not rematch: B blocks A, both queue, no match in 2.5s.
  a.emit('leave_chat'); c.emit('leave_chat');
  await new Promise((r) => setTimeout(r, 300));
  let wronglyMatched = false;
  a.once('matched', () => { wronglyMatched = true; });
  b.once('matched', () => { wronglyMatched = true; });
  a.emit('join_queue', { clientId: 'test-a', region: 'bd', interests: [], blocked: [] });
  b.emit('join_queue', { clientId: 'test-b', region: 'bd', interests: [], blocked: ['test-a'] });
  await new Promise((r) => setTimeout(r, 2500));
  if (wronglyMatched) throw new Error('blocked pair rematched');
  log.push('block avoidance ok');

  console.log('PASS\n' + log.join('\n'));
} catch (e) {
  console.error('FAIL', e.message, '\n' + log.join('\n'));
  process.exitCode = 1;
} finally { a.disconnect(); b.disconnect(); c.disconnect(); }

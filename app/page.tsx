'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

type Msg = { id: string; from: 'me' | 'them' | 'sys'; text: string; ts: number; seen?: boolean };
type Screen = 'home' | 'gate' | 'waiting' | 'chat' | 'ended';
type SavedChat = { chatId: string; at: number; messages: Msg[] };

const TOPICS = ['Music','Cricket','Football','Movies','Anime','Gaming','Books','Travel','Food','Coding','Photography','Art','Poetry','History','Science','Fashion','Fitness','Nature','Pets','Study','Technology','Memes','Bangla songs','K-pop','Chess','Tea','Coffee','Rain','Dhaka','Chittagong','Sylhet','Khulna','Village life'];
const ICEBREAKERS = ["What's the best thing that happened today?", 'Tea or coffee, and how do you take it?', 'Which city are you from, and what is it like?', 'What song is stuck in your head right now?'];
const EMOJI: Record<string, string[]> = {
  Smileys: ['😀','😂','🥰','😍','😎','🤔','😴','🥳','😭','😡','🙄','😴'],
  Gestures: ['👍','👎','👏','🙏','👋','✌️','🤝','💪'],
  Hearts: ['❤️','🧡','💛','💚','💙','💜','🖤','💔'],
  Nature: ['🐱','🐶','🌧️','☀️','🌙','⭐','🌸','🍀'],
  Food: ['🍵','☕','🍚','🍔','🍕','🥭','🍰','🌶️'],
  Fun: ['⚽','🏏','🎮','🎵','🎬','📚','✈️','🏆'],
};
const T = {
  en: { tagline: 'Talk to one random stranger.', online: 'people online now', start: 'Start chatting', sub: 'Anonymous · Text only · No sign-up needed', before: 'Before you start', who: 'Who to meet', world: 'Worldwide', bd: 'Only Bangladesh', interests: 'Match by interests (max 3)', agree: 'I am 18 or older and I accept the Terms and Privacy Policy', back: 'Back', connecting: 'Connecting you to a stranger…', cancel: 'Cancel', chatting: 'Chatting with a stranger', typing: 'Stranger is typing…', placeholder: 'Type a message…', next: 'Next', sure: 'Sure?', ended: 'Chat ended', newChat: 'New chat', home: 'Home' },
  bn: { tagline: 'একজন অচেনা মানুষের সঙ্গে কথা বলুন।', online: 'জন এখন অনলাইনে', start: 'চ্যাট শুরু করুন', sub: 'নামহীন · শুধু লেখা · সাইন-আপ লাগবে না', before: 'শুরু করার আগে', who: 'কার সঙ্গে দেখা হবে', world: 'সারা বিশ্ব', bd: 'শুধু বাংলাদেশ', interests: 'আগ্রহ অনুযায়ী মিল (সর্বোচ্চ ৩টি)', agree: 'আমার বয়স ১৮ বা তার বেশি এবং আমি শর্তাবলি ও গোপনীয়তা নীতি মানছি', back: 'ফিরে যান', connecting: 'একজন অচেনা মানুষের সঙ্গে যুক্ত করা হচ্ছে…', cancel: 'বাতিল', chatting: 'অচেনা মানুষের সঙ্গে চ্যাট', typing: 'অচেনা মানুষ লিখছেন…', placeholder: 'বার্তা লিখুন…', next: 'পরের জন', sure: 'নিশ্চিত?', ended: 'চ্যাট শেষ', newChat: 'নতুন চ্যাট', home: 'হোম' },
};

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
function load<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

export default function Home() {
  const [screen, setScreen] = useState<Screen>('home');
  const [online, setOnline] = useState(0);
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [theme, setTheme] = useState<'dark' | 'light' | 'auto'>('dark');
  const [region, setRegion] = useState<'world' | 'bd'>('bd');
  const [interests, setInterests] = useState<string[]>([]);
  const [customInterest, setCustomInterest] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [chatId, setChatId] = useState('');
  const [partnerKey, setPartnerKey] = useState('');
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [modal, setModal] = useState<null | 'settings' | 'options' | 'emoji' | 'end' | 'saved' | 'account'>(null);
  const [autoConnect, setAutoConnect] = useState(false);
  const [sounds, setSounds] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [nextArmed, setNextArmed] = useState(false);
  const [savedChats, setSavedChats] = useState<SavedChat[]>([]);
  const [username, setUsername] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef({ screen, autoConnect, sounds, alerts });
  stateRef.current = { screen, autoConnect, sounds, alerts };
  const t = T[lang];

  const beep = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.12);
    } catch {}
  }, []);

  useEffect(() => {
    setLang(load('sc-lang', 'en')); setTheme(load('sc-theme', 'dark'));
    setRegion(load('sc-region', 'bd')); setInterests(load('sc-interests', []));
    setAutoConnect(load('sc-auto', false)); setSounds(load('sc-sounds', false)); setAlerts(load('sc-alerts', false));
    setUsername(load('sc-username', ''));
    const cutoff = Date.now() - 72 * 3600 * 1000;
    const saved = (load<SavedChat[]>('sc-saved', [])).filter((c) => c.at > cutoff);
    setSavedChats(saved); save('sc-saved', saved);
    if (!localStorage.getItem('sc-client-id')) save('sc-client-id', uid());

    // Split hosting: frontend on Vercel, Socket.IO server on Render.
    // Set NEXT_PUBLIC_SOCKET_URL in Vercel to the Render service URL;
    // unset = same-origin (local dev / single-host deploy unchanged).
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
    const socket = socketUrl ? io(socketUrl) : io();
    socketRef.current = socket;
    socket.on('online_count', (n: number) => setOnline(n));
    socket.on('matched', (d: { chatId: string; commonInterests: string[]; partnerKey: string }) => {
      setChatId(d.chatId); setPartnerKey(d.partnerKey); setPartnerTyping(false); setNextArmed(false);
      setMessages([{ id: uid(), from: 'sys', ts: Date.now(), text: `Chat ID ${d.chatId} · You're chatting with a random stranger. Say hi! Never share personal info.${d.commonInterests.length ? ` You both like: ${d.commonInterests.join(', ')}.` : ''}` }]);
      setScreen('chat');
    });
    socket.on('receive_message', (m: { id: string; text: string; ts: number }) => {
      setMessages((prev) => [...prev, { id: m.id, from: 'them', text: m.text, ts: m.ts }]);
      socket.emit('message_seen', m.id);
      if (stateRef.current.sounds) beep();
      if (stateRef.current.alerts && document.hidden && Notification.permission === 'granted') new Notification('StrangerChat BD', { body: 'New message from a stranger' });
    });
    socket.on('partner_typing', (v: boolean) => setPartnerTyping(v));
    socket.on('message_seen', () => setMessages((prev) => prev.map((m) => (m.from === 'me' ? { ...m, seen: true } : m))));
    socket.on('partner_left', () => {
      setPartnerTyping(false);
      setMessages((prev) => [...prev, { id: uid(), from: 'sys', ts: Date.now(), text: 'Stranger has left the chat.' }]);
      if (stateRef.current.autoConnect) joinQueue();
      else setScreen('ended');
    });
    socket.on('rate_limited', () => setMessages((prev) => [...prev, { id: uid(), from: 'sys', ts: Date.now(), text: 'Slow down — too many messages.' }]));
    return () => { socket.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.body.classList.toggle('light', !dark);
    save('sc-theme', theme);
  }, [theme]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, partnerTyping]);

  const joinQueue = useCallback(() => {
    setScreen('waiting'); setMessages([]); setChatId(''); setPartnerKey('');
    socketRef.current?.emit('join_queue', {
      clientId: load('sc-client-id', uid()), region, interests,
      blocked: load<string[]>('sc-blocked', []),
    });
  }, [region, interests]);

  function toggleInterest(topic: string) {
    setInterests((prev) => {
      const next = prev.includes(topic) ? prev.filter((x) => x !== topic) : prev.length >= 3 ? prev : [...prev, topic];
      save('sc-interests', next); return next;
    });
  }
  function send(text?: string) {
    const value = (text ?? input).trim();
    if (!value || screen !== 'chat') return;
    const id = uid();
    socketRef.current?.emit('send_message', { id, text: value });
    socketRef.current?.emit('typing', false);
    setMessages((prev) => [...prev, { id, from: 'me', text: value, ts: Date.now() }]);
    setInput('');
  }
  function onInput(v: string) {
    setInput(v);
    socketRef.current?.emit('typing', v.length > 0);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socketRef.current?.emit('typing', false), 1500);
  }
  function doNext() {
    socketRef.current?.emit('leave_chat');
    setNextArmed(false);
    joinQueue();
  }
  function endChat() {
    socketRef.current?.emit('leave_chat');
    setModal(null); setScreen('ended');
  }
  function saveChat() {
    if (!messages.some((m) => m.from !== 'sys')) return;
    const entry: SavedChat = { chatId: chatId || 'unknown', at: Date.now(), messages };
    const next = [entry, ...savedChats].slice(0, 20);
    setSavedChats(next); save('sc-saved', next);
    alert('Chat saved on this device only (auto-deleted after 72 hours).');
  }
  function reportChat() {
    socketRef.current?.emit('report', { chatId, reason: 'user report', transcript: messages });
    alert('Thanks — this chat was reported for safety review.');
    setModal(null);
  }
  function blockPartner() {
    if (partnerKey) {
      const blocked = load<string[]>('sc-blocked', []);
      if (!blocked.includes(partnerKey)) save('sc-blocked', [...blocked, partnerKey]);
    }
    alert('Blocked. You will not be matched with this person again on this device.');
    setModal(null); endChat();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && stateRef.current.screen === 'chat') {
        if (nextArmed) doNext(); else setNextArmed(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextArmed, region, interests]);

  const topbar = (
    <div className="topbar">
      <div className="logo"><span className="dot" /> StrangerChat BD</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="iconbtn" onClick={() => { const l = lang === 'en' ? 'bn' : 'en'; setLang(l); save('sc-lang', l); }}>{lang === 'en' ? 'বাংলা' : 'English'}</button>
        <button className="iconbtn" onClick={() => setModal('saved')}>Saved chats{savedChats.length ? ` (${savedChats.length})` : ''}</button>
        <button className="iconbtn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀️ Light' : '🌙 Dark'}</button>
        <button className="iconbtn" onClick={() => setModal('account')}>{username ? `👤 ${username}` : 'Log in'}</button>
      </div>
    </div>
  );

  const settingsModal = modal === 'settings' && (
    <div className="modalBack" onClick={() => setModal(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <div className="toggleRow"><span>Theme</span>
          <span>{(['light', 'dark', 'auto'] as const).map((x) => <button key={x} className={`chip ${theme === x ? 'on' : ''}`} onClick={() => setTheme(x)}>{x}</button>)}</span></div>
        <div className="toggleRow"><span>{t.who}</span>
          <span><button className={`chip ${region === 'world' ? 'on' : ''}`} onClick={() => { setRegion('world'); save('sc-region', 'world'); }}>{t.world}</button>{' '}
          <button className={`chip ${region === 'bd' ? 'on' : ''}`} onClick={() => { setRegion('bd'); save('sc-region', 'bd'); }}>{t.bd}</button></span></div>
        <div className="toggleRow"><span>Auto-connect next chat</span><input type="checkbox" checked={autoConnect} onChange={(e) => { setAutoConnect(e.target.checked); save('sc-auto', e.target.checked); }} /></div>
        <div className="toggleRow"><span>Sounds</span><input type="checkbox" checked={sounds} onChange={(e) => { setSounds(e.target.checked); save('sc-sounds', e.target.checked); }} /></div>
        <div className="toggleRow"><span>Message alerts</span><input type="checkbox" checked={alerts} onChange={async (e) => { setAlerts(e.target.checked); save('sc-alerts', e.target.checked); if (e.target.checked && Notification.permission === 'default') await Notification.requestPermission(); }} /></div>
        <p className="muted">Interests: {interests.join(', ') || 'none'} (change on the start screen). Saved chats live only on this device.</p>
        <button className="menuBtn" onClick={() => setModal(null)}>Close</button>
      </div>
    </div>
  );

  const savedModal = modal === 'saved' && (
    <div className="modalBack" onClick={() => setModal(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Saved chats</h2>
        <p className="muted">Saved on this device only. Deleted automatically after 72 hours.</p>
        {savedChats.length === 0 && <p className="muted">No saved chats yet.</p>}
        {savedChats.map((c, i) => (
          <div className="savedItem" key={i}>
            <strong>{c.chatId}</strong> · {new Date(c.at).toLocaleString()} · {c.messages.filter((m) => m.from !== 'sys').length} messages
            <div className="muted">{c.messages.filter((m) => m.from !== 'sys').slice(-1)[0]?.text || ''}</div>
            <button className="chip" onClick={() => { const next = savedChats.filter((_, j) => j !== i); setSavedChats(next); save('sc-saved', next); }}>Delete</button>
          </div>
        ))}
        <button className="menuBtn" onClick={() => setModal(null)}>Close</button>
      </div>
    </div>
  );

  const accountModal = modal === 'account' && (
    <div className="modalBack" onClick={() => setModal(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Account (local stub)</h2>
        <p className="muted">Anonymous by default — no account needed to chat. This demo stores only a display name on this device; real username/password accounts with cross-device sync are a next step and are <strong>not</strong> implemented yet. Never share personal info in chat.</p>
        <input type="text" placeholder="Display name (only you see it)" value={username} onChange={(e) => setUsername(e.target.value)} />
        <button className="menuBtn" onClick={() => { save('sc-username', username.trim()); setModal(null); }}>Save name on this device</button>
        <button className="menuBtn" onClick={() => setModal(null)}>Close</button>
      </div>
    </div>
  );

  if (screen === 'chat' || screen === 'waiting') {
    return (
      <div className="chatbox">
        <div className="chathead">
          <strong>{screen === 'waiting' ? t.connecting : t.chatting}</strong>
          <span className="online">● {online.toLocaleString()} {t.online}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button className="iconbtn" onClick={() => setModal('settings')}>⚙️ Settings</button>
            <button className="iconbtn" onClick={() => setModal('options')}>⋮ Options</button>
          </span>
        </div>
        <div className="messages">
          {screen === 'waiting' && <p className="sysline">{t.connecting}<br />If nobody shares your interests, we match you with anyone so you never wait long.</p>}
          {messages.map((m) => m.from === 'sys'
            ? <div key={m.id} className="sysline">{m.text}</div>
            : <div key={m.id} className={`bubble ${m.from}`}>{m.text}</div>)}
          {messages.filter((m) => m.from === 'me').slice(-1)[0]?.seen && <div className="seen">Seen</div>}
          {screen === 'chat' && messages.filter((m) => m.from !== 'sys').length === 0 && (
            <div className="ice">{ICEBREAKERS.map((q) => <button key={q} className="chip" onClick={() => send(q)}>{q}</button>)}</div>
          )}
          {partnerTyping && <div className="typing">{t.typing}</div>}
          <div ref={bottomRef} />
        </div>
        {screen === 'waiting' ? (
          <div className="composer"><button className="nextbtn" onClick={() => { socketRef.current?.emit('leave_chat'); setScreen('home'); }}>{t.cancel}</button></div>
        ) : (
          <div className="composer">
            <button className="nextbtn" title="Next stranger (Esc twice)" onClick={() => (nextArmed ? doNext() : setNextArmed(true))}>{nextArmed ? t.sure : t.next}</button>
            <button className="iconbtn" onClick={() => setModal(modal === 'emoji' ? null : 'emoji')}>😀</button>
            <input type="text" value={input} maxLength={1000} placeholder={t.placeholder}
              onChange={(e) => onInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
            <button className="sendbtn" onClick={() => send()}>Send ➤</button>
          </div>
        )}
        {modal === 'emoji' && (
          <div className="card" style={{ marginTop: 10 }}>
            {Object.entries(EMOJI).map(([cat, list]) => (
              <div key={cat}><div className="muted" style={{ fontSize: 13, margin: '8px 0 4px' }}>{cat}</div>
                <div className="emojiGrid">{list.map((e) => <button key={e} onClick={() => onInput(input + e)}>{e}</button>)}</div></div>
            ))}
          </div>
        )}
        {modal === 'options' && (
          <div className="modalBack" onClick={() => setModal(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Chat options</h2>
            <button className="menuBtn" onClick={() => { saveChat(); setModal(null); }}>💾 Save this chat (this device only)</button>
            <button className="menuBtn" onClick={() => { navigator.clipboard?.writeText(chatId); alert(`Chat ID copied: ${chatId}`); setModal(null); }}>📋 Copy chat ID</button>
            <button className="menuBtn" onClick={reportChat}>🚩 Report this chat</button>
            <button className="menuBtn" onClick={blockPartner}>⛔ Block this person</button>
            <button className="menuBtn" onClick={() => setModal('end')}>✖ End chat</button>
            <button className="menuBtn" onClick={() => setModal(null)}>Close</button>
          </div></div>
        )}
        {modal === 'end' && (
          <div className="modalBack"><div className="modal">
            <h2>End this chat?</h2>
            <p className="muted">The chat is deleted when you both leave. Save it first if you want to keep it.</p>
            <button className="menuBtn" onClick={() => { saveChat(); endChat(); }}>Save chat &amp; leave</button>
            <button className="menuBtn" onClick={() => setModal(null)}>Stay</button>
            <button className="menuBtn" onClick={endChat}>Leave</button>
          </div></div>
        )}
        {settingsModal}{savedModal}{accountModal}
      </div>
    );
  }

  if (screen === 'ended') {
    return (
      <div className="wrap">{topbar}
        <div className="card" style={{ textAlign: 'center' }}>
          <h1>{t.ended}</h1>
          <p className="muted">Chat ID {chatId || '—'} · <span className="online">● {online.toLocaleString()} {t.online}</span></p>
          <button className="bigstart" onClick={joinQueue}>{t.newChat}</button>{' '}
          <button className="iconbtn" onClick={() => setScreen('home')}>{t.home}</button>
          <div style={{ marginTop: 14 }}>
            <button className="chip" onClick={saveChat}>💾 Save this chat</button>{' '}
            <button className="chip" onClick={reportChat}>🚩 Report</button>{' '}
            <button className="chip" onClick={blockPartner}>⛔ Block</button>
          </div>
        </div>
        <div className="card">
          <h3>Transcript</h3>
          {messages.map((m) => <p key={m.id} className={m.from === 'sys' ? 'muted' : ''}><strong>{m.from === 'me' ? 'You' : m.from === 'them' ? 'Stranger' : '·'}</strong> {m.text}</p>)}
        </div>
        {settingsModal}{savedModal}{accountModal}
      </div>
    );
  }

  if (screen === 'gate') {
    return (
      <div className="wrap">{topbar}
        <div className="card">
          <h1>{t.before}</h1>
          <ul className="rules">
            <li>🔞 18+ only.</li>
            <li>📵 Do not ask for phone numbers or social media.</li>
            <li>🚫 No spam or ads. No harassment. No sexual talk.</li>
            <li>🧑 Humans only — no bots or AI agents chatting for you.</li>
            <li>💸 We never ask for money. Never share personal info.</li>
          </ul>
          <h3>{t.who}</h3>
          <div className="radioRow">
            <label><input type="radio" name="region" checked={region === 'world'} onChange={() => { setRegion('world'); save('sc-region', 'world'); }} /> 🌍 {t.world}</label>
            <label><input type="radio" name="region" checked={region === 'bd'} onChange={() => { setRegion('bd'); save('sc-region', 'bd'); }} /> 🇧🇩 {t.bd}</label>
          </div>
          <h3>{t.interests} <span className="muted">({interests.length}/3)</span></h3>
          <div className="chips">
            {TOPICS.map((topic) => <button key={topic} className={`chip ${interests.includes(topic) ? 'on' : ''}`} onClick={() => toggleInterest(topic)}>{topic}</button>)}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="text" placeholder="Add your own, e.g. cricket" value={customInterest} onChange={(e) => setCustomInterest(e.target.value)} />
            <button className="iconbtn" onClick={() => { const v = customInterest.trim(); if (v) { toggleInterest(v); setCustomInterest(''); } }}>Add</button>
          </div>
          <p className="muted">If nobody shares an interest, you are matched with anyone so you never wait long.</p>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: '16px 0' }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t.agree} (<a href="/terms">Terms</a> · <a href="/privacy">Privacy</a>)</span>
          </label>
          <button className="iconbtn" onClick={() => setScreen('home')}>← {t.back}</button>{' '}
          <button className="bigstart" disabled={!agreed} onClick={joinQueue}>{t.start} →</button>
        </div>
        {settingsModal}{savedModal}{accountModal}
      </div>
    );
  }

  return (
    <div className="wrap">{topbar}
      <div className="hero">
        <div className="online">● {online.toLocaleString()} {t.online}</div>
        <h1>{t.tagline}</h1>
        <p className="muted">{t.sub}</p>
        <button className="bigstart" onClick={() => setScreen('gate')}>{t.start} →</button>
        <div className="badges">
          <span className="badge">🔒 Private · Text only</span>
          <span className="badge">🗑️ Chat deleted when both leave</span>
          <span className="badge">🔞 18+ only</span>
          <span className="badge">🇧🇩 Bangladesh ↔ 🌍 World</span>
        </div>
        <p className="muted" style={{ marginTop: 20 }}>
          Only reported chats are kept for safety review. Saved chats and friends stay on your device, not with us.
        </p>
      </div>
      <div className="footer">
        <a href="/about">About</a>·<a href="/safety">Chat safely</a>·<a href="/terms">Terms</a>·<a href="/privacy">Privacy</a>
        <div style={{ marginTop: 8 }}>StrangerChat BD — a placeholder name, rename it anytime.</div>
      </div>
      {settingsModal}{savedModal}{accountModal}
    </div>
  );
}

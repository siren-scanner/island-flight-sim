// Multiplayer: rooms, sending your aircraft to the others and smoothing out theirs. No drawing here.
// planes/ROOM/PLAYER holds one aircraft: name, craft, mode, open room or not, kills, and s, its packed position. A room exists while somebody is in it.
const Net = (() => {
  const SDK = 'js/firebase-12.19.0/';
  const MOST = 6, DELAY = .2, CODE = /^[A-Z2-9]{5}$/, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ready = typeof ONLINE !== 'undefined' && !!ONLINE && !(typeof window !== 'undefined' && window.claude);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, now = () => performance.now() / 1000;
  const CRASH = ['', 'shot', 'collide', 'water', 'ground', 'object', 'hard'];

  // ---------- one aircraft as a short line of numbers ----------
  function pack(s, t, hp, fire) {
    const r = (v, k) => Math.round(v * k) / k;
    return [Math.round(t * 1000), ...s.p.map(v => r(v, 10)), ...s.q.map(v => Math.round(v * 1000)), ...s.v.map(v => r(v, 10)), ...[s.rpm, s.ctl.x, s.ctl.y, s.ctl.r, s.gear, s.air].map(v => Math.round(v * 50)), r(s.flapPos, 10), s.ground ? 1 : 0, Math.ceil(hp), fire ? 1 : 0, Math.max(CRASH.indexOf(s.crashed || ''), 0), World.chart].join();
  }
  function unpack(line) { // null for anything that is not a sensible aircraft
    if (typeof line !== 'string' || line.length > 200) return null;
    const a = line.split(',').map(Number); if (a.length !== 23 || !World.charts[a[22]] || !a.every(Number.isFinite)) return null;
    const q = a.slice(4, 8), n = Math.hypot(...q); if (n < 500 || n > 1500 || Math.abs(a[1]) > 200000 || Math.abs(a[2]) > 40000 || Math.abs(a[3]) > 200000 || Math.hypot(...a.slice(8, 11)) > 900) return null;
    const u = v => clamp(v / 50, -1, 1);
    const o = { t: a[0] / 1000, p: a.slice(1, 4), q: q.map(v => v / n), v: a.slice(8, 11), rpm: clamp(a[11] / 50, 0, 1), ctl: { x: u(a[12]), y: u(a[13]), r: u(a[14]) }, gear: clamp(a[15] / 50, 0, 1), air: clamp(a[16] / 50, 0, 1), flapPos: clamp(a[17], 0, 3), ground: !!a[18], hp: clamp(a[19], 0, 100), fire: !!a[20], crashed: CRASH[a[21]] || null }; World.carry(o, a[22], World.chart); return o; // each aircraft says which chart its position is on
  }

  // ---------- smoothing ----------
  // Keep the last second or so of positions and show each aircraft slightly in the past, between two that have arrived.
  function feed(peer, snap, at) {
    const late = at - snap.t; peer.late = peer.late === undefined ? late : Math.min(late, peer.late + .002); peer.seen = at;
    const b = peer.buf; if (b.length && snap.t <= b[b.length - 1].t) { if (b[b.length - 1].t - snap.t < 3) return; b.length = 0; peer.late = late; } // a restarted sender's clock starts again
    b.push(snap); while (b.length > 20) b.shift();
  }
  function sample(peer, at) {
    const b = peer.buf; if (!b.length) return null;
    // The estimated delay is refined as packets arrive; ease towards it so the aircraft never hops
    const go = Math.min(at - (peer.at ?? at), .1) * .06; peer.at = at; peer.lag = peer.lag === undefined || Math.abs(peer.late - peer.lag) > 1 ? peer.late : peer.lag + clamp(peer.late - peer.lag, -go, go);
    const t = at - peer.lag - DELAY; let i = b.length - 1; while (i > 0 && b[i].t > t) i--;
    const a = b[i], c = b[i + 1]; let p, q, v;
    if (c && t >= a.t && Math.hypot(...c.p.map((n, k) => n - a.p[k])) < 40 + 1500 * (c.t - a.t)) {
      const T = c.t - a.t, u = clamp((t - a.t) / T, 0, 1), u2 = u * u, u3 = u2 * u; // a curve that matches position and speed at both ends
      p = a.p.map((n, k) => (2 * u3 - 3 * u2 + 1) * n + (u3 - 2 * u2 + u) * T * a.v[k] + (3 * u2 - 2 * u3) * c.p[k] + (u3 - u2) * T * c.v[k]);
      v = a.v.map((n, k) => n + (c.v[k] - n) * u); const s = a.q.reduce((n, x, k) => n + x * c.q[k], 0) < 0 ? -1 : 1;
      q = a.q.map((n, k) => n + (c.q[k] * s - n) * u); const l = Math.hypot(...q) || 1; q = q.map(n => n / l);
    } else { const d = c ? 0 : clamp(t - a.t, 0, .6); p = a.crashed ? a.p : a.p.map((n, k) => n + a.v[k] * d); q = a.q; v = a.v; } // nothing newer yet: carry straight on for a moment
    return { ...a, p, q, v, craft: peer.c };
  }

  // Names from strangers appear on everybody's screen, so the crude ones are swapped out.
  const RUDE = /fuck|shit|cunt|nigg|fagg?ot|bitch|whore|slut|rape|nazi|hitler|penis|vagina|dick(?!en|son|ie)|cock(?!pit)|pussy|porn|wank|twat|retard|\bkkk\b|\bsex\b|\bass(hole)?\b|\bcum\b/i;
  const polite = n => { const s = String(n ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16), flat = s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's'); return !s || RUDE.test(s) || RUDE.test(flat) ? 'Pilot' : s; };

  // ---------- connection ----------
  let db, uid, going, room = null, wasOn = false, sentAt = 0, sent = '', openRef = null; const peers = new Map(), on = {};
  const tell = (k, ...a) => on[k]?.(...a);
  const load = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); no(new Error('load')); }; document.head.append(e); });
  const within = (p, sec) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), sec * 1000))]);
  function connect() {
    return going ||= (async () => {
      const base = /^https?:/.test(location.protocol) ? '' : Scores.SITE; for (const f of ['app', 'auth', 'database']) await load(base + SDK + f + '.js');
      if (!firebase.apps.length) firebase.initializeApp(ONLINE); const auth = firebase.auth(); db = firebase.database();
      if (ONLINE.emulator) { auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); db.useEmulator('127.0.0.1', 9000); }
      const user = await new Promise((ok, no) => { const stop = auth.onAuthStateChanged(u => { stop(); ok(u); }, no); }) || (await auth.signInAnonymously()).user; uid = user.uid;
      db.ref('.info/connected').on('value', v => { const c = v.val(); if (c && room) enter(); if (!c && wasOn && room) tell('lost'); if (c && !wasOn && room) tell('back'); wasOn = c; });
    })().catch(e => { going = null; throw e; });
  }
  const start = () => within(connect(), 20);

  // Put my aircraft in the room, to be taken out by the server if I vanish
  function enter() {
    const r = room, mine = db.ref(`planes/${r.code}/${uid}`), card = { n: r.n, c: r.c, m: r.m, o: r.o, k: r.k, p: r.slot, s: sent || '0' };
    mine.onDisconnect().remove(); db.ref(`hits/${r.code}/${uid}`).onDisconnect().remove();
    if (r.o) { const o = db.ref('open/' + uid); o.onDisconnect().remove(); const put = mine.set(card); o.set({ r: r.code, n: r.n, m: r.m }).catch(() => { }); return put; } // the rules want the aircraft there first
    return mine.set(card);
  }
  async function join(code, me, make) { // make: { o: open room?, m: 'fly' or 'fight' } to start a new one
    await start(); leave(); code = String(code).toUpperCase(); if (!CODE.test(code)) throw new Error('code');
    const there = Object.entries((await within(db.ref('planes/' + code).get(), 12)).val() || {}).filter(([id]) => id !== uid), first = there[0]?.[1];
    if (!make && !first) throw new Error('gone'); if (there.length >= MOST) throw new Error('full');
    const o = first ? !!first.o : make.o, used = new Set(there.map(([, x]) => x.p)); let slot = 0; while (used.has(slot)) slot++; // the lowest free place in the line
    room = { code, o, m: first ? first.m === 'fight' ? 'fight' : 'fly' : make.m, n: o ? polite(me.n) : me.n, c: me.c, k: 0, slot }; peers.clear(); sent = ''; sentAt = 0;
    const r = room, planes = db.ref('planes/' + code), hits = db.ref(`hits/${code}/${uid}`);
    try { await within(enter(), 12); } catch (e) { if (room === r) leave(); throw e; }
    if (room !== r) throw new Error('left');
    const take = v => { const id = v.key, x = v.val(); if (id === uid || room !== r || !x) return; let p = peers.get(id); const fresh = !p; if (fresh) { if (peers.size >= 11) return; peers.set(id, p = { id, buf: [], seen: now() }); }
      p.n = polite(x.n); p.c = typeof x.c === 'string' && Object.hasOwn(Craft, x.c) ? x.c : 'trainer'; p.k = clamp(+x.k || 0, 0, 999); if (x.s !== p.line) { p.line = x.s; const s = unpack(x.s); if (s) feed(p, s, now()); } if (fresh) tell('join', p); };
    planes.on('child_added', take); planes.on('child_changed', take); planes.on('child_removed', v => { const p = peers.get(v.key); if (p) { peers.delete(v.key); tell('gone', p); } });
    const had = new Set(); // each hit counts once, even if the server sends it again
    hits.on('child_added', v => { const h = v.val(); if (had.has(v.key)) return; had.add(v.key); v.ref.remove().catch(() => { }); if (!h || !peers.has(h.f)) return; if (h.d === 0) { r.k++; db.ref(`planes/${code}/${uid}/k`).set(r.k).catch(() => { }); tell('kill', peers.get(h.f)); } else tell('hit', peers.get(h.f), clamp(+h.d || 0, 0, 25)); });
    r.stop = () => { planes.off(); hits.off(); }; return r;
  }
  function leave() {
    if (!room) return; const r = room; room = null; r.stop?.(); peers.clear();
    for (const path of [`planes/${r.code}/${uid}`, `hits/${r.code}/${uid}`, ...r.o ? ['open/' + uid] : []]) { const x = db.ref(path); x.remove().catch(() => { }); x.onDisconnect().cancel(); }
  }
  const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => LETTERS[n % LETTERS.length]).join('');
  // Send my aircraft: eight times a second in company, once every two seconds alone
  function send(s, hp, fire) {
    if (!room || !wasOn) return; const t = now(), gap = peers.size ? s.ground && Math.hypot(...s.v) < .5 ? .5 : .125 : 2; if (t - sentAt < gap) return;
    sentAt = t; sent = pack(s, t, hp, fire); db.ref(`planes/${room.code}/${uid}/s`).set(sent).catch(() => { });
  }
  const post = (to, d) => { if (room && wasOn) db.ref(`hits/${room.code}/${to}`).push({ f: uid, d }).catch(() => { }); };
  function craft(c) { if (room && room.c !== c) { room.c = c; db.ref(`planes/${room.code}/${uid}/c`).set(c).catch(() => { }); } }

  // Open rooms, as [{ code, m, names }], every time the list changes
  async function watch(fn) {
    await start(); unwatch(); openRef = db.ref('open').limitToFirst(100);
    openRef.on('value', v => { const rooms = {}; for (const x of Object.values(v.val() || {})) if (CODE.test(x?.r)) (rooms[x.r] ||= []).push(x); fn(Object.entries(rooms).map(([code, l]) => { return { code, m: l[0]?.m === 'fight' ? 'fight' : 'fly', names: l.map(p => polite(p?.n)), full: l.length >= MOST }; })); }, () => fn(null));
  }
  function unwatch() { openRef?.off(); openRef = null; }

  // ---------- online scoreboard ----------
  async function publish(id, rec) { if (!ready || !id || !rec || !Object.keys(rec.s).length) return; await start(); const s = {}; for (const [k, e] of Object.entries(rec.s)) s[k.replace('.', '-')] = e; await db.ref(`scores/${uid}_${id}`).set({ n: polite(rec.n), at: firebase.database.ServerValue.TIMESTAMP, s }); }
  async function board() { await start(); const all = (await within(db.ref('scores').orderByChild('at').limitToLast(200).get(), 12)).val() || {}; return Object.entries(all).map(([key, r]) => ({ id: key, me: key.startsWith(uid + '_'), n: polite(r?.n), s: Object.fromEntries(Object.entries(r?.s || {}).map(([k, e]) => [k.replace('-', '.'), e])) })); }

  return { ready, MOST, on, peers, pack, unpack, feed, sample, polite, join, leave, newCode, send, hit: (to, d) => post(to, clamp(Math.round(d * 10) / 10, .1, 25)), down: to => post(to, 0), craft, watch, unwatch, publish, board, now, get room() { return room; }, get online() { return wasOn; }, valid: c => CODE.test(c) };
})();
if (typeof module !== 'undefined') module.exports = Net;

// Pilots and the shared scoreboard. Everything is kept in this browser; scores travel between people inside a link.
const Scores = (() => {
  const SITE = 'https://siren-scanner.github.io/island-flight-sim/', MAX = 40;
  const EVENTS = { rings: ['Ring course', 'time'], land: ['Landing', 'points'], circuit: ['Takeoff and landing', 'points'], dog: ['Dogfight', 'points'], orbit: ['Shuttle from orbit', 'points'], ...Object.fromEntries((typeof World === 'undefined' ? [] : World.canyons).map(g => [g.id, [g.name + ' run', 'time']])) };
  const crafts = Object.keys(Craft), tags = { maren: 'Port Maren', stonehook: 'Stonehook', lantern: 'Lantern Key', intl: 'Meridian International', coral: 'Coral Bay', ...Object.fromEntries((typeof World === 'undefined' ? [] : World.fields).filter(f => f.c && !f.twin).map(f => [f.id, f.name])), easy: 'Easy', medium: 'Medium', hard: 'Hard', ace: 'Ace' };
  const better = (ev, a, b) => b === undefined || (EVENTS[ev][1] === 'time' ? a < b : a > b);
  const cleanName = n => String(n ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

  // A pilot record is { n: name, s: { 'event.aircraft': [value, where] } }. Anything else, saved or received, is dropped.
  function clean(r) {
    const n = cleanName(r?.n), s = {}; if (!n) return null;
    for (const [k, e] of Object.entries(r.s || {})) {
      const [ev, c] = k.split('.'), v = +e?.[0]; if (!Object.hasOwn(EVENTS, ev) || !crafts.includes(c) || k !== ev + '.' + c || !Number.isFinite(v)) continue;
      if (EVENTS[ev][1] === 'time' ? v < 20 || v > 7200 : v < 0 || v > (ev === 'dog' ? 1000 : 100)) continue;
      s[k] = [Math.round(v * 10) / 10, Object.hasOwn(tags, e[1]) ? e[1] : ''];
    }
    return { n, s };
  }
  const okId = id => /^[a-z0-9]{8}$/.test(id);
  const get = k => { try { return JSON.parse(localStorage.getItem('flightsim.' + k)); } catch { return null; } };
  let data = { me: '', mine: [], board: {} };
  function load() {
    const d = get('pilots') || {}, board = {}; for (const [id, r] of Object.entries(d.board || {})) { const c = okId(id) && clean(r); if (c) board[id] = c; }
    const mine = (Array.isArray(d.mine) ? d.mine : []).filter(id => board[id]); data = { me: mine.includes(d.me) ? d.me : mine[0] || '', mine, board };
  }
  const save = () => { try { localStorage.setItem('flightsim.pilots', JSON.stringify(data)); } catch { } };
  load();

  function add(name) {
    const n = cleanName(name); if (!n) return false;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join(''), first = !data.mine.length;
    data.board[id] = { n, s: {} }; data.mine.push(id); data.me = id;
    if (first) adopt();
    save(); return true;
  }
  function adopt() { // the first pilot keeps the bests already set in this browser
    for (const c of crafts) {
      const end = c === 'trainer' ? '' : '.' + c, r = get('best' + end); if (r) put('rings', c, r, '');
      for (const ev of ['land', 'circuit']) for (const f of World.fields.map(f => f.id)) { const v = get(ev + '.' + f + end); if (v) put(ev, c, v, f); }
      for (const l of ['easy', 'medium', 'hard', 'ace']) { const v = get('dog.' + l + end); if (v) put('dog', c, v, l); }
    }
  }
  function put(ev, craft, v, tag) { const s = data.board[data.me]?.s, k = ev + '.' + craft; if (s && better(ev, v, s[k]?.[0])) s[k] = clean({ n: 'x', s: { [k]: [v, tag] } }).s[k] || s[k]; }

  if (data.mine.length === 1) { adopt(); save(); } // picks up airfields that an earlier version missed

  const enc = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const dec = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
  const link = all => SITE + '#s=' + enc(Object.fromEntries((all ? Object.keys(data.board) : [data.me]).map(id => [id, data.board[id]])));
  // Reads the scores in a link and keeps the better of old and new. Returns the names added, or null if it is not one of our links.
  function take(hash) {
    if (!/^#s=[\w-]{10,60000}$/.test(hash)) return null; let got; try { got = dec(hash.slice(3)); } catch { return []; }
    const names = [];
    for (const [id, raw] of Object.entries(got || {}).slice(0, MAX)) {
      const r = okId(id) && clean(raw); if (!r || !data.board[id] && Object.keys(data.board).length >= MAX) continue;
      const old = data.board[id]; if (!old) data.board[id] = r; else { if (!data.mine.includes(id)) old.n = r.n; for (const [k, e] of Object.entries(r.s)) if (better(k.split('.')[0], e[0], old.s[k]?.[0])) old.s[k] = e; }
      if (!data.mine.includes(id)) names.push(r.n);
    }
    save(); return names;
  }
  // Scores fetched from the online board: checked like any others, but never stored here
  const rank = (list, ev, craft) => list.map(r => ({ ...clean(r), id: r.id, me: r.me })).filter(r => r.s?.[ev + '.' + craft]).map(r => ({ id: r.id, n: r.n, v: r.s[ev + '.' + craft][0], tag: tags[r.s[ev + '.' + craft][1]] || '', me: r.me, mine: true })).sort((a, b) => EVENTS[ev][1] === 'time' ? a.v - b.v : b.v - a.v).slice(0, 50);
  return {
    SITE, rank, get mine() { return data.board[data.me]; },
    EVENTS, add, link, take, tags,
    get me() { return data.board[data.me]?.n || ''; }, get id() { return data.me; },
    get pilots() { return data.mine.map(id => [id, data.board[id].n]); },
    use(id) { if (data.mine.includes(id)) { data.me = id; save(); } },
    rename(n) { n = cleanName(n); if (n && data.board[data.me]) { data.board[data.me].n = n; save(); return true; } return false; },
    remove(id) { if (!data.mine.includes(id)) { delete data.board[id]; save(); } },
    record(ev, craft, v, tag) { put(ev, craft, v, tag); save(); },
    suffix: () => data.mine.indexOf(data.me) > 0 ? '@' + data.me : '', // later pilots keep their own bests in this browser
    first(names) { for (const r of Object.values(data.board)) if (names.includes(r.n)) for (const k in r.s) return k.split('.'); return null; },
    table(ev, craft) { return Object.entries(data.board).filter(([, r]) => r.s[ev + '.' + craft]).map(([id, r]) => ({ id, n: r.n, v: r.s[ev + '.' + craft][0], tag: tags[r.s[ev + '.' + craft][1]] || '', me: id === data.me, mine: data.mine.includes(id) })).sort((a, b) => EVENTS[ev][1] === 'time' ? a.v - b.v : b.v - a.v); }
  };
})();

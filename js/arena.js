// Guns when several people share the sky. Whoever fires decides what they hit, on their own screen, so aim at what you see.
const Arena = (() => {
  const Dog = typeof Dogfight !== 'undefined' ? Dogfight : require('./dogfight.js'), { rot } = typeof Flight !== 'undefined' ? Flight : require('./flight.js'), Hangar = typeof Craft !== 'undefined' ? Craft : require('./craft.js');
  const LIFE = 1.15, CONE = .1, HURTS = 4, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const create = () => ({ hp: 100, safe: 4, shots: [], gun: 0, owed: {}, post: 0, lost: 0, by: null, guide: false, target: null, guns: {} });
  function shoot(A, craft, from, dir, mine, spread) {
    const r = () => (Math.random() + Math.random() - 1) * spread, d = dir.map(v => v + r()), l = Math.hypot(...d), u = d.map(v => v / l), n = Dog.nose(from), w = Hangar[craft].cam * .3;
    A.shots.push({ p: from.p.map((v, i) => v + n[i] * w), v: u.map((x, i) => x * Dog.SHOT + from.v[i]), u, life: LIFE, mine }); if (A.shots.length > 90) A.shots.shift();
  }
  // foes: the other aircraft as shown on this screen, [{ id, craft, p, q, v, fire, crashed }]
  function step(A, s, foes, fire, dt) {
    const ev = { shot: false, theirs: false, hit: null, post: [] }, n = Dog.nose(s); A.safe -= dt; A.gun -= dt; A.guide = false; A.target = null;
    let best = -2; for (const f of foes) { // the one nearest the sight, favouring the close ones
      if (f.crashed) continue; const g = Dog.lead(s, f), a = dot(n, g.dir) - g.d / 12000; if (a > best) { best = a; A.target = f; A.aim = g; }
    }
    if (A.target && !s.crashed) A.guide = A.aim.d < Dog.SHOT * LIFE && dot(n, A.aim.dir) > Math.cos(CONE);
    if (fire && A.gun <= 0 && !s.crashed) { A.gun = .085; A.safe = 0; shoot(A, s.craft, s, A.guide ? A.aim.dir : n, true, A.guide ? .006 : .004); ev.shot = true; }
    for (const f of foes) if (f.fire && !f.crashed && (A.guns[f.id] = (A.guns[f.id] || 0) - dt) <= 0) { A.guns[f.id] = .1; const g = Dog.lead(f, s), m = Dog.nose(f); shoot(A, f.craft, f, dot(m, g.dir) > Math.cos(CONE) ? g.dir : m, false, .008); ev.theirs = true; } // for show: their screen decides
    A.shots = A.shots.filter(b => {
      let gone = false;
      if (b.mine) for (const f of foes) {
        if (f.crashed) continue; const rel = sub(b.p, f.p), rv = sub(b.v, f.v), t = Math.min(Math.max(-dot(rel, rv) / dot(rv, rv), 0), dt);
        if (Math.hypot(...rel.map((x, i) => x + rv[i] * t)) < Dog.SIZE[f.craft]) { A.owed[f.id] = (A.owed[f.id] || 0) + HURTS * (dot(Dog.nose(f), b.u) < -.5 ? .3 : 1); ev.hit = f; gone = true; break; }
      }
      b.p = b.p.map((v, i) => v + b.v[i] * dt); b.life -= dt; return !gone && b.life > 0;
    });
    if ((A.post -= dt) <= 0) { A.post = .2; for (const id in A.owed) ev.post.push([id, A.owed[id]]); A.owed = {}; }
    return ev;
  }
  // Damage arriving from another player. Returns true when it finishes me off.
  function hurt(A, id, d) { if (A.safe > 0 || A.hp <= 0) return false; A.hp = Math.max(0, A.hp - d); if (A.hp < .5) { A.hp = 0; A.lost++; A.by = id; return true; } return false; }
  // A place to start: on a ring round the middle of the bay, facing in
  function spot(i, high) { const a = i * 2.4 + Math.random() * .6, r = 1900; return { x: 700 + Math.sin(a) * r, y: high + 700 + (i % 3) * 60, z: 3300 - Math.cos(a) * r, hdg: (a * 57.2958 + 180) % 360 }; }
  return { create, step, hurt, spot };
})();
if (typeof module !== 'undefined') module.exports = Arena;

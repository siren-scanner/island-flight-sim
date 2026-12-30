// The campaign: missions in order. Finishing one opens the next, and each new aircraft arrives with its first mission.
// `at` is an airfield's id, a place [x, z] on the home islands, or { lat, lon } anywhere on the planet.
const Campaign = (() => {
  const W = typeof World !== 'undefined' ? World : require('./terrain.js'), FT = 3.281;
  const fire = { at: [-7700, -6500], name: 'The fire', fx: 'fire' };
  // from: 'runway', or { back, side, ft } in km and feet from the runway, or { xz, hdg, ft, v }. stars: what earns the second and third.
  const LIST = [
    { id: 'solo', craft: 'trainer', name: 'First solo', brief: 'Take off from Port Maren and fly through three red rings.', from: 'runway', field: 'maren', stars: [['time', 180], ['time', 125]],
      steps: [{ do: 'rings', at: [[700, -1900, 130], [1500, -3200, 150], [3100, -3700, 170]], label: 'Fly through the rings', say: 'Now follow the red rings.' }] },
    { id: 'down', craft: 'trainer', name: 'Back to earth', brief: 'You are lined up with Port Maren. Bring the trainer down gently and stop on the runway.', from: { back: 2.7, ft: 540, slow: 1 }, field: 'maren', stars: [['soft', 400], ['soft', 200]],
      steps: [{ do: 'land', at: 'maren', say: 'Aim for the near end of the runway.' }] },
    { id: 'mail', craft: 'trainer', name: 'Island mail', brief: 'Carry the mail from Port Maren to the short runway on Lantern Key, across the water to the south-west.', from: 'runway', field: 'maren', look: 'golden', stars: [['soft', 350], ['time', 330]],
      steps: [{ do: 'land', at: 'lantern', say: 'Turn left for Lantern Key and follow the yellow marker.' }] },

    { id: 'race', craft: 'biplane', name: 'Low and fast', brief: 'A race round the south coast. Eight rings, close to the ground.', from: { xz: [-5250, -4100], hdg: 197, ft: 420 }, stars: [['time', 260], ['time', 225]],
      steps: [{ do: 'rings', at: [[-5700, -2600, 60], [-5100, -900, 60], [-3500, 500, 90], [-1700, 1900, 80], [-300, 3400, 70], [1500, 3500, 60], [2900, 1900, 80], [2500, 100, 95]], label: 'Race through the rings', say: 'Full throttle, and cut the corners.' }] },
    { id: 'show', craft: 'biplane', name: 'Air show', brief: 'Port Maren wants a show: one loop, then two rolls. The controls are Direct for this one, so nothing levels the wings for you.', from: { xz: [700, 2600], hdg: 0, ft: 3000, v: 66 }, hands: 'direct', stars: [['time', 75], ['time', 40]],
      steps: [{ do: 'loop', label: 'Fly a loop', say: 'Full throttle, wings level, then hold the nose up all the way round.' }, { do: 'roll', n: 2, label: 'Roll twice', say: 'Now hold the stick to one side until you have rolled over twice.' }] },
    { id: 'medicine', craft: 'biplane', name: 'Mountain medicine', brief: 'Stonehook needs medicine. Its runway is a ledge 700 feet up the mountain, and there is only one way in.', from: 'runway', field: 'maren', stars: [['time', 270], ['soft', 350]],
      steps: [{ do: 'land', at: 'stonehook', say: 'Stonehook is to the north-east. Climb to 1,500 feet and land towards the mountain.' }] },

    { id: 'rescue', craft: 'seaplane', name: 'Rescue at sea', brief: 'A sailor is adrift east of the islands and has lit orange smoke. Land on the water close by, then bring them home to Coral Bay.', from: 'runway', field: 'coral', stars: [['time', 600], ['time', 440]],
      steps: [{ do: 'splash', at: [5400, 1200], within: 450, name: 'The life raft', fx: 'raft', label: 'Land beside the raft', say: 'Look for orange smoke. Land on the water next to it.', did: 'They are aboard. Take off again.' }, { do: 'land', at: 'coral', say: 'Now home to Coral Bay.' }] },

    { id: 'fire', craft: 'boat', name: 'Fire on the hill', brief: 'Forest fire. Skim the sea for a few seconds to fill the tanks, then fly low over the flames to drop the water. It will take two loads.', from: { xz: [-2600, -8200], hdg: 280, ft: 700 }, stars: [['time', 480], ['time', 340]],
      steps: [{ do: 'scoop', secs: 4, label: 'Fill the tanks', say: 'Touch down on the sea and keep moving to scoop up water.', did: 'Tanks full.' }, { do: 'over', ...fire, within: 260, low: 700, drop: 1, label: 'Drop on the fire', say: 'Fly over the smoke, below 700 feet above it.', did: 'Good drop! One more load.' }, { do: 'scoop', secs: 4, label: 'Fill the tanks again', say: 'Back to the sea for more water.', did: 'Tanks full.' }, { do: 'over', ...fire, within: 260, low: 700, drop: 1, label: 'Drop on the fire', say: 'Once more over the smoke.' }] },

    { id: 'shuttle', craft: 'airliner', name: 'Morning shuttle', brief: 'Forty passengers from Meridian International to Port Maren. They would like a smooth landing.', from: 'runway', field: 'intl', stars: [['soft', 420], ['soft', 250]],
      steps: [{ do: 'land', at: 'maren', say: 'Port Maren is to the north. Swing round to land heading north.' }] },
    { id: 'night', craft: 'airliner', name: 'Night mail', brief: 'Cedar Falls, on the coast of Aurelia, after dark with a breeze across the runway. Follow the lights down.', from: { back: 7, side: 1.5, ft: 2400 }, field: 'cedar', look: 'night', wind: 'breeze', stars: [['soft', 400], ['soft', 250]],
      steps: [{ do: 'land', at: 'cedar', say: 'Line up with the runway lights and come down slowly.' }] },

    { id: 'heavy', craft: 'jumbo', name: 'Heavy metal', brief: 'Your first four-engined jet. Take 250 tonnes up to 5,000 feet, then bring it back to Meridian International.', from: 'runway', field: 'intl', stars: [['soft', 400], ['soft', 250]],
      steps: [{ do: 'climb', ft: 5000, label: 'Climb to 5,000 ft', say: 'Keep the runway heading and climb.', did: 'Well done. Now turn back.' }, { do: 'land', at: 'intl', say: 'Give yourself plenty of room to line up. Slow down early.' }] },
    { id: 'haul', craft: 'jumbo', name: 'Long haul', brief: 'Nine hours in the air, and Khepri is ahead at last. Bring the jumbo in from 25 kilometres out.', from: { back: 22, side: 6, ft: 6000 }, field: 'khepri', look: 'golden', stars: [['soft', 400], ['time', 330]],
      steps: [{ do: 'land', at: 'khepri', say: 'Slow down and start down now. A jumbo needs time for both.' }] },

    { id: 'full', craft: 'superjumbo', name: 'Full house', brief: 'Every seat on both decks is taken. Land the biggest airliner of all at Aurelia Capital, at night, in a breeze.', from: { back: 18, side: -5, ft: 5000 }, field: 'aurelia', look: 'night', wind: 'breeze', stars: [['soft', 400], ['soft', 250]],
      steps: [{ do: 'land', at: 'aurelia', say: 'The city lights are Aurelia. The runway is just beside them.' }] },

    { id: 'scramble', craft: 'f22', name: 'Scramble', brief: 'Take off from Meridian International, climb above 40,000 feet and go faster than Mach 1.5.', from: 'runway', field: 'intl', stars: [['time', 210], ['time', 150]],
      steps: [{ do: 'mach', v: 1.5, ft: 40000, label: '40,000 ft and Mach 1.5', say: 'Throttle above 90 lights the afterburners. Point it at the sky.' }] },
    { id: 'bandit', craft: 'f22', name: 'Bandit', brief: 'An unknown fighter is over the islands. Shoot it down before it shoots you.', duel: 'medium', stars: [['whole', 50], ['time', 100]] },
    { id: 'rival', craft: 'f22', name: 'The rival', brief: 'Their best pilot wants a rematch, and flies much better than the last one.', duel: 'hard', stars: [['whole', 40], ['time', 120]] },

    { id: 'edge', craft: 'sr71', name: 'Edge of space', brief: 'Take the Blackbird above 80,000 feet and past Mach 3. The sky turns black up there.', from: 'runway', field: 'intl', stars: [['time', 420], ['time', 330]],
      steps: [{ do: 'mach', v: 3, ft: 80000, label: '80,000 ft and Mach 3', say: 'Throttle above 90. Climb steadily and let the speed build.' }] },
    { id: 'eyes', craft: 'sr71', name: 'Eyes of the world', brief: 'The last mission. Photograph three places a third of the way round the planet, from above 60,000 feet, at three times the speed of sound.', from: { xz: [14000, 3000], hdg: 108, ft: 76000, v: 900 }, stars: [['time', 540], ['time', 420]],
      steps: [['khepri', 'Khepri'], ['oasis', 'Red Oasis'], ['tarn', 'Tarn Field']].map(([at, name], i) => ({ do: 'over', at, name, within: 14000, high: 60000, photo: 1, label: 'Photograph ' + name, say: i ? `Next is ${name}. Turn early: at this speed a turn takes a whole country.` : `Fly over ${name}, staying above 60,000 feet.`, did: 'Got the picture.' })) }
  ];
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const wish = ([k, v]) => k === 'time' ? `Finish within ${clock(v)}` : k === 'soft' ? `Touch down at ${v} ft/min or less` : `Keep your plane at least ${v}% intact`;
  const met = ([k, v], r) => k === 'time' ? r.T <= v : k === 'soft' ? r.soft <= v : r.whole >= v;
  const opens = done => { const i = LIST.findIndex(m => !done[m.id]); return i < 0 ? LIST.length : i + 1; }; // how many missions can be flown
  const hangar = done => [...new Set(LIST.slice(0, opens(done)).map(m => m.craft))];
  // What a saved record may hold: known missions, one to three stars
  const clean = d => Object.fromEntries(LIST.filter(m => [1, 2, 3].includes(d?.[m.id])).map(m => [m.id, d[m.id]]));

  // Where a step wants you, as a direction from the planet's centre
  const place = at => typeof at === 'string' ? W.place(W.fields.find(f => f.id === at)) : Array.isArray(at) ? W.toGlobe(W.charts[0], at[0], at[1]) : W.dir(at.lat, at.lon);
  const create = m => ({ m, i: 0, T: 0, since: 0, ring: 0, soft: 9999, whole: 100, wet: 0, turn: 0, over: false, spun: 0, spots: (m.steps || []).map(q => q.at && q.do !== 'rings' ? place(q.at) : null), done: false });
  const step = r => r.m.steps?.[r.i], name = q => q.name || (typeof q.at === 'string' ? W.fields.find(f => f.id === q.at).name : '');
  const target = r => { const q = step(r); return q && r.spots[r.i] ? { p: r.spots[r.i], n: name(q), q } : null; };
  const label = q => q.label || 'Land at ' + name(q);
  function next(r, ev = {}) { const q = step(r); r.i++; r.since = r.wet = r.turn = r.spun = 0; r.over = false; r.done = r.i >= r.m.steps.length; return { ...ev, did: q.did || '', drop: q.drop, photo: q.photo, done: r.done }; }

  // Every frame. Returns what happened, if anything did. `o`: { before, course, gate, ground } with ground the land height under the target
  function tick(r, s, dt, o) {
    r.T += dt; r.since += dt; const q = step(r); if (!q || s.crashed) return null; const ft = s.p[1] * FT;
    if (q.do === 'rings') {
      const g = o.course[r.ring], nx = Math.sin(g.ry), nz = Math.cos(g.ry), side = p => (p[0] - g.x) * nx + (p[2] - g.z) * nz;
      if (side(o.before) * side(s.p) <= 0 && Math.hypot(s.p[0] - g.x, s.p[1] - g.y, s.p[2] - g.z) < 45 * o.gate) { r.ring++; return r.ring === o.course.length ? next(r, { ring: 1 }) : { ring: 1 }; }
    }
    if (q.do === 'climb' && ft >= q.ft) return next(r);
    if (q.do === 'mach' && s.mach >= q.v && ft >= q.ft) return next(r);
    if (q.do === 'scoop') { r.wet += s.water && s.tas > 12 ? dt : 0; if (r.wet >= q.secs) return next(r); }
    if (q.do === 'over' || q.do === 'splash') {
      const d = W.course(W.here(s), r.spots[r.i]).d;
      if (q.do === 'splash') { if (d < q.within && s.water && s.tas < 9) return next(r); }
      else if (d < q.within && (!q.low || s.p[1] - Math.max(o.ground, 0) < q.low / FT) && (!q.high || ft > q.high)) return next(r);
    }
    if (q.do === 'loop') { // nose up all the way round, and upside down on the way
      const w = s.w[0]; r.turn = s.ground || w < .05 ? Math.max(0, r.turn - dt * 2) : r.turn + w * dt; if (Flight.rot(s.q, [0, 1, 0])[1] < -.5) r.over = true; if (r.turn < 1) r.over = false;
      if (r.over && r.turn > 5.9) return next(r);
    }
    if (q.do === 'roll') { r.spun += -s.w[2] * dt; if (s.ground) r.spun = 0; if (Math.abs(r.spun) > q.n * 6.1) return next(r); }
    return null;
  }
  // The aircraft has stopped on a runway or on the water. fpm: how hard it touched down
  function stopped(r, id, fpm) { const q = step(r); if (q?.do !== 'land') return null; if (id !== q.at) return { wrong: name(q) }; r.soft = fpm; return next(r); }
  const stars = r => 1 + r.m.stars.filter(w => met(w, r)).length;
  return { LIST, wish, met, opens, hangar, clean, create, step, target, label, tick, stopped, stars, clock };
})();
if (typeof module !== 'undefined') module.exports = Campaign;

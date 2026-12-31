// Flight dynamics. Each aircraft's numbers live in craft.js.
// Body axes match three.js: x right, y up, z back. Quaternions are [x, y, z, w]. SI units.
const Flight = (() => {
  const Hangar = typeof Craft !== 'undefined' ? Craft : require('./craft.js');
  const G = 9.81;
  // The standard atmosphere, up to 86 km: air density and the speed of sound at a height in metres
  function air(h) {
    h = clamp(h, 0, 86000); let T, P;
    if (h < 11000) { T = 288.15 - .0065 * h; P = 101325 * Math.pow(T / 288.15, 5.2559); }
    else if (h < 20000) { T = 216.65; P = 22632 * Math.exp(-(h - 11000) / 6341.6); }
    else if (h < 32000) { T = 216.65 + .001 * (h - 20000); P = 5474.9 * Math.pow(T / 216.65, -34.163); }
    else if (h < 47000) { T = 228.65 + .0028 * (h - 32000); P = 868.02 * Math.pow(T / 228.65, -12.201); }
    else if (h < 51000) { T = 270.65; P = 110.91 * Math.exp(-(h - 47000) / 7922); }
    else if (h < 71000) { T = 270.65 - .0028 * (h - 51000); P = 66.94 * Math.pow(T / 270.65, 12.201); }
    else { T = 214.65 - .002 * (h - 71000); P = 3.956 * Math.pow(T / 214.65, 17.082); }
    return { rho: P / (287.05 * T), sound: Math.sqrt(401.87 * T) };
  }
  // Engines breathe the same air: they lose power as it thins (`thin` says how quickly) and as the aircraft nears its top Mach number.
  // `limit` is the most airspeed the airframe takes in thick air: top Mach is for high up only.
  // Above the speed of sound, air rammed into a fighter's intakes gives some of it back
  const thrust = (K, r, V, a) => K.push(r, V) * Math.pow(a.rho / 1.225, K.thin) * (K.mach ? clamp((K.mach - V / a.sound) / .1, 0, 1) * (1 + K.ram * clamp(V / a.sound - .95, 0, 2)) * clamp((K.limit - V * Math.sqrt(a.rho / 1.225)) / 20, 0, 1) : 1);

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rot = (q, v) => {
    const u = [q[0], q[1], q[2]], t = cross(u, v).map(n => 2 * n), c = cross(u, t);
    return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]];
  };
  const inv = (q, v) => rot([-q[0], -q[1], -q[2], q[3]], v);
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

  function create(x, y, z, hdg, speed, thr, craft = 'trainer', flap = 0) {
    const K = Hangar[craft], h = hdg * Math.PI / 180, al = speed && K.sched ? clamp((K.M * G / (.5 * air(y).rho * speed * speed * K.S) - K.lift[0] - flap / 3 * K.lift[2]) / K.lift[1], -.05, .3) : 0,
      sit = (speed ? al : K.sit || 0) / 2, q = mul([0, Math.sin(-h / 2), 0, Math.cos(h / 2)], [Math.sin(sit), 0, 0, Math.cos(sit)]);
    return {
      craft, gear: speed && (K.vGear || K.floats) ? 0 : 1, gearDown: !(speed && (K.vGear || K.floats)), air: 0, mach: 0, heat: 0,
      p: [x, y, z], q, v: [Math.sin(h) * speed, 0, -Math.cos(h) * speed], w: [0, 0, 0],
      thr, rpm: thr, flap, flapPos: flap, trim: 0, hold: 0, line: h, bias: 0,
      ctl: { x: 0, y: 0, r: 0 }, ground: false, crashed: null, touch: null,
      ias: speed, dial: speed, tas: speed, alpha: 0, beta: 0, g: 1, stall: false, pitch: 0, bank: 0, hdg: h, vs: 0, agl: 0
    };
  }

  // The F-22's flight computer. The pilot asks for roll and pitch; it works out the rates that keep the nose in line with
  // the turn, inside the angle and g limits, and drives the aircraft straight to them. No limit is chased after the fact, so nothing hunts.
  // Stick centred in a climb: keep only as much of it as the engine can hold without losing speed, at most 10 degrees, and settle the nose down to that
  function settle(s, path, V, dt) {
    s.hold = Math.min(s.hold, headroom(s, V)); // level off under the ceiling
    const gain = s.lastV ? clamp((V - s.lastV) / dt, -12, 12) : 0; s.gain = (s.gain || 0) + (gain - (s.gain || 0)) * Math.min(1, dt * 1.5); s.lastV = V;
    const most = clamp(path + s.gain / G, 0, .17); if (s.hold > most) s.hold -= Math.min(dt * .07, (s.hold - most) * dt * 1.5);
  }
  // The steepest climb that still levels off at the aircraft's ceiling
  const headroom = (s, V) => clamp((Hangar[s.craft].ceil - s.p[1]) / (Math.max(V, 25) * 14), -.05, 9);
  // At orbital speeds the planet curves away almost as fast as you fall, so there is less weight for the wings to carry
  const RADIUS = 200000, weight = (K, s) => K.glider ? G - (s.v[0] * s.v[0] + s.v[2] * s.v[2]) / (RADIUS + s.p[1]) : G;
  // The most the wing may be angled to the airflow: a returning spaceship comes in with its belly to the wind
  const nose = (K, s) => K.hand.al + (K.hot || 0) * clamp((s.mach - 1) / 1.5, 0, 1);
  // The faster the jet, the more one touch of the stick would do. Above 300 m/s ask for less, so it feels the same at Mach 3 as at 400 knots
  const calmer = (K, V) => K.mach ? clamp(300 / Math.max(V, 1), .33, 1) : 1;
  const YAWBANK = .1; // with assistance, rudder also leans the wings a little so the turn carries on
  function computer(s, inp, dt, env, K, { sky, G, V, Ve, Vd, Q, push, al, be, pr, qr, rr }) { // sky: which way is up, as the aircraft sees it
    const { hand, M, S, lift, top } = K, U = Math.max(V, 25), calm = calmer(K, V);
    // Bank of the flight path, not of the nose: with the nose 30 degrees high the two differ a lot, and steering by the nose spirals upwards
    const mu = Math.atan2(-sky[0], sky[1] * Math.cos(al) - sky[2] * Math.sin(al)), cb = Math.cos(mu), sb = Math.sin(mu);
    const fl = s.flapPos / 3 * lift[2], bend = Math.tanh((lift[0] + lift[1] * al + fl) / top), slope = Math.max(Q, 60) * S * lift[1] * Math.max(1 - bend * bend, .3) / M / U; // how fast the path bends per radian of angle
    const liftG = Q * S * top * bend / M + push * Math.sin(al) / M;
    const hold = (liftG - G * sky[1]) / U; // pitch rate that keeps the present angle to the airflow
    const share = 9 * G * M / (Math.max(Q, 60) * S * top), most = Math.min(env.assist || K.glider ? nose(K, s) : .58 + .37 * inp.brake, share < .98 ? (Math.atanh(share) * top - lift[0] - fl) / lift[1] : 9);
    let p, q;
    if (env.assist) {
      const path = Math.asin(clamp(s.v[1] / Vd, -1, 1)); p = clamp(2.4 * (inp.x * hand.bank + inp.r * YAWBANK - mu), -hand.p * calm, hand.p * calm);
      if (Ve < hand.slow && s.agl > 25 && !(K.glider && s.agl > 550)) s.hold = Math.max(-.12, s.hold - dt * .12);
      if (K.glider && s.mach < .95 && s.agl > 550 && Ve < 138) s.hold = Math.max(-.36, Math.min(s.hold, path + .02) - dt * .12); // no engine: trade height for speed
      if (K.glider && s.agl < 30 && Math.abs(inp.y) < .04) s.hold = clamp(-.02, s.hold - dt * .05, s.hold + dt * .12); // helps the last moments before the wheels meet the runway
      settle(s, path, V, dt); let rate; const turn = G * Math.tan(clamp(mu, -1.35, 1.35)) / U * sb * Math.cos(path);
      if (Math.abs(inp.y) > .04) { const steepest = hand.up * (.3 + .7 * Math.max(cb, 0) ** .5), room = clamp(((inp.y > 0 ? steepest : .55) - path * Math.sign(inp.y)) / .35, 0, inp.y > 0 ? clamp((headroom(s, V) - path) / .15, 0, 1) : 1); /* banked, a pull tightens the turn instead of spiralling up */ rate = inp.y * Math.min(hand.q, 6.5 * G / Vd) * calm * room; if (inp.y > 0) rate = Math.min(rate, headroom(s, V) - path); s.hold = path + rate * .25 * Math.max(cb, 0); }
      else rate = clamp(1.1 * (s.hold - path), -.7 * hand.q, .7 * hand.q) / Math.max(cb, .35);
      if (K.glider) rate = clamp(rate, -.7 * G / Vd, (K.gmax - 1) * G / Vd);
      q = hold + clamp(2.6 * (turn + rate - hold) / slope, -1.1, 1.1); // aims the flight path, not just the nose, so it holds as the speed falls
    } else { const [P, up, dn] = K.rates || [3.6, .95, .5]; p = inp.x * P * clamp(V / 120, .35, 1) * calm; q = inp.y * (inp.y > 0 ? up : dn) * calm; }
    const belly = K.hot ? clamp((s.mach - 1.4) / 1.6, 0, 1) * .5 - .25 : -.25; // re-entering, the belly always leads
    q = clamp(q, hold + 3 * (belly - al), hold + 3 * (most - al));
    p *= clamp(1.15 - Math.abs(al), .35, 1); // roll gently with the nose high
    const y = clamp(pr * Math.tan(clamp(al, -.9, .9)) + G * -sky[0] / (U * Math.cos(clamp(al, -.9, .9))) + 3 * be + inp.r * (env.assist ? .42 : .6), -1.4, 1.4);
    const grip = K.glider ? .35 : clamp(Q / 1800 + s.rpm * .5, .3, 1), P = clamp(7 * (p - pr), -11 * grip, 11 * grip), N = clamp(6 * (q - qr), -5 * grip, 5 * grip), Y = clamp(6 * (y - rr), -4 * grip, 4 * grip);
    const ease = Math.min(1, dt * 14), c = s.ctl; // the surfaces you see follow smoothly
    return { acc: [N, -Y, -P], a: c.x + (clamp(P / 6, -1, 1) - c.x) * ease, e: c.y + (clamp(N / 4 + al * .4, -1, 1) - c.y) * ease, r: c.r + (clamp(Y / 3, -1, 1) - c.r) * ease };
  }

  // inp: x (right +), y (nose up +), r (right +), steer (nosewheel), brake 0..1. env: height, runway, hit, wind [x,y,z], assist.
  function step(s, inp, dt, env) {
    if (s.crashed) return;
    const { q, v, w, p } = s, K = Hangar[s.craft], { M, S, B, C, I, hand } = K;
    const f = rot(q, [0, 0, -1]), rt = rot(q, [1, 0, 0]), up = rot(q, [0, 1, 0]);
    s.pitch = Math.asin(clamp(f[1], -1, 1));
    s.bank = Math.atan2(-rt[1], up[1]);
    s.hdg = Math.atan2(f[0], -f[2]);

    const va = inv(q, [v[0] - env.wind[0], v[1] - env.wind[1], v[2] - env.wind[2]]);
    const V = Math.hypot(...va), Vd = Math.max(V, 6), sky = air(p[1]), rho = sky.rho, Q = .5 * rho * V * V, Ve = V * Math.sqrt(rho / 1.225); // Ve: what the airspeed dial shows, the speed the wings feel
    const al = V > 1 ? Math.atan2(-va[1], -va[2]) : 0, be = V > 1 ? Math.asin(clamp(va[0] / V, -1, 1)) : 0;
    const pr = -w[2], qr = w[0], rr = -w[1]; // roll right, pitch up, yaw right

    s.rpm += (s.thr - s.rpm) * Math.min(1, dt * K.spool);
    s.flapPos += clamp(s.flap - s.flapPos, -dt * .7, dt * .7);
    const fl = s.flapPos / 3;
    // Wheels that fold follow the pilot's lever
    if (K.vGear || K.floats) s.gear = clamp(s.gear + (s.gearDown ? dt : -dt) / 2, 0, 1);
    s.air += clamp((K.glider ? Math.max(s.thr, inp.brake * (s.ground ? 0 : 1)) : s.ground ? 0 : inp.brake) - s.air, -dt * 2, dt * 2);
    // Control gains are set for the trainer at cruise; keep other aircraft feeling the same whatever their size and speed
    const qs = Math.max(Q, 60) * S, vec = (K.vector || 0) * s.rpm * rho / 1.225 * M / I[0];
    const ge_ = K.sched ? clamp(6.6 / (qs * C * K.pitch[3] / I[0] + vec), .02, 4) : 1, ga = K.sched ? clamp(15 / (qs * B * K.roll[1] / I[2]), .05, 4) : 1, gr = K.sched ? clamp(3.5 / (qs * B * K.yaw[2] / I[1]), .1, 3) : 1;
    // Elevator that cancels the airframe's own pitching moment, so the feedback only has to do the flying
    const trimE = K.sched ? ge_ / 6.6 * qs * C / I[0] * (K.pitch[1] * al - K.pitch[0] + K.pitch[2] * qr * C / (2 * Vd) + fl * .02) : 0;
    const rollFor = P => P * B / (2 * Vd) * K.roll[0] / K.roll[1] + 1.2 * ga * (P - pr);

    // Pilot or assistance to control surfaces
    const fly = K.fbw && !s.ground ? computer(s, inp, dt, env, K, { G: weight(K, s), sky: [rt[1], up[1], -f[1]], V, Ve, Vd, Q, push: thrust(K, s.rpm, V, sky), al, be, pr, qr, rr }) : null;
    const vg = Math.hypot(v[0], v[2]); let e, a, r = inp.r, nose = inp.steer * Math.min(.5, 7 / (vg * vg + 1)), turn = inp.steer * Math.min(.4, .12 + vg * .06, 5 / Math.max(vg, 1));
    if (fly) { a = fly.a; e = fly.e; r = fly.r; if (vg > 8) s.line = Math.atan2(v[0], -v[2]); s.bias = 0; } else if (env.assist) {
      if (s.ground) {
        a = inp.x * .3 - ga * (3 * s.bank + pr); e = inp.y - (K.sched ? 6 * Math.max(0, s.pitch - .2) : 0); s.hold = 0; // wings level while rolling
        // Steering asks for a turn rate; with the stick centred the aircraft keeps rolling straight, even in a crosswind
        let want = inp.steer * Math.min(.45, vg * .2, 5 / Math.max(vg, 1));
        if (Math.abs(inp.steer) > .05) s.line = s.hdg;
        else { const d = s.line - s.hdg; want = clamp(1.6 * Math.atan2(Math.sin(d), Math.cos(d)), -.2, .2) * Math.min(1, vg / 3); }
        turn = s.water && Math.abs(inp.steer) > .05 ? turn : want;
        nose = vg > .5 ? clamp(want * Math.abs(K.base) / vg + .5 * (want - rr), -.5, .5) : 0; r = clamp(gr * (5 * (want - rr) + want * 2), -1, 1);
        s.bias = e * .3;
      } else {
        s.line = vg > 8 ? Math.atan2(v[0], -v[2]) : s.hdg;
        const path = Math.asin(clamp(v[1] / Vd, -1, 1)); // hands off, hold the flight path
        const wantBank = (inp.x * hand.bank + inp.r * YAWBANK) * clamp(1 - (al - hand.al) * 6, .4, 1); // too slow to hold this turn: ease it off
        const calm = calmer(K, V), wantP = clamp(2.4 * (wantBank - s.bank), -hand.p * calm, hand.p * calm);
        a = rollFor(wantP);
        if (Ve < hand.slow * (1 - fl * .1) && s.agl > 25) s.hold = Math.max(-.12, s.hold - dt * .12); // ease the nose down before the speed runs out
        settle(s, path, V, dt); let rate;
        if (Math.abs(inp.y) > .04) {
          const room = clamp(((inp.y > 0 ? hand.up : .55) - s.pitch * Math.sign(inp.y)) / .15, 0, inp.y > 0 ? clamp((headroom(s, V) - path) / .15, 0, 1) : 1);
          rate = inp.y * Math.min(hand.q, 6.5 * G / Vd) * calm * room; if (inp.y > 0) rate = Math.min(rate, headroom(s, V) - path); s.hold = path + rate * .25;
        } else rate = clamp(1.1 * (s.hold - path), -.7 * hand.q, .7 * hand.q);
        const cb = Math.cos(s.bank), wantQ = (rate + rr * Math.sin(s.bank)) / (Math.abs(cb) < .3 ? .3 * Math.sign(cb || 1) : cb);
        // Never ask for more than the wing has left: qHold is the pitch rate that keeps the present angle
        const qHold = (Q * S * (K.lift[0] + K.lift[1] * al + fl * K.lift[2]) / M - G * up[1]) / Vd;
        const err = Math.min(wantQ, qHold + 3 * (hand.al - al)) - qr;
        s.bias = clamp(s.bias + err * dt * 2.2 * ge_, -.8, .8);
        e = trimE + s.bias + err * 1.4 * ge_;
        if (al > hand.al) { e -= (K.sched ? ge_ * 2 : 1) * ((al - hand.al) * 5 + Math.max(0, qr) * 1.5); s.bias = Math.min(s.bias, .55); }
        r = gr * (2.2 * (be + inp.r * .17) - .3 * (rr - G / Vd * Math.sin(s.bank))); // the pedals ask for a sideslip: the nose swings that far, then the path follows it round
      }
    } else if (K.damper && !s.ground) { // Direct handling with a damper: the stick asks for roll and pitch rates, and the aircraft holds what you leave it with
      const calm = calmer(K, V), high = inp.y > 0 ? (K.gmax - 1) * G / Vd : 1.3 * G / Vd; a = rollFor(inp.x * K.damper * calm * clamp(V / 120, .4, 1));
      const carry = (Q * S * (K.lift[0] + K.lift[1] * al) / M - G * up[1]) / Vd, want = clamp(inp.y * Math.min(.4, high), carry + 3 * (-.12 - al), carry + 3 * (hand.al + .06 - al)), err = want - qr;
      s.bias = clamp(s.bias + err * dt * 2.2 * ge_, -.9, .9); e = trimE + s.bias + err * 1.6 * ge_; r = r * .4 + gr * (2.2 * be - .3 * (rr - G / Vd * Math.sin(s.bank)));
    } else {
      if (!s.ground) r *= .4; a = inp.x;
      // The trim wheel looks after itself: it balances the aircraft for level flight at the present speed, so the nose neither climbs nor drops with the stick centred
      const level = clamp((M * G * Math.max(up[1], .3) / (Math.max(Q, 60) * S) - K.lift[0] - fl * K.lift[2]) / K.lift[1], -.08, hand.al), want = s.ground ? 0 : clamp((K.pitch[1] * level - K.pitch[0] + fl * .02) / K.pitch[3], -.5, .5);
      s.auto = (s.auto || 0) + (want - (s.auto || 0)) * Math.min(1, dt * 1.5);
      const most = K.gmax && inp.y > 0 && !s.ground ? clamp(((K.gmax * M * G / (Math.max(Q, 60) * S) - K.lift[0]) / K.lift[1] - level) * K.pitch[1] / K.pitch[3], .05, 1) : 1; // at high speed a full pull would break the airframe
      const bite = K.loops && inp.y > 0 && Ve > hand.slow * 1.05 ? Math.max(0, al - .15) * 5 + Math.max(0, qr - .9) * .5 : 0; // a full pull at speed goes round a loop instead of stalling
      e = Math.max(inp.y * most - bite, Math.min(inp.y, 0)) + s.auto + s.trim - (K.sched && s.ground ? 6 * Math.max(0, s.pitch - .24) : 0);
    }
    a = clamp(a, -1, 1); e = clamp(e, -1, 1); r = clamp(r, -1, 1);
    s.ctl.x = a; s.ctl.y = e; s.ctl.r = r;

    // Lift and drag, blending from attached flow to a stalled flat plate
    const st = 1 / (1 + Math.exp(-(Math.abs(al - .03) - K.aS + fl * .03) * 45));
    const agl = p[1] - env.height(p[0], p[2]), ge = agl < B ? clamp(agl / B + .35, .5, 1) : 1;
    const raw = K.lift[0] + K.lift[1] * al + fl * K.lift[2], cla = K.top ? K.top * Math.tanh(raw / K.top) : raw, sa = Math.sin(al), ca = Math.cos(al);
    const dump = K.stop && s.ground && inp.brake > .5 && (K.glider || s.thr < .1) ? 1 : 0;
    const CL = (cla * (1 - st) + 1.7 * sa * ca * st) * (1 - .7 * dump);
    const CD = (K.drag[0] + K.drag[1] * ge * cla * cla) * (1 - st) + (.05 + 1.8 * sa * sa) * st + fl * K.drag[2] + (K.vGear || K.floats ? s.gear : 0) * K.drag[3] + s.air * K.drag[4] + Math.abs(be) * .12 + (K.hot ? Math.abs(cla) * Math.min(Math.abs(Math.tan(al)), 1.5) * clamp((s.mach - 1.2) / 1.5, 0, 1) : 0) + (K.wave || 0) * clamp((V / sky.sound - .92) / .16, 0, 1) * Math.min(1.25 * sky.sound / Vd, 1);
    const F = [0, 0, 0], T = [0, 0, 0];
    const planted = s.ground ? Math.min(1, vg / 8) : 1; // standing tyres resist a side wind; its push builds with speed
    if (V > .5) {
      const d = va.map(n => n / V), L = cross([1, 0, 0], d), ln = Math.hypot(...L) || 1;
      for (let i = 0; i < 3; i++) F[i] += Q * S * (CL * L[i] / ln - CD * d[i]);
      F[0] -= Q * S * K.side * be * planted;
    }
    const push = thrust(K, s.rpm, V, sky) + (s.ground && K.taxi ? K.taxi * clamp(s.thr * 8, 0, 1) * clamp(2 - s.thr * 2, 0, 1) : 0); // extra shove so a heavy jet rolls at low throttle
    F[2] -= push; if (dump && vg > 8) F[2] += M * K.stop;
    if (!K.jet && s.rpm < .06 && V > 1) F[2] += V * 1.5 * M / 1100; // windmilling propeller

    // Moments. Damping and control power fade with the stall; an uncoordinated stall drops a wing.
    const pb = pr * B / (2 * Vd), qc = qr * C / (2 * Vd), rb = rr * B / (2 * Vd), live = 1 - .65 * st;
    const roll = -K.roll[0] * pb * live + K.roll[1] * a * live - .07 * be * planted + .1 * rb + st * (rr * .1 + be * .15);
    const pitch = K.pitch[0] - K.pitch[1] * clamp(al, -.6, .6) - K.pitch[2] * qc + K.pitch[3] * e * (1 - .3 * st) - fl * .02;
    const yaw = K.yaw[0] * be - K.yaw[1] * rb + K.yaw[2] * r - .005 * a - .02 * pb;
    T[2] -= Q * S * B * roll; T[0] += Q * S * C * pitch + (K.vector || 0) * s.rpm * rho / 1.225 * M * e * (s.ground ? 0 : 1); T[1] -= Q * S * B * yaw * planted;

    // Wheels
    const was = s.ground; s.ground = false;
    const Gw = weight(K, s), W = [0, -M * Gw, 0];
    for (const wh of K.wheels) {
      if (s.gear < .9) break;
      const o = rot(q, wh.p), x = p[0] + o[0], z = p[2] + o[2], pen = env.height(x, z) - (p[1] + o[1]);
      if (pen <= 0) continue;
      const wv = rot(q, cross(w, wh.p)).map((n, i) => n + v[i]);
      if (!was && !s.ground && !s.touch) s.touch = { vs: v[1], x: p[0], z: p[2], v: V, bank: s.bank, runway: env.runway(x, z) };
      s.ground = true;
      if (wv[1] < -6.5) { s.crashed = 'hard'; return; }
      const nrm = Math.max(0, wh.k * pen - wh.c * wv[1]);
      let hx = f[0], hz = f[2]; const hn = Math.hypot(hx, hz) || 1; hx /= hn; hz /= hn;
      if (wh.nose) {
        const t = nose * wh.nose, c = Math.cos(t), n = Math.sin(t);
        [hx, hz] = [hx * c - hz * n, hz * c + hx * n];
      }
      const lon = wv[0] * hx + wv[2] * hz, lat = -wv[0] * hz + wv[2] * hx;
      const mu = (env.runway(x, z) ? .022 : .06) + (wh.nose ? 0 : inp.brake * .5);
      const fl_ = -mu * nrm * clamp(lon / .3, -1, 1), fs = -.85 * nrm * clamp(lat / .7, -1, 1);
      const fw = [hx * fl_ - hz * fs, nrm, hz * fl_ + hx * fs];
      // Tyre grip acts on a shortened arm, so a sideways landing scrubs straight instead of tipping over.
      // A tailwheel aircraft's main wheels grip as if behind the centre of mass, or it would swap ends in any crosswind.
      const t = cross(wh.p, inv(q, [0, nrm, 0])), grip = cross([wh.p[0], wh.p[1] * .35, K.base < 0 && !wh.nose ? .3 : wh.p[2]], inv(q, [fw[0], 0, fw[2]]));
      for (let i = 0; i < 3; i++) t[i] += grip[i];
      for (let i = 0; i < 3; i++) { W[i] += fw[i]; T[i] += t[i]; }
    }
    // Floats: buoyancy, skimming lift at speed, and drag that is worst at the hump just before it skims
    let wet = 0; s.water = false;
    if (K.floats && p[1] < K.wl + 3) for (const fp of K.floats) {
      const o = rot(q, fp.p), x = p[0] + o[0], z = p[2] + o[2], deep = -(p[1] + o[1]);
      if (deep <= 0 || env.height(x, z) > 0) continue;
      const wv = rot(q, cross(w, fp.p)).map((n, i) => n + v[i]);
      if (!was && !s.ground && !s.touch) s.touch = { vs: v[1], x: p[0], z: p[2], v: V, bank: s.bank, runway: env.runway(x, z) };
      if (!was && wv[1] < -6.5) { s.crashed = 'hard'; return; }
      s.ground = s.water = true;
      const quick = vg / K.vr, nrm = clamp(fp.k * Math.min(deep, 1.6) * (1 + (fp.step ? 7 * quick * quick : 0)) - fp.c * (1 + (fp.step ? 1.2 * quick : 0)) * wv[1], 0, M * 25); wet += nrm;
      let hx = f[0], hz = f[2]; const hn = Math.hypot(hx, hz) || 1; hx /= hn; hz /= hn;
      const lon = wv[0] * hx + wv[2] * hz, lat = -wv[0] * hz + wv[2] * hx, hump = (quick - .38) / .24;
      const fl_ = -(.05 + .11 * Math.exp(-hump * hump) + inp.brake * .16) * nrm * clamp(lon / 1.2, -1, 1), fs = -.7 * nrm * clamp(lat / 2.5, -1, 1);
      const fw = [hx * fl_ - hz * fs, nrm, hz * fl_ + hx * fs], t = cross(fp.p, inv(q, [0, nrm, 0])), grip = cross([fp.p[0] * .3, fp.p[1] * .3, fp.p[2]], inv(q, [fw[0], 0, fw[2]]));
      for (let i = 0; i < 3; i++) { W[i] += fw[i]; T[i] += t[i] + grip[i]; }
    }
    if (wet) T[1] -= I[1] * clamp(2.5 * (turn - rr), -1, 1) * Math.min(wet / (M * 9.81), 1); // water rudders

    const tl = rot(q, K.tail), tp = env.height(p[0] + tl[0], p[2] + tl[2]) - p[1] - tl[1];
    if (tp > 0 && tp < .8) {
      const fw = [0, (tp * 40000 - 2500 * (v[1] + rot(q, cross(w, K.tail))[1])) * M / 1100, 0], t = cross(K.tail, inv(q, fw));
      W[1] += fw[1]; T[0] += t[0];
    }

    // A fast aircraft could still hurl itself far above its ceiling on speed alone. Take the climb out of it on the way up.
    const zoom = v[1] - Math.sqrt(30 * Math.max(K.ceil - p[1], 0)); if (zoom > 0 && !s.ground) W[1] -= M * Math.min(zoom * 2, 60);
    const Fw = rot(q, F), old = v.slice();
    for (let i = 0; i < 3; i++) { v[i] += (Fw[i] + W[i]) / M * dt; p[i] += v[i] * dt; }
    const acc = [0, 1, 2].map(i => (v[i] - old[i]) / dt + (i === 1 ? Gw : 0));
    s.g += (inv(q, acc)[1] / G - s.g) * Math.min(1, dt * 6);
    const Iw = w.map((n, i) => n * I[i]), gy = cross(w, Iw);
    for (let i = 0; i < 3; i++) w[i] = clamp(w[i] + (fly && !s.ground ? fly.acc[i] : (T[i] - gy[i]) / I[i]) * dt, -5, 5);
    // Static grip: parked, the tyres hold until thrust overcomes them
    if (s.ground && was && Math.hypot(v[0], v[2]) < .25 && push < M * (.21 + inp.brake * 3.8)) { v[0] = v[2] = 0; w[1] = 0; }
    const dq = mul(q, [w[0], w[1], w[2], 0]);
    for (let i = 0; i < 4; i++) q[i] += .5 * dt * dq[i];
    const n = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= n;

    // The speed shown: airspeed, but rolling slowly it fades to the speed over the ground, so a parked aircraft reads 0 in any wind
    const over = Math.hypot(v[0], v[2]), slow = over < 1.3 ? 0 : over; s.dial = s.ground ? slow + (Ve - slow) * Math.min(1, over / 15) ** 2 : Ve;
    s.ias = Ve; s.tas = V; s.alpha = al; s.beta = be; s.vs = v[1]; s.agl = p[1] - K.h - Math.max(0, env.height(p[0], p[2]));
    s.stall = !s.ground && V > 5 && (!K.top || Ve < 38) && !(s.mach > 1.5) && al > K.aS - .035 - fl * .03; s.mach = V / sky.sound; if (K.glider) s.heat = clamp((s.mach - 2.3) / 1.3, 0, 1) * clamp(Q / 700, 0, 1); // how brightly the air round it glows

    if (K.floats ? K.hull.some(h => { const o = rot(q, h); return p[1] + o[1] < -.25 && env.height(p[0] + o[0], p[2] + o[2]) < 0; }) : p[1] < 1.2 && env.height(p[0], p[2]) < 0) { s.crashed = 'water'; return; }
    for (const h of K.hull) {
      const o = rot(q, h), x = p[0] + o[0], y = p[1] + o[1], z = p[2] + o[2];
      if (env.height(x, z) > y) { s.crashed = 'ground'; return; }
      if (env.hit(x, y, z)) { s.crashed = 'object'; return; }
    }
  }
  return { create, step, air, thrust, rot, inv, mul, clamp };
})();
if (typeof module !== 'undefined') module.exports = Flight;

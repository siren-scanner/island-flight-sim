// Bringing the space shuttle home: the path down from orbit, how far above or below it you are, and the computer that can fly it.
const Entry = (() => {
  const W = typeof World !== 'undefined' ? World : require('./terrain.js'), E = typeof Flight !== 'undefined' ? Flight : require('./flight.js'), G = 9.81, FT = .3048;
  // [metres to go, height above the runway, true airspeed], drawn by bake-entry.js from a flight with the real flight model
  const PATH = [[326160,62000,1350],[314789,60818,1348],[304116,59559,1346],[293473,58162,1344],[283520,56732,1343],[273590,55188,1343],[263686,53535,1339],[254511,51935,1328],[245425,50309,1313],[237091,48790,1297],[228874,47281,1277],[220794,45800,1253],[212876,44369,1225],[205156,43012,1191],[197665,41748,1153],[190968,40680,1113],[184503,39717,1070],[177784,38795,1021],[171359,37988,976],[165185,37263,938],[159251,36593,900],[153542,35959,866],[148046,35342,837],[142752,34726,806],[137653,34101,774],[132743,33463,749],[128019,32811,719],[123475,32145,694],[119101,31470,670],[114893,30793,643],[110840,30125,622],[106937,29473,599],[103167,28824,578],[99523,28180,560],[96002,27547,543],[92597,26927,525],[89299,26321,509],[86103,25729,493],[83003,25150,479],[79995,24581,466],[77073,24018,452],[74449,23505,440],[71889,22997,429],[69394,22494,419],[66962,21995,408],[64592,21502,398],[62281,21010,389],[60027,20521,380],[57829,20034,371],[55860,19589,363],[53933,19145,356],[52048,18708,348],[50204,18291,339],[48405,17881,332],[46649,17475,324],[44936,17069,316],[43414,16701,310],[41932,16267,309],[40495,15678,312],[39075,15029,312],[37658,14381,311],[36249,13737,308],[34992,13162,305],[33750,12594,301],[32521,12047,296],[31307,11527,291],[30242,11085,285],[29194,10662,280],[28162,10251,275],[27146,9853,271],[26145,9467,266],[25163,9090,260],[24200,8723,255],[23374,8408,250],[22562,8099,246],[21765,7796,241],[20984,7498,237],[20217,7204,232],[19465,6915,228],[18728,6631,224],[18004,6350,220],[17394,6113,216],[16794,5878,213],[16203,5646,210],[15622,5417,207],[15049,5190,204],[14484,4966,201],[13928,4744,198],[13380,4525,195],[12840,4308,193],[12396,4128,191],[11956,3951,189],[11522,3775,187],[11092,3600,185],[10667,3426,183],[10247,3255,181],[9831,3084,179],[9420,2915,177],[9093,2781,176],[8770,2647,174],[8449,2515,173],[8130,2383,172],[7815,2252,170],[7501,2122,169],[7190,1993,168],[6881,1864,167],[6575,1736,165],[6347,1641,165],[6119,1546,164],[5894,1451,163],[5669,1357,162],[5446,1264,161],[5223,1170,160],[5002,1077,159],[4782,985,159],[4564,893,158],[4346,801,157],[4130,710,156],[3914,619,155],[3700,529,155],[3486,438,155],[3274,341,156],[3056,258,154],[2835,197,151],[2615,153,147],[2400,121,143],[2189,97,139],[1985,80,135],[1786,67,130],[1594,58,126],[1408,50,122],[1228,44,118],[1054,37,114],[885,31,111],[722,25,107],[564,20,104],[412,15,100],[217,10,95],[30,5,91]];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const SPOT = 850; // where to touch down, in metres past the start of the runway
  const LAND = 11000; // metres to go when the computer hands over
  // Height, speed and slope on the path
  function at(D) {
    let lo = 0, hi = PATH.length - 1; D = clamp(D, PATH[hi][0], PATH[0][0]); while (hi - lo > 1) { const m = lo + hi >> 1; if (PATH[m][0] >= D) lo = m; else hi = m; }
    const a = PATH[lo], b = PATH[hi], u = (a[0] - D) / (a[0] - b[0] || 1), sl = i => { const p = PATH[Math.max(i - 1, 0)], q = PATH[Math.min(i + 1, PATH.length - 1)]; return (p[1] - q[1]) / (p[0] - q[0]); }, s0 = sl(lo), s1 = sl(hi), d = a[0] - b[0];
    const u2 = u * u, u3 = u2 * u; // a smooth curve through the points
    return { h: (2 * u3 - 3 * u2 + 1) * a[1] - (u3 - 2 * u2 + u) * d * s0 + (3 * u2 - 2 * u3) * b[1] - (u3 - u2) * d * s1, v: a[2] + (b[2] - a[2]) * u, slope: s0 + (s1 - s0) * u };
  }
  const TOP = PATH[0][0], side = D => D > 30000 ? (D - 30000) ** 2 * 1e-7 : 0; // the path curves in from one side, then runs straight for the last 30 km

  // A place on the path, on the airfield's own chart: D metres to go
  function spot(f, D) { const a = SPOT - f.len / 2 - D, c = side(D); return { x: f.x + f.dx * a + f.rx * c, y: f.elev + at(D).h, z: f.z + f.dz * a + f.rz * c }; }
  // The same place and the heading of the path there, on the chart in use. (Far from the airfield its own chart is stretched sideways.)
  function local(f, D) { const p = spot(f, D), q = spot(f, D - 300), a = W.across(f.c, W.chart, p.x, p.z), b = W.across(f.c, W.chart, q.x, q.z); return { x: a[0], z: a[1], y: p.y, hdg: Math.atan2(b[0] - a[0], a[1] - b[1]) }; }
  // Rings to follow, on the chart in use. r: how large each is, larger where you are fast
  const GATES = [285, 245, 210, 178, 148, 121, 98, 79, 63, 50, 39.5, 31, 24, 18.5, 14, 10.4, 7.6, 5.3, 3.4].map(k => k * 1000);
  const ringAt = D => 45 * clamp(D / 5500, 2.2, 34); // the radius of a ring
  function gates(f, from) {
    return GATES.filter(D => D < from - 1500).map(D => { const { x, z, y, hdg } = local(f, D); return { x, z, y, ry: Math.PI - hdg, size: ringAt(D) / 45, D }; });
  }
  // Where a shuttle begins. Changes to the chart that fits best there
  function begin(f, D) { const o = spot(f, D), a = at(D); W.use(f.c); W.use(W.settle(o.x, o.z)); const p = local(f, D); return { ...p, hdg: p.hdg * 180 / Math.PI, v: a.v, path: D === TOP ? -.0960 : -Math.atan(a.slope) }; }

  // How the flight is going. D: metres to go, high: metres above the path if it were flown at the right speed, over: past the runway
  function where(s, f) {
    const [x, z] = W.across(W.chart, f.c, s.p[0], s.p[2]), l = W.local(f, x, z), before = SPOT - f.len / 2 - l.along, c = l.across - side(before);
    const D = before > 30000 || Math.abs(c) > Math.abs(before) * .5 ? Math.hypot(before, c) : before, a = at(D), h = s.p[1] - f.elev;
    return { D, before, across: l.across, h, a, high: h - a.h + (s.tas * s.tas - a.v * a.v) / (2 * G), over: before < 0 };
  }

  const create = () => ({ x: 0, look: 0, shuttle: true, fast: false, thr: 0 });
  // Flies the path. Works the same stick, speed brake and flight path as the pilot
  function step(ap, s, K, inp, dt, f) {
    const g = where(s, f), V = Math.max(s.tas, 60), reach = clamp(V * 14, 2200, 20000), ahead = g.before - reach;
    // Steer for a point on the path some way ahead
    const a = SPOT - f.len / 2 - ahead, c = side(ahead), [x, z] = W.across(f.c, W.chart, f.x + f.dx * a + f.rx * c, f.z + f.dz * a + f.rz * c), err = wrap(Math.atan2(x - s.p[0], s.p[2] - z) - Math.atan2(s.v[0], -s.v[2])), bank = clamp(Math.atan(V * err / (Math.max(5, V / 40) * G)), -.8, .8);
    ap.x += clamp(bank / K.hand.bank - ap.x, -dt * .5, dt * .5); inp.x = ap.x; inp.y = 0;
    // A small helping hand, at most .15 g, towards the right speed: without engines it could never make up for a rough start or hand-over
    if (s.mach > 1) { const k = 1 + clamp((g.a.v - V) * .08, -1.5, 1.5) * dt / V; s.v[0] *= k; s.v[1] *= k; s.v[2] *= k; }
    const want = -Math.atan(g.a.slope) + clamp((g.a.h - g.h) / (V * 14), -.12, .12), now = Math.asin(clamp(s.v[1] / V, -1, 1));
    // Below the speed of sound height is speed: too slow, and it dives to win it back
    const quick = g.a.v * Math.sqrt(E.air(g.a.h).rho / 1.225), slow = clamp((1.3 - s.mach) / .3, 0, 1) * clamp((s.ias - quick) / quick * 1.2, -.3, .1);
    s.hold = clamp(want + slow, now - .1, now + .1);
    const over = g.high / clamp(g.h * .5, 900, 9000); s.thr = clamp(s.thr + clamp(.38 + over * 1.6 - s.thr, -dt * .3, dt * .3), 0, 1);
    return g;
  }
  return { at, spot, gates, begin, where, step, create, TOP, LAND, SPOT, FT };
})();
if (typeof module !== 'undefined') module.exports = Entry;

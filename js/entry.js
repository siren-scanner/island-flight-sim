// Bringing the space shuttle home: the path down from orbit, how far above or below it you are, and the computer that can fly it.
const Entry = (() => {
  const W = typeof World !== 'undefined' ? World : require('./terrain.js'), E = typeof Flight !== 'undefined' ? Flight : require('./flight.js'), G = 9.81, FT = .3048;
  // [metres to go, height above the runway, true airspeed], drawn by bake-entry.js from a flight with the real flight model
  const PATH = [[333177,62000,1350],[321722,60815,1354],[310301,59474,1351],[299603,58083,1346],[288968,56581,1339],[279066,55082,1331],[269242,53507,1322],[259508,51871,1310],[250520,50304,1296],[241642,48717,1280],[232895,47129,1260],[224910,45674,1237],[217082,44261,1210],[209436,42913,1178],[202002,41653,1141],[194808,40498,1100],[187880,39461,1055],[181242,38548,1007],[174912,37753,959],[168834,37031,922],[162991,36359,889],[157371,35717,855],[151959,35085,821],[146751,34462,792],[141730,33855,764],[136894,33270,735],[132243,32707,707],[127438,32125,676],[122844,31569,646],[118462,31037,615],[114292,30529,585],[110321,30033,559],[106525,29527,536],[102880,28999,517],[99369,28439,499],[95980,27847,484],[92698,27227,470],[89517,26585,457],[86427,25934,445],[83424,25284,433],[80504,24650,421],[77664,24041,409],[74904,23466,397],[72223,22929,385],[69621,22431,372],[67098,21967,361],[64825,21563,350],[62617,21178,340],[60475,20803,330],[58397,20433,320],[56380,20060,311],[54418,19679,304],[52501,19288,298],[50626,18891,292],[48787,18493,287],[47120,18132,282],[45483,17776,279],[43874,17254,286],[42280,16542,294],[40796,15865,299],[39294,15179,301],[37921,14551,302],[36546,13922,302],[35176,13296,300],[33952,12736,298],[32738,12183,294],[31535,11654,290],[30345,11152,284],[29302,10725,279],[28273,10312,275],[27258,9911,270],[26258,9523,266],[25276,9144,261],[24313,8776,255],[23485,8460,251],[22672,8150,246],[21875,7846,242],[21092,7547,237],[20324,7252,233],[19570,6963,229],[18831,6677,224],[18105,6396,220],[17393,6119,216],[16794,5884,213],[16203,5653,210],[15622,5423,207],[15049,5197,204],[14485,4972,201],[13929,4751,198],[13381,4531,195],[12841,4314,193],[12396,4135,191],[11957,3957,189],[11523,3781,186],[11093,3606,185],[10668,3433,183],[10248,3261,181],[9832,3091,179],[9421,2921,177],[9095,2787,176],[8771,2654,174],[8450,2521,173],[8132,2389,172],[7816,2258,170],[7502,2128,169],[7191,1999,168],[6883,1870,167],[6576,1743,165],[6348,1647,165],[6121,1552,164],[5895,1458,163],[5670,1364,162],[5447,1270,161],[5225,1177,160],[5004,1084,159],[4784,992,159],[4565,899,158],[4348,808,157],[4131,717,156],[3916,626,155],[3701,535,155],[3488,445,155],[3276,348,156],[3059,263,154],[2838,201,152],[2618,156,148],[2402,123,144],[2191,99,139],[1986,81,135],[1787,68,131],[1595,58,126],[1409,51,122],[1228,44,118],[1054,38,115],[885,32,111],[721,26,107],[563,20,104],[410,15,100],[214,10,96],[27,5,92]];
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
  function gates(f, from) {
    return GATES.filter(D => D < from - 1500).map(D => { const { x, z, y, hdg } = local(f, D); return { x, z, y, ry: Math.PI - hdg, size: clamp(D / 5500, 2.2, 34), D }; });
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
    const want = -Math.atan(g.a.slope) + clamp((g.a.h - g.h) / (V * 14), -.12, .12), now = Math.asin(clamp(s.v[1] / V, -1, 1));
    // Below the speed of sound height is speed: too slow, and it dives to win it back
    const quick = g.a.v * Math.sqrt(E.air(g.a.h).rho / 1.225), slow = clamp((1.3 - s.mach) / .3, 0, 1) * clamp((s.ias - quick) / quick * 1.2, -.3, .1);
    s.hold = clamp(want + slow, now - .1, now + .1);
    const over = g.high / clamp(g.h * .5, 900, 9000); s.thr = clamp(s.thr + clamp((g.D > 290000 ? 0 : .38) + over * 1.6 - s.thr, -dt * .3, dt * .3), 0, 1);
    return g;
  }
  return { at, spot, gates, begin, where, step, create, TOP, LAND, SPOT, FT };
})();
if (typeof module !== 'undefined') module.exports = Entry;

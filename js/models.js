// The aircraft models, built from code. Models.make(id) returns a posed-by-state object.
// Model axes: x right, y up, z back, origin at the centre of mass, metres.
const Models = (() => {
  const RED = '#c62f22', CREAM = '#f5ecd8', DARK = '#1c2428', C = h => new THREE.Color(h);
  const merge = list => { // [geometry, colour] pairs into one coloured geometry
    const p = [], n = [], c = [];
    for (let [g, h] of list) {
      g = g.index ? g.toNonIndexed() : g; const k = C(h), P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i++) { p.push(P[i]); n.push(N[i]); }
      for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  };
  const lay = g => g.rotateX(Math.PI / 2), up = g => g.rotateY(-Math.PI / 2);

  function make(id) {
    const plane = new THREE.Group(), body = new THREE.Group(), inside = new THREE.Group(), move = { props: [], outsideOnly: [] };
    plane.add(body, inside); inside.visible = false;
    const std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
    const paint = std({ roughness: .32, metalness: .05, vertexColors: true }), matt = std({ roughness: .72, metalness: 0, vertexColors: true });
    const dark = std({ color: '#20282b', roughness: .95 }), light = std({ color: CREAM, roughness: .6 }), lampM = c => new THREE.MeshBasicMaterial({ color: c });
    const glass = new THREE.MeshStandardMaterial({ color: '#14262e', roughness: .06, metalness: .55, side: THREE.DoubleSide });
    // Skin a surface through rings of equal length. colour(ringIndex, pointIndex, x, y, z)
    function loft(rings, colour, close = true) {
      const n = rings[0].length, p = [], c = [], ix = [];
      rings.forEach((r, i) => r.forEach((v, j) => { p.push(...v); const k = C(colour(i, j, ...v)); c.push(k.r, k.g, k.b); }));
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (close ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
      for (const e of [0, rings.length - 1]) { const m = p.length / 3, r = rings[e]; const q = [0, 1, 2].map(k => r.reduce((s, v) => s + v[k], 0) / n); p.push(...q); const k = C(colour(e, 0, ...r[0])); c.push(k.r, k.g, k.b); for (let j = 0; j < n; j++) ix.push(m, e * n + j, e * n + (j + 1) % n); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
    }
    const oval = (z, w, lo, hi, e = 2.6, n = 28) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, s = Math.sin(t), k = Math.cos(t), f = v => Math.sign(v) * Math.pow(Math.abs(v), 2 / e); return [f(k) * w, (lo + hi) / 2 + f(s) * (hi - lo) / 2, z]; });
    // Densify the ring list along the fuselage for smooth shading and a crisp stripe
    const spread = (rows, k) => { const o = []; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < k; j++) { const t = j / k, a = rows[i], b = rows[i + 1]; o.push(a.map((v, m) => v + (b[m] - v) * t)); } o.push(rows[rows.length - 1]); return o; };
    const add = (g, m = paint, parent = body) => { const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); return o; };

    const stick = (a, b, r, col, parent = body, flat = 1) => { const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A); const m = add(merge([[new THREE.CylinderGeometry(r, r, d.length(), 8).scale(1, 1, flat), col]]), paint, parent); m.position.copy(A.add(Bv).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
    // Aerofoil sections. t runs from leading edge (0) to trailing edge (1).
    const half = t => .6 * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1015 * t ** 4) * 1.15;
    const foil = (x, y, z, c, a, b, th = 1) => { const o = [], n = 9; for (let i = n; i >= 0; i--) { const t = a + (b - a) * (i / n) ** 1.6; o.push([x, y + half(t) * c * th + .02 * c * Math.sin(t * 3.1), z + t * c]); } for (let i = 0; i <= n; i++) { const t = a + (b - a) * (i / n) ** 1.6; o.push([x, y - half(t) * c * th * .7 + .02 * c * Math.sin(t * 3.1), z + t * c]); } return o; };
    const flat = (pts, w, col) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: w - .03, bevelEnabled: true, bevelSize: .025, bevelThickness: .015, bevelSegments: 2 }).translate(0, 0, -w / 2); return merge([[g, col]]); };
    const rod = (a, b, r, m) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); inside.add(o); };
    const slab = (w, h, d, x, y, z, col) => [new THREE.BoxGeometry(w, h, d).translate(x, y, z), col];
    const ball = (sx, sy, sz, x, y, z, col) => [new THREE.SphereGeometry(1, 16, 12).scale(sx, sy, sz).translate(x, y, z), col];
    const tyre = (r, w, x, y, z) => [new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).translate(x, y, z), DARK];
    // A wing panel between span stations; le and ch give the leading edge and chord at each one, y its height
    const panel = (xs, y, le, ch, a, b, th, col, mat = paint, parent = body) => add(loft(xs.map(x => foil(x, y(x), le(x), ch(x), a, b, th)), col), mat, parent);
    const flapPanel = (x0, x1, y, le, ch, from, th, col, mat = paint) => { // control surface hinged at `from` of the chord
      const g = new THREE.Group(), hz = x => le(x) + ch(x) * from; g.position.set(x0, y(x0), hz(x0)); g.rotation.order = 'YXZ'; body.add(g);
      const turn = new THREE.Group(); g.rotation.y = -Math.atan2(hz(x1) - hz(x0), x1 - x0); g.add(turn);
      const inner = new THREE.Group(); inner.rotation.y = -g.rotation.y; turn.add(inner);
      add(loft([x0, x1].map(x => foil(x - x0, y(x) - y(x0), le(x) - hz(x0), ch(x), from + .005, 1, th)), col), mat, inner); return turn;
    };
    function prop(x, y, z, r, hub, n, col) {
      const g = new THREE.Group(), blades = new THREE.Group(); g.position.set(x, y, z); plane.add(g); g.add(blades);
      const spin = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(Math.sqrt(i / 8) * hub * .56, hub * (1 - i / 8)));
      add(merge([[new THREE.LatheGeometry(spin, 20).rotateX(-Math.PI / 2), col]]), paint, g);
      for (let i = 0; i < n; i++) add(merge([[new THREE.SphereGeometry(1, 10, 8).scale(r * .087, r * .49, .02).rotateY(.5).translate(0, r * .53, 0), DARK]]), paint, blades).rotation.z = i / n * Math.PI * 2;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float a;void main(){float r=length(u);gl_FragColor=vec4(mix(vec3(.12),vec3(.95,.8,.4),smoothstep(.93,.95,r)),a*(.13+.16*smoothstep(.92,.95,r))*smoothstep(1.,.985,r));}' }));
      g.add(disc); move.props.push({ blades, disc });
    }
    function lights(l, r, t) {
      for (const [p, c] of [[l, '#ff2a1a'], [r, '#1aff6a']]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), lampM(c)); m.position.set(...p); body.add(m); }
      move.strobe = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), lampM('#ffffff')); move.strobe.position.set(...t); body.add(move.strobe);
    }
    const ailerons = s => { move.al.rotation.x = s.ctl.x * .35; move.ar.rotation.x = -s.ctl.x * .35; };
    const flaps = s => { if (move.fl) move.fl.rotation.x = move.fr.rotation.x = s.flapPos * .2; };
    const tail = s => { move.el.rotation.x = -s.ctl.y * .4; move.ru.rotation.y = s.ctl.r * .4; };

    const kinds = {
      trainer(wet, RED = '#c62f22') {
      const hull = spread([[-2.42, .36, -.36, .28], [-2.3, .45, -.46, .37], [-2.0, .53, -.57, .44], [-1.2, .58, -.66, .5], [-.8, .6, -.7, .52], [.2, .61, -.72, .54], [1.2, .55, -.64, .54], [2.4, .35, -.34, .5], [3.6, .19, -.05, .45], [4.75, .05, .2, .4]], 4);
        add(loft(hull.map(r => oval(...r)), (i, j, x, y, z) => z < -2.25 ? '#c9ccca' : (y < -.02 + z * .06 ? RED : CREAM)));
        const cab = add(loft(spread([[-1.2, .5, .3, .5], [-.55, .54, .3, 1.12], [.75, .54, .3, 1.16], [1.35, .44, .3, .92], [2.15, .3, .3, .5]], 2).map(r => oval(...r, 3.6)), () => '#ffffff'), glass);
        const frames = new THREE.Group(); body.add(frames);
        for (const s of [-1, 1]) {
          stick([s * .52, .46, -1.14], [s * .53, 1.1, -.52], .035, CREAM, frames); stick([s * .565, .4, -.1], [s * .55, 1.12, -.1], .045, CREAM, frames); stick([s * .56, .4, .75], [s * .54, 1.12, .75], .045, CREAM, frames); stick([s * .53, 1.1, .75], [s * .32, .5, 2.05], .05, CREAM, frames);
          stick([s * .56, -.5, -.25], [s * 2.8, 1.12, -.22], .035, CREAM, body, 2.2); stick([s * .56, -.5, -.2], [s * 2.8, 1.12, .32], .025, CREAM, body, 2);
          if (wet) continue;
          stick([s * .42, -.6, .2], [s * 1.28, -1.02, .28], .06, '#c9ccca', body, 2);
          const x = s * 1.32;
          add(merge([[new THREE.CylinderGeometry(.22, .22, .15, 18).rotateZ(Math.PI / 2).translate(x, -1.08, .28), DARK]]));
          add(merge([[new THREE.SphereGeometry(1, 14, 10).scale(.13, .2, .5).translate(x, -.98, .36), RED]]));
        }
        if (!wet) stick([0, -.4, -1.7], [0, -1.02, -1.62], .045, '#c9ccca');
        if (!wet) add(merge([[new THREE.CylinderGeometry(.19, .19, .13, 18).rotateZ(Math.PI / 2).translate(0, -1.11, -1.6), DARK], [new THREE.SphereGeometry(1, 14, 10).scale(.12, .18, .42).translate(0, -1.0, -1.54), RED]]));
        for (const s of [-1, 1]) add(merge([[new THREE.SphereGeometry(.13, 10, 8).scale(1.1, .8, .4).translate(s * .24, .02, -2.36), DARK]]));
        stick([.3, -.5, -1.7], [.3, -.82, -1.5], .05, '#8d8f8e');

        const chord = x => Math.abs(x) < 2.9 ? 1.6 : 1.6 - (Math.abs(x) - 2.9) * .17, wy = x => 1.17 + Math.abs(x) * .03, wz = x => -.72 + Math.max(0, Math.abs(x) - 2.9) * .06;
        const wingCol = (i, j, x) => Math.abs(x) > 4.55 ? RED : CREAM;
        const xs = [-5.5, -5.42, -5.2, -4.6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 4.6, 5.2, 5.42, 5.5], tip = x => Math.abs(x) > 5.45 ? .35 : Math.abs(x) > 5.4 ? .75 : 1;
        add(loft(xs.map(x => foil(x, wy(x), wz(x) + (1 - tip(x)) * .3, chord(x) * (.6 + .4 * tip(x)), 0, .75, tip(x))), wingCol));
        const surf = (x0, x1, col) => { // hinged along the 75% chord line
          const piv = new THREE.Group(), h = x => [wy(x), wz(x) + chord(x) * .75], [y0, z0] = h(x0); piv.position.set(x0, y0, z0); body.add(piv);
          add(loft([x0, (x0 + x1) / 2, x1].map(x => foil(x - x0, h(x)[0] - y0, wz(x) - z0, chord(x), .755, 1)), col), paint, piv); return piv;
        };
        move.fl = surf(-2.95, -.62, () => CREAM); move.fr = surf(.62, 2.95, () => CREAM); move.al = surf(-5.25, -3, (i) => i === 0 ? RED : CREAM); move.ar = surf(3, 5.25, i => i === 2 ? RED : CREAM);

        // Tailplane, drawn as (x, z) then laid flat; fin, drawn as (-z, y) then turned
        add(lay(flat([[-1.75, .32], [-1.62, .1], [-.1, -.35], [.1, -.35], [1.62, .1], [1.75, .32], [1.75, .4], [-1.75, .4]], .08, CREAM))).position.set(0, .34, 4.05);
        move.el = new THREE.Group(); move.el.position.set(0, .34, 4.49); body.add(move.el); add(lay(flat([[-1.75, 0], [1.75, 0], [1.6, .38], [.25, .46], [.12, .2], [-.12, .2], [-.25, .46], [-1.6, .38]], .06, RED)), paint, move.el);
        add(up(flat([[2.6, .42], [3.75, .78], [4.3, 1.72], [4.62, 1.72], [4.62, .34]], .09, RED)));
        move.ru = new THREE.Group(); move.ru.position.set(0, 0, 4.66); body.add(move.ru); add(up(flat([[0, .3], [.36, .24], [.5, .6], [.38, 1.78], [0, 1.74]], .07, CREAM)), paint, move.ru);

        prop(0, -.03, -2.52, .98, .36, 2, RED);

        // Navigation lights
        lights([-5.52, wy(5.5), -.35], [5.52, wy(5.5), -.35], [0, 1.86, 4.75]);

        // What the pilot sees
        const dash = add(loft(spread([[-1.16, .57, .1, .55], [-.98, .6, .05, .62], [-.7, .62, 0, .64], [-.6, .62, 0, .61], [-.45, .64, -.4, .58], [.6, .64, -.4, .57]], 2).map(r => oval(...r, 3.4)), () => '#ffffff'), dark, inside);
        dash.castShadow = false;
        for (const s of [-1, 1]) { rod([s * .54, .42, -1.12], [s * .56, 1.14, -.56], .024, light); rod([s * .57, .4, .12], [s * .57, 1.14, .12], .03, light); rod([s * .57, .42, -1], [s * .57, .42, 1.2], .035, dark); }
        rod([-.56, 1.13, -.56], [.56, 1.13, -.56], .03, light);
        move.outsideOnly = [cab, frames];
        move.pose = s => { ailerons(s); flaps(s); tail(s); };
      },

      seaplane() {
        const BLUE = '#1f6fa8'; kinds.trainer(true, BLUE);
        const legs = [];
        for (const s of [-1, 1]) {
          const hull = spread([[-3.1, .06, -1.2, -1.1], [-2.85, .2, -1.42, -1.0], [-2.2, .33, -1.64, -.98], [-1, .37, -1.73, -.98], [.3, .37, -1.73, -.98], [.34, .36, -1.66, -.98], [1.8, .3, -1.6, -1.0], [2.9, .14, -1.32, -1.06]], 3);
          add(loft(hull.map(([z, w, lo, hi]) => oval(z, w, lo, hi, 2.3, 20).map(p => [p[0] + s * 1.35, p[1], p[2]])), (i, j, x, y) => y > -1.1 ? BLUE : y > -1.3 ? CREAM : '#c9ccca'));
          for (const z of [-1.3, .75]) { stick([s * .5, -.5, z * .75], [s * 1.35, -1.02, z], .045, '#c9ccca', body, 2); stick([0, -1.05, z], [s * 1.35, -1.02, z], .035, '#c9ccca'); }
          stick([s * .5, -.5, .5], [s * 1.35, -1.02, -1.2], .025, '#c9ccca');
          stick([s * 1.35, -1.2, 2.85], [s * 1.35, -1.75, 3.0], .05, '#55595b', body, 3);
          for (const z of [-2, .3]) { const g = new THREE.Group(); g.position.set(s * 1.35, -1.5, z); body.add(g); add(merge([tyre(z > 0 ? .2 : .14, .12, 0, z > 0 ? -.3 : -.36, 0)]), paint, g); legs.push(g); }
        }
        const pose = move.pose; move.pose = s => { pose(s); for (const g of legs) { g.position.y = -1.5 + (1 - s.gear) * .38; g.visible = s.gear > .05; } };
      },

      boat() {
        const YEL = '#f4c21d', RED2 = '#c8321f', GREY = '#d9dcd8';
        const hull = spread([[-9.3, .15, .1, .5], [-8.9, .6, -.45, .85], [-7.9, 1.05, -1.25, 1.3], [-6.6, 1.25, -1.85, 1.62], [-4.5, 1.32, -2.1, 1.75], [.7, 1.32, -2.12, 1.75], [.75, 1.3, -1.9, 1.75], [3.5, 1.15, -1.75, 1.7], [6.2, .8, -1.1, 1.62], [9, .4, .25, 1.55], [10.4, .12, 1, 1.45]], 5);
        // A boat's V bottom under a rounded cabin
        const ring = ([z, w, lo, hi]) => oval(z, w, lo, hi, 2.7, 32).map(([x, y]) => [x, y < (lo + hi) / 2 ? Math.max(y, lo + Math.abs(x) * .32) : y, z]);
        add(loft(hull.map(ring), (i, j, x, y, z) => y < -1.15 + z * .05 ? RED2 : Math.abs(y + .72 - z * .05) < .16 ? '#ffffff' : YEL));
        const win = []; for (const s of [-1, 1]) for (const z of [-4.9, -4, -3.1, 2.6, 3.5]) win.push(slab(.05, .42, .5, s * 1.3, .75, z, '#14262e')); add(merge(win));
        const nose = add(loft(spread([[-7.75, .55, .9, 1.35], [-7.1, .95, .95, 1.95], [-6.2, 1.1, 1.0, 2.12], [-5.4, .9, 1.2, 1.9]], 2).map(r => oval(...r, 2.6, 24)), () => '#ffffff'), glass);
        const y = x => 2.15 + Math.abs(x) * .004, le = x => -1.75 + Math.max(0, Math.abs(x) - 6) * .05, ch = x => 3.6 - Math.max(0, Math.abs(x) - 6) * .13, col = (i, j, x) => Math.abs(x) > 12.6 ? RED2 : YEL;
        panel([-14.3, -14.2, -12.61, -12.6, -6, 0, 6, 12.6, 12.61, 14.2, 14.3], y, le, x => ch(x) * (Math.abs(x) > 14.25 ? .8 : 1), 0, .75, 1, col);
        move.fl = flapPanel(-8.6, -1.6, y, le, ch, .75, 1, () => YEL); move.fr = flapPanel(1.6, 8.6, y, le, ch, .75, 1, () => YEL);
        move.al = flapPanel(-14, -8.7, y, le, ch, .75, 1, () => RED2); move.ar = flapPanel(8.7, 14, y, le, ch, .75, 1, () => RED2);
        add(merge([ball(1.2, .5, 2.6, 0, 1.75, .1, YEL)]));
        for (const s of [-1, 1]) {
          add(loft(spread([[-4.1, .4, 2.05, 2.75], [-3.8, .58, 1.86, 2.95], [-2, .62, 1.8, 3.0], [.6, .5, 1.95, 2.85], [2.6, .12, 2.3, 2.6]], 3).map(([z, w, lo, hi]) => oval(z, w, lo, hi, 2.3, 20).map(p => [p[0] + s * 4.3, p[1], p[2]])), (i, j, x, Y, z) => z < -3.7 ? '#5d6468' : YEL));
          prop(s * 4.3, 2.4, -4.2, 1.95, .5, 4, RED2);
          add(loft(spread([[-1.7, .05, -.8, -.6], [-1.3, .3, -1.05, -.4], [0, .38, -1.15, -.35], [1.4, .1, -.75, -.45]], 3).map(([z, w, lo, hi]) => oval(z, w, lo, hi, 2.2, 14).map(p => [p[0] + s * 11.2, p[1], p[2]])), (i, j, x, Y) => Y > -.7 ? YEL : RED2));
          stick([s * 11.2, -.5, -.5], [s * 11.2, 2.15, -.5], .08, GREY, body, 2.4); stick([s * 11.2, -.5, .6], [s * 11.2, 2.15, .3], .06, GREY, body, 2.4); stick([s * 1.2, .3, -.6], [s * 6.6, 2.1, -.5], .08, GREY, body, 2.4);
        }
        add(up(flat([[6.4, 1.4], [8.4, 2.3], [9.4, 5.4], [10.6, 5.5], [10.5, 1.2]], .24, YEL))); add(up(flat([[8.9, 3.8], [9.4, 5.4], [10.6, 5.5], [10.6, 3.8]], .26, RED2)));
        move.ru = new THREE.Group(); move.ru.position.set(0, 0, 10.6); body.add(move.ru); add(up(flat([[-.05, 1.4], [.8, 1.6], [.8, 5.2], [.02, 5.35]], .16, YEL)), paint, move.ru);
        const ty = () => 3.6, tl = x => 8.7 + Math.abs(x) * .1, tc = x => 1.9 - Math.abs(x) * .16; panel([-5, -4.9, 0, 4.9, 5], ty, tl, tc, 0, .7, 1, () => YEL);
        move.el = new THREE.Group(); move.el.position.set(0, 3.6, 10.08); body.add(move.el); add(lay(flat([[-4.9, .05], [4.9, .05], [4.85, .4], [0, .62], [-4.85, .4]], .1, RED2)), paint, move.el);
        const legs = [[-2, .8], [2, .8], [0, -6.8]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x * .68, -1.2, z); body.add(g); const r = x ? .5 : .32, X = x * .32; stick([0, 0, 0], [X, r - 1.6, 0], .1, GREY, g); add(merge([tyre(r, .3, X, r - 1.6, 0)]), paint, g); return g; });
        lights([-14.35, 2.25, -.6], [14.35, 2.25, -.6], [0, 5.7, 10.2]);
        const d = add(loft(spread([[-7.9, .8, .1, .72], [-7.45, .98, .1, .8], [-7.3, 1, .1, .76]], 2).map(r => oval(...r, 3)), () => '#ffffff'), dark, inside); d.castShadow = false;
        const roof = add(loft([[-7.3, .85, 1.62, 1.8], [-5.6, 1.1, 1.66, 1.8]].map(r => oval(...r, 4)), () => '#ffffff'), light, inside); roof.castShadow = false;
        for (const x of [-.95, -.33, .33, .95]) rod([x * 1.05, .75, -7.5], [x * .92, 1.66, -7.15], .035, light);
        const shell = body.children[0]; move.outsideOnly = [nose, shell];
        move.pose = s => { ailerons(s); flaps(s); tail(s); legs.forEach((g, i) => { g.visible = s.gear > .03; g.rotation.x = i < 2 ? 0 : -(1 - s.gear) * 1.7; g.rotation.z = i < 2 ? (i ? 1 : -1) * (1 - s.gear) * 1.6 : 0; }); };
      },

      biplane() {
        const YEL = '#f2b51d', NAVY = '#16324f', WHITE = '#f4f1e8';
        const hull = spread([[-1.75, .42, -.5, .38], [-1.65, .5, -.58, .46], [-1.1, .53, -.62, .5], [-.3, .46, -.6, .52], [.5, .42, -.55, .5], [1.2, .36, -.46, .52], [2.4, .2, -.22, .36], [3.55, .05, .02, .2]], 5);
        const nearSeat = z => z > .15 && z < 1.05;
        add(loft(hull.map(r => oval(...r, 2.4)), (i, j, x, y, z) => z < -1.6 ? '#5d6468' : y > .1 + z * .02 && z > 1.1 ? NAVY : Math.abs(y + .02 - z * .03) < .07 ? WHITE : YEL));
        // Radial engine face, cockpit rim, headrest and pilot
        add(merge([...Array.from({ length: 9 }, (_, i) => [new THREE.CylinderGeometry(.06, .07, .2, 8).rotateZ(i / 9 * 6.283).translate(-Math.sin(i / 9 * 6.283) * .26, Math.cos(i / 9 * 6.283) * .26 - .06, -1.8), '#8d8f8e'])]));
        add(merge([[new THREE.TorusGeometry(.31, .045, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 1.35).translate(0, .5, .78), DARK]]));
        const seat = new THREE.Group(); body.add(seat);
        add(merge([ball(.3, .2, .55, 0, .5, 1.45, NAVY)]));
        add(merge([ball(.13, .15, .14, 0, .78, .85, '#7a4a2a'), ball(.2, .22, .16, 0, .5, .86, '#4a5a3a'), slab(.2, .06, .05, 0, .8, .74, '#20282b')]), paint, seat);
        const screen = add(loft([[-.02, .1], [.1, .3]].map(([z, h]) => Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [Math.cos(a) * .27, .46 + Math.sin(a) * h, .3 + z + Math.abs(Math.cos(a)) * .12]; })), () => '#ffffff', false), glass);
        // Wings: upper swept, lower straight, with banded tips
        const burst = (i, j, x) => { const a = Math.abs(x); return a > 2.705 || a > 1.905 && a < 2.205 ? NAVY : YEL; };
        const xs = [-3.15, -3.08, -2.71, -2.7, -2.21, -2.2, -1.91, -1.9, -1, 0, 1, 1.9, 1.91, 2.2, 2.21, 2.7, 2.71, 3.08, 3.15], tip = x => Math.abs(x) > 3.1 ? .5 : Math.abs(x) > 3 ? .85 : 1;
        const top = [() => .98, x => -.95 + Math.abs(x) * .14 + (1 - tip(x)) * .25, x => .98 * tip(x)];
        panel(xs, ...top, 0, 1, .9, burst);
        const lowY = x => -.42 + Math.abs(x) * .05, lowLe = x => -.28 + (1 - tip(x)) * .25, lowCh = x => .95 * tip(x);
        panel(xs, lowY, lowLe, lowCh, 0, .76, .9, burst);
        move.al = flapPanel(-2.95, -1.2, lowY, lowLe, () => .95, .76, .9, () => YEL); move.ar = flapPanel(1.2, 2.95, lowY, lowLe, () => .95, .76, .9, () => YEL);
        const wires = new THREE.Group(); body.add(wires);
        for (const s of [-1, 1]) {
          stick([s * 2.3, -.3, -.05], [s * 2.3, .98, -.45], .03, WHITE, body, 2.4); stick([s * 2.3, -.3, .4], [s * 2.3, .98, .02], .03, WHITE, body, 2.4); stick([s * 2.3, -.3, .4], [s * 2.3, .98, -.45], .022, WHITE, body, 2);
          stick([s * .32, .44, -.6], [s * .5, .98, -.6], .025, WHITE); stick([s * .32, .44, -.05], [s * .5, .98, -.2], .025, WHITE);
          stick([s * .42, -.4, .1], [s * 2.25, .96, -.2], .008, '#cfd3d4', wires); stick([s * .5, .96, -.3], [s * 2.25, -.3, .15], .008, '#cfd3d4', wires);
          stick([s * .3, -.5, -.5], [s * .82, -1, -.62], .05, YEL, body, 2);
          add(merge([tyre(.22, .13, s * .85, -1.03, -.62), ball(.12, .22, .42, s * .85, -.92, -.52, YEL)]));
        }
        stick([.0, -.2, 3.0], [0, -.36, 3.32], .03, '#cfd3d4'); add(merge([tyre(.08, .06, 0, -.36, 3.35)]));
        add(lay(flat([[-1.15, .2], [-.95, -.12], [-.1, -.42], [.1, -.42], [.95, -.12], [1.15, .2], [1.15, .26], [-1.15, .26]], .06, YEL))).position.set(0, .16, 2.95);
        move.el = new THREE.Group(); move.el.position.set(0, .16, 3.24); body.add(move.el); add(lay(flat([[-1.15, 0], [1.15, 0], [.95, .34], [.15, .36], [.08, .15], [-.08, .15], [-.15, .36], [-.95, .34]], .05, NAVY)), paint, move.el);
        add(up(flat([[2.45, .3], [3.0, .75], [3.3, 1.08], [3.48, 1.1], [3.48, .1]], .06, YEL)));
        move.ru = new THREE.Group(); move.ru.position.set(0, 0, 3.5); body.add(move.ru); add(up(flat([[0, .02], [.3, .02], [.42, .5], [.3, 1.0], [0, 1.1]], .05, NAVY)), paint, move.ru);
        prop(0, -.06, -1.95, .98, .3, 2, YEL); lights([-3.18, .98, -.3], [3.18, .98, -.3], [0, 1.16, 3.5]);
        const rim = add(loft(spread([[-.35, .46, .1, .53], [0, .47, .1, .58], [.12, .48, .1, .57], [.3, .48, -.3, .555], [1.6, .48, -.3, .555]], 2).map(r => oval(...r, 2.8)), () => '#ffffff'), dark, inside); rim.castShadow = false;
        move.outsideOnly = [seat, screen]; move.pose = s => { ailerons(s); tail(s); };
      },

      jumbo(two) { // two: the full double-decker
        const WHITE = '#f4f5f2', A = two ? '#c8402f' : '#1c4f8f', B2 = two ? '#f0b040' : '#e08a24', GREY = '#c4cacc', L = two ? 1.04 : 1, W = two ? 3.75 : 3.25, lo = two ? -3.8 : -3.2, hi = two ? 4.75 : 3.3, eye = two ? [0, 1.6, -33.6] : [0, 5.3, -30.4];
        const paintJob = (i, j, x, y, z) => z > 24 * L - (y > 0 ? y * .8 : 0) ? A : y < lo + 1.5 ? GREY : WHITE;
        const hull = spread([[-35 * L, .25, -.9, -.3], [-34.4 * L, 1.1, lo * .5, hi * .16], [-33 * L, 2.0, lo * .75, hi * .5], [-31 * L, 2.75, lo * .92, hi * .8], [-28 * L, W * .97, lo, hi * .97], [-24 * L, W, lo, hi], [14 * L, W, lo, hi], [22 * L, W * .85, lo * .45, hi * .98], [29 * L, W * .48, hi * .12, hi * .93], [35.5 * L, .35, hi * .55, hi * .8]], 5);
        const shell = [add(loft(hull.map(q => oval(...q, 2.1, 40)), paintJob))];
        if (!two) shell.push(add(loft(spread([[-32.6, .3, .8, 1.6], [-31.4, 1.5, .6, 4.3], [-29.6, 2.25, .5, 5.75], [-26, 2.6, .5, 6.15], [-14, 2.6, .5, 6.1], [-9, 1.9, .5, 4.8], [-4.5, .5, .5, 3.1]], 4).map(q => oval(...q, 2.1, 28)), () => WHITE)));
        const win = [], row = (y, z0, z1, w) => { for (let z = z0; z < z1; z += 1.05) for (const q of [-1, 1]) win.push(slab(.12, .46, .32, q * w, y, z, '#1a2b33')); }, wide = (y, m = W) => m * Math.sqrt(Math.max(1 - ((y - (lo + hi) / 2) / ((hi - lo) / 2)) ** 2, 0)) + .0;
        if (two) { row(-.2, -28, 23, wide(-.2)); row(2.5, -27, 21, wide(2.5)); } else { row(.9, -27, 23, wide(.9)); row(4.1, -28, -12, 2.42); }
        for (const [y, z] of [[two ? -.7 : .2, -29.5], [two ? -.7 : .2, -12], [two ? -.7 : .2, 7], [two ? -.7 : .2, 21]]) for (const q of [-1, 1]) win.push(slab(.1, 2, 1.15, q * wide(y), y, z * L, '#d2d6d4')); shell.push(add(merge(win)));
        const cz = eye[2] - 1.15, cy = eye[1], cw = two ? 1.75 : 1.45, nose = add(merge([[new THREE.SphereGeometry(1, 20, 10, 0, 6.3, 0, 1.6).scale(cw, 1.05, 1.5).translate(0, cy - .35, cz + .6), '#14262e']]), glass); shell.push(nose);
        // Swept wings that bend upwards towards the tips
        const S = two ? 1.33 : 1, y = x => lo + 1.1 + Math.abs(x) * .085 + (Math.abs(x) / 30 / S) ** 2 * 1.4, le = x => (two ? -14.5 : -12.5) + Math.abs(x) * .72, ch = x => { const a = Math.abs(x) / S; return (a < 10 ? 16.4 - a * .72 : 9.2 - (a - 10) * .272) * (two ? 1.18 : 1); }, tip = 29.7 * S;
        const xs = [-1, -.985, -.75, -.5, -.34, -.12, 0, .12, .34, .5, .75, .985, 1].map(v => v * tip), wcol = () => '#dfe3e3';
        panel(xs, y, le, x => ch(x) * (Math.abs(x) > tip * .99 ? .8 : 1), 0, .78, .8, wcol);
        move.fl = flapPanel(-tip * .66, -4, y, le, ch, .78, .8, wcol); move.fr = flapPanel(4, tip * .66, y, le, ch, .78, .8, wcol); move.al = flapPanel(-tip * .95, -tip * .68, y, le, ch, .78, .8, wcol); move.ar = flapPanel(tip * .68, tip * .95, y, le, ch, .78, .8, wcol);
        add(merge([ball(W * 1.05, 1.9, 13, 0, lo + 1.2, -1, GREY)])); for (const q of [-1, 1]) add(up(flat([[le(tip) + .6, 0], [le(tip) + 2.6, 2.5], [le(tip) + 3.8, 2.5], [le(tip) + 3.4, 0]], .14, A))).position.set(q * tip, y(tip) - .1, 0);
        move.fans = [];
        for (const q of [-1, 1]) for (const v of [.4, .68]) {
          const x = q * v * tip, R2 = two ? 1.75 : 1.5, ez = le(x) - 3.6, ey = y(x) - R2 * 1.5, tube = (r0, r1, z0, z1) => new THREE.CylinderGeometry(r1, r0, z1 - z0, 28, 1, true).rotateX(Math.PI / 2).translate(x, ey, (z0 + z1) / 2 + ez);
          add(merge([[tube(R2 * .97, R2, 0, .5), '#cfd4d6'], [tube(R2, R2 * 1.03, .5, 2.4), A], [tube(R2 * 1.03, R2 * .72, 2.4, 5.2), A], [tube(R2 * .6, R2 * .34, 5.0, 6.9), '#5b6064'], [new THREE.ConeGeometry(R2 * .33, 1.6, 16).rotateX(Math.PI / 2).translate(x, ey, ez + 7.4), '#44494c'], slab(.42, R2 * 1.1, 5.2, x, ey + R2 * 1.05, ez + 4.6, WHITE)]));
          const fan = new THREE.Group(); fan.position.set(x, ey, ez + .55); body.add(fan); add(merge([[new THREE.CircleGeometry(R2 * .96, 28).rotateY(Math.PI), '#15191b'], ...Array.from({ length: 12 }, (_, i) => [new THREE.BoxGeometry(.24, R2 * .8, .05).translate(0, R2 * .52, -.06).rotateZ(i / 12 * 6.2832), '#4d565b']), [new THREE.ConeGeometry(R2 * .24, .7, 14).rotateX(-Math.PI / 2).translate(0, 0, -.35), '#d8dcdc'], [new THREE.BoxGeometry(.09, .32, .03).translate(R2 * .1, .12, -.42), '#1c2428']]), matt, fan); move.fans.push(fan);
        }
        // Tail
        const F = two ? 1.12 : 1, ty = hi * .72; add(up(flat([[20 * L, hi * .85], [24.5 * L, hi + 1.6], [32.5 * L, hi + 10.6 * F], [36.2 * L, hi + 10.6 * F], [33.6 * L, hi * .7]], .5, A))); add(up(flat([[27.6 * L, hi + 4.6], [29.8 * L, hi + 7], [34.4 * L, hi + 7], [33.9 * L, hi + 4.6]], .53, B2)));
        move.ru = new THREE.Group(); move.ru.position.set(0, 0, 34 * L); body.add(move.ru); add(up(flat([[-.2, hi], [1.2, hi], [3.7, hi + 10 * F], [2, hi + 10.2 * F]], .34, A)), paint, move.ru);
        const st = two ? 14.8 : 11, tl = x => 26.4 * L + Math.abs(x) * .68, tc = x => 8.4 * F - Math.abs(x) * (two ? .4 : .48); panel([-1, -.98, 0, .98, 1].map(v => v * st), x => ty + Math.abs(x) * .1, tl, tc, 0, .74, .8, () => WHITE);
        move.el = new THREE.Group(); move.el.position.set(0, ty, 0); body.add(move.el);
        const legs = [[-5.6, two ? 3.6 : 3.2], [-2.3, two ? 5.4 : 4.6], [2.3, two ? 5.4 : 4.6], [5.6, two ? 3.6 : 3.2], [0, two ? -26.6 : -23.4]].map(([x, z]) => {
          const g = new THREE.Group(), h = two ? 7.4 : 6.4, r2 = x ? .72 : .62; g.position.set(x, lo + .5, z - (x ? 1.6 : 0)); body.add(g); const Y0 = -h + r2 + .1 - lo - .5; stick([0, 0, 0], [0, Y0, 0], .2, '#c9ccca', g);
          const w = []; for (const dz of x ? [-1.6, 0, 1.6].slice(two ? 0 : 1) : [0]) for (const q of [-1, 1]) w.push(tyre(r2, .46, q * .62, Y0, dz)); add(merge(w), paint, g); return g;
        });
        lights([-tip - .1, y(tip) + .1, le(tip) + 1], [tip + .1, y(tip) + .1, le(tip) + 1], [0, hi + 10.8 * F, 35 * L]); for (const m of body.children) if (m.geometry?.type === 'SphereGeometry' && m.geometry.parameters?.radius < .1) m.scale.setScalar(5);
        const deck = new THREE.Group(); deck.position.set(0, eye[1] - .95, eye[2] + 9.3); inside.add(deck); const dash = add(loft(spread([[-10.6, .95, -.4, .4], [-10.05, 1.15, -.4, .5], [-9.9, 1.2, -.4, .47]], 2).map(q => oval(...q, 3)), () => '#ffffff'), dark, deck); dash.castShadow = false; const roof = add(loft([[-10, 1.05, 1.42, 1.6], [-8.4, 1.3, 1.46, 1.6]].map(q => oval(...q, 4)), () => '#ffffff'), light, deck); roof.castShadow = false;
        for (const x of [-1.1, -.38, .38, 1.1]) { rod([x * 1.05, .42, -10.15], [x * .92, 1.46, -9.8], .04, light); deck.add(inside.children[inside.children.length - 1]); }
        move.outsideOnly = shell; let turn = 0;
        move.pose = (s, dt) => { ailerons(s); flaps(s); tail(s); turn += (4 + s.rpm * 40) * dt; for (const f of move.fans) f.rotation.z = turn; legs.forEach((g, i) => { g.visible = s.gear > .03; const k = 1 - s.gear; g.rotation.x = i === 4 ? -k * 1.6 : i % 3 ? k * 1.5 : 0; g.rotation.z = i === 0 ? k * 1.45 : i === 3 ? -k * 1.45 : 0; }); };
      },
      superjumbo() { kinds.jumbo(true); },

      airliner() {
        const WHITE = '#f3f4f0', TEAL = '#0f6a78', ORANGE = '#f08a24';
        const hull = spread([[-11.1, .12, -.55, -.35], [-10.8, .5, -.85, -.02], [-10.2, .85, -1.1, .45], [-9.3, 1.12, -1.28, 1.05], [-8.2, 1.3, -1.35, 1.38], [-6.5, 1.36, -1.38, 1.42], [3.5, 1.36, -1.38, 1.42], [6.5, 1.1, -.85, 1.4], [9.2, .6, .1, 1.28], [11.4, .12, .85, 1.1]], 6);
        add(loft(hull.map(r => oval(...r, 2.1, 36)), (i, j, x, y, z) => z > 6.2 ? TEAL : y < -.62 ? TEAL : y < -.5 ? ORANGE : WHITE));
        const win = []; for (const s of [-1, 1]) { for (let k = 0; k < 17; k++) win.push([new THREE.CylinderGeometry(.15, .15, .05, 12).rotateZ(Math.PI / 2).scale(1, 1.25, 1).translate(s * 1.335, .36, -7.1 + k * .74), '#14262e']); win.push(slab(.05, 1.5, .8, s * 1.345, -.05, -8.05, '#d9dcd8')); }
        add(merge(win));
        const nose = add(loft(spread([[-10.32, .6, .1, .46], [-9.95, .86, .08, .74], [-9.5, 1.06, .1, 1.0], [-9.05, 1.17, .3, 1.02]], 2).map(([z, w, lo, hi]) => oval(z, w + .015, lo, hi + .02, 2.1, 24)), () => '#ffffff'), glass);
        // Straight high wing with long nacelles
        const y = x => 1.52 + Math.abs(x) * .012, le = x => -1.35 + Math.max(0, Math.abs(x) - 5) * .07, ch = x => 2.75 - Math.max(0, Math.abs(x) - 5) * .165;
        const xs = [-13, -12.9, -9, -5, -2, 0, 2, 5, 9, 12.9, 13], col = (i, j, x) => Math.abs(x) > 12.5 ? ORANGE : WHITE;
        panel(xs, y, le, x => ch(x) * (Math.abs(x) > 12.95 ? .85 : 1), 0, .74, 1, col);
        panel([-5, 5].flatMap(x => [x]), y, le, ch, .73, .76, .6, () => WHITE);
        move.fl = flapPanel(-8.4, -1.4, y, le, ch, .74, 1, () => WHITE); move.fr = flapPanel(1.4, 8.4, y, le, ch, .74, 1, () => WHITE);
        move.al = flapPanel(-12.8, -8.5, y, le, ch, .74, 1, () => WHITE); move.ar = flapPanel(8.5, 12.8, y, le, ch, .74, 1, () => WHITE);
        add(merge([ball(1.25, .5, 2.6, 0, 1.3, .1, WHITE), ball(.62, .55, 2.3, -1.35, -1.0, .8, TEAL), ball(.62, .55, 2.3, 1.35, -1.0, .8, TEAL)]));
        for (const s of [-1, 1]) {
          add(loft(spread([[-3.35, .3, 1.02, 1.62], [-3.1, .44, .74, 1.74], [-1.6, .5, .66, 1.82], [.8, .44, .8, 1.8], [2.3, .12, 1.25, 1.62]], 3).map(([z, w, lo, hi]) => oval(z, w, lo, hi, 2.5, 20).map(p => [p[0] + s * 4.05, p[1], p[2]])), (i, j, X, Y, z) => Y < 1.0 ? TEAL : WHITE));
          add(merge([ball(.24, .12, .06, s * 4.05, .9, -3.3, DARK), [new THREE.CylinderGeometry(.13, .15, .7, 10).rotateX(Math.PI / 2).translate(s * 4.4, 1.1, 1.5), '#55595b']]));
          prop(s * 4.05, 1.3, -3.45, 1.95, .55, 6, ORANGE);
        }
        // T-tail
        add(up(flat([[5.2, 1.2], [7.6, 1.75], [9.7, 4.95], [10.9, 5.05], [10.75, 1.0]], .22, TEAL)));
        move.ru = new THREE.Group(); move.ru.position.set(0, 0, 10.85); body.add(move.ru); add(up(flat([[-.05, 1.15], [.75, 1.35], [.75, 4.9], [.08, 4.95]], .15, ORANGE)), paint, move.ru);
        const ty = () => 5.05, tl = x => 9.55 + Math.abs(x) * .16, tc = x => 1.75 - Math.abs(x) * .22;
        panel([-3.7, -3.6, 0, 3.6, 3.7], ty, tl, tc, 0, .68, 1, () => WHITE);
        move.el = new THREE.Group(); move.el.position.set(0, 5.05, 10.75); body.add(move.el); add(lay(flat([[-3.65, .05], [3.65, .05], [3.6, .35], [0, .62], [-3.6, .35]], .1, ORANGE)), paint, move.el);
        const legs = [[-2.1, .7], [2.1, .7], [0, -8.3]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x * .72, -1.05, z); body.add(g); const X = x * .28, r = x ? .46 : .33; stick([0, 0, 0], [X, r - 1.33, 0], .09, '#c9ccca', g); add(merge([tyre(r, .24, X - .2, r - 1.33, 0), tyre(r, .24, X + .2, r - 1.33, 0)]), paint, g); return g; });
        lights([-13.05, 1.68, -.5], [13.05, 1.68, -.5], [0, 5.25, 11]);
        const d = add(loft(spread([[-10.5, .8, -.4, .38], [-10.05, .95, -.4, .5], [-9.9, .97, -.4, .47]], 2).map(r => oval(...r, 3)), () => '#ffffff'), dark, inside); d.castShadow = false;
        const roof = add(loft([[-10, .85, 1.32, 1.5], [-8.4, 1.1, 1.36, 1.5]].map(r => oval(...r, 4)), () => '#ffffff'), light, inside); roof.castShadow = false;
        for (const x of [-.92, -.33, .33, .92]) rod([x * 1.05, .42, -10.1], [x * .92, 1.36, -9.8], .035, light);
        const shell = body.children[0]; move.outsideOnly = [nose, shell];
        move.pose = s => { ailerons(s); flaps(s); tail(s); legs.forEach((g, i) => { g.visible = s.gear > .03; g.rotation.x = i < 2 ? 0 : -(1 - s.gear) * 1.7; g.rotation.z = i < 2 ? (i ? 1 : -1) * -(1 - s.gear) * 1.5 : 0; }); };
      },

      f22() {
        const G1 = '#8b9092', G2 = '#62686b', G3 = '#9a9e9e', EDGE = '#aeb2b1';
        const patch = (x, z) => { const n = Math.sin(x * 1.1 + 2) + Math.sin(z * .75 + x * .4) + Math.sin(z * .33 - 1.2); return n > .7 ? G2 : G1; }; // broad two-tone camouflage
        // Blended body: a chine at the widest point, domed above and faceted below
        const ring = (z, w, yc, top, bot, box = 1.7) => { const o = [], n = 12; for (let i = 0; i <= n; i++) { const u = 1 - 2 * i / n; o.push([u * w, yc + (top - yc) * Math.pow(Math.max(0, 1 - Math.abs(u) ** box), .8), z]); } for (let i = 1; i < n; i++) { const u = -1 + 2 * i / n; o.push([u * w, yc - (yc - bot) * Math.min(1, (1 - Math.abs(u)) * 2.6), z]); } return o; };
        const rows = (r, k) => spread(r, k).map(q => ring(...q));
        const skin = (i, j, x, y, z) => z < -8.2 ? G3 : patch(x, z);
        const fore = add(loft(rows([[-9.6, .02, -.02, 0, -.04], [-8.9, .27, -.02, .18, -.22], [-7.6, .62, 0, .47, -.46], [-6, .92, .04, .68, -.68], [-4.4, 1.12, .1, .84, -.8], [-2.8, 1.25, .14, .95, -.86], [-1, 1.4, .16, .96, -.86], [1.5, 1.3, .16, .9, -.8]], 4), skin), matt);
        add(loft(rows([[-3.9, 1.95, .2, .5, -.82, 6], [-2.6, 2.1, .2, .72, -.94, 4], [0, 2.3, .16, .92, -.98, 2.6], [3, 2.35, .12, .82, -.92, 2.4], [5.4, 2.1, .1, .62, -.68, 2.6], [7, 1.72, .08, .42, -.42, 4]], 4), (i, j, x, y, z) => i === 0 && Math.abs(x) < 1.94 ? DARK : skin(i, j, x, y, z)), matt);
        for (const s of [-1, 1]) { // swept intake mouths
          const m = [[1.08, .3, -4.35], [2.0, .22, -3.75], [1.88, -.78, -4.15], [1.02, -.74, -4.75]], b = m.map(([x, y, z]) => [x, y, -3.6]);
          add(loft([m, b].map(r => r.map(([x, y, z]) => [x * s, y, z])), (i) => i ? DARK : EDGE), matt);
          add(loft([m, m].map((r, k) => r.map(([x, y, z]) => [x * s * (k ? .999 : 1), y, z + .06])), () => '#0c1012'), matt);
        }
        const can = add(loft(spread([[-7.15, .03, .5, .53], [-6.6, .32, .42, .92], [-5.7, .46, .45, 1.3], [-4.9, .48, .5, 1.42], [-3.8, .42, .6, 1.3], [-2.4, .16, .8, 1.02]], 4).map(r => oval(...r, 2.2, 24)), () => '#ffffff'), std({ color: '#6b5426', roughness: .05, metalness: .85 }));
        // Clipped delta wing: leading edge swept back 42 degrees, trailing edge swept forward 17
        const y = x => .12 - Math.max(0, Math.abs(x) - 2) * .02, le = x => -2.35 + (Math.abs(x) - 2) * .9, te = x => 4.75 - (Math.abs(x) - 2) * .31, ch = x => te(x) - le(x);
        const wing = (i, j, x, yy, z) => z < le(x) + .28 ? EDGE : patch(x, z), xs = [2, 3, 4, 5, 6, 6.55, 6.8], tipLe = x => le(x) + (Math.abs(x) > 6.7 ? .35 : 0), W = x => te(x) - tipLe(x);
        for (const s of [-1, 1]) panel(xs.map(x => x * s), y, tipLe, W, 0, .8, .42, wing, matt);
        const from = .8, surf = (a, b) => flapPanel(a, b, y, le, ch, from, .42, (i, j, x) => G1, matt);
        move.fl = surf(-4.4, -2.1); move.fr = surf(2.1, 4.4); move.al = surf(-6.6, -4.5); move.ar = surf(4.5, 6.6);
        // All-moving tailplanes on booms, canted fins
        move.st = [-1, 1].map(s => {
          add(loft([[2.2, .42, 5], [6.4, .4, 5], [8.3, .16, 5]].map(([z, w]) => oval(z, w, -.16, .3, 4, 12).map(p => [p[0] + s * 1.95, p[1], p[2]])), (i, j, x, yy, z) => patch(x, z)), matt);
          const g = new THREE.Group(); g.position.set(s * 2.25, .05, 7.1); body.add(g);
          const L = x => -1.75 + Math.abs(x) * .86, T2 = x => Math.abs(x) < 1.1 ? 1.35 + Math.abs(x) * .35 : 1.735 - (Math.abs(x) - 1.1) * .42;
          panel([0, .6, 1.1, 1.8, 2.3, 2.5].map(x => x * s), () => 0, L, x => T2(x) - L(x), 0, 1, .4, (i, j, x, yy, z) => z < L(x) + .2 ? EDGE : G1, matt, g); return g;
        });
        move.fin = [-1, 1].map(s => {
          const g = new THREE.Group(); g.position.set(s * 1.85, .3, 0); g.rotation.z = -s * .48; body.add(g);
          add(up(flat([[2.5, 0], [5.0, 3.0], [6.0, 3.05], [6.15, 2.4], [5.95, 0]], .13, G2)), matt, g); add(up(flat([[2.5, .02], [5.0, 3.0], [5.18, 3.0], [2.72, .02]], .15, EDGE)), matt, g);
          const r = new THREE.Group(); r.position.set(0, 0, 6.0); g.add(r); add(up(flat([[0, .15], [.75, .3], [.75, 1.5], [.12, 2.2]], .1, G1)), matt, r); return r;
        });
        // Rectangular vectoring nozzles and afterburner flame
        move.noz = [-.82, .82].map(x => {
          const g = new THREE.Group(); g.position.set(x, .02, 6.9); body.add(g);
          for (const s of [-1, 1]) { const q = add(merge([slab(1.36, .07, 1.35, 0, 0, .66, '#4b5054'), slab(1.3, .02, 1.3, 0, -s * .05, .64, '#25292b')]), matt, g); q.position.y = s * .36; q.rotation.x = s * .13; }
          for (const s of [-1, 1]) add(merge([slab(.06, .62, .95, s * .7, 0, .45, '#4b5054')]), matt, g);
          const hot = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .5), new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide })); hot.position.z = .3; g.add(hot);
          const flame = new THREE.Group(); flame.position.z = 1.3; g.add(flame);
          const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float a,t;void main(){float l=u.y,x=abs(u.x-.5)*2.;float w=1.-l*.75;float c=smoothstep(w,w*.2,x);float d=.75+.35*sin(l*34.-t*60.)*(1.-l);vec3 col=mix(vec3(.55,.65,1.),vec3(1.,.42,.12),smoothstep(0.,.55,l));gl_FragColor=vec4(col*c*d*pow(1.-l,1.4)*a*1.7,1.);}' });
          for (const k of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(k ? .62 : 1.25, 5.5).translate(0, 2.75, 0).rotateX(Math.PI / 2), fm); if (k) m.rotation.z = Math.PI / 2; flame.add(m); }
          return { g, hot, flame, fm };
        });
        const legs = [[-1.62, 1.1], [1.62, 1.1], [0, -5]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x * .85, -.7, z); body.add(g); const r = x ? .42 : .3, X = x * .15; stick([0, 0, 0], [X, r - 1.37, 0], .08, '#d6d9d8', g); add(merge([tyre(r, .26, X, r - 1.37, 0)]), paint, g); return g; });
        lights([-6.83, .03, 2.2], [6.83, .03, 2.2], [0, .98, -1.4]);
        const cock = add(loft(spread([[-6.75, .3, .3, .62], [-6.2, .42, .3, .74], [-5.85, .46, .3, .76], [-5.75, .47, .3, .74], [-5.5, .75, .2, .82], [-4.4, 1.2, .2, .98]], 2).map(r => oval(...r, 2.8)), () => '#ffffff'), dark, inside); cock.castShadow = false;
        const bow = new THREE.Mesh(new THREE.TorusGeometry(.5, .022, 8, 32, Math.PI), dark); bow.position.set(0, .82, -4.95); bow.scale.y = 1.2; inside.add(bow);
        const glassMat = new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: .07, side: THREE.DoubleSide, depthWrite: false }), hud = new THREE.Mesh(new THREE.PlaneGeometry(.3, .2), glassMat); hud.position.set(0, .93, -5.95); hud.rotation.x = -.35; inside.add(hud);
        move.outsideOnly = [can];
        move.pose = (s, dt, t) => {
          ailerons(s); flaps(s); const r = s.ctl.r * .4;
          move.st.forEach((g, i) => { g.rotation.x = -s.ctl.y * .35 + (i ? -1 : 1) * s.ctl.x * .12; }); move.fin.forEach((g, i) => { g.rotation.y = r + (i ? -1 : 1) * s.air * .45; });
          const ab = Math.min(Math.max((s.rpm - .9) / .08, 0), 1);
          for (const n of move.noz) { n.g.rotation.x = -s.ctl.y * .3 * (s.ground ? 0 : 1); n.hot.material.color.setRGB(.25 * s.rpm + 1.2 * ab, .07 * s.rpm + .5 * ab, .02 + .25 * ab); n.flame.visible = ab > .01; n.fm.uniforms.a.value = ab * (.9 + Math.random() * .2); n.fm.uniforms.t.value = t; n.flame.scale.z = .6 + ab * .5; }
          legs.forEach((g, i) => { g.visible = s.gear > .03; g.rotation.x = i < 2 ? (1 - s.gear) * 1.5 : -(1 - s.gear) * 1.5; });
        };
      }
    };
    if (id === 'jumbo') kinds.jumbo(false); else kinds[id]();
    let blade = 0;
    return {
      group: plane, body,
      pose(s, dt, t, cockpit) {
        move.pose(s, dt, t); blade += (5 + s.rpm * 75) * dt * (s.crashed ? 0 : 1);
        for (const p of move.props) { p.blades.rotation.z = -blade; p.blades.visible = s.rpm < .35 || !!s.crashed; p.disc.material.uniforms.a.value = s.crashed ? 0 : Math.min(.35 + s.rpm, 1); }
        move.strobe.visible = t % 1.2 < .09; inside.visible = cockpit; for (const o of move.outsideOnly) o.visible = !cockpit;
      }
    };
  }
  return { make, merge };
})();

// Everything you see: sky, sea, islands, airfields, clouds and the aircraft model.
const Scene3 = (() => {
  const { SIZE, N, CELL, HALF, H, fields, blocks, height, slope, fieldDist, noise, fbm, smooth, clamp, rnd, obstacles } = World;
  const C = (h) => new THREE.Color(h);

  // ---------- shared light and haze ----------
  const U = {
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, cTop: { value: C(0) }, cHor: { value: C(0) }, cGlow: { value: C(0) },
    cSun: { value: C(0) }, haze: { value: 1 / 15000 }, time: { value: 0 }, night: { value: 0 }
  };
  const HAZE = `
    uniform vec3 sunDir,cTop,cHor,cGlow,cSun; uniform float haze,time,night;
    vec3 hazeCol(vec3 d){float s=max(dot(normalize(d.xz+1e-4),normalize(sunDir.xz+1e-4)),0.);return mix(cHor,cGlow,pow(s,5.)*.7);}
    vec3 skyCol(vec3 d){float h=max(d.y,0.);vec3 c=mix(hazeCol(d),cTop,1.-exp(-h*3.6));float s=max(dot(d,sunDir),0.);
      return c+cGlow*(pow(s,8.)*.16+pow(s,80.)*.35);}
    vec3 addHaze(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);float f=1.-exp(-pow(d*haze,1.35));return mix(c,hazeCol(v/d),f);}`;
  const NOISE = `
    float h21(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

  // Adds the shared haze to a standard material; `extra` can recolour the surface by world position.
  function hazed(mat, extra = {}) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + (extra.vhead || ''))
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wp_=vec4(transformed,1.);
          #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_;
          #endif
          vWP=(modelMatrix*wp_).xyz;` + (extra.vmain || ''));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + HAZE + NOISE + (extra.head || ''))
        .replace('#include <color_fragment>', '#include <color_fragment>' + (extra.color || ''))
        .replace('#include <tonemapping_fragment>', `${extra.post || ''}
          gl_FragColor.rgb=addHaze(gl_FragColor.rgb,vWP);
          #include <tonemapping_fragment>`);
    };
    mat.customProgramCacheKey = () => JSON.stringify(extra);
    return mat;
  }
  const lam = (o, x) => hazed(new THREE.MeshLambertMaterial(o), x);

  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  scene.add(sun, sun.target, hemi);

  // ---------- sky ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}',
    fragmentShader: `varying vec3 d;${HAZE}${NOISE}
      void main(){vec3 v=normalize(d);vec3 c=skyCol(v);float s=dot(v,sunDir);
      c+=cSun*smoothstep(mix(.99965,.99985,night),mix(.99985,.9999,night),s)*mix(12.,2.5,night);
      if(night>.5&&v.y>0.){vec2 g=vec2(atan(v.z,v.x)*90.,asin(v.y)*90.);float r=h21(floor(g));vec2 q=fract(g)-.5;
        c+=step(.986,r)*smoothstep(.2,.02,length(q*vec2(cos(asin(v.y)),1.)))*smoothstep(0.,.25,v.y)*fract(r*917.)*.9;}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---------- islands ----------
  const farmland = (x, z, h) => smooth(8, 16, h) * (1 - smooth(70, 105, h)) * (1 - smooth(.1, .2, slope(x, z))) *
    smooth(-.02, .1, fbm(x / 1700 + 9, z / 1700, 3)) * smooth(60, 160, Math.min(...fields.map(f => fieldDist(f, x, z))));
  (() => {
    const W = N + 1, col = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), farm = new Float32Array(W * W);
    const sand = C('#e3cf9c'), wet = C('#a99a6d'), grass = C('#6f9440'), dry = C('#a3a04e'), wood = C('#33592f'), rock = C('#7d736a'), snow = C('#f4f7fa'), c = C(0);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, h = H[k], x = i * CELL - HALF, z = j * CELL - HALF;
      const gx = (H[k + (i < N ? 1 : 0)] - H[k - (i ? 1 : 0)]) / (2 * CELL), gz = (H[k + (j < N ? W : 0)] - H[k - (j ? W : 0)]) / (2 * CELL);
      const l = Math.hypot(gx, 1, gz), sl = Math.hypot(gx, gz);
      nor.set([-gx / l, 1 / l, -gz / l], k * 3);
      if (h < -8) continue;
      const n = fbm(x / 500, z / 500, 3);
      c.copy(grass).lerp(dry, clamp(.35 + n * 1.3, 0, 1));
      c.lerp(wood, smooth(90, 230, h + n * 130) * .9);
      c.lerp(wood, smooth(.02, .22, fbm(x / 900 + 3, z / 900, 3)) * .6 * smooth(10, 25, h));
      c.lerp(rock, Math.max(smooth(430, 620, h + n * 160), smooth(.5, .75, sl)));
      c.lerp(snow, smooth(690, 800, h + n * 150) * (1 - smooth(.8, 1.2, sl)));
      c.lerp(sand, 1 - smooth(3.5, 7.5, h + n * 3));
      c.lerp(wet, 1 - smooth(-.5, 1.6, h));
      col.set([c.r, c.g, c.b], k * 3);
      farm[k] = farmland(x, z, h);
    }
    const mat = lam({ vertexColors: true }, {
      vhead: 'attribute float farm;varying float vFarm;', vmain: 'vFarm=farm;',
      head: 'varying float vFarm;',
      color: `
        float dst=length(vWP-cameraPosition);
        vec2 r=mat2(.92,.39,-.39,.92)*vWP.xz;r+=vec2(vn(r*.004)*60.,0.);
        vec2 cell=vec2(190.,130.);r.x+=floor(r.y/cell.y)*67.;vec2 id=floor(r/cell),q=abs(fract(r/cell)-.5)*cell;
        float t=h21(id);vec3 crop=t<.3?vec3(.62,.50,.16):t<.5?vec3(.30,.40,.10):t<.68?vec3(.42,.30,.16):t<.85?vec3(.20,.32,.09):vec3(.52,.52,.22);
        crop*=.93+.12*smoothstep(-.4,.4,sin((t<.5?r.x:r.y)*1.1))*(1.-smoothstep(200.,900.,dst));
        float edge=smoothstep(5.,2.5,min(cell.x*.5-q.x,cell.y*.5-q.y));
        crop=mix(crop,vec3(.07,.13,.05),edge*.8);
        diffuseColor.rgb=mix(diffuseColor.rgb,crop,smoothstep(.35,.6,vFarm)*.85);
        float g=vn(vWP.xz*.02)*.6+vn(vWP.xz*.11)*.4;
        float f1=vn(vWP.xz*.9)*.6+vn(vWP.xz*3.1)*.4;
        diffuseColor.rgb*=.8+.4*g; diffuseColor.rgb*=mix(1.,.72+.56*f1,1.-smoothstep(60.,420.,dst));`
    });
    const T = 40;
    for (let cj = 0; cj < N; cj += T) for (let ci = 0; ci < N; ci += T) {
      let top = -99;
      const pos = [], no = [], co = [], fa = [], idx = [];
      for (let j = 0; j <= T; j++) for (let i = 0; i <= T; i++) {
        const k = (cj + j) * W + ci + i; top = Math.max(top, H[k]);
        pos.push((ci + i) * CELL - HALF, H[k], (cj + j) * CELL - HALF);
        no.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); co.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); fa.push(farm[k]);
      }
      if (top < 0) continue;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const a = j * (T + 1) + i, b = a + 1, d = a + T + 1, e = d + 1;
        if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[d * 3 + 1], pos[e * 3 + 1]) < -1) continue;
        idx.push(a, d, b, e, b, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); g.setAttribute('farm', new THREE.Float32BufferAttribute(fa, 1)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
    }
  })();

  // ---------- sea ----------
  const depth = new Uint8Array((N + 1) * (N + 1));
  for (let k = 0; k < depth.length; k++) depth[k] = clamp(-H[k] / 30, 0, 1) * 255;
  const depthTex = new THREE.DataTexture(depth, N + 1, N + 1, THREE.RedFormat);
  depthTex.minFilter = depthTex.magFilter = THREE.LinearFilter; depthTex.unpackAlignment = 1; depthTex.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000, 24, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...U, depthTex: { value: depthTex } },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;uniform sampler2D depthTex;${HAZE}${NOISE}
      vec2 slope2(vec2 p,float e){float a=vn(p);return vec2(vn(p+vec2(e,0.))-a,vn(p+vec2(0.,e))-a)/e;}
      void main(){
        vec3 v=w-cameraPosition;float d=length(v);v/=d;
        vec2 uv=w.xz/${SIZE}.+.5;float k=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?1.:texture2D(depthTex,uv).r;
        vec2 s=slope2(w.xz*.018+time*vec2(.10,.06),.3)*.05;
        s+=slope2(w.xz*.09+time*vec2(-.25,.2),.3)*.07*(1.-smoothstep(900.,4500.,d));
        s+=slope2(w.xz*.5+time*vec2(.6,.5),.3)*.09*(1.-smoothstep(80.,700.,d));
        vec3 n=normalize(vec3(-s.x,1.,-s.y));
        float light=max(sunDir.y,.12)*mix(1.,.10,night);
        vec3 deep=vec3(.006,.060,.105),mid=vec3(.012,.23,.27),shal=vec3(.20,.50,.42);
        vec3 body=mix(shal,mid,smoothstep(.02,.28,k));body=mix(body,deep,smoothstep(.18,.95,k));
        body*=(cSun*light*.9+cTop*.7);
        vec3 r=reflect(v,n);r.y=abs(r.y);
        float f=.02+.98*pow(1.-max(dot(-v,n),0.),5.);f=min(f,.75);
        vec3 c=mix(body,skyCol(normalize(r)),f);
        float g=max(dot(normalize(r),sunDir),0.);
        c+=cSun*(pow(g,350.)*3.+pow(g,40.)*.10)*mix(1.,.25,night);
        float fo=vn(w.xz*.12+time*.3)*.6+vn(w.xz*.5-time*.4)*.4;
        float surf=smoothstep(.055,.0,k+sin(time*.7+w.x*.02+w.z*.03)*.008)*smoothstep(.38,.62,fo+.1);
        c=mix(c,(cSun*light+cTop)*.8,surf*.8);
        gl_FragColor=vec4(addHaze(c,w),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sea.frustumCulled = false; scene.add(sea);

  // ---------- helpers for static props ----------
  const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  function instances(geo, mat, list, shadow = true) { // list of [matrix, colour?]
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([t, c], i) => { m.setMatrixAt(i, t); if (c) m.setColorAt(i, c); });
    m.castShadow = shadow; m.computeBoundingSphere(); scene.add(m); return m;
  }
  const merge = list => { // [geometry, colour] pairs into one coloured geometry
    const p = [], n = [], c = [];
    for (let [g, h] of list) {
      g = g.index ? g.toNonIndexed() : g; const k = C(h);
      p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  };
  const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

  // ---------- trees ----------
  (() => {
    const pine = merge([[new THREE.ConeGeometry(3.4, 8, 6).translate(0, 6, 0), '#2c5230'], [new THREE.ConeGeometry(2.4, 7, 6).translate(0, 10.5, 0), '#376339']]);
    const leaf = merge([[new THREE.IcosahedronGeometry(4, 0).scale(1, .95, 1).translate(0, 5.6, 0), '#557f35'], [new THREE.CylinderGeometry(.4, .6, 3, 5).translate(0, 1.4, 0), '#5a4632']]);
    const tiles = {};
    let left = 15000;
    for (let t = 0; t < 400000 && left; t++) {
      const x = (rnd() - .5) * 21000, z = (rnd() - .5) * 21000, h = height(x, z);
      if (h < 6 || h > 560) continue;
      const near = fields.some(f => fieldDist(f, x, z) < 70), dens = smooth(.0, .22, fbm(x / 900 + 3, z / 900, 3)) + smooth(110, 230, h) * .8;
      if (near || rnd() > dens + .03 || slope(x, z) > .62 || farmland(x, z, h) > .4) continue;
      const key = (h > 120 || noise(x / 300, z / 300) > .2 ? 'p' : 'l') + Math.floor(x / 3000) + '_' + Math.floor(z / 3000);
      const s = .7 + rnd() * .8, v = .8 + rnd() * .4;
      (tiles[key] ||= []).push([M4(x, h - .6, z, rnd() * 6, s, s * (.85 + rnd() * .4), s), new THREE.Color(v, v, v * .9)]); left--;
    }
    const mat = lam({ vertexColors: true, flatShading: true });
    for (const k in tiles) instances(k[0] === 'p' ? pine : leaf, mat, tiles[k]);
  })();

  // ---------- villages, lighthouses, boats ----------
  const glowMat = lam({ vertexColors: true, flatShading: true }, { // windows light up at night
    post: `if(night>.5){vec3 q=vWP*vec3(.55,.5,.55);float w=step(.45,fract(q.x+q.z))*step(.35,fract(q.y))*step(.45,h21(floor(vWP.xz*.12)));
      vec3 nn=normalize(cross(dFdx(vWP),dFdy(vWP)));gl_FragColor.rgb+=vec3(1.,.62,.25)*w*step(abs(nn.y),.3)*.55;}` });
  (() => {
    const roofG = new THREE.CylinderGeometry(.01, .72, .55, 4, 1).rotateY(Math.PI / 4).translate(0, 1.27, 0);
    const paint = w => merge([[box(1, 1, 1, 0, .5, 0), w], [roofG, '#b4482f']]);
    const sets = { '#f3ead6': [], '#e4c9a0': [], '#cfdde0': [] }, kinds = Object.keys(sets);
    for (const [tx, tz, r, n] of [[2500, 100, 800, 240], [-7800, 2900, 480, 80], [4300, -4500, 480, 80], [5000, 3700, 380, 50], [-1400, 2200, 380, 60]]) {
      for (let i = 0, t = 0; i < n && t < 5000; t++) {
        const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r * (.3 + rnd() * .7);
        const x = Math.round((tx + Math.cos(a) * d) / 34) * 34 + rnd() * 6, z = Math.round((tz + Math.sin(a) * d) / 28) * 28 + rnd() * 5, h = height(x, z);
        if (h < 4 || h > 130 || slope(x, z) > .3 || fields.some(f => fieldDist(f, x, z) < 90)) continue;
        const w = 9 + rnd() * 7, H2 = 5 + rnd() * 6;
        sets[kinds[rnd() * 3 | 0]].push([M4(x, h - 1, z, noise(x / 200, z / 200) * .6, w, H2, w * .8)]);
        obstacles.push([x, z, w * .5, h + H2 * 1.4]); i++;
      }
    }
    for (const k of kinds) instances(paint(k), glowMat, sets[k]);

    const cyl = (a, b, h, y) => new THREE.CylinderGeometry(a, b, h, 12).translate(0, y, 0);
    const tower = merge([[cyl(3.4, 4, 9, 4.5), '#f6f1e6'], [cyl(2.9, 3.4, 9, 13.5), '#c9372c'], [cyl(2.4, 2.9, 9, 22.5), '#f6f1e6'], [cyl(3.4, 3.4, 1, 27.5), '#26323a'], [cyl(1.7, 1.7, 3.5, 29.7), '#ffe9a8'], [new THREE.ConeGeometry(2.6, 2.4, 12).translate(0, 32.6, 0), '#c9372c'], [box(9, 5, 7, 9, 2.5, 0), '#f6f1e6']]);
    const lh = [[650, 3700, 650, 500], [-8100, 7900, -7500, 5500], [3900, -7900, 6000, -7000], [8600, 6200, 6500, 5600], [-9500, -7600, -8500, -6900]].map(([x, z, tx, tz]) => {
      for (let i = 0; i < 400 && height(x, z) < 5; i++) { const d = Math.hypot(tx - x, tz - z); x += (tx - x) / d * 10; z += (tz - z) / d * 10; }
      const h = height(x, z); obstacles.push([x, z, 5, h + 33]); return [M4(x, h - 1, z)];
    });
    instances(tower, lam({ vertexColors: true, flatShading: true }), lh);

    const hull = new THREE.SphereGeometry(1, 8, 5, 0, 6.3, Math.PI / 2, Math.PI / 2).scale(1.7, 1.5, 6).translate(0, .8, 0);
    const sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, -4.5, 0, 14, 0, 0, 2, -.3, 0, 2, .2, 0, 15, .2, .8, 2.2, 5.4], 3)); sail.computeVertexNormals();
    const boats = [];
    for (let i = 0; i < 3000 && boats.length < 46; i++) { const x = (rnd() - .5) * 19000, z = (rnd() - .5) * 19000, h = height(x, z); if (h < -6 && h > -60 && !fields.some(f => fieldDist(f, x, z) < 500)) boats.push([M4(x, 0, z, rnd() * 6.3, 1 + rnd() * .5)]); }
    instances(merge([[hull, '#f4f4f0'], [sail, '#fff8ea'], [new THREE.CylinderGeometry(.12, .12, 14, 4).translate(0, 8, 0), '#6b4a2f']]), lam({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }), boats, false);
  })();

  // ---------- airfields ----------
  const lamps = []; // x, y, z, colour
  const papis = [], socks = [];
  const flatMat = o => lam({ ...o, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 });
  function runwayTexture(f) {
    const c = document.createElement('canvas'), W = f.big ? 512 : 256, L = 4096; c.width = W; c.height = L;
    const g = c.getContext('2d'), px = W / f.wid, py = L / f.len;
    g.fillStyle = '#4a4d50'; g.fillRect(0, 0, W, L);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .05})`; g.fillRect(rnd() * W, rnd() * L, 4 + rnd() * 40, 10 + rnd() * 120); }
    g.fillStyle = 'rgba(15,15,17,.28)'; for (const y of [.1, .8]) for (let i = 0; i < 26; i++) g.fillRect(W * (.3 + rnd() * .38), L * (y + rnd() * .07), 5, L * .035);
    g.fillStyle = '#f2f1ea';
    g.fillRect(1.2 * px, 0, .7 * px, L); g.fillRect(W - 1.9 * px, 0, .7 * px, L);
    for (let y = 95; y < f.len - 95; y += 50) g.fillRect(W / 2 - .4 * px, y * py, .8 * px, 28 * py);
    for (const end of [0, 1]) {
      g.save(); if (end) { g.translate(W, L); g.rotate(Math.PI); }
      const n = 8, w = W / (n * 2 + 1); // far end first, drawn upside down to the reader at this end
      for (let i = 0; i < n; i++) g.fillRect(w * (i * 2 + 1), 6 * py, w, 28 * py);
      for (const s of [-1, 1]) g.fillRect(W / 2 + s * 5 * px - 1.6 * px, 210 * py, 3.2 * px, 34 * py);
      const num = end ? f.num : f.back;
      g.save(); g.translate(W / 2, 55 * py); g.rotate(Math.PI); g.scale(1, py / px * 1.7);
      g.font = `700 ${(f.big ? 15 : 10) * px}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 0, 0); g.restore(); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // The seaplane base: buoys along the lane, a pier with huts at the shore
  function waterLane(f, at, ry) {
    const buoy = merge([[new THREE.CylinderGeometry(1.1, 1.3, 1.2, 10).translate(0, .3, 0), '#ff6a1f'], [new THREE.ConeGeometry(.8, 2, 8).translate(0, 1.8, 0), '#ffffff']]), list = [], end = [];
    for (let d = -f.len / 2; d <= f.len / 2 + 1; d += 100) for (const s of [-1, 1]) { const [x, z] = at(d, s * f.wid / 2); (Math.abs(d) > f.len / 2 - 1 ? end : list).push([M4(x, 0, z)]); lamps.push([x, 3, z, Math.abs(d) > f.len / 2 - 1 ? d < 0 ? '#39ff8a' : '#ff3b30' : '#ffe2a8']); }
    const m = lam({ vertexColors: true, flatShading: true }); instances(buoy, m, list); instances(buoy, m, end.map(([t]) => [t.clone().scale(new THREE.Vector3(1.9, 1.9, 1.9))]));
    for (let i = 0; i < 4; i++) { const [x, z] = at(-f.len / 2 + 190, -f.wid / 2 - 14 - i * 10); papis.push({ i: lamps.length, x, z, y: 1.5, a: [3.7, 3.25, 2.75, 2.3][i] }); lamps.push([x, 1.5, z, '#ffffff', 1.5]); }
    let shore = 0; while (shore < 900 && height(...at(0, -shore)) < 1.5) shore += 10; // walk left from the lane until there is land
    const from = 150, long = shore - from + 20, wood = '#8a6a48', parts = [[box(5, .5, long, 0, 1.7, -from - long / 2), wood], [box(46, .5, 7, 0, 1.7, -from), wood], [box(9, 4, 7, 17, 4, -from), '#f3ead6'], [box(10, .5, 8, 17, 6.2, -from), '#1f6fa8'], [box(6, 3.4, 6, -17, 3.7, -from), '#f3ead6'], [box(7, .5, 7, -17, 5.6, -from), '#c9372c']];
    for (let d = from; d < shore; d += 18) for (const s of [-2.2, 2.2]) parts.push([box(.5, 9, .5, s, -2.6, -d), '#5a4632']);
    instances(merge(parts), m, [[M4(f.x, 0, f.z, ry + Math.PI / 2)]]);
    for (const [al, r] of [[17, 7], [-17, 5]]) { const [x, z] = at(al, -from); obstacles.push([x, z, r, 6.5]); }
    const src = Models.make('seaplane').body; for (const al of [-34, 36]) { const o = src.clone(), [x, z] = at(al, -from - 2); o.position.set(x, 1.36, z); o.rotation.y = ry - (al > 0 ? .3 : -.2); scene.add(o); obstacles.push([x, z, 4.5, 3.4]); }
  }

  // The international airport's buildings, between its two runways. Its runways point east and west, so walls line up with the axes.
  function airport(f) {
    const E = f.elev, cx = f.x, cz = f.z + (f.lo + f.hi) / 2, m = lam({ vertexColors: true, flatShading: true });
    const pave = (x, z, w, l, col, y) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), flatMat({ color: col })); o.position.set(x, E + y, z); o.receiveShadow = true; scene.add(o); };
    const solid = (x, z, w, l, h) => blocks.push([x - w / 2, x + w / 2, z - l / 2, z + l / 2, E + h]);
    const TAR = '#5b5e62', CON = '#a3a6a4', YEL = '#e3b72c', parts = [], put = (w, h, l, x, y, z, col, hard) => { parts.push([box(w, h, l, x - cx, y + h / 2, z - cz), col]); if (hard !== 0) solid(x, z, w, l, y + h); };
    pave(cx, cz, 1500, 560, CON, .03);
    for (const s of [-1, 1]) {
      const tz = cz + s * 325, edge = cz + s * 450; pave(cx, tz, 3000, 26, TAR, .045);
      for (const x of [-1487, -900, -300, 300, 900, 1487]) { pave(cx + x, (tz + edge) / 2, 26, 125, TAR, .04); pave(cx + x, cz + s * 372, .7, 90, YEL, .07); pave(cx + x, cz + s * 418, 26, 1.4, YEL, .07); }
      for (const x of [-560, 0, 560]) pave(cx + x, cz + s * 300, 30, 60, TAR, .042);
      pave(cx, tz, 3000, .7, YEL, .07);
      for (let x = -1480; x <= 1480; x += 80) for (const e of [-15, 15]) lamps.push([cx + x, E + .5, tz + e, '#4a7dff']);
    }
    // Terminal: a long glass hall under a wave of a roof, with four piers
    const G = '#8fb7c6', W = '#eef0ee', D = '#39464c';
    put(520, 17, 58, cx, 0, cz, G); put(530, 1.2, 66, cx, 8, cz, W, 0);
    for (let i = 0; i < 13; i++) parts.push([new THREE.CylinderGeometry(24, 24, 74, 14, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, .42).rotateX(-Math.PI / 2).translate(-240 + i * 40, 16, 0), W]);
    const jets = [], small = [];
    for (const px of [-190, 190]) for (const s of [-1, 1]) {
      const z0 = cz + s * 29, z1 = cz + s * 215; put(17, 9, Math.abs(z1 - z0), cx + px, 2, (z0 + z1) / 2, G); put(20, 1, Math.abs(z1 - z0) + 6, cx + px, 11, (z0 + z1) / 2, W, 0); put(26, 10, 26, cx + px, 2, z1, W);
      for (const side of [-1, 1]) for (const d of [92, 168]) { // gates: the jet's nose faces the pier
        const jx = cx + px + side * 52, jz = cz + s * d; jets.push([M4(jx, E, jz, side * Math.PI / 2), C(['#c8321f', '#17607a', '#e08a1e', '#2b4a9a', '#3b8a4a'][jets.length % 5])]);
        solid(jx, jz, 60, 9, 9); solid(jx, jz, 16, 54, 6.5); solid(jx + side * 25, jz, 9, 18, 17);
        put(17, 3, 3, cx + px + side * 16, 4.4, jz - 5, D, 0); put(1.4, 4.4, 1.4, cx + px + side * 22, 0, jz - 5, D, 0);
      }
    }
    // Control tower
    const twr = [cx + 330, cz]; put(34, 9, 34, ...[twr[0], 0, twr[1]], W); parts.push([new THREE.CylinderGeometry(4.6, 6.5, 58, 14).translate(330, 29, 0), W], [new THREE.CylinderGeometry(11, 7, 6, 14).translate(330, 60, 0), D], [new THREE.CylinderGeometry(12, 11, 5.5, 14).translate(330, 65.7, 0), '#14262e'], [new THREE.CylinderGeometry(9, 12.6, 1.6, 14).translate(330, 69.2, 0), '#c9372c'], [new THREE.CylinderGeometry(.25, .25, 12, 6).translate(330, 76, 0), D]);
    obstacles.push([...twr, 11, E + 71]); lamps.push([twr[0], E + 83, twr[1], '#ff3b30', 2]);
    // Maintenance hangars and cargo sheds to the west, car park and hotels to the east
    for (const z of [-170, -40]) { put(120, 26, 90, cx - 620, 0, cz + z, '#c4cacb'); put(.6, 20, 74, cx - 559.6, 0, cz + z, '#47545b', 0); put(124, 2, 94, cx - 620, 26, cz + z, '#c9372c', 0); small.push(M4(cx - 500, E + 2.36, cz + z, -Math.PI / 2)); solid(cx - 500, cz + z, 24, 26, 8); }
    for (let i = 0; i < 3; i++) put(74, 13, 60, cx - 640 + i * 92, 0, cz + 170, ['#d8c9a4', '#a9b7bb', '#c98f5a'][i]);
    for (const [x, z, h] of [[470, -150, 46], [540, -120, 34], [470, 160, 40]]) { put(34, h, 24, cx + x, 0, cz + z, '#d5dde0'); put(36, 1.6, 26, cx + x, h, cz + z, D, 0); }
    pave(cx + 560, cz + 20, 150, 170, TAR, .045); const cars = [];
    for (let r = 0; r < 9; r++) for (let i = 0; i < 24; i++) if (rnd() < .72) cars.push([M4(cx + 494 + i * 5.7, E, cz - 52 + r * 18, 0), C(['#d9dcd8', '#8d9294', '#20282b', '#b03326', '#2a5f94', '#e8e4da'][rnd() * 6 | 0])]);
    for (let i = 0; i < 4; i++) { parts.push([new THREE.CylinderGeometry(13, 13, 14, 18).translate(-690 + i * 34, 7, 236 - 480), W]); obstacles.push([cx - 690 + i * 34, cz - 244, 13, E + 14]); }
    instances(merge(parts), glowMat, [[M4(cx, E, cz)]]);
    instances(merge([[box(1.9, .8, 4.4, 0, .7, 0), '#ffffff'], [box(1.6, .7, 2.3, 0, 1.4, .2), '#5a6a70']]), m, cars, false);

    // Wide-body jets at the gates: white, with the airline's colour on the tail and engines
    const lay = g => g.rotateX(Math.PI / 2), shape = (pts, d) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    const fus = new THREE.LatheGeometry([[0, -30], [1.1, -29.4], [2.1, -28], [2.8, -25.5], [3, -22], [3, 14], [2.4, 21], [1.3, 27], [.4, 31], [0, 31.3]].map(p => new THREE.Vector2(...p)), 16).rotateX(Math.PI / 2).translate(0, 5.6, 0), legs = [];
    for (const [x, z] of [[0, -23], [-3.4, 3], [3.4, 3]]) legs.push([new THREE.CylinderGeometry(.9, .9, 1.6, 10).rotateZ(Math.PI / 2).translate(x, .9, z), '#1c2428'], [box(.5, 3, .5, x, 2.4, z), '#8d9294']);
    const body = merge([[fus, '#f3f5f4'], [lay(shape([[0, -7], [28, 9], [28, 11.5], [9, 6.5], [0, 6.5], [-9, 6.5], [-28, 11.5], [-28, 9]], .7)).translate(0, 4.6, 0), '#d5dadb'], [lay(shape([[0, 21], [10, 27], [10, 29], [0, 28], [-10, 29], [-10, 27]], .4)).translate(0, 6.6, 0), '#d5dadb'], [box(6.06, .55, 40, 0, 6.6, -3), '#2a3a42'], [box(3.4, .9, 1.4, 0, 7.4, -27.2), '#14262e'], ...legs]);
    const livery = merge([[shape([[19, 8], [27, 17.5], [30.5, 17.5], [29, 7]], .5).rotateY(-Math.PI / 2), '#ffffff'], ...[-1, 1].map(s => [new THREE.CylinderGeometry(1.7, 1.4, 5.4, 14).rotateX(-Math.PI / 2).translate(s * 9.6, 3, -3.6), '#ffffff'])]);
    instances(body, m, jets.map(([t]) => [t])); instances(livery, m, jets);
    const turbo = Models.make('airliner').body; for (const t of small) { const o = turbo.clone(); o.applyMatrix4(t); scene.add(o); }
  }

  for (const f of fields) {
    const ry = -f.hdg * Math.PI / 180, at = (al, ac) => [f.x + f.dx * al + f.rx * ac, f.z + f.dz * al + f.rz * ac];
    if (f.water) { waterLane(f, at, ry); continue; }
    const slab = (al, ac, w, l, mat, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat), [x, z] = at(al, ac);
      m.position.set(x, f.elev + y, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m);
    };
    slab(0, 0, f.wid + 26, f.len + 60, flatMat({ color: '#7c9a4a' }), .02);
    const tar = flatMat({ color: '#63666a' });
    if (!f.big) { slab(-f.len * .12, 78, 62, 190, tar, .04); slab(-f.len * .12, 33, 40, 14, tar, .04); }
    slab(0, 0, f.wid, f.len, flatMat({ map: runwayTexture(f) }), .06);

    if (!f.big) {
    const hangar = merge([[new THREE.CylinderGeometry(12, 12, 26, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, 0), '#b9c0c2'], [box(18, 8, .4, 0, 4, 13), '#c9372c'], [box(18, 8, .4, 0, 4, -13), '#47545b']]);
    const hs = [];
    for (const [i, al] of [-75, -38].entries()) { const [x, z] = at(-f.len * .12 + al, 132); hs.push([M4(x, height(x, z) - .4, z, ry - Math.PI / 2)]); obstacles.push([x, z, 12, height(x, z) + 11]); }
    instances(hangar, lam({ vertexColors: true, flatShading: true }), hs);
    const [tx, tz] = at(-f.len * .12 + 60, 126);
    instances(merge([[box(8, 6, 14, 0, 3, 6), '#efe6d2'], [box(6, 16, 6, 0, 8, 0), '#efe6d2'], [box(8.4, 3.4, 8.4, 0, 17.6, 0), '#1f3540'], [box(9.4, .7, 9.4, 0, 19.6, 0), '#c9372c']]), lam({ vertexColors: true, flatShading: true }), [[M4(tx, height(tx, tz) - .3, tz, ry)]]);
    obstacles.push([tx, tz, 5, height(tx, tz) + 20]);
    }

    const [sx, sz] = at(-f.len / 2 + 120, 34);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, 7, 6), lam({ color: '#eeeeee' })); pole.position.set(sx, f.elev + 3.5, sz); scene.add(pole);
    const cone = new THREE.Mesh(merge([0, 1, 2, 3].map(i => [new THREE.CylinderGeometry(.62 - i * .1, .72 - i * .1, 1.2, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, .6 + i * 1.2), i % 2 ? '#ffffff' : '#ff5a1f'])), lam({ vertexColors: true, side: THREE.DoubleSide }));
    cone.position.set(sx, f.elev + 6.8, sz); scene.add(cone); socks.push(cone);

    for (let d = -f.len / 2; d <= f.len / 2 + 1; d += 50) for (const s of [-1, 1]) { const [x, z] = at(d, s * (f.wid / 2 + 2)); lamps.push([x, f.elev + .5, z, '#ffe2a8']); }
    for (let i = -3; i <= 3; i++) { let [x, z] = at(-f.len / 2 - 6, i * 4); lamps.push([x, f.elev + .5, z, '#39ff8a']); [x, z] = at(f.len / 2 + 6, i * 4); lamps.push([x, f.elev + .5, z, '#ff3b30']); }
    for (let i = 1; i < 9; i++) { const [x, z] = at(-f.len / 2 - i * 45, 0); lamps.push([x, Math.max(height(x, z), 0) + 1, z, '#ffffff']); }
    for (let i = 0; i < 4; i++) { const [x, z] = at(-f.len / 2 + 190, -f.wid / 2 - 12 - i * 10); papis.push({ i: lamps.length, x, z, y: f.elev + 1, a: [3.7, 3.25, 2.75, 2.3][i] }); lamps.push([x, f.elev + 1, z, '#ffffff', 1.5]); }
  }

  airport(fields.find(f => f.big));

  // Light points: small by day, glowing at night.
  const lampGeo = new THREE.BufferGeometry(), lampCol = [];
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => l.slice(0, 3)), 3));
  for (const l of lamps) { const c = C(l[3]); lampCol.push(c.r, c.g, c.b); }
  lampGeo.setAttribute('color', new THREE.Float32BufferAttribute(lampCol, 3));
  lampGeo.setAttribute('sz', new THREE.Float32BufferAttribute(lamps.map(l => l[4] || 1), 1));
  scene.add(Object.assign(new THREE.Points(lampGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, px: { value: 1 } },
    vertexShader: `attribute vec3 color;attribute float sz;varying vec3 c;varying float a;uniform float night,px;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_Position.z-=.0004*gl_Position.w;c=color;
      float big=sz*mix(sz>1.?1.:.45,1.,night);gl_PointSize=max(big*px*900./-p.z,(sz>1.?2.6:1.6)*px*big);a=mix(sz>1.?1.:.35,1.,night)*(1.-smoothstep(7000.,14000.,-p.z));}`,
    fragmentShader: 'varying vec3 c;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;float g=smoothstep(1.,.0,r);gl_FragColor=vec4(c*(g+smoothstep(.45,.2,r)*1.5),a*g);\n#include <colorspace_fragment>\n}'
  })), { frustumCulled: false, name: 'lamps' }));
  const lampPx = scene.getObjectByName('lamps').material.uniforms.px;

  // ---------- clouds ----------
  const cloud = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const r = Math.hypot(x - 63.5, y - 63.5) / 64, n = fbm(x / 22, y / 22, 4);
      im.data.set([255, 255, 255, clamp((1 - r) * 1.5 + n * 1.1 * (1 - r * .5) - .12, 0, 1) * smooth(1, .75, r) * 255], (y * 128 + x) * 4);
    }
    g.putImageData(im, 0, 0);
    const list = [];
    for (let i = 0; i < 64; i++) {
      const x = (rnd() - .5) * 28000, z = (rnd() - .5) * 28000, y = 1150 + rnd() * 500, big = .7 + rnd() * .9, n = 7 + rnd() * 6 | 0;
      for (let k = 0; k < n; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 430 * big, s = (420 - d * .45 / big) * big * (.75 + rnd() * .4); list.push([x + Math.cos(a) * d, y + s * .18 + rnd() * 50, z + Math.sin(a) * d * .7, s, y]); }
    }
    const q = new THREE.InstancedBufferGeometry(); q.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1);
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    const a = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1);
    q.setAttribute('puff', a); q.setAttribute('base', b); q.instanceCount = list.length;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...U, map: { value: new THREE.CanvasTexture(c) } },
      vertexShader: `attribute vec4 puff;attribute float base;varying vec2 u;varying vec3 w;varying float t,fade;
        void main(){u=position.xy*.5+.5;float r=puff.x*.7;vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy;u=q*.5+.5;
        vec4 p=viewMatrix*vec4(puff.xyz,1.);p.xy+=position.xy*vec2(1.,.62)*puff.w;w=(vec4(p.xyz-viewMatrix[3].xyz,0.)*viewMatrix).xyz;
        t=clamp((w.y-base+60.)/330.,0.,1.);fade=smoothstep(60.,420.,-p.z);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform sampler2D map;varying vec2 u;varying vec3 w;varying float t,fade;${HAZE}
        void main(){float a=texture2D(map,u).a*fade;if(a<.01)discard;
        vec3 v=normalize(w-cameraPosition);float s=pow(max(dot(v,sunDir),0.),6.);
        vec3 lit=cSun*mix(.9,.55,night)+cTop*.35,dark=(cHor*.55+cTop*.35);
        vec3 c=mix(dark,lit,smoothstep(0.,.85,t))+cGlow*s*.5;
        gl_FragColor=vec4(addHaze(c,w),a*.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
    }));
    m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
    return cam => { // far puffs first
      for (const p of list) p[5] = (p[0] - cam.x) ** 2 + (p[1] - cam.y) ** 2 + (p[2] - cam.z) ** 2;
      list.sort((p, r) => r[5] - p[5]);
      list.forEach((p, i) => { a.array.set([p[0], p[1], p[2], p[3]], i * 4); b.array[i] = p[4]; });
      a.needsUpdate = b.needsUpdate = true;
    };
  })();

  // ---------- smoke, spray and dust ----------
  const PN = 260, parts = Array.from({ length: PN }, () => ({ life: 0 })); let pi = 0;
  const pg = new THREE.BufferGeometry(), pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 4), ps = new Float32Array(PN);
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('col', new THREE.BufferAttribute(pc, 4)); pg.setAttribute('sz', new THREE.BufferAttribute(ps, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
    vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(sz*h/max(-p.z,1.),400.);}',
    fragmentShader: 'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,.2,r));}'
  });
  scene.add(Object.assign(new THREE.Points(pg, pMat), { frustumCulled: false, renderOrder: 6 }));
  function puff(x, y, z, o = {}) {
    const s = o.spread || 1, r = () => (Math.random() - .5) * 2 * s;
    Object.assign(parts[pi++ % PN], { x, y, z, vx: r() + (o.vx || 0), vy: r() * .5 + (o.up || 0), vz: r() + (o.vz || 0), life: o.life || 2, max: o.life || 2, size: o.size || 2, grow: o.grow ?? 2, c: o.c || [.9, .9, .9], a: o.a || .5, fall: o.fall || 0 });
  }
  function stepParts(dt) {
    parts.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt; p.vy -= p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
        pp.set([p.x, p.y, p.z], i * 3); pc.set([...p.c, p.a * clamp(p.life / p.max, 0, 1)], i * 4); ps[i] = p.size;
      } else { pc[i * 4 + 3] = 0; ps[i] = 0; }
    });
    pg.attributes.position.needsUpdate = pg.attributes.col.needsUpdate = pg.attributes.sz.needsUpdate = true;
  }

  let env; // reflections of the sky, for painted metal
  // ---------- the aircraft ----------
  const plane = new THREE.Group(), built = {}; let model;
  scene.add(plane);
  const dress = o => o.traverse(m => { if (env && m.material?.isMeshStandardMaterial && m.material.envMap !== env.texture) { m.material.envMap = env.texture; m.material.envMapIntensity = .8; m.material.needsUpdate = true; } });
  function setCraft(id) {
    model = built[id] ||= Models.make(id); plane.clear(); plane.add(model.group); dress(plane);
  }

  // The other aircraft in a dogfight, in darker paint, and the tracer rounds
  const foe = new THREE.Group(), foes = {}; let foeModel; scene.add(foe); foe.visible = false;
  function setFoe(id) {
    foe.clear(); foe.visible = !!id; tracers([]); if (!id) return;
    if (!foes[id]) { foes[id] = Models.make(id); const seen = new Map(); foes[id].group.traverse(m => { if (m.material?.vertexColors) { if (!seen.has(m.material)) { const c = m.material.clone(); c.color.set('#8a3a3a'); seen.set(m.material, c); } m.material = seen.get(m.material); } }); }
    foeModel = foes[id]; foe.add(foeModel.group); dress(foe);
  }
  function poseFoe(f, dt) { foe.visible = !f.crashed; foe.position.set(...f.p); foe.quaternion.set(...f.q); foeModel.pose(f, dt, U.time.value + .6, false); }
  const TN = 90, shotM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), TN), hand = new THREE.Object3D(), tint = [new THREE.Color('#ffe27a'), new THREE.Color('#ff5a3c')];
  shotM.frustumCulled = false; shotM.count = 0; for (let i = 0; i < TN; i++) shotM.setColorAt(i, tint[0]); scene.add(shotM);
  // Other players' aircraft: one model each, kept for reuse
  const crowd = new Map(), spare = {}; const COATS = ['#ffffff', '#9fd0ff', '#ffd08a', '#b7f0a8', '#ffb0d0', '#d2b8ff'];
  function others(list, dt) {
    for (const [id, o] of crowd) if (!list.some(p => p.id === id && p.craft === o.craft)) { scene.remove(o.g); (spare[o.craft] ||= []).push(o); crowd.delete(id); }
    for (const p of list) {
      let o = crowd.get(p.id);
      if (!o) {
        o = spare[p.craft]?.pop(); if (!o) { const m = Models.make(p.craft); o = { craft: p.craft, m, g: new THREE.Group(), mats: [] }; const seen = new Map(); m.group.traverse(x => { if (x.material?.vertexColors) { if (!seen.has(x.material)) { const c = x.material.clone(); seen.set(x.material, c); o.mats.push(c); } x.material = seen.get(x.material); } }); o.g.add(m.group); }
        dress(o.g); // the sky may have changed since this one was last used
        let n = 0; for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0; for (const c of o.mats) c.color.set(COATS[n % COATS.length]); scene.add(o.g); crowd.set(p.id, o); // each player keeps the same tint
      }
      o.g.visible = !p.crashed || p.crashed === 'hard'; o.g.position.set(...p.p); o.g.quaternion.set(...p.q); o.m.pose(p, dt, U.time.value + n0(p.id), false);
    }
  }
  const n0 = id => id.charCodeAt(0) % 12 / 10;
  function tracers(list, eye) {
    shotM.count = Math.min(list.length, TN);
    for (let i = 0; i < shotM.count; i++) { const b = list[i], d = eye ? Math.hypot(b.p[0] - eye.x, b.p[1] - eye.y, b.p[2] - eye.z) : 0, w = Math.max(.12, d * .0011); hand.position.set(...b.p); hand.lookAt(b.p[0] + b.v[0], b.p[1] + b.v[1], b.p[2] + b.v[2]); hand.scale.set(w, w, 13); hand.updateMatrix(); shotM.setMatrixAt(i, hand.matrix); shotM.setColorAt(i, tint[b.mine ? 0 : 1]); }
    shotM.instanceMatrix.needsUpdate = true; shotM.instanceColor.needsUpdate = true;
  }

  // Aircraft parked on the aprons
  (() => {
    const src = Models.make('trainer').body;
    for (const [i, f] of fields.entries()) if (!f.big && !f.water) for (let k = 0; k < (i ? 1 : 3); k++) {
      const al = -f.len * .12 + 60 - k * 16, ac = 92, o = src.clone();
      o.position.set(f.x + f.dx * al + f.rx * ac, f.elev + 1.28, f.z + f.dz * al + f.rz * ac); o.rotation.y = -f.hdg * Math.PI / 180 + Math.PI / 2;
      o.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(o); obstacles.push([o.position.x, o.position.z, 3.5, f.elev + 3]);
    }
  })();

  // ---------- course rings ----------
  const ringG = new THREE.TorusGeometry(42, 2.2, 10, 64), rings = [];
  function setRings(list, size = 1) {
    rings.splice(0).forEach(r => scene.remove(r));
    for (const r of list) { const m = new THREE.Mesh(ringG, hazed(new THREE.MeshBasicMaterial({ color: '#ffffff' }))); m.position.set(r.x, r.y, r.z); m.rotation.y = r.ry; m.scale.setScalar(size); scene.add(m); rings.push(m); }
  }

  // ---------- time of day ----------
  const LOOKS = {
    day: { el: 48, az: 215, top: '#1f6fc0', hor: '#b5d9ec', glow: '#fff3d6', sun: '#fff4df', power: 3.1, hemi: .95, sky: '#a9d2f2', ground: '#7a7550', exp: .92, night: 0 },
    golden: { el: 9, az: 262, top: '#35629a', hor: '#f0b184', glow: '#ff8a3c', sun: '#ffb469', power: 3.4, hemi: .75, sky: '#b9b8d8', ground: '#7a5a48', exp: .95, night: 0 },
    night: { el: 34, az: 140, top: '#050b1f', hor: '#16284a', glow: '#33507c', sun: '#9fbbe8', power: .55, hemi: .3, sky: '#3d5a92', ground: '#141a26', exp: 1.25, night: 1 }
  };
  let renderer;
  function setLook(name) {
    const L = LOOKS[name], e = L.el * Math.PI / 180, a = L.az * Math.PI / 180;
    U.sunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    U.cTop.value.set(L.top); U.cHor.value.set(L.hor); U.cGlow.value.set(L.glow); U.cSun.value.set(L.sun); U.night.value = L.night;
    sun.color.set(L.sun); sun.intensity = L.power; hemi.intensity = L.hemi * 1.6; hemi.color.set(L.sky); hemi.groundColor.set(L.ground);
    renderer.toneMappingExposure = L.exp;
    const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(sky.geometry, skyMat));
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s2, 0, .1, 200); env?.dispose(); env = rt; pm.dispose();
    dress(scene);
  }

  function init(canvas, small) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 4000 }); sun.shadow.bias = -.00004; sun.shadow.normalBias = .06;
    return renderer;
  }

  const qa = new THREE.Vector3(); let cloudT = 0;
  // Pose the aircraft from the flight state and refresh anything that follows the camera.
  function update(s, cam, dt, wind, cockpit) {
    U.time.value += dt;
    plane.visible = !s.crashed || s.crashed === 'hard';
    plane.position.set(...s.p); plane.quaternion.set(...s.q);
    model.pose(s, dt, U.time.value, cockpit);
    sky.position.copy(cam.position); sea.position.set(Math.round(cam.position.x / 500) * 500, 0, Math.round(cam.position.z / 500) * 500);
    sun.target.position.copy(plane.position); sun.position.copy(plane.position).addScaledVector(U.sunDir.value, 400);
    for (const c of socks) { c.rotation.y = Math.atan2(wind[0], wind[2]); c.rotation.x = wind[0] || wind[2] ? .12 + Math.sin(U.time.value * 5) * .05 : 1.3; }
    if ((cloudT -= dt) < 0) { cloudT = 1.2; cloud(cam.position); }
    const col = lampGeo.attributes.color; // glide-path lights: white when you are above that lamp's angle, red below
    for (const l of papis) { const d = Math.hypot(cam.position.x - l.x, cam.position.z - l.z), w = Math.atan2(cam.position.y - l.y, d) * 57.3 > l.a; col.setXYZ(l.i, 1, w ? 1 : .05, w ? .92 : .02); }
    col.needsUpdate = true;
    stepParts(dt);
  }
  function resize(h, px) { lampPx.value = px; pMat.uniforms.h.value = h * px; }
  return { scene, plane, setCraft, setFoe, poseFoe, others, tracers, init, setLook, update, resize, puff, setRings, rings, U };
})();

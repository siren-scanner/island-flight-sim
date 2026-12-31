// Everything you see: sky, sea, islands, airfields, clouds and the aircraft model.
const Scene3 = (() => {
  const { SIZE, N, CELL, HALF, H, R, regions, charts, fieldDist, noise, fbm, smooth, clamp } = World, rnd = World.rnd;
  // What is being built, and where: each region has its own group, laid out on its own chart
  const fields = World.fields.filter(f => !f.c), height = (x, z) => World.height(x, z, 0), slope = (x, z) => World.slope(x, z, 0), { obstacles } = regions[0];
  const C = (h) => new THREE.Color(h);

  // ---------- the curve of the planet ----------
  // Everything is laid out flat, then dropped below the horizon as it is drawn: beyond FLAT metres from the camera the ground bends like the globe.
  const FLAT = 2500, BEND = `
    vec3 bendBy(vec3 w){vec2 r=w.xz-cameraPosition.xz;float d=length(r);if(d<${FLAT}.)return vec3(0.);float a=(d-${FLAT}.)/${R}.,s=sin(a*.5),f=(${FLAT}.+${R}.*sin(a))/d-1.;
      return vec3(r.x*f,w.y*(cos(a)-1.)-${2 * R}.*s*s,r.y*f);}`;
  THREE.ShaderChunk.project_vertex = `vec4 mvPosition=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    mvPosition=instanceMatrix*mvPosition;
    #endif
    vec3 bent_=bendBy((modelMatrix*mvPosition).xyz);
    mvPosition=modelViewMatrix*mvPosition;mvPosition.xyz+=mat3(viewMatrix)*bent_;
    gl_Position=projectionMatrix*mvPosition;`;
  for (const k in THREE.ShaderLib) { const l = THREE.ShaderLib[k]; if (l.vertexShader.includes('<project_vertex>')) l.vertexShader = BEND + '\n' + l.vertexShader; }
  function bend(v, eye) { // the same for a point placed on the screen by hand
    const x = v.x - eye.x, z = v.z - eye.z, d = Math.hypot(x, z); if (d < FLAT) return v; const a = (d - FLAT) / R, s = Math.sin(a / 2), f = (FLAT + R * Math.sin(a)) / d; v.x = eye.x + x * f; v.z = eye.z + z * f; v.y = v.y * Math.cos(a) - 2 * R * s * s; return v;
  }

  // ---------- shared light and haze ----------
  const U = {
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, cTop: { value: C(0) }, cHor: { value: C(0) }, cGlow: { value: C(0) },
    cSun: { value: C(0) }, haze: { value: 1 / 15000 }, time: { value: 0 }, night: { value: 0 }, dip: { value: 0 }, high: { value: 0 }, space: { value: 0 },
    sol: { value: new THREE.Vector3(0, 1, 0) }, lit: { value: 1 }, disc: { value: 1 } // the true sun (sunDir is the moon at night), the daylight here, and how strongly the sun or moon glows
  };
  const HAZE = `
    uniform vec3 sunDir,cTop,cHor,cGlow,cSun; uniform float haze,time,night,dip,high,space,lit,disc; uniform vec3 sol;
    // Daylight at a place seen from here, compared with here: far off, over the curve of the planet, it may be night already
    vec3 dayAt(vec3 p){vec2 o=p.xz-cameraPosition.xz;float e=dot(normalize(vec3(o.x,${R}.,o.y)),sol)+sqrt(max(p.y,0.)*1e-5);return clamp(mix(.07,1.,smoothstep(-.16,.1,e))/lit,.07,4.)*mix(vec3(1.),mix(vec3(.45,.7,1.3),mix(vec3(1.25,.55,.3),vec3(1.),smoothstep(-.05,.34,e)),smoothstep(-.26,-.08,e)),space);}
    vec3 hazeCol(vec3 d){float s=max(dot(normalize(d.xz+1e-4),normalize(sunDir.xz+1e-4)),0.);return mix(cHor,cGlow,pow(s,5.)*.7*disc);}
    vec3 skyCol(vec3 d){float h=max(d.y+dip,0.);vec3 c=mix(hazeCol(d),cTop*(1.-high*.85)*(1.-space*.96),1.-exp(-h*(3.6+high*5.+space*22.)));float s=max(dot(d,sunDir),0.);
      c+=cGlow*(pow(s,8.)*.16*(1.-space)+pow(s,mix(80.,400.,space))*.35)*disc;if(space>.01){float t=min(dip*1.05,1.5);c*=mix(vec3(1.),dayAt(cameraPosition*vec3(1.,0.,1.)+vec3(d.x,0.,d.z)/max(length(d.xz),1e-3)*tan(t)*${R}.),space);}return c;}
    vec3 addHaze(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);float f=1.-exp(-pow(d*haze,1.35));return mix(c,hazeCol(v/d),f)*dayAt(p);}`;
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
          vWP=(modelMatrix*wp_).xyz;vWP+=bendBy(vWP);` + (extra.vmain || ''));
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

  const scene = new THREE.Scene(); let root = new THREE.Group(); scene.add(root); regions[0].group = root;
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  scene.add(sun, sun.target, hemi);

  // ---------- sky ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}',
    fragmentShader: `varying vec3 d;${HAZE}${NOISE}
      void main(){vec3 v=normalize(d);vec3 c=skyCol(v);float s=dot(v,sunDir);
      c+=cSun*smoothstep(mix(.99965,.99985,night),mix(.99985,.9999,night),s)*mix(12.,2.5,night)*disc;
      float dark=max(smoothstep(.55,1.,night),space);if(dark>.02&&v.y>-dip){vec2 g=vec2(atan(v.z,v.x)*90.,asin(v.y)*90.);float r=h21(floor(g));vec2 q=fract(g)-.5;
        c+=step(.986,r)*smoothstep(.2,.02,length(q*vec2(cos(asin(v.y)),1.)))*smoothstep(0.,.25,v.y+dip*space)*fract(r*917.)*.9*dark;}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---------- islands ----------
  // Fields, hedges and mottled ground. vG: a position that never changes for that piece of ground
  const SOIL = `
        float dst=length(vWP-cameraPosition);
        if(vFarm>.3){vec2 r=mat2(.92,.39,-.39,.92)*vG;r+=vec2(vn(r*.004)*60.,0.);
        vec2 cell=vec2(190.,130.);r.x+=floor(r.y/cell.y)*67.;vec2 id=floor(r/cell),q=abs(fract(r/cell)-.5)*cell;
        float t=h21(id);vec3 crop=t<.3?vec3(.62,.50,.16):t<.5?vec3(.30,.40,.10):t<.68?vec3(.42,.30,.16):t<.85?vec3(.20,.32,.09):vec3(.52,.52,.22);
        crop*=.93+.12*smoothstep(-.4,.4,sin((t<.5?r.x:r.y)*1.1))*(1.-smoothstep(200.,900.,dst));
        float edge=smoothstep(5.,2.5,min(cell.x*.5-q.x,cell.y*.5-q.y));
        crop=mix(crop,vec3(.07,.13,.05),edge*.8);
        diffuseColor.rgb=mix(diffuseColor.rgb,crop,smoothstep(.35,.6,vFarm)*.85);}
        // Bare rock shows its layers: strongest in the red and yellow stone of dry places
        float up=abs(normalize(cross(dFdx(vWP),dFdy(vWP))).y),bare=smoothstep(.86,.62,up),dryR=smoothstep(1.5,2.1,diffuseColor.r/max(diffuseColor.b,.02))*smoothstep(1.02,1.25,diffuseColor.r/max(diffuseColor.g,.02));
        if(bare>.01){float lay=vWP.y*.034+vn(vG*.003)*1.4,band=vn(vec2(lay,3.5))*.7+vn(vec2(lay*3.7,9.5))*.3;
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.5,.42,.4),vec3(1.5,1.38,1.25),smoothstep(.25,.75,band)),bare*(.3+.7*dryR)*(1.-smoothstep(6000.,16000.,dst)*.6));}
        float g=vn(vG*.02)*.6+vn(vG*.11)*.4;
        diffuseColor.rgb*=.8+.4*g; if(dst<420.){float f1=vn(vG*.9)*.6+vn(vG*3.1)*.4;diffuseColor.rgb*=mix(1.,.72+.56*f1,1.-smoothstep(60.,420.,dst));}`;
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
      vhead: 'attribute float farm;varying float vFarm;varying vec2 vG;', vmain: 'vFarm=farm;vG=position.xz;',
      head: 'varying float vFarm;varying vec2 vG;', color: SOIL });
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
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m);
    }
  })();

  // ---------- sea ----------
  const depth = new Uint8Array((N + 1) * (N + 1));
  for (let k = 0; k < depth.length; k++) depth[k] = clamp(-H[k] / 30, 0, 1) * 255;
  const depthTex = new THREE.DataTexture(depth, N + 1, N + 1, THREE.RedFormat);
  depthTex.minFilter = depthTex.magFilter = THREE.LinearFilter; depthTex.unpackAlignment = 1; depthTex.needsUpdate = true;
  const SEA = `varying vec3 w,wb;
      #ifdef TILE
      varying float vK;varying vec2 vHome;varying float vIce;
      #else
      varying vec2 vUv;uniform sampler2D depthTex;
      #endif
      ${HAZE}${NOISE}
      vec2 slope2(vec2 p,float e){float a=vn(p);return vec2(vn(p+vec2(e,0.))-a,vn(p+vec2(0.,e))-a)/e;}
      void main(){
        vec3 v=wb-cameraPosition;float d=length(v);v/=d;
        
        #ifdef TILE
        if(max(abs(vHome.x),abs(vHome.y))<.985)discard;float k=vK;
        #else
        float k=texture2D(depthTex,vUv).r;
        #endif
        vec2 s=slope2(w.xz*.018+time*vec2(.10,.06),.3)*.05;
        if(d<4500.)s+=slope2(w.xz*.09+time*vec2(-.25,.2),.3)*.07*(1.-smoothstep(900.,4500.,d));
        if(d<700.)s+=slope2(w.xz*.5+time*vec2(.6,.5),.3)*.09*(1.-smoothstep(80.,700.,d));
        vec3 n=normalize(vec3(-s.x,1.,-s.y)+vec3(v.x,0.,v.z)*max(d-${FLAT}.,0.)/${R}.);
        float light=max(sunDir.y,.12)*mix(1.,.10,night);
        vec3 deep=vec3(.006,.060,.105),mid=vec3(.012,.23,.27),shal=vec3(.20,.50,.42);
        vec3 body=mix(shal,mid,smoothstep(.02,.28,k));body=mix(body,deep,smoothstep(.18,.95,k));
        body*=(cSun*light*.9+cTop*.7);
        vec3 r=reflect(v,n);r.y=abs(r.y);
        float f=.02+.98*pow(1.-max(dot(-v,n),0.),5.);f=min(f,.75);
        vec3 c=mix(body,skyCol(normalize(r)),f);
        float g=max(dot(normalize(r),sunDir),0.);
        c+=cSun*(pow(g,350.)*3.+pow(g,40.)*.10)*mix(1.,.25,night)*disc;
        if(k<.075){float fo=vn(w.xz*.12+time*.3)*.6+vn(w.xz*.5-time*.4)*.4;
        float surf=smoothstep(.055,.0,k+sin(time*.7+w.x*.02+w.z*.03)*.008)*smoothstep(.38,.62,fo+.1);
        c=mix(c,(cSun*light+cTop)*.8,surf*.8);}
        
        #ifdef TILE
        c=mix(c,(cSun*light+cTop)*vec3(.62,.7,.76)*(.9+.2*vn(w.xz*.01)),smoothstep(.35,.65,vIce+vn(w.xz*.004)*.25-.12));
        #endif
        gl_FragColor=vec4(addHaze(c,wb),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, seaMat = tile => new THREE.ShaderMaterial({
    uniforms: { ...U, ...tile ? {} : { depthTex: { value: depthTex } } }, defines: tile ? { TILE: 1 } : {},
    vertexShader: BEND + `varying vec3 w,wb;
      #ifdef TILE
      attribute vec4 aux;attribute vec2 home;varying float vK;varying vec2 vHome;varying float vIce;
      #else
      varying vec2 vUv;
      #endif
      void main(){vec3 q=position;
      #ifdef TILE
      q.y=aux.y>1.5?-60.:0.;vK=fract(aux.y);vHome=home;vIce=aux.x;
      #else
      vUv=position.xz/${SIZE}.+.5;
      #endif
      vec4 p=modelMatrix*vec4(q,1.);w=p.xyz;vec3 b=bendBy(w);wb=w+b;gl_Position=projectionMatrix*(viewMatrix*p+vec4(mat3(viewMatrix)*b,0.));}`,
    fragmentShader: SEA
  });
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, 60, 60).rotateX(-Math.PI / 2), seaMat(false)));

  // ---------- helpers for static props ----------
  const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  function instances(geo, mat, list, shadow = true) { // list of [matrix, colour?]
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([t, c], i) => { m.setMatrixAt(i, t); if (c) m.setColorAt(i, c); });
    m.castShadow = shadow; m.computeBoundingSphere(); root.add(m); return m;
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
  let pine, leaf, farTrees = []; const treeMat = lam({ vertexColors: true, flatShading: true });
  (() => {
    pine = merge([[new THREE.ConeGeometry(3.4, 8, 6).translate(0, 6, 0), '#2c5230'], [new THREE.ConeGeometry(2.4, 7, 6).translate(0, 10.5, 0), '#376339']]);
    leaf = merge([[new THREE.IcosahedronGeometry(4, 0).scale(1, .95, 1).translate(0, 5.6, 0), '#557f35'], [new THREE.CylinderGeometry(.4, .6, 3, 5).translate(0, 1.4, 0), '#5a4632']]);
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
    const mat = treeMat;
    // From far off a tree is a few pixels high: draw it with a handful of triangles, and leave it out of the shadows
    const pineFar = merge([[new THREE.ConeGeometry(3.4, 13.5, 4, 1, true).translate(0, 7.4, 0), '#315836']]), leafFar = merge([[new THREE.OctahedronGeometry(4.4, 0).translate(0, 5.4, 0), '#557f35']]);
    for (const k in tiles) { const p = k[0] === 'p', m = instances(p ? pine : leaf, mat, tiles[k]); farTrees.push({ m, near: m.geometry, far: p ? pineFar : leafFar }); }
  })();

  // ---------- villages, lighthouses, boats ----------
  const glowMat = lam({ vertexColors: true, flatShading: true }, { // windows light up at night
    post: `if(night>.2){vec3 q=vWP*vec3(.55,.5,.55);float w=step(.45,fract(q.x+q.z))*step(.35,fract(q.y))*step(.45,h21(floor(vWP.xz*.12)));
      vec3 nn=normalize(cross(dFdx(vWP),dFdy(vWP)));gl_FragColor.rgb+=vec3(1.,.62,.25)*w*step(abs(nn.y),.3)*.55*smoothstep(.2,.7,night);}` });
  let roofG, paint;
  (() => {
    roofG = new THREE.CylinderGeometry(.01, .72, .55, 4, 1).rotateY(Math.PI / 4).translate(0, 1.27, 0);
    paint = w => merge([[box(1, 1, 1, 0, .5, 0), w], [roofG, '#b4482f']]);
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

  const lampPx = { value: 1 };
  // ---------- airfields ----------
  let lamps, papis, socks; // Paving lies in layers only centimetres apart; from far off each layer needs its own nudge towards the eye, or they flicker through each other
  const flatMat = (o, y = .04) => lam({ ...o, polygonOffset: true, polygonOffsetFactor: -5 - y * 50, polygonOffsetUnits: -8 - y * 800 });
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
  function waterLane(f, at, ry, { height, obstacles }) {
    const buoy = merge([[new THREE.CylinderGeometry(1.1, 1.3, 1.2, 10).translate(0, .3, 0), '#ff6a1f'], [new THREE.ConeGeometry(.8, 2, 8).translate(0, 1.8, 0), '#ffffff']]), list = [], end = [];
    for (let d = -f.len / 2; d <= f.len / 2 + 1; d += 100) for (const s of [-1, 1]) { const [x, z] = at(d, s * f.wid / 2); (Math.abs(d) > f.len / 2 - 1 ? end : list).push([M4(x, 0, z)]); lamps.push([x, 3, z, Math.abs(d) > f.len / 2 - 1 ? d < 0 ? '#39ff8a' : '#ff3b30' : '#ffe2a8']); }
    const m = lam({ vertexColors: true, flatShading: true }); instances(buoy, m, list); instances(buoy, m, end.map(([t]) => [t.clone().scale(new THREE.Vector3(1.9, 1.9, 1.9))]));
    for (let i = 0; i < 4; i++) { const [x, z] = at(-f.len / 2 + 190, -f.wid / 2 - 14 - i * 10); papis.push({ i: lamps.length, x, z, y: 1.5, a: [3.7, 3.25, 2.75, 2.3][i] }); lamps.push([x, 1.5, z, '#ffffff', 1.5]); }
    let shore = 0; while (shore < 1500 && height(...at(0, -shore)) < 1.5) shore += 10; // walk left from the lane until there is land
    const from = 150, long = shore - from + 20, wood = '#8a6a48', parts = [[box(5, .5, long, 0, 1.7, -from - long / 2), wood], [box(46, .5, 7, 0, 1.7, -from), wood], [box(9, 4, 7, 17, 4, -from), '#f3ead6'], [box(10, .5, 8, 17, 6.2, -from), '#1f6fa8'], [box(6, 3.4, 6, -17, 3.7, -from), '#f3ead6'], [box(7, .5, 7, -17, 5.6, -from), '#c9372c']];
    for (let d = from; d < shore; d += 18) for (const s of [-2.2, 2.2]) parts.push([box(.5, 9, .5, s, -2.6, -d), '#5a4632']);
    instances(merge(parts), m, [[M4(f.x, 0, f.z, ry + Math.PI / 2)]]);
    for (const [al, r] of [[17, 7], [-17, 5]]) { const [x, z] = at(al, -from); obstacles.push([x, z, r, 6.5]); }
    const src = Models.make('seaplane').body; for (const al of [-34, 36]) { const o = src.clone(), [x, z] = at(al, -from - 2); o.position.set(x, 1.36, z); o.rotation.y = ry - (al > 0 ? .3 : -.2); root.add(o); obstacles.push([x, z, 4.5, 3.4]); }
  }

  // The international airport's buildings, between its two runways. Its runways point east and west, so walls line up with the axes.
  function airport(f, { obstacles, blocks }) {
    const E = f.elev, cx = f.x, cz = f.z + (f.lo + f.hi) / 2, m = lam({ vertexColors: true, flatShading: true });
    const pave = (x, z, w, l, col, y) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), flatMat({ color: col }, y)); o.position.set(x, E + y, z); o.receiveShadow = true; root.add(o); };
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
    const turbo = Models.make('airliner').body; for (const t of small) { const o = turbo.clone(); o.applyMatrix4(t); root.add(o); }
  }

  // A military base south of its runway: flight line, hardened shelters, hangars, tower, radar, bunkers, missiles, fuel, barracks and a fence with watchtowers
  function flock(id, places) { // many of one aircraft, drawn together
    const src = Models.make(id).body; src.updateMatrixWorld(true); src.traverse(m => {
      if (!m.isMesh || m.material.isShaderMaterial) return; for (let q = m; q; q = q.parent) if (!q.visible) return;
      const o = new THREE.InstancedMesh(m.geometry, m.material, places.length); places.forEach((t, i) => o.setMatrixAt(i, t.clone().multiply(m.matrixWorld))); o.castShadow = true; o.computeBoundingSphere(); root.add(o);
    });
  }
  function base(f, { obstacles, blocks, turning, chart }) {
    const E = f.elev, X = f.x, Z = f.z, m = lam({ vertexColors: true, flatShading: true }), parts = [], cyl = (r, R2, h, x, y, z, n = 14) => new THREE.CylinderGeometry(r, R2, h, n).translate(x, y + h / 2, z);
    const pave = (x, z, w, l, col, y) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), flatMat({ color: col }, y)); o.position.set(X + x, E + y, Z + z); o.receiveShadow = true; root.add(o); };
    const solid = (x, z, w, l, h) => blocks.push([X + x - w / 2, X + x + w / 2, Z + z - l / 2, Z + z + l / 2, E + h]);
    const put = (w, h, l, x, y, z, col, hard) => { parts.push([box(w, h, l, x, y + h / 2, z), col]); if (hard !== 0) solid(x, z, w, l, y + h); }, round = (x, z, r, h) => obstacles.push([X + x, Z + z, r, E + h]);
    const TAR = '#55585b', CON = '#9a9d98', YEL = '#e3b72c', dry = World.land(World.toGlobe(regions[chart], X, Z)) && World.found.dry > .55, GRN = dry ? '#a8936a' : '#5f6b4c', ROOF = dry ? '#8a7650' : '#454f3a', WALL = dry ? '#cdbb94' : '#a9ad9c', EARTH = dry ? '#b8955e' : '#66803f', DK = '#2b3134';
    // Taxiways and hard standing
    pave(0, 170, 3000, 26, TAR, .045); for (const x of [-1487, -750, 0, 750, 1487]) { pave(x, 90, 26, 150, TAR, .04); pave(x, 80, .7, 120, YEL, .07); pave(x, 52, 26, 1.4, YEL, .07); } pave(0, 170, 3000, .7, YEL, .07);
    pave(0, 300, 760, 230, CON, .03); pave(-960, 390, 920, 26, TAR, .045); pave(-560, 280, 26, 220, TAR, .042); pave(-1380, 280, 26, 220, TAR, .042); pave(-440, 390, 150, 26, TAR, .043); pave(700, 390, 640, 14, TAR, .043); pave(0, 700, 1300, 12, TAR, .045); pave(480, 545, 12, 310, TAR, .044); pave(-480, 550, 12, 300, TAR, .044); pave(0, 610, 120, 90, CON, .03);
    for (let x = -1480; x <= 1480; x += 80) for (const e of [-15, 15]) lamps.push([X + x, E + .5, Z + 170 + e, '#4a7dff']);
    // Three big hangars behind the flight line
    for (const [i, x] of [-240, -70, 100].entries()) { parts.push([new THREE.CylinderGeometry(62, 62, 92, 20, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, .5).rotateX(-Math.PI / 2).translate(x, 3, 480), GRN]); solid(x, 480, 122, 92, 30); put(96, 19, .8, x, 0, 433.5, DK, 0); for (let k = -3; k <= 3; k++) put(1, 19, 1, x + k * 15, 0, 433, ROOF, 0); parts.push([box(12, 6, .6, x, 25, 433.4), '#e9ece6']); lamps.push([X + x, E + 27, Z + 431, '#ffd9a0', 1.4]); }
    // Tower
    put(26, 8, 26, 300, 0, 450, WALL); parts.push([box(9, 30, 9, 300, 15, 450), WALL], [cyl(8.5, 6, 3, 300, 29, 450, 8), DK], [cyl(9, 8.4, 5, 300, 32, 450, 8), '#1b3038'], [cyl(9.6, 9.6, 1, 300, 37, 450, 8), ROOF], [cyl(.2, .2, 9, 300, 38, 450, 6), DK]); round(300, 450, 8, 39); lamps.push([X + 300, E + 48, Z + 450, '#ff3b30', 2]);
    // Hardened shelters: thick arches covered with earth, in two rows that face each other across a taxiway
    const nests = []; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const x = -1360 + i * 118, z = 390 + s * 72; if (s < 0 && Math.abs(x + 1380) < 45 || s < 0 && Math.abs(x + 560) < 45) continue; pave(x, 390 + s * 28, 20, 34, CON, .035);
      parts.push([new THREE.CylinderGeometry(17, 17, 46, 14, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, .72).rotateX(-Math.PI / 2).translate(x, 0, z + s * 2), EARTH], [new THREE.CylinderGeometry(14.5, 14.5, 3, 14, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, .72).rotateX(-Math.PI / 2).translate(x, 0, z - s * 21.8), CON]); put(20, 7.4, .6, x, 0, z - s * 23.6, DK, 0); solid(x, z, 34, 46, 12); nests.push([x, s]); }
    // Bunkers, blast walls and fuel to the east
    for (let i = 0; i < 6; i++) for (const s of [0, 1]) { const x = 640 + i * 62, z = 300 + s * 170; parts.push([new THREE.SphereGeometry(20, 14, 6, 0, 6.283, 0, 1.571).scale(1, .42, .85).translate(x, 0, z), EARTH]); put(15, 5.4, 8, x, 0, z + (s ? -16 : 16), CON, 0); put(6, 4, .5, x, 0, z + (s ? -20.2 : 20.2), DK, 0); round(x, z, 18, 8.4); }
    for (let i = 0; i < 4; i++) { const x = 660 + i * 44; parts.push([cyl(15, 15, 12, x, 0, 590, 20), '#c9ccc4'], [cyl(2, 15.4, 2.2, x, 12, 590, 20), ROOF]); round(x, 590, 15, 14); } put(190, 2.2, 1.4, 726, 0, 563, CON, 0); put(190, 2.2, 1.4, 726, 0, 617, CON, 0);
    // Radar: a white dome on a tower and a long-range dish that turns
    parts.push([cyl(9, 11, 16, 1130, 0, 330, 8), WALL], [new THREE.IcosahedronGeometry(15, 2).translate(1130, 27, 330), '#f0f1ec'], [cyl(6, 8, 9, 1240, 0, 480, 8), WALL]); round(1130, 330, 15, 42); round(1240, 480, 10, 24); lamps.push([X + 1130, E + 43, Z + 330, '#ff3b30', 2]);
    const dish = new THREE.Mesh(merge([[box(24, 9, 1, 0, 7, 0), '#7f8a7c'], [box(25, .6, 1.6, 0, 11.6, .4), DK], [box(25, .6, 1.6, 0, 2.4, .4), DK], [box(1.2, 1.2, 9, 0, 3, 4.5), DK], [box(3, 2.4, 2, 0, 4, 9), '#7f8a7c'], [cyl(2, 2, 4, 0, 0, 0), DK]]), m); dish.position.set(X + 1240, E + 9, Z + 480); dish.castShadow = true; dish.userData.rate = -1.1; root.add(dish); turning.push(dish);
    // Missile batteries: launchers on lorries behind banks of earth
    for (const [x, z] of [[1000, 760], [1240, 760], [-1240, 760], [-1000, 760]]) { for (const s of [-1, 1]) { put(46, 3.4, 5, x, 0, z + s * 21, EARTH, 0); put(5, 3.4, 46, x + s * 23, 0, z, EARTH, 0); } put(3.4, 2, 12, x, 1, z, GRN, 0); put(3.2, 2.8, 3, x, 1, z + 7.6, GRN, 0); for (const u of [-1, 1]) for (const v of [-4, -1, 5]) put(.6, 1.3, 1.3, x + u * 1.7, 0, z + v, DK, 0); for (const u of [-1, 1]) for (const v of [0, 1]) parts.push([box(1.4, 1.4, 9, 0, 0, 0).rotateX(.75).translate(x + u * .8, 6.2 + v * 1.1, z - 1.5 + v * 1.1), ROOF]); solid(x, z, 6, 14, 9); }
    // Barracks, headquarters and a parade ground with its flag, then a car park of lorries
    for (let i = 0; i < 5; i++) for (const s of [0, 1]) { const x = 130 + i * 62, z = 760 + s * 62; put(44, 8, 16, x, 0, z, WALL); put(46, 1, 18, x, 8, z, ROOF, 0); put(40, 1.4, 16.3, x, 2, z, DK, 0); put(40, 1.4, 16.3, x, 5.4, z, DK, 0); }
    put(90, 12, 24, 0, 0, 780, WALL); put(26, 17, 28, 0, 0, 780, WALL); put(92, 1, 26, 0, 12, 780, ROOF, 0); put(28, 1, 30, 0, 17, 780, ROOF, 0); for (const y of [2, 6]) put(84, 1.8, 24.3, 0, y, 780, DK, 0); parts.push([cyl(.15, .2, 18, 0, 0, 640, 8), '#e9ece6'], [box(6, 3.6, .12, 3.1, 16, 640), '#c9372c'], [box(6, 1.2, .14, 3.1, 16, 640), '#f4f1e8']);
    parts.push(...[0, 1, 2, 3].map(i => [cyl(.5, .5, 24, 480 + (i % 2 ? 6 : -6), 0, 800 + (i > 1 ? 6 : -6), 6), DK]), [cyl(9, 9, 9, 480, 24, 800, 16), '#c9ccc4'], [cyl(1, 9.4, 3, 480, 33, 800, 16), ROOF]); round(480, 800, 10, 36);
    pave(-300, 780, 260, 90, CON, .03); const trucks = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 16; i++) if ((i * 7 + r * 5) % 9) trucks.push([M4(X - 412 + i * 15, E, Z + 752 + r * 27, r & 1 ? Math.PI : 0)]); trucks.push([M4(X - 330, E, Z + 395, 1.2)], [M4(X + 250, E, Z + 396, -1.4)], [M4(X + 60, E, Z + 262, .3)]);
    // The fence, with a watchtower every so often, and floodlights
    const W2 = 1660, low = 930, posts = [], P = [[-W2, 120], [-W2, low], [W2, low], [W2, 120]]; for (let k = 0; k < 3; k++) { const [a, b] = P[k], [c, d] = P[k + 1], L = Math.hypot(c - a, d - b), n = Math.round(L / 30); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = a + (c - a) * t, z = b + (d - b) * t; posts.push([M4(X + x, Math.max(World.height(X + x, Z + z, chart), 0), Z + z, k === 1 ? 0 : Math.PI / 2)]); } }
    instances(merge([...[0, 1, 2, 3].map(i => [box(30, .08, .08, 0, .5 + i * .7, 0), '#8f979a']), [box(.16, 3.2, .16, -15, 1.6, 0), '#7a8286'], [box(.16, 3.2, .16, 0, 1.6, 0), '#7a8286'], [box(30, .3, .3, 0, 2.95, 0), '#a8b0b2']]), m, posts, false);
    for (const [x, z] of [[-W2 + 14, 140], [-W2 + 14, low - 14], [-560, low - 14], [560, low - 14], [W2 - 14, low - 14], [W2 - 14, 140]]) { const y = Math.max(World.height(X + x, Z + z, chart), 0) - E; for (const u of [-2, 2]) for (const v of [-2, 2]) parts.push([box(.4, 10, .4, x + u, y + 5, z + v), DK]); put(6, 3.4, 6, x, y + 10, z, WALL, 0); put(5.6, 1.2, 6.2, x, y + 11.8, z, '#1b3038', 0); put(7.4, .6, 7.4, x, y + 13.4, z, ROOF, 0); round(x, z, 4, y + 14); lamps.push([X + x, E + y + 14.6, Z + z, '#ffe9bf', 1.5]); }
    for (const x of [-360, -120, 120, 360]) { parts.push([cyl(.25, .4, 24, x, 0, 422, 6), DK], [box(7, 1.6, .8, x, 24, 422), '#e9ece6']); round(x, 422, 1.5, 25); for (const u of [-2, 2]) lamps.push([X + x + u, E + 24.5, Z + 421, '#fff2d0', 1.5]); }
    // On the flight line: fighters in a row, two heavy transports and a spy plane
    const at = (id, x, z, turn) => { const o = Craft[id]; return M4(X + x, E + o.h, Z + z, turn); }, fighters = []; for (let i = 0; i < 6; i++) { fighters.push(at('f22', -330 + i * 27, 262, .5)); round(-330 + i * 27, 262, 7, 4); } for (const [x, s] of nests.filter((_, i) => i % 5 === 1)) { fighters.push(at('f22', x, 390 + s * 30, s > 0 ? 0 : Math.PI)); round(x, 390 + s * 30, 7, 4); }
    flock('f22', fighters); flock('sr71', [at('sr71', 330, 300, .35)]); solid(330, 300, 18, 32, 5);
    const hull = new THREE.LatheGeometry([[0, -25], [1.3, -24.4], [2.6, -22], [3.2, -18], [3.3, 6], [2.5, 16], [1.2, 25], [0, 27]].map(p => new THREE.Vector2(...p)), 18).rotateX(Math.PI / 2).translate(0, 4.8, 0), flat = (pts, d) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), GR = '#8b9499', GD = '#6f787d';
    instances(merge([[hull, GR], [flat([[0, -9], [26, 4], [26, 6.6], [0, 1]], .9).rotateX(Math.PI / 2).translate(0, 8.3, 0), GD], [flat([[0, -9], [-26, 4], [-26, 6.6], [0, 1]], .9).rotateX(Math.PI / 2).translate(0, 8.3, 0), GD], [flat([[14, 5], [22, 15], [26.5, 15], [25, 5]], .7).rotateY(-Math.PI / 2), GD], [flat([[0, 21], [10, 25.5], [10, 28], [0, 26.5], [-10, 28], [-10, 25.5]], .4).rotateX(Math.PI / 2).translate(0, 15.2, 0), GD], ...[-15, -8, 8, 15].map(x => [new THREE.CylinderGeometry(1.35, 1.1, 5, 14).rotateX(-Math.PI / 2).translate(x, 6.4, -7 + Math.abs(x) * .5), GR]), [box(5.4, 1, .8, 0, 6.6, -21.9), '#14262e'], ...[-2.6, 2.6].map(x => [box(1.4, 1.8, 7, x, .9, 0), DK]), [box(1, 1.8, 1.4, 0, .9, -18), DK]]), m, [30, 130].map(x => [M4(X + x, E, Z + 310, .25)])); for (const x of [30, 130]) solid(x, 310, 48, 46, 9);
    for (const [mat, lit] of [[glowMat, true], [m, false]]) instances(merge(parts.filter(q => (q[1] === WALL) === lit)), mat, [[M4(X, E, Z)]]);
    instances(merge([[box(2.4, 2.2, 2, 0, 1.8, -2.6), GRN], [box(2.2, .8, .1, 0, 2.3, -3.62), '#14262e'], [box(2.5, 2.3, 4.6, 0, 2.1, .9), ROOF], ...[-2.4, .4, 2].map(z => [box(2.6, 1, 1, 0, .5, z), DK])]), m, trucks);
  }

  // Everything at one region's airfields, on its own chart
  function airfields(g) {
    const { obstacles, chart } = g, fields = World.fields.filter(f => f.c === chart), height = (x, z) => World.height(x, z, chart); lamps = []; papis = []; socks = [];
  for (const f of fields) {
    const ry = -f.hdg * Math.PI / 180, at = (al, ac) => [f.x + f.dx * al + f.rx * ac, f.z + f.dz * al + f.rz * ac];
    if (f.water) { waterLane(f, at, ry, { height, obstacles }); continue; }
    const slab = (al, ac, w, l, mat, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat), [x, z] = at(al, ac);
      m.position.set(x, f.elev + y, z); m.rotation.y = ry; m.receiveShadow = true; root.add(m);
    };
    slab(0, 0, f.wid + 26, f.len + 60, flatMat({ color: g.chart && World.land(World.toGlobe(g, f.x, f.z)) && World.found.dry > .7 ? '#c2a067' : '#7c9a4a' }, .02), .02);
    const tar = flatMat({ color: '#63666a' });
    if (!f.big && !f.mil) { slab(-f.len * .12, 78, 62, 190, tar, .04); slab(-f.len * .12, 33, 40, 14, tar, .04); }
    slab(0, 0, f.wid, f.len, flatMat({ map: runwayTexture(f) }, .06), .06);

    if (!f.big && !f.mil) {
    const hangar = merge([[new THREE.CylinderGeometry(12, 12, 26, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, 0), '#b9c0c2'], [box(18, 8, .4, 0, 4, 13), '#c9372c'], [box(18, 8, .4, 0, 4, -13), '#47545b']]);
    const hs = [];
    for (const [i, al] of [-75, -38].entries()) { const [x, z] = at(-f.len * .12 + al, 132); hs.push([M4(x, height(x, z) - .4, z, ry - Math.PI / 2)]); obstacles.push([x, z, 12, height(x, z) + 11]); }
    instances(hangar, lam({ vertexColors: true, flatShading: true }), hs);
    const [tx, tz] = at(-f.len * .12 + 60, 126);
    instances(merge([[box(8, 6, 14, 0, 3, 6), '#efe6d2'], [box(6, 16, 6, 0, 8, 0), '#efe6d2'], [box(8.4, 3.4, 8.4, 0, 17.6, 0), '#1f3540'], [box(9.4, .7, 9.4, 0, 19.6, 0), '#c9372c']]), lam({ vertexColors: true, flatShading: true }), [[M4(tx, height(tx, tz) - .3, tz, ry)]]);
    obstacles.push([tx, tz, 5, height(tx, tz) + 20]);
    }

    const [sx, sz] = at(-f.len / 2 + 120, 34);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, 7, 6), lam({ color: '#eeeeee' })); pole.position.set(sx, f.elev + 3.5, sz); root.add(pole);
    const cone = new THREE.Mesh(merge([0, 1, 2, 3].map(i => [new THREE.CylinderGeometry(.62 - i * .1, .72 - i * .1, 1.2, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, .6 + i * 1.2), i % 2 ? '#ffffff' : '#ff5a1f'])), lam({ vertexColors: true, side: THREE.DoubleSide }));
    cone.position.set(sx, f.elev + 6.8, sz); root.add(cone); socks.push(cone);

    for (let d = -f.len / 2; d <= f.len / 2 + 1; d += 50) for (const s of [-1, 1]) { const [x, z] = at(d, s * (f.wid / 2 + 2)); lamps.push([x, f.elev + .5, z, '#ffe2a8']); }
    for (let i = -3; i <= 3; i++) { let [x, z] = at(-f.len / 2 - 6, i * 4); lamps.push([x, f.elev + .5, z, '#39ff8a']); [x, z] = at(f.len / 2 + 6, i * 4); lamps.push([x, f.elev + .5, z, '#ff3b30']); }
    for (let i = 1; i < 9; i++) { const [x, z] = at(-f.len / 2 - i * 45, 0); lamps.push([x, Math.max(height(x, z), 0) + 1, z, '#ffffff']); }
    for (let i = 0; i < 4; i++) { const [x, z] = at(-f.len / 2 + 190, -f.wid / 2 - 12 - i * 10); papis.push({ i: lamps.length, x, z, y: f.elev + 1, a: [3.7, 3.25, 2.75, 2.3][i] }); lamps.push([x, f.elev + 1, z, '#ffffff', 1.5]); }
  }

  const main = fields.find(f => f.big); if (main) airport(main, g); g.turning = []; for (const f of fields) if (f.mil) base(f, g);

  // Light points: small by day, glowing at night.
    const lampGeo = new THREE.BufferGeometry(), lampCol = [];
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => l.slice(0, 3)), 3));
  for (const l of lamps) { const c = C(l[3]); lampCol.push(c.r, c.g, c.b); }
  lampGeo.setAttribute('color', new THREE.Float32BufferAttribute(lampCol, 3));
  lampGeo.setAttribute('sz', new THREE.Float32BufferAttribute(lamps.map(l => l[4] || 1), 1));
  const points = root.add(Object.assign(new THREE.Points(lampGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, px: lampPx },
    vertexShader: BEND + `attribute vec3 color;attribute float sz;varying vec3 c;varying float a;uniform float night,px;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);p.xyz+=mat3(viewMatrix)*bendBy((modelMatrix*vec4(position,1.)).xyz);gl_Position=projectionMatrix*p;gl_Position.z-=.0004*gl_Position.w;c=color;
      float big=sz*mix(sz>1.?1.:.45,1.,night);gl_PointSize=max(big*px*900./-p.z,(sz>1.?2.6:1.6)*px*big);a=mix(sz>1.?1.:.35,1.,night)*(1.-smoothstep(7000.,14000.,-p.z));}`,
    fragmentShader: 'varying vec3 c;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;float g=smoothstep(1.,.0,r);gl_FragColor=vec4(c*(g+smoothstep(.45,.2,r)*1.5),a*g);\n#include <colorspace_fragment>\n}'
  })), { frustumCulled: false, name: 'lamps' }));
    // Aircraft parked on the aprons
    const src = Models.make('trainer').body;
    for (const [i, f] of fields.entries()) if (!f.big && !f.water && !f.mil) for (let k = 0; k < (i ? 1 : 3); k++) {
      const al = -f.len * .12 + 60 - k * 16, ac = 92, o = src.clone();
      o.position.set(f.x + f.dx * al + f.rx * ac, f.elev + 1.28, f.z + f.dz * al + f.rz * ac); o.rotation.y = -f.hdg * Math.PI / 180 + Math.PI / 2;
      o.traverse(m => { if (m.isMesh) m.castShadow = true; }); root.add(o); obstacles.push([o.position.x, o.position.z, 3.5, f.elev + 3]);
    }
    Object.assign(g, { lampGeo, papis, socks });
  }

  airfields(regions[0]);

  // A town beside a region's airfield; the capitals also get a centre of towers
  function town(g) {
    const { obstacles, chart } = g, height = (x, z) => World.height(x, z, chart), F = World.fields.filter(f => f.c === chart), f = F[0], out = g.big ? 3300 : g.water ? 1500 : 1150, side = g.big || g.water ? -1 : 1, spread = g.big ? 1150 : 480;
    const tx = f.rx * out * side, tz = f.rz * out * side, sets = { '#f3ead6': [], '#e4c9a0': [], '#cfdde0': [] }, kinds = Object.keys(sets), rnd = seeded(chart * 77 + 5), high = { '#c9d6db': [], '#8fa9b5': [], '#e0d2bb': [] }, tones = Object.keys(high);
    const clear = (x, z, m) => !F.some(f => fieldDist(f, x, z) < m);
    if (g.tall) for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      const d = Math.hypot(i, j), x = tx + i * 62 + (rnd() - .5) * 8, z = tz + j * 62 + (rnd() - .5) * 8, h = height(x, z); if (d > 5.4 || rnd() < .16 || h < 4) continue;
      const w = 24 + rnd() * 14, l = 24 + rnd() * 14, H2 = 18 + (1 - d / 6) ** 1.6 * 135 * (.35 + rnd() * .75); high[tones[rnd() * 3 | 0]].push([M4(x, h - 3, z, 0, w, H2 + 3, l)]); g.blocks.push([x - w / 2, x + w / 2, z - l / 2, z + l / 2, h + H2]);
    }
    for (let i = 0, t = 0; i < g.town && t < 6000; t++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * spread * (.3 + rnd() * .7), x = Math.round((tx + Math.cos(a) * d) / 34) * 34 + rnd() * 6, z = Math.round((tz + Math.sin(a) * d) / 28) * 28 + rnd() * 5, h = height(x, z);
      if (h < 4 || World.slope(x, z, chart) > .3 || !clear(x, z, 160) || g.tall && Math.hypot(x - tx, z - tz) < 385) continue; const w = 9 + rnd() * 7, H2 = 5 + rnd() * 6;
      sets[kinds[rnd() * 3 | 0]].push([M4(x, h - 1, z, noise(x / 200, z / 200) * .6, w, H2, w * .8)]); obstacles.push([x, z, w * .5, h + H2 * 1.4]); i++;
    }
    for (const k of kinds) if (sets[k].length) instances(paint(k), glowMat, sets[k]);
    const block = c => merge([[box(1, 1, 1, 0, .5, 0), c], [box(.55, .035, .55, 0, 1.015, 0), '#5d686d']]); for (const k of tones) if (high[k].length) instances(block(k), glowMat, high[k]);
  }
  function seeded(q) { q = q * 7919 % 2147483647 || 1; for (let i = 0; i < 3; i++) q = q * 16807 % 2147483647; return () => { q = q * 16807 % 2147483647; return q / 2147483647; }; }
  // The far airfields are built as you come near them, and sit on their own charts
  const wide = new WeakSet(); // the bend moves distant things, so culling needs a margin
  const roomy = g => g.traverse(m => { if (!m.isMesh) return; let b = m.boundingSphere; if (!b) { m.geometry.computeBoundingSphere(); b = m.geometry.boundingSphere; } if (!wide.has(b)) { wide.add(b); b.radius += 700; } });
  function build(g) {
    const was = root; g.group = root = new THREE.Group(); scene.add(root); airfields(g); if (g.town) town(g); root = was; if (env) dress(g.group); roomy(g.group); seat(g);
  }
  function seat(g) { const [x, z, t] = World.across(g.chart, World.chart, 0, 0); g.group.position.set(x, 0, z); g.group.rotation.y = -t; g.group.updateMatrixWorld(true); }
  roomy(root);

  // ---------- the planet's ground and sea ----------
  // Each face of the globe is split into tiles, finer near the camera: level 8 tiles have squares 51 m across. A tile is computed once on the
  // globe, then laid out on whichever chart is in use.
  const T = 24, W3 = T + 3, FULL = R * Math.PI / 2, tiles = new Map(), groundG = new THREE.Group(); scene.add(groundG); let shown = [], few = 1, stamp = 0;
  const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const landMat = lam({ vertexColors: true }, {
    vhead: 'attribute vec4 aux;attribute vec2 home;varying float vFarm;varying vec2 vG;varying vec2 vHome;', vmain: 'vFarm=aux.x;vG=aux.zw;vHome=home;',
    head: 'varying float vFarm;varying vec2 vG;varying vec2 vHome;', color: '\nif(max(abs(vHome.x),abs(vHome.y))<.985)discard;' + SOIL
  }), waterMat = seaMat(true);
  const EDGE = []; for (let k = 0; k <= T; k++) EDGE.push([k, 0], [k, T], [0, k], [T, k]); // skirts hide the seams between levels
  const V1 = (T + 1) * (T + 1), at1 = (i, j) => j * (T + 1) + i;
  function* makeTile(f, L, I, J) { // stops for breath after every row, so the work can be spread over many frames

    const n = 2 ** L, st = 1 / n / T, P = new Float64Array(W3 * W3 * 3), D = new Float64Array(W3 * W3 * 3), h = new Float32Array(W3 * W3), dry = new Float32Array(W3 * W3); let lo = 1e9, hi = -1e9;
    for (let j = 0; j < W3; j++, yield) for (let i = 0; i < W3; i++) { const k = j * W3 + i, p = World.onFace(f, I / n + (i - 1) * st, J / n + (j - 1) * st), y = World.land(p); h[k] = y; dry[k] = World.found.dry; for (let q = 0; q < 3; q++) { D[k * 3 + q] = p[q]; P[k * 3 + q] = p[q] * (R + y); } lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const N = V1 + EDGE.length, t = { f, L, I, J, lo, hi, n: N, dirs: new Float64Array(N * 3), nor3: new Float32Array(N * 3), hs: new Float32Array(N), chart: -1, used: 0, on: false };
    const col = new Float32Array(N * 3), aux = new Float32Array(N * 4), home = new Float32Array(N * 2).fill(9), cell = FULL / n / T, freq = Math.min(400, R / cell / 2), o = 65536, u0 = I / n * FULL % o, v0 = J / n * FULL % o;
    for (let j = 0; j <= T; j++, yield) for (let i = 0; i <= T; i++) {
      const k = (j + 1) * W3 + i + 1, m = at1(i, j), a = (k + 1) * 3, b = (k - 1) * 3, c = (k + W3) * 3, d = (k - W3) * 3, U1 = [P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]], V2 = [P[c] - P[d], P[c + 1] - P[d + 1], P[c + 2] - P[d + 2]];
      const N1 = [V2[1] * U1[2] - V2[2] * U1[1], V2[2] * U1[0] - V2[0] * U1[2], V2[0] * U1[1] - V2[1] * U1[0]], l = Math.hypot(...N1), p = [D[k * 3], D[k * 3 + 1], D[k * 3 + 2]], y = h[k], up = (N1[0] * p[0] + N1[1] * p[1] + N1[2] * p[2]) / l, sl = Math.sqrt(Math.max(1 - up * up, 0)) / Math.max(up, .05);
      t.dirs.set(p, m * 3); t.nor3.set(N1.map(v => v / l), m * 3); t.hs[m] = y; let fr = 0;
      if (y > -12) { World.found.dry = dry[k]; const g = World.f3(p, freq, 3) * 1.3, c3 = World.tint(p, y, sl, dry[k], g); for (let q = 0; q < 3; q++) col[m * 3 + q] = LIN[clamp(c3[q] | 0, 0, 255)]; if (L > 4 && y > 12) fr = World.farm(p, y, sl); }
      if (y < 2 && Math.abs(p[1]) > .9) fr = smooth(.955, .975, Math.abs(p[1]) + World.f3(p, 20, 3) * .04);
      aux.set([fr, clamp(-y / 30, 0, .99), u0 + i * cell, v0 + j * cell], m * 4);
      if (p[0] * p[0] + p[1] * p[1] < .05 && p[2] > 0) { const c = World.toChart(regions[0], p); home.set([c[0] / HALF, c[1] / HALF], m * 2); }
    }
    EDGE.forEach(([i, j], e) => { const m = at1(i, j), k = V1 + e; for (const [A, q] of [[t.dirs, 3], [t.nor3, 3], [col, 3], [aux, 4], [home, 2]]) for (let z = 0; z < q; z++) A[k * q + z] = A[m * q + z]; t.hs[k] = t.hs[m] - cell * .3; aux[k * 4 + 1] += 2; });
    yield; const land = [], sea = [], quad = (L, a, d, b, e) => L.push(a, d, b, e, b, d), wetTo = L > 5 ? 1.5 : 6;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = at1(i, j), b = a + 1, d = a + T + 1, e = d + 1, A = t.hs[a], B = t.hs[b], Dd = t.hs[d], E = t.hs[e]; if (Math.max(A, B, Dd, E) >= -1) quad(land, a, d, b, e); if (Math.min(A, B, Dd, E) < wetTo) quad(sea, a, d, b, e); }
    for (let k = 0; k < T; k++) for (let s = 0; s < 4; s++) { const a = V1 + k * 4 + s, b = a + 4, m = at1(...EDGE[k * 4 + s]), q = at1(...EDGE[k * 4 + 4 + s]), H2 = Math.max(t.hs[m], t.hs[q]); if (H2 >= -1) { quad(land, m, a, q, b); quad(land, q, b, m, a); } if (Math.min(t.hs[m], t.hs[q]) < wetTo) { quad(sea, m, a, q, b); quad(sea, q, b, m, a); } }
    yield; const g = new THREE.BufferGeometry(); t.pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3); t.nor = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    g.setAttribute('position', t.pos); g.setAttribute('normal', t.nor); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4)); g.setAttribute('home', new THREE.BufferAttribute(home, 2));
    t.o = new THREE.Group(); t.geo = [];
    const mesh = (ix, mat) => { if (!ix.length) return; const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(ix); const m = new THREE.Mesh(q, mat); m.frustumCulled = false; t.o.add(m); t.geo.push(q); return m; };
    const lm = mesh(land, landMat); if (lm) lm.receiveShadow = L > 6; mesh(sea, waterMat);
    t.c = World.onFace(f, (I + .5) / n, (J + .5) / n); t.size = FULL / n; if (L > 6 && hi > 6) yield* plant(t, h, dry);
    return t;
  }
  // Trees belong to level 8 squares, so they stay put when a tile is split
  function* plant(t, h, dry) {
    const n = 2 ** (8 - t.L), sets = [[], []];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      yield; const ci = t.I * n + a, cj = t.J * n + b, rnd = seeded((t.f * 70001 + ci * 263 + cj) % 99991 + 1);
      for (let q = few ? 110 : 190; q--;) {
        if (q % 30 === 29) yield;
        const u = rnd(), v = rnd(), pick = rnd(), s1 = rnd(), s2 = rnd(), x = (a + u) / n * T + 1, z = (b + v) / n * T + 1, i = x | 0, j = z | 0, k = j * W3 + i, fx = x - i, fz = z - j, A = h[k], B = h[k + 1], Cc = h[k + W3], E = h[k + W3 + 1], y = fx + fz <= 1 ? A + fx * (B - A) + fz * (Cc - A) : E + (1 - fx) * (Cc - E) + (1 - fz) * (B - E);
        if (y < 7 || y > 1000 || dry[k] > .72 || Math.max(Math.abs(B - A), Math.abs(Cc - A)) > FULL / 2 ** t.L / T * .6) continue; const p = World.onFace(t.f, (ci + u) / 256, (cj + v) / 256), w = 1.1 - Math.pow(Math.abs(p[1]), 2.6) * 1.25 - y / 2600; if (w < .22) continue;
        const wood = World.f3(p, 210, 2, 13); if (pick > smooth(-.16, .2, wood) * (1 - smooth(.35, .7, dry[k]) * .85) * (w < .42 ? .5 : 1) + (dry[k] < .2 ? .5 : .03)) continue;
        if (World.farm(p, y, 0) > .4) continue; let bad = false; for (const g of regions) if (p[0] * g.c[0] + p[1] * g.c[1] + p[2] * g.c[2] > .9996) { const c = World.toChart(g, p); if (g === regions[0] ? Math.max(Math.abs(c[0]), Math.abs(c[1])) < HALF : World.fields.some(f => f.c === g.chart && fieldDist(f, c[0], c[1]) < 80)) bad = true; } if (bad) continue;
        sets[w < .62 || y > 260 ? 0 : 1].push([p, y, .7 + s1 * .8, s2 * 6.28, .72 + s1 * .4]);
      }
    }
    t.trees = sets.flatMap((l, k) => { if (!l.length) return []; const m = new THREE.InstancedMesh(k ? leaf : pine, treeMat, l.length); m.frustumCulled = false; m.castShadow = false; const c = new THREE.Color(); l.forEach((e, i) => m.setColorAt(i, c.setRGB(e[4], e[4], e[4] * .9))); t.o.add(m); return [{ m, l }]; });
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function layTile(t) { // on to the chart in use
    const C = charts[World.chart], { c, e, n } = C, o = World.toChart(C, t.c), p = t.pos.array, q = t.nor.array, d = t.dirs, N = t.nor3; t.x = o[0]; t.z = o[1]; t.chart = World.chart; t.o.position.set(o[0], 0, o[1]);
    for (let i = 0, k = 0; i < t.n; i++, k += 3) {
      const a = d[k], b = d[k + 1], g = d[k + 2], x = a * e[0] + b * e[1] + g * e[2], y = a * n[0] + b * n[1] + g * n[2], m = a * c[0] + b * c[1] + g * c[2], l = Math.sqrt(x * x + y * y), f = l > 1e-9 ? Math.atan2(l, m) / l * R : R;
      p[k] = x * f - o[0]; p[k + 1] = t.hs[i]; p[k + 2] = -y * f - o[1];
      const A = N[k], B = N[k + 1], G = N[k + 2], up = A * a + B * b + G * g, w = (A * c[0] + B * c[1] + G * c[2] - up * m) / (1 + m), X = A - a * up - (a + c[0]) * w, Y1 = B - b * up - (b + c[1]) * w, Z = G - g * up - (g + c[2]) * w;
      q[k] = X * e[0] + Y1 * e[1] + Z * e[2]; q[k + 1] = up; q[k + 2] = -(X * n[0] + Y1 * n[1] + Z * n[2]);
    }
    t.pos.needsUpdate = t.nor.needsUpdate = true;
    for (const { m, l } of t.trees || []) { l.forEach(([p, y, s, a], i) => { const w = World.toChart(C, p); m.setMatrixAt(i, m4.compose(v4.set(w[0] - o[0], y - .6, w[1] - o[1]), q4.setFromAxisAngle(UP, a), s4.set(s, s * 1.05, s))); }); m.instanceMatrix.needsUpdate = true; }
  }
  const keyOf = (f, L, i, j) => ((f * 16 + L) * 1024 + i) * 1024 + j, middles = new Map();
  const mid = (f, L, i, j, k) => { let c = middles.get(k); if (!c) { if (middles.size > 30000) middles.clear(); middles.set(k, c = World.onFace(f, (i + .5) / 2 ** L, (j + .5) / 2 ** L)); } return c; };
  // Carry on making the missing tiles, one row at a time, for `ms` milliseconds. Returns how many are left
  let wanted = [], job = null;
  function work(ms) {
    const end = performance.now() + ms;
    while (job || wanted.length) {
      if (!job) { const q = wanted.shift(); if (tiles.has(q.k)) continue; job = { q, run: makeTile(q.f, q.L, q.i, q.j) }; }
      const o = job.run.next(); if (o.done) { o.value.used = stamp; tiles.set(job.q.k, o.value); job = null; } if (performance.now() > end) break;
    }
    return wanted.length + (job ? 1 : 0);
  }
  // Choose the tiles to show from a height, and make up to `ms` milliseconds' worth of the missing ones. Returns how many are still missing.
  function roam(eye, ms) {
    const e0 = World.toGlobe(charts[World.chart], eye.x, eye.z), h = Math.max(eye.y, 2), E = e0.map(v => v * (R + h)), reach = Math.min(FLAT + Math.sqrt(2 * R * h) + 24000, 170000), pick = [], miss = []; stamp++;
    const look = (f, L, i, j) => { const k = keyOf(f, L, i, j), c = mid(f, L, i, j, k), S = FULL / 2 ** L, d = Math.hypot(c[0] * R - E[0], c[1] * R - E[1], c[2] * R - E[2]); return { f, L, i, j, k, d: d - S * .72, S }; };
    const visit = q => {
      const t = tiles.get(q.k); if (t) t.used = stamp; else if (q.L > 1) miss.push(q);
      if (q.L < 8 && (q.d < q.S * 1.25 || q.L < 2)) {
        const kids = []; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = look(q.f, q.L + 1, q.i * 2 + a, q.j * 2 + b); if (c.d < reach) kids.push(c); }
        if (q.L < 2 || !t || kids.every(c => tiles.has(c.k))) return kids.forEach(visit); for (const c of kids) if (!tiles.has(c.k)) miss.push(c); else tiles.get(c.k).used = stamp;
      }
      if (t) pick.push(t);
    };
    for (let f = 0; f < 6; f++) visit(look(f, 0, 0, 0));
    wanted = miss.sort((a, b) => a.L - b.L || a.d - b.d); const left = work(ms);
    for (const t of shown) t.on = false; for (const t of pick) { t.on = true; if (t.chart !== World.chart) layTile(t); if (!t.o.parent) groundG.add(t.o); }
    for (const t of shown) if (!t.on) groundG.remove(t.o); shown = pick;
    if (tiles.size > 620) for (const [k, t] of [...tiles].filter(([, t]) => !t.on && t.used < stamp - 5).sort((a, b) => a[1].used - b[1].used).slice(0, 160)) { t.geo.forEach(g => g.dispose()); (t.trees || []).forEach(q => q.m.dispose()); tiles.delete(k); }
    // Regions near enough to see
    for (const g of regions) { const d = Math.acos(clamp(e0[0] * g.c[0] + e0[1] * g.c[1] + e0[2] * g.c[2], -1, 1)) * R; g.far = d; if (!g.group) { if (d < 42000) { build(g); break; } } else { g.group.visible = d < reach + 14000 && (d < 70000 || !g.chart); const loose = d > 16000; if (loose !== g.loose) { g.loose = loose; g.group.traverse(m => { if (m.isMesh) m.frustumCulled = !loose; }); } } }
    return left;
  }
  function arrive(p) { const eye = { x: p[0], y: p[1] + 5, z: p[2] }, t0 = performance.now(); for (const g of regions) if (g.group) seat(g); let n = 0; while (roam(eye, 60) && performance.now() - t0 < 900 && n++ < 60); cloudT = 0; }
  function rebase(A, B) { // the game has moved to another chart
    for (const g of regions) if (g.group) seat(g); if (shown.length) for (const t of shown) layTile(t);
    for (const p of parts) if (p.life > 0) { const o = { p: [p.x, p.y, p.z], v: [p.vx, p.vy, p.vz] }; World.carry(o, A, B); [p.x, p.y, p.z] = o.p;[p.vx, p.vy, p.vz] = o.v; } cloud.turn(A, B); cloudT = 0;
  }
  const fr = new THREE.Frustum(), ball = new THREE.Sphere();
  function cull(cam) { fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const t of shown) { ball.center.set(t.x, (Math.max(t.lo, -20) + t.hi) / 2, t.z); bend(ball.center, cam.position); ball.radius = t.size * .76 + (t.hi - Math.max(t.lo, -20)) / 2 + 60; t.o.visible = fr.intersectsSphere(ball); } }

  // ---------- clouds ----------
  const cloud = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const r = Math.hypot(x - 63.5, y - 63.5) / 64, n = fbm(x / 22, y / 22, 4);
      im.data.set([255, 255, 255, clamp((1 - r) * 1.5 + n * 1.1 * (1 - r * .5) - .12, 0, 1) * smooth(1, .75, r) * 255], (y * 128 + x) * 4);
    }
    g.putImageData(im, 0, 0);
    const list = [], groups = [], WIDE = 44000; // clouds travel with you: a group that falls behind comes back ahead, faded out in between
    for (let i = 0; i < 112; i++) {
      const c = { p: [(rnd() - .5) * WIDE, 0, (rnd() - .5) * WIDE] }, y = 1150 + rnd() * 500, big = .7 + rnd() * .9, n = 7 + rnd() * 6 | 0; groups.push(c);
      for (let k = 0; k < n; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 430 * big, s = (420 - d * .45 / big) * big * (.75 + rnd() * .4); list.push({ c, v: [Math.cos(a) * d, 0, Math.sin(a) * d * .7], y: y + s * .18 + rnd() * 50, s, base: y, d: 0 }); }
    }
    const q = new THREE.InstancedBufferGeometry(); q.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1);
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    const a = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1);
    q.setAttribute('puff', a); q.setAttribute('base', b); q.instanceCount = list.length;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...U, map: { value: new THREE.CanvasTexture(c) } },
      vertexShader: BEND + `attribute vec4 puff;attribute float base;varying vec2 u;varying vec3 w;varying float t,fade;
        void main(){u=position.xy*.5+.5;float r=puff.x*.7;vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy;u=q*.5+.5;
        vec4 p=viewMatrix*vec4(puff.xyz+bendBy(puff.xyz),1.);float far=distance(puff.xz,cameraPosition.xz);p.xy+=position.xy*vec2(1.,.62)*puff.w;w=(vec4(p.xyz-viewMatrix[3].xyz,0.)*viewMatrix).xyz;float drop=bendBy(puff.xyz).y;
        t=clamp((w.y-drop-base+60.)/330.,0.,1.);fade=smoothstep(60.,420.,-p.z)*(1.-smoothstep(16500.,21500.,far));gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform sampler2D map;varying vec2 u;varying vec3 w;varying float t,fade;${HAZE}
        void main(){float a=texture2D(map,u).a*fade;if(a<.01)discard;
        vec3 v=normalize(w-cameraPosition);float s=pow(max(dot(v,sunDir),0.),6.);
        vec3 lit=cSun*mix(.9,.55,night)+cTop*.35,dark=(cHor*.55+cTop*.35);
        vec3 c=mix(dark,lit,smoothstep(0.,.85,t))+cGlow*s*.5*disc;
        gl_FragColor=vec4(addHaze(c,w),a*.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
    }));
    m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
    const sort = cam => { // far puffs first
      for (const g of groups) for (const [k, v] of [[0, cam.x], [2, cam.z]]) g.p[k] = v + ((g.p[k] - v + WIDE * 1.5) % WIDE + WIDE) % WIDE - WIDE / 2;
      for (const p of list) { p.x = p.c.p[0] + p.v[0]; p.z = p.c.p[2] + p.v[2]; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; }
      list.sort((p, r) => r.d - p.d);
      list.forEach((p, i) => { a.array.set([p.x, p.y, p.z, p.s], i * 4); b.array[i] = p.base; });
      a.needsUpdate = b.needsUpdate = true;
    };
    sort.turn = (A, B) => { for (const g of groups) g.t = World.carry(g, A, B); for (const p of list) World.spin(p.v, p.c.t); }; return sort;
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
  const dress = o => o.traverse(m => { if (env && m.material?.isMeshStandardMaterial && m.material.envMap !== env.texture) { if (!m.material.envMap) m.material.needsUpdate = true; m.material.envMap = env.texture; m.material.envMapIntensity = .8; } });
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

  // ---------- course rings ----------
  const ringG = new THREE.TorusGeometry(42, 2.2, 10, 64), rings = [];
  function setRings(list, size = 1) {
    rings.splice(0).forEach(r => scene.remove(r));
    for (const r of list) { const m = new THREE.Mesh(ringG, hazed(new THREE.MeshBasicMaterial({ color: '#ffffff' }))); m.position.set(r.x, r.y, r.z); m.rotation.y = r.ry; m.scale.setScalar(r.size || size); scene.add(m); rings.push(m); }
  }

  // ---------- time of day ----------
  // How it looks with the sun this many degrees up. In between, the looks blend
  const LOOKS = [
    [32, { top: '#1f6fc0', hor: '#b5d9ec', glow: '#fff3d6', sun: '#fff4df', power: 3.1, hemi: .95, sky: '#a9d2f2', ground: '#7a7550', exp: .92, night: 0 }],
    [9, { top: '#35629a', hor: '#f0b184', glow: '#ff8a3c', sun: '#ffb469', power: 3.4, hemi: .75, sky: '#b9b8d8', ground: '#7a5a48', exp: .95, night: 0 }],
    [1, { top: '#2a4678', hor: '#d98560', glow: '#ff6a2c', sun: '#ff8a48', power: 2.4, hemi: .85, sky: '#8f8fc0', ground: '#5c463f', exp: 1, night: .2 }],
    [-5, { top: '#121f45', hor: '#5d4c69', glow: '#7a4652', sun: '#7a7fa8', power: .55, hemi: .95, sky: '#5a659c', ground: '#34333f', exp: 1.12, night: .7 }],
    [-12, { top: '#050b1f', hor: '#16284a', glow: '#33507c', sun: '#9fbbe8', power: .55, hemi: .3, sky: '#3d5a92', ground: '#141a26', exp: 1.25, night: 1 }]
  ].map(([el, L]) => [el, Object.fromEntries(Object.entries(L).map(([k, v]) => [k, typeof v === 'string' ? C(v) : v]))]);
  // Where the sun stands when a flight begins: [degrees up, compass direction]. Midnight is a full moon, opposite the sun
  const START = { day: [48, 215], golden: [9, 262], night: [-34, 320] }, DAY = 6 * 3600; // the planet turns once in this many seconds
  let renderer, begins = 'day', solar = null, drawn = 1e9, pm = null; // solar: which way the sun is, seen from the planet, whose axis is y
  function setLook(name) { begins = name; solar = null; }
  function turn(dt) { if (!solar) return; const a = Math.PI * 2 * dt / DAY, c = Math.cos(a), s = Math.sin(a), [x, y, z] = solar; solar = [x * c - z * s, y, x * s + z * c]; }
  const unit = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function sunlight(p, cam) { // the light for this place on the planet
    const g = (x, z) => World.toGlobe(World.charts[World.chart], x, z), u = g(p.x, p.z), a = g(p.x + 100, p.z), e = unit(a.map((v, i) => v - u[i])), b = g(p.x, p.z + 100).map((v, i) => v - u[i]), k = dot(b, e), s = unit(b.map((v, i) => v - k * e[i])); // up, east and south on the chart
    if (!solar) { const [el, az] = START[begins].map(v => v * Math.PI / 180), n = World.north(p.x, p.z), x = Math.sin(az + n) * Math.cos(el), z = -Math.cos(az + n) * Math.cos(el); solar = u.map((v, i) => v * Math.sin(el) + e[i] * x + s[i] * z); drawn = 1e9; }
    const S = U.sol.value.set(dot(solar, e), dot(solar, u), dot(solar, s)), lift = Math.sqrt(2 * Math.max(cam.y, 0) / R); // from high up you see over the edge, so the sun sets later
    let el = Math.asin(Math.max(-1, Math.min(1, S.y))) * 57.3; if (el < 9) el = Math.min(9, el + lift * 57.3);
    if (el > -5) el += Math.max(0, 32 - el) * U.space.value * Math.min(1, (el + 5) / 14); // in space there is no red air between you and the sun
    U.lit.value = .07 + .93 * smooth(-.16, .1, S.y + lift);
    const moon = el < -5.4; if (moon) U.sunDir.value.copy(S).negate(); else U.sunDir.value.copy(S); U.disc.value = moon ? smooth(-5.6, -11, el) : smooth(-5.2, -1, el);
    let i = 0; while (i < LOOKS.length - 2 && el < LOOKS[i + 1][0]) i++; const [A, L] = LOOKS[i], [B, M] = LOOKS[i + 1], w = Math.max(0, Math.min(1, (A - el) / (A - B))), mix = q => L[q] + (M[q] - L[q]) * w, hue = (c, q) => c.copy(L[q]).lerp(M[q], w);
    hue(U.cTop.value, 'top'); hue(U.cHor.value, 'hor'); hue(U.cGlow.value, 'glow'); hue(U.cSun.value, 'sun'); U.night.value = mix('night');
    sun.color.copy(U.cSun.value); sun.intensity = mix('power') * (moon ? smooth(-5.6, -11, el) : smooth(-4, 1, el)); hemi.intensity = mix('hemi') * 1.6; hue(hemi.color, 'sky'); hue(hemi.groundColor, 'ground'); renderer.toneMappingExposure = mix('exp');
    if (Math.abs(el - drawn) > (el > 30 && drawn > 30 ? 25 : 2.5)) { // what shiny surfaces reflect: drawn again only when the light has changed
      drawn = el; const was = [U.dip.value, U.high.value, U.space.value]; U.dip.value = U.high.value = U.space.value = 0;
      const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(sky.geometry, skyMat)); pm ||= new THREE.PMREMGenerator(renderer); const old = env; env = pm.fromScene(s2, 0, .1, 200); dress(scene); old?.dispose(); [U.dip.value, U.high.value, U.space.value] = was;
    }
  }

  function init(canvas, small) {
    few = small ? 1 : 0; renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = small ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 4000 }); sun.shadow.bias = -.00004; sun.shadow.normalBias = .06;
    return renderer;
  }

  let cloudT = 0, tick = 0;
  // Pose the aircraft from the flight state and refresh anything that follows the camera.
  function update(s, cam, dt, wind, cockpit, hud) {
    U.time.value += dt;
    plane.visible = !s.crashed || s.crashed === 'hard';
    plane.position.set(...s.p); plane.quaternion.set(...s.q);
    model.pose(s, dt, U.time.value, cockpit, hud);
    sky.position.copy(cam.position); const y = Math.max(cam.position.y, 1), D = FLAT + Math.sqrt(2 * R * y); U.dip.value = Math.max(Math.atan((y + (D - FLAT) ** 2 / (2 * R)) / D) - .01, 0); U.high.value = smooth(6000, 26000, y); U.space.value = smooth(27000, 56000, y); U.haze.value = 1 / (15000 + Math.min(y, 14000) * 5 + U.space.value * 160000);
    const pace = few ? 1.6 : 2.5; if (tick++ % 6 === 0) { roam(cam.position, pace * .5); for (const o of farTrees) { const d = Math.hypot(o.m.boundingSphere.center.x + root.position.x - cam.position.x, o.m.boundingSphere.center.z + root.position.z - cam.position.z), near = !World.chart && d < 4600; o.m.geometry = near ? o.near : o.far; o.m.castShadow = near && d < 2600; } } else work(pace); cam.updateMatrixWorld(); cull(cam);
    sunlight(plane.position, cam.position); sun.target.position.copy(plane.position); sun.position.copy(plane.position).addScaledVector(U.sunDir.value, 400);
    const g = regions[World.chart], { socks, papis, lampGeo } = g?.group ? g : regions[0], near = !!g?.group;
    for (const c of (near ? g : regions[0]).turning || []) c.rotation.y = U.time.value * c.userData.rate;
    for (const c of socks) { c.rotation.y = Math.atan2(wind[0], wind[2]); c.rotation.x = wind[0] || wind[2] ? .12 + Math.sin(U.time.value * 5) * .05 : 1.3; }
    if ((cloudT -= dt) < 0) { cloudT = 1.2; cloud(cam.position); }
    const col = lampGeo.attributes.color; // glide-path lights: white when you are above that lamp's angle, red below
    if (near) for (const l of papis) { const d = Math.hypot(cam.position.x - l.x, cam.position.z - l.z), w = Math.atan2(cam.position.y - l.y, d) * 57.3 > l.a; col.setXYZ(l.i, 1, w ? 1 : .05, w ? .92 : .02); }
    col.needsUpdate = true;
    stepParts(dt);
  }
  function resize(h, px) { lampPx.value = px; pMat.uniforms.h.value = h * px; }
  return { scene, plane, setCraft, setFoe, poseFoe, others, tracers, init, setLook, turn, update, resize, puff, setRings, rings, U, bend, arrive, rebase, stats: () => ({ tiles: tiles.size, shown: shown.length }) };
})();

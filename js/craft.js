// The hangar: how each aircraft flies, sounds and is flown. SI units; angles in radians.
//  M mass, S wing area, B span, C chord, I inertia (pitch, yaw, roll), aS stall angle, h height of the centre of mass when parked
//  lift [at zero angle, per radian, full flaps], drag [clean, induced, full flaps, gear, airbrake], push(power 0-1, airspeed) thrust in newtons
//  pitch [offset, stability, damping, elevator], roll [damping, aileron], yaw [stability, damping, rudder]
//  top: the most lift its wing can make (F-22: vortex lift and vectored thrust keep it flying at angles that stall the others)
//  stop: reverse thrust or drag chute, metres per second squared, with spoilers, while braking on the ground
//  hand: what assisted handling allows. vr lift-off, vref landing, cruise and vGear in m/s. dial: speed scale in knots
//  ceil: service ceiling in metres. thin: how fast the engines fade as the air thins, set so that at the ceiling full power climbs just 100 feet a minute (the F-22 and SR-71 keep more, or the climb would take half an hour). mach: top Mach number
//  gmax: the hardest pull the airframe allows in Direct handling
//  damper: in Direct handling a computer steadies it, as the real one had; the number is its quickest roll in radians per second
//  loops: with Direct handling a full pull at speed stops short of the stall
//  run: the shortest runway it can use, in metres
//  glider: no engines. The throttle works the speed brake instead, and the flight computer keeps it flying in air too thin for its wings.
//  hot: how much further it may hold its nose up at many times the speed of sound, in radians. rates: roll, pull and push rates in Direct handling
//  floats: where the hull or floats meet the water, wl: height of the centre of mass when afloat, both for seaplanes
const Craft = (() => {
  const legs = (M, x, y, zm, zn, main = .87) => { // springs that settle about 10 cm under the aircraft's own weight
    const leg = (p, share, nose) => { const m = M * share, k = m * 9.81 / .1; return { p, k, c: 1.1 * Math.sqrt(k * m), nose }; };
    return [leg([-x, y, zm], main / 2), leg([x, y, zm], main / 2), leg([0, y, zn], 1 - main, 1)];
  };
  // Points along the bottom of the floats. Each carries its share of the weight at `draft` metres deep; the step, near the middle, also
  // skims at speed and lifts the bow and stern clear.
  const wet = (M, draft, list) => list.map(([p, share, step]) => { const k = M * 9.81 * share / draft; return { p, k, c: .9 * Math.sqrt(k * M * share), step }; });
  const bi = legs(720, .85, -1.25, -.62, 3.35, .84); bi[2].p[1] = -.42; bi[2].nose = -1;
  return {
    trainer: {
      name: 'Trainer', about: 'Trainer: gentle and forgiving. Start here.',
      ceil: 4267, thin: 2.679, M: 1100, S: 16.2, B: 11, C: 1.5, I: [1900, 2700, 1350], aS: .27, h: 1.25, base: 1.9, side: .55,
      lift: [.28, 4.7, .75], drag: [.031, .055, .05, 0, 0], push: (r, V) => r * Math.min(3900, 135000 / Math.max(V, 1)), spool: 1.8,
      pitch: [.035, .9, 13, .34], roll: [.47, .075], yaw: [.07, .11, .035],
      wheels: [{ p: [-1.3, -1.3, .28], k: 45000, c: 5200 }, { p: [1.3, -1.3, .28], k: 45000, c: 5200 }, { p: [0, -1.3, -1.6], k: 24000, c: 2800, nose: 1 }],
      hull: [[-5.4, 1.1, 0], [5.4, 1.1, 0], [0, -.35, -2.7], [0, -.65, 0], [0, 1.3, 0], [0, 1.7, 4.8]], tail: [0, -.05, 4.5],
      hand: { bank: .9, p: 1.1, q: .42, up: .42, al: .19, slow: 31 },
      vr: 28, vref: 33, cruise: 54, level: 60, down: 45, air: .7, cam: 13, gate: 1, loop: 1, eye: [0, .88, .05], snd: 'prop', pitchHz: 1,
      dial: { max: 160, step: 10, lab: [40, 80, 120], white: [43, 95], green: [52, 125], amber: [125, 150], red: [150, 160] }
    },
    biplane: {
      name: 'Stunt biplane', about: 'Stunt biplane: rolls in a blink and loves loops. Best with Direct handling. It has no flaps.',
      loops: 1, ceil: 6096, thin: 2.076, M: 720, S: 12.4, B: 6.4, C: 1.1, I: [1000, 1300, 460], aS: .29, h: 1.13, base: -3.9, side: .6, sit: .19, sched: 1,
      lift: [.12, 4.3, 0], drag: [.046, .085, 0, 0, 0], push: (r, V) => r * Math.min(4600, 158000 / Math.max(V, 1)), spool: 2.4,
      pitch: [.02, .75, 11, .4], roll: [.4, .1], yaw: [.08, .13, .06],
      wheels: bi, hull: [[-3.1, .95, -.4], [3.1, .95, -.4], [0, -.2, -2.3], [0, -.5, -.5], [0, 1.1, -.4], [0, 1.1, 3.6]], tail: [0, -.5, 3.4],
      hand: { bank: 1.1, p: 2.4, q: .7, up: .6, al: .2, slow: 33 },
      vr: 30, vref: 36, cruise: 62, level: 60, down: 40, air: .7, cam: 9.5, gate: 1, loop: 1, eye: [0, .72, .75], snd: 'prop', pitchHz: 1.15,
      dial: { max: 200, step: 10, lab: [50, 100, 150], green: [56, 150], amber: [150, 185], red: [185, 200] }
    },
    seaplane: {
      name: 'Floatplane', about: 'Floatplane: lands on water or on a runway. Put the small wheels down for a runway, and up for water.',
      ceil: 4572, thin: 2.500, M: 1250, S: 17.6, B: 11, C: 1.6, I: [2300, 3200, 1650], aS: .28, h: 1.9, wl: 1.36, base: 2.3, side: .6, sched: 1,
      lift: [.28, 4.7, .75], drag: [.037, .055, .05, .004, 0], push: (r, V) => r * Math.min(5000, 168000 / Math.max(V, 1)), spool: 1.8,
      pitch: [.035, .9, 13, .36], roll: [.47, .08], yaw: [.08, .12, .04],
      wheels: legs(1250, 1.35, -2, .3, -2, .87), hull: [[-5.4, 1.1, 0], [5.4, 1.1, 0], [0, -.35, -2.7], [0, -.65, 0], [0, 1.3, 0], [0, 1.7, 4.8]], tail: [0, -.05, 4.5],
      floats: wet(1250, .36, [[[-1.35, -1.72, -2.1], .14], [[1.35, -1.72, -2.1], .14], [[-1.35, -1.72, .3], .2, 1], [[1.35, -1.72, .3], .2, 1], [[-1.35, -1.66, 2.2], .16], [[1.35, -1.66, 2.2], .16]]),
      hand: { bank: .9, p: 1.1, q: .42, up: .42, al: .19, slow: 31 },
      vr: 28, vref: 33, cruise: 54, level: 58, down: 45, air: .7, cam: 14, gate: 1, loop: 1, eye: [0, .88, .05], snd: 'prop', pitchHz: .95,
      dial: { max: 160, step: 10, lab: [40, 80, 120], white: [43, 95], green: [52, 125], amber: [125, 150], red: [150, 160] }
    },
    boat: {
      name: 'Flying boat', about: 'Flying boat: a big twin whose belly is a boat. It lands on water or on a runway, its wheels folding away for the water.',
      ceil: 6096, thin: 2.502, M: 15000, S: 96, B: 28.6, C: 3.4, I: [330000, 560000, 290000], aS: .28, h: 2.75, wl: 1.35, base: 7.6, side: .6, sched: 1,
      lift: [.32, 5, .7], drag: [.034, .036, .08, .012, .05], push: (r, V) => r * Math.min(98000, 3.5e6 / Math.max(V, 1)), spool: 1.4, stop: 1.6, takeoffFlap: 1,
      pitch: [.045, 1.1, 22, .5], roll: [.5, .09], yaw: [.09, .16, .06],
      wheels: legs(15000, 2, -2.85, .8, -6.8, .89), hull: [[-14, 1.9, 0], [14, 1.9, 0], [0, .1, -9], [0, 2.2, 0], [0, 5.4, 9.4]], tail: [0, .1, 8.6],
      floats: wet(15000, .75, [[[-.75, -2.1, -5.4], .15], [[.75, -2.1, -5.4], .15], [[-.85, -2.1, .7], .21, 1], [[.85, -2.1, .7], .21, 1], [[-.5, -1.9, 5.6], .14], [[.5, -1.9, 5.6], .14], [[-11.2, -1.1, 0], .06], [[11.2, -1.1, 0], .06]]),
      hand: { bank: .8, p: .75, q: .3, up: .34, al: .19, slow: 40 },
      vr: 41, vref: 46, cruise: 82, level: 58, down: 38, air: .62, cam: 31, gate: 1.5, loop: 1.7, eye: [0, 1.15, -6.7], snd: 'turbo', pitchHz: 1.1,
      dial: { max: 260, step: 20, lab: [60, 120, 180], white: [66, 130], green: [82, 200], amber: [200, 235], red: [235, 260] }
    },
    airliner: {
      name: 'Island airliner', about: 'Island airliner: 16 tonnes and two turboprops. Heavy and slow to turn, so plan ahead.',
      ceil: 7620, thin: 1.761, M: 16000, S: 56, B: 26, C: 2.3, I: [420000, 640000, 260000], aS: .28, h: 2.36, base: 9, side: .6, sched: 1,
      lift: [.32, 5.2, .72], drag: [.027, .032, .085, .018, .05], push: (r, V) => r * Math.min(105000, 3.9e6 / Math.max(V, 1)), spool: 1.3, stop: 2.2, takeoffFlap: 1,
      pitch: [.045, 1.2, 24, .5], roll: [.5, .085], yaw: [.09, .16, .06],
      wheels: legs(16000, 2.1, -2.46, .7, -8.3, .9), hull: [[-13, 1.7, 0], [13, 1.7, 0], [0, -.4, -10.6], [0, -1.35, 0], [0, 1.6, 0], [0, 5, 11]], tail: [0, -.5, 9.5],
      hand: { bank: .8, p: .7, q: .27, up: .32, al: .19, slow: 50 },
      vr: 52, vref: 57, cruise: 95, level: 55, down: 35, air: .6, vGear: 80, cam: 32, gate: 1.5, loop: 1.9, eye: [0, .95, -9.3], snd: 'turbo', pitchHz: 1.5,
      dial: { max: 320, step: 20, lab: [80, 160, 240], white: [80, 150], green: [100, 250], amber: [250, 290], red: [290, 320] }
    },
    jumbo: {
      name: 'Jumbo jet', about: 'Jumbo jet: 250 tonnes, four engines and an upstairs. Made for crossing oceans. It needs a long runway and plenty of room to turn.',
      ceil: 13746, thin: .993, M: 250000, S: 511, B: 60, C: 8.3, I: [3.3e7, 5e7, 1.9e7], aS: .28, h: 6.4, base: 25, side: .6, sched: 1, jet: 1, run: 2600,
      lift: [.3, 5.2, .95], drag: [.019, .042, .07, .017, .06], wave: .06, push: (r, V) => r * 1.02e6 * (1 - Math.min(V, 340) / 850), taxi: 60000, spool: .55, stop: 2.6, takeoffFlap: 1,
      pitch: [.045, 1.2, 24, .55], roll: [.48, .075], yaw: [.1, .18, .06],
      wheels: legs(250000, 5.6, -6.5, 1.6, -23.4, .93), hull: [[-29.5, 2.2, 13], [29.5, 2.2, 13], [0, -1, -33], [0, -3.2, 0], [0, 5, -20], [0, 3, 20], [0, 14, 33], [-11, -4, -3], [11, -4, -3]], tail: [0, -.6, 29],
      hand: { bank: .62, p: .38, q: .16, up: .27, al: .2, slow: 68 },
      vr: 77, vref: 77, cruise: 170, level: 48, down: 26, air: .58, vGear: 108, cam: 88, gate: 3.4, loop: 4, eye: [0, 5.3, -30.4], snd: 'fan', pitchHz: 1, engines: 4,
      dial: { max: 700, step: 50, lab: [100, 300, 500], white: [125, 230], green: [150, 560], amber: [560, 640], red: [640, 700], climb: 6 }
    },
    superjumbo: {
      name: 'Super jumbo', about: 'Super jumbo: two full decks and 400 tonnes, the biggest airliner here. Calm and stately. Start every turn early.',
      ceil: 13137, thin: 1.065, M: 400000, S: 845, B: 79.8, C: 11.5, I: [7.4e7, 1.2e8, 5e7], aS: .28, h: 7.4, base: 28, side: .6, sched: 1, jet: 1, run: 2600,
      lift: [.3, 5.2, .95], drag: [.018, .04, .07, .016, .06], wave: .06, push: (r, V) => r * 1.55e6 * (1 - Math.min(V, 340) / 850), taxi: 90000, spool: .5, stop: 2.6, takeoffFlap: 1,
      pitch: [.045, 1.2, 24, .55], roll: [.48, .07], yaw: [.1, .18, .06],
      wheels: legs(400000, 6.4, -7.5, 1.8, -26.6, .93), hull: [[-39.3, 3.4, 15], [39.3, 3.4, 15], [0, -1, -34], [0, -3.8, 0], [0, 4.8, 0], [0, 17, 35], [-14, -4.8, -3], [14, -4.8, -3], [-26, -3.4, 4], [26, -3.4, 4]], tail: [0, -.4, 31],
      hand: { bank: .58, p: .32, q: .14, up: .25, al: .2, slow: 68 },
      vr: 77, vref: 76, cruise: 165, level: 48, down: 26, air: .58, vGear: 108, cam: 104, gate: 3.8, loop: 4.3, eye: [0, 1.6, -33.6], snd: 'fan', pitchHz: .85, engines: 4,
      dial: { max: 700, step: 50, lab: [100, 300, 500], white: [125, 230], green: [150, 560], amber: [560, 640], red: [640, 700], climb: 6 }
    },
    f22: {
      name: 'F-22 Raptor', about: 'F-22 Raptor: enormous power, and almost impossible to stall. Above 90 throttle lights the afterburners. Hold Brake for the airbrake, or with full stick in Direct to swing the nose right round.',
      ceil: 19812, thin: .72, mach: 2.25, ram: 1.9, limit: 420, M: 22000, S: 78, B: 13.6, C: 5.7, I: [240000, 290000, 42000], aS: .8, top: 2.3, h: 2.05, base: 6.1, side: .5, sched: 1, fbw: 1, jet: 1,
      lift: [.05, 3.3, .32], drag: [.018, .07, .092, .046, .09], wave: .038,
      push: (r, V) => r < .9 ? 200000 * Math.pow(r / .9, 1.8) : 200000 + (112000 + 90000 * Math.max(0, 1 - V / 260)) * (r - .9) / .1, taxi: 38000, spool: 1.5, vector: 2.2, stop: 5, takeoffFlap: 0,
      pitch: [.005, .22, 5, .24], roll: [.3, .05], yaw: [.12, .3, .05],
      wheels: legs(22000, 1.62, -2.15, 1.1, -5, .88), hull: [[-6.7, .05, 2.8], [6.7, .05, 2.8], [0, -.2, -9.1], [0, -.95, 0], [0, 1, 0], [-3, 2.9, 5.6], [3, 2.9, 5.6]], tail: [0, -.75, 7.6],
      hand: { bank: 1.3, p: 3, q: .75, up: 1, al: .55, slow: 48 },
      vr: 66, vref: 68, cruise: 150, level: 35, down: 25, air: .45, fight: .8, vGear: 118, foeBank: 1.22, cam: 22, gate: 1.5, loop: 2.2, eye: [0, 1.06, -5.1], snd: 'jet', pitchHz: 1,
      dial: { max: 900, step: 50, lab: [200, 400, 600, 800], white: [110, 230], green: [130, 780], amber: [780, 850], red: [850, 900], climb: 30 }
    },
    sr71: {
      name: 'SR-71 Blackbird', about: 'SR-71 Blackbird: the fastest jet ever to serve. Climb above 70,000 feet with the afterburners lit (throttle above 90) and it cruises at Mach 3. It turns very wide and needs a long runway.',
      ceil: 25908, thin: .4, mach: 3.35, ram: .8, gmax: 3.5, damper: 1.2, limit: 300, M: 52000, S: 167, B: 16.9, C: 11, I: [2.9e6, 3.3e6, 530000], aS: .42, h: 2.7, base: 11.5, side: .5, sched: 1, jet: 1, run: 2600,
      lift: [.02, 3.3, 0], drag: [.012, .19, 0, .022, .06], wave: .014,
      push: (r, V) => r < .9 ? 200000 * Math.pow(r / .9, 1.8) : 200000 + 285000 * (r - .9) / .1, taxi: 60000, spool: 1.1, stop: 4.5, takeoffFlap: 0,
      pitch: [.012, .35, 7, .3], roll: [.3, .045], yaw: [.1, .28, .05],
      wheels: legs(52000, 2.54, -2.8, 1.5, -10, .9), hull: [[-8.4, 0, 6.5], [8.4, 0, 6.5], [0, 0, -20], [0, -.9, 0], [0, 1, -14], [-4.7, -1.1, 3], [4.7, -1.1, 3], [-4, 3.4, 6.8], [4, 3.4, 6.8]], tail: [0, -.45, 9],
      hand: { bank: .85, p: .8, q: .22, up: .5, al: .27, slow: 82 },
      vr: 105, vref: 95, cruise: 180, level: 46, down: 42, air: .5, vGear: 145, cam: 46, gate: 3, loop: 4.4, eye: [0, 1.02, -15], snd: 'jet', pitchHz: .85,
      dial: { max: 700, step: 50, lab: [100, 300, 500], green: [165, 530], amber: [530, 585], red: [585, 700], climb: 30 }
    },
    shuttle: {
      name: 'Space Shuttle', about: 'Space Shuttle: home from orbit with no engines and one chance to land. The computer flies the first part, or take the stick yourself. The throttle is the speed brake: open it to slow down.',
      ceil: 90000, thin: 1, glider: 1, M: 95000, S: 250, B: 23.8, C: 12, I: [8.5e6, 9e6, 1.15e6], aS: .8, top: 1.3, h: 4.1, base: 17.1, side: .5, sched: 1, fbw: 1, jet: 1, run: 2600,
      lift: [.07, 2.7, 0], drag: [.07, .2, 0, .022, .1], wave: .04, hot: .38, rates: [.9, .3, .2], gmax: 2.5,
      push: () => 0, spool: 3, stop: 4.2, takeoffFlap: 0,
      pitch: [0, .1, 4, .25], roll: [.3, .045], yaw: [.1, .28, .05],
      wheels: legs(95000, 3.45, -4.2, 2.6, -14.5, .85), hull: [[-11.8, -1.9, 9], [11.8, -1.9, 9], [0, -.6, -19.5], [0, -2.3, 0], [0, 2.6, 0], [0, 10, 15.5]], tail: [0, -1.3, 13.8],
      hand: { bank: .95, p: .6, q: .22, up: .5, al: .3, slow: 88 },
      vr: 105, vref: 103, cruise: 154, level: 0, down: 0, air: 0, vGear: 160, cam: 58, gate: 5, loop: 4.4, eye: [0, 1.62, -14.9], snd: 'glide', pitchHz: 1,
      dial: { max: 500, step: 50, lab: [100, 200, 300, 400], green: [185, 320], amber: [320, 400], red: [400, 500], climb: 30 }
    }
  };
})();
if (typeof module !== 'undefined') module.exports = Craft;

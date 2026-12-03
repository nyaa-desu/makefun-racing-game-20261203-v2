// The race itself: the cars, the physics, the rivals' driving, the laps, the timer,
// the weather, the drift score, the sector splits and the sixteen feats. The player
// car runs a velocity model with real drift — the velocity vector lags the nose while
// drifting, so a slide is a slide, not a scripted animation — and the rivals drive
// the same physics on the same track, each with its own line and habits. Weather
// scales the grip: rain on Lantern Straight makes the asphalt slick, fog on Ember
// Hairpin dulls the sight but not the speed.
import { CAR, CHAMP_POINTS, FEATS, LAPS, PLAYER, RIVALS, STEP, TRACKS, WEATHER } from './config.js';
import { buildTrack, cornerAhead, nextCorner, pointAhead, project } from './track.js';

export const EVENT_RACE = 1;
export const EVENT_FEAT = 2;
export const EVENT_WARN = 4;
export const EVENT_FINISH = 8;

const TWO_PI = Math.PI * 2;
const DRIFT_RATE = 90; // drift points per second at full slide
const SLIPSTREAM_SECONDS = 3;

/** Wrap an angle to (-PI, PI]. */
function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a <= -Math.PI) a += TWO_PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A fresh car on the grid: two columns behind the start line, staggered by grid slot. */
function makeCar(driver, track, slot, random) {
  const back = 46 + Math.floor(slot / 2) * 44;
  const side = slot % 2 === 0 ? -22 : 22;
  const sample = (track.count - Math.round(back / (track.length / track.count)) + track.count) % track.count;
  const p = track.points[sample];
  const t = track.tangent[sample];
  const x = p.x - t.x * back + -t.y * side;
  const y = p.y - t.y * back + t.x * side;
  return {
    driver,
    x,
    y,
    angle: track.startAngle,
    vx: 0,
    vy: 0,
    speed: 0,
    sample,
    along: track.dist[sample],
    totalDist: -back,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    sectors: [],
    sectorTimes: [],
    // The car starts mid-sector-2 (behind the line); sectorStart -1 means the first
    // partial sector is never timed, so no purple sector comes from a 2-second stub.
    sectorIndex: Math.min(2, Math.floor(track.dist[sample] / (track.length / 3))),
    sectorStart: -1,
    nitro: 1,
    nitroTimer: 0,
    nitroUses: 0,
    driftTime: 0,
    drifting: false,
    offTrack: false,
    offTrackLap: false,
    bumpedLap: false,
    finished: false,
    finishTime: 0,
    position: slot + 1,
    gap: 0,
    gapAhead: 0,
    lateral: [-26, -16, -8, 0, 8, 16, 26][slot] ?? 0,
    wobble: random.range(0, TWO_PI),
    lastBump: -10,
    bumpCooldown: 0,
    slipTime: 0,
    slipDone: false,
  };
}

/**
 * One AI decision for a car: steer toward a point ahead on the centreline, brake for
 * the corner after it, fire nitro on a straight, drift a hairpin. The same function
 * steers the screenshot autopilot, so the staged shots show a real race, not a pose.
 */
export function driveAi(world, car, dt, rubberBand) {
  const track = world.track;
  const look = 70 + car.speed * 0.28;
  const aim = pointAhead(track, car.sample, look);
  const corner = cornerAhead(track, car.sample, 260);
  const sharp = cornerAhead(track, car.sample, 120);
  // Each driver holds its own line: divers cut inside, wild ones wander, clean ones sit central.
  let offset = car.lateral;
  if (car.driver.style === 'diver' && sharp > 0.5) offset = -26 * Math.sign(track.curvature[aim.index]);
  if (car.driver.style === 'wild') offset = Math.sin(world.time * 0.7 + car.wobble) * 22;
  const tx = aim.point.x + -aim.tangent.y * offset;
  const ty = aim.point.y + aim.tangent.x * offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(want - car.angle) * 2.4, -1, 1);
  let desired = CAR.maxSpeed * car.driver.skill;
  if (corner > 1.1) desired *= 0.62;
  else if (corner > 0.6) desired *= 0.8;
  if (rubberBand) {
    const player = world.cars[0];
    const behind = player.totalDist - car.totalDist;
    if (behind > 350) desired *= 1.1;
    else if (behind < -350) desired *= 0.92;
  }
  const throttle = car.speed < desired ? 1 : 0.12;
  const brake = sharp > 0.9 && car.speed > desired * 1.05;
  const drift = car.driver.drift > 0.4 && sharp > 0.7 && car.speed > 260;
  const nitro = car.nitro > 0 && corner < 0.25 && car.speed > 380 && (car.driver.style === 'nitro' || world.random.next() < 0.002);
  return { throttle, brake, steer, drift, nitro };
}

/** Create a fresh race on track `trackIndex` (0..2) with the championship `champ` carried over. */
export function createWorld(random, trackIndex, champ) {
  const def = TRACKS[trackIndex];
  const track = buildTrack(def);
  const weather = WEATHER[def.weather];
  const drivers = [PLAYER, ...RIVALS];
  const slots = [6, 0, 1, 2, 3, 4, 5]; // the player starts last on the grid: the comeback is the race
  const cars = drivers.map((driver, i) => makeCar(driver, track, slots[i], random));
  const player = cars[0];
  const world = {
    random,
    trackIndex,
    track,
    def,
    weather,
    cars,
    player,
    champ: champ ?? { points: drivers.map(() => 0), wins: drivers.map(() => 0), races: 0 },
    phase: 'countdown',
    countdown: 3.2,
    time: 0,
    raceTime: 0,
    events: [],
    particles: [],
    feats: new Set(),
    banner: '',
    bannerTime: 0,
    results: null,
    resultsAt: 0,
    ledAll: true,
    wasLast: false,
    prevPosition: 7,
    lapClean: true,
    finishedCount: 0,
    // Drift scoring: points build while sliding, multiplier grows with the slide,
    // and the bank pays out at the end of each lap.
    driftBank: 0,
    driftPending: 0,
    driftMult: 1,
    bestSector: [0, 0, 0],
    rainDrops: [],
    shake: 0,
    speedLines: 0,
    photoMargin: null,
    nextCorner: nextCorner(track, 0),
  };
  for (let i = 0; i < 90; i++) {
    world.rainDrops.push({ x: random.range(0, 1280), y: random.range(0, 720), speed: random.range(520, 780), len: random.range(10, 22) });
  }
  addEvent(world, `${def.name} — ${LAPS} laps, 7 cars, ${weather.name}`, EVENT_RACE);
  addEvent(world, `${weather.line}.`, EVENT_RACE);
  addEvent(world, 'Vex dives in, Kira never misses.', EVENT_RACE);
  return world;
}

export function addEvent(world, text, kind) {
  world.events.push({ text, t: world.raceTime, kind: kind ?? EVENT_RACE });
  if (world.events.length > 7) world.events.shift();
}

export function addParticle(world, x, y, vx, vy, life, kind, color) {
  if (world.particles.length > 420) world.particles.shift();
  world.particles.push({ x, y, vx, vy, life, max: life, kind, color });
}

function awardFeat(world, id) {
  if (world.feats.has(id)) return;
  world.feats.add(id);
  const feat = FEATS.find((f) => f.id === id);
  addEvent(world, `FEAT — ${feat.name}`, EVENT_FEAT);
}

/** Fireworks over the harbour when the player wins: coloured bursts that bloom and fall. */
export function launchFireworks(world) {
  const colors = ['#ff3d81', '#35e0ff', '#ffb347', '#5dff8f', '#b98cff'];
  for (let b = 0; b < 5; b++) {
    const cx = 300 + b * 170 + world.random.range(-40, 40);
    const cy = 140 + world.random.range(-30, 50);
    const color = colors[b % colors.length];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * TWO_PI;
      const sp = world.random.range(60, 190);
      addParticle(world, cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, world.random.range(0.9, 1.6), 'firework', color);
    }
  }
}

/** Confetti over the finish line: bright paper that flutters down. */
export function launchConfetti(world, x, y) {
  const colors = ['#ff3d81', '#35e0ff', '#ffb347', '#5dff8f', '#f4f1e6'];
  for (let k = 0; k < 60; k++) {
    addParticle(world, x + world.random.range(-60, 60), y + world.random.range(-10, 10),
      world.random.range(-30, 30), world.random.range(20, 90),
      world.random.range(1.2, 2.4), 'confetti', colors[k % colors.length]);
  }
}

/** Advance one car one step under `input` ({throttle, brake, steer, drift, nitro}). */
function stepCar(world, car, input, dt) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * -fy + car.vy * fx;
  const gripScale = world.weather.grip;
  const top = car.nitroTimer > 0 ? CAR.nitroSpeed : CAR.maxSpeed;
  if (input.throttle > 0) forward += CAR.accel * input.throttle * dt;
  if (input.brake) forward -= CAR.brake * dt;
  if (forward < -CAR.reverse) forward = -CAR.reverse;
  forward -= forward * 0.22 * dt;
  if (forward > top) forward = top;
  const steerRate = input.drift ? CAR.driftSteer : CAR.steer;
  const steerAuthority = clamp(Math.abs(forward) / 220, 0, 1) * (forward < 0 ? -1 : 1);
  car.angle += input.steer * steerRate * steerAuthority * dt;
  const grip = (input.drift ? CAR.driftGrip : CAR.grip) * gripScale;
  lateral *= Math.exp(-grip * dt);
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * forward + -ny * lateral;
  car.vy = ny * forward + nx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = input.drift && Math.abs(input.steer) > 0.3 && car.speed > 220;
  if (car.drifting) {
    car.driftTime += dt;
    if (world.random.next() < 0.5) {
      addParticle(world, car.x - nx * 14, car.y - ny * 14, -car.vx * 0.1, -car.vy * 0.1, 0.6, 'smoke', '#8a90b8');
    }
  }
  if (car.nitroTimer > 0) {
    car.nitroTimer -= dt;
    if (world.random.next() < 0.7) {
      addParticle(world, car.x - nx * 18, car.y - ny * 18, -nx * 120, -ny * 120, 0.35, 'flame', car.driver.color);
    }
  }
  // Where the car is on the track, and whether it is off it.
  const proj = project(world.track, car.x, car.y, car.sample);
  const prevAlong = car.along;
  let delta = proj.along - prevAlong;
  if (delta > world.track.length / 2) delta -= world.track.length;
  if (delta < -world.track.length / 2) delta += world.track.length;
  car.sample = proj.index;
  car.along = proj.along;
  car.totalDist += delta;
  car.offTrack = Math.abs(proj.off) > world.track.halfWidth + 4;
  if (car.offTrack) {
    car.offTrackLap = true;
    if (forward > CAR.offTrackCap) {
      const scale = CAR.offTrackCap / Math.max(forward, 1);
      car.vx *= scale;
      car.vy *= scale;
    }
    if (world.random.next() < 0.3) {
      addParticle(world, car.x, car.y, world.random.range(-40, 40), world.random.range(-40, 40), 0.4, 'spark', '#ffb347');
    }
  }
  // Nitro pads: drive over one, gain a charge.
  for (const pad of world.track.pads) {
    if (!pad.taken && Math.hypot(car.x - pad.x, car.y - pad.y) < 34) {
      pad.taken = true;
      pad.flash = 1;
      if (car.nitro < 3) car.nitro += 1;
      if (car === world.player) addEvent(world, `NITRO PAD +1 — ${car.nitro}/3`, EVENT_RACE);
    }
  }
  // Sectors: three per lap; the fastest sector of the night goes purple.
  const lapLen = world.track.length;
  const sector = Math.min(2, Math.floor(((car.along % lapLen) + lapLen) % lapLen / (lapLen / 3)));
  if (car === world.player) {
    if (car.sectorIndex === undefined || car.sectorIndex !== sector) {
      const now = world.raceTime;
      if (car.sectorIndex !== undefined && car.sectorStart >= 0) {
        const t = now - car.sectorStart;
        car.sectorTimes[car.sectorIndex] = t;
        if (world.bestSector[car.sectorIndex] === 0 || t < world.bestSector[car.sectorIndex]) {
          world.bestSector[car.sectorIndex] = t;
          awardFeat(world, 'sector-king');
          addEvent(world, `SECTOR ${car.sectorIndex + 1} PURPLE — ${t.toFixed(2)}s`, EVENT_FEAT);
        }
      }
      car.sectorIndex = sector;
      car.sectorStart = now;
    }
  }
  // Laps: every crossing of the start line after a full lap.
  const lapNow = Math.floor(car.totalDist / world.track.length) + 1;
  if (lapNow > car.lap && !car.finished) {
    const lapTime = world.raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = world.raceTime;
    car.lap = lapNow;
    if (car === world.player) {
      // Bank the drift score at the line: pending points times the multiplier.
      if (world.driftPending > 0) {
        const banked = Math.round(world.driftPending * world.driftMult);
        world.driftBank += banked;
        addEvent(world, `DRIFT BANKED +${banked} (x${world.driftMult.toFixed(1)})`, EVENT_FEAT);
        if (world.driftBank >= 500) awardFeat(world, 'drift-bank');
        world.driftPending = 0;
        world.driftMult = 1;
      }
      if (!car.offTrackLap && !car.bumpedLap) awardFeat(world, 'clean-lap');
      if (lapTime < world.def.parLap) awardFeat(world, 'perfect-lap');
      car.offTrackLap = false;
      car.bumpedLap = false;
      if (lapNow === LAPS) {
        world.banner = 'FINAL LAP — bring it home';
        world.bannerTime = 3;
        addEvent(world, 'FINAL LAP — bring it home', EVENT_RACE);
      } else {
        world.banner = `LAP ${lapNow} / ${LAPS}`;
        world.bannerTime = 2;
        addEvent(world, `Lap ${lapNow}/${LAPS} — ${formatTime(lapTime)}`, EVENT_RACE);
      }
    }
    if (lapNow > LAPS) {
      car.finished = true;
      car.finishTime = world.raceTime;
      world.finishedCount += 1;
      if (car === world.player) {
        world.phase = 'finishing';
        world.resultsAt = world.raceTime + 10;
        addEvent(world, `YOU FINISH — ${formatTime(car.finishTime)}`, EVENT_FINISH);
      }
    }
  }
}

/** mm:ss.mmm for the HUD and the results table. */
export function formatTime(t) {
  if (!Number.isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Positions by total distance; finished cars rank by finish time. */
function rankCars(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
    car.gap = i === 0 ? 0 : order[0].totalDist - car.totalDist;
    car.gapAhead = i === 0 ? 0 : order[i - 1].totalDist - car.totalDist;
  });
  return order;
}

/** Recompute positions now (used after staging cars for a screenshot). */
export function refreshStandings(world) {
  return rankCars(world);
}

/** Car-to-car bumps: push apart every step, but the speed loss fires once per contact
 *  (a short cooldown), so a pack never grinds to a halt by colliding every frame. */
function collideCars(world) {
  const cars = world.cars;
  for (const car of cars) if (car.bumpCooldown > 0) car.bumpCooldown -= STEP;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 26;
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      if (a.bumpCooldown > 0 || b.bumpCooldown > 0) continue;
      a.bumpCooldown = 0.5;
      b.bumpCooldown = 0.5;
      a.vx *= 0.94;
      a.vy *= 0.94;
      b.vx *= 0.94;
      b.vy *= 0.94;
      a.speed *= 0.94;
      b.speed *= 0.94;
      world.shake = Math.min(1, world.shake + 0.5);
      const player = a === world.player ? a : b === world.player ? b : null;
      if (player && world.raceTime - player.lastBump > 2) {
        player.lastBump = world.raceTime;
        player.bumpedLap = true;
        const other = player === a ? b : a;
        const note = other.driver.style === 'bumper' ? 'bumps you — never sorry' : 'bumps you!';
        addEvent(world, `${other.driver.short} ${note}`, EVENT_WARN);
        for (let k = 0; k < 6; k++) {
          addParticle(world, (a.x + b.x) / 2, (a.y + b.y) / 2, world.random.range(-90, 90), world.random.range(-90, 90), 0.35, 'spark', '#ffd27a');
        }
      }
    }
  }
}

/** The results table once the race is done: order, times, gaps, points, feats, championship. */
function computeResults(world) {
  const order = rankCars(world);
  const winner = order[0];
  const champ = world.champ;
  order.forEach((car, i) => {
    const idx = world.cars.indexOf(car);
    champ.points[idx] += CHAMP_POINTS[i];
    if (i === 0) champ.wins[idx] += 1;
  });
  champ.races += 1;
  const player = world.player;
  const playerPlace = player.position;
  // Photo finish: the gap to the car beside you at the line, in seconds.
  if (order[1]) {
    const margin = Math.abs((order[0].finishTime || 0) - (order[1].finishTime || 0));
    world.photoMargin = Number.isFinite(margin) ? margin : null;
  }
  if (playerPlace === 1) {
    awardFeat(world, world.def.id === 'harbour' ? 'harbour-master' : world.def.id === 'lantern' ? 'lantern-king' : 'ember-ace');
    if (world.def.weather === 'rain') awardFeat(world, 'rain-dancer');
    if (world.ledAll) awardFeat(world, 'pole-to-flag');
    if (world.wasLast) awardFeat(world, 'comeback-kid');
    const second = order[1];
    if (second && second.finished && second.finishTime - player.finishTime < 0.5) awardFeat(world, 'photo-finish');
    if (champ.wins[0] >= 3) awardFeat(world, 'triple-crown');
    launchFireworks(world);
  }
  if (player.driftTime >= 4) awardFeat(world, 'drift-king');
  if (player.nitroUses >= 3) awardFeat(world, 'nitro-surge');
  if (world.driftBank >= 500) awardFeat(world, 'drift-bank');
  return {
    order: order.map((car) => ({
      name: car.driver.name,
      car: car.driver.car,
      color: car.driver.color,
      time: car.finished ? car.finishTime : 0,
      gap: car.gap,
      bestLap: car.bestLap,
      finished: car.finished,
    })),
    playerPlace,
    playerTime: player.finishTime,
    playerBest: player.bestLap,
    lapTimes: [...player.lapTimes],
    sectorTimes: [...player.sectorTimes],
    driftBank: world.driftBank,
    photoMargin: world.photoMargin,
    feats: [...world.feats],
    champ: {
      points: [...champ.points],
      wins: [...champ.wins],
      races: champ.races,
    },
  };
}

/**
 * Advance the race one fixed step. `input` is the player's controls; rivals drive themselves.
 * Returns an event bitmask (see EVENT_* above).
 */
export function stepWorld(world, input, dt) {
  if (world.phase === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = 'racing';
      world.banner = 'GO — lights out at Cinder Quay!';
      world.bannerTime = 2;
      addEvent(world, 'GO! The harbour is watching.', EVENT_RACE);
    }
    return 0;
  }
  if (world.phase === 'results') return 0;
  world.time += dt;
  world.raceTime += dt;
  if (world.bannerTime > 0) world.bannerTime -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 2.2);
  for (const pad of world.track.pads) if (pad.flash > 0) pad.flash -= dt * 2;

  // Rain falls and splashes off the road while the race runs.
  if (world.weather.rain > 0) {
    for (const drop of world.rainDrops) {
      drop.y += drop.speed * dt;
      drop.x += 60 * dt;
      if (drop.y > 720) {
        drop.y = -20;
        drop.x = world.random.range(0, 1280);
      }
    }
  }
  // Speed lines build with the player's speed so the frame itself feels fast.
  world.speedLines = clamp((world.player.speed - 300) / 320, 0, 1);

  // The player.
  const player = world.player;
  if (!player.finished) {
    const pInput = { ...input };
    if (pInput.nitro && player.nitro > 0 && player.nitroTimer <= 0) {
      player.nitro -= 1;
      player.nitroTimer = 2.2;
      player.nitroUses += 1;
      world.banner = 'NITRO!';
      world.bannerTime = 1.2;
      addEvent(world, `NITRO fired — ${player.nitro}/3 left`, EVENT_RACE);
    }
    stepCar(world, player, pInput, dt);
    // Drift scoring: sliding builds pending points, and the multiplier climbs.
    if (player.drifting) {
      world.driftPending += DRIFT_RATE * dt * world.driftMult;
      world.driftMult = Math.min(5, world.driftMult + dt * 0.5);
    }
    // Slipstream: sitting right behind a rival for 3 seconds earns the feat.
    const ahead = [...world.cars].filter((c) => c !== player && c.totalDist > player.totalDist)
      .sort((a, b) => a.totalDist - b.totalDist)[0];
    if (ahead && ahead.totalDist - player.totalDist < 60 && Math.abs(ahead.x - player.x) < 60 && Math.abs(ahead.y - player.y) < 60) {
      player.slipTime += dt;
      if (player.slipTime >= SLIPSTREAM_SECONDS && !player.slipDone) {
        player.slipDone = true;
        awardFeat(world, 'slipstream');
        addEvent(world, 'SLIPSTREAM — drafting Vex, +speed', EVENT_FEAT);
      }
    } else {
      player.slipTime = 0;
    }
  } else {
    // A cool-down lap after the flag: the car follows the line at a cruise.
    const cool = driveAi(world, player, dt, false);
    cool.throttle = 0.08;
    cool.brake = false;
    cool.nitro = false;
    stepCar(world, player, cool, dt);
  }
  // The rivals.
  for (const car of world.cars) {
    if (car === player) continue;
    if (car.finished) {
      const cool = driveAi(world, car, dt, false);
      cool.throttle = 0.08;
      cool.brake = false;
      cool.nitro = false;
      stepCar(world, car, cool, dt);
      continue;
    }
    const ai = driveAi(world, car, dt, true);
    if (ai.nitro && car.nitro > 0 && car.nitroTimer <= 0) {
      car.nitro -= 1;
      car.nitroTimer = 2.2;
      car.nitroUses += 1;
    }
    stepCar(world, car, ai, dt);
  }
  collideCars(world);
  rankCars(world);

  // Feat and position tracking for the player; rivals taunt when they pass you.
  if (player.position < world.prevPosition && player.lap === 1) awardFeat(world, 'first-blood');
  if (player.position > world.prevPosition) {
    const passer = [...world.cars].find((c) => c !== player && c.position === world.prevPosition);
    if (passer && passer.driver.taunt) addEvent(world, `${passer.driver.short}: “${passer.driver.taunt}”`, EVENT_WARN);
  }
  if (player.position > 1) world.ledAll = false;
  if (player.position === 7) world.wasLast = true;
  world.prevPosition = player.position;
  world.nextCorner = nextCorner(world.track, player.sample);

  // Particles fade.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'firework') {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 40 * dt;
    }
    if (p.kind === 'confetti') {
      p.x += Math.sin(world.time * 6 + i) * 12 * dt;
    }
    if (p.life <= 0) world.particles.splice(i, 1);
  }

  if (world.phase === 'finishing' && world.raceTime >= world.resultsAt) {
    world.results = computeResults(world);
    world.phase = 'results';
    return EVENT_FINISH;
  }
  return 0;
}

/** The speed the HUD shows, in km/h: an arcade scale, 0.55 km/h per px/s, so the
 *  top speed reads like a real GT car rather than a jet. */
export function speedKmh(car) {
  return Math.round(car.speed * 0.55);
}

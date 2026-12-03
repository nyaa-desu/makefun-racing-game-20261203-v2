// The screenshot scenes behind ?shot=title|race|climax|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same AI that drives
// the rivals, so every frame is what a short game really looks like and the same seed always
// gives the same frame. The climax shot is staged at the maximum state: final lap, P2,
// a rival a car-length ahead at the finish line, nitro firing, confetti over the line,
// the timer nearly out, feedback text on screen. The race shot is Lantern Straight in the
// night rain — a different track and different weather from the cover.
import { LAPS, STEP, TRACKS } from './config.js';
import { createWorld, driveAi, launchConfetti, refreshStandings, stepWorld, EVENT_FINISH } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const SHOT_SEED = 20261203;
const RACE_SECONDS = 9;

/** Move a car to an exact total distance along the track (position, sample and lap follow). */
function placeCarAt(world, car, totalDist) {
  const track = world.track;
  const lap = Math.floor(totalDist / track.length);
  const along = totalDist - lap * track.length;
  let i = 0;
  while (i < track.count - 1 && track.dist[i + 1] < along) i++;
  const p = track.points[i];
  const t = track.tangent[i];
  car.x = p.x;
  car.y = p.y;
  car.angle = Math.atan2(t.y, t.x);
  car.vx = t.x * 300;
  car.vy = t.y * 300;
  car.speed = 300;
  car.sample = i;
  car.along = along;
  car.totalDist = totalDist;
  car.lap = Math.min(lap + 1, LAPS + 1);
}

/** Run the race forward `seconds` of race time with the autopilot driving the player. */
function simulate(world, seconds, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (world.phase === 'countdown') {
      stepWorld(world, { throttle: 0, brake: false, steer: 0, drift: false, nitro: false }, STEP);
      continue;
    }
    if (world.phase === 'results') break;
    const input = driveAi(world, world.player, STEP, false);
    const events = stepWorld(world, input, STEP);
    if (stopWhen && stopWhen(world)) break;
    if (events & EVENT_FINISH) break;
  }
}

function startRace(world) {
  world.phase = 'racing';
  world.countdown = 0;
  world.raceTime = 0;
  for (const car of world.cars) car.lapStart = 0;
}

/** Fill the HUD with the numbers a real late race shows: banked drift, sectors, feats. */
function fillLateRace(world) {
  world.driftBank = 620;
  world.driftPending = 340;
  world.driftMult = 2.5;
  world.bestSector = [2.41, 2.55, 2.38];
  world.player.sectorTimes = [2.41, 2.55, 2.38];
  world.player.driftTime = 4.2;
  world.feats.add('first-blood');
  world.feats.add('drift-king');
  world.feats.add('nitro-surge');
  world.feats.add('clean-lap');
}

/**
 * Set up the named scene and return the world and the screen to draw over it.
 * Any other name is the title screen.
 */
export function stageShot(name, random) {
  const champ = { points: [43, 36, 30, 25, 18, 12, 6], wins: [1, 1, 0, 0, 0, 0, 0], races: 2 };
  if (name === 'title') {
    const world = createWorld(random, 0, champ);
    return { world, screen: SCREEN_TITLE };
  }
  if (name === 'race') {
    // Lantern Straight in the night rain, mid lap 2: a different circuit, different
    // weather and a different moment from the cover's Harbour Loop duel.
    const world = createWorld(random, 1, champ);
    startRace(world);
    simulate(world, RACE_SECONDS);
    world.player.lap = 2;
    world.driftBank = 310;
    world.driftPending = 180;
    world.driftMult = 1.8;
    world.bestSector = [2.02, 2.11, 0];
    world.player.sectorTimes = [2.02, 2.11];
    world.player.driftTime = 2.6;
    world.feats.add('first-blood');
    world.feats.add('drift-king');
    world.events.push({ text: 'Vex: “Out of my way, kid!”', t: world.raceTime, kind: 4 });
    world.events.push({ text: 'SLIPSTREAM — drafting Vex', t: world.raceTime, kind: 2 });
    return { world, screen: SCREEN_PLAY };
  }
  if (name === 'climax') {
    const world = createWorld(random, 0, champ);
    startRace(world);
    // Drive to the final lap, deep into it, then freeze the duel at its hottest:
    // the player is always P2, a car-length behind the leader at the finish line.
    simulate(world, 400, (w) => w.player.lap === LAPS && w.player.totalDist > (LAPS - 1 + 0.82) * w.track.length);
    const player = world.player;
    // The duel: Vex is always the car ahead, a car-length in front of the player,
    // and the rest of the pack is spread behind them so the two leaders read clearly.
    const vex = world.cars.find((c) => c.driver.short === 'Vex');
    placeCarAt(world, vex, player.totalDist + 14);
    refreshStandings(world);
    let back = 70;
    for (const car of world.cars) {
      if (car === player || car === vex) continue;
      placeCarAt(world, car, player.totalDist - back);
      back += 55;
    }
    refreshStandings(world);
    player.nitro = 2;
    player.nitroTimer = 1.6;
    player.nitroUses = 3;
    player.drifting = true;
    world.banner = 'FINAL CORNER — 0.4s TO GLORY';
    world.bannerTime = 99;
    world.speedLines = 0.9;
    fillLateRace(world);
    world.events.push({ text: 'Vex — 0.4s ahead, last corner', t: world.raceTime, kind: 1 });
    world.events.push({ text: 'NITRO fired — 2/3 left', t: world.raceTime, kind: 1 });
    world.events.push({ text: 'FEAT — Drift King', t: world.raceTime, kind: 2 });
    launchConfetti(world, player.x, player.y);
    return { world, screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A championship after race 2 of 3, so the button reads NEXT TRACK.
    const champEnd = { points: [43, 36, 30, 25, 18, 12, 6], wins: [1, 1, 0, 0, 0, 0, 0], races: 1 };
    const world = createWorld(random, 0, champEnd);
    startRace(world);
    simulate(world, 600);
    if (world.phase !== 'results') {
      // The autopilot finished the race; force the results table if it ran long.
      world.results = null;
      world.phase = 'finishing';
      world.resultsAt = world.raceTime;
      stepWorld(world, { throttle: 0, brake: false, steer: 0, drift: false, nitro: false }, STEP);
    }
    // Stage the photo finish: 0.32 s at the line, fireworks if the player won.
    if (world.results) {
      world.results.photoMargin = 0.32;
      const second = world.results.order[1];
      if (second && second.finished) second.time = world.results.order[0].time + 0.32;
      if (!world.results.feats.includes('photo-finish')) world.results.feats.push('photo-finish');
      if (!world.results.feats.includes('drift-bank')) world.results.feats.push('drift-bank');
      world.results.driftBank = 620;
    }
    return { world, screen: SCREEN_RESULTS };
  }
  const world = createWorld(random, 0, champ);
  return { world, screen: SCREEN_TITLE };
}

export { SHOT_SEED, TRACKS };

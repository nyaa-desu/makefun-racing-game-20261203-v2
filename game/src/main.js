// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, countdown, race, paused and results.
// Audio unlocks on the first key or click, and the rain loop follows the track's weather.
//
// ?seed=N fixes the race. ?shot=title|race|climax|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, driveAi, stepWorld, EVENT_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { SHOT_SEED, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.get('demo') === '1'; // demo mode: the autopilot drives the player, for testing
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(shot ? SHOT_SEED : seed);
const audio = createAudio();
const renderer = createRenderer(canvas);
const input = createInput(canvas);

let champ = { points: [0, 0, 0, 0, 0, 0, 0], wins: [0, 0, 0, 0, 0, 0, 0], races: 0 };
let trackIndex = 0;
let world = createWorld(random, trackIndex, champ);
let bestByTrack = readBest();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(bestByTrack));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const staged = stageShot(name, random);
  world = staged.world;
  const screen = staged.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let featCount = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function selectTrack(index) {
    trackIndex = index;
    world = createWorld(random, trackIndex, champ);
    announce(`${TRACKS[trackIndex].name} selected. Press Enter to race.`);
  }

  function startRace() {
    world = createWorld(random, trackIndex, champ);
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    audio.setRain(world.weather.rain);
    announce(`${TRACKS[trackIndex].name}. ${world.weather.name}. Lights out in 3, 2, 1.`);
  }

  function showResults() {
    screen = SCREEN_RESULTS;
    audio.silence();
    const r = world.results;
    if (r && r.playerTime > 0) {
      const key = TRACKS[trackIndex].id;
      if (!bestByTrack[key] || r.playerTime < bestByTrack[key]) {
        bestByTrack[key] = r.playerTime;
        saveBest();
      }
    }
    announce(r ? `Finished P${r.playerPlace}. ${r.playerTime > 0 ? `Time ${r.playerTime.toFixed(1)} seconds.` : ''}` : 'Race over.');
  }

  function nextTrack() {
    if (champ.races < 3) trackIndex = (trackIndex + 1) % TRACKS.length;
    world = createWorld(random, trackIndex, champ);
    screen = SCREEN_TITLE;
    announce(`${TRACKS[trackIndex].name}. Championship race ${champ.races + 1} of 3.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) audio.unlock();
    if (screen === SCREEN_TITLE) {
      if (click) {
        const hit = renderer.titleHit(click.x, click.y);
        if (hit >= 0) {
          if (hit === trackIndex) startRace();
          else selectTrack(hit);
          return;
        }
      }
      if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (click) {
        const hit = renderer.resultsHit(click.x, click.y);
        if (hit === 'next') {
          nextTrack();
          return;
        }
        if (hit === 'title') {
          screen = SCREEN_TITLE;
          return;
        }
      }
      if (actions & ACTION_CONFIRM) nextTrack();
      return;
    }
    if (screen === SCREEN_COUNTDOWN) return;
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.silence();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      const before = Math.ceil(world.countdown);
      stepWorld(world, { throttle: 0, brake: false, steer: 0, drift: false, nitro: false }, STEP);
      const now = Math.ceil(world.countdown);
      if (now !== before && now >= 1) audio.countdownBeep(false);
      if (world.phase === 'racing') {
        audio.countdownBeep(true);
        screen = SCREEN_PLAY;
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = demo ? driveAi(world, world.player, STEP, false) : input.drive();
    const hadNitro = world.player.nitroTimer > 0;
    const events = stepWorld(world, drive, STEP);
    if (!hadNitro && world.player.nitroTimer > 0) audio.nitroWhoosh();
    if (world.player.bumpedLap && world.player.lastBump > world.raceTime - STEP * 2) audio.bumpThud();
    if (world.feats.size > featCount) {
      featCount = world.feats.size;
      audio.featChime();
    }
    audio.engineHum(Math.min(1, world.player.speed / 620), world.player.drifting);
    if (events & EVENT_FINISH || world.phase === 'results') showResults();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_RESULTS) {
      accumulator = 0;
    } else {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    }
    renderer.draw(world, screen, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting rivals race unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Number keys pick a track on the title screen.
  window.addEventListener('keydown', (event) => {
    audio.unlock();
    if (screen !== SCREEN_TITLE) return;
    const n = Number.parseInt(event.key, 10);
    if (n >= 1 && n <= TRACKS.length) selectTrack(n - 1);
  });

  // In demo mode the race starts by itself, so a probe can watch a whole race.
  if (demo) {
    startRace();
    announce('Demo mode: the autopilot is driving.');
  }
  window.__game = { get world() { return world; }, get screen() { return screen; }, selectTrack, startRace };
  announce('Cinder Quay Grand Prix — Final Lap. Pick a track and press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, countdown,
// race, paused and finished screens.
//
// ?seed=N fixes the race. ?shot=start|play|drift|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CARS, STEP, TRACKS, WASP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, EVENT_BUMP, EVENT_COUNT, EVENT_GO, EVENT_LAP, EVENT_PLAYER_FINISH } from './world.js';
import { AI_SKILL } from './config.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_DOWN, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESPAWN, ACTION_RIGHT, ACTION_UP, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const trackParam = params.get('track');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

let trackIndex = trackParam === 'canyon' ? 1 : 0;
let carIndex = 0;
let screen = SCREEN_TITLE;

function carDefsFor(picked) {
  // The player drives the picked car; the rivals drive the other two plus Wasp.
  const rivals = CARS.filter((car, i) => i !== picked);
  return [CARS[picked], rivals[0], rivals[1], WASP];
}

function buildRace() {
  const track = createTrack(TRACKS[trackIndex]);
  const race = createRace(track, carDefsFor(carIndex), AI_SKILL, createRandom(seed));
  return { track, race };
}

let { track, race } = buildRace();

function readBest() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    return saved[TRACKS[trackIndex].id] || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    saved[TRACKS[trackIndex].id] = value;
    window.localStorage.setItem(BEST_KEY, JSON.stringify(saved));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race, track);
  let painted = 0;
  function paint() {
    renderer.draw({
      race,
      track,
      screen: scene.screen,
      carIndex,
      trackIndex,
      bestLap: readBest(),
      muted: audio.isMuted(),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let best = readBest();

  function announce(message) {
    status.textContent = message;
  }

  function handleEvents(events) {
    if (events & EVENT_COUNT) audio.count();
    if (events & EVENT_GO) audio.go();
    if (events & EVENT_LAP) {
      audio.lap();
      const lapTime = race.state.lastLap;
      if (best === 0 || lapTime < best) {
        best = lapTime;
        saveBest(best);
      }
      announce(`Lap ${race.state.playerLap} of 3.`);
    }
    if (events & EVENT_PLAYER_FINISH) {
      audio.finish();
      if (race.state.winner === 0) announce('You finished first!');
      else announce(`Finished ${race.positions.indexOf(0) + 1}.`);
    }
    if (events & EVENT_BUMP) audio.bump();
  }

  function startRace() {
    audio.unlock();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    announce('Countdown. Get ready.');
  }

  function backToTitle() {
    const built = buildRace();
    track = built.track;
    race = built.race;
    screen = SCREEN_TITLE;
    best = readBest();
    announce('Dustline GP. Choose a car and a track, then press Space to race.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const menu = input.takeMenu();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (menu & ACTION_LEFT) trackIndex = (trackIndex + TRACKS.length - 1) % TRACKS.length;
      if (menu & ACTION_RIGHT) trackIndex = (trackIndex + 1) % TRACKS.length;
      if (menu & ACTION_UP) carIndex = (carIndex + CARS.length - 1) % CARS.length;
      if (menu & ACTION_DOWN) carIndex = (carIndex + 1) % CARS.length;
      if (menu & (ACTION_LEFT | ACTION_RIGHT)) {
        const built = buildRace();
        track = built.track;
        race = built.race;
        best = readBest();
      }
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESPAWN && screen === SCREEN_PLAY) {
        race.respawnPlayer();
        announce('Back on track.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    } else if (screen === SCREEN_FINISHED) {
      if (actions & ACTION_CONFIRM) backToTitle();
    }

    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY
      || (screen === SCREEN_FINISHED && race.state.phase === PHASE_RACE)) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY
        || (screen === SCREEN_FINISHED && race.state.phase === PHASE_RACE))) {
        const events = race.step(STEP, screen === SCREEN_PLAY ? input.drive() : null);
        handleEvents(events);
        if (race.state.playerDone) screen = SCREEN_FINISHED;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    const player = race.cars[0].state;
    audio.update(
      Math.abs(player.speed) / player.def.topSpeed,
      player.drifting,
      screen === SCREEN_PLAY,
    );
    renderer.draw({
      race,
      track,
      screen,
      carIndex,
      trackIndex,
      bestLap: best,
      muted: audio.isMuted(),
    });
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Dustline GP. Choose a car and a track, then press Space to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

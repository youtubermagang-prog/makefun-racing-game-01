// The race itself: grid, countdown, laps, positions, timers, tyre marks and
// dust. The world knows the rules and the state; it never draws or reads
// input. step() advances one fixed step and returns what happened as bit flags.
import { LAPS, FIELD_SIZE, STEP } from './config.js';
import { createCar } from './car.js';
import { driveAI } from './ai.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;
export const EVENT_COUNT = 8;
export const EVENT_GO = 16;
export const EVENT_PLAYER_FINISH = 32;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3.2;
const MAX_TYRE_MARKS = 700;
const MAX_DUST = 220;

/** Grid slots: samples behind the start line, staggered two by two. */
function gridSlot(track, slot) {
  const n = track.samples.length;
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const index = (n - 10 - row * 14 + n) % n;
  const p = track.samples[index];
  const normal = track.normal[index];
  const lateral = side * 42;
  const dir = track.dir[index];
  return {
    x: p[0] + normal[0] * lateral,
    y: p[1] + normal[1] * lateral,
    heading: Math.atan2(dir[1], dir[0]),
    sample: index,
  };
}

export function createRace(track, carDefs, skills, random) {
  const cars = [];
  for (let i = 0; i < FIELD_SIZE; i += 1) {
    const slot = gridSlot(track, i);
    const car = createCar(carDefs[i], slot.x, slot.y, slot.heading);
    car.state.sample = slot.sample;
    car.state.lastSample = slot.sample;
    cars.push(car);
  }
  const state = {
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countShown: 4,
    elapsed: 0,
    cars,
    positions: [0, 1, 2, 3],
    playerLap: 1,
    playerLapStart: 0,
    lastLap: 0,
    bestLap: 0,
    winner: -1,
    finishOrder: [],
    /** Set when the player's car finishes; the race runs on until the field does. */
    playerDone: false,
    playerDoneAt: 0,
    tyreMarks: [],
    dust: [],
    random,
  };

  function reset() {
    for (let i = 0; i < FIELD_SIZE; i += 1) {
      const slot = gridSlot(track, i);
      const car = cars[i];
      car.state.x = slot.x;
      car.state.y = slot.y;
      car.state.heading = slot.heading;
      car.state.vx = 0;
      car.state.vy = 0;
      car.state.speed = 0;
      car.state.slide = 0;
      car.state.sample = slot.sample;
      car.state.lastSample = slot.sample;
      car.state.progress = 0;
      car.state.lap = 0;
      car.state.finished = false;
      car.state.finishTime = 0;
      car.state.lapTimes = [];
      car.state.bestLap = 0;
      car.state.boost = 0.35;
      car.state.offTrack = false;
      car.state.drifting = false;
    }
    state.phase = PHASE_TITLE;
    state.countdown = COUNTDOWN_SECONDS;
    state.countShown = 4;
    state.elapsed = 0;
    state.positions = [0, 1, 2, 3];
    state.playerLap = 1;
    state.playerLapStart = 0;
    state.lastLap = 0;
    state.bestLap = 0;
    state.winner = -1;
    state.finishOrder = [];
    state.playerDone = false;
    state.playerDoneAt = 0;
    state.tyreMarks = [];
    state.dust = [];
  }

  function startCountdown() {
    reset();
    state.phase = PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN_SECONDS;
  }

  function rankCars() {
    const order = cars.map((car, i) => i);
    order.sort((a, b) => {
      const ca = cars[a].state;
      const cb = cars[b].state;
      if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
      if (ca.finished) return -1;
      if (cb.finished) return 1;
      return cb.progress - ca.progress;
    });
    state.positions = order;
  }

  function noteLap(car, index) {
    const lapTime = state.elapsed - car.state.lapStart;
    car.state.lapTimes.push(lapTime);
    if (car.state.bestLap === 0 || lapTime < car.state.bestLap) car.state.bestLap = lapTime;
    car.state.lapStart = state.elapsed;
    if (index === 0) {
      state.lastLap = lapTime;
      if (car.state.bestLap > 0) state.bestLap = car.state.bestLap;
    }
  }

  function leaveTyreMarks(car) {
    const s = car.state;
    if (!s.drifting) return;
    const backX = s.x - Math.cos(s.heading) * 12;
    const backY = s.y - Math.sin(s.heading) * 12;
    const sideX = -Math.sin(s.heading);
    const sideY = Math.cos(s.heading);
    for (const side of [-9, 9]) {
      state.tyreMarks.push({
        x: backX + sideX * side,
        y: backY + sideY * side,
        px: backX + sideX * side - s.vx * STEP,
        py: backY + sideY * side - s.vy * STEP,
        life: 14,
      });
    }
    if (state.tyreMarks.length > MAX_TYRE_MARKS) {
      state.tyreMarks.splice(0, state.tyreMarks.length - MAX_TYRE_MARKS);
    }
  }

  function kickDust(car) {
    const s = car.state;
    if (!s.offTrack || Math.abs(s.speed) < 120) return;
    if (state.random() > 0.5) return;
    state.dust.push({
      x: s.x - Math.cos(s.heading) * 14 + (state.random() - 0.5) * 20,
      y: s.y - Math.sin(s.heading) * 14 + (state.random() - 0.5) * 20,
      vx: -s.vx * 0.15 + (state.random() - 0.5) * 30,
      vy: -s.vy * 0.15 + (state.random() - 0.5) * 30,
      life: 0.9,
      size: 5 + state.random() * 9,
    });
    if (state.dust.length > MAX_DUST) state.dust.splice(0, state.dust.length - MAX_DUST);
  }

  /**
   * One fixed step. `playerInput` is the input car.step wants for car 0, or
   * null while the race is not running. Returns event flags.
   */
  function step(dt, playerInput) {
    let events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const shown = Math.ceil(state.countdown);
      if (shown !== state.countShown) {
        state.countShown = shown;
        events |= EVENT_COUNT;
      }
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.elapsed = 0;
        for (const car of cars) {
          car.state.lapStart = 0;
        }
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.phase !== PHASE_RACE) return events;

    state.elapsed += dt;
    const playerProgress = cars[0].state.progress;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const s = car.state;
      if (s.finished) continue;
      const input = i === 0
        ? playerInput
        : driveAI(car, track, skills[i - 1], playerProgress);
      car.step(dt, input, track, state.elapsed);
      leaveTyreMarks(car);
      kickDust(car);
      if (s.bump > 0.9) events |= EVENT_BUMP;
      // Laps: a full loop of progress is one lap.
      const lapDone = Math.floor(s.progress / track.length);
      if (lapDone > s.lap) {
        s.lap = lapDone;
        noteLap(car, i);
        if (i === 0) {
          state.playerLap = Math.min(LAPS, s.lap + 1);
          events |= EVENT_LAP;
        }
        if (s.lap >= LAPS) {
          s.finished = true;
          s.finishTime = state.elapsed;
          state.finishOrder.push(i);
          if (state.winner === -1) state.winner = i;
          if (i === 0) {
            state.playerDone = true;
            state.playerDoneAt = state.elapsed;
            events |= EVENT_PLAYER_FINISH;
          }
          events |= EVENT_FINISH;
        }
      }
    }
    rankCars();
    for (const mark of state.tyreMarks) mark.life -= dt;
    while (state.tyreMarks.length > 0 && state.tyreMarks[0].life <= 0) state.tyreMarks.shift();
    for (const puff of state.dust) {
      puff.life -= dt;
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.size += 14 * dt;
    }
    state.dust = state.dust.filter((puff) => puff.life > 0);
    // The race itself ends once every car has finished, or 25 s after the
    // player did — the results screen shows real times, not dashes.
    if (state.playerDone && state.phase === PHASE_RACE
      && (state.finishOrder.length >= FIELD_SIZE || state.elapsed > state.playerDoneAt + 25)) {
      state.phase = PHASE_FINISHED;
    }
    return events;
  }

  /** Put the player's car back on the centreline (R key). */
  function respawnPlayer() {
    cars[0].respawn(track);
  }

  // The renderer reads race state through these accessors, so it never has
  // to know the state lives in a separate object.
  return {
    state, cars, reset, startCountdown, step, respawnPlayer, track,
    get tyreMarks() { return state.tyreMarks; },
    get dust() { return state.dust; },
    get positions() { return state.positions; },
    get playerLap() { return state.playerLap; },
    get elapsed() { return state.elapsed; },
    get bestLap() { return state.bestLap; },
    get lastLap() { return state.lastLap; },
    get phase() { return state.phase; },
    get countdown() { return state.countdown; },
    get playerDone() { return state.playerDone; },
  };
}

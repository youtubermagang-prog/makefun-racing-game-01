// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the
// real rules forward from a fresh race for a fixed number of steps, steered
// by the same autopilot a careful driver would use, so the frame is what a
// real race looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { drivePlayerAuto } from './ai.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const DRIFT_SECONDS = 20;
const END_LIMIT_SECONDS = 400;

/**
 * Advance `race` by `seconds` of play, with the player on autopilot and the
 * AI driving the rivals. Returns true when the player's race is over.
 */
function simulate(race, track, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.state.phase !== 'race') break;
    const playerInput = drivePlayerAuto(race.cars[0], track);
    race.step(STEP, playerInput);
    if (race.cars[0].state.finished) return true;
  }
  return race.cars[0].state.finished;
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * Scenes: start (title), play (mid-race), drift (hairpin slide), end
 * (results). Any other name is start.
 */
export function stageShot(name, race, track) {
  race.reset();
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    // Title backdrop: the grid formed on the start line, a few seconds of
    // the world idling behind the menu.
    return { screen: 'title' };
  }
  race.startCountdown();
  // Run the countdown out without driving.
  while (race.state.phase === 'countdown') race.step(STEP, null);
  if (name === 'play') {
    simulate(race, track, PLAY_SECONDS);
    return { screen: 'play' };
  }
  if (name === 'drift') {
    // Drive until the player is deep in a corner and sliding, then hold the
    // handbrake for a beat so the tyre marks read in the frame.
    simulate(race, track, DRIFT_SECONDS);
    const car = race.cars[0];
    for (let i = 0; i < 45; i += 1) {
      const input = drivePlayerAuto(car, track);
      input.handbrake = true;
      race.step(STEP, input);
    }
    return { screen: 'play' };
  }
  // end: race the whole thing out — the player finishes, the field follows,
  // and the table fills in — or stop at the time limit.
  const steps = Math.round(END_LIMIT_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.state.phase !== 'race') break;
    race.step(STEP, drivePlayerAuto(race.cars[0], track));
  }
  return { screen: 'finished' };
}

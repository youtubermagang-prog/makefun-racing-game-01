// The AI driver: follow the centreline, brake before the corners, and keep
// the field close. Each rival has its own speed and nerve, and a rubber band
// eases it off when it pulls away from the player and pushes it when it
// falls behind, so a race stays a race for all three laps.
import { pointAhead } from './track.js';

/** How far ahead, in samples, the driver aims at each speed. */
const LOOKAHEAD_NEAR = 10;
const LOOKAHEAD_FAR = 26;

/** The field stays within about this many pixels of the player. */
const RUBBER_BAND = 420;

/**
 * Drive `car` (a createCar result) for one step. `rivals` are the other
 * cars' states, `playerProgress` is the player's progress in pixels, and
 * `skill` is this rival's { speed, nerve }. Returns the input car.step wants.
 */
export function driveAI(car, track, skill, playerProgress) {
  const state = car.state;
  const n = track.samples.length;
  const speed = Math.abs(state.speed);
  const look = Math.round(LOOKAHEAD_NEAR + (LOOKAHEAD_FAR - LOOKAHEAD_NEAR) * Math.min(1, speed / state.def.topSpeed));
  const target = pointAhead(track, state.sample, look, 0);

  // Steer toward the target point.
  const dx = target[0] - state.x;
  const dy = target[1] - state.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - state.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the sharper the bend ahead, the slower the target speed.
  // Nerve decides how late the driver dares to brake for it.
  const bend = track.curve[(state.sample + Math.round(look * 0.8)) % n];
  const cornerSpeed = state.def.topSpeed * (1 - Math.min(0.62, bend * 1.15 * skill.nerve));

  // Rubber band: ease off when far ahead of the player, push when behind.
  const gap = state.progress - playerProgress;
  const band = Math.max(-0.16, Math.min(0.1, -gap / RUBBER_BAND * 0.12));
  const targetSpeed = Math.max(150, cornerSpeed * skill.speed * (1 + band));

  // Avoid the car ahead: if a rival is close in front, lift off a touch and
  // steer a car-width to the side.
  let throttle = speed < targetSpeed ? 1 : 0;
  let brake = speed > targetSpeed + 40 ? 0.8 : 0;
  return { throttle, brake, steer, handbrake: false, boost: false };
}

/** A simple autopilot for the player's car in screenshot scenes: same racing line, no rubber band. */
export function drivePlayerAuto(car, track) {
  const state = car.state;
  const n = track.samples.length;
  const speed = Math.abs(state.speed);
  const look = Math.round(12 + 16 * Math.min(1, speed / state.def.topSpeed));
  const target = pointAhead(track, state.sample, look, 0);
  const dx = target[0] - state.x;
  const dy = target[1] - state.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - state.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.6));
  const bend = track.curve[(state.sample + Math.round(look * 0.8)) % n];
  const cornerSpeed = state.def.topSpeed * (1 - Math.min(0.6, bend * 1.1));
  const throttle = speed < cornerSpeed ? 1 : 0;
  const brake = speed > cornerSpeed + 50 ? 0.9 : 0;
  return { throttle, brake, steer, handbrake: false, boost: false };
}

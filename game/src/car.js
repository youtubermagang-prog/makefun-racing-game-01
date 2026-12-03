// One car's physics: a velocity-vector model, so a car can slide. The heading
// is where the nose points; the velocity is where it actually goes. Grip
// pulls the two together — the handbrake loosens that pull, which is a drift.
// Nothing here draws or touches the browser.
import { nearestSample } from './track.js';

/** Off the asphalt the car is on sand: slower, and it kicks up dust. */
const SAND_LIMIT = 150;
const SAND_DRAG = 0.55;
const SAND_TOP = 0.62;

export function createCar(def, x, y, heading) {
  const state = {
    def,
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    /** Forward speed along the nose, px/s. */
    speed: 0,
    /** Lateral slide, px/s — high while drifting. */
    slide: 0,
    offTrack: false,
    drifting: false,
    /** 0..1, fills while drifting, spent on boost. */
    boost: 0.35,
    boosting: false,
    bump: 0,
    sample: 0,
    lap: 0,
    /** Progress along the loop in pixels, for ranking. */
    progress: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    wrongWay: false,
  };

  /**
   * One fixed step. `input` is { throttle 0..1, brake 0..1, steer -1..1,
   * handbrake bool, boost bool }. `track` is the track object. Returns
   * events as bit flags.
   */
  function step(dt, input, track, elapsed) {
    const def2 = state.def;
    // Steering turns the nose first. The velocity keeps its old direction,
    // so splitting it against the NEW nose is what makes the slide: the car
    // goes where it was going while the nose points somewhere else, and
    // grip bleeds that sideways motion away.
    const speedBefore = Math.hypot(state.vx, state.vy);
    const speedRatio = Math.min(1, speedBefore / def2.topSpeed);
    const steerAuthority = 0.25 + 0.75 * speedRatio;
    const direction = (state.vx * Math.cos(state.heading) + state.vy * Math.sin(state.heading)) >= 0 ? 1 : -1;
    state.heading += input.steer * def2.turn * steerAuthority * direction * dt;

    const forwardX = Math.cos(state.heading);
    const forwardY = Math.sin(state.heading);
    // Split the velocity into forward and sideways parts, against the new nose.
    let forwardSpeed = state.vx * forwardX + state.vy * forwardY;
    let lateral = -state.vx * forwardY + state.vy * forwardX;

    // Engine, brakes and drag along the nose.
    const topSpeed = state.offTrack ? def2.topSpeed * SAND_TOP : def2.topSpeed;
    if (input.throttle > 0 && forwardSpeed < topSpeed) {
      const falloff = 1 - 0.55 * Math.max(0, forwardSpeed / def2.topSpeed);
      forwardSpeed += input.throttle * def2.accel * falloff * (state.offTrack ? SAND_DRAG : 1) * dt;
    }
    if (input.brake > 0) {
      if (forwardSpeed > 8) forwardSpeed -= 620 * input.brake * dt;
      else forwardSpeed = Math.max(-140, forwardSpeed - 260 * input.brake * dt);
    }
    forwardSpeed -= forwardSpeed * 0.22 * dt;
    if (state.offTrack) forwardSpeed -= forwardSpeed * 0.5 * dt;

    // Boost: spent from the meter, only while moving forward.
    state.boosting = false;
    if (input.boost && state.boost > 0.02 && forwardSpeed > 60) {
      forwardSpeed += 300 * dt;
      state.boost = Math.max(0, state.boost - 0.45 * dt);
      state.boosting = true;
    }

    // Grip pulls the slide back to the nose. The handbrake loosens it, and
    // drifting fills the boost meter.
    const gripRate = input.handbrake ? 1.4 : 7.5 * def2.grip;
    lateral *= Math.exp(-gripRate * dt);
    state.drifting = Math.abs(lateral) > 40 && Math.abs(forwardSpeed) > 180;
    if (state.drifting) state.boost = Math.min(1, state.boost + 0.16 * dt);

    // Rebuild the velocity from its two parts, against the new nose.
    state.vx = forwardX * forwardSpeed - forwardY * lateral;
    state.vy = forwardY * forwardSpeed + forwardX * lateral;
    state.speed = forwardSpeed;
    state.slide = lateral;
    state.x += state.vx * dt;
    state.y += state.vy * dt;

    // Stay near the track: sand slows the car, and an invisible wall far out
    // keeps it in the world.
    const near = nearestSample(track, state.x, state.y, state.sample);
    state.sample = near.index;
    const edge = track.halfWidth + SAND_LIMIT;
    if (near.dist > edge) {
      const p = track.samples[near.index];
      const dx = state.x - p[0];
      const dy = state.y - p[1];
      const len = Math.hypot(dx, dy) || 1;
      state.x = p[0] + (dx / len) * edge;
      state.y = p[1] + (dy / len) * edge;
      const outward = (state.vx * dx + state.vy * dy) / len;
      if (outward > 0) {
        state.vx -= (dx / len) * outward * 1.4;
        state.vy -= (dy / len) * outward * 1.4;
        state.bump = 1;
      }
    }
    state.offTrack = near.dist > track.halfWidth + 6;
    if (state.bump > 0) state.bump = Math.max(0, state.bump - dt * 3);

    const n = track.samples.length;
    let delta = near.index - (state.lastSample ?? near.index);
    if (delta < -n / 2) delta += n;
    else if (delta > n / 2) delta -= n;
    state.lastSample = near.index;
    state.progress += (delta / n) * track.length;
    state.wrongWay = delta < 0 && Math.abs(forwardSpeed) > 120;
    if (state.progress < 0) state.progress = 0;
    return 0;
  }

  /** Snap the car back onto the centreline when it is hopelessly stuck. */
  function respawn(track) {
    const p = track.samples[state.sample];
    const d = track.dir[state.sample];
    state.x = p[0];
    state.y = p[1];
    state.heading = Math.atan2(d[1], d[0]);
    state.vx = 0;
    state.vy = 0;
    state.speed = 0;
    state.slide = 0;
  }

  return { state, step, respawn };
}

// The track: a closed Catmull-Rom spline through the control points,
// resampled to evenly spaced points with a left/right edge each. A car's
// progress is its nearest sample; laps count when it crosses sample 0
// going forward. Nothing here draws or touches the browser.
import { TRACK_HALF_WIDTH, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the resampled centreline for a track definition. */
export function createTrack(def) {
  const points = def.points;
  const count = points.length;
  const raw = [];
  const perSegment = Math.max(4, Math.floor(TRACK_SAMPLES / count));
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let step = 0; step < perSegment; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / perSegment));
    }
  }
  // Even the spacing out: walk the raw loop and drop a point every fixed arc length.
  const cumulative = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLength = cumulative[raw.length];
  const spacing = totalLength / TRACK_SAMPLES;
  const samples = [];
  let cursor = 0;
  for (let s = 0; s < TRACK_SAMPLES; s += 1) {
    const target = s * spacing;
    while (cursor < raw.length - 1 && cumulative[cursor + 1] < target) cursor += 1;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    const segLen = cumulative[cursor + 1] - cumulative[cursor] || 1;
    const t = (target - cumulative[cursor]) / segLen;
    samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  // Direction and edge for every sample, from its neighbours.
  const dir = [];
  const normal = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = samples[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 1) % TRACK_SAMPLES];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    dir.push([dx / len, dy / len]);
    normal.push([-dy / len, dx / len]);
  }
  // Curvature ahead of each sample: how much the direction turns over the
  // next stretch, used by the AI (and the racing line) to brake early.
  const curve = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const ahead = dir[(i + 18) % TRACK_SAMPLES];
    const here = dir[i];
    const cross = here[0] * ahead[1] - here[1] * ahead[0];
    const dot = Math.max(-1, Math.min(1, here[0] * ahead[0] + here[1] * ahead[1]));
    curve.push(Math.abs(Math.atan2(cross, dot)));
  }
  return {
    def,
    samples,
    dir,
    normal,
    curve,
    length: totalLength,
    halfWidth: TRACK_HALF_WIDTH,
    /** The start/finish line sits at sample 0. */
    start: { x: samples[0][0], y: samples[0][1], angle: Math.atan2(dir[0][1], dir[0][0]) },
  };
}

/**
 * Nearest centreline sample to (x, y), searching outward from a hint index so
 * a car is tracked along the loop instead of jumping across it.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint % n;
  let bestDist = Infinity;
  const window = 24;
  for (let off = -window; off <= window; off += 1) {
    const i = (hint + off + n * 2) % n;
    const p = track.samples[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  // If the hint was stale (a respawn, a big slide), fall back to a full scan.
  if (bestDist > (track.halfWidth * 3) * (track.halfWidth * 3)) {
    for (let i = 0; i < n; i += 1) {
      const p = track.samples[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

/** Point on the centreline `ahead` samples past `index`, with an optional lateral offset. */
export function pointAhead(track, index, ahead, lateral) {
  const n = track.samples.length;
  const i = (((index + ahead) % n) + n) % n;
  const p = track.samples[i];
  const normal = track.normal[i];
  return [p[0] + normal[0] * (lateral || 0), p[1] + normal[1] * (lateral || 0)];
}

/** How far along the loop sample `index` sits, in pixels from the start line. */
export function sampleDistance(track, index) {
  return (index / track.samples.length) * track.length;
}

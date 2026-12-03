// Everything the eye sees: the desert, the asphalt, kerbs and start line,
// tyre marks and dust, the four cars, speed lines, the HUD and every
// screen. The renderer only reads state; it never changes the race.
import { CARS, FONT, LAPS, PALETTE, TRACKS, VIEW } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const CAR_LENGTH = 38;
const CAR_WIDTH = 20;

function mulberry(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.scale(dpr, dpr);

  // Desert decoration, fixed for the session so the sand does not shimmer.
  const decorRandom = mulberry(20261203);
  const dots = [];
  for (let i = 0; i < 260; i += 1) {
    dots.push({
      x: decorRandom() * 2600,
      y: decorRandom() * 1800,
      r: 2 + decorRandom() * 7,
      shade: decorRandom(),
    });
  }
  const rocks = [];
  for (let i = 0; i < 26; i += 1) {
    rocks.push({
      x: decorRandom() * 2600,
      y: decorRandom() * 1800,
      r: 6 + decorRandom() * 14,
      angle: decorRandom() * Math.PI,
    });
  }

  function trackBounds(track) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.samples) {
      minX = Math.min(minX, p[0]);
      minY = Math.min(minY, p[1]);
      maxX = Math.max(maxX, p[0]);
      maxY = Math.max(maxY, p[1]);
    }
    return { minX, minY, maxX, maxY };
  }

  function drawTrack(ctx2, track) {
    const n = track.samples.length;
    const path = () => {
      ctx2.beginPath();
      ctx2.moveTo(track.samples[0][0], track.samples[0][1]);
      for (let i = 1; i < n; i += 1) ctx2.lineTo(track.samples[i][0], track.samples[i][1]);
      ctx2.closePath();
    };
    // Sand edge, then asphalt, then a centre line.
    ctx2.lineJoin = 'round';
    ctx2.lineCap = 'round';
    path();
    ctx2.strokeStyle = PALETTE.sandDark;
    ctx2.lineWidth = track.halfWidth * 2 + 22;
    ctx2.stroke();
    path();
    ctx2.strokeStyle = PALETTE.asphalt;
    ctx2.lineWidth = track.halfWidth * 2;
    ctx2.stroke();
    path();
    ctx2.strokeStyle = PALETTE.asphaltLight;
    ctx2.lineWidth = track.halfWidth * 2 - 26;
    ctx2.stroke();
    // Kerbs: red edge with a white dash over it, both sides.
    for (const side of [1, -1]) {
      ctx2.beginPath();
      for (let i = 0; i <= n; i += 1) {
        const p = track.samples[i % n];
        const normal = track.normal[i % n];
        const x = p[0] + normal[0] * side * (track.halfWidth + 4);
        const y = p[1] + normal[1] * side * (track.halfWidth + 4);
        if (i === 0) ctx2.moveTo(x, y);
        else ctx2.lineTo(x, y);
      }
      ctx2.strokeStyle = PALETTE.kerbRed;
      ctx2.lineWidth = 9;
      ctx2.stroke();
      ctx2.setLineDash([20, 20]);
      ctx2.strokeStyle = PALETTE.kerbWhite;
      ctx2.lineWidth = 9;
      ctx2.stroke();
      ctx2.setLineDash([]);
    }
    // Centre dashes.
    path();
    ctx2.setLineDash([26, 34]);
    ctx2.strokeStyle = 'rgba(242, 237, 226, 0.35)';
    ctx2.lineWidth = 3;
    ctx2.stroke();
    ctx2.setLineDash([]);
    drawStartLine(ctx2, track);
  }

  function drawStartLine(ctx2, track) {
    const s = track.start;
    const half = track.halfWidth;
    ctx2.save();
    ctx2.translate(s.x, s.y);
    ctx2.rotate(s.angle);
    const rows = 2;
    const cols = 8;
    const cellW = (half * 2) / cols;
    const cellH = 14;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx2.fillStyle = (r + c) % 2 === 0 ? '#f2ede2' : '#16181f';
        ctx2.fillRect(-half + c * cellW, -cellH + r * cellH, cellW, cellH);
      }
    }
    ctx2.restore();
  }

  function drawCar(ctx2, car, isPlayer) {
    const s = car.state;
    ctx2.save();
    ctx2.translate(s.x, s.y);
    ctx2.rotate(s.heading);
    if (s.bump > 0.4) {
      ctx2.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3);
    }
    // Shadow.
    ctx2.fillStyle = 'rgba(0, 0, 0, 0.3)';
    roundRect(ctx2, -CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 7);
    ctx2.fill();
    // Wheels.
    ctx2.fillStyle = '#14161c';
    const wheelY = CAR_WIDTH / 2 - 2;
    ctx2.fillRect(-CAR_LENGTH / 2 + 3, -wheelY - 4, 9, 5);
    ctx2.fillRect(-CAR_LENGTH / 2 + 3, wheelY - 1, 9, 5);
    ctx2.fillRect(CAR_LENGTH / 2 - 12, -wheelY - 4, 9, 5);
    ctx2.fillRect(CAR_LENGTH / 2 - 12, wheelY - 1, 9, 5);
    // Body: silhouette differs by car.
    ctx2.fillStyle = s.def.color;
    ctx2.strokeStyle = s.def.dark;
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    if (s.def.id === 'falcon') {
      ctx2.moveTo(CAR_LENGTH / 2 + 2, 0);
      ctx2.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2 + 2);
      ctx2.lineTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2 + 2);
      ctx2.lineTo(-CAR_LENGTH / 2, 0);
      ctx2.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2 - 2);
      ctx2.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2 - 2);
    } else if (s.def.id === 'badger') {
      roundRectPath(ctx2, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH - 2, CAR_WIDTH, 4);
    } else if (s.def.id === 'wasp') {
      ctx2.moveTo(CAR_LENGTH / 2, 0);
      ctx2.lineTo(CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2 + 4);
      ctx2.lineTo(-CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2 + 4);
      ctx2.lineTo(-CAR_LENGTH / 2 + 2, 0);
      ctx2.lineTo(-CAR_LENGTH / 2 + 6, CAR_WIDTH / 2 - 4);
      ctx2.lineTo(CAR_LENGTH / 2 - 10, CAR_WIDTH / 2 - 4);
    } else {
      ctx2.moveTo(CAR_LENGTH / 2 + 1, 0);
      ctx2.lineTo(CAR_LENGTH / 2 - 6, -CAR_WIDTH / 2 + 3);
      ctx2.lineTo(-CAR_LENGTH / 2 + 8, -CAR_WIDTH / 2 + 3);
      ctx2.lineTo(-CAR_LENGTH / 2 + 2, 0);
      ctx2.lineTo(-CAR_LENGTH / 2 + 8, CAR_WIDTH / 2 - 3);
      ctx2.lineTo(CAR_LENGTH / 2 - 6, CAR_WIDTH / 2 - 3);
    }
    ctx2.closePath();
    ctx2.fill();
    ctx2.stroke();
    // Cockpit and stripe.
    ctx2.fillStyle = 'rgba(20, 24, 34, 0.85)';
    roundRect(ctx2, -2, -6, 12, 12, 4);
    ctx2.fill();
    ctx2.fillStyle = s.def.dark;
    ctx2.fillRect(-CAR_LENGTH / 2 + 6, -2, 8, 4);
    if (s.boosting) {
      ctx2.fillStyle = 'rgba(255, 197, 61, 0.9)';
      ctx2.beginPath();
      ctx2.moveTo(-CAR_LENGTH / 2 - 2, -7);
      ctx2.lineTo(-CAR_LENGTH / 2 - 12, 0);
      ctx2.lineTo(-CAR_LENGTH / 2 - 2, 7);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.restore();
    // Player marker: a small gold triangle above the car.
    if (isPlayer) {
      ctx2.save();
      ctx2.translate(s.x, s.y - 34);
      ctx2.fillStyle = PALETTE.gold;
      ctx2.beginPath();
      ctx2.moveTo(0, 8);
      ctx2.lineTo(-7, -4);
      ctx2.lineTo(7, -4);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
  }

  function roundRect(ctx2, x, y, w, h, r) {
    roundRectPath(ctx2, x, y, w, h, r);
    ctx2.fill();
  }

  function roundRectPath(ctx2, x, y, w, h, r) {
    ctx2.beginPath();
    ctx2.moveTo(x + r, y);
    ctx2.lineTo(x + w - r, y);
    ctx2.arcTo(x + w, y, x + w, y + r, r);
    ctx2.lineTo(x + w, y + h - r);
    ctx2.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx2.lineTo(x + r, y + h);
    ctx2.arcTo(x, y + h, x, y + h - r, r);
    ctx2.lineTo(x, y + r);
    ctx2.arcTo(x, y, x + r, y, r);
    ctx2.closePath();
  }

  function drawMinimap(ctx2, track, cars, x, y, w, h) {
    const bounds = trackBounds(track);
    const scale = Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY));
    const ox = x + (w - (bounds.maxX - bounds.minX) * scale) / 2;
    const oy = y + (h - (bounds.maxY - bounds.minY) * scale) / 2;
    const map = (px, py) => [ox + (px - bounds.minX) * scale, oy + (py - bounds.minY) * scale];
    ctx2.save();
    ctx2.fillStyle = PALETTE.panel;
    roundRect(ctx2, x - 6, y - 6, w + 12, h + 12, 8);
    ctx2.fill();
    ctx2.beginPath();
    for (let i = 0; i <= track.samples.length; i += 1) {
      const [mx, my] = map(track.samples[i % track.samples.length][0], track.samples[i % track.samples.length][1]);
      if (i === 0) ctx2.moveTo(mx, my);
      else ctx2.lineTo(mx, my);
    }
    ctx2.strokeStyle = PALETTE.asphaltLight;
    ctx2.lineWidth = 3;
    ctx2.stroke();
    for (let i = 0; i < cars.length; i += 1) {
      const s = cars[i].state;
      const [mx, my] = map(s.x, s.y);
      ctx2.fillStyle = s.def.color;
      ctx2.beginPath();
      ctx2.arc(mx, my, i === 0 ? 5 : 4, 0, Math.PI * 2);
      ctx2.fill();
      if (i === 0) {
        ctx2.strokeStyle = PALETTE.gold;
        ctx2.lineWidth = 2;
        ctx2.stroke();
      }
    }
    ctx2.restore();
  }

  function panel(ctx2, x, y, w, h) {
    ctx2.fillStyle = PALETTE.panel;
    ctx2.strokeStyle = PALETTE.panelEdge;
    ctx2.lineWidth = 1;
    roundRect(ctx2, x, y, w, h, 10);
    ctx2.fill();
    ctx2.stroke();
  }

  function drawHUD(ctx2, race, track) {
    const player = race.cars[0].state;
    const position = race.positions.indexOf(0) + 1;
    const speedKmh = Math.round(Math.abs(player.speed) * 0.36);
    ctx2.textBaseline = 'alphabetic';
    // Top left: lap and position.
    panel(ctx2, 16, 16, 210, 84);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 13px ${FONT}`;
    ctx2.textAlign = 'left';
    ctx2.fillText('LAP', 32, 40);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 30px ${FONT}`;
    ctx2.fillText(`${Math.min(LAPS, race.playerLap)} / ${LAPS}`, 32, 72);
    ctx2.fillStyle = position === 1 ? PALETTE.gold : PALETTE.text;
    ctx2.font = `800 30px ${FONT}`;
    ctx2.textAlign = 'right';
    ctx2.fillText(ordinal(position), 210, 72);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 13px ${FONT}`;
    ctx2.fillText('POSITION', 150, 40);
    // Top centre: race time and best lap.
    ctx2.textAlign = 'center';
    panel(ctx2, VIEW.width / 2 - 130, 16, 260, 64);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 26px ${FONT}`;
    ctx2.fillText(formatTime(race.elapsed), VIEW.width / 2, 50);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 12px ${FONT}`;
    ctx2.fillText(`BEST LAP ${formatTime(race.bestLap)}   LAST ${formatTime(race.lastLap)}`, VIEW.width / 2, 70);
    // Top right: minimap.
    drawMinimap(ctx2, track, race.cars, VIEW.width - 216, 22, 184, 108);
    // Bottom right: speed and boost.
    panel(ctx2, VIEW.width - 216, VIEW.height - 100, 200, 84);
    ctx2.textAlign = 'right';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 40px ${FONT}`;
    ctx2.fillText(String(speedKmh), VIEW.width - 70, VIEW.height - 52);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 13px ${FONT}`;
    ctx2.fillText('km/h', VIEW.width - 28, VIEW.height - 52);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 11px ${FONT}`;
    ctx2.textAlign = 'left';
    ctx2.fillText('BOOST  [SHIFT]', VIEW.width - 200, VIEW.height - 30);
    ctx2.fillStyle = '#262c3a';
    roundRect(ctx2, VIEW.width - 200, VIEW.height - 24, 168, 8, 4);
    ctx2.fill();
    ctx2.fillStyle = player.boost > 0.99 ? PALETTE.gold : '#ff9a3d';
    roundRect(ctx2, VIEW.width - 200, VIEW.height - 24, 168 * Math.max(0, player.boost), 8, 4);
    ctx2.fill();
    // Wrong way warning.
    if (player.wrongWay && race.phase === PHASE_RACE) {
      ctx2.textAlign = 'center';
      ctx2.fillStyle = '#ff5a3c';
      ctx2.font = `800 34px ${FONT}`;
      ctx2.fillText('WRONG WAY!', VIEW.width / 2, 150);
    }
    // Drift hint.
    if (player.drifting) {
      ctx2.textAlign = 'center';
      ctx2.fillStyle = PALETTE.gold;
      ctx2.font = `800 18px ${FONT}`;
      ctx2.fillText('DRIFT!', VIEW.width / 2, VIEW.height - 120);
    }
  }

  function drawCountdown(ctx2, race) {
    const left = Math.max(0, race.countdown);
    const label = left > 2.2 ? '3' : left > 1.2 ? '2' : left > 0.2 ? '1' : 'GO!';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = label === 'GO!' ? PALETTE.gold : PALETTE.text;
    ctx2.font = `800 120px ${FONT}`;
    ctx2.fillText(label, VIEW.width / 2, VIEW.height / 2 - 40);
    // Lights.
    for (let i = 0; i < 3; i += 1) {
      const lit = left <= 3.2 - i;
      ctx2.fillStyle = lit ? '#ff3b30' : '#3a2a28';
      ctx2.beginPath();
      ctx2.arc(VIEW.width / 2 - 56 + i * 56, VIEW.height / 2 + 60, 20, 0, Math.PI * 2);
      ctx2.fill();
    }
  }

  function drawTitle(ctx2, view) {
    const track = view.track;
    ctx2.fillStyle = 'rgba(12, 10, 16, 0.55)';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.gold;
    ctx2.font = `800 64px ${FONT}`;
    ctx2.fillText('DUSTLINE GP', VIEW.width / 2, 108);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `600 20px ${FONT}`;
    ctx2.fillText('Sunset desert circuit racing — 3 laps, 4 cars, no brakes spared.', VIEW.width / 2, 142);
    // Track picker.
    ctx2.textAlign = 'left';
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `700 14px ${FONT}`;
    ctx2.fillText('TRACK  —  ← → to change', 120, 196);
    const trackDef = TRACKS[view.trackIndex];
    panel(ctx2, 120, 208, 400, 92);
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 26px ${FONT}`;
    ctx2.fillText(trackDef.name, 140, 248);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 15px ${FONT}`;
    ctx2.fillText(trackDef.blurb, 140, 276);
    // Track preview.
    drawMinimap(ctx2, track, [], 560, 196, 300, 116);
    // Car picker.
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `700 14px ${FONT}`;
    ctx2.fillText('YOUR CAR  —  ↑ ↓ to change', 120, 348);
    for (let i = 0; i < CARS.length; i += 1) {
      const car = CARS[i];
      const y = 360 + i * 64;
      const selected = i === view.carIndex;
      ctx2.fillStyle = selected ? 'rgba(255, 197, 61, 0.16)' : PALETTE.panel;
      ctx2.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
      ctx2.lineWidth = selected ? 2 : 1;
      roundRect(ctx2, 120, y, 560, 54, 10);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = car.color;
      roundRect(ctx2, 140, y + 17, 46, 20, 6);
      ctx2.fill();
      ctx2.fillStyle = 'rgba(20, 24, 34, 0.85)';
      roundRect(ctx2, 156, y + 22, 12, 10, 3);
      ctx2.fill();
      ctx2.fillStyle = PALETTE.text;
      ctx2.font = `800 20px ${FONT}`;
      ctx2.textAlign = 'left';
      ctx2.fillText(car.name, 206, y + 33);
      ctx2.fillStyle = PALETTE.muted;
      ctx2.font = `600 14px ${FONT}`;
      ctx2.fillText(car.blurb, 300, y + 33);
      if (selected) {
        ctx2.fillStyle = PALETTE.gold;
        ctx2.font = `800 16px ${FONT}`;
        ctx2.textAlign = 'right';
        ctx2.fillText('SELECTED', 660, y + 33);
      }
    }
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 24px ${FONT}`;
    ctx2.fillText('Press SPACE or click to race', VIEW.width / 2, 600);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 15px ${FONT}`;
    ctx2.fillText('Arrows / WASD drive · SPACE handbrake · SHIFT boost · R respawn · P pause · M mute', VIEW.width / 2, 634);
    const best = view.bestLap > 0 ? formatTime(view.bestLap) : '--:--.---';
    ctx2.fillText(`Best lap ${trackDef.name}: ${best}`, VIEW.width / 2, 660);
  }

  function drawFinished(ctx2, view) {
    const race = view.race;
    ctx2.fillStyle = 'rgba(12, 10, 16, 0.62)';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    const playerPos = race.positions.indexOf(0) + 1;
    ctx2.textAlign = 'center';
    ctx2.fillStyle = playerPos === 1 ? PALETTE.gold : PALETTE.text;
    ctx2.font = `800 54px ${FONT}`;
    ctx2.fillText(playerPos === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(playerPos)}`, VIEW.width / 2, 130);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 18px ${FONT}`;
    ctx2.fillText(`${race.track.def.name}  ·  ${LAPS} laps  ·  total ${formatTime(race.cars[0].state.finishTime || race.elapsed)}`, VIEW.width / 2, 164);
    panel(ctx2, VIEW.width / 2 - 280, 196, 560, 260);
    ctx2.textAlign = 'left';
    for (let place = 0; place < race.positions.length; place += 1) {
      const i = race.positions[place];
      const car = race.cars[i].state;
      const y = 240 + place * 52;
      ctx2.fillStyle = car.def.color;
      ctx2.beginPath();
      ctx2.arc(VIEW.width / 2 - 240, y - 6, 9, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
      ctx2.font = `800 22px ${FONT}`;
      ctx2.fillText(`${ordinal(place + 1)}  ${car.def.name}${i === 0 ? '  (YOU)' : ''}`, VIEW.width / 2 - 216, y);
      ctx2.fillStyle = PALETTE.muted;
      ctx2.font = `600 18px ${FONT}`;
      ctx2.textAlign = 'right';
      ctx2.fillText(car.finished ? formatTime(car.finishTime) : '—', VIEW.width / 2 + 240, y);
      ctx2.textAlign = 'left';
    }
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 22px ${FONT}`;
    ctx2.fillText('Press SPACE to race again', VIEW.width / 2, 500);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 15px ${FONT}`;
    ctx2.fillText('Arrows change car and track on the title screen.', VIEW.width / 2, 530);
  }

  function drawPaused(ctx2) {
    ctx2.fillStyle = 'rgba(12, 10, 16, 0.55)';
    ctx2.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx2.textAlign = 'center';
    ctx2.fillStyle = PALETTE.text;
    ctx2.font = `800 54px ${FONT}`;
    ctx2.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx2.fillStyle = PALETTE.muted;
    ctx2.font = `600 18px ${FONT}`;
    ctx2.fillText('Press P or SPACE to keep racing', VIEW.width / 2, VIEW.height / 2 + 40);
  }

  function drawSpeedLines(ctx2, speedRatio) {
    if (speedRatio < 0.55) return;
    const strength = (speedRatio - 0.55) / 0.45;
    ctx2.save();
    ctx2.strokeStyle = `rgba(245, 241, 230, ${0.4 * strength})`;
    ctx2.lineWidth = 2;
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2;
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2 + 0.35;
      const r1 = 300 + (i % 3) * 40;
      const r2 = r1 + 60 + strength * 70;
      ctx2.beginPath();
      ctx2.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1 * 0.7);
      ctx2.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2 * 0.7);
      ctx2.stroke();
    }
    ctx2.restore();
  }

  /**
   * Draw one frame. `view` is { race, screen, track, carIndex, trackIndex,
   * bestLap, muted }. The camera follows the player's car.
   */
  function draw(view) {
    const { race, track } = view;
    const player = race.cars[0].state;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    // Camera, clamped to the world.
    const bounds = trackBounds(track);
    const worldW = bounds.maxX - bounds.minX + track.halfWidth * 4;
    const worldH = bounds.maxY - bounds.minY + track.halfWidth * 4;
    const camX = Math.max(bounds.minX - track.halfWidth * 2, Math.min(bounds.maxX + track.halfWidth * 2 - VIEW.width, player.x - VIEW.width / 2));
    const camY = Math.max(bounds.minY - track.halfWidth * 2, Math.min(bounds.maxY + track.halfWidth * 2 - VIEW.height, player.y - VIEW.height / 2));
    const shake = player.bump > 0 ? player.bump * 4 : 0;
    ctx.save();
    ctx.translate(-camX + (Math.random() - 0.5) * shake, -camY + (Math.random() - 0.5) * shake);
    // Sand.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(bounds.minX - 400, bounds.minY - 400, worldW + 800, worldH + 800);
    for (const dot of dots) {
      ctx.fillStyle = dot.shade > 0.5 ? PALETTE.sandLight : PALETTE.sandDark;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const rock of rocks) {
      ctx.fillStyle = '#6e5136';
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, rock.r, rock.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawTrack(ctx, track);
    // Tyre marks.
    ctx.strokeStyle = PALETTE.tyre;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const mark of race.tyreMarks) {
      ctx.globalAlpha = Math.max(0, Math.min(0.55, mark.life / 14));
      ctx.beginPath();
      ctx.moveTo(mark.px, mark.py);
      ctx.lineTo(mark.x, mark.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Dust.
    for (const puff of race.dust) {
      ctx.fillStyle = PALETTE.dust;
      ctx.globalAlpha = Math.max(0, puff.life / 0.9) * 0.5;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Cars, rivals first so the player draws on top.
    for (let i = race.cars.length - 1; i >= 1; i -= 1) drawCar(ctx, race.cars[i], false);
    drawCar(ctx, race.cars[0], true);
    ctx.restore();
    // Speed lines and HUD sit in screen space.
    const speedRatio = Math.abs(player.speed) / player.def.topSpeed;
    if (view.screen === SCREEN_PLAY || view.screen === SCREEN_COUNTDOWN) drawSpeedLines(ctx, speedRatio);
    if (view.screen === SCREEN_PLAY || view.screen === SCREEN_COUNTDOWN || view.screen === SCREEN_PAUSED) {
      drawHUD(ctx, race, track);
    }
    if (view.screen === SCREEN_TITLE) drawTitle(ctx, view);
    else if (view.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, race);
    else if (view.screen === SCREEN_FINISHED) drawFinished(ctx, view);
    else if (view.screen === SCREEN_PAUSED) drawPaused(ctx);
    if (view.muted) {
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText('MUTED (M)', 16, VIEW.height - 16);
    }
  }

  return { draw, trackBounds };
}

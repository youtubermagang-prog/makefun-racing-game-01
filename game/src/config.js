// DUSTLINE GP — every tuning number, colour and track in one place.
// The world is a fixed-size desert (2600 x 1800); the camera follows the
// player's car, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LAPS = 3;

/** Cars on the grid: the player plus three AI rivals. */
export const FIELD_SIZE = 4;

/** Track half-width in world pixels; the racing line sits on the centreline. */
export const TRACK_HALF_WIDTH = 88;

/** How many resampled points make up a track's centreline. */
export const TRACK_SAMPLES = 420;

/**
 * The three cars the player can pick. Each plays differently: Falcon is fastest
 * on a straight but slides wide, Badger grips and launches hardest, Comet sits
 * between them. AI rivals drive the car the player did not pick, plus Wasp.
 */
export const CARS = [
  {
    id: 'comet',
    name: 'COMET',
    blurb: 'Balanced — quick everywhere.',
    color: '#37c8e8',
    dark: '#0f7ea6',
    topSpeed: 565,
    accel: 430,
    grip: 1.0,
    turn: 2.9,
  },
  {
    id: 'falcon',
    name: 'FALCON',
    blurb: 'Top speed — fastest on the straights.',
    color: '#ff5a3c',
    dark: '#b32a12',
    topSpeed: 625,
    accel: 380,
    grip: 0.88,
    turn: 2.6,
  },
  {
    id: 'badger',
    name: 'BADGER',
    blurb: 'Grip and launch — holds the tight line.',
    color: '#7ddc4a',
    dark: '#3f8f1d',
    topSpeed: 520,
    accel: 520,
    grip: 1.16,
    turn: 3.2,
  },
];

/** The fourth car, driven only by the AI. */
export const WASP = {
  id: 'wasp',
  name: 'WASP',
  color: '#c07bff',
  dark: '#7a3fd1',
  topSpeed: 560,
  accel: 420,
  grip: 1.0,
  turn: 2.85,
};

/** AI skill spread: each rival's target speed and corner nerve. */
export const AI_SKILL = [
  { speed: 0.99, nerve: 0.96 },
  { speed: 0.95, nerve: 1.0 },
  { speed: 0.92, nerve: 1.04 },
];

/**
 * Two tracks. Each is a closed loop of control points; a Catmull-Rom spline
 * turns them into a smooth centreline. The start/finish line sits on the
 * segment from the last point back to the first, so the grid forms on a
 * straight. Points are ordered clockwise around the loop.
 */
export const TRACKS = [
  {
    id: 'sunset',
    name: 'SUNSET LOOP',
    blurb: 'Fast sweepers, one tight hairpin.',
    points: [
      [420, 1380], [1050, 1420], [1750, 1380], [2150, 1180],
      [2320, 820], [2220, 460], [1850, 280], [1350, 330],
      [950, 240], [620, 330], [430, 640], [330, 1010],
    ],
  },
  {
    id: 'canyon',
    name: 'CANYON TWIST',
    blurb: 'S-curves and a chicane.',
    points: [
      [420, 420], [950, 360], [1380, 560], [1180, 950],
      [1420, 1240], [1960, 1160], [2240, 820], [2120, 420],
      [1680, 300], [1180, 560], [760, 760], [480, 700],
    ],
  },
];

export const PALETTE = {
  sand: '#c98f4e',
  sandDark: '#b57a3c',
  sandLight: '#d9a763',
  grass: '#8a6b3a',
  asphalt: '#3a3f4a',
  asphaltDark: '#323743',
  asphaltLight: '#454b59',
  kerbRed: '#d8402f',
  kerbWhite: '#f2ede2',
  line: '#f2ede2',
  panel: 'rgba(16, 18, 26, 0.82)',
  panelEdge: '#2c3242',
  text: '#f5f1e6',
  muted: '#b9b2a0',
  gold: '#ffc53d',
  tyre: 'rgba(20, 16, 12, 0.5)',
  dust: 'rgba(217, 167, 99, 0.55)',
  sky: '#1a1420',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best lap per track is kept between visits (this browser only). */
export const BEST_KEY = 'dustline-gp.best-lap';

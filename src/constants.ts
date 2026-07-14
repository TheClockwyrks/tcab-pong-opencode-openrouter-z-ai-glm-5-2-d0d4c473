// Carom — palette and visual constants (see specs/overview.md).

export const COLOR = {
  field: "#0b0e14",
  paddleOne: "#3ae7c4",
  paddleTwo: "#ff5c8a",
  ball: "#f2f5f7",
  obstacle: "#ffb454",
  net: "#243044",
  primary: "#e6edf3",
  secondary: "#8a94a6",
} as const;

// Logical playfield (specs/overview.md).
export const FIELD_W = 1280;
export const FIELD_H = 720;

// Paddle geometry (specs/playfield.md).
export const PADDLE_W = 16;
export const PADDLE_H = 110;
export const PADDLE_HALF_H = PADDLE_H / 2; // 55
export const PADDLE_SPEED = 720; // logical px/s

// Paddle x ranges.
export const PADDLE_ONE_X = 48; // center x of left paddle = 56 -> spans [48,64]
export const PADDLE_TWO_X = 1232; // center x of right paddle = 1224 -> spans [1216,1232]
export const PADDLE_MIN_CY = 55;
export const PADDLE_MAX_CY = 665;

// Ball (specs/playfield.md).
export const BALL_RADIUS = 11;
export const SERVE_SPEED = 520;
export const SPEED_MULT = 1.04;
export const SPEED_CAP = 980;

// Obstacles (specs/playfield.md & specs/obstacles.md).
export const OBS_W = 20;
export const OBS_H = 140;
export const OBS_HW = 10;
export const OBS_HH = 70;
export const OBSTACLE_A = { x: 490, y: 220 };
export const OBSTACLE_B = { x: 790, y: 500 };

// Center net (specs/playfield.md).
export const NET_X = 640;

// Physics (specs/physics.md).
export const PHYSICS_HZ = 120;
export const PHYSICS_DT = 1 / PHYSICS_HZ;

// Spin (specs/physics.md).
export const SPIN_CLAMP = 900;
export const SPIN_PADDLE_FACTOR = 0.85;
export const SPIN_HALF_LIFE = 0.8; // seconds

// Serving (specs/balls.md).
export const COUNTDOWN_SECONDS = 1.0;

// Match (specs/flow.md).
export const WIN_SCORE = 11;
export const WIN_MARGIN = 2;

// AI (specs/modes.md).
export const AI_MAX_SPEED = 560;
export const AI_REACTION = 0.12; // seconds
export const AI_DEADZONE = 10;
export const AI_CENTER = 360;

// Audio context lazy init note (no constants needed).

// Fonts.
export const FONT_STACK =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

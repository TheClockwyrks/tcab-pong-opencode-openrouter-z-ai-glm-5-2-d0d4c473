// Carom — game entities: paddles, ball, obstacles.
// Geometry from specs/playfield.md and specs/obstacles.md.

import {
  BALL_RADIUS,
  OBSTACLE_A,
  OBSTACLE_B,
  OBS_HH,
  OBS_HW,
  PADDLE_H,
  PADDLE_HALF_H,
  PADDLE_MAX_CY,
  PADDLE_MIN_CY,
  PADDLE_W,
  SERVE_SPEED,
  SPEED_CAP,
  SPEED_MULT,
  SPIN_CLAMP,
  SPIN_PADDLE_FACTOR,
} from "./constants";

export interface Vec {
  x: number;
  y: number;
}

export interface Obstacle {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

export const OBSTACLES: Obstacle[] = [
  { x: OBSTACLE_A.x, y: OBSTACLE_A.y, hw: OBS_HW, hh: OBS_HH },
  { x: OBSTACLE_B.x, y: OBSTACLE_B.y, hw: OBS_HW, hh: OBS_HH },
];

export class Paddle {
  cx: number;
  cy: number;
  w = PADDLE_W;
  h = PADDLE_H;
  vy = 0; // current vertical velocity (logical px/s)
  color: string;

  constructor(cx: number, cy: number, color: string) {
    this.cx = cx;
    this.cy = cy;
    this.color = color;
  }

  get halfW(): number {
    return this.w / 2;
  }
  get halfH(): number {
    return PADDLE_HALF_H;
  }

  get top(): number {
    return this.cy - this.halfH;
  }
  get bottom(): number {
    return this.cy + this.halfH;
  }
  get left(): number {
    return this.cx - this.halfW;
  }
  get right(): number {
    return this.cx + this.halfW;
  }

  setTargetY(direction: number, speed: number, dt: number): void {
    // direction: -1 up, 0 stop, +1 down
    this.vy = direction * speed;
    if (direction !== 0) {
      this.cy += this.vy * dt;
    }
    if (this.cy < PADDLE_MIN_CY) this.cy = PADDLE_MIN_CY;
    if (this.cy > PADDLE_MAX_CY) this.cy = PADDLE_MAX_CY;
    if (this.cy === PADDLE_MIN_CY || this.cy === PADDLE_MAX_CY) {
      if (direction !== 0) this.vy = 0;
    }
  }

  reset(cy: number): void {
    this.cy = cy;
    this.vy = 0;
  }
}

export class Ball {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  r = BALL_RADIUS;
  spin = 0;
  // Trail samples: recent positions with timestamps.
  trail: { x: number; y: number; t: number }[] = [];
  speed = SERVE_SPEED;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  get speedMag(): number {
    return Math.hypot(this.vx, this.vy);
  }

  reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.spin = 0;
    this.trail = [];
    this.speed = SERVE_SPEED;
  }

  /** Serve toward a direction; angle within +/-30deg of horizontal. */
  serve(towardRight: boolean, angleDeg: number): void {
    const a = (angleDeg * Math.PI) / 180;
    const dir = towardRight ? 1 : -1;
    this.vx = dir * SERVE_SPEED * Math.cos(a);
    this.vy = SERVE_SPEED * Math.sin(a);
    this.speed = SERVE_SPEED;
    this.spin = 0;
    this.trail = [];
  }

  /** Apply spin acceleration perpendicular to travel, then decay spin. */
  applySpin(dt: number): void {
    if (this.spin === 0) return;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 1e-6) {
      // Direction of travel unit vector.
      const ux = this.vx / sp;
      const uy = this.vy / sp;
      // Perpendicular (rotate +90deg): (-uy, ux).
      const nx = -uy;
      const ny = ux;
      // Lateral acceleration magnitude = |spin|, sign determines side.
      const acc = this.spin; // signed
      this.vx += nx * acc * dt;
      this.vy += ny * acc * dt;
    }
    // Decay: half every 0.8s.
    const factor = Math.pow(0.5, dt / 0.8);
    this.spin *= factor;
    if (Math.abs(this.spin) < 1) this.spin = 0;
  }

  /** Record a trail sample at time t. */
  pushTrail(t: number): void {
    this.trail.push({ x: this.x, y: this.y, t });
    // Keep ~0.14s of motion.
    const windowMs = 0.14;
    while (this.trail.length > 0 && t - this.trail[0].t > windowMs) {
      this.trail.shift();
    }
    // Cap length to avoid runaway.
    if (this.trail.length > 200) this.trail.shift();
  }

  /** On paddle hit: reflect, change speed, impart spin. */
  paddleHit(paddle: Paddle, towardRight: boolean): void {
    const offset = clamp((this.y - paddle.cy) / PADDLE_HALF_H, -1, 1);
    const theta = offset * (55 * Math.PI) / 180; // up to 55deg
    this.speed = Math.min(this.speed * SPEED_MULT, SPEED_CAP);
    const dir = towardRight ? 1 : -1;
    this.vx = dir * this.speed * Math.cos(theta);
    this.vy = this.speed * Math.sin(theta);
    // Spin from paddle motion.
    this.spin += paddle.vy * SPIN_PADDLE_FACTOR;
    this.spin = clamp(this.spin, -SPIN_CLAMP, SPIN_CLAMP);
    this.trail = [];
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

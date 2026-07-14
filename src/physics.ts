// Carom — physics & collision (specs/physics.md, specs/obstacles.md).
// Fixed timestep (120 Hz), swept enough via small dt to prevent tunneling.

import { FIELD_H, FIELD_W } from "./constants";
import {
  Ball,
  OBSTACLES,
  Obstacle,
  Paddle,
  clamp,
} from "./entities";

export interface CollisionEvents {
  paddleHit: () => void;
  wallBounce: () => void;
  obstacleBounce: () => void;
}

export type Goal = "none" | "left" | "right";

/**
 * Advance one physics step (dt seconds). Returns a goal if scored this step.
 */
export function stepBall(
  ball: Ball,
  left: Paddle,
  right: Paddle,
  dt: number,
  events: CollisionEvents
): Goal {
  // 1. Apply spin acceleration to velocity, then decay spin.
  ball.applySpin(dt);

  // 2. Advance position.
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // 3. Resolve collisions.
  resolveWalls(ball, events);
  resolveObstacles(ball, events);
  resolvePaddle(ball, left, false, events);
  resolvePaddle(ball, right, true, events);

  // 4. Check goal. Per specs/playfield.md: ball past the right edge (x>1280)
  // scores for player one; past the left edge (x<0) scores for player two.
  if (ball.x - ball.r > FIELD_W) return "right"; // ball escaped right edge
  if (ball.x + ball.r < 0) return "left"; // ball escaped left edge

  return "none";
}

function resolveWalls(ball: Ball, events: CollisionEvents): void {
  if (ball.y - ball.r < 0) {
    ball.y = ball.r;
    if (ball.vy < 0) {
      ball.vy = -ball.vy;
      events.wallBounce();
    }
  } else if (ball.y + ball.r > FIELD_H) {
    ball.y = FIELD_H - ball.r;
    if (ball.vy > 0) {
      ball.vy = -ball.vy;
      events.wallBounce();
    }
  }
}

function resolvePaddle(
  ball: Ball,
  paddle: Paddle,
  isRight: boolean,
  events: CollisionEvents
): void {
  // AABB vs circle overlap, only when moving toward the paddle.
  const r = ball.r;
  const overlapX = isRight
    ? ball.x + r > paddle.left && ball.x - r < paddle.right
    : ball.x - r < paddle.right && ball.x + r > paddle.left;
  if (!overlapX) return;
  if (ball.y + r < paddle.top || ball.y - r > paddle.bottom) return;

  const movingToward = isRight ? ball.vx > 0 : ball.vx < 0;
  if (!movingToward) return;

  // Push ball out of paddle along x.
  if (isRight) {
    ball.x = paddle.left - r;
  } else {
    ball.x = paddle.right + r;
  }
  ball.paddleHit(paddle, !isRight);
  events.paddleHit();
}

function resolveObstacles(ball: Ball, events: CollisionEvents): void {
  for (const obs of OBSTACLES) {
    resolveObstacle(ball, obs, events);
  }
}

function resolveObstacle(
  ball: Ball,
  obs: Obstacle,
  events: CollisionEvents
): void {
  // Closest point on AABB to circle center.
  const cx = clamp(ball.x, obs.x - obs.hw, obs.x + obs.hw);
  const cy = clamp(ball.y, obs.y - obs.hh, obs.y + obs.hh);
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distSq = dx * dx + dy * dy;
  const r = ball.r;
  if (distSq > r * r) return;

  // Determine if center is inside the box (deep overlap) -> push along min axis.
  const insideX = ball.x > obs.x - obs.hw && ball.x < obs.x + obs.hw;
  const insideY = ball.y > obs.y - obs.hh && ball.y < obs.y + obs.hh;
  let nx: number;
  let ny: number;
  let pen: number;

  if (insideX && insideY) {
    // Center inside the box: push out along the axis of least penetration.
    const penLeft = ball.x - (obs.x - obs.hw);
    const penRight = obs.x + obs.hw - ball.x;
    const penTop = ball.y - (obs.y - obs.hh);
    const penBot = obs.y + obs.hh - ball.y;
    const minPen = Math.min(penLeft, penRight, penTop, penBot);
    if (minPen === penLeft) {
      nx = -1;
      ny = 0;
      pen = penLeft + r;
      ball.x = obs.x - obs.hw - r;
      if (ball.vx > 0) ball.vx = -ball.vx;
    } else if (minPen === penRight) {
      nx = 1;
      ny = 0;
      pen = penRight + r;
      ball.x = obs.x + obs.hw + r;
      if (ball.vx < 0) ball.vx = -ball.vx;
    } else if (minPen === penTop) {
      nx = 0;
      ny = -1;
      pen = penTop + r;
      ball.y = obs.y - obs.hh - r;
      if (ball.vy > 0) ball.vy = -ball.vy;
    } else {
      nx = 0;
      ny = 1;
      pen = penBot + r;
      ball.y = obs.y + obs.hh + r;
      if (ball.vy < 0) ball.vy = -ball.vy;
    }
    void nx;
    void ny;
    void pen;
    events.obstacleBounce();
    return;
  }

  // Center outside the box but overlapping corner/face.
  const dist = Math.sqrt(distSq) || 1e-6;
  nx = dx / dist;
  ny = dy / dist;
  // Push out to surface.
  const push = r - dist;
  ball.x += nx * push;
  ball.y += ny * push;
  // Reflect velocity along normal.
  const vdotn = ball.vx * nx + ball.vy * ny;
  if (vdotn < 0) {
    ball.vx -= 2 * vdotn * nx;
    ball.vy -= 2 * vdotn * ny;
    events.obstacleBounce();
  }
}

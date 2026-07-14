// Carom — AI opponent (specs/modes.md).
// Controls the right paddle in Solo. Competent but beatable:
// max 560 px/s, ~0.12s reaction delay, 10px deadzone, eases to center when ball moves away.

import { AI_CENTER, AI_DEADZONE, AI_MAX_SPEED, AI_REACTION } from "./constants";
import { Ball, Paddle } from "./entities";

export class AI {
  private reactionTimer = 0;
  private targetY = AI_CENTER;

  /**
   * Update the AI. `ballMovingTowardAi` true when ball.vx > 0.
   * Returns a direction (-1/0/+1) for paddle.setTargetY.
   */
  update(ball: Ball, paddle: Paddle, dt: number): number {
    const towardAi = ball.vx > 0;

    if (towardAi) {
      // Track ball y with reaction delay.
      this.reactionTimer += dt;
      if (this.reactionTimer >= AI_REACTION) {
        this.targetY = ball.y;
        this.reactionTimer = 0;
      }
    } else {
      // Ease back toward center.
      this.targetY = AI_CENTER;
      this.reactionTimer = 0;
    }

    const diff = this.targetY - paddle.cy;
    if (Math.abs(diff) <= AI_DEADZONE) return 0;
    return diff > 0 ? 1 : -1;
  }

  get speed(): number {
    return AI_MAX_SPEED;
  }

  reset(): void {
    this.reactionTimer = 0;
    this.targetY = AI_CENTER;
  }
}

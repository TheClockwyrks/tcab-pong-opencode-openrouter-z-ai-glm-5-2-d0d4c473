// Carom — Canvas 2D rendering (specs/overview.md visual design).
// All drawing in logical 1280x720 space; the canvas is scaled by the engine.

import {
  BALL_RADIUS,
  COLOR,
  FIELD_H,
  FIELD_W,
  FONT_STACK,
  NET_X,
  WIN_MARGIN,
  WIN_SCORE,
} from "./constants";
import { Ball, OBSTACLES, Paddle } from "./entities";

export type StateName =
  | "title"
  | "howto"
  | "match"
  | "countdown"
  | "paused"
  | "matchover";

export interface MenuState {
  items: string[];
  selected: number;
}

export interface MatchHud {
  modeLabel: string;
  scoreOne: number;
  scoreTwo: number;
  muted: boolean;
}

export interface MatchOverInfo {
  winnerLabel: string;
  winnerColor: string;
  scoreOne: number;
  scoreTwo: number;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function glowRect(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  color: string,
  glow: number
): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, Math.min(w, h) / 2);
  ctx.fill();
  ctx.restore();
}

export function drawField(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLOR.field;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Subtle border glow along the field.
  ctx.save();
  ctx.strokeStyle = "rgba(58,231,196,0.05)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FIELD_W - 2, FIELD_H - 2);
  ctx.restore();

  // Dashed center net.
  ctx.save();
  ctx.strokeStyle = COLOR.net;
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 18]);
  ctx.beginPath();
  ctx.moveTo(NET_X, 0);
  ctx.lineTo(NET_X, FIELD_H);
  ctx.stroke();
  ctx.restore();
}

export function drawPaddle(ctx: CanvasRenderingContext2D, p: Paddle): void {
  glowRect(ctx, p.cx, p.cy, p.w, p.h, p.color, 18);
}

export function drawObstacles(ctx: CanvasRenderingContext2D): void {
  for (const o of OBSTACLES) {
    glowRect(ctx, o.x, o.y, o.hw * 2, o.hh * 2, COLOR.obstacle, 16);
  }
}

export function drawBall(ctx: CanvasRenderingContext2D, ball: Ball): void {
  // Trail: smooth, tapering, fading comet following recent path.
  drawTrail(ctx, ball);

  // Ball glow.
  ctx.save();
  ctx.shadowColor = COLOR.ball;
  ctx.shadowBlur = 16;
  ctx.fillStyle = COLOR.ball;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrail(ctx: CanvasRenderingContext2D, ball: Ball): void {
  const trail = ball.trail;
  if (trail.length < 2) return;
  const now = trail[trail.length - 1].t;
  const windowMs = 0.14;
  const n = trail.length;

  // Build a smooth stroke with varying width/alpha by drawing segments.
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = COLOR.ball;
  ctx.shadowColor = COLOR.ball;
  ctx.shadowBlur = 10;

  for (let i = 1; i < n; i++) {
    const age = now - trail[i].t;
    const a = 1 - age / windowMs; // 0..1, newest ~1
    if (a <= 0) continue;
    const width = BALL_RADIUS * 2 * a; // taper: widest at ball
    const alpha = 0.55 * a * a; // fade older end
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
    ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHud(ctx: CanvasRenderingContext2D, hud: MatchHud): void {
  ctx.save();
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  ctx.font = `700 76px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.primary;
  // Score one near x=520, score two near x=760, tops near y=40.
  ctx.globalAlpha = 0.92;
  ctx.fillText(String(hud.scoreOne), 520, 40);
  ctx.fillText(String(hud.scoreTwo), 760, 40);

  // Mode label top-left, dim.
  ctx.textAlign = "left";
  ctx.font = `600 20px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  ctx.globalAlpha = 0.8;
  ctx.fillText(hud.modeLabel, 28, 36);

  // Mute indicator top-right.
  ctx.textAlign = "right";
  ctx.font = `600 16px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  ctx.fillText(hud.muted ? "MUTED [M]" : "SOUND [M]", FIELD_W - 28, 38);

  // First-to/win-by hint at bottom center, dim.
  ctx.textAlign = "center";
  ctx.font = `500 14px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  ctx.globalAlpha = 0.55;
  ctx.fillText(
    `FIRST TO ${WIN_SCORE} · WIN BY ${WIN_MARGIN}`,
    FIELD_W / 2,
    FIELD_H - 30
  );
  ctx.restore();
}

function dimOverlay(ctx: CanvasRenderingContext2D, alpha = 0.55): void {
  ctx.save();
  ctx.fillStyle = `rgba(11,14,20,${alpha})`;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.restore();
}

export function drawTitle(
  ctx: CanvasRenderingContext2D,
  menu: MenuState,
  t: number
): void {
  // Faded field furniture behind.
  ctx.save();
  ctx.globalAlpha = 0.35;
  drawField(ctx);
  ctx.restore();

  // Title CAROM with neon glow.
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 132px ${FONT_STACK}`;
  ctx.shadowColor = COLOR.paddleOne;
  ctx.shadowBlur = 28;
  ctx.fillStyle = COLOR.primary;
  ctx.fillText("CAROM", FIELD_W / 2, 220);
  ctx.restore();

  // Tagline.
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 26px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  // gentle pulsing.
  const pulse = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.2));
  ctx.globalAlpha = pulse;
  ctx.fillText("NEON PADDLE DUEL", FIELD_W / 2, 280);
  ctx.restore();

  // Menu.
  drawMenu(ctx, menu, FIELD_W / 2, 410, 56);

  // Footer hint.
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 16px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  ctx.globalAlpha = 0.7;
  ctx.fillText("UP / DOWN · ENTER · ESC", FIELD_W / 2, FIELD_H - 44);
  ctx.restore();
}

function drawMenu(
  ctx: CanvasRenderingContext2D,
  menu: MenuState,
  cx: number,
  startY: number,
  spacing: number
): void {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < menu.items.length; i++) {
    const selected = i === menu.selected;
    const y = startY + i * spacing;
    ctx.font = `${selected ? "700" : "500"} 34px ${FONT_STACK}`;
    if (selected) {
      ctx.fillStyle = COLOR.paddleOne;
      ctx.shadowColor = COLOR.paddleOne;
      ctx.shadowBlur = 18;
      // arrow markers.
      ctx.fillText(`▶  ${menu.items[i]}  ◀`, cx, y);
    } else {
      ctx.fillStyle = COLOR.secondary;
      ctx.shadowBlur = 0;
      ctx.fillText(menu.items[i], cx, y);
    }
  }
  ctx.restore();
}

export function drawHowTo(ctx: CanvasRenderingContext2D): void {
  dimOverlay(ctx, 0.7);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 56px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.primary;
  ctx.shadowColor = COLOR.paddleOne;
  ctx.shadowBlur = 18;
  ctx.fillText("HOW TO PLAY", FIELD_W / 2, 96);

  ctx.shadowBlur = 0;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `500 22px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.primary;

  const lines: string[] = [
    "Move your paddle with W / S  (or Up / Down in Solo).",
    "",
    "Keep the ball off your wall. A point is yours when the",
    "ball passes your opponent's edge.",
    "",
    "SPIN — the signature mechanic:",
    "  Swipe the paddle as you hit the ball to curve its flight.",
    "  A moving paddle bends the ball; a still one strikes flat.",
    "  Spin decays to half every 0.8 s.",
    "",
    "OBSTACLES — two fixed bars bank the ball; bounce shots",
    "  around them to wrong-foot your rival.",
    "",
    "First to 11, win by 2.",
    "",
    "In match:  ESC or P to pause   ·   M to mute.",
  ];
  const startX = 230;
  let y = 170;
  for (const ln of lines) {
    ctx.fillStyle = ln.endsWith(":") ? COLOR.paddleOne : COLOR.primary;
    ctx.fillText(ln, startX, y);
    y += 30;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.secondary;
  ctx.fillText("ESC — back to menu", FIELD_W / 2, FIELD_H - 50);
  ctx.restore();
}

export function drawCountdown(
  ctx: CanvasRenderingContext2D,
  remaining: number
): void {
  // Light overlay over the live field.
  ctx.save();
  ctx.fillStyle = "rgba(11,14,20,0.35)";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 120px ${FONT_STACK}`;
  ctx.shadowColor = COLOR.paddleOne;
  ctx.shadowBlur = 26;
  ctx.fillStyle = COLOR.primary;
  const n = Math.ceil(remaining);
  ctx.fillText(n > 0 ? String(n) : "GO", FIELD_W / 2, FIELD_H / 2);
  ctx.restore();
}

export function drawPaused(
  ctx: CanvasRenderingContext2D,
  menu: MenuState
): void {
  dimOverlay(ctx, 0.6);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 64px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.primary;
  ctx.shadowColor = COLOR.paddleOne;
  ctx.shadowBlur = 18;
  ctx.fillText("PAUSED", FIELD_W / 2, 230);
  ctx.restore();
  drawMenu(ctx, menu, FIELD_W / 2, 360, 56);
}

export function drawMatchOver(
  ctx: CanvasRenderingContext2D,
  info: MatchOverInfo,
  menu: MenuState
): void {
  dimOverlay(ctx, 0.62);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = `800 64px ${FONT_STACK}`;
  ctx.fillStyle = info.winnerColor;
  ctx.shadowColor = info.winnerColor;
  ctx.shadowBlur = 22;
  ctx.fillText(`${info.winnerLabel} WINS`, FIELD_W / 2, 220);

  ctx.shadowBlur = 0;
  ctx.font = `700 88px ${FONT_STACK}`;
  ctx.fillStyle = COLOR.primary;
  ctx.fillText(
    `${info.scoreOne}  :  ${info.scoreTwo}`,
    FIELD_W / 2,
    330
  );

  ctx.restore();
  drawMenu(ctx, menu, FIELD_W / 2, 470, 56);
}

export { roundRect };

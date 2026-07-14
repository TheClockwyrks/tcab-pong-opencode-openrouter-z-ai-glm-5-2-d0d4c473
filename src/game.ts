// Carom — game engine: state machine, match flow, controls, rendering loop.

import { AI } from "./ai";
import { AudioEngine } from "./audio";
import {
  AI_CENTER,
  BALL_RADIUS,
  COUNTDOWN_SECONDS,
  FIELD_H,
  FIELD_W,
  PADDLE_MAX_CY,
  PADDLE_ONE_X,
  PADDLE_TWO_X,
  PADDLE_SPEED,
  PHYSICS_DT,
  WIN_MARGIN,
  WIN_SCORE,
} from "./constants";
import { Ball, Paddle, clamp } from "./entities";
import { Input } from "./input";
import {
  MatchHud,
  MatchOverInfo,
  MenuState,
  drawBall,
  drawCountdown,
  drawField,
  drawHowTo,
  drawHud,
  drawMatchOver,
  drawObstacles,
  drawPaddle,
  drawPaused,
  drawTitle,
} from "./render";
import { CollisionEvents, Goal, stepBall } from "./physics";

type Mode = "solo" | "versus";

interface MatchData {
  mode: Mode;
  scoreOne: number;
  scoreTwo: number;
  left: Paddle;
  right: Paddle;
  ball: Ball;
  ai: AI;
  countdown: number; // remaining seconds
  countdownActive: boolean;
  serveTowardRight: boolean; // who gets served toward
  started: boolean;
  winner: 0 | 1 | 2 | null; // 0 = none
  matchTime: number;
}

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input = new Input();
  private audio = new AudioEngine();

  private state: State = "title";
  private menu: MenuState;
  private match: MatchData | null = null;
  private matchOver: MatchOverInfo | null = null;
  private modeLabel = "SOLO";

  private cssW = FIELD_W;
  private cssH = FIELD_H;
  private offsetX = 0;
  private offsetY = 0;

  private accumulator = 0;
  private lastTime = 0;
  private running = false;
  private rafId = 0;
  private globalTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D not available");
    this.ctx = ctx;
    this.menu = { items: ["SOLO", "VERSUS", "HOW TO PLAY"], selected: 0 };
  }

  /** Current game state (exposed for verification tooling only). */
  get currentState(): string {
    return this.state;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.input.attach(window);
    this.attachResize();
    this.resize();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.input.detach(window);
    window.removeEventListener("resize", this.onResize);
  }

  // ---- layout ----
  private attachResize(): void {
    window.addEventListener("resize", this.onResize);
  }
  private onResize = () => this.resize();

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(FIELD_W * dpr);
    this.canvas.height = Math.round(FIELD_H * dpr);
    // CSS size to fit while preserving 16:9, letterboxed.
    const scale = Math.min(w / FIELD_W, h / FIELD_H);
    this.cssW = FIELD_W * scale;
    this.cssH = FIELD_H * scale;
    this.offsetX = (w - this.cssW) / 2;
    this.offsetY = (h - this.cssH) / 2;
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
    this.canvas.style.position = "absolute";
    this.canvas.style.left = `${this.offsetX}px`;
    this.canvas.style.top = `${this.offsetY}px`;
    // Render in logical pixels by setting transform each frame.
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---- main loop ----
  private frame = (now: number) => {
    if (!this.running) return;
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.25) dt = 0.25; // clamp after tab switch
    this.globalTime += dt;
    this.update(dt);
    this.render();
    this.input.endFrame();
    this.rafId = requestAnimationFrame(this.frame);
  };

  private update(dt: number): void {
    switch (this.state) {
      case "title":
        this.updateMenu(() => {
          const sel = this.menu.selected;
          if (sel === 0) this.startMatch("solo");
          else if (sel === 1) this.startMatch("versus");
          else this.state = "howto";
        });
        // mute toggle.
        if (this.input.justPressed("KeyM")) {
          this.audio.toggleMute();
        }
        break;
      case "howto":
        if (this.input.justPressed("KeyM")) this.audio.toggleMute();
        if (
          this.input.justPressedAny("Escape", "Enter", "Space")
        ) {
          this.audio.menuConfirm();
          this.state = "title";
        }
        break;
      case "match":
        this.updateMatchControls(dt, true);
        this.stepPhysics(dt);
        break;
      case "countdown":
        this.updateMatchControls(dt, true);
        if (this.match) {
          this.match.countdown -= dt;
          this.match.matchTime += dt;
          if (this.match.countdown <= 0) {
            this.launchServe();
          }
        }
        break;
      case "paused":
        this.updatePauseMenu();
        break;
      case "matchover":
        this.menu.items = ["PLAY AGAIN", "MENU"];
        if (this.input.justPressed("KeyM")) this.audio.toggleMute();
        if (this.input.justPressed("Escape")) {
          this.audio.menuConfirm();
          this.toTitle();
          break;
        }
        this.updateMenu(() => {
          const sel = this.menu.selected;
          if (sel === 0) this.startMatch(this.match?.mode ?? "solo");
          else this.toTitle();
        });
        break;
    }
  }

  // ---- menu handling ----
  private updateMenu(confirm: () => void): void {
    const menu = this.menu;
    const len = menu.items.length;
    if (this.input.justPressedAny("ArrowUp", "KeyW")) {
      menu.selected = (menu.selected - 1 + len) % len;
      this.audio.menuMove();
    }
    if (this.input.justPressedAny("ArrowDown", "KeyS")) {
      menu.selected = (menu.selected + 1) % len;
      this.audio.menuMove();
    }
    if (this.input.justPressedAny("Enter", "Space")) {
      this.audio.menuConfirm();
      confirm();
    }
  }

  private updatePauseMenu(): void {
    if (!this.match) return;
    this.menu.items = ["RESUME", "RESTART", "QUIT TO MENU"];
    const len = this.menu.items.length;
    if (this.input.justPressedAny("ArrowUp", "KeyW")) {
      this.menu.selected = (this.menu.selected - 1 + len) % len;
      this.audio.menuMove();
    }
    if (this.input.justPressedAny("ArrowDown", "KeyS")) {
      this.menu.selected = (this.menu.selected + 1) % len;
      this.audio.menuMove();
    }
    if (this.input.justPressedAny("Enter", "Space")) {
      this.audio.menuConfirm();
      const sel = this.menu.selected;
      if (sel === 0) {
        this.state = "match";
      } else if (sel === 1) {
        this.startMatch(this.match.mode);
      } else {
        this.toTitle();
      }
    }
    if (this.input.justPressedAny("Escape", "KeyP")) {
      this.state = "match";
    }
    if (this.input.justPressed("KeyM")) {
      this.audio.toggleMute();
    }
  }

  // ---- match setup ----
  private startMatch(mode: Mode): void {
    this.audio.unlock();
    const left = new Paddle(PADDLE_ONE_X + 8, 360, "#3ae7c4");
    const right = new Paddle(PADDLE_TWO_X - 8, 360, "#ff5c8a");
    // center x: left paddle spans [48,64] -> cx=56; right spans [1216,1232] -> cx=1224
    left.cx = 56;
    right.cx = 1224;
    left.reset(360);
    right.reset(360);
    const ball = new Ball(640, 360);
    const ai = new AI();
    ai.reset();
    this.match = {
      mode,
      scoreOne: 0,
      scoreTwo: 0,
      left,
      right,
      ball,
      ai,
      countdown: COUNTDOWN_SECONDS,
      countdownActive: true,
      serveTowardRight: false, // first serve toward player one (left)
      started: false,
      winner: null,
      matchTime: 0,
    };
    this.modeLabel = mode === "solo" ? "SOLO" : "VERSUS";
    this.menu = { items: ["PLAY AGAIN", "MENU"], selected: 0 };
    this.state = "countdown";
  }

  private toTitle(): void {
    this.match = null;
    this.matchOver = null;
    this.menu = { items: ["SOLO", "VERSUS", "HOW TO PLAY"], selected: 0 };
    this.state = "title";
  }

  private launchServe(): void {
    const m = this.match;
    if (!m) return;
    m.countdownActive = false;
    // angle within +/-30deg, small vertical component.
    // Pick a deterministic-ish angle that varies per serve using match time.
    const seed = Math.sin(m.matchTime * 13.37 + m.scoreOne * 1.1 + m.scoreTwo * 2.3);
    const angle = (seed * 30); // -30..30 deg
    const towardRight = m.serveTowardRight;
    m.ball.serve(towardRight, angle);
    this.state = "match";
  }

  // ---- match controls ----
  private updateMatchControls(dt: number, runPhysics: boolean): void {
    const m = this.match;
    if (!m) return;
    void runPhysics;

    // Pause toggle (edge).
    if (this.input.justPressedAny("Escape", "KeyP")) {
      this.menu = { items: ["RESUME", "RESTART", "QUIT TO MENU"], selected: 0 };
      this.state = "paused";
      return;
    }
    if (this.input.justPressed("KeyM")) {
      this.audio.toggleMute();
    }

    // Player one (left): W/S always; Up/Down also in solo.
    const p1Up =
      this.input.anyDown("KeyW") ||
      (m.mode === "solo" && this.input.anyDown("ArrowUp"));
    const p1Down =
      this.input.anyDown("KeyS") ||
      (m.mode === "solo" && this.input.anyDown("ArrowDown"));
    let dir1 = 0;
    if (p1Up && !p1Down) dir1 = -1;
    else if (p1Down && !p1Up) dir1 = 1;
    m.left.setTargetY(dir1, PADDLE_SPEED, dt);

    if (m.mode === "versus") {
      let dir2 = 0;
      if (this.input.anyDown("ArrowUp") && !this.input.anyDown("ArrowDown"))
        dir2 = -1;
      else if (
        this.input.anyDown("ArrowDown") && !this.input.anyDown("ArrowUp")
      )
        dir2 = 1;
      m.right.setTargetY(dir2, PADDLE_SPEED, dt);
    } else {
      const dir2 = m.ai.update(m.ball, m.right, dt);
      m.right.setTargetY(dir2, m.ai.speed, dt);
    }
  }

  private stepPhysics(dt: number): void {
    const m = this.match;
    if (!m) return;
    this.accumulator += dt;
    // Fixed timestep.
    let steps = 0;
    const maxSteps = 240; // safety
    while (this.accumulator >= PHYSICS_DT && steps < maxSteps) {
      this.physicsStep(PHYSICS_DT);
      this.accumulator -= PHYSICS_DT;
      steps++;
      if (this.state !== "match") break; // point scored / state change
    }
    if (steps >= maxSteps) this.accumulator = 0;
  }

  private physicsStep(dt: number): void {
    const m = this.match;
    if (!m || this.state !== "match") return;

    const events: CollisionEvents = {
      paddleHit: () => this.audio.paddleHit(),
      wallBounce: () => this.audio.wallBounce(),
      obstacleBounce: () => this.audio.obstacleBounce(),
    };

    const goal: Goal = stepBall(m.ball, m.left, m.right, dt, events);
    m.ball.pushTrail(m.matchTime);
    m.matchTime += dt;

    if (goal !== "none") {
      // Per specs/playfield.md: ball past the RIGHT edge (x>1280) scores for
      // player one (left); past the LEFT edge (x<0) scores for player two (right).
      if (goal === "right") m.scoreOne++;
      else m.scoreTwo++;
      this.audio.score();
      this.handlePoint(goal);
    }
  }

  private handlePoint(goal: Goal): void {
    const m = this.match;
    if (!m) return;
    // Serve toward the receiver — the player who was just scored on.
    // P1 scored (goal="right", ball past right edge) => P2 is receiver => serve toward right.
    // P2 scored (goal="left", ball past left edge) => P1 is receiver => serve toward left.
    m.serveTowardRight = goal === "right";

    // Win check.
    const win1 = m.scoreOne >= WIN_SCORE && m.scoreOne - m.scoreTwo >= WIN_MARGIN;
    const win2 = m.scoreTwo >= WIN_SCORE && m.scoreTwo - m.scoreOne >= WIN_MARGIN;
    if (win1 || win2) {
      m.winner = win1 ? 1 : 2;
      this.matchOver = {
        winnerLabel: win1 ? "PLAYER 1" : m.mode === "solo" ? "AI" : "PLAYER 2",
        winnerColor: win1 ? "#3ae7c4" : "#ff5c8a",
        scoreOne: m.scoreOne,
        scoreTwo: m.scoreTwo,
      };
      this.menu = { items: ["PLAY AGAIN", "MENU"], selected: 0 };
      this.state = "matchover";
      return;
    }
    // Reset for next serve.
    m.ball.reset(640, 360);
    m.left.reset(360);
    m.right.reset(360);
    m.ai.reset();
    m.countdown = COUNTDOWN_SECONDS;
    m.countdownActive = true;
    this.state = "countdown";
  }

  // ---- rendering ----
  private render(): void {
    const ctx = this.ctx;
    // Clear full canvas (letterbox area) with field color.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    switch (this.state) {
      case "title":
        drawTitle(ctx, this.menu, this.globalTime);
        break;
      case "howto":
        drawField(ctx);
        drawHowTo(ctx);
        break;
      case "match":
        this.renderMatch(ctx);
        break;
      case "countdown":
        this.renderMatch(ctx, true);
        break;
      case "paused":
        this.renderMatch(ctx);
        drawPaused(ctx, this.menu);
        break;
      case "matchover":
        drawField(ctx);
        if (this.matchOver) drawMatchOver(ctx, this.matchOver, this.menu);
        break;
    }
  }

  private renderMatch(ctx: CanvasRenderingContext2D, isCountdown = false): void {
    const m = this.match;
    if (!m) return;
    drawField(ctx);
    drawObstacles(ctx);
    drawPaddle(ctx, m.left);
    drawPaddle(ctx, m.right);
    drawBall(ctx, m.ball);

    const hud: MatchHud = {
      modeLabel: this.modeLabel,
      scoreOne: m.scoreOne,
      scoreTwo: m.scoreTwo,
      muted: this.audio.muted,
    };
    drawHud(ctx, hud);

    if (isCountdown) {
      drawCountdown(ctx, m.countdown);
    }
  }
}

// Local re-exports for type narrowing.
type State =
  | "title"
  | "howto"
  | "match"
  | "countdown"
  | "paused"
  | "matchover";

// Unused import guards (keep tree-shaking happy).
void AI_CENTER;
void PADDLE_MAX_CY;
void BALL_RADIUS;
void clamp;

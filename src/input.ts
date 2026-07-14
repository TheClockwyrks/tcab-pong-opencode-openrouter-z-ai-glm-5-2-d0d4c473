// Carom — input handling (keyboard only, specs/flow.md).

export type KeyState = Record<string, boolean>;

export class Input {
  keys: KeyState = {};
  // Edge-triggered "just pressed" set, consumed by menu logic each frame.
  private pressedThisFrame: Set<string> = new Set();
  private justPressedBuffer: Set<string> = new Set();

  private onKeyDown = (e: KeyboardEvent) => {
    const k = normalize(e);
    if (k === null) return;
    if (DEFAULT_PREVENT.has(k)) e.preventDefault();
    if (!this.keys[k]) {
      this.justPressedBuffer.add(k);
    }
    this.keys[k] = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const k = normalize(e);
    if (k === null) return;
    this.keys[k] = false;
  };

  private onBlur = () => {
    this.keys = {};
  };

  attach(target: Window): void {
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
    target.addEventListener("blur", this.onBlur);
  }

  detach(target: Window): void {
    target.removeEventListener("keydown", this.onKeyDown);
    target.removeEventListener("keyup", this.onKeyUp);
    target.removeEventListener("blur", this.onBlur);
  }

  /** Call once per render frame to publish just-pressed edges. */
  endFrame(): void {
    this.pressedThisFrame = this.justPressedBuffer;
    this.justPressedBuffer = new Set();
  }

  isDown(k: string): boolean {
    return !!this.keys[k];
  }

  anyDown(...keys: string[]): boolean {
    return keys.some((k) => this.keys[k]);
  }

  justPressed(k: string): boolean {
    return this.pressedThisFrame.has(k);
  }

  justPressedAny(...keys: string[]): boolean {
    return keys.some((k) => this.pressedThisFrame.has(k));
  }
}

// Keys whose default action (scroll) we suppress while playing.
const DEFAULT_PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  " ",
  "Space",
]);

function normalize(e: KeyboardEvent): string | null {
  // Map Space to a stable token.
  if (e.code === "Space" || e.key === " ") return "Space";
  if (e.code) return e.code;
  if (e.key) return e.key;
  return null;
}

// Carom — synthesized audio via the Web Audio API (specs/flow.md).
// No audio files; distinct short blips for paddle hit, wall/obstacle bounce,
// and a scored point. Audio never starts until the player interacts, and the
// game remains fully playable muted.

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Lazily create the AudioContext on first user gesture. */
  private ensure(): boolean {
    if (this.muted) return false;
    if (this.ctx === null) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return false;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        return false;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx !== null && this.master !== null;
  }

  /** Call from a user gesture so the context is allowed to start. */
  unlock(): void {
    this.ensure();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (m && this.master) {
      this.master.gain.value = 0;
    } else if (!m && this.master) {
      this.master.gain.value = 0.35;
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain: number): void {
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    const master = this.master!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  paddleHit(): void {
    // Bright, punchy.
    this.blip(540, 0.09, "square", 0.5);
  }

  wallBounce(): void {
    // Soft tick.
    this.blip(300, 0.06, "triangle", 0.35);
  }

  obstacleBounce(): void {
    // Woody thunk.
    this.blip(220, 0.08, "sawtooth", 0.4);
  }

  score(): void {
    // Two-tone descending blip.
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    const master = this.master!;
    const now = ctx.currentTime;
    [660, 440].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      g.gain.setValueAtTime(0, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.45, now + i * 0.09 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.14);
      osc.connect(g);
      g.connect(master);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.16);
    });
  }

  menuMove(): void {
    this.blip(440, 0.04, "square", 0.25);
  }

  menuConfirm(): void {
    this.blip(620, 0.08, "square", 0.4);
  }
}

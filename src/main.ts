// Carom — entry point.
import { Game } from "./game";

const canvas = document.getElementById("game") as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error("Could not find #game canvas");
}
const game = new Game(canvas);
game.start();

// Expose for debugging / verification hooks (optional).
(window as unknown as { __carom?: unknown }).__carom = game;

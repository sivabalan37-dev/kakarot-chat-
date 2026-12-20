import {
  createSnakeState,
  createFood,
  isReverseDirection,
  stepSnake,
  SNAKE_DIRECTIONS,
  SNAKE_GRID_SIZE
} from "./snake-logic.mjs";

const BEST_SCORE_KEY = "kakarot.snake.best.v1";
const CELL = 20;
const BOARD = SNAKE_GRID_SIZE * CELL;

function readBest() {
  try {
    const value = Number(globalThis.localStorage?.getItem(BEST_SCORE_KEY) || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    globalThis.localStorage?.setItem(BEST_SCORE_KEY, String(value));
  } catch {
    // The game remains playable when local storage is unavailable.
  }
}

export function createSnakeGameController(root) {
  if (!root) throw new TypeError("Snake game root element is required.");
  const canvas = root.querySelector("#snakeCanvas");
  const scoreNode = root.querySelector("#snakeScore");
  const bestNode = root.querySelector("#snakeBest");
  const statusNode = root.querySelector("#snakeStatus");
  const pauseButton = root.querySelector("#snakePause");
  const restartButton = root.querySelector("#snakeRestart");
  const context = canvas?.getContext?.("2d");

  let state = createSnakeState();
  let best = readBest();
  let timer = null;
  let paused = false;
  let pendingDirection = null;
  let destroyed = false;

  function updateHud() {
    scoreNode.textContent = String(state.score);
    bestNode.textContent = String(best);
    pauseButton.textContent = paused ? "Resume" : "Pause";
    pauseButton.disabled = state.status !== "playing";
  }

  function drawCell(x, y, color, inset = 2) {
    context.fillStyle = color;
    context.beginPath();
    const radius = Math.max(2, CELL * 0.22);
    context.roundRect(x * CELL + inset, y * CELL + inset, CELL - inset * 2, CELL - inset * 2, radius);
    context.fill();
  }

  function draw() {
    if (!context) return;
    context.fillStyle = "#081126";
    context.fillRect(0, 0, BOARD, BOARD);
    context.strokeStyle = "rgba(125, 157, 212, 0.10)";
    context.lineWidth = 1;
    for (let i = 1; i < SNAKE_GRID_SIZE; i += 1) {
      const position = i * CELL + 0.5;
      context.beginPath();
      context.moveTo(position, 0);
      context.lineTo(position, BOARD);
      context.moveTo(0, position);
      context.lineTo(BOARD, position);
      context.stroke();
    }

    if (state.food) {
      context.fillStyle = "#ff8c1a";
      context.beginPath();
      context.arc(state.food.x * CELL + CELL / 2, state.food.y * CELL + CELL / 2, CELL * 0.34, 0, Math.PI * 2);
      context.fill();
    }

    state.snake.forEach((part, index) => {
      drawCell(part.x, part.y, index === 0 ? "#ffb347" : "#36b9c7", index === 0 ? 1.5 : 2.5);
    });

    const head = state.snake[0];
    if (head) {
      context.fillStyle = "#13213b";
      const eyeX = state.direction.x === 0 ? CELL * 0.32 : state.direction.x > 0 ? CELL * 0.67 : CELL * 0.29;
      const eyeY = state.direction.y === 0 ? CELL * 0.30 : state.direction.y > 0 ? CELL * 0.67 : CELL * 0.29;
      context.beginPath();
      context.arc(head.x * CELL + eyeX, head.y * CELL + eyeY, 1.5, 0, Math.PI * 2);
      context.arc(head.x * CELL + (state.direction.x === 0 ? CELL * 0.68 : eyeX), head.y * CELL + (state.direction.y === 0 ? CELL * 0.68 : eyeY), 1.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function setStatus(message) {
    statusNode.textContent = message;
  }

  function stopTimer() {
    if (timer !== null) {
      globalThis.clearInterval(timer);
      timer = null;
    }
  }

  function finish() {
    stopTimer();
    paused = false;
    if (state.status === "won") setStatus("Board cleared! You win. Start again to play another round.");
    else setStatus("Game over! Score: " + state.score + ". Tap Restart to try again.");
    updateHud();
    draw();
  }

  function tick() {
    if (paused || state.status !== "playing") return;
    state = stepSnake(state, pendingDirection || state.direction);
    pendingDirection = null;
    if (state.score > best) {
      best = state.score;
      writeBest(best);
    }
    updateHud();
    draw();
    if (state.status === "over" || state.status === "won") finish();
  }

  function setDirection(name) {
    const next = SNAKE_DIRECTIONS[name];
    if (!next || paused || state.status !== "playing") return;
    const current = pendingDirection || state.direction;
    if (!isReverseDirection(current, next)) pendingDirection = next;
  }

  function pause() {
    if (state.status !== "playing") return;
    paused = !paused;
    setStatus(paused ? "Paused. Tap Resume or use the arrow controls to continue." : "Keep going! Collect the orange food.");
    updateHud();
  }

  function restart() {
    if (destroyed) return;
    stopTimer();
    state = { ...createSnakeState(), status: "playing" };
    pendingDirection = null;
    paused = false;
    setStatus("Collect the orange food. Avoid the walls and your tail.");
    updateHud();
    draw();
    timer = globalThis.setInterval(tick, 125);
  }

  function onKeyDown(event) {
    if (root.hidden || destroyed) return;
    const keyMap = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right"
    };
    const direction = keyMap[event.key];
    if (direction) {
      event.preventDefault();
      setDirection(direction);
    } else if (event.code === "Space" && state.status === "playing") {
      event.preventDefault();
      pause();
    }
  }

  function onVisibilityChange() {
    if (globalThis.document?.hidden && state.status === "playing" && !paused) {
      paused = true;
      setStatus("Paused while the app was in the background. Tap Resume to continue.");
      updateHud();
    }
  }

  const directionButtons = [...root.querySelectorAll("[data-direction]")];
  const directionHandlers = directionButtons.map((button) => {
    const handler = () => setDirection(button.dataset.direction);
    button.addEventListener("click", handler);
    return [button, handler];
  });
  const pauseHandler = () => pause();
  const restartHandler = () => restart();
  pauseButton.addEventListener("click", pauseHandler);
  restartButton.addEventListener("click", restartHandler);
  globalThis.document?.addEventListener("keydown", onKeyDown);
  globalThis.document?.addEventListener("visibilitychange", onVisibilityChange);

  if (!context) {
    setStatus("Canvas is not supported in this browser. Try opening Kakarot Chat in Chrome.");
    pauseButton.disabled = true;
    restartButton.disabled = true;
  } else {
    updateHud();
    draw();
  }

  return {
    start: restart,
    pause,
    destroy() {
      destroyed = true;
      stopTimer();
      directionHandlers.forEach(([button, handler]) => button.removeEventListener("click", handler));
      pauseButton.removeEventListener("click", pauseHandler);
      restartButton.removeEventListener("click", restartHandler);
      globalThis.document?.removeEventListener("keydown", onKeyDown);
      globalThis.document?.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}

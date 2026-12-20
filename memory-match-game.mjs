import { createMemoryMatchState, flipMemoryCard, resolveMemoryPair } from "./memory-match-logic.mjs";

export function createMemoryMatchController(root) {
  if (!root) throw new TypeError("Memory Match root element is required.");
  const grid = root.querySelector("#memoryMatchGrid");
  const movesNode = root.querySelector("#memoryMatchMoves");
  const pairsNode = root.querySelector("#memoryMatchPairs");
  const statusNode = root.querySelector("#memoryMatchStatus");
  const restartButton = root.querySelector("#memoryMatchRestart");
  let state = createMemoryMatchState();
  let mismatchTimer = null;
  let destroyed = false;

  function render() {
    grid.innerHTML = "";
    state.cards.forEach(card => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "memory-card" + (card.matched ? " matched" : state.flipped.includes(card.id) ? " revealed" : "");
      const visible = card.matched || state.flipped.includes(card.id);
      button.textContent = visible ? card.symbol : "?";
      button.setAttribute("aria-label", visible ? "Card " + (card.id + 1) + ": " + card.symbol + (card.matched ? ", matched" : ", revealed") : "Hidden card " + (card.id + 1));
      button.disabled = destroyed || card.matched || state.flipped.includes(card.id) || state.flipped.length >= 2 || state.status !== "playing";
      button.addEventListener("click", () => choose(card.id));
      grid.append(button);
    });
    movesNode.textContent = String(state.moves);
    pairsNode.textContent = state.matches + " / 8";
    statusNode.textContent = state.status === "won" ? "You matched every pair! Great memory." : state.flipped.length === 2 ? "Checking the pair…" : "Find the matching pairs.";
  }

  function choose(id) {
    if (destroyed || mismatchTimer !== null) return;
    const next = flipMemoryCard(state, id);
    if (next === state) return;
    state = next;
    render();
    if (state.flipped.length === 2) {
      const [a, b] = state.flipped;
      if (state.cards[a].symbol === state.cards[b].symbol) {
        state = resolveMemoryPair(state);
        render();
      } else {
        mismatchTimer = setTimeout(() => {
          mismatchTimer = null;
          if (destroyed) return;
          state = resolveMemoryPair(state);
          render();
        }, 850);
      }
    }
  }

  function restart() {
    if (destroyed) return;
    if (mismatchTimer !== null) clearTimeout(mismatchTimer);
    mismatchTimer = null;
    state = createMemoryMatchState();
    render();
  }
  restartButton.addEventListener("click", restart);
  render();
  return {
    restart,
    getState: () => state,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (mismatchTimer !== null) clearTimeout(mismatchTimer);
      mismatchTimer = null;
      restartButton.removeEventListener("click", restart);
      grid.innerHTML = "";
    }
  };
}

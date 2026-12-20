export const MEMORY_MATCH_PAIRS = 8;
export const MEMORY_MATCH_SYMBOLS = Object.freeze(["🍎","🚀","🐼","🌟","🎸","⚽","🌈","🦋"]);

export function createMemoryMatchState(random = Math.random) {
  const deck = [...MEMORY_MATCH_SYMBOLS, ...MEMORY_MATCH_SYMBOLS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { cards: deck.map((symbol, id) => ({ id, symbol, matched: false })), flipped: [], moves: 0, matches: 0, status: "playing" };
}

export function flipMemoryCard(state, cardId) {
  if (!state || state.status !== "playing" || !Number.isInteger(cardId) || cardId < 0 || cardId >= state.cards.length) return state;
  if (state.flipped.length >= 2) return state;
  const card = state.cards[cardId];
  if (!card || card.matched || state.flipped.includes(cardId)) return state;
  return { ...state, flipped: [...state.flipped, cardId] };
}

export function resolveMemoryPair(state) {
  if (!state || state.flipped.length !== 2 || state.status !== "playing") return state;
  const [first, second] = state.flipped;
  const cards = state.cards.map(card => card.id === first || card.id === second
    ? { ...card, matched: state.cards[first].symbol === state.cards[second].symbol }
    : card);
  const matched = cards[first].matched;
  const matches = state.matches + (matched ? 1 : 0);
  return { ...state, cards, flipped: [], moves: state.moves + 1, matches, status: matches === MEMORY_MATCH_PAIRS ? "won" : "playing" };
}

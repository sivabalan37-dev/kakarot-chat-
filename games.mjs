const games = [
  { id: "snake", title: "Snake", icon: "🐍", genre: "Arcade", players: "1 player", modes: ["solo"], description: "Guide the growing snake, collect points, and avoid hitting the walls or yourself.", tags: ["classic", "arcade", "reflex"] },
  { id: "tic-tac-toe", title: "Tic-Tac-Toe", icon: "⭕", genre: "Board", players: "2 players", modes: ["multiplayer"], description: "Take turns placing marks and try to make a line of three.", tags: ["classic", "board", "strategy"] },
  { id: "connect-four", title: "Connect Four", icon: "🔴", genre: "Board", players: "2 players", modes: ["multiplayer"], description: "Drop discs into the grid and connect four in a row before your opponent.", tags: ["classic", "board", "strategy"] },
  { id: "memory-match", title: "Memory Match", icon: "🧠", genre: "Puzzle", players: "1 player", modes: ["solo", "multiplayer"], description: "Flip cards, remember their positions, and find every matching pair.", tags: ["classic", "cards", "memory"] },
  { id: "2048", title: "2048", icon: "🔢", genre: "Puzzle", players: "1 player", modes: ["solo"], description: "Slide numbered tiles, combine equal values, and work toward the target tile.", tags: ["numbers", "logic", "puzzle"] },
  { id: "minesweeper", title: "Mine Finder", icon: "💣", genre: "Puzzle", players: "1 player", modes: ["solo"], description: "Use number clues to uncover safe squares and mark hidden hazards.", tags: ["classic", "logic", "puzzle"], playable: true },
  { id: "sudoku", title: "Sudoku", icon: "🔣", genre: "Puzzle", players: "1 player", modes: ["solo"], description: "Fill the grid so each row, column, and box contains every digit once.", tags: ["numbers", "logic", "brain"], playable: true },
  { id: "block-drop", title: "Block Drop", icon: "🧱", genre: "Arcade", players: "1 player", modes: ["solo"], description: "Arrange falling shapes to complete lines and keep the board clear.", tags: ["classic", "arcade", "blocks"], playable: true },
  { id: "pong", title: "Paddle Rally", icon: "🏓", genre: "Arcade", players: "2 players", modes: ["multiplayer"], description: "Control a paddle, return the ball, and score past the other side.", tags: ["classic", "arcade", "reflex"], playable: true },
  { id: "breakout", title: "Brick Breaker", icon: "🧩", genre: "Arcade", players: "1 player", modes: ["solo"], description: "Bounce the ball off your paddle to clear rows of colourful bricks.", tags: ["classic", "arcade", "reflex"], playable: true },
  { id: "checkers", title: "Checkers", icon: "⚫", genre: "Board", players: "2 players", modes: ["multiplayer"], description: "Move diagonally, plan captures, and promote pieces across the board.", tags: ["classic", "board", "strategy"], playable: true },
  { id: "chess", title: "Chess", icon: "♟️", genre: "Board", players: "2 players", modes: ["multiplayer"], description: "Use the six piece types to protect your king and checkmate your opponent.", tags: ["classic", "board", "strategy"] },
  { id: "solitaire", title: "Solitaire", icon: "🃏", genre: "Cards", players: "1 player", modes: ["solo"], description: "Sort the cards into foundation piles using classic single-player rules.", tags: ["classic", "cards", "patience"] }
];

export const GAME_CATALOG = Object.freeze(games.map((game) => Object.freeze({
  ...game,
  modes: Object.freeze([...game.modes]),
  tags: Object.freeze([...game.tags])
})));

export function getGameById(id) {
  return GAME_CATALOG.find((game) => game.id === id) || null;
}

export function filterGames(search = "", mode = "all") {
  const term = String(search ?? "").trim().toLocaleLowerCase();
  const chosenMode = ["all", "solo", "multiplayer"].includes(mode) ? mode : "all";
  return GAME_CATALOG.filter((game) => {
    const matchesMode = chosenMode === "all" || game.modes.includes(chosenMode);
    const searchable = [game.title, game.genre, game.description, ...game.tags]
      .join(" ")
      .toLocaleLowerCase();
    return matchesMode && (!term || searchable.includes(term));
  });
}

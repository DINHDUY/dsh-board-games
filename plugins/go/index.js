/**
 * Host half of the Go bundle.
 *
 * The game is entirely client-side: rules, the UCT/MCTS engine, scoring and
 * SVG rendering all live in the web bundle (client.js), so the host
 * contributes nothing beyond activating the bundle row.
 */
export function apply() {}
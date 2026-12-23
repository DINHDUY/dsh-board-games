// Host-side default-mode preferences, applied once after each panel mounts.
//
// The plugin bundles hardcode their initial game mode (chess-lite starts in
// pass-and-play, xiangqi in two-player) and their sources must not be
// modified, so the host simulates the mode switch through the panel's own
// controls right after mount. Panels unmount when you switch games in the
// sidebar, so re-applying on every mount also keeps the chosen mode across
// game switches.
//
// To add a preference: key an entry by the panel id and drive its DOM.

/** Set a React-controlled <select> value (bypasses the value-setter trap). */
function setSelect(select, value) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  ).set;
  setter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

const applyDefaults = {
  // Chess Lite: start against Stockfish instead of pass-and-play.
  'chess-lite'(main) {
    const button = [...main.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === 'Stockfish',
    );
    if (button && button.getAttribute('aria-pressed') !== 'true') button.click();
  },

  // Xiangqi: start Vs computer instead of Two players.
  xiangqi(main) {
    const select = main.querySelector('select');
    if (select && select.value !== 'pvc') setSelect(select, 'pvc');
  },
};

export function applyDefaultMode(panelId, main) {
  const apply = applyDefaults[panelId];
  if (!apply) return;
  // Let the mounted panel paint its controls first.
  requestAnimationFrame(() => {
    try {
      apply(main);
    } catch (err) {
      console.warn(`[host] default mode for ${panelId} not applied`, err);
    }
  });
}
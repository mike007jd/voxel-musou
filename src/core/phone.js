// Controller+ positional input. Keep phone edges separate so a drop never clears a local key.
const actions = ['jump', 'musou', 'attack', 'charge', 'target', 'dodge', 'target', 'dodge', 'target'];
const axis = (n) => Number.isFinite(n) && Math.abs(n) > 0.18 ? Math.max(-1, Math.min(1, n)) : 0;

export function createPhoneInput(command) {
  let held = {}, taps = {}, down = [], axes = [], dir = 0;
  function reset(keepButtons = false) {
    held = {}; taps = {}; axes = []; dir = 0;
    if (!keepButtons) down = [];
  }
  function receive({ buttons, axes: sticks }, battle) {
    const prev = down;
    down = Array.from({ length: 16 }, (_, i) => buttons?.[i] > 0.5);
    const edge = (i) => down[i] && !prev[i];
    axes = Array.from({ length: 4 }, (_, i) => axis(sticks?.[i]));
    axes[0] += down[15] - down[14]; axes[1] += down[13] - down[12];
    if (battle) {
      if (edge(9)) return command('pause');
      held = {};
      actions.forEach((a, i) => {
        if (down[i]) held[a] = true;
        if (edge(i)) taps[a] = true;
      });
    } else {
      const d = axes[0] < -0.5 || axes[1] < -0.5 ? -1 : axes[0] > 0.5 || axes[1] > 0.5 ? 1 : 0;
      const move = d && d !== dir;
      dir = d;
      if (edge(0) || edge(9)) command('ok');
      else if (edge(1)) command('back');
      else if (move) command('move', d);
    }
  }
  function sample(out) {
    if (!axes.length) return;
    out.mx += axes[0]; out.my -= axes[1];
    out.orbit -= axes[2] ** 3 * 2.8 / 60; out.tilt += axes[3] ** 3 * 1.3 / 60;
    for (const a in held) out.held[a] = true;
    for (const a in taps) out.pressed[a] = true;
    taps = {};
  }
  return { receive, reset, sample };
}

// The SDK is a local optional deployment file. See README for the pinned revision.
const relay = 'https://controller.plus';
const seat = 'P1 · 金 Gold · Phone';
const game = { id: 'voxel-musou', name: 'Voxel Musou' };

export function phoneView(screen) {
  const battle = screen === 'battle';
  const mode = { battle: 'Battle', result: 'Results', pause: 'Pause', prologue: 'Story', loading: 'Loading' }[screen] || 'Menu';
  const view = {
    kind: 'gamepad', playerLabel: 'P1 GOLD PHONE', playerColor: '#ffe3a1', title: game.name + ' · ' + mode, modes: ['gamepad'],
    instruments: { lcd: [game.name, 'P1 GOLD PHONE', battle ? 'START = PAUSE' : mode.toUpperCase()] },
  };
  if (battle) return {
    ...view, completeControls: true, parts: { left: 'stick', right: 'stick-buttons', shoulders: 'lr' },
    faceLabels: { 'face.south': 'JUMP', 'face.east': 'MUSOU', 'face.west': 'ATTACK', 'face.north': 'CHARGE' },
    captions: { 'stick.left': 'Move', 'stick.right': 'Aim', 'shoulder.left': 'Lock', 'shoulder.right': 'Dodge',
      'menu.start': 'Pause', 'menu.select': 'Lock' },
  };
  const [ok, back] = screen === 'prologue' ? ['Next', 'Skip'] : screen === 'pause' ? ['Confirm', 'Resume']
    : screen === 'result' ? ['Confirm', 'Title'] : ['Confirm', 'Back'];
  return { ...view, layout: 'compact', move: 'dpad',
    buttons: [{ id: 'face.south', label: ok }, { id: 'face.east', label: back }] };
}

export function setupPhone(input, pause) {
  const entry = document.createElement('button'), panel = document.createElement('dialog');
  entry.id = 'phone'; panel.id = 'pair';
  entry.setAttribute('aria-haspopup', 'dialog');
  panel.setAttribute('aria-labelledby', 'pair-title');
  panel.innerHTML = `
    <h2 id="pair-title">手機控制器 <small>Phone controller</small></h2>
    <strong>${seat}</strong>
    <p>透過 Controller+ 外部服務傳送按鍵與暱稱，無需安裝或註冊。<br>
      Controller+ relays controls and your nickname. No app or account required.</p>
    <div role="status"></div>
    <img alt="掃碼連線 · Scan to join" hidden>
    <b></b>
    <a hidden target="_blank" rel="noreferrer">開啟控制器 · Open controller</a>
    <button class="connect"></button>
    <button class="cancel"></button>
    <button class="close">關閉 · Close</button>`;
  document.body.append(entry, panel);
  const status = panel.querySelector('div'), qr = panel.querySelector('img'), code = panel.querySelector('b');
  const connect = panel.querySelector('.connect'), cancel = panel.querySelector('.cancel');
  const close = panel.querySelector('.close'), link = panel.querySelector('a');
  let room, roster, player, attempt = 0, phase, screen, expiry;
  const off = [];

  function show(next) {
    phase = next;
    const paired = phase === 'paired', waiting = phase === 'waiting', lost = phase === 'lost';
    entry.textContent = paired ? '● ' + seat : lost ? 'P1 · 斷線 Reconnect'
      : phase === 'failed' ? '手機 · Retry' : '手機遊玩 · Phone';
    entry.hidden = screen === 'loading' || screen === 'battle';
    status.textContent = {
      idle: '連線後掃碼 · Connect to show a QR code',
      busy: '連線中… · Connecting…',
      waiting: '請用手機掃碼或在 controller.plus 輸入代碼 · Scan or enter the code at controller.plus',
      paired: '已連線 · Paired',
      lost: '等待重新連線 · Reconnecting… Reopen the controller on the same phone.',
      failed: '連線失敗或已過期 · Unavailable or expired. Check your connection and retry.',
    }[phase];
    link.hidden = true;
    link.removeAttribute('href');
    if (waiting && room.joinURL?.startsWith(relay + '/')) link.href = room.joinURL;
    if (waiting && !room.joinCode) status.textContent = '用手機掃碼 · Scan with your phone';
    qr.hidden = !waiting || !room.qrSVG;
    if (waiting && qr.hidden) link.hidden = !link.href;
    if (!qr.hidden) qr.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(room.qrSVG);
    else qr.removeAttribute('src');
    code.textContent = waiting ? room.joinCode || '' : '';
    connect.hidden = waiting || phase === 'busy' || paired || lost;
    connect.textContent = phase === 'failed' ? '重試 · Retry' : '連線 · Connect';
    close.hidden = !paired && !lost;
    cancel.textContent = paired || lost ? '中斷連線 · Disconnect' : '取消 · Cancel';
  }

  function stop(next = 'idle') {
    attempt++;
    clearTimeout(expiry);
    input.reset();
    roster?.close();
    for (const unsubscribe of off.splice(0)) unsubscribe();
    const old = room;
    room = roster = player = null;
    show(next);
    old?.close();
  }

  function sync(players) {
    const p = players.values().next().value;
    if (players.online && p?.connected) {
      if (player === p.id && phase === 'paired') return;
      player = p.id;
      input.reset();
      show('paired');
      panel.close();
      entry.blur();
      room.view(player, phoneView(screen));
    } else {
      const dropped = phase === 'paired';
      player = null;
      input.reset();
      show(p || !players.online ? 'lost' : 'waiting');
      if (dropped) pause();
    }
  }

  connect.onclick = async () => {
    const id = ++attempt;
    show('busy');
    try {
      const { createRoom, trackPlayers } = await import('../../vendor/controller-plus/src/relay-host.mjs');
      if (attempt !== id) return;
      const created = await createRoom({ game, relay, maxPlayers: 1, peer: false, localControllers: false });
      if (attempt !== id) return created.close();
      room = created;
      off.push(room.on('input', (e) => {
        if (player && e.playerId === player && screen !== 'loading' && !panel.open)
          input.receive(e.input, screen === 'battle');
      }));
      off.push(room.on('event', (e) => {
        if (e.playerId === player && e.event === 'controller-leave') room.remove(player);
      }));
      off.push(room.on('error', ({ code }) => {
        if (code === 'room_expired' || code === 'unauthorized') fail();
      }));
      off.push(room.on('connection', ({ state }) => {
        if (state === 'disconnected' || state === 'moved') fail();
      }));
      if (room.expires) expiry = setTimeout(fail, Date.parse(room.expires) - Date.now());
      roster = trackPlayers(room, { changed: sync });
    } catch {
      if (id === attempt) fail();
    }
  };
  function fail() {
    if (player) pause();
    stop('failed');
  }
  qr.onerror = () => { qr.hidden = true; link.hidden = phase !== 'waiting' || !link.href; };
  entry.onclick = () => panel.showModal();
  cancel.onclick = () => { stop(); panel.close(); entry.blur(); };
  panel.oncancel = () => { if (phase !== 'paired' && phase !== 'lost') stop(); };
  close.onclick = () => panel.close();
  panel.onclose = () => entry.blur();
  // Keep dialog keys out of the title's capture listener and the game's Escape toggle.
  addEventListener('keydown', (e) => {
    if (panel.open || (e.target === entry && ['Enter', 'Space'].includes(e.code))) e.stopImmediatePropagation();
  }, true);
  addEventListener('pagehide', () => { stop(); panel.close(); });
  show('idle');
  return {
    screen(next) {
      if (screen === next) return;
      const deploying = screen === 'loading' || screen === 'prologue';
      screen = next;
      input.reset(true);   // held Start must not immediately confirm Resume
      show(phase);
      if (player) room.view(player, phoneView(screen));
      // A phone can disappear during deployment, before battle can be paused.
      if (deploying && screen === 'battle' && phase === 'lost') queueMicrotask(pause);
    },
  };
}

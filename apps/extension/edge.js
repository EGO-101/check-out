// @ts-check
(() => {
  const id = '__checkout_edge_launcher__';
  if (document.getElementById(id)) return;

  const host = document.createElement('div');
  host.id = id;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all:initial; position:fixed; right:0; top:50%; transform:translateY(-50%); z-index:2147483647; font:14px system-ui; }
    button { cursor:pointer; border:0; color:#f3f5fb; background:none; width:44px; height:44px; padding:0; }
    button:focus-visible { outline:2px solid #e3b066; outline-offset:-3px; border-radius:12px; }
    .edge { width:28px; height:96px; display:grid; align-items:center; justify-items:end; padding-right:3px; }
    .edge::after { content:''; width:4px; height:64px; border-radius:4px;
      background:linear-gradient(#fff3dc,#e3b066 40%,#9a6a2a); box-shadow:0 0 10px #e3b066,0 0 22px #e3b06655; transition:height .2s,width .2s; }
    .edge:hover::after, .edge[aria-expanded=true]::after { width:6px; height:76px; }
    .menu { position:absolute; right:22px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; align-items:center; gap:6px;
      border:1px solid #e3b06666; border-radius:18px; background:linear-gradient(160deg,#1a2747f0,#0a1228f5);
      backdrop-filter:blur(16px); box-shadow:inset 0 1px #ffffff26,0 12px 32px #02061599,0 0 18px #e3b06626; padding:8px 6px; }
    .head { display:flex; align-items:center; gap:4px; color:#f3f5fb; font:700 10px/1 system-ui; letter-spacing:.6px; padding:0 4px 2px; }
    .head .mark { width:12px; height:12px; }
    .menu button { display:grid; place-items:center; border-radius:50%; background:#ffffff0f; border:1px solid #ffffff1a; }
    .menu button:hover { background:#e3b06626; border-color:#e3b06699; }
    .menu[hidden] { display:none; }
    svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
    @media (prefers-reduced-motion: reduce) { .edge::after { transition:none; } }
    .status { display:block; max-width:150px; color:#f3f5fb; padding:6px; font-size:12px; }
    .status:empty { display:none; }
  `;
  const edge = document.createElement('button');
  edge.type = 'button';
  edge.className = 'edge';
  edge.title = 'CHECK-OUT';
  edge.setAttribute('aria-label', 'CHECK-OUT tezkor menyusi');
  edge.setAttribute('aria-controls', 'checkout-quick-menu');
  const menu = document.createElement('div');
  menu.id = 'checkout-quick-menu';
  menu.className = 'menu';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'CHECK-OUT');
  const status = document.createElement('span');
  status.className = 'status';
  status.setAttribute('role', 'status');
  const runtime = /** @type {any} */ (globalThis).chrome.runtime;
  const head = document.createElement('span');
  head.className = 'head';
  head.setAttribute('aria-hidden', 'true');
  // Brand mark drawn inline: no web-accessible resource is exposed to the page.
  const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  mark.setAttribute('viewBox', '0 0 24 24');
  mark.setAttribute('class', 'mark');
  const tile = document.createElementNS(mark.namespaceURI, 'rect');
  for (const [k, v] of [['width', '24'], ['height', '24'], ['rx', '6'], ['fill', '#d5172f']]) tile.setAttribute(k, v);
  const tick = document.createElementNS(mark.namespaceURI, 'path');
  for (const [k, v] of [['d', 'M6 12.5l4 4L18.5 7'], ['stroke', '#fff'], ['stroke-width', '3']]) tick.setAttribute(k, v);
  mark.append(tile, tick);
  head.append(mark, 'CHECK-OUT');
  menu.append(head);
  function show(open) {
    menu.hidden = !open;
    edge.setAttribute('aria-expanded', String(open));
    if (!open) status.textContent = '';
  }

  for (const [mode, label, path] of [
    ['scan', 'Tezkor tekshiruv (Quick Scan)', 'M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4 M7 12h10'],
    ['input', 'CHECK-OUT’ni ochish', 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z M8.5 12l2.5 2.5L16 9.5'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d', path);
    svg.append(line);
    button.append(svg);
    button.addEventListener('click', async (event) => {
      if (!event.isTrusted) return;
      const result = await runtime.sendMessage({ type: 'edge-open', mode }).catch(() => null);
      if (result?.ok) show(false);
      else status.textContent = 'Panel ochilmadi. Brauzer panelidan CHECK-OUT ni qayta bosing.';
    });
    menu.append(button);
  }
  menu.append(status);
  edge.addEventListener('click', () => show(menu.hidden));
  root.addEventListener('keydown', (event) => {
    if (event instanceof KeyboardEvent && event.key === 'Escape') {
      show(false);
      edge.focus();
    }
  });
  show(false);
  root.append(style, edge, menu);
  document.documentElement.append(host);
})();

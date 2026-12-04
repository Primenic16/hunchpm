/* HUNCH homepage variations: shared mock data + behaviour.
   Mockup only. Numbers are made up, nothing is placed, nothing is sent anywhere. */
(function () {
  const ART = '../../public/mascots/';
  const MARKETS = [
    { key: 'tps', cat: 'PULSE', topic: 'Solana pulse', q: 'Mainnet TPS beats 1,690 over the next 30 min?', sides: ['Yes', 'No'], yes: 62, vol: 4120, ends: '27m', bettors: 88 },
    { key: 'dota', cat: 'ESPORTS', topic: 'Dota 2', q: 'Team Spirit vs Xtreme Gaming: who takes Game 2?', sides: ['Team Spirit', 'Xtreme'], yes: 57, vol: 9870, ends: '1h 12m', bettors: 214, live: true },
    { key: 'agave', cat: 'DEV', topic: 'Solana dev', q: 'Agave ships a new GitHub release by Nov 28?', sides: ['Yes', 'No'], yes: 71, vol: 2310, ends: '5d', bettors: 41 },
    { key: 'lakers', cat: 'NBA', topic: 'NBA', q: 'Lakers at Celtics: who wins tonight?', sides: ['Lakers', 'Celtics'], yes: 46, vol: 15200, ends: '3h 40m', bettors: 402 },
    { key: 'btc', cat: 'CRYPTO', topic: 'Crypto', q: 'Bitcoin dips to $55,000 before 2027?', sides: ['Yes', 'No'], yes: 18, vol: 21780, ends: '38d', bettors: 655 },
    { key: 'subs', cat: 'META', topic: 'Hackathon', q: 'This hackathon gets 150+ project submissions?', sides: ['Yes', 'No'], yes: 58, vol: 1640, ends: '12d', bettors: 37 },
    { key: 'brunson', cat: 'NBA', topic: 'NBA', q: 'Jalen Brunson scores over 29.5 points?', sides: ['Over', 'Under'], yes: 48, vol: 6020, ends: '3h 40m', bettors: 133 },
    { key: 'stars', cat: 'DEV', topic: 'Solana dev', q: 'pm-AMM repo hits 25 GitHub stars by Dec 5?', sides: ['Yes', 'No'], yes: 34, vol: 980, ends: '12d', bettors: 22 },
    { key: 'reg', cat: 'META', topic: 'Hackathon', q: 'Hackathon sign-ups pass 1,500 by Dec 5?', sides: ['Yes', 'No'], yes: 22, vol: 1210, ends: '12d', bettors: 29 },
    { key: 'anchor', cat: 'DEV', topic: 'Solana dev', q: 'Anchor tags a new release by Dec 5?', sides: ['Yes', 'No'], yes: 64, vol: 1490, ends: '12d', bettors: 31 },
  ];
  const CATS = ['ALL', 'PULSE', 'ESPORTS', 'NBA', 'CRYPTO', 'DEV', 'META'];
  const CAT_COLOR = { PULSE: '#c6a4ff', ESPORTS: '#ff9a3c', NBA: '#ff6b3d', CRYPTO: '#f7c843', DEV: '#5ec8ff', META: '#b7f36b' };

  const H = { open: ['01-cheer', '02-thumbs-up', '03-point-wink', '21-determined', '17-ticket', '11-pray', '15-smug'], win: ['07-jump', '04-proud', '05-peace', '06-happy-tears', '18-coins', '24-heart-hands'], loss: ['13-crying', '14-sulk', '12-facepalm'] };
  const I = { open: ['01-smirk', '02-tongue-wink', '04-arms-crossed', '08-shrug-told-you', '18-ticket', '21-thinking'], win: ['07-victory-peace', '09-point-laugh', '10-sip', '20-kiss'], loss: ['05-laugh-behind-hand', '06-bye-bye', '03-slow-clap', '11-nails-bored', '24-gg-nod'] };
  const LINES = {
    haiko: { open: "it's happening. lock it in.", lock: 'locked! YES side, lets GO.', win: 'told you it was happening!', loss: 'ok... that one hurt.' },
    iiena: { open: 'fade it. read the rules first.', lock: 'patience is a position.', win: 'いいな. called it.', loss: 'いいな... lucky you. not this time.' },
  };

  const st = { filter: 'ALL', pick: null, amt: 10, mascot: 'auto', stage: 'open', result: 'win', seed: 0 };
  let opts = {};

  const byKey = (k) => MARKETS.find((m) => m.key === k);
  const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const pick = (arr, s) => arr[(hash(s) + st.seed) % arr.length];
  const price = (m, side) => (side === 0 ? m.yes : 100 - m.yes);
  const money = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 });

  function who(m, side) {
    if (st.mascot === 'off') return null;
    if (st.stage === 'done' && st.result === 'loss' && st.mascot === 'auto') return 'iiena';
    if (st.mascot === 'haiko' || st.mascot === 'iiena') return st.mascot;
    return price(m, side) >= 50 ? 'haiko' : 'iiena';
  }
  // Which way each sticker faces (checked by eye). r = toward the right of the screen, l = left, f = straight on.
  const FACES = {
    haiko: { '07-jump': 'f', '11-pray': 'f' },
    iiena: { '07-victory-peace': 'f', '08-shrug-told-you': 'f', '09-point-laugh': 'l', '10-sip': 'l', '11-nails-bored': 'l', '18-ticket': 'l' },
  };
  // Rule: when both are on screen, they face each other. Haiko stands left and faces right, Iiena stands right and faces left.
  // Left-facing Iiena art (stickers-hd/iiena-left): her own art turned around with the HUNCH badge kept readable.
  const LEFT_ART = { iiena: ['01-smirk', '02-tongue-wink', '03-slow-clap', '04-arms-crossed', '05-laugh-behind-hand', '06-bye-bye', '20-kiss', '21-thinking', '24-gg-nod'] };
  const needsTurn = (w, name, standsOn) => { const f = FACES[w][name] || 'r'; return f !== 'f' && f !== (standsOn === 'left' ? 'r' : 'l'); };
  const hasLeftArt = (w, name, standsOn) => standsOn === 'right' && (LEFT_ART[w] || []).includes(name);
  function faceStyle(w, name, standsOn) {
    return needsTurn(w, name, standsOn) && !hasLeftArt(w, name, standsOn) ? 'scale:-1 1;transform-origin:50% 100%' : '';
  }
  function sticker(w, name, standsOn) {
    const dir = needsTurn(w, name, standsOn) && hasLeftArt(w, name, standsOn) ? `${w}-left` : w;
    return `${ART}stickers-hd/${dir}/${w}-${name}.webp`;
  }
  function slipArt(m, side) {
    const w = who(m, side); if (!w) return null;
    const set = w === 'haiko' ? H : I;
    const pool = st.stage === 'open' ? set.open : st.stage === 'locked' ? set.win.slice(0, 2) : (st.result === 'win' ? set.win : set.loss);
    const line = st.stage === 'open' ? LINES[w].open : st.stage === 'locked' ? LINES[w].lock : LINES[w][st.result];
    return { who: w, src: sticker(w, pick(pool, m.key + side + st.stage + st.result)), line };
  }

  function bar(m, cls = '') {
    return `<div class="hb ${cls}"><div class="hb-y" style="width:${m.yes}%"></div><div class="hb-n" style="width:${100 - m.yes}%"></div></div>`;
  }
  function pickBtn(m, side, inner) {
    const on = st.pick && st.pick.key === m.key && st.pick.side === side ? ' picked' : '';
    return `<button class="pk pk-${side ? 'no' : 'yes'}${on}" data-pick="${m.key}|${side}">${inner ?? `<span>${m.sides[side]}</span><b>${price(m, side)}%</b>`}</button>`;
  }

  function slipHTML() {
    const tog = `<div class="slip-tog" role="group" aria-label="Mascot on slips">${['auto', 'haiko', 'iiena', 'off'].map((k) => `<button data-mascot="${k}" class="${st.mascot === k ? 'on' : ''}">${k === 'auto' ? 'Auto' : k === 'off' ? 'No one' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`;
    if (!st.pick) {
      const art = st.mascot === 'off' ? '' : `<img class="slip-img" src="${sticker(st.mascot === 'iiena' ? 'iiena' : 'haiko', st.mascot === 'iiena' ? '21-thinking' : '03-point-wink')}" alt="">`;
      return `<div class="slip-empty">${art}<p>Pick a side on any market.<br><small>Favourite = Haiko on the slip, underdog = Iiena.</small></p></div>${tog}`;
    }
    const m = byKey(st.pick.key), s = st.pick.side, p = price(m, s);
    const win = st.amt / (p / 100);
    const art = slipArt(m, s);
    const sideCls = s ? 'no' : 'yes';
    let foot = '';
    if (st.stage === 'open') foot = `<button class="slip-lock" data-lock>Lock it in</button><button class="slip-clear" data-clear>Clear</button>`;
    else foot = `<div class="slip-res"><span>Preview result:</span><button data-result="win" class="${st.stage === 'done' && st.result === 'win' ? 'on' : ''}">Win</button><button data-result="loss" class="${st.stage === 'done' && st.result === 'loss' ? 'on' : ''}">Loss</button></div><button class="slip-clear" data-clear>New slip</button>`;
    const stamp = st.stage === 'locked' ? '<div class="slip-stamp">LOCKED</div>' : st.stage === 'done' ? `<div class="slip-stamp ${st.result}">${st.result === 'win' ? 'WON' : 'LOST'}</div>` : '';
    return `<div class="slip-card side-${sideCls} stage-${st.stage}">
      ${art ? `<div class="slip-art who-${art.who}"><img class="slip-img" src="${art.src}" alt="${art.who}"><div class="slip-say">${art.line}</div>${st.stage === 'open' ? '<button class="slip-reroll" data-reroll title="New face">New face</button>' : ''}</div>` : ''}
      <div class="slip-body">
        <div class="slip-meta">${m.topic} · ends in ${m.ends}</div>
        <div class="slip-q">${m.q}</div>
        <div class="slip-side">${m.sides[s]} <b>${p}%</b></div>
        ${st.stage === 'open' ? `<div class="slip-amts">${[5, 10, 25, 50].map((a) => `<button data-amt="${a}" class="${st.amt === a ? 'on' : ''}">${a}</button>`).join('')}</div>` : ''}
        <div class="slip-row"><span>Stake</span><b>${money(st.amt)}</b></div>
        <div class="slip-row slip-win"><span>${st.stage === 'done' ? (st.result === 'win' ? 'Paid out' : 'Paid out') : 'If right'}</span><b>${st.stage === 'done' && st.result === 'loss' ? '0' : money(win)}</b></div>
        ${stamp}
        ${foot}
      </div></div>${tog}`;
  }

  function render() {
    if (opts.grid) {
      const list = MARKETS.filter((m) => st.filter === 'ALL' || m.cat === st.filter);
      document.querySelectorAll(opts.grid).forEach((g) => { g.innerHTML = list.map((m, i) => opts.card(m, i)).join('') || '<p class="empty">Nothing here yet.</p>'; });
    }
    if (opts.slip) document.querySelectorAll(opts.slip).forEach((s) => { s.innerHTML = slipHTML(); });
    document.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('on', b.dataset.filter === st.filter));
    if (opts.after) opts.after(st);
  }

  let tt;
  function toast(msg) {
    let t = document.getElementById('hx-toast');
    if (!t) { t = document.createElement('div'); t.id = 'hx-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button,[data-toast],[data-filter]'); if (!b) return;
    const d = b.dataset;
    if (d.filter) { st.filter = d.filter; render(); return; }
    if (d.pick) { const [key, side] = d.pick.split('|'); st.pick = { key, side: +side }; st.stage = 'open'; render(); opts.onPick && opts.onPick(st); return; }
    if (d.amt) { st.amt = +d.amt; render(); return; }
    if ('lock' in d) { st.stage = 'locked'; render(); toast('Mockup: ticket locked. Nothing was really placed.'); return; }
    if ('clear' in d) { st.pick = null; st.stage = 'open'; render(); return; }
    if (d.result) { st.stage = 'done'; st.result = d.result; render(); return; }
    if ('reroll' in d) { st.seed++; render(); return; }
    if (d.mascot) { st.mascot = d.mascot; render(); return; }
    if (d.toast) { toast(d.toast); return; }
  });

  window.HUNCH = {
    logo(size = 30, bg = '#1a0f2b') {
      return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="${bg}"/><path d="M10 25V9M5 14l5-5 5 5" stroke="#7cf5c9" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 7v16M17 18l5 5 5-5" stroke="#ff5ea8" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    },
    faceStyle, ART, MARKETS, CATS, CAT_COLOR, bar, pickBtn, price, money, sticker, toast, state: st, render,
    filters(cls = '') { return CATS.map((c) => `<button class="${cls}" data-filter="${c}">${c === 'ALL' ? 'All' : c[0] + c.slice(1).toLowerCase()}</button>`).join(''); },
    mount(o) { opts = o; render(); },
  };
})();

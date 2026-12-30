(() => {
const $ = id => document.getElementById(id), RUNS = window.DUNPHY_RUNS, R = window.DUNPHY_RESULTS, B = window.DUNPHY_BENCH;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const NS = 'http://www.w3.org/2000/svg', sv = (t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
const pct = (a, b) => b ? a / b * 100 : 0, f1 = v => v.toFixed(1);
/** A row of pill buttons; `on(value)` runs on change and once at start. */
function seg(box, opts, on, start = 0) {
  const bs = opts.map(([v, t], i) => el('button', {textContent: t, onclick() { bs.forEach(b => b.setAttribute('aria-pressed', b === this)); on(v); }}));
  bs.forEach((b, i) => b.setAttribute('aria-pressed', i === start)); box.append(...bs); on(opts[start][0]);
}

/* ---- rail: highlight the section in view ---- */
const links = [...document.querySelectorAll('#rail a[href^="#"]:not(.mark)')];
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), {rootMargin: '-45% 0px -50% 0px'});
document.querySelectorAll('#task,.chapter').forEach(s => spy.observe(s));

/* ---- results, from the released per-cell table ---- */
const V = R.values, K = k => R.keys.indexOf(k);
const MEM = ['none', 'text (Recent-50)', 'multimodal (Recent-50)'], TOOLS = ['none', 'sketchpad', 'retriever', 'sketchpad + retriever'];
const sum = test => { let c = 0, n = 0; for (const x of R.cells) if (test(x)) { c += x[6]; n += x[5]; } return [c, n]; };
const is = (x, k, v) => !v || V[k][x[K(k)]] === v;
const acc = (q = {}) => pct(...sum(x => Object.entries(q).every(([k, v]) => is(x, k, v))));
const models = V.model.slice().sort((a, b) => acc({model: b}) - acc({model: a}));

/* ---- 02 benchmark ---- */
const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
tabs.forEach(t => t.onclick = () => { tabs.forEach(x => x.setAttribute('aria-selected', x === t)); document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== t.dataset.tab); });
$('verify-list').append(...B.requirements.map((r, i) => el('li', {}, el('span', {textContent: 'r' + (i + 1)}), el('span', {textContent: r.text}), el('span', {className: 'cat', textContent: r.category}), el('code', {textContent: r.predicate}))));
$('implicit-list').append(...B.implicit.map(r => { const b = el('button', {ariaExpanded: false, onclick() { b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true'); }},
  el('span', {className: 'cat', textContent: r.category}), el('q', {textContent: r.text}), el('span', {className: 'pred'}));
  const pred = b.querySelector('.pred'), show = () => { pred.textContent = b.getAttribute('aria-expanded') === 'true' ? 'Implies: ' + r.predicate : 'What does it imply?'; };
  new MutationObserver(show).observe(b, {attributes: true}); show(); return el('li', {}, b); }));
const cols = Array.from({length: 20}, () => { const spans = Array.from({length: 7}, () => el('span')); const c = el('div', {className: 'col'}, el('b'), ...spans, el('i')); $('tier-grid').append(c); return {c, spans}; });
const TIER = {easy: 'Distractors meet 0 or 1 of 7.', medium: 'Distractors meet 2 or 3.', hard: 'Distractors meet 4 or 5.'};
seg($('tier-seg'), [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], tier => {
  B.tiers[tier].forEach(([label, met, gold], i) => { const {c, spans} = cols[i]; c.className = 'col' + (gold ? ' gold' : ''); c.firstChild.textContent = label; c.lastChild.textContent = met.reduce((a, b) => a + b, 0);
    spans.forEach((s, k) => { s.className = met[k] ? 'ok' : ''; s.title = `House ${label}: ${met[k] ? 'meets' : 'fails'} r${k + 1}`; }); });
  $('tier-note').textContent = TIER[tier];
}, 2);

/* ---- 03 finding: fine-grained decision accuracy ---- */
const HUMAN = {'': 95.0, explicit: 91.7, implicit: 98.3};
const axis = () => el('li', {className: 'axisrow'}, el('span'), el('div', {className: 'axis'}, ...[0, 25, 50, 75, 100].map(v => el('span', {textContent: v + '%'}))), el('span'));
const dumb = (name, pts, value, cls = '') => {
  const bar = el('div', {className: 'bar'}, el('s'), el('b', {className: 'chance', style: 'left:5%', title: 'Chance, 5%'}), ...pts.map(([v, c]) => el('i', {className: c, style: `left:${v}%`, title: f1(v) + '%'})));
  const vs = pts.map(p => p[0]); if (vs.length > 1) Object.assign(bar.firstChild.style, {left: Math.min(...vs) + '%', width: Math.abs(vs[1] - vs[0]) + '%'});
  return el('li', {className: cls}, el('span', {textContent: name}), bar, el('span', {className: 'v'}, ...[].concat(value)));
};
seg($('track-seg'), [['', 'Both tracks'], ['explicit', 'Explicit'], ['implicit', 'Implicit']], track => {
  const rows = models.map(m => {
    const mean = acc({model: m, tier: 'hard', track});
    let best = 0, how; for (const mem of MEM) for (const t of TOOLS) { const a = acc({model: m, tier: 'hard', track, memory: mem, tools: t}); if (a > best) { best = a; how = [mem, t]; } }
    return {m, mean, best, how};
  }).sort((a, b) => b.best - a.best);
  $('fgda').replaceChildren(axis(), dumb('Human', [[HUMAN[track], 'h']], el('b', {textContent: f1(HUMAN[track]) + '%'}), 'human'),
    ...rows.map(r => dumb(r.m, [[r.mean, 'm'], [r.best, 'b']], [f1(r.mean) + ' to ', el('b', {textContent: f1(r.best)})])));
  const n = track ? 25 : 50;
  $('fgda-cap').textContent = `Hard tier. Grey: mean of 12 settings. Teal: best setting. Human from the paper. Thin mark: chance.`;
});
// tier slope
(() => {
  const s = $('slope'), X = [70, 210, 350], Y = v => 230 - v / 70 * 200, tiers = ['easy', 'medium', 'hard'];
  [0, 20, 40, 60].forEach(v => { s.append(sv('line', {x1: 40, x2: 400, y1: Y(v), y2: Y(v), stroke: '#e2e6e9'}), sv('text', {x: 34, y: Y(v) + 4, 'text-anchor': 'end'}, v + '%')); });
  tiers.forEach((t, i) => s.append(sv('text', {x: X[i], y: 252, 'text-anchor': 'middle'}, t[0].toUpperCase() + t.slice(1))));
  for (const m of V.model) for (const [tr] of [['explicit'], ['implicit']]) s.append(sv('polyline', {points: tiers.map((t, i) => `${X[i]},${Y(acc({model: m, track: tr, tier: t}))}`).join(' '), fill: 'none', stroke: tr === 'explicit' ? '#1f8f84' : '#d35f4b', 'stroke-opacity': .13}));
  for (const [tr, c] of [['explicit', '#1f8f84'], ['implicit', '#d35f4b']]) {
    const v = tiers.map(t => acc({track: tr, tier: t}));
    s.append(sv('polyline', {points: v.map((a, i) => `${X[i]},${Y(a)}`).join(' '), fill: 'none', stroke: c, 'stroke-width': 2.5}));
    v.forEach((a, i) => { s.append(sv('circle', {cx: X[i], cy: Y(a), r: 4, fill: c})); s.append(sv('text', {x: X[i] + (i === 2 ? 10 : 0), y: Y(a) - (i === 2 ? -4 : 10), 'text-anchor': i === 2 ? 'start' : 'middle', style: `fill:${c}`}, i === 2 ? `${f1(a)} ${tr}` : f1(a))); });
  }
})();
// heat map of all 120 configurations
const hb = $('heat'), cells = new Map(), ML = {'none': 'No memory', 'text (Recent-50)': 'Text memory', 'multimodal (Recent-50)': 'Multimodal memory'}, TL = {'none': 'none', 'sketchpad': 'sketch', 'retriever': 'retr.', 'sketchpad + retriever': 'both'};
hb.append(el('span'), ...MEM.map(m => el('span', {className: 'grp', textContent: ML[m]})), el('span', {className: 'hd'}));
hb.lastChild.remove(); hb.append(el('span', {className: 'hd'}), ...MEM.flatMap(() => TOOLS.map(t => el('span', {className: 'hd', textContent: TL[t]}))));
for (const m of models) { hb.append(el('span', {className: 'name', textContent: m})); for (const mem of MEM) for (const t of TOOLS) { const c = el('span', {className: 'cell'}); cells.set([m, mem, t].join('|'), c); hb.append(c); } }
let heatTier = '';
const paint = () => cells.forEach((c, key) => { const [m, mem, t] = key.split('|'), [k, n] = sum(x => is(x, 'model', m) && is(x, 'memory', mem) && is(x, 'tools', t) && is(x, 'tier', heatTier)), a = pct(k, n);
  c.style.background = `color-mix(in srgb,#1f8f84 ${Math.round(a)}%,#eef1f3)`; c.style.color = a > 62 ? '#ffffff' : '#2a3138'; c.textContent = Math.round(a);
  c.onmouseenter = () => { $('heat-cap').textContent = `${m}, ${ML[mem].toLowerCase()}, ${t === 'none' ? 'no tools' : t}${heatTier ? ', ' + heatTier + ' tier' : ''}: ${k} of ${n} sessions (${f1(a)}%).`; }; });
seg($('heat-seg'), [['', 'All tiers'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], t => { heatTier = t; paint(); });

/* ---- 04 diagnosis ---- */
const gains = models.map(m => ({m, a: acc({model: m, memory: 'none', tools: 'none'}), b: Math.max(acc({model: m, memory: MEM[1], tools: 'none'}), acc({model: m, memory: MEM[2], tools: 'none'}))})).sort((x, y) => y.b - x.b);
$('gain').append(axis(), ...gains.map(g => dumb(g.m, [[g.a, 'm'], [g.b, 'b']], [f1(g.a) + ' to ', el('b', {textContent: f1(g.b)})])));
(() => {
  const T = [['sketchpad', 'Sketchpad', '#1f8f84'], ['retriever', 'Retriever', '#6fbdb3'], ['sketchpad + retriever', 'Both', '#155f58']];
  const data = MEM.map(mem => T.map(([t]) => V.model.reduce((s, m) => s + acc({model: m, memory: mem, tools: t}) - acc({model: m, memory: mem, tools: 'none'}), 0) / V.model.length));
  const top = Math.max(...data.flat().map(Math.abs));
  $('tools').append(...MEM.map((mem, i) => el('div', {className: 'g'}, el('div', {className: 'cols'}, ...data[i].map((v, j) => { const e = el('i', {style: `background:${T[j][2]}`, title: `${T[j][1]}: ${v >= 0 ? '+' : ''}${f1(v)} points`}, el('em', {textContent: (v >= 0 ? '+' : '') + f1(v)}));
    e.style.height = Math.max(2, Math.abs(v) / top * 100) + '%'; if (v < 0) e.style.background = '#d35f4b'; return e; })), el('span', {textContent: ML[mem]}))));
  $('tools').after(el('div', {className: 'groups-key'}, ...T.map(([, n, c]) => el('span', {}, el('i', {style: `background:${c}`}), n))));
})();
(() => {
  const s = $('window'), W = [[25, 54.1], [75, 65.3], [100, 66.5], [150, 64.1], [200, 66.8]], X = w => 50 + (w - 25) / 175 * 340, Y = v => 190 - (v - 50) / 20 * 150;
  [50, 55, 60, 65, 70].forEach(v => s.append(sv('line', {x1: 44, x2: 400, y1: Y(v), y2: Y(v), stroke: '#e2e6e9'}), sv('text', {x: 38, y: Y(v) + 4, 'text-anchor': 'end'}, v + '%')));
  W.forEach(([w]) => s.append(sv('text', {x: X(w), y: 212, 'text-anchor': 'middle'}, w)));
  s.append(sv('polyline', {points: W.map(([w, v]) => `${X(w)},${Y(v)}`).join(' '), fill: 'none', stroke: '#1f8f84', 'stroke-width': 2.5}));
  W.forEach(([w, v]) => { s.append(sv('circle', {cx: X(w), cy: Y(v), r: 4, fill: '#1f8f84'})); s.append(sv('text', {x: X(w), y: Y(v) - 10, 'text-anchor': 'middle', style: 'fill:#14191e'}, f1(v))); });
})();
const WHERE = {
  strong: {parts: [[76.9, 'in', 'Still in the memory window'], [3.5, 'left', 'Had left the window'], [19.6, 'never', 'Not broken out in the paper']], cap: 'Two API models, 376 wrong choices.'},
  all: {parts: [[59.6, 'in', 'Still in the memory window'], [11.7, 'left', 'Had left the window'], [28.7, 'never', 'Never observed']], cap: 'All ten models.'},
};
const stack = $('where'), parts = [0, 1, 2].map(() => el('div')), key = el('div', {className: 'stack-key'}); stack.append(...parts); stack.after(key);
seg($('where-seg'), [['strong', 'Strongest two'], ['all', 'All ten']], w => { const d = WHERE[w];
  d.parts.forEach(([v, c, n], i) => { parts[i].className = c; parts[i].style.flexBasis = v + '%'; parts[i].textContent = v >= 8 && !n.startsWith('Not') ? v + '%' : ''; parts[i].title = `${n}: ${v}%`; });
  key.replaceChildren(...d.parts.map(([v, c, n]) => el('span', {}, el('i', {style: `background:${{in: '#1f8f84', left: '#c48a1a', never: '#cfd5da'}[c]}`}), n.startsWith('Not') ? n : `${n}, ${v}%`)));
  $('where-cap').textContent = d.cap + ' From the paper.'; });

/* ---- session lanes and agent notes, shared by pairs and the player ---- */
const TITLES = {exp_0024: 'Four bathrooms and a dog bed'};
const cases = []; for (const r of RUNS) { let c = cases.find(c => c.id === r.instance); if (!c) cases.push(c = {id: r.instance, title: TITLES[r.instance] || r.title, track: r.track, tier: r.tier, runs: []}); c.runs.push(r); }
const caseOf = r => cases.find(c => c.id === r.instance);
const memory = r => ({'No history': 'no memory', 'Text Recent-50': 'text memory', 'Multimodal Recent-50': 'multimodal memory'})[r.memory] || r.memory;
const setup = r => `${memory(r)}, ${r.tools ? r.tools.toLowerCase() : 'no tools'}`;
const dur = r => r.steps / r.fps, at = (r, turn) => (turn - 1) / r.fps;
const stop = new Set(), quiet = except => stop.forEach(f => f !== except && f());
function lane(r, seek, labels) {
  const last = r.visits.findLastIndex(([h]) => h === r.chosen);
  const blocks = () => r.visits.map(([h, a, b], i) => { const e = el('b', {title: `House ${h}, turns ${a} to ${b}`}); e.style.setProperty('--n', b - a + 1);
    if (h === r.golden) e.classList.add('gold'); if (i === last) e.classList.add('pick', ...(r.correct ? [] : ['miss'])); return e; });
  const done = el('div', {className: 'done'}, ...blocks()), head = el('i'), box = el('div', {className: 'lane'}, ...blocks(), done, head);
  box.onclick = ev => { const b = box.getBoundingClientRect(); seek(Math.min(dur(r) - .05, (ev.clientX - b.left) / b.width * dur(r))); };
  const out = [box];
  if (labels) out.push(el('div', {className: 'lane-labels', ariaHidden: true}, ...r.visits.map(([h, a, b]) => { const s = el('span', {textContent: (b - a + 1) / r.steps > .022 ? h : ''}); s.style.setProperty('--n', b - a + 1); return s; })));
  return {nodes: out, at(t) { const p = Math.min(t / dur(r), 1) * 100; done.style.clipPath = `inset(0 ${100 - p}% 0 0)`; head.style.left = p + '%'; }};
}
const noteAt = (r, t) => { let k = -1; r.notes.forEach(([turn], i) => { if (at(r, turn) <= t + .01) k = i; }); return k; };

// pairs: the same model and instance without and with memory, played together
for (const key of [...new Set(RUNS.filter(r => r.pair).map(r => r.pair))]) {
  const [a, b] = ['blind', 'memory'].map(s => RUNS.find(r => r.pair === key && r.slug.endsWith(s))), c = caseOf(a);
  let raf; const go = el('button', {className: 'go', textContent: 'Play both'});
  const sides = [a, b].map(r => { const v = el('video', {src: r.video, poster: r.poster, preload: 'metadata', playsInline: true, muted: true}), L = lane(r, t => seek(t)), say = el('p', {className: 'line'});
    return {r, v, L, say, box: el('figure', {}, el('figcaption', {}, el('b', {textContent: r.memory === 'No history' ? 'No memory, no tools' : 'Multimodal memory, both tools'}), el('span', {className: r.correct ? 'ok' : 'no', textContent: r.correct ? `Found ${r.chosen}` : `Chose ${r.chosen}, ${r.matched} of 7`})), v, ...L.nodes, say)}; });
  const draw = () => sides.forEach(s => { s.L.at(s.v.currentTime); const k = noteAt(s.r, s.v.currentTime); s.say.textContent = k >= 0 ? s.r.notes[k][2] : ''; });
  const seek = t => { sides.forEach(s => { s.v.currentTime = Math.min(Math.max(0, t), dur(s.r) - .05); }); draw(); };
  const running = () => sides.some(s => !s.v.paused && !s.v.ended);
  const halt = () => { sides.forEach(s => s.v.pause()); go.textContent = 'Play both'; cancelAnimationFrame(raf); };
  const tick = () => { draw(); if (running()) raf = requestAnimationFrame(tick); else go.textContent = 'Play both'; };
  const play = () => { quiet(halt); if (sides.every(s => s.v.currentTime > dur(s.r) - .2)) seek(0);
    Promise.all(sides.map(s => s.v.currentTime < dur(s.r) - .1 ? s.v.play().catch(() => {}) : 0)).then(() => { go.textContent = 'Pause'; cancelAnimationFrame(raf); tick(); }); };
  stop.add(halt); go.onclick = () => running() ? halt() : play();
  const text = `Without memory: chose ${a.chosen} (${a.matched} of 7). With memory: found ${b.golden}.`;
  const box = el('article', {className: 'duo'}, el('div', {className: 'say'}, el('h3', {textContent: `${a.model}: ${c.title.charAt(0).toLowerCase() + c.title.slice(1)}`}), el('p', {textContent: text}), go), ...sides.map(s => s.box));
  $('pair-list').append(box); draw(); sides.forEach(s => s.v.addEventListener('loadedmetadata', draw));
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) halt(); }).observe(box);
}

/* ---- 05 MeMento ---- */
const STATES = [['unchecked', '#b6bec5'], ['confirmed', '#1f8f84'], ['excluded', '#d35f4b'], ['doubtful', '#c48a1a']];
const STRUCTURAL = [1, 1, 0, 0, 0, 1, 0]; // map facts (counts, area, connections) vs first-person facts
const houseH = B.tiers.hard.find(r => r[0] === 'H')[1];
const tok = houseH.map((m, j) => ({state: m ? 1 : STRUCTURAL[j] ? 2 : 3})); let pick = 0;
const SHORTR = ['Exactly 2 bedrooms', 'At least 106 m²', 'At least 3 bedroom windows', 'A toilet in the bathroom', 'At least 8 chairs', 'Kitchen connected to living room', 'DarkWoodSmooth2 living room floor'];
const tb = tok.map((t, j) => { const mix = el('span', {className: 'mix'}, ...STATES.map(([, c]) => el('i', {style: `background:${c}`}))), st = el('span', {className: 'st'});
  const b = el('button', {title: 'Click to change the state', onclick() { t.state = (t.state + 1) % 4; pick = j; drawTokens(); }}, el('span', {className: 'r', textContent: `r${j + 1}. ${SHORTR[j]}`}), mix, st); $('tokens').append(b); return {b, mix, st}; });
function drawTokens() {
  const conf = +$('conf').value / 100; $('conf-out').textContent = Math.round(conf * 100) + '%';
  const probs = tok.map(t => STATES.map((_, c) => c === t.state ? conf : (1 - conf) / 3));
  tb.forEach(({mix, st, b}, j) => { [...mix.children].forEach((i, c) => { i.style.flexBasis = probs[j][c] * 100 + '%'; }); st.textContent = STATES[tok[j].state][0]; st.className = 'st k-' + STATES[tok[j].state][0]; b.style.borderColor = j === pick ? '#9aa4ae' : ''; });
  const p = probs[pick];
  $('token-eq').replaceChildren(el('b', {textContent: `t(H, r${pick + 1})`}), ' = ', ...STATES.flatMap(([n], c) => [c ? ' + ' : '', el('span', {className: 'k-' + n, textContent: p[c].toFixed(2)}), ` E[${n}]`]));
}
$('conf').oninput = drawTokens; drawTokens();
const stageBtns = [...document.querySelectorAll('#stages button')], demo = document.querySelector('.token-demo');
stageBtns.forEach(b => b.onclick = () => { stageBtns.forEach(x => x.setAttribute('aria-pressed', x === b)); demo.className = 'fig token-demo stage-' + b.dataset.stage; });
demo.classList.add('stage-2'); stageBtns.forEach(x => x.setAttribute('aria-pressed', x.dataset.stage === '2'));
const MT = [['MeMento', 71.3, 72.7, 'best'], ['Text summarization', 66.7, 64.0], ['Whole log (32k)', 65.3, 65.5], ['Multimodal retrieval', 65.3, 64.7], ['Text judgment records', 64.7, 67.3], ['Text Recent-50', 59.3, 59.3], ['No memory of left houses', 42.0, 43.3], ['Oracle evidence states', 96.0, null, 'oracle']];
$('mem-table').append(el('thead', {}, el('tr', {}, ...['Memory of left houses', '', 'Run 1', 'Run 2'].map(t => el('th', {textContent: t})))),
  el('tbody', {}, ...MT.map(([n, a, b, c]) => el('tr', {className: c || ''}, el('td', {textContent: n}), el('td', {className: 'bar'}, el('span', {}, el('i', {style: `width:${b == null ? a : (a + b) / 2}%`}))), el('td', {className: 'n', textContent: f1(a)}), el('td', {className: 'n', textContent: b == null ? '–' : f1(b)})))));
$('bb').append(axis(), ...[['Qwen3.8-27B', 42.0, 59.3, 71.3], ['Gemma-4-26B-A4B', 8.0, 20.0, 60.0], ['Qwen3-VL-8B', 12.0, 15.3, 21.3]].map(([n, a, b, c]) => { const li = dumb(n, [[a, 'm'], [b, 'm'], [c, 'b']], [`${f1(a)}, ${f1(b)}, `, el('b', {textContent: f1(c)})]);
  const bar = li.querySelector('.bar'); Object.assign(bar.firstChild.style, {left: a + '%', width: c - a + '%'}); bar.children[3].style.opacity = .55; return li; }));
const ABL = [['MeMento (batch A)', 70.7, 70.7, 'ref'], ['Task-agnostic gist tokens', 44.0, 70.7], ['Generic soft tokens', 28.7, 70.7], ['VLM’s own judgment words', 58.7, 70.7], ['LoRA text writer', 64.7, 70.7], ['MeMento judgments as words', 70.0, 70.7],
  ['MeMento (batch B)', 71.3, 71.3, 'ref'], ['Belief network, no VLM reading', 63.3, 71.3], ['Student compressor, no VLM reading', 65.3, 71.3], ['+16 free tokens per house', 66.7, 71.3]];
$('ablation').append(...ABL.map(([n, v, ref, c]) => el('li', {className: c || ''}, el('span', {textContent: n}), el('span', {className: 't'}, el('i', {style: `width:${v}%`}), el('s', {style: `left:${ref}%`})), el('span', {className: 'n', textContent: f1(v)}))));

/* ---- 06 recordings: one player and a table of every run ---- */
const video = $('video'), halt = () => video.pause(); stop.add(halt);
let run, line, talk = [], lastNote = -2;
const jump = t => { video.currentTime = Math.max(0, t); video.play().catch(() => {}); };
function choose(r, play) {
  run = r; const c = caseOf(r); video.pause(); video.poster = r.poster; video.src = r.video; if (play) video.play().catch(() => {});
  $('p-name').textContent = c.title; $('p-line').textContent = `${c.track === 'explicit' ? 'Explicit' : 'Implicit'} requirements, ${c.tier} tier`;
  line = lane(r, jump, true); line.at(0); $('track').replaceChildren(...line.nodes);
  $('info').replaceChildren(...[['Model', r.model], ['Setting', setup(r)], ['Turns', `${r.steps}, ${r.housesVisited} houses visited`], ['Outcome', r.correct ? `Chose ${r.chosen}, the right house` : `Chose ${r.chosen} (${r.matched} of 7). Right: ${r.golden}`]]
    .map(([a, v], k) => el('div', {}, el('dt', {textContent: a}), el('dd', {textContent: v, className: k === 3 ? (r.correct ? 'ok' : 'no') : ''}))));
  talk = r.notes.map(([turn, h, words]) => el('li', {className: turn === r.steps ? 'end' : ''}, el('button', {title: 'Play from here', onclick() { jump(at(r, turn) + .01); }},
    el('b', {}, turn === r.steps ? 'Decision' : `House ${h}`, el('small', {textContent: `turn ${turn}`})), el('span', {textContent: words}))));
  $('talk').replaceChildren(...talk); $('talk').scrollTop = 0; lastNote = -2;
  document.querySelectorAll('#runs tbody tr').forEach(tr => tr.setAttribute('aria-selected', tr.dataset.slug === r.slug));
}
const follow = () => { if (!run) return; line.at(video.currentTime); const k = noteAt(run, video.currentTime);
  if (k !== lastNote) { talk.forEach((li, i) => li.classList.toggle('now', i === k)); const li = talk[k], box = $('talk'); if (li) box.scrollTop = Math.max(0, li.offsetTop - box.offsetTop - box.clientHeight / 3); lastNote = k; }
  if (!video.paused) requestAnimationFrame(follow); };
video.addEventListener('play', () => { quiet(halt); follow(); }); video.onseeked = follow;
const body = el('tbody');
$('runs').append(el('thead', {}, el('tr', {}, ...['Model', 'Task', 'Setting', 'Outcome'].map(t => el('th', {textContent: t})))), body);
const trs = RUNS.map(r => { const tr = el('tr', {onclick() { choose(r, true); $('player').scrollIntoView({behavior: 'smooth', block: 'start'}); }}, el('td', {textContent: r.model}), el('td', {textContent: caseOf(r).title}), el('td', {textContent: setup(r)}),
  el('td', {className: r.correct ? 'ok' : 'no', textContent: r.correct ? `Found ${r.chosen}` : `Chose ${r.chosen}, ${r.matched} of 7`})); tr.dataset.slug = r.slug; body.append(tr); return [r, tr]; });
seg($('run-seg'), [['all', `All ${RUNS.length}`], ['ok', 'Found the house'], ['no', 'Chose a wrong house']], f => trs.forEach(([r, tr]) => { tr.hidden = f !== 'all' && (f === 'ok') !== r.correct; }));
choose(RUNS[0], false);
})();

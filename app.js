{
const $ = id => document.getElementById(id), KEY = /^\?test\d?$/.test(location.search) ? 'babylog-' + location.search.slice(1) : 'babylog-v1', MIN = 60000, HOUR = 60 * MIN;
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const fresh = () => ({ log: [], cfg: { baby: '', dog: '', meds: [], unit: 'oz', aloud: false, tone: 2, feedH: 3, napM: 60, cry: true } });
let S = fresh(), days = 7, undo = null;

function load() { try { const x = JSON.parse(localStorage.getItem(KEY)); S = x && Array.isArray(x.log) ? { log: x.log, cfg: { ...fresh().cfg, ...x.cfg } } : fresh(); } catch { $('bad').hidden = false; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { $('bad').hidden = false; return false; } }
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const time = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const when = t => { const d = new Date(t), y = new Date(); if (d.toDateString() === y.toDateString()) return time(t); y.setDate(y.getDate() - 1); return time(t) + (d.toDateString() === y.toDateString() ? ' yesterday' : ' on ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' })); };
const span = ms => { const m = Math.max(0, Math.round(ms / MIN)), h = Math.floor(m / 60); return h >= 48 ? Math.floor(h / 24) + ' days' : h ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' m' : '') : m + ' min'; };
const last = (type, name) => S.log.filter(e => e.type === type && (!name || e.med === name)).sort((a, b) => b.at - a.at)[0];
const openSleep = () => { const s = last('sleep'); return s && !s.end ? s : null; };
const dog = () => S.cfg.dog || 'the dog', baby = () => S.cfg.baby || 'Baby', cap = s => s[0].toUpperCase() + s.slice(1);
const detail = e => e.type === 'feed' ? ['Ate', e.amount && e.amount + ' ' + e.unit, e.minutes && e.minutes + ' min', e.side && (e.side === 'both' ? 'both sides' : e.side + ' side')].filter(Boolean).join(', ')
  : e.type === 'sleep' ? (e.end ? 'Slept ' + span(e.end - e.at) + ', until ' + time(e.end) : 'Fell asleep') : cap(dog()) + "'s medicine: " + e.med;

function due(m) { const l = last('med', m.name); return l && m.hours ? l.at + m.hours * HOUR : null; }

// Next times come from the last entry plus the gaps in Settings. Blank or 0 there turns one off.
const nextFeed = () => { const f = last('feed'); return f && S.cfg.feedH > 0 ? f.at + S.cfg.feedH * HOUR : null; };
const nextNap = () => { const s = last('sleep'); return s && s.end && S.cfg.napM > 0 ? s.end + S.cfg.napM * MIN : null; };
const nextMed = () => S.cfg.meds.map(m => ({ name: m.name, at: due(m) })).filter(x => x.at).sort((a, b) => a.at - b.at)[0];
const until = (t, now) => t > now ? 'in ' + span(t - now) : now - t < MIN ? 'due now' : 'due ' + span(now - t) + ' ago';

function drawNow() {
  drawMood();
  const now = Date.now(), f = last('feed'), s = last('sleep'), l = last('med'), nf = nextFeed(), nn = nextNap(), nm = nextMed(), cells = [];
  const ate = f && ['ate ' + when(f.at), f.amount && f.amount + '\u00a0' + f.unit].filter(Boolean).join(', ');
  cells.push(nf ? ['Next feed', time(nf), [until(nf, now), ate], nf <= now] : ['Last ate', f ? span(now - f.at) + ' ago' : 'Not yet', [ate]]);
  cells.push(!s ? ['Sleep', 'Not yet', []] : !s.end ? ['Asleep', span(now - s.at), ['since ' + when(s.at)]] : nn ? ['Next nap', time(nn), [until(nn, now), 'awake ' + span(now - s.end)], nn <= now] : ['Awake', span(now - s.end), ['since ' + when(s.end)]]);
  cells.push(nm ? [nm.name, time(nm.at), [until(nm.at, now)], nm.at <= now] : ["Dog's medicine", l ? span(now - l.at) + ' ago' : 'Not yet', [l && l.med]]);
  $('now').replaceChildren(...cells.map(c => el('div', { className: c[3] ? 'due' : '' }, el('dt', { textContent: c[0] }), el('dd', {}, el('b', { textContent: c[1] }), ...c[2].filter(Boolean).map(t => el('small', { textContent: t }))))));
}
function nextLine(k) {
  const now = Date.now(), nf = nextFeed(), nn = nextNap(), nm = nextMed(), line = (what, t) => what + ' around ' + time(t) + ', ' + until(t, now) + '.';
  if (k === 'feed') return nf ? line('Next feed', nf) : last('feed') ? 'Set the hours between feeds in Settings.' : 'Log a feed first, then I can work out the next one.';
  if (k === 'sleep') return openSleep() ? baby() + ' is asleep now. Once you log waking up, I can work out the next nap.' : nn ? line('Next nap', nn) : last('sleep') ? 'Set the minutes awake before a nap in Settings.' : 'Log a sleep and waking up first, then I can work out the next nap.';
  return nm ? nm.name + (nm.at > now ? ' is due at ' + time(nm.at) + ', ' : ': ') + until(nm.at, now) + '.' : "Add the dog's medicine and its hours in Settings, then log a dose.";
}
// Her usual gap over the last 3 days, shown in Settings as a hint. The middle value, so one odd gap doesn't skew it.
function usual(pairs) { const g = pairs.filter(([a, b]) => a > Date.now() - 72 * HOUR && b - a > 15 * MIN && b - a < 8 * HOUR).map(([a, b]) => b - a).sort((a, b) => a - b); return g.length >= 4 ? span(g[Math.floor(g.length / 2)]) : null; }
function hints() {
  const f = S.log.filter(e => e.type === 'feed').sort((a, b) => a.at - b.at), s = S.log.filter(e => e.type === 'sleep').sort((a, b) => a.at - b.at);
  const uf = usual(f.slice(1).map((e, i) => [f[i].at, e.at])), us = usual(s.slice(1).map((e, i) => [s[i].end || e.at, e.at]));
  return [uf && 'Lately she has fed about every ' + uf + '.', us && 'Lately she has been awake about ' + us + ' between sleeps.'].filter(Boolean).join(' ').replace(/she has/g, (S.cfg.baby || 'your baby') + ' has');
}
function draw() {
  $('title').textContent = S.cfg.baby ? S.cfg.baby + "'s log" : 'Baby log';
  drawNow();
  drawScene();
  const groups = new Map();
  for (const e of [...S.log].sort((a, b) => b.at - a.at)) { const k = new Date(e.at).toDateString(); groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]); }
  $('log').replaceChildren(...(groups.size ? [...groups].slice(0, days).map(([k, es]) => el('section', {}, el('h3', { textContent: k === new Date().toDateString() ? 'Today' : new Date(k).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) }), el('p', { className: 'sum', textContent: total(es) }),
    ...es.map(e => el('button', { className: 'item', onclick: () => edit(e) }, el('span', { textContent: time(e.at) }), el('span', { textContent: detail(e) })))))
    : [el('p', { className: 'sum', textContent: 'Nothing logged yet. Try "she ate 3 ounces", "she fell asleep 20 minutes ago" or "gave the dog his medicine".' })]));
  $('more').hidden = groups.size <= days;
}
function total(es) {
  const f = es.filter(e => e.type === 'feed'), sl = es.filter(e => e.type === 'sleep' && e.end), sum = u => Math.round(f.filter(e => e.unit === u).reduce((s, e) => s + (e.amount || 0), 0) * 10) / 10;
  return [f.length + (f.length === 1 ? ' feed' : ' feeds'), sum('oz') && sum('oz') + ' oz', sum('ml') && sum('ml') + ' ml', sl.length && span(sl.reduce((s, e) => s + e.end - e.at, 0)) + ' of sleep'].filter(Boolean).join(', ');
}

function reply(lines, buttons = [], warn = []) {
  if (pending) { pending = null; drawScene(); }
  $('reply').replaceChildren(...lines.map(t => el('p', { textContent: t })), ...warn.map(t => el('p', { className: 'warn', textContent: t })), el('div', { className: 'row' }, ...buttons.map(([t, f]) => el('button', { textContent: t, onclick: f }))));
  say([...lines, ...warn].join('. '));
}
// Says it aloud if she chose that. The microphone is off meanwhile, so the app never hears itself.
function say(text, then) {
  const next = () => { if (then) then(); else if (hands && !rec) listen(); };
  if (!text || !S.cfg.aloud || !window.speechSynthesis) return then?.();
  quiet(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), me = u; speaking = me;
  const end = () => { if (speaking !== me) return; speaking = null; clearTimeout(speakT); next(); };
  u.onend = u.onerror = end; clearTimeout(speakT); speakT = setTimeout(end, 12000); speechSynthesis.speak(u);
}
const doUndo = () => { if (!undo) return reply(['Nothing to undo.']); load(); S.log = undo; undo = null; if (save()) { draw(); reply(['Undone.']); } };

function apply(actions, notes = []) {
  load(); const before = JSON.parse(JSON.stringify(S.log)), said = [], warn = [...notes]; let touched = null, fix = null;
  for (const a of [...actions].sort((x, y) => x.at - y.at)) {
    const s = openSleep();
    if (a.type === 'wake') {
      if (s && a.at >= s.at) { s.end = a.at; touched = s; said.push(baby() + ' woke up at ' + when(a.at) + ' after ' + span(s.end - s.at) + ' asleep'); }
      else if (s) warn.push('That is before ' + baby() + ' fell asleep at ' + when(s.at) + ', so I left it alone.');
      else { warn.push("I don't have when " + baby() + ' fell asleep.'); fix = { type: 'sleep', at: a.at - HOUR, end: a.at }; }
      continue;
    }
    if (a.type === 'sleep' && s && !a.end) { warn.push(baby() + ' is already down as asleep since ' + when(s.at) + '.'); continue; }
    if (a.type === 'med') {
      const p = last('med', a.med), m = S.cfg.meds.find(x => x.name === a.med), gap = p && Math.abs(a.at - p.at);
      if (p && m?.hours && gap < m.hours * HOUR - 30 * MIN) warn.push('Check this: ' + a.med + ' was also logged at ' + when(p.at) + ', and it is set for every ' + m.hours + ' hours.');
      else if (p && !m?.hours && gap < 24 * HOUR) warn.push('Also logged at ' + when(p.at) + '.');
    }
    const e = { id: newId(), ...a }; if (e.amount && !e.unit) e.unit = S.cfg.unit;
    S.log.push(e); touched = e; said.push(detail(e).replace(/^Ate/, baby() + ' ate').replace(/^(Slept|Fell)/, x => baby() + ' ' + x.toLowerCase()) + ' at ' + when(e.at));
  }
  if (touched && touched.type !== 'med') told = null;
  if (touched) { if (!save()) { S.log = before; return reply([], [], ['That was not saved.']); } undo = before; navigator.storage?.persist?.().catch(() => {}); }
  if (touched && actions.some(a => a.type === 'feed') && nextFeed() > Date.now()) said.push('Next feed around ' + time(nextFeed()));
  if (touched && actions.some(a => a.type === 'wake' || a.end) && nextNap() > Date.now()) said.push('Next nap around ' + time(nextNap()));
  draw(); if (touched) play(touched.type);
  const b = []; if (touched) b.push(['Undo', doUndo], ['Change it', () => edit(touched)]); if (fix) b.push(['Add that sleep', () => edit(fix)]);
  reply(said, b, warn);
}
// The scene: drag (or tap) an item, answer "just now?" by tap or voice.
const ICON = {
  feed: '<rect x="25" y="4" width="10" height="13" rx="5" fill="#e9b98f"/><rect x="17" y="15" width="26" height="8" rx="4" fill="#ff9a86"/><rect x="18" y="23" width="24" height="34" rx="8" fill="#fff8ee"/><path d="M18 34H42V49Q42 57 34 57H26Q18 57 18 49Z" fill="#ffe0b0"/>',
  sleep: '<path d="M8 18Q30 10 52 18L55 48Q30 58 5 48Z" fill="#6fa3c7"/><path d="M8 18Q30 10 52 18L53 27Q30 19 7 27Z" fill="#b9dcee"/><circle cx="20" cy="38" r="3" fill="#f8e6cc"/><circle cx="40" cy="38" r="3" fill="#f8e6cc"/><circle cx="30" cy="45" r="3" fill="#f8e6cc"/>',
  wake: '<path d="M30 3V12M30 48V57M3 30H12M48 30H57M11 11L17 17M43 43L49 49M49 11L43 17M17 43L11 49" stroke="#ffd27a" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="30" r="14" fill="#ffd27a"/>',
  med: '<g transform="rotate(-40 30 30)"><rect x="6" y="19" width="48" height="22" rx="11" fill="#fff8ee"/><path d="M30 19H17A11 11 0 0 0 17 41H30Z" fill="#ff9a86"/></g>' };
const TONES = [['#f6d3b8', '#e2b394'], ['#e8b993', '#d19c74'], ['#d9a27c', '#c48a65'], ['#a96f4a', '#8d5836'], ['#744630', '#5b3423']];
const ASK = { feed: () => 'Did ' + who() + ' eat just now?', sleep: () => 'Did ' + who() + ' fall asleep just now?', wake: () => 'Did ' + who() + ' wake up just now?', med: () => 'Did ' + dog() + ' get medicine just now?' };
const who = () => S.cfg.baby || 'your baby';
let pending = null, expire, playT;
const svg = inner => { const x = el('span', { ariaHidden: 'true' }); x.innerHTML = '<svg viewBox="0 0 60 60">' + inner + '</svg>'; return x.firstChild; }; // fixed drawings only

function drawScene() {
  const sc = $('scene'), t = TONES[S.cfg.tone] || TONES[2]; sc.style.setProperty('--skin', t[0]); sc.style.setProperty('--shade', t[1]);
  const asleep = !!openSleep();
  sc.classList.toggle('asleep', pending ? pending.type === 'sleep' || (asleep && pending.type !== 'wake') : asleep);
  sc.classList.toggle('eat', pending?.type === 'feed'); sc.classList.toggle('dog', pending?.type === 'med');
  $('sceneT').textContent = cap(who()) + (asleep ? ', asleep,' : ', awake,') + ' beside ' + dog();
  drawMood(); $('tray').hidden = !!pending; if (pending) return;
  const want = ['feed', asleep ? 'wake' : 'sleep', 'med'].join(); if ($('tray').dataset.now === want) return;
  $('tray').dataset.now = want; const names = { feed: 'Bottle', sleep: 'Blanket', wake: 'Wake up', med: 'Dog medicine' };
  $('tray').replaceChildren(...want.split(',').map(type => { const b = el('button', { id: 'i_' + type }, svg(ICON[type]), el('span', { textContent: names[type] })); drag(b, type); return b; }));
}
// Her mood is a guess from the times, unless someone just said how she is (told).
let told = null;
function mood() {
  const now = Date.now(), nf = nextFeed(), nn = nextNap(), fed = nf ? now - nf : -Infinity, nap = nn ? now - nn : -Infinity;
  if (openSleep()) return { m: 'asleep' };
  if (told && now < told.until) return { m: told.m, want: told.m === 'hungry' ? 'feed' : told.m === 'tired' ? 'nap' : told.m === 'cry' && Math.max(fed, nap) > -15 * MIN ? (fed >= nap ? 'feed' : 'nap') : '' };
  const newest = Math.max(0, ...S.log.filter(e => e.type !== 'med').map(e => e.end || e.at));
  if (now - newest > 8 * HOUR) return { m: 'play' }; // nobody has logged for a while, so don't guess
  if (S.cfg.cry && fed >= 15 * MIN) return { m: 'cry', want: 'feed' };
  if (S.cfg.cry && nap >= 30 * MIN) return { m: 'cry', want: 'nap' };
  if (fed >= -10 * MIN) return { m: 'hungry', want: 'feed' };
  if (nap >= -15 * MIN) return { m: 'tired', want: 'nap' };
  return { m: 'play' };
}
function drawMood() {
  const { m, want } = mood(), sc = $('scene'), b = who();
  sc.dataset.mood = m; if (want) sc.dataset.want = want; else delete sc.dataset.want;
  const text = pending ? '' : { cry: want === 'feed' ? cap(b) + ' may be crying for a feed' : want === 'nap' ? cap(b) + ' may be crying for a nap' : cap(b) + ' is crying', hungry: cap(b) + ' may be getting hungry', tired: cap(b) + ' may be getting sleepy' }[m] || '';
  if ($('mood').textContent !== text) $('mood').textContent = text; $('mood').hidden = !text;
}
// "She's crying" isn't an entry. Show it for 10 minutes and say what might help.
function feel(raw) {
  const t = BabyParser.normalize(raw), m = /\b(cry|crying|cries|fussy|fussing|screaming|upset)\b/.test(t) ? 'cry' : /\b(tired|sleepy|yawning)\b/.test(t) ? 'tired' : /\b(hungry|starving)\b/.test(t) ? 'hungry' : /\b(happy|playing|smiling|laughing|calm)\b/.test(t) ? 'play' : null;
  if (!m) return false;
  if (/\b(not|isn't|stopped|no longer|wasn't)\b/.test(t)) { told = { m: 'play', until: Date.now() + 10 * MIN }; drawMood(); reply(['Glad to hear it.']); return true; }
  if (openSleep()) { ask('wake', { note: baby() + ' is down as asleep. If that changed, say "yes" or when.' }); return true; }
  told = { m, until: Date.now() + 10 * MIN }; drawMood(); comfort(m); return true;
}
function comfort(m) {
  if (m === 'play') return reply(['Lovely.']);
  const f = last('feed'), s = last('sleep'), now = Date.now(), lines = [];
  if (f && m !== 'tired') lines.push('Last ate ' + span(now - f.at) + ' ago.'); if (s?.end && m !== 'hungry') lines.push('Awake for ' + span(now - s.end) + '.');
  reply(lines.length ? lines : ['Nothing is logged yet, so I have no times to go on.'], [...(m !== 'tired' ? [['Feed', () => ask('feed')]] : []), ...(m !== 'hungry' ? [['Nap', () => ask('sleep')]] : [])]);
}
let giggleT;
$('babyT').addEventListener('click', () => {
  if (pending || openSleep()) return; const m = mood().m; if (m === 'cry') return comfort('cry');
  const c = $('scene').classList; c.add('happy'); clearTimeout(giggleT); giggleT = setTimeout(() => c.remove('happy'), 1700);
});
function play(type) {
  clearTimeout(playT); const c = $('scene').classList; c.remove('happy');
  const c1 = type === 'feed' ? 'eat' : type === 'med' ? 'dog' : null; if (!c1) return; c.add(c1);
  playT = setTimeout(() => { if (pending) return; c.remove(c1); if (c1 === 'eat' && !openSleep()) { c.add('happy'); playT = setTimeout(() => c.remove('happy'), 1700); } }, 2000);
}
function drag(b, type) {
  let from = null, moved = false; const target = $(type === 'med' ? 'dogT' : 'babyT'), other = $(type === 'med' ? 'babyT' : 'dogT'), sc = $('scene').classList, near = type === 'med' ? 'dnear' : 'near';
  const over = (t, e) => { const r = t.getBoundingClientRect(); return e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8; };
  const reset = () => { from = null; b.classList.remove('drag'); b.style.transform = ''; sc.remove(near); };
  b.onpointerdown = e => { if (e.button) return; from = [e.clientX, e.clientY]; moved = false; try { b.setPointerCapture(e.pointerId); } catch {} };
  b.onpointermove = e => {
    if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (!moved && Math.hypot(x, y) < 7) return;
    moved = true; b.classList.add('drag'); b.style.transform = `translate(${x}px,${y}px)`; if (type === 'feed' || type === 'med') sc.toggle(near, over(target, e));
  };
  b.onpointerup = e => {
    if (!from) return; const hit = moved && over(target, e), wrong = moved && !hit && over(other, e); reset();
    if (hit) ask(type); else if (wrong) reply([], [], [type === 'med' ? 'That medicine is for ' + dog() + '. Nothing was logged.' : 'That one is for ' + who() + '. Nothing was logged.']);
  };
  b.onpointercancel = reset;
  b.onclick = () => { if (moved) { moved = false; return; } ask(type); };
}
function ask(type, keep = {}) {
  load(); clearTimeout(playT); $('scene').classList.remove('happy'); quiet(); pending = { type, ...keep }; drawScene();
  const chip = (k, v, t) => { const b = el('button', { textContent: t, ariaPressed: String(pending[k] === v), onclick: () => { pending[k] = pending[k] === v ? undefined : v; for (const x of b.parentNode.children) x.ariaPressed = 'false'; b.ariaPressed = String(pending[k] === v); } }); return b; };
  const rows = [], meds = S.cfg.meds;
  if (type === 'feed') rows.push(el('div', { className: 'row' }, ...(S.cfg.unit === 'ml' ? [60, 90, 120, 150] : [2, 3, 4, 5]).map(n => chip('amount', n, n + ' ' + S.cfg.unit))));
  if (type === 'med' && meds.length > 1) rows.push(el('div', { className: 'row' }, ...meds.map(m => chip('med', m.name, m.name))));
  const at = (t, mins, main) => el('button', { textContent: t, className: main ? 'main' : '', onclick: () => finishAsk({ type, at: Date.now() - mins * MIN }) }), yes = at('Yes, now', 0, true);
  rows.push(el('div', { className: 'row' }, yes, at('15 min ago', 15), at('30 min ago', 30), at('1 hour ago', 60),
    el('button', { textContent: 'Pick a time', onclick: () => { const p = pending, s = openSleep(), now = Date.now(); quiet(); closeAsk(); if (type === 'wake') return edit(s ? { ...s, end: now } : { type: 'sleep', at: now - HOUR, end: now }); edit({ type, at: now, ...(p.amount && { amount: p.amount, unit: S.cfg.unit }), ...(type === 'med' && { med: p.med || meds[0]?.name || 'Medicine' }) }); } }),
    el('button', { textContent: 'Cancel', onclick: () => { quiet(); closeAsk(); } })));
  $('reply').replaceChildren(el('h2', { textContent: ASK[type]() }), ...rows, el('p', { id: 'note', className: 'sum', textContent: keep.note || 'Or say "yes", "20 minutes ago" or "at 3:15".' })); $('reply').querySelector('.row').classList.add('first');
  yes.focus({ preventScroll: true }); clearTimeout(expire); expire = setTimeout(() => { if (pending) { quiet(); closeAsk(); } }, 90000);
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; mic();
  if (R && !blocked) say(ASK[type](), () => { if (pending) listen(); }); else say(ASK[type]());
}
const note = t => { if ($('note')) $('note').textContent = t; };
function closeAsk() { pending = null; $('reply').replaceChildren(); drawScene(); mic(); if (hands && !rec) listen(); }
function finishAsk(...list) {
  const p = pending; if (!p) return; quiet();
  if (p.type === 'med' && S.cfg.meds.length > 1 && !p.med && list.some(a => !a.med)) { ask('med', { note: 'Which medicine? Tap its name, then when. Or say its name.' }); return; }
  pending = null; clearTimeout(expire); mic();
  apply(list.map(a => ({ ...a, ...(a.type === 'feed' && !a.amount && p.amount && { amount: p.amount, unit: S.cfg.unit }), ...(a.type === 'med' && !a.med && { med: p.med || S.cfg.meds[0]?.name || 'Medicine' }) })));
  if (hands && !rec) listen();
}
function heardAnswer(raw) {
  const p = pending; if (!raw) return note('Tap an answer, or tap the microphone to say it.');
  const r = BabyParser.followUp(raw, p.type, S.cfg, Date.now());
  if (r.no) { closeAsk(); return reply(['OK, nothing logged.']); }
  if (r.actions) return finishAsk(...r.actions);
  if (r.choose) return finishAsk({ type: 'med', at: r.at });
  if (r.other) { closeAsk(); return hear(raw); }
  note('Heard "' + raw + '". Say "yes", "20 minutes ago" or "no".');
}
function choose(at) { reply(['Which medicine did ' + dog() + ' get?'], [...S.cfg.meds.map(m => [m.name, () => apply([{ type: 'med', at, med: m.name }])])]); }

const WHY = { not: "That sounded like something that hasn't happened, so I didn't log it.", dog: "I only track the dog's medicine, so I didn't log that.", babymed: "I only track the dog's medicine, not the baby's, so I didn't log that.", time: "I couldn't work out the time. Try \"at 3:15\" or \"20 minutes ago\".", sleep: 'How long was that sleep? Try "slept from 1 to 2:30".', unknown: "I didn't catch something to log.", empty: "I didn't hear anything." };
function hear(raw) {
  load(); const now = Date.now(), r = BabyParser.parse(raw, S.cfg, now), heard = 'Heard: "' + raw + '"';
  if (r.undo) return doUndo();
  if (!r.actions?.length && !r.choose && !r.ask && !r.next && !r.unsure?.some(u => u === 'dog' || u === 'babymed') && feel(raw)) return;
  if ('ask' in r) return answer(r, now);
  const notes = [...new Set(r.unsure)].map(u => WHY[u]);
  if (r.actions.length) apply(r.actions, r.choose ? [...notes, "Which dog medicine? Tap Dog's medicine to add it."] : notes);
  else if (r.choose) choose(r.choose.at);
  else reply(raw ? [heard] : [], [], notes);
}
function answer(r, now) {
  const today = S.log.filter(e => new Date(e.at).toDateString() === new Date().toDateString());
  if (r.next && (r.ask === null || ['feed', 'sleep', 'med'].includes(r.ask))) return reply(r.ask ? [nextLine(r.ask)] : [nextLine('feed'), nextLine('sleep'), ...(nextMed() ? [nextLine('med')] : [])]);
  if (r.total && r.ask !== 'med') return reply(['Today: ' + total(today) + '.']);
  if (r.ask === 'feed') { const f = last('feed'); return reply([f ? detail(f).replace('Ate', baby() + ' ate') + ' at ' + when(f.at) + ', ' + span(now - f.at) + ' ago.' : 'No feeds logged yet.']); }
  if (r.ask === 'sleep') { const s = last('sleep'); return reply([!s ? 'No sleep logged yet.' : s.end ? baby() + ' has been awake ' + span(now - s.end) + ', since ' + when(s.end) + '.' : baby() + ' has been asleep ' + span(now - s.at) + ', since ' + when(s.at) + '.']); }
  if (r.ask === 'med') { const names = S.cfg.meds.length ? S.cfg.meds.map(m => m.name) : ['Medicine']; return reply(names.map(n => { const l = last('med', n); return l ? n + ' was last logged at ' + when(l.at) + '.' : 'No ' + n.toLowerCase() + ' logged yet.'; })); }
  reply(['You can ask when ' + baby() + ' last ate or slept, or when the dog last had medicine.']);
}

// Listening. One path for a tap and for hands-free; a pause ends the sentence, since iPhones may never mark it final.
let rec = null, hands = false, speaking = null, blocked = false, speakT, lock = null, fails = 0;
function mic() { const on = !!rec; $('mic').classList.toggle('on', on); $('micT').textContent = pending && on ? 'Listening: say "yes", or when' : pending ? 'Tap to answer out loud' : hands ? 'Say "Baby log", then what happened' : on ? 'Listening…' : 'Tap and say what happened'; }
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const NOT_SAFARI = IOS && /CriOS|FxiOS|EdgiOS|GSA|FBAN|FBAV|Instagram|DuckDuckGo/.test(navigator.userAgent);
const TROUBLE = {
  none: () => IOS ? "This browser can't listen. Open this page in Safari." : "This browser can't listen. Use Chrome.",
  'not-allowed': () => 'The microphone is blocked. ' + (IOS ? "In Safari, tap the button beside the address, then Website Settings, and set Microphone to Allow. Then reload the page." : 'Tap the icon beside the address, allow the microphone, then reload the page.'),
  'service-not-allowed': () => 'Your phone has speech turned off for this page. ' + (IOS ? 'Open the iPhone Settings app, then General, Keyboard, and turn on Enable Dictation. Then reload this page.' : 'Try Chrome, and allow the microphone.'),
  'audio-capture': () => "The microphone isn't available. Another app or a call may be using it.",
  network: () => 'Listening needs an internet connection.',
  stuck: () => "Your phone didn't start listening." + (IOS ? ' Check that Enable Dictation is on in the iPhone Settings app, under General, Keyboard.' : ''),
  silent: () => "I didn't hear anything. Tap and try again."
};
function trouble(code) {
  const text = (NOT_SAFARI && code !== 'silent' && code !== 'network' ? 'Open this page in Safari, where listening works best. ' : '') + (TROUBLE[code] || TROUBLE.stuck)();
  if (pending) return note('Tap an answer, or type it below. ' + text);
  reply([], [['Talk with the keyboard instead', () => { $('say').focus(); reply(['Tap the small microphone on your keyboard, say what happened, then tap Log.']); }]], [text]);
  if (code !== 'silent') $('reply').append(el('p', { className: 'sum', textContent: 'Problem code: ' + code }));
}
function listen() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) { hands = false; $('hands').checked = false; mic(); return trouble('none'); }
  if (rec || speaking) return;
  const r = rec = new R(); let text = '', done = false, timer, begun = false;
  const watch = setTimeout(() => { if (!done && !begun && rec === r) { quiet(); mic(); if (hands) again(); trouble('stuck'); } }, 8000);
  r.onstart = r.onaudiostart = () => { begun = true; };
  r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = hands;
  const finish = () => {
    if (done) return; done = true; clearTimeout(timer); clearTimeout(watch); if (rec === r) rec = null;
    try { r.abort(); } catch {}
    if (hands) { const c = BabyParser.afterWake(text); if (c) hear(c); else if (pending && text) heardAnswer(text.trim()); } else if (!text.trim()) trouble('silent'); else if (pending) heardAnswer(text.trim()); else hear(text.trim());
    mic(); if (hands) again();
  };
  r.dead = () => { done = true; clearTimeout(timer); clearTimeout(watch); };
  r.finish = finish;
  r.onresult = ev => { if (speaking || done) return; fails = 0; begun = true; text = [...ev.results].map(x => x[0].transcript).join(' ').replace(/\s+/g, ' '); if (pending) note(text); else if (!hands) $('reply').replaceChildren(el('p', { textContent: text })); clearTimeout(timer); timer = setTimeout(finish, 1500); };
  r.onerror = ev => {
    if (done || ev.error === 'no-speech' || ev.error === 'aborted') return; // the end event follows these
    r.dead(); if (rec === r) rec = null;
    if (ev.error === 'network' && hands) again(); else if (ev.error !== 'network') { blocked = !!pending; stopHands(); }
    mic(); trouble(ev.error);
  };
  r.onend = finish;
  try { r.start(); } catch { r.dead(); rec = null; if (hands) again(); else trouble('stuck'); }
  mic();
}
function again() { fails++; setTimeout(() => { if (hands && !document.hidden) listen(); }, Math.min(400 * fails, 8000)); }
async function stay() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
function stopHands() { hands = false; $('hands').checked = false; lock?.release?.().catch(() => {}); lock = null; quiet(); mic(); }
function quiet() { const r = rec; rec = null; if (r) { r.onend = r.onresult = r.onerror = null; r.dead?.(); try { r.abort(); } catch {} } }
$('mic').onclick = () => { if (hands) { stopHands(); reply(['Hands-free is off.']); } else if (rec) rec.finish(); else { blocked = false; if (speaking) { speaking = null; window.speechSynthesis.cancel(); } if (!pending) $('reply').replaceChildren(); listen(); } };
$('hands').onchange = e => { if (e.target.checked) { quiet(); hands = true; fails = 0; stay(); listen(); } else stopHands(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) return; load(); draw(); if (hands) { stay(); if (!rec) listen(); } });

// Editing
const local = t => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
function edit(e) {
  const f = {}, field = (k, label, props) => { f[k] = el(props.options ? 'select' : 'input', { id: 'e_' + k }); if (props.options) f[k].append(...props.options.map(([v, t]) => el('option', { value: v, textContent: t }))); const { options, ...p } = props; Object.assign(f[k], p); return el('label', {}, label, f[k]); };
  const rows = [field('at', e.type === 'sleep' ? 'Fell asleep' : 'Time', { type: 'datetime-local', value: local(e.at), required: true })];
  if (e.type === 'sleep') rows.push(field('end', 'Woke up (blank if still asleep)', { type: 'datetime-local', value: e.end ? local(e.end) : '' }));
  if (e.type === 'feed') rows.push(field('amount', 'Amount', { type: 'number', step: 'any', min: 0, inputMode: 'decimal', value: e.amount || '' }), field('unit', 'Measure', { options: [['oz', 'Ounces'], ['ml', 'Millilitres']], value: e.unit || S.cfg.unit }), field('minutes', 'Minutes nursing', { type: 'number', min: 0, inputMode: 'numeric', value: e.minutes || '' }), field('side', 'Side', { options: [['', 'Not noted'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']], value: e.side || '' }));
  if (e.type === 'med') rows.push(field('med', 'Medicine', { value: e.med, required: true }));
  const err = el('p', { className: 'warn', role: 'alert' });
  const commit = fn => { load(); const before = JSON.parse(JSON.stringify(S.log)); fn(); if (save()) { undo = before; $('edit').close(); draw(); return true; } S.log = before; err.textContent = 'That was not saved.'; };
  $('editF').replaceChildren(el('h2', { id: 'editT', textContent: e.type === 'feed' ? 'Feed' : e.type === 'sleep' ? 'Sleep' : "Dog's medicine" }), ...rows, err, el('div', { className: 'row end' },
    e.id ? el('button', { type: 'button', textContent: 'Delete', onclick: () => commit(() => { S.log = S.log.filter(x => x.id !== e.id); }) && reply(['Deleted.'], [['Undo', doUndo]]) }) : null,
    el('button', { type: 'button', textContent: 'Cancel', onclick: () => $('edit').close() }), el('button', { className: 'main', textContent: 'Save' })));
  $('editF').onsubmit = ev => {
    ev.preventDefault(); const n = { id: e.id || newId(), type: e.type, at: f.at.value === local(e.at) ? e.at : new Date(f.at.value).getTime() };
    if (n.at > Date.now()) return err.textContent = 'That time is in the future.';
    if (e.type === 'sleep' && f.end.value) { n.end = e.end && f.end.value === local(e.end) ? e.end : new Date(f.end.value).getTime(); if (n.end <= n.at) return err.textContent = 'Waking up has to be after falling asleep.'; if (n.end > Date.now()) return err.textContent = 'That time is in the future.'; }
    if (e.type === 'feed') { if (+f.amount.value) { n.amount = +f.amount.value; n.unit = f.unit.value; } if (+f.minutes.value) n.minutes = +f.minutes.value; if (f.side.value) n.side = f.side.value; }
    if (e.type === 'med') n.med = f.med.value.trim() || 'Medicine';
    if (commit(() => { S.log = [...S.log.filter(x => x.id !== n.id), n]; })) reply(['Saved.'], [['Undo', doUndo]]);
  };
  $('edit').showModal();
}

// Settings
const medRow = m => { const r = el('div', { className: 'med' }, el('input', { value: m.name, placeholder: 'Name', ariaLabel: 'Medicine name' }), el('input', { value: m.hours || '', type: 'number', min: 0, step: 'any', inputMode: 'decimal', placeholder: 'Hours', ariaLabel: 'Hours between doses' })); r.append(el('button', { textContent: '×', ariaLabel: 'Remove medicine', onclick: () => { r.remove(); saveSet(); } })); return r; };
$('openSet').onclick = () => { load(); $('babyN').value = S.cfg.baby; $('dogN').value = S.cfg.dog; $('unitS').value = S.cfg.unit; $('toneS').value = S.cfg.tone; $('feedH').value = S.cfg.feedH || ''; $('napM').value = S.cfg.napM || ''; $('usual').textContent = hints(); $('aloud').checked = S.cfg.aloud; $('cry').checked = S.cfg.cry; $('meds').replaceChildren(...S.cfg.meds.map(medRow)); $('siri').textContent = location.href.split(/[?#]/)[0] + '#say='; $('set').showModal(); };
$('addMed').onclick = () => { $('meds').append(medRow({ name: '' })); $('meds').lastChild.firstChild.focus(); };
$('setDone').onclick = () => { saveSet(); $('set').close(); };
function saveSet() { load(); S.cfg = { baby: $('babyN').value.trim(), dog: $('dogN').value.trim(), unit: $('unitS').value, tone: +$('toneS').value, feedH: +$('feedH').value || 0, napM: +$('napM').value || 0, aloud: $('aloud').checked, cry: $('cry').checked, meds: [...$('meds').children].map(r => ({ name: r.children[0].value.trim(), hours: +r.children[1].value || 0 })).filter(m => m.name) }; save(); draw(); }
$('set').addEventListener('input', saveSet);
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('siri').textContent); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Press and hold the address to copy'; } };
$('save').onclick = () => {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, d = t => t ? new Date(t).toLocaleString() : '';
  const csv = [['What', 'Time', 'Woke up', 'Amount', 'Measure', 'Minutes', 'Side', 'Medicine'], ...[...S.log].sort((a, b) => a.at - b.at).map(e => [e.type === 'med' ? 'dog medicine' : e.type, d(e.at), d(e.end), e.amount, e.amount && e.unit, e.minutes, e.side, e.med])].map(r => r.map(q).join(',')).join('\r\n');
  const u = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); el('a', { href: u, download: 'baby-log.csv' }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
};
$('typed').onsubmit = e => { e.preventDefault(); const v = $('say').value.trim(); if (v) { $('say').value = ''; $('say').blur(); quiet(); mic(); if (pending) heardAnswer(v); else hear(v); } };
$('more').onclick = () => { days += 14; draw(); };

// "Hey Siri" opens this page with #say=…; clear it first so a refresh can't log twice.
function fromSiri() { if (!location.hash.startsWith('#say=')) return; let t = location.hash.slice(5); try { t = decodeURIComponent(t); } catch {} history.replaceState(null, '', location.pathname + location.search); hear(t.trim()); }
window.addEventListener('hashchange', fromSiri);
window.addEventListener('storage', e => { if (e.key === KEY) { undo = null; load(); draw(); } });
setInterval(drawNow, 30000);
load(); draw(); mic(); fromSiri();
}

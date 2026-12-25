// Turns a spoken sentence into log actions. No page access, so it can be tested alone.
(function (root) {
  const ONES = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19 };
  const TENS = { twenty:20,thirty:30,forty:40,fifty:50 };
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasName = (t, n) => !!n && new RegExp('\\b' + esc(n.toLowerCase()) + '\\b').test(t);

  function normalize(raw) {
    let t = ' ' + raw.toLowerCase().replace(/[’‘]/g, "'").replace(/\b([ap])\.\s?m\b\.?/g, '$1m').replace(/[!?;"]/g, ' ').replace(/,/g, ' , ').replace(/\.(?!\d)/g, ' , ') + ' ';
    t = t.replace(/\b(for|to|too)(?= (ounces?|oz)\b)/g, m => m === 'for' ? '4' : '2');
    t = t.replace(/\b(twenty|thirty|forty|fifty)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?\b/g, (_, a, b) => TENS[a] + (b ? ONES[b] : 0));
    t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g, m => ONES[m]);
    t = t.replace(/\bhalf an? (hour|ounce)\b/g, '0.5 $1').replace(/\b(?:an?|1) (hour|ounce) and a half\b/g, '1.5 $1s')
      .replace(/\b(\d+) and a half\b/g, '$1.5').replace(/\b(\d+) (hours?|ounces?) and a half\b/g, '$1.5 $2')
      .replace(/\ba couple(?: of)?(?= (hours|minutes|ounces))/g, '2').replace(/\ban? (?=(hour|minute|ounce)\b)/g, '1 ')
      .replace(/\b(\d+) hours? (?:and )?(\d+) min(?:ute)?s?\b/g, (_, h, m) => (+h * 60 + +m) + ' minutes');
    t = t.replace(/\bnoon\b/g, '12:00 pm').replace(/\bmidnight\b/g, '12:00 am')
      .replace(/\bhalf past (\d+)\b/g, '$1:30').replace(/\b(?:a )?quarter (?:past|after) (\d+)\b/g, '$1:15')
      .replace(/\b(?:a )?quarter (?:to|till) (\d+)\b/g, (_, h) => ((+h + 10) % 12 + 1) + ':45');
    return t.replace(/\s+/g, ' ').trim();
  }

  const CLOCK = "(\\d{1,2})(?:(?::| )(\\d{2})(?! ?(?:ounces?|oz|ml|min|hours?|milli)))?(?: ?o'clock)?(?: ?(am|pm))?(?! ?(?:ounces?|oz|ml|min|hours?|milli|\\.\\d))\\b";

  // The most recent moment, not after `limit`, when a clock showed this time.
  function clock(h, m, ap, limit, text) {
    h = +h; m = +(m || 0);
    if (h > 23 || m > 59) return null;
    if (!ap && h <= 12) {
      if (/\bmorning\b/.test(text)) ap = 'am';
      else if (/\b(afternoon|evening|tonight|last night)\b/.test(text)) ap = h === 12 && /night/.test(text) ? 'am' : 'pm';
    }
    const hours = ap ? [h % 12 + (ap === 'pm' ? 12 : 0)] : h > 12 || h === 0 ? [h] : [h % 12, h % 12 + 12];
    const out = [];
    for (const hh of hours) for (const back of [0, 1, 2]) {
      const d = new Date(limit); d.setDate(d.getDate() - back); d.setHours(hh, m, 0, 0);
      if (d.getTime() <= limit) out.push(d.getTime());
    }
    let pool = out;
    if (/\byesterday\b/.test(text)) {
      const y = new Date(limit); y.setDate(y.getDate() - 1);
      pool = out.filter(x => new Date(x).toDateString() === y.toDateString());
    }
    return pool.length ? Math.max(...pool) : null;
  }

  const unit = (n, u) => +n * (/^h/.test(u) ? HOUR : MIN);

  function times(t, now) {
    let m = t.match(new RegExp('\\b(?:from|between) ' + CLOCK + ' (?:to|until|till|and) ' + CLOCK));
    if (m) {
      const end = clock(m[4], m[5], m[6], now, t);
      const start = end && clock(m[1], m[2], m[3], end - MIN, m[3] ? '' : t.replace(/yesterday/, ''));
      if (start) return { start, end };
      return { bad: true };
    }
    if ((m = t.match(/\b(\d+(?:\.\d+)?) (hours?|minutes?|mins?) ago\b/))) return { at: now - unit(m[1], m[2]) };
    if ((m = t.match(new RegExp("\\b(?:at|since|around|about) (?:about |around )?" + CLOCK)))
      || (m = t.match(/\b(\d{1,2}):(\d{2})(?: ?(am|pm))?\b/)) || (m = t.match(/\b(\d{1,2})() ?(am|pm)\b/))) {
      const at = clock(m[1], m[2], m[3], now, t);
      return at ? { at } : { bad: true };
    }
    if (/\b(yesterday|last night|this morning|earlier)\b/.test(t)) return { bad: true };
    return {};
  }

  const MED = /\b(medicines?|medications?|meds?|pills?|tablets?|doses?|drops)\b/;
  const FEED = /\b(ate|eat|eats|eating|eaten|fed|feed|feeds|feeding|nursed|nursing|nurse|breastfed|breastfeeding|bottle|formula|drank|drinking|milk)\b/;
  const WOKE = /\b(woke|woken|awake|wakes|waking|got up|is up|she's up|he's up|baby's up|up from)\b/;
  const SLEEP = /\b(asleep|sleep|sleeping|sleeps|slept|nap|naps|napping|napped|put (?:her|him|the baby|baby) down|went down|bed)\b/;
  const NOT = /\b(not|never|no|don't|didn't|doesn't|hasn't|haven't|isn't|won't|wouldn't|can't|refused|refuses|skipped|forgot|almost|trying|tried|going to|gonna|will|need|needs|should|wants?|if|remind|before)\b/;

  function kind(t, cfg) {
    const named = (cfg.meds || []).some(m => hasName(t, m.name));
    const dog = /\b(dogs?|puppy|pup)\b/.test(t) || hasName(t, cfg.dog);
    if (named || MED.test(t)) return !dog && !named && (/\bbaby\b/.test(t) || hasName(t, cfg.baby)) ? 'babymed' : 'med';
    if (dog) return 'dog';
    if (WOKE.test(t)) return 'wake';
    if (FEED.test(t)) return 'feed';
    if (SLEEP.test(t)) return 'sleep';
    return null;
  }

  function one(t, k, cfg, now, shared) {
    let w = times(t, now);
    if (w.bad) return { unsure: 'time' };
    if (!w.at && !w.start && shared) w = shared;
    const at = w.at || w.start || now;
    let m;
    if (k === 'med') {
      const hits = (cfg.meds || []).filter(x => hasName(t, x.name));
      if (hits.length) return hits.map(x => ({ type: 'med', at, med: x.name }));
      if ((cfg.meds || []).length > 1) return { choose: true, at };
      return { type: 'med', at, med: cfg.meds && cfg.meds[0] ? cfg.meds[0].name : 'Medicine' };
    }
    if (k === 'feed') {
      const e = { type: 'feed', at };
      if ((m = t.match(/\b(\d+(?:\.\d+)?) ?(ounces?|oz|ml|mls|milliliters?|millilitres?)\b/))) { e.amount = +m[1]; e.unit = /^o/.test(m[2]) ? 'oz' : 'ml'; }
      const mins = [...t.replace(/\b[\d.]+ (?:hours?|minutes?|mins?) ago\b/g, '').matchAll(/\b(\d+(?:\.\d+)?) (hours?|minutes?|mins?)\b/g)];
      if (mins.length) e.minutes = Math.round(mins.reduce((s, x) => s + unit(x[1], x[2]) / MIN, 0));
      else if (w.end) e.minutes = Math.round((w.end - w.start) / MIN);
      const l = /\bleft\b/.test(t), r = /\bright\b(?! now)/.test(t);
      if (/\bboth (sides|breasts)\b/.test(t) || (l && r)) e.side = 'both'; else if (l) e.side = 'left'; else if (r) e.side = 'right';
      return e;
    }
    if (k === 'wake') return { type: 'wake', at };
    if (w.end) return { type: 'sleep', at: w.start, end: w.end };
    m = t.replace(/\b[\d.]+ (?:hours?|minutes?|mins?) ago\b/g, '').match(/\b(\d+(?:\.\d+)?) (hours?|minutes?|mins?)\b/);
    if (m) {
      const len = unit(m[1], m[2]);
      if (/\b(been|is|she's|he's) (?:been )?(asleep|sleeping|napping)\b/.test(t)) return { type: 'sleep', at: now - len };
      if (w.at) return w.at + len <= now ? { type: 'sleep', at: w.at, end: w.at + len } : { unsure: 'time' };
      return { type: 'sleep', at: now - len, end: now };
    }
    if (/\b(slept|napped)\b/.test(t) && !w.at) return { unsure: 'sleep' };
    return { type: 'sleep', at };
  }

  // Returns {actions, unsure} | {undo} | {ask} | {choose, at}
  function parse(raw, cfg, now) {
    cfg = cfg || {}; now = now || Date.now();
    const t = normalize(raw);
    if (!t) return { actions: [], unsure: ['empty'] };
    if (/^(please )?(undo|delete that|scratch that|never ?mind|cancel that)\b/.test(t)) return { undo: true };
    if (/^(when|when's|did|has|have|how|what|what's|is|was|does)\b/.test(t) || /\?\s*$/.test(raw)) {
      const k = kind(t, cfg);
      const about = k === 'wake' || (!k && /\bwake\b/.test(t)) ? 'sleep' : k;
      return { ask: about, next: /\b(next|due|should|again|need|needs)\b/.test(t), total: /\bhow (much|many|long)\b/.test(t) && /\b(today|so far)\b/.test(t) };
    }
    const parts = [];
    for (const p of t.split(/ (?:and then|and|then|,|but) /)) {
      const c = p.replace(/^[, ]+|[, ]+$/g, ''); if (!c) continue;
      const k = kind(c, cfg), last = parts[parts.length - 1];
      if (k && !(last && !last.k)) parts.push({ t: c, k });
      else if (last) { last.t += ' and ' + c; last.k = last.k || k; }
      else parts.push({ t: c, k });
    }
    const found = parts.map(p => times(p.t, now)).filter(w => w.at || w.start);
    const shared = found.length === 1 && found[0].at ? found[0] : null;
    const actions = [], unsure = []; let choose = null;
    for (const p of parts) {
      if (!p.k) { unsure.push('unknown'); continue; }
      if (NOT.test(p.t)) { unsure.push('not'); continue; }
      if (p.k === 'dog' || p.k === 'babymed') { unsure.push(p.k); continue; }
      const r = one(p.t, p.k, cfg, now, shared);
      if (r.unsure) unsure.push(r.unsure);
      else if (r.choose) choose = { at: r.at };
      else actions.push(...[].concat(r));
    }
    return { actions, unsure, choose };
  }

  // The answer to "did that happen just now?", such as "yes", "20 minutes ago, 4 ounces" or "no".
  function followUp(raw, type, cfg, now) {
    cfg = cfg || {}; now = now || Date.now();
    const t = normalize(raw), YES = /\b(yes|yeah|yep|yup|yes she did|now|sure|correct|okay|ok)\b/;
    let b = t.replace(/^(?:(?:no|nope|yes|yeah|yep|yup|okay|ok|sure|um|uh|it was|about|around)\b[ ,]*)+/, '').replace(/[ ,]+$/, '');
    const no = /^(no|nope|cancel|never ?mind|stop|close)\b/.test(t);
    if (!b) return no ? { no: true } : YES.test(t) ? done('') : {};
    if (/^(cancel|never ?mind|stop|close)\b/.test(b) || NOT.test(b)) return { no: true };
    if (/^\d{1,2}(:\d{2}| ?(am|pm)| o'clock)/.test(b)) b = 'at ' + b;
    if (/^\d+(\.\d+)? (hours?|minutes?|mins?)$/.test(b)) b += ' ago';
    const k = kind(b, cfg);
    if (k && k !== type) return { other: true };
    const w = times(b, now);
    if (w.bad) return { unclear: 'time' };
    const told = w.at || w.start || k || (YES.test(t) && !no) || (type === 'feed' && /\b\d+(\.\d+)? ?(ounces?|oz|ml|mls|mill\w+|hours?|minutes?|mins?)\b|\b(left|right|both)\b/.test(b));
    return told ? done(b, k) : no ? { no: true } : {};
    function done(body, known) {
      const lead = { feed: 'ate', sleep: 'fell asleep', wake: 'woke up', med: 'medicine' }[type];
      const r = one(known ? body : (lead + ' ' + body).trim(), type, cfg, now, null);
      return r.unsure ? { unclear: r.unsure } : r.choose ? { choose: true, at: r.at } : { actions: [].concat(r) };
    }
  }

  // Hands-free mode only acts on what follows "baby log".
  function afterWake(raw) {
    const m = raw.match(/\bbaby(?:'s)?[\s,-]*(?:b?log|logs|logged)\b[\s,.:]*(.*)$/i);
    return m ? m[1].trim() : null;
  }

  root.BabyParser = { parse, followUp, afterWake, normalize };
  if (typeof module !== 'undefined') module.exports = root.BabyParser;
})(typeof window !== 'undefined' ? window : globalThis);

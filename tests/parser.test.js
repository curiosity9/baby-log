const { test } = require('node:test'), assert = require('node:assert');
const { parse, followUp, afterWake } = require('../parser.js');
const now = new Date(2026, 11, 25, 15, 40).getTime();
const cfg = { baby: 'Rosie', dog: 'Max', meds: [{ name: 'Apoquel', hours: 12 }] };
const hm = x => { const d = new Date(x); return d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
const show = (s, c = cfg) => { const r = parse(s, c, now); return (r.actions || []).map(a => [a.type, hm(a.at), a.end && hm(a.end), a.amount && a.amount + a.unit, a.minutes && a.minutes + 'min', a.side, a.med].filter(Boolean).join(' ')).join(' | ') || (r.choose ? 'choose' : r.undo ? 'undo' : 'ask' in r ? 'ask ' + r.ask : 'none ' + r.unsure); };
const cases = {
  'She ate four ounces': 'feed 25 15:40 4oz',
  'she ate for ounces': 'feed 25 15:40 4oz',
  'Rosie had a bottle of 120 ml at 3:15': 'feed 25 15:15 120ml',
  'fed her two and a half ounces twenty minutes ago': 'feed 25 15:20 2.5oz',
  'nursed on the left for 10 minutes and the right for 5 minutes': 'feed 25 15:40 15min both',
  'she ate at 3 4 ounces': 'feed 25 15:00 4oz',
  'She ate at 5 am.': 'feed 25 5:00',
  'she ate last night at 11': 'feed 24 23:00',
  'She fell asleep': 'sleep 25 15:40',
  'she fell asleep half an hour ago': 'sleep 25 15:10',
  'she fell asleep an hour and a half ago': 'sleep 25 14:10',
  'she slept from 1 to 2:30': 'sleep 25 13:00 25 14:30',
  'she slept from 11 to 1': 'sleep 25 11:00 25 13:00',
  'she napped for 2 hours': 'sleep 25 13:40 25 15:40',
  "she's been asleep for 20 minutes": 'sleep 25 15:20',
  'she just woke up': 'wake 25 15:40',
  'woke up at quarter to three': 'wake 25 14:45',
  'she woke up and ate 3 ounces': 'wake 25 15:40 | feed 25 15:40 3oz',
  'she ate 4 ounces and fell asleep at 3:30': 'feed 25 15:30 4oz | sleep 25 15:30',
  'gave the dog his medicine': 'med 25 15:40 Apoquel',
  'gave Max his pill at 8 this morning': 'med 25 8:00 Apoquel',
  'fed the baby and gave the dog her pill': 'feed 25 15:40 | med 25 15:40 Apoquel',
  "she didn't eat": 'none not',
  "I haven't given the dog his medicine": 'none not',
  'I need to give the dog his medicine': 'none not',
  'the dog ate': 'none dog',
  'gave the baby medicine': 'none babymed',
  'did the dog get his medicine': 'ask med',
  'when did she last eat': 'ask feed',
  'nice weather today': 'none unknown',
  'she ate this morning': 'none time',
  'undo that': 'undo'
};
for (const [s, want] of Object.entries(cases)) test(s, () => assert.equal(show(s), want));
test('two medicines, neither named', () => assert.equal(show('gave the dog his pill', { meds: [{ name: 'A1' }, { name: 'B2' }] }), 'choose'));
test('hands-free phrase', () => { assert.equal(afterWake('um baby log she ate'), 'she ate'); assert.equal(afterWake('she ate dinner'), null); });

const ans = (s, type) => { const r = followUp(s, type, cfg, now); return r.actions ? r.actions.map(a => [a.type, hm(a.at), a.end && hm(a.end), a.amount && a.amount + a.unit, a.side, a.med].filter(Boolean).join(' ')).join('|') : Object.keys(r).join() || 'unclear'; };
for (const [s, type, want] of [
  ['yes', 'feed', 'feed 25 15:40'], ['Yes, just now.', 'sleep', 'sleep 25 15:40'], ['twenty minutes ago four ounces', 'feed', 'feed 25 15:20 4oz'],
  ['no, 20 minutes ago', 'feed', 'feed 25 15:20'], ['no', 'feed', 'no'], ['not yet', 'med', 'no'], ['never mind', 'sleep', 'no'],
  ['at 3:15', 'wake', 'wake 25 15:15'], ["3 o'clock", 'med', 'med 25 15:00 Apoquel'], ['about half an hour', 'sleep', 'sleep 25 15:10'],
  ['yes 4 ounces', 'feed', 'feed 25 15:40 4oz'], ['left side', 'feed', 'feed 25 15:40 left'], ['gave the dog his pill', 'feed', 'other'],
  ['she fell asleep at 3', 'sleep', 'sleep 25 15:00'], ['what a day', 'feed', 'unclear'], ['', 'feed', 'unclear']
]) test('answer ' + type + ': ' + s, () => assert.equal(ans(s, type), want));

for (const [s, k, n] of [['when should she eat next', 'feed', true], ["when's the next nap", 'sleep', true], ['when is the next feeding', 'feed', true], ['when is the dog medicine due', 'med', true], ["what's next", null, true], ['when did she last eat', 'feed', false], ['when did she wake up', 'sleep', false]])
  test('question: ' + s, () => { const r = parse(s, cfg, now); assert.equal(r.ask, k); assert.equal(r.next, n); assert.equal(r.actions, undefined); });

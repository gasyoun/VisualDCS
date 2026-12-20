/**
 * Headless render test for sanskrit_collocations.html (roadmap drain A27).
 *
 * Same pattern as test_concordance.js: load the page's script-twin data
 * (visual/coll_data.js, packed by gen_collocations_data.py from the published
 * visual/coll_compact.json), run the page's inline <script> against a minimal DOM
 * stub, then assert on the lemma list, POS/search filters, collocate groups, and the
 * click-through navigation between lemmas that are themselves in the top-800.
 *
 *   node tests/test_collocations.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const REPO = path.resolve(__dirname, '..');
const HTML = path.join(REPO, 'sanskrit_collocations.html');
const TWIN = path.join(REPO, 'visual', 'coll_data.js');
const SRC_JSON = path.join(REPO, 'visual', 'coll_compact.json');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('  ok   ' + name); }
  catch (e) { failures++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

// --- minimal DOM stub -------------------------------------------------------------
function makeEl(tag) {
  return { tagName: tag, innerHTML: '', textContent: '', _attrs: {},
    setAttribute(k, v) { this._attrs[k] = v; },
    getAttribute(k) { return this._attrs[k]; },
    focus() { document.activeElement = this; } };
}
const els = { app: makeEl('div') };
const document = { activeElement: null, getElementById: (id) => els[id] || (els[id] = makeEl('div')) };
const sandbox = { document, console, window: null };
sandbox.window = sandbox;
vm.createContext(sandbox);

const html = fs.readFileSync(HTML, 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]);
assert.strictEqual(scripts.length, 1, 'expected exactly one inline <script> in the page');

console.log('sanskrit_collocations.html — headless render');

let COLL = null;
check('coll_data.js twin loads and matches the published coll_compact.json', () => {
  vm.runInContext(fs.readFileSync(TWIN, 'utf8'), sandbox, { filename: 'visual/coll_data.js' });
  COLL = sandbox.window.COLL_DATA;
  assert.ok(COLL, 'window.COLL_DATA not set by the twin');
  assert.strictEqual(COLL.lemmaCount, 800, 'twin lemmaCount drifted');
  const src = JSON.parse(fs.readFileSync(SRC_JSON, 'utf8'));
  // JSON round-trip: the twin's objects live in the vm realm, so their prototypes
  // differ from the host realm and deepStrictEqual would fail on that alone.
  const twin = JSON.parse(JSON.stringify(COLL.lemmas));
  assert.deepStrictEqual(twin, src, 'twin lemmas drifted from coll_compact.json');
});

check('the page inline script runs without throwing', () => {
  vm.runInContext(scripts[0], sandbox, { filename: 'sanskrit_collocations.html' });
});

// The page nests its panes inside #app; the stub renders each element separately,
// so the effective output is the concatenation of the three rendered containers.
const out = () => els.app.innerHTML
  + (els.lemmallist ? els.lemmallist.innerHTML : '')
  + (els.detail ? els.detail.innerHTML : '');
const fmt = (n) => n.toLocaleString('ru-RU');
const detailLemma = () => els.detail.innerHTML.match(/<(h2|span) class="big"[^>]*>([^<]*)<\/\1>/)?.[2];

// Node has no native focus/keyboard event synthesis. Assert the HTML contract
// that gives Tab/Enter/Space their browser behavior, then exercise the exact
// click binding that the native button runs (no event-specific app handler).
function activateButton(tag) {
  assert.match(tag, /^<button\b/, 'expected a native tab-focusable button');
  assert.match(tag, /\btype="button"/);
  assert.doesNotMatch(tag, /\s(?:disabled|tabindex)\b/);
  const handler = tag.match(/\sonclick="([^"]+)"/)?.[1];
  assert.ok(handler, 'native button has no activation binding');
  document.activeElement = makeEl('button');
  vm.runInContext(handler, sandbox);
  assert.strictEqual(document.activeElement, els['collocation-lemma'],
    'focus must move to the new detail after replacing the activating button');
}

check('stats header shows 800 lemmas and the packed collocate-ref total', () => {
  assert.ok(out().includes(fmt(COLL.lemmaCount)), 'lemma count missing');
  assert.ok(out().includes(fmt(COLL.collocateRefs)), 'collocate refs missing');
  assert.ok(out().includes('n ≥ ' + fmt(COLL.minFreq)), 'min-freq note missing');
});

check('lemma list renders all 800 rows and preselects the first (kṛ)', () => {
  assert.strictEqual((out().match(/class="lemmarow/g) || []).length, 800,
    'expected 800 lemma rows');
  assert.ok(/class="lemmarow sel"/.test(out()), 'no selected row');
  assert.strictEqual(detailLemma(), 'kṛ', 'first lemma kṛ not shown in the detail');
  assert.strictEqual(document.activeElement, null, 'initial render should not steal focus');
});

check('detail panel renders the selected lemma with POS-grouped collocates', () => {
  const e = COLL.lemmas['kṛ'];
  assert.ok(e && e.v.length, 'fixture assumption: kṛ has verb collocates');
  assert.ok(out().includes('Глаголы'), 'verb group heading missing');
  assert.ok(out().includes('Существительные'), 'noun group heading missing');
  assert.ok(out().includes('>' + e.v[0][0] + '</b>'), 'top verb collocate missing');
  assert.ok(out().includes(fmt(e.v[0][1])), 'top verb collocate count missing');
});

check('POS filter narrows the list to the verb slice (300 rows)', () => {
  sandbox.setPos('verb');
  const rows = (out().match(/class="lemmarow/g) || []).length;
  const verbs = Object.values(COLL.lemmas).filter(e => e.pos === 'verb').length;
  assert.strictEqual(rows, verbs, 'verb filter row count wrong');
  sandbox.setPos('all');
});

check('diacritic-insensitive search narrows the list (asju → dakṣiṇa etc.)', () => {
  sandbox.setSearch('daksi');
  const rows = (out().match(/class="lemmarow/g) || []).length;
  assert.ok(rows > 0 && rows < 800, 'search did not narrow the list');
  assert.ok(out().includes('dakṣiṇa'), 'dakṣiṇa not matched by "daksi"');
  sandbox.setSearch('');
});

check('selectLemma navigates between lemmas; goBack returns', () => {
  sandbox.selectLemma(encodeURIComponent('dakṣiṇa'));
  assert.strictEqual(detailLemma(), 'dakṣiṇa', 'dakṣiṇa detail missing');
  const navTarget = (COLL.lemmas['dakṣiṇa'].nn.find(p => COLL.lemmas[p[0]]) || [])[0];
  assert.ok(navTarget, 'fixture assumption: dakṣiṇa has an in-top-800 noun collocate');
  sandbox.selectLemma(encodeURIComponent(navTarget));
  assert.strictEqual(detailLemma(), navTarget, 'navigation to collocate failed');
  sandbox.goBack();
  assert.strictEqual(detailLemma(), 'dakṣiṇa', 'goBack did not restore dakṣiṇa');
});

check('filtered lemmas and navigable collocates have native Tab/Enter/Space controls', () => {
  sandbox.setSearch('gam');
  const gam = els.lemmallist.innerHTML.match(/(<[^>]+>)<span class="lm">gam<\/span>/)?.[1];
  assert.ok(gam, 'expected gam in the filtered list');
  activateButton(gam);
  assert.strictEqual(detailLemma(), 'gam');
  assert.match(els.detail.innerHTML, /id="collocation-lemma" tabindex="-1"/);

  const chip = els.detail.innerHTML.match(/(<[^>]+class="chip nav"[^>]*>)<b>([^<]+)<\/b>/);
  assert.ok(chip, 'fixture assumption: gam has a navigable collocate');
  assert.ok(els.detail.innerHTML.indexOf('id="collocation-lemma"') < chip.index,
    'Tab from the focused heading should reach the collocate');
  activateButton(chip[1]);
  assert.strictEqual(detailLemma(), chip[2]);
  assert.doesNotMatch(sandbox.chipHtml('__not_a_lemma__', 1, 1), /<button\b|\bonclick=|\btabindex=/,
    'a collocate without a card must stay non-interactive');

  document.activeElement = makeEl('button');
  sandbox.goBack();
  assert.strictEqual(detailLemma(), 'gam');
  assert.strictEqual(document.activeElement, els['collocation-lemma']);
  sandbox.setSearch('');
});

check('visible outside-navigation label is limited to noninteractive collocates', () => {
  const saved = sandbox.DATA;
  try {
    sandbox.DATA = { lemmas: { inside: {} } };
    const inside = sandbox.chipHtml('inside', 5, 8);
    const outside = sandbox.chipHtml('outside', 3, 8);
    assert.match(inside, /^<button class="chip nav"/);
    assert.match(inside, /onclick="selectLemma\(/);
    assert.match(inside, /class="w">5<\/span>/);
    assert.doesNotMatch(inside, /Вне навигационного списка/);
    assert.match(outside, /^<span class="chip dead"/);
    assert.doesNotMatch(outside, /<button\b|\bonclick=|\btabindex=/);
    assert.match(outside, /class="w">3<\/span>/);
    assert.match(outside, /<span class="nav-note">Вне навигационного списка<\/span>/);
  } finally {
    sandbox.DATA = saved;
  }
});

check('the visible introduction explains the sentence count shown on collocates', () => {
  const intro = html.match(/<p class="sub">([\s\S]*?)<\/p>/)?.[1].replace(/\s+/g, ' ');
  assert.ok(intro, 'expected an introduction above the collocation widget');
  assert.match(intro, /Число у коллоката показывает, в скольких предложениях корпуса встречаются обе леммы/);
  assert.match(intro, /не обязательно стоят рядом или связаны синтаксически/);

  const saved = sandbox.DATA;
  const savedSelection = sandbox.state.sel;
  const savedDetail = els.detail.innerHTML;
  try {
    sandbox.DATA = { lemmas: {
      test_anchor: { n: 11, pos: 'noun', v: [], nn: [['test_pair', 3], ['test_other', 1]], a: [], o: [] },
      test_pair: { n: 8, pos: 'noun', v: [], nn: [], a: [], o: [] },
    } };
    sandbox.state.sel = 'test_anchor';
    sandbox.renderDetail();
    const pairs = [...els.detail.innerHTML.matchAll(
      /<b>(test_pair|test_other)<\/b><span class="w">(\d+)<\/span>/g
    )].map(([, lemma, count]) => [lemma, Number(count)]);
    assert.deepStrictEqual(pairs, [['test_pair', 3], ['test_other', 1]]);
  } finally {
    sandbox.DATA = saved;
    sandbox.state.sel = savedSelection;
    els.detail.innerHTML = savedDetail;
  }
});

check('unknown lemma navigation is a no-op', () => {
  const before = out();
  sandbox.selectLemma(encodeURIComponent('zzz-not-a-lemma'));
  assert.strictEqual(out(), before, 'unknown lemma changed the render');
});

check('no NaN/undefined/Infinity leaked into the rendered output', () => {
  assert.ok(!/NaN|undefined|Infinity/.test(out()), 'placeholder artifact found in output');
});

console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
process.exit(failures ? 1 : 0);

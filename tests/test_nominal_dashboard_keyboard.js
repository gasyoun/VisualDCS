/**
 * Regression for the nominal paradigm's native cell controls.
 *
 * CI: node tests/test_nominal_dashboard_keyboard.js
 * Optional isolated keyboard fixture with installed Playwright/Chromium:
 * node tests/test_nominal_dashboard_keyboard.js --browser /usr/bin/chromium
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'sanskrit_nominal_dashboard.html'), 'utf8');
const script = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1])
  .find(code => code.includes('var D = window.PARADIGM_NOMINAL;'));
assert.ok(script, 'the nominal grid renderer script is present');

const specimen = (form, n) => ({
  n, lemmas: 1, segmentable: n, forms: [[n, form]], endings: [[n, form]], examples: [],
});
const fixture = {
  cases: ['Nom', 'Acc', 'Ins', 'Dat', 'Abl', 'Gen', 'Loc', 'Voc'],
  numbers: ['Sing', 'Dual', 'Plur'],
  totals: {
    gridTokens: 5, cpdTokens: 0, lemmaIds: 2, nominalUniverseTokens: 5,
    unplaceableTokens: 0, reconstructedUnsandhiedTokens: 0,
  },
  source: { db: 'synthetic', sourceCommit: 'fixture', sha256: 'fixture' },
  corpusRelease: 'fixture',
  classes: {
    '-a': {
      n: 5, label: '-a', exemplar: 'fixture', lemmas: 2, note: 'synthetic',
      upos: { NOUN: 5 }, cpdTokens: 0,
      genders: {
        Masc: { n: 5, cellsAttested: 2, cells: {
          'Nom.Sing': specimen('fixture-singular', 3),
          'Acc.Plur': specimen('fixture-plural', 2),
        } },
      },
    },
  },
};

function attrs(markup) {
  return Object.fromEntries(Array.from(markup.matchAll(/([\w-]+)="([^"]*)"/g), m => m.slice(1)));
}

function element(a = {}) {
  return {
    attrs: a, innerHTML: '', events: {},
    getAttribute(name) { return this.attrs[name] ?? null; },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    addEventListener(event, fn) { this.events[event] = fn; },
    appendChild() {}, scrollIntoView() {},
  };
}

function checkContract() {
  const app = element(), detail = element(), select = element();
  let cells;
  function readGrid() {
    if (cells) return cells;
    const grid = app.innerHTML.match(/<table class="grid">([\s\S]*?)<\/table>/)?.[1];
    assert.ok(grid, 'the semantic table is present');
    assert.equal(Array.from(grid.matchAll(/<th(?:\s|>)/g)).length, 12);
    cells = Array.from(grid.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g), ([, markup, content]) => {
      const cell = element(attrs(markup));
      const button = content.match(/<button\b([^>]*)>/);
      cell.button = button ? element(attrs(button[1])) : null;
      cell.querySelector = (selector) => {
        assert.equal(selector, '.cell-action');
        return cell.button;
      };
      return cell;
    });
    return cells;
  }
  const document = {
    getElementById: (id) => ({ app, detail, clsSel: select })[id],
    querySelector: () => element(),
    querySelectorAll: (selector) => {
      if (selector === '#genChips .chip') return [];
      assert.equal(selector, 'td.cell');
      return readGrid().filter(cell => cell.getAttribute('class') === 'cell');
    },
    createElement: () => element(),
  };
  vm.runInNewContext(script, { window: { PARADIGM_NOMINAL: fixture }, document });

  assert.equal(readGrid().length, 24, '8 row headers by 3 data columns');
  assert.equal(cells.filter(cell => cell.getAttribute('class') === 'zero' && !cell.button).length, 22);
  const active = cells.filter(cell => cell.button);
  assert.deepEqual(active.map(cell => cell.getAttribute('data-cell')), ['Nom.Sing', 'Acc.Plur'],
    'native button tab order skips unattested cells and follows the table order');
  for (const cell of active) {
    assert.equal(cell.button.getAttribute('type'), 'button');
    assert.equal(cell.button.getAttribute('tabindex'), null, 'use the native tab order');
    assert.equal(cell.button.getAttribute('aria-controls'), 'detail');
    assert.ok(cell.button.getAttribute('aria-label'));
    assert.equal(cell.button.getAttribute('aria-pressed'), 'false');
  }
  // Both keyboard activations of a native button dispatch click, which bubbles to its cell.
  active[0].events.click();
  assert.match(detail.innerHTML, /fixture-singular/);
  assert.equal(active[0].button.getAttribute('aria-pressed'), 'true');
  active[1].events.click();
  assert.match(detail.innerHTML, /fixture-plural/);
  assert.equal(active[0].button.getAttribute('aria-pressed'), 'false');
  assert.equal(active[0].getAttribute('data-selected'), 'false');
  assert.equal(active[1].button.getAttribute('aria-pressed'), 'true');
  assert.equal(active[1].getAttribute('data-selected'), 'true');
}
checkContract();
console.log('Nominal grid markup and activation contract passed');

async function checkBrowser(executablePath) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath, headless: true, chromiumSandbox: true });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    await context.route('**/*', route => route.abort());
    const page = await context.newPage();
    await page.setContent('<main class="wrap"><div id="app"></div></main>');
    await page.evaluate(value => { window.PARADIGM_NOMINAL = value; }, fixture);
    await page.addScriptTag({ content: script });
    const first = page.locator('td[data-cell="Nom.Sing"] button');
    const next = page.locator('td[data-cell="Acc.Plur"] button');
    const detail = page.locator('#detail');
    await page.locator('#genChips button:not([disabled])').last().focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('td[data-cell="Nom.Sing"] button:focus').count(), 1);
    await page.keyboard.press('Enter');
    assert.match(await detail.innerText(), /fixture-singular/);
    assert.equal(await first.getAttribute('aria-pressed'), 'true');

    await page.keyboard.press('Tab');
    assert.equal(await page.locator('td[data-cell="Acc.Plur"] button:focus').count(), 1);
    await page.keyboard.press('Space');
    assert.match(await detail.innerText(), /fixture-plural/);
    assert.equal(await first.getAttribute('aria-pressed'), 'false');
    assert.equal(await next.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('td[data-cell="Acc.Plur"] button:focus').count(), 1);
    console.log('Offline Chromium: Tab → Enter → Tab → Space passed');
  } finally {
    await browser.close();
  }
}
if (process.argv[2] === '--browser') {
  checkBrowser(process.argv[3]).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

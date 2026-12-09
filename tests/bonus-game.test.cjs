const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const url = 'https://alloccasionsbingo.com/free/?from=pdf';

test('bonus destination has one constant and the QR uses the existing local generator', () => {
  assert.equal(source.split(url).length - 1, 1);
  assert.match(source, /const FREE_BONUS_GAME_URL =/);
  assert.match(source, /bonus\.querySelector\("img"\)\.src = createQrDataUrl\(FREE_BONUS_GAME_URL\)/);
  assert.match(source, /bonus\.querySelector\("a"\)\.href = FREE_BONUS_GAME_URL/);
  assert.match(source, /const margin = 4;/);
  assert.match(css, /\.bingo-pack\.instructions-page \.free-bonus img \{ width: 104px; height: 104px;/);
});

test('only the Bingo template changes; Printables template is byte-for-byte unchanged', () => {
  const baseline = fs.readFileSync(path.join(__dirname, 'fixtures/printables-instructions.html'), 'utf8');
  const template = text => text.match(/<template id="instructionsTemplate">[\s\S]*?<\/template>/)[0];
  assert.equal(template(html), template(baseline));
  const bingo = html.match(/<template id="bingoInstructionsTemplate">[\s\S]*?<\/template>/)[0];
  assert.match(bingo, /Want another game free\?/);
  assert.match(bingo, /Join our email list and we'll send you Singalong Party Bingo free: 100 printable cards plus the playlist\./);
  assert.match(bingo, />alloccasionsbingo.com\/free<\/a>/);
  assert.match(source, /if \(isBingoBrand\) \{[\s\S]*?const bonus = page.querySelector\("\.free-bonus"\)/);
});

test('Bingo PDF links include playlist, bonus and thank-you destinations with correctly scaled bounds', () => {
  const c = { FREE_BONUS_GAME_URL: url };
  vm.createContext(c);
  vm.runInContext(source.slice(source.indexOf('function addBingoPdfLinks('), source.indexOf('async function createPdfBlobFromCurrentLayout(')), c);
  const calls = [];
  const pdf = { link: (...args) => calls.push(args) };
  const sheet = {
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 408, height: 528 }),
    querySelectorAll: selector => {
      assert.equal(selector, '.bingo-pack.instructions-page a[href], .bingo-thank-you a[href], .bingo-pack .free-bonus img');
      return [
        { tagName: 'A', href: 'https://open.spotify.com/playlist/example', getBoundingClientRect: () => ({ left: 150, top: 600, width: 100, height: 10 }) },
        { tagName: 'IMG', getBoundingClientRect: () => ({ left: 150, top: 600, width: 52, height: 52 }) },
      ];
    },
  };
  c.addBingoPdfLinks(pdf, sheet, {sheetWidth: 816, sheetHeight: 1056});
  assert.deepEqual(calls[0].slice(0, 4), [100, 800, 200, 20]);
  assert.equal(calls[0][4].url, 'https://open.spotify.com/playlist/example');
  assert.equal(calls[1][4].url, url);
  sheet.querySelectorAll = () => [];
  c.addBingoPdfLinks(pdf, sheet, {sheetWidth: 816, sheetHeight: 1056});
  assert.equal(calls.length, 2);
  assert.match(source, /pdf\.addImage\(image,[\s\S]*?addBingoPdfLinks\(pdf, sheet, sizing\)/);
});

test('Bingo instructions use the requested four steps and full-width bonus treatment', () => {
  const bingo = html.match(/<template id="bingoInstructionsTemplate">[\s\S]*?<\/template>/)[0];
  assert.equal((bingo.match(/<li>/g) || []).length, 4);
  assert.doesNotMatch(bingo, /Host note|instructions-end/);
  assert.match(bingo, /BONUS GIFT/);
  assert.match(bingo, /Scan for your free game/);
  assert.match(bingo, /Agree a winning pattern before starting/);
  assert.match(source, /Print your cards and cut out the markers\. Check the music before guests arrive \(see page 2\)\./);
  assert.match(source, /Full songs in Spotify\. Press the main Play button\. Shuffle is fine\./);
  assert.match(css, /background: rgba\(233, 35, 124, 0\.09\)/);
  assert.match(source, /\.pdf-export-area \.bingo-pack\.instructions-page \.free-bonus/);
});

test('thank-you bonus link is Bingo-only, uses the shared destination and adds no QR', () => {
  for (const brand of ['all-occasions-bingo', 'all-occasions-printables']) {
    const appended = [], classes = [];
    const page = { classList: { add: value => classes.push(value) }, querySelector: () => ({append: el => appended.push(el)}) };
    const c = {
      FREE_BONUS_GAME_URL: url,
      thankYouTemplate: {content: {firstElementChild: {cloneNode: () => page}}},
      applyBrandConfiguration() {}, getCurrentBrand: () => ({id: brand}),
      document: {createElement: tag => ({tag, children: [], append(el) {this.children.push(el);}})},
    };
    vm.createContext(c);
    vm.runInContext(source.slice(source.indexOf('function renderThankYou('), source.indexOf('function renderExtras(')), c);
    assert.equal(c.renderThankYou(), page);
    assert.equal(appended.length, brand === 'all-occasions-bingo' ? 1 : 0);
    if (appended.length) {
      assert.equal(appended[0].children[0].href, url);
      assert.equal(appended[0].children[0].textContent, 'Want another game free? Visit alloccasionsbingo.com/free');
      assert.equal(appended[0].children[0].tag, 'a');
    }
  }
});

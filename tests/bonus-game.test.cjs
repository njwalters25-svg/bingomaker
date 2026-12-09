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

test('downloaded PDF gets correctly positioned clickable annotations for the link and QR only', () => {
  const c = { FREE_BONUS_GAME_URL: url };
  vm.createContext(c);
  vm.runInContext(source.slice(source.indexOf('function addBonusGamePdfLinks('), source.indexOf('async function createPdfBlobFromCurrentLayout(')), c);
  const calls = [];
  const pdf = { link: (...args) => calls.push(args) };
  const sheet = {
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 408, height: 528 }),
    querySelectorAll: selector => {
      assert.equal(selector, '.bingo-pack .free-bonus a, .bingo-pack .free-bonus img');
      return [ { getBoundingClientRect: () => ({ left: 150, top: 600, width: 100, height: 10 }) } ];
    },
  };
  c.addBonusGamePdfLinks(pdf, sheet, {sheetWidth: 816, sheetHeight: 1056});
  assert.deepEqual(calls[0].slice(0, 4), [100, 800, 200, 20]);
  assert.equal(calls[0][4].url, url);
  sheet.querySelectorAll = () => [];
  c.addBonusGamePdfLinks(pdf, sheet, {sheetWidth: 816, sheetHeight: 1056});
  assert.equal(calls.length, 1);
  assert.match(source, /pdf\.addImage\(image,[\s\S]*?addBonusGamePdfLinks\(pdf, sheet, sizing\)/);
});

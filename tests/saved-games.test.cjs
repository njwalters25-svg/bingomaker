const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../bingo-storage.js'), 'utf8'), context);

function clientFor(rows, respond) {
  const calls = [];
  return { calls, from(table) {
    assert.equal(table, 'bingo_games');
    const request = {};
    return {
      select(fields) {
        assert.equal(fields, 'id, name, updated_at, kind:data->>kind');
        return this;
      },
      order(column, options) {
        assert.equal(column, 'id');
        assert.equal(options.ascending, true);
        return this;
      },
      limit(size) { request.size = size; return this; },
      gt(column, value) { assert.equal(column, 'id'); request.after = value; return this; },
      then(resolve, reject) {
        calls.push({ ...request });
        return Promise.resolve().then(() => respond?.(request, calls.length)
          || { data: rows.filter(row => !request.after || row.id > request.after).slice(0, request.size), error: null })
          .then(resolve, reject);
      },
    };
  } };
}

const rows = Array.from({ length: 23 }, (_, i) => ({
  id: String(i).padStart(3, '0'), name: `Game ${String(23 - i).padStart(2, '0')}`,
  kind: i % 4 === 0 ? 'picture-bingo' : i % 2 ? null : 'music-bingo',
  updated_at: '2026-12-08',
}));

test('pages by ID, keeps legacy music games, separates picture games and sorts names', async () => {
  for (const kind of ['music-bingo', 'picture-bingo']) {
    const client = clientFor(rows);
    const result = await context.window.loadBingoGameList(client, kind);
    assert.equal(result.error, null);
    const expected = rows.filter(row => (row.kind === 'picture-bingo') === (kind === 'picture-bingo'))
      .sort((a, b) => a.name.localeCompare(b.name));
    assert.deepEqual(Array.from(result.data, row => row.id), expected.map(row => row.id));
    assert.deepEqual(client.calls, [{ size: 10 }, { size: 10, after: '009' }, { size: 10, after: '019' }]);
  }
});

test('reduces timed-out batches without skipping or duplicating games', async () => {
  const client = clientFor(rows, request => request.size > 2
    ? { data: null, error: { code: '57014', message: 'statement timeout' } } : null);
  const result = await context.window.loadBingoGameList(client, 'music-bingo');
  assert.equal(result.error, null);
  assert.equal(result.data.length, rows.filter(row => row.kind !== 'picture-bingo').length);
  assert.equal(new Set(result.data.map(row => row.id)).size, result.data.length);
  assert.deepEqual(client.calls.slice(0, 3).map(call => call.size), [10, 5, 2]);
});

test('failed pages never return a misleading partial list or retry indefinitely', async () => {
  for (const code of ['57014', '401']) {
    const client = clientFor(rows, () => ({ data: null, error: { code, message: 'unavailable' } }));
    const result = await context.window.loadBingoGameList(client, 'music-bingo');
    assert.equal(result.data, null);
    assert.equal(result.error.code, code);
    assert.equal(client.calls.length, code === '57014' ? 4 : 1);
  }
  const client = clientFor(rows, (_request, number) => {
    if (number > 1) throw Error('network failed');
  });
  const result = await context.window.loadBingoGameList(client, 'music-bingo');
  assert.equal(result.data, null);
  assert.equal(result.error.message, 'network failed');
});

test('empty lists and null names are handled', async () => {
  assert.equal((await context.window.loadBingoGameList(clientFor([]), 'music-bingo')).data.length, 0);
  const client = clientFor([
    { id: '1', name: null },
    { id: '2', name: 'Same', updated_at: '2026-12-01' },
    { id: '3', name: 'Same', updated_at: '2026-12-08' },
  ]);
  assert.deepEqual(Array.from((await context.window.loadBingoGameList(client, 'music-bingo')).data, row => row.id), ['3', '2', '1']);
});

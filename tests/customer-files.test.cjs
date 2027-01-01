const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const core = require("../music-production-core.js");
const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
function setup(overrides = {}) {
  const generated = [],
    rendered = [];
  const session = core.createSession({
    brand: "all-occasions-bingo",
    quantities: [50, 100],
    items: ["song"],
    makeCards(items, count) {
      generated.push(count);
      return Array.from({ length: count }, (_, i) => [`${count}-${i}`]);
    },
    async render(count, type, cards, progress) {
      rendered.push({ count, type, cards });
      progress(1, 1);
      return { blob: { size: 100 }, pageCount: 1 };
    },
    ...overrides,
  });
  return { session, generated, rendered };
}
test("brand defaults and optional quantities are explicit", () => {
  assert.deepEqual(
    core.quantitiesFor("all-occasions-bingo"),
    [50, 100, 200, 300],
  );
  assert.deepEqual(core.quantitiesFor("all-occasions-printables"), [100, 200, 300]);
  assert.deepEqual(
    core.validateQuantities("all-occasions-printables", [300, 100, 200]),
    [100, 200, 300],
  );
  for (const quantities of [[], [50, 50], [400]])
    assert.throws(() =>
      core.validateQuantities("all-occasions-bingo", quantities),
    );
  assert.throws(() =>
    core.validateQuantities("all-occasions-printables", [50]),
  );
});
test("only selected quantities are generated, once, and every document shares identical ordered cards", async () => {
  const { session, generated, rendered } = setup();
  await session.run();
  assert.deepEqual(generated, [50, 100]);
  assert.equal(rendered.length, 6);
  for (const count of generated) {
    const calls = rendered.filter((c) => c.count === count);
    assert.equal(calls[0].cards, calls[1].cards);
    assert.equal(calls[1].cards, calls[2].cards);
  }
  assert(
    session.tasks.every(
      (t) => t.status === "ready" && t.pagesCompleted === 1 && t.bytes === 100,
    ),
  );
});
test("existing generated cards are copied, not regenerated or modified", async () => {
  const cards = Array.from({ length: 100 }, (_, i) => [`saved-${i}`]);
  const original = JSON.stringify(cards);
  const { session, generated } = setup({
    quantities: [100],
    currentCards: cards,
  });
  await session.run();
  assert.deepEqual(generated, []);
  assert.deepEqual(session.cards.get(100), cards);
  assert.notEqual(session.cards.get(100), cards);
  assert.equal(JSON.stringify(cards), original);
});
test("a failed document retries alone, with the same cards, while completed documents remain ready", async () => {
  const calls = [];
  let fail = true;
  const { session, generated } = setup({
    quantities: [50],
    async render(count, type, cards) {
      calls.push({ type, cards });
      if (type === "cards-two-up" && fail) throw Error("test failure");
      return { blob: { size: 100 } };
    },
  });
  await session.run();
  assert.deepEqual(
    session.tasks.map((t) => t.status),
    ["ready", "failed", "ready"],
  );
  fail = false;
  await session.retry("50-twoUp");
  assert.equal(calls.length, 4);
  assert.equal(calls[1].cards, calls[3].cards);
  assert.deepEqual(generated, [50]);
  await session.run();
  assert.equal(calls.length, 4);
  assert(session.tasks.every((t) => t.status === "ready"));
});
test("Etsy limit excludes oversized PDFs but permits exactly 20,000,000 bytes", async () => {
  for (const size of [core.LIMIT, core.LIMIT + 1]) {
    const { session } = setup({
      quantities: [50],
      types: ["full"],
      async render() {
        return { blob: { size } };
      },
    });
    await session.run();
    assert.equal(
      session.tasks[0].status,
      size === core.LIMIT ? "ready" : "failed",
    );
    if (size > core.LIMIT) assert.equal(session.tasks[0].result, null);
  }
});
test("uniqueness and card counts are verified before rendering", async () => {
  for (const makeCards of [
    () => Array(50).fill(["duplicate"]),
    () => [["short"]],
  ]) {
    const { session, rendered } = setup({ quantities: [50], makeCards });
    await session.run();
    assert.equal(rendered.length, 0);
    assert(session.tasks.every((t) => t.status === "failed"));
  }
});
test("invalid document types and overlapping runs are rejected", async () => {
  assert.throws(() => setup({ types: ["unknown"] }));
  assert.throws(() => setup({ types: ["full", "full"] }));
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const { session } = setup({
    quantities: [50],
    types: ["full"],
    async render() {
      await wait;
      return { blob: { size: 1 } };
    },
  });
  const running = session.run();
  await assert.rejects(session.run(), /already running/);
  release();
  await running;
  assert.throws(() => session.retry("missing"), /Unknown/);
});
test("existing filenames, print controls and ZIP routing remain available", () => {
  const context = {
    getProductNameForFilename: () => "80s-music-bingo",
    getProductNameForTitle: () => "80s Music Bingo",
  };
  vm.createContext(context);
  vm.runInContext(
    source.slice(
      source.indexOf("function getProductionFileBaseName("),
      source.indexOf("function cloneForPdf("),
    ),
    context,
  );
  assert.equal(
    context.getPdfFilename("extras"),
    "START HERE - How to play & playlist links.pdf",
  );
  assert.equal(
    context.getPrintDocumentTitle("extras"),
    "START HERE: How to play & playlist links",
  );
  for (const count of [50, 100, 200, 300]) {
    assert.equal(
      context.getProductionPdfFilename(count, "instructions"),
      context.getPdfFilename("extras"),
    );
    assert.equal(
      context.getProductionPdfFilename(count, "full"),
      "80s Music Bingo Bingo Cards.pdf",
    );
    assert.equal(
      context.getProductionPdfFilename(count, "twoUp"),
      "80s Music Bingo Bingo Cards 2 to a page.pdf",
    );
  }
  assert.match(html, /id="customerFilesButton"/);
  assert.match(html, /id="downloadFullPdf"/);
  assert.match(html, /id="downloadTwoUpPdf"/);
  assert.match(html, /id="downloadExtrasPdf"/);
  const wrapper = source.slice(
    source.indexOf("async function downloadAllCustomerFiles()"),
    source.indexOf("async function printExport("),
  );
  assert.match(wrapper, /destination:"zip"/);
  assert.doesNotMatch(wrapper, /showDirectoryPicker|html2canvas|fetch\(/);
  assert.match(source, /printExport\("cards-full"\)/);
});

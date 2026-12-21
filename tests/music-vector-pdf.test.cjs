const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vector = require("../music-vector-pdf.js");
test("PDF colors retain opaque brand colors and blend transparent tints on white", () => {
  assert.deepEqual(vector.color("rgb(233, 35, 124)"), [233, 35, 124]);
  assert.deepEqual(vector.color("rgba(233, 35, 124, 0.09)"), [253, 235, 243]);
  assert.equal(vector.color("rgba(0, 0, 0, 0)"), null);
});
test("asset timeouts reject clearly and settled work does not leave a timer running", async () => {
  assert.equal(
    await vector.withTimeout(Promise.resolve("ready"), "timeout", 20),
    "ready",
  );
  await assert.rejects(
    vector.withTimeout(new Promise(() => {}), "Artwork did not load", 5),
    /Artwork did not load/,
  );
});
test("native generation uses one measured page and zero-specificity print scopes", () => {
  const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
  const native = source.slice(
    source.indexOf("function nativePrintStyles("),
    source.indexOf("async function createProductionPdfForCount("),
  );
  assert.doesNotMatch(
    native,
    /html2canvas|renderCurrentOutput|makeUniqueCards/,
  );
  assert.match(native, /:where\(\.native-pdf-area\)/);
  assert.match(native, /packageCards\.slice/);
  const renderer = fs.readFileSync(
    path.join(__dirname, "../music-vector-pdf.js"),
    "utf8",
  );
  assert.match(renderer, /pdf\.text\(/);
  assert.match(renderer, /pdf\.link\(/);
  assert.match(renderer, /resources\.images\.get\(source\)/);
  assert.match(renderer, /putOnlyUsedFonts:\s*true/);
});

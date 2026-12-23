const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { test } = require("node:test");
const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const start = source.indexOf("function getPersistedSettingsSnapshot()");
const end = source.indexOf("function applyEditionSettings(", start);
const fn = source.slice(start, end);
const assetFields = ["headerImageData", "markerImageData", "freeImageData", "spotifyFullQrData", "spotifyPreviewQrData", "youtubePlaylistQrData"];
function fixture(brandId, count) {
  const edition = Object.fromEntries(assetFields.map(field => [field, "data:image/png;base64," + field.repeat(30000)]));
  const others = {...edition, headerImageData: "other brand header"};
  const currentItems = Array.from({length:75}, (_, i) => "Song " + i + " - Artist " + i);
  const currentCards = Array.from({length:count}, (_, i) => Array.from({length:25}, (_, j) => j === 12 ? "__FREE__" : currentItems[(i+j)%75]));
  const snapshot = {brandId, productName:"Disco Music Bingo", count:String(count), currentItems, currentCards,
    items:currentItems.join("\n"), generatedSettingsDirty:false, spotifyFullUrl:"https://example.com/playlist", ...edition,
    editions:{[brandId]:edition,otherBrand:others}};
  return snapshot;
}
test("compact persist snapshots keep exact artworks and card arrays without duplicate top-level assets", () => {
  for (const brandId of ["all-occasions-printables","all-occasions-bingo"]) {
    for (const count of [50, 300]) {
      const snapshot = fixture(brandId,count);
      const context = { getSettingsSnapshot: () => structuredClone(snapshot) };
      vm.createContext(context);
      vm.runInContext(fn,context);
      const compact = JSON.parse(JSON.stringify(context.getPersistedSettingsSnapshot()));
      for (const field of assetFields) {
        assert.equal(Object.hasOwn(compact,field),false);
        assert.equal(compact.editions[brandId][field],snapshot[field]);
        assert.ok(Object.hasOwn(snapshot,field));
      }
      assert.deepEqual(compact.editions,snapshot.editions);
      assert.deepEqual(compact.currentCards,snapshot.currentCards);
      assert.deepEqual(compact.currentItems,snapshot.currentItems);
      assert.equal(compact.spotifyFullUrl,snapshot.spotifyFullUrl);
      assert.ok(JSON.stringify(compact).length < JSON.stringify(snapshot).length * .8);
    }
  }
});
test("missing or non-identical edition artwork is retained for compatibility", () => {
  for (const snapshot of [{brandId:"a",headerImageData:"legacy"}, {brandId:"a",headerImageData:"legacy",editions:{a:{headerImageData:"different"}}}]) {
    const context = { getSettingsSnapshot: () => structuredClone(snapshot) };
    vm.createContext(context); vm.runInContext(fn,context);
    assert.equal(context.getPersistedSettingsSnapshot().headerImageData,"legacy");
  }
});

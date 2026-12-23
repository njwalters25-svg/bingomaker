const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const ids = ['all-occasions-bingo','all-occasions-printables'];
const context = { brands: Object.fromEntries(ids.map(id => [id, {}])), URL, JSON, Set, Object, Number, Array, String, Boolean, Error };
vm.createContext(context);
vm.runInContext(app.slice(app.indexOf('function parseItems('), app.indexOf('function getMasterListItems(')), context);
vm.runInContext(app.slice(app.indexOf('function parseMusicProject('), app.indexOf('function applyEditionSettings(')), context);
const fixture = () => {
  const songs = Array.from({length:75}, (_,i) => `Song ${i} - Artist`);
  const edition = {primaryColor:'#123456',highlightColor:'#abcdef',freePreset:'disco',headerImageData:'data:image/jpeg;base64,YWJj',markerImageData:'data:image/png;base64,YWJj',spotifyFullUrl:'https://open.spotify.com/playlist/abc',catalogueVisible:true};
  const card = songs.slice(0,24); card.splice(12,0,'__FREE__');
  return { format:'music-bingo-project-v1',settings:{ brandId:ids[0],editions:{ [ids[0]]:edition,[ids[1]]:{...edition,spotifyFullUrl:'https://open.spotify.com/playlist/def'} },productName:'Disco Music Bingo',count:'1',items:songs.join('\n'),masterItems:songs.join('\n'),currentItems:songs,currentCards:[card],pageSize:'letter',cardsPerPage:'2',selectedCloudGameId:'must-not-be-imported' } };
};
test('imports both brand editions and exact card order without inherited cloud ID or automatic catalogue visibility',()=>{
  const doc = fixture(); const result = context.parseMusicProject(JSON.stringify(doc));
  assert.equal(result.productName,'Disco Music Bingo');
  assert.deepEqual(JSON.parse(JSON.stringify(result.currentCards)),doc.settings.currentCards);
  for (const id of ids) {
    assert.equal(result.editions[id].spotifyFullUrl,doc.settings.editions[id].spotifyFullUrl);
    assert.equal(result.editions[id].headerImageData,doc.settings.editions[id].headerImageData);
    assert.equal(result.editions[id].catalogueVisible,false);
  }
  assert.equal(Object.hasOwn(result,'selectedCloudGameId'),false);
});
test('rejects malformed, unsafe, and duplicate card files without changing state',()=>{
  for (const mutate of [d=>d.format='picture',d=>d.settings.brandId='__proto__',d=>d.settings.items='one',d=>d.settings.count='401',d=>d.settings.editions[ids[0]].spotifyFullUrl='javascript:alert(1)',d=>d.settings.editions[ids[0]].headerImageData='data:image/svg+xml;base64,YWJj',d=>d.settings.currentCards.push(d.settings.currentCards[0]),d=>d.settings.currentCards[0][12]='bad']) {
    const doc=fixture(); mutate(doc); assert.throws(()=>context.parseMusicProject(JSON.stringify(doc)));
  }
});
test('import loads only after confirmation and detaches from existing saved record',async()=>{
  const doc = fixture(); let applied=null, saved=0, rendered=0, status='';
  Object.assign(context,{getProductName:()=> 'Prior game',window:{confirm:()=>false},selectedCloudGameId:'old-record',renderSavedGameOptions:()=>rendered++,applySettingsSnapshot:s=>applied=s,saveSettings:()=>saved++,setStatus:s=>status=s});
  const file={size:1024,text:async()=>JSON.stringify(doc)};
  await context.importMusicProject(file); assert.equal(applied,null); assert.equal(context.selectedCloudGameId,'old-record');
  context.window.confirm=()=>true;
  await context.importMusicProject(file); assert.equal(applied.productName,'Disco Music Bingo'); assert.equal(context.selectedCloudGameId,''); assert.equal(saved,1); assert.equal(rendered,1); assert.match(status,/Save as new/);
});

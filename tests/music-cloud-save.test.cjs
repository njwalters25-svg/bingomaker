const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const app = fs.readFileSync(require("node:path").join(__dirname,"../app.js"), "utf8");
const start = app.indexOf("let cloudSaveInProgress = false;");
const end = app.indexOf("async function loadSelectedCloudGame()", start);
function setup({selected="record-1", dropdown=selected, mismatch=false, readError=false, writeError=false}={}) {
  const calls=[];
  const saved={brandId:"all-occasions-bingo", editions:{a:{header:"art",playlist:"url"},b:{header:"other"}}, currentCards:[["x","y"]]};
  const statusMessage={dataset:{}};
  let payload;
  let writeId;
  const client={from(table) {
    assert.equal(table,"bingo_games");
    let action="read";
    const q={
      insert(p){action="insert";payload=p;return q;},
      update(p){action="update";payload=p;return q;},
      eq(k,v){assert.equal(k,"id");writeId=v;return q;},
      or(){return q;},select(){return q;},
      async single(){
        calls.push(action);
        if(action!=="read") {
          if(writeError)return {error:{message:"network failed"}};
          return {data:{id:writeId||"new-id"},error:null};
        }
        if(readError)return {error:{message:"timeout"}};
        return {data:{id:writeId, name:payload.name, data:mismatch?{changed:true}:{currentCards:saved.currentCards,editions:{b:saved.editions.b,a:saved.editions.a},brandId:saved.brandId}},error:null};
      }
    };
    return q;
  }};
  const context={supabaseClient:client, selectedCloudGameId:selected, savedGameSelect:{value:dropdown},
    statusMessage, setStatus(){}, getProductName:()=>"Example Music Bingo",
    getPersistedSettingsSnapshot:()=>saved, setCloudButtonsBusy(){}, loadSavedGames:async()=>{},console:{error(){}}};
  vm.createContext(context);vm.runInContext(app.slice(start,end),context);
  return {context,calls,statusMessage};
}
test("selection alone must not overwrite another saved game", async()=>{
  const {context,calls}=setup({dropdown:"different-id"});
  assert.equal((await context.saveCloudGame()).state,"blocked");
  assert.deepEqual(calls,[]);
  const handler=app.slice(app.indexOf('savedGameSelect?.addEventListener("change"'),app.indexOf('saveGameButton?.addEventListener("click"'));
  assert.doesNotMatch(handler,/selectedCloudGameId\s*=(?!=)/);
});
test("updates exactly the loaded record, reads it back and tolerates JSONB key reordering", async()=>{
  const {context,calls,statusMessage}=setup();
  const r=await context.saveCloudGame();
  assert.equal(r.state,"verified"); assert.equal(r.id,"record-1");
  assert.deepEqual(calls,["update","read"]);
  assert.equal(statusMessage.dataset.lastCloudSaveState,"verified");
});
test("new game receives a persistent record id", async()=>{
  const {context,calls}=setup({selected:"",dropdown:""});
  const r=await context.saveCloudGame();
  assert.equal(r.state,"verified");assert.equal(r.id,"new-id");
  assert.deepEqual(calls,["insert","read"]);
});
test("write failures, read errors and changed payloads never report verified",async()=>{
  for(const opts of [{writeError:true},{readError:true},{mismatch:true}]){
    const {context,calls,statusMessage}=setup(opts);
    const r=await context.saveCloudGame();
    assert.equal(r.state,"unverified");
    assert.equal(statusMessage.dataset.lastCloudSaveState,"unverified");
    assert.equal(calls.filter(x=>x==="insert"||x==="update").length,1);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inventory } from "../tools/pelusita/inventory.mjs";
import { API_URL, PROFILE, planCatalog, requestAudio, runCatalog, validateWav } from "../tools/pelusita/tts-worker.mjs";

const catalog = (...entries) => ({ schemaVersion: 1, approved: true, entries: entries.map(([id,text]) => ({id,text,approved:true})) });
function wav() {
  const b = Buffer.alloc(46);
  b.write("RIFF",0); b.writeUInt32LE(38,4); b.write("WAVEfmt ",8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(24000,24); b.writeUInt32LE(48000,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36); b.writeUInt32LE(2,40);
  return b;
}
test("inventory lists actual pages and captures V2 FAQs/tutorials without a session", async () => {
  const result = await inventory();
  assert.equal(result.approved,false);
  assert.equal(result.pages.length,18);
  assert.equal(result.pages.find(p=>p.page==="login.html").v2,false);
  const live = result.pages.find(p=>p.page==="clases-ayrpc-2026.html");
  assert.ok(live.faqs.some(f=>f.id==="recovery.help"));
  assert.ok(live.tutorials.some(t=>t.id==="recover-class"));
});
test("same spoken text shares cache, changed answer produces another key", () => {
  const [a,b,c] = planCatalog(catalog(["a","AyRPC 2026"],["b","Armado y Reparación de Computadoras"],["c","Otro texto"]));
  assert.equal(a.key,b.key); assert.notEqual(a.key,c.key);
  assert.match(a.filename,/^[0-9a-f]{64}\.wav$/);
});
test("rejects drafts, duplicate IDs, traversal, extra fields", () => {
  assert.throws(()=>planCatalog({schemaVersion:1,approved:false,entries:[]}));
  assert.throws(()=>planCatalog(catalog(["same","Uno"],["same","Dos"])));
  assert.throws(()=>planCatalog(catalog(["../escape","Uno"])));
  assert.throws(()=>planCatalog({...catalog(["a","Uno"]),profile:{}}));
});
test("validates RIFF audio, rejects errors masquerading as WAV", () => {
  assert.equal(validateWav(wav()).bytes,46);
  assert.throws(()=>validateWav(Buffer.from("error")));
  const b=wav(); b.writeUInt32LE(100,40); assert.throws(()=>validateWav(b));
});
test("uses exact local endpoint and known voice recipe with simulated HTTP", async () => {
  const result = await requestAudio("AyRPC 2026",async(url,options)=>{
    assert.equal(url,API_URL); assert.equal(options.redirect,"error");
    assert.deepEqual(JSON.parse(options.body),{...PROFILE,input:"Armado y Reparación de Computadoras"});
    return new Response(wav(),{status:200});
  });
  assert.equal(result.length,46);
  await assert.rejects(requestAudio("Test",async()=>new Response("error",{status:500})));
});
test("dry run does not create cache or contact engine; generation deduplicates; changed text regenerates", async t => {
  const root=await mkdtemp(join(tmpdir(),"pelusita-tts-test-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const cacheDir=join(root,"cache");
  let calls=0; const synthesize=async()=>{calls++;return wav()};
  const c=catalog(["a","Uno"],["b","Uno"]);
  const plan=await runCatalog({catalog:c,cacheDir,synthesize});
  assert.deepEqual(plan.map(x=>x.status),["missing","missing"]); assert.equal(calls,0);
  await assert.rejects(stat(cacheDir),{code:"ENOENT"});
  const generated=await runCatalog({catalog:c,cacheDir,generate:true,synthesize});
  assert.deepEqual(generated.map(x=>x.status),["generated","cached"]); assert.equal(calls,1);
  assert.equal((await readdir(cacheDir)).length,1);
  const next=await runCatalog({catalog:catalog(["a","Dos"]),cacheDir,generate:true,synthesize});
  assert.equal(next[0].status,"generated"); assert.equal(calls,2);
  assert.ok((await readdir(cacheDir)).every(x=>x.endsWith(".wav")));
});
test("failed synthesis leaves no part files and can be retried", async t=>{
  const root=await mkdtemp(join(tmpdir(),"pelusita-tts-test-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const cacheDir=join(root,"cache");
  const c=catalog(["a","Uno"]);
  const result=await runCatalog({catalog:c,cacheDir,generate:true,synthesize:async()=>Buffer.from("bad")});
  assert.equal(result[0].status,"failed");
  await assert.rejects(stat(cacheDir),{code:"ENOENT"});
  assert.equal((await runCatalog({catalog:c,cacheDir,generate:true,synthesize:async()=>wav()}))[0].status,"generated");
});


test("editorial draft is not eligible for TTS generation", async () => {
  const { readFile } = await import("node:fs/promises");
  const draft = JSON.parse(await readFile(new URL("../tools/pelusita/catalog.draft.json", import.meta.url), "utf8"));
  assert.equal(draft.entries.length,20);
  assert.ok(draft.entries.every(x=>x.approved===false));
  assert.throws(()=>planCatalog(draft));
  assert.throws(()=>planCatalog({...draft,approved:true}));
});

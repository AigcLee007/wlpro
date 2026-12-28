// Standalone integration check. No database access, account changes or external requests.
const assert = require("node:assert/strict");
const axios = require("axios");
const calls = [], charges = [], refunds = [], settlements = [];
const stub = async () => null;
const fake = (name, exports) => {
  const id = require.resolve("../" + name + ".cjs");
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
fake("authStore", {AuthError: class extends Error {}, getSessionUserFromRequest:stub});
fake("billingStore", {
  BillingError: class extends Error {},
  requireBillingAccount: async () => ({accountId:"test"}),
  reservePoints: async (_, amount) => ({chargeId: String(charges.push(amount)), account:{points:100}}),
  refundPoints: async (_, id) => refunds.push(id),
  registerPendingTask: stub,
  settlePendingTask: async (_, status) => settlements.push(status),
});
fake("generationRecordStore", {getGenerationRecordByTaskId:stub, completeGenerationRecordByTaskId:stub});
fake("generatedAssetService", { LINE4_LOCAL_STORAGE_ROOT: __dirname, persistGeneratedImageResults:async p => p });
const db = require("../db.cjs");
db.isMySqlConfigured = () => false;
const catalog = require("../config/production-image-routes.json");
for (const r of catalog.routes) {
  process.env[r.apiKeyEnv] = "regular";
  for (const size of Object.values(r.sizeOverrides || {})) if (size.apiKeyEnv) process.env[size.apiKeyEnv] = "dedicated";
}
let fail = false;
axios.post = async (url, body, config) => {
  calls.push({url,body,auth:config.headers.Authorization});
  if (fail) throw new Error("mock upstream failure");
  if (url.includes("generateContent")) return {data:{candidates:[{content:{parts:["YQ==","Yg=="].map(data => ({inlineData:{mimeType:"image/png",data}}))}}]}};
  if (url.includes("async=true")) return {data:{task_id:"test-id"}};
  return {data:{data:[{url:"https://example.invalid/mock.gif"}]}};
};
axios.get = async (url, config) => {
  calls.push({url, auth:config.headers.Authorization});
  return {data:{status:"SUCCESS", data:[{url:"https://example.invalid/mock.png"}]}};
};

async function run() {
  const server = require("../server.cjs").listen(0,"127.0.0.1");
  await new Promise(resolve => server.once("listening",resolve));
  const request = async (path, body, status=200) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path,
      body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:"test",...body})} : {});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify(result).slice(0,250));
    return result;
  };
  try {
    const catalog = await request("image-routes/catalog");
    assert.equal(catalog.routes.length,28);
    assert.equal(catalog.defaultRouteId,"nano-banana-pro-backup");
    assert.equal(catalog.defaultNanoBananaLine,"4K线路");
    assert.deepEqual(catalog.routes.filter(r => r.isDefaultRoute).map(r => r.id).sort(), [
      "nano-banana-pro-backup", "nano-banana-3-routek", "gpt-image-2-native-4k",
      "gpt-image-2.5-sunburst-native-4k", "gpt-image-2.6-sunburst-mochiai",
    ].sort());
    assert(!JSON.stringify(catalog).includes("apiKeyEnv"));
    const nb = {routeId:"nano-banana-3-directapi",image_size:"2k",layers:true};
    await request("gemini/generate",nb,400);
    await request("gemini/generate",{...nb,image:"YQ==",image_size:"8K"},400);
    await request("generate",{routeId:"nano-banana-pro-line1"},400);
    assert.equal(charges.length,0);
    await request("gemini/generate",{...nb,image:"YQ==",google_search:true});
    assert.equal(charges.at(-1),9);
    assert(calls.at(-1).body.layers && calls.at(-1).body.tools);
    await request("generate",{routeId:"nano-banana-3-routek",image_size:"8K",image_background:"TRANSPARENT"});
    assert.equal(charges.at(-1),8);
    assert.equal(calls.at(-1).body.generationConfig.imageConfig.imageSize,"8K");
    await request("edit",{...nb,image:"YQ==",routeId:"nano-banana-3-mouxi-official"});
    assert.equal(charges.at(-1),6);
    assert(calls.at(-1).body.layer_decomposition);
    assert.equal(calls.at(-1).url, "https://api.mouxihub.com/v1beta/models/gemini-nano-banana-3:generateContent");
    const layered = {routeId:"nano-banana-3-routek",modelId:"nano-banana-3",uiMode:"classic",
      asyncTask:true,layers:true,image_size:"4K",thinking_level:"HIGH",google_search:true,
      contents:[{role:"user",parts:[{text:"test"},{inlineData:{mimeType:"image/png",data:"YQ=="}}]}]};
    const receipt = await request("generate",layered);
    assert.equal(receipt.status,"processing");
    assert.equal(charges.at(-1),5);
    const upstream = calls.at(-1).body;
    assert.equal(upstream.contents[0].parts[0].inlineData.data,"YQ==");
    assert.match(upstream.contents[0].parts[1].text,/独立图层/);
    assert.equal(upstream.generationConfig.imageConfig.imageOutputOptions.mimeType,"image/png");
    assert(upstream.tools);
    const output = await request("task/"+encodeURIComponent(receipt.task_id));
    assert.equal(output.status,"succeeded");
    assert.equal(output.images.length,2);
    assert.equal(settlements.at(-1),"SUCCESS");
    const stable = {routeId:"gpt-image-2.6-sunburst-mouxihub",size:"4096x4096",image_size:"4k"};
    for (const path of ["generate","edit"]) {
      const response = await request(path,{...stable,...(path==="edit"?{image:"YQ=="}:{})});
      assert.equal(charges.at(-1),6);
      assert.equal(calls.at(-1).auth,"Bearer dedicated");
      assert(calls.at(-1).url.includes(path==="edit"?"/edits":"/generations"));
      await request("task/"+encodeURIComponent(response.task_id));
      assert.equal(calls.at(-1).auth,"Bearer dedicated");
      assert.equal(settlements.at(-1),"SUCCESS");
    }
    const gif = {routeId:"gpt-image-2.6-sunburst-osodm-1k",image_size:"1k",output_format:"gif"};
    await request("generate",{...gif,frame_count:25},400);
    await request("generate",{...gif,image_size:"2k"},400);
    await request("generate",gif);
    assert.equal(calls.at(-1).body.frame_count,9);
    assert.equal(charges.at(-1),2);
    for (const route of catalog.routes.filter(r => !r.directKeyOnly)) {
      const size = route.id.includes("osodm") ? "1k" : "2k";
      const before = calls.length;
      await request("generate", {routeId:route.id, size, image_size:size});
      assert.equal(charges.at(-1),route.sizeOverrides?.[size]?.pointCost ?? route.pointCost,route.id);
      assert.equal(calls.length,before+1,route.id);
      const configured = require("../config/production-image-routes.json").routes.find(r => r.id === route.id);
      assert(calls.at(-1).url.startsWith(configured.baseUrl + "/"),route.id);
    }
    fail = true;
    await request("gemini/generate",{...nb,layers:false},500);
    await request("generate",{...nb,layers:false},500);
    assert.equal(refunds.length,2);
    const failed = await request("generate",layered);
    const failure = await request("task/"+encodeURIComponent(failed.task_id));
    assert.equal(failure.status,"failed");
    assert.equal(settlements.at(-1),"FAILED");
    assert.equal(refunds.length,3);
    const originalWarn = console.warn;
    const originalPost = axios.post;
    const diagnostics = [];
    console.warn = (...args) => {
      if (args[0] === "[MouxiNB3]") diagnostics.push(JSON.parse(args[1]));
      else originalWarn(...args);
    };
    try {
      for (const [kind, status, data] of [
        ["html", 200, "<html>private-data</html>"],
        ["auth_or_access", 401, {error:{message:"private-data"}}],
        ["empty_body", 204, ""],
        ["blocked", 200, {promptFeedback:{blockReason:"private-data"}}],
        ["task_receipt", 200, {task_id:"private-data"}],
        ["nested_candidates", 200, {data:{candidates:[]}}],
        ["no_images", 200, {candidates:[{content:{parts:[{text:"private-data"}]}}]}],
        ["unexpected_format", 200, {"private-data":"private-data"}],
      ]) {
        axios.post = async () => {
          const response = {status,data};
          if (status >= 400) throw Object.assign(new Error("private-data"), {response});
          return response;
        };
        const job = await request("generate",{...layered,routeId:"nano-banana-3-mouxi-official"});
        const result = await request("task/"+encodeURIComponent(job.task_id));
        assert.equal(result.status,"failed");
        assert.equal(diagnostics.at(-1).kind,kind);
        assert.equal(diagnostics.at(-1).layers,true);
        assert.equal(settlements.at(-1),"FAILED");
        assert(!JSON.stringify([diagnostics,result]).includes("private-data"));
      }
    } finally {
      console.warn = originalWarn;
      axios.post = originalPost;
    }
    console.log("PASS: catalogs, generation, editing, size keys, polling, GIF, billing and refund");
  } finally {server.close();}
}
run().catch(e=>{ console.error(e); process.exitCode=1; });

const prefix='early-arrears/', policy='demo-2026-01';
const json=(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'no-store'}});
const when=()=>new Date().toISOString();
async function load(db,key){
 const object=await db.get(prefix+key);
 return object?object.json():null;
}
async function putOnce(db,key,value){
 const written=await db.put(prefix+key,JSON.stringify(value),{onlyIf:{etagDoesNotMatch:'*'}});
 requireValue(written,'Already exists');
}
async function candidate(db,v){
 requireValue(/^lr-[a-f0-9]{16}$/.test(v));
 const rec=await load(db,'registry/'+v);
 requireValue(rec&&rec.version===v&&rec.hash===await digest(rec.artifact)&&v==='lr-'+rec.hash.slice(0,16)&&passes(rec.artifact.test)&&equal(rec.artifact.limits,limits));
 return rec;
}
async function approved(db,v){
 const a=await load(db,'approval/'+v),c=await candidate(db,v);
 requireValue(a&&a.hash===c.hash&&a.state==='APPROVED'&&a.version===v,'Approval required');
 return {approval:a,candidate:c};
}
async function activeModel(db){
 const m=await load(db,'active');requireValue(m);
 const ok=await approved(db,m.version);
 const release=await load(db,'release/'+m.job);
 requireValue(release&&m.hash===ok.candidate.hash&&equal(release,m),'Broken release trace');
 return {...ok,release};
}
async function runTraining(db){
 const execution=crypto.randomUUID(),started=when();
 const result=await pipeline(ASSETS.data,ASSETS.digest,ASSETS.revision,async rec=>{
   const existing=await load(db,'registry/'+rec.version);
   if(existing){requireValue(existing.hash===rec.hash);return}
   await putOnce(db,'registry/'+rec.version,{...rec,execution,registered:when(),initial:'PENDING_APPROVAL'});
 });
 const {hash,state,version,artifact:{validation,test,model}}=result;
 const log={execution,started,finished:when(),source:ASSETS.digest,revision:ASSETS.revision,version,hash,state,validation,test,cutoff:model.cutoff,limits,
  stages:['fit 1800','select 600','evaluate 600','gate',state==='REJECTED'?'skip':'registry']};
 await putOnce(db,'pipelines/'+execution,log);
 return log;
}
async function approveModel(db,record){
 const {version,hash,execution,decision}=record;
 const c=await candidate(db,version),p=await load(db,'pipelines/'+execution);
 requireValue(c.hash===hash&&p&&p.hash===hash&&p.state==='PENDING_APPROVAL'&&p.version===version&&decision==='APPROVE '+version);
 const entry={version,hash,state:'APPROVED',execution,at:when(),actor:'private operator'};
 await putOnce(db,'approval/'+version,entry);return entry;
}
async function deployModel(db,record){
 const {version,hash}=record;
 const {candidate:c,approval:a}=await approved(db,version);
 requireValue(hash===a.hash&&hash===c.hash);
 const model=c.artifact.model;
 const probes=Object.entries(ASSETS.cases).map(([name,x])=>({name,...score(model,x)}));
 requireValue(probes[0].priority&&!probes[1].priority);
 const release={version,hash,approval:a.at,job:crypto.randomUUID(),runtime:ASSETS.revision,probes,at:when(),previous:(await load(db,'active'))?.version||null};
 await putOnce(db,'release/'+release.job,release);
 await db.put(prefix+'active',JSON.stringify(release));return release;
}
async function dispatch(req,env){
 const path=new URL(req.url).pathname,db=env.BUCKET;
 if(req.method==='GET'&&path==='/')return new Response(ASSETS.ui,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'"}});
 if(req.method==='GET'&&path==='/api/status'){
   const active=await load(db,'active');
   return json({platform:'Cloudflare Workers',policy,revision:ASSETS.revision,active:active?await activeModel(db):null});
 }
 if(req.method!=='POST'||req.headers.get('X-Review-Request')!=='v1'||req.headers.get('Content-Type')!=='application/json')return json({status:'DENIED'},403);
 const raw=await req.text(); requireValue(raw.length<=512);
 const x=JSON.parse(raw);requireValue(x&&typeof x==='object'&&!Array.isArray(x));
 if(path==='/api/train'&&exact(x,[]))return json(await runTraining(db));
 if(path==='/api/approve'&&exact(x,['version','hash','execution','decision']))return json(await approveModel(db,x));
 if(path==='/api/deploy'&&exact(x,['version','hash']))return json(await deployModel(db,x));
 if(path==='/api/review'&&exact(x,['version','scenario'])){
   const {release,candidate:c}=await activeModel(db);
   requireValue(x.version===release.version&&['normal','routine','promise','timeout','malformed','scoring_error'].includes(x.scenario));
   const result={scenario:x.scenario,version:release.version,hash:release.hash,job:release.job,request:crypto.randomUUID(),at:when(),runtime:ASSETS.revision};
   if(x.scenario==='scoring_error') return json({...result,score:null,note:{status:'MANUAL',reason:'SCORE_UNAVAILABLE',draft:null,mode:'skipped'}});
   const input=ASSETS.cases[x.scenario==='routine'?'routine':'priority'];
   const pred=score(c.artifact.model,input);
   return json({...result,score:pred,note:await handover(input,pred,x.scenario)});
 }
 return json({status:'REJECTED'},400);
}
export default {async fetch(request,env){
 try{return await dispatch(request,env)}catch{return json({status:'WITHHELD',reason:'Check the release, input or dependency before continuing.'},409)}
}};

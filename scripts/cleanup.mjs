// Temporary maintenance build. Serves no inference and may delete only these exact, observed keys.
import { readFileSync, writeFileSync } from "node:fs";
const read = (k) =>
  JSON.parse(readFileSync("evidence/cloud/" + k + ".json", "utf8")).result;
const { version, hash, job } = read("release"),
  { execution } = read("pipeline");
const config = { version, hash, job, execution };
if (
  !/^lr-[0-9a-f]{16}$/.test(version) ||
  !/^\w{64}$/.test(hash) ||
  ![job, execution].every((x) => /^[\da-f-]{36}$/.test(x))
)
  throw Error("Unknown identifiers");
const source = `
const {version,hash,job,execution}=${JSON.stringify(config)};
const root='early-arrears/';
const keys=['active','release/'+job,'approval/'+version,'registry/'+version,'pipelines/'+execution].map(k=>root+k);
export default {async fetch(request,env){
 const json=(d,s=200)=>Response.json(d,{status:s,headers:{'Cache-Control':'no-store'}});
 if(new URL(request.url).pathname!=='/api/cleanup'||request.method!=='POST'||request.headers.get('X-Review-Request')!=='v1')return json({status:'Inactive'},410);
 const x=await request.json();if(x.job!==job||x.hash!==hash)return json({status:'Refused'},403);
 const db=env.BUCKET;
 const current=async()=>{const r=await db.list({prefix:root});if(r.truncated||r.objects.some(z=>!keys.includes(z.key)))throw Error('Unexpected keys');return r.objects.map(z=>z.key)};
 const before=await current();
 if(x.action==='remove'&&before.length){
  for(const k of before){
   const item=await (await db.get(k)).json();
   if(item.hash!==hash||item.version!==version||(item.job&&item.job!==job)||(item.execution&&item.execution!==execution))return json({status:'Refused'},409);
  }
  for(const k of keys)if(before.includes(k))await db.delete(k);
 }
 const after=await current();return json({action:x.action,before,after,version,job,at:new Date().toISOString()});
}};
`;
writeFileSync("dist/server/index.js", source);

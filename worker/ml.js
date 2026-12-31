// The training job and deployed scorer use only these three observed features.
const features=['late_count','mean_days_late','paid_fraction'];
const limits={recall:.75,precision:.50};
function requireValue(ok,why='Rejected'){ if(!ok) throw new Error(why) }
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bounded=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const exact=(obj,keys)=>obj && Object.getPrototypeOf(obj)===Object.prototype && equal(Object.keys(obj).sort(),[...keys].sort());
async function digest(value){
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
 return [...new Uint8Array(buf)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
function vector(c){
 const x=features.map(k=>c[k]);
 requireValue(Number.isInteger(x[0])&&bounded(x[0],0,6)&&bounded(x[1],0,24)&&bounded(x[2],0,1)&&x[2]<1
  &&(x[0]!==0||x[1]===0),'Invalid snapshot');
 return x;
}
function parseSplit(raw,size,seen){
 const [header,...rows]=raw.trim().split(/\r?\n/);
 requireValue(header===['synthetic_id',...features,'unpaid_day30'].join(',')&&rows.length===size,'CSV shape');
 const parsed=rows.map(row=>{
  const fields=row.split(','), id=fields.shift();
  requireValue(/^S\d{4}$/.test(id)&&!seen.has(id)&&fields.length===4&&fields.every(v=>v.trim()!==''),'ID or split overlap');
  seen.add(id);
  const [late_count,mean_days_late,paid_fraction,y]=fields.map(Number);
  requireValue(y===0||y===1,'Label');
  return {x:vector({late_count,mean_days_late,paid_fraction}),y};
 });
 requireValue(parsed.some(r=>r.y===0)&&parsed.some(r=>r.y===1),'Both classes required');
 return parsed;
}
const probability=z=>1/(1+Math.exp(-z));
function predict(m,x){
 let z=m.intercept;
 for(let i=0;i<3;i++)z+=m.coef[i]*(x[i]-m.mean[i])/m.scale[i];
 return probability(z);
}
// Newton iterations with a 4x4 positive-definite Hessian and unit L2 penalty on slopes.
function fit(train){
 const n=train.length, mean=features.map((_,i)=>train.reduce((s,r)=>s+r.x[i],0)/n);
 const scale=mean.map((mu,i)=>Math.sqrt(train.reduce((s,r)=>s+(r.x[i]-mu)**2,0)/n));
 requireValue(scale.every(v=>v>0),'Constant feature');
 const X=train.map(r=>[1,...r.x.map((v,i)=>(v-mean[i])/scale[i])]);
 const b=[0,0,0,0];
 for(let step=0;step<16;step++){
  const a=b.map((v,i)=>[0,0,0,0,i?v:0]);
  for(let i=1;i<4;i++)a[i][i]=1;
  for(let k=0;k<n;k++){
   const x=X[k],p=probability(b[0]+x[1]*b[1]+x[2]*b[2]+x[3]*b[3]);
   for(let i=0;i<4;i++){
    a[i][4]+=x[i]*(p-train[k].y);
    for(let j=0;j<4;j++)a[i][j]+=x[i]*x[j]*p*(1-p);
   }
  }
  for(let i=0;i<4;i++){
   const pivot=a[i][i];requireValue(pivot>1e-10,'Singular system');
   for(let j=i;j<5;j++)a[i][j]/=pivot;
   for(let k=0;k<4;k++)if(k!==i){
    const f=a[k][i]; for(let j=i;j<5;j++)a[k][j]-=f*a[i][j];
   }
  }
  for(let i=0;i<4;i++)b[i]-=a[i][4];
  if(Math.max(...a.map(r=>Math.abs(r[4])))<1e-9)break;
 }
 const round=v=>Number(v.toFixed(10));
 return {features,mean:mean.map(round),scale:scale.map(round),intercept:round(b[0]),coef:b.slice(1).map(round)};
}
function metrics(rows,cutoff){
 let tp=0,tn=0,fp=0,fn=0;
 for(const {p,y} of rows){requireValue(bounded(p,0,1)); if(p>=cutoff){if(y)tp++;else fp++}else if(y)fn++;else tn++}
 const n=rows.length;
 return {n,tp,tn,fp,fn,recall:tp/(tp+fn)||0,precision:tp/(tp+fp)||0,flag_all_precision:(tp+fn)/n,review_rate:(tp+fp)/n};
}
function passes(m){return !!m&&Object.entries(limits).every(([k,v])=>bounded(m[k],v,1))}
async function gate(m,register){if(!passes(m))return 'REJECTED';await register();return 'PENDING_APPROVAL'}
function score(model,values){
 const score=predict(model,vector(values)); requireValue(bounded(score,0,1)&&bounded(model.cutoff,.01,.99));
 return {score,cutoff:model.cutoff,priority:score>=model.cutoff};
}
async function pipeline(data,source,code,register){
 const seen=new Set(), model=fit(parseSplit(data.train,1800,seen));
 const scores=rows=>rows.map(r=>({p:predict(model,r.x),y:r.y}));
 const validation=scores(parseSplit(data.validation,600,seen));
 let best=null;
 for(let i=1;i<=99;i++){
  const m=metrics(validation,i/100);
  if(m.recall>=.8&&(!best||m.precision>=best.precision)){best=m;model.cutoff=i/100}
 }
 requireValue(best,'No acceptable cutoff');
 const test=metrics(scores(parseSplit(data.test,600,seen)),model.cutoff);
 const artifact={model,source,code,validation:best,test,limits};
 const hash=await digest(artifact), version='lr-'+hash.slice(0,16);
 const candidate={version,hash,artifact};
 const state=await gate(test,()=>register(candidate));
 return {...candidate,state};
}

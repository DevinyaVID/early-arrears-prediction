// Only synthetic data is supported. A small hosted FM orders approved facts by relevance.
function factsFor(c,pred){
 requireValue(c.days_overdue===7&&typeof pred.priority==='boolean');
 vector(c);
 return {days_overdue:7,late_count:c.late_count,payment:c.paid_fraction?'partial':'none',priority:pred.priority};
}
function noteRequest(facts){
 requireValue(exact(facts,['days_overdue','late_count','payment','priority'])&&facts.days_overdue===7&&
  Number.isInteger(facts.late_count)&&bounded(facts.late_count,0,6)&&['partial','none'].includes(facts.payment)&&typeof facts.priority==='boolean');
 return {
  model:'tinyllama',stream:false,
  system:'You edit internal handover notes. Select a concise fact to lead the note. Output only the specified JSON.',
  prompt:'This fictional instalment is overdue. Choose history when repeated delays matter, payment when payment progress matters. Choose a lead for the officer. Answer {"lead":"history"} or {"lead":"payment"}. Facts '+JSON.stringify(facts),
  format:{type:'object',properties:{lead:{type:'string',enum:['history','payment']}},required:['lead'],additionalProperties:false},
  options:{temperature:0,num_predict:40}
 };
}
function validateNote(text,f){
 if(typeof text!=='string'||text.length>100)return null;
 const m=/^\s*\{\s*"lead"\s*:\s*"(history|payment)"\s*\}\s*$/.exec(text);
 if(!m)return null;
 const h=f.late_count===1?'One of the last six instalments was late.':f.late_count+' of the last 6 instalments were late.';
 const p=f.payment==='partial'?'The current instalment is partly paid.':'No payment is recorded on this instalment.';
 const action=f.priority?'Review the repayment history first.':'Keep this case in the routine queue.';
 return {lead:m[1],draft:[...(m[1]==='history'?[h,p]:[p,h]),action].join(' ')};
}
async function handover(c,pred,scenario='normal',send=fetch){
 const facts=factsFor(c,pred), body=noteRequest(facts);
 const context={facts,mode:['normal','routine'].includes(scenario)?'live':'injected',model:body.model};
 let stage='DEPENDENCY_UNAVAILABLE';
 try{
  let answer;
  if(context.mode==='injected'){
   if(scenario==='timeout')throw new Error();
   answer={done:true,model:body.model,response:scenario==='promise'?'{"lead":"history","promise":"Will pay on Friday"}':'{bad'};
  }else{
   const r=await send('https://mlvoca.com/api/generate',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},redirect:'error',body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});
   context.http=r.status;
   if(!r.ok)throw new Error();
   stage='INVALID_ENVELOPE';
   const raw=await r.text();requireValue(raw.length<32768);
   answer=JSON.parse(raw);
  }
  stage='INCOMPLETE_RESPONSE';
  requireValue(answer.done===true&&['tinyllama','tinyllama:latest'].includes(answer.model)&&(!answer.done_reason||answer.done_reason==='stop')&&!answer.error);
  stage='INVALID_OUTPUT';
  const safe=validateNote(answer.response,facts);requireValue(safe);
  return {...context,status:'VALIDATED',providerTime:typeof answer.created_at==='string'&&/^\d{4}-\d\d-\d\dT[0-9:.]+Z$/.test(answer.created_at)?answer.created_at:null,...safe};
 }catch{return {...context,status:'MANUAL',reason:stage,draft:null}}
}

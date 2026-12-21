(function(root){
 'use strict';
 const aborted=()=>new DOMException('Aborted','AbortError');
 const check=signal=>{if(signal?.aborted)throw aborted();};
 function plan(lines,{size=120,start=1,end=lines.length,includeDone=false}={}){
  if(!Array.isArray(lines)||!Number.isInteger(size)||size<1||size>120||!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>lines.length)throw new Error('分段範圍不正確。');
  const ranges=[];let line=start;
  while(line<=end){if(!includeDone&&lines[line-1].done){line++;continue;}const first=line;while(line<=end&&line-first<size&&(includeDone||!lines[line-1].done))line++;ranges.push({start:first,end:line-1});}
  return ranges;
 }
 function sleep(ms,signal){return new Promise((resolve,reject)=>{
  check(signal);const cancel=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(aborted());};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},ms);signal?.addEventListener('abort',cancel,{once:true});
 });}
 async function run({ranges,signal,getStatus,execute,onState=()=>{},now=Date.now,wait=sleep}){
  let completed=0;
  for(const range of ranges){
   check(signal);onState({phase:'checking',completed,total:ranges.length,range});const status=await getStatus(signal);check(signal);
   if(!status.configured)throw new Error(status.message||'尚未設定 Gemini 金鑰，請先開啟「本機金鑰設定」。');
   if(!status.tierConfirmed)throw new Error(status.message||'請先在本機金鑰設定頁確認 Google 專案使用 Free tier。');
   const deadline=now()+Math.max(0,Number(status.retryAfterMs)||0);
   while(now()<deadline){check(signal);const remaining=deadline-now();onState({phase:'waiting',completed,total:ranges.length,range,remainingMs:remaining});await wait(Math.min(1000,remaining),signal);}
   check(signal);onState({phase:'requesting',completed,total:ranges.length,range});await execute(range,signal);check(signal);completed++;
   onState({phase:'segment-complete',completed,total:ranges.length,range});
  }
  check(signal);return {completed,total:ranges.length};
 }
 root.GeminiQueue=Object.freeze({plan,run});
})(globalThis);

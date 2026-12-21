(function(root){
 'use strict';
 const focuses=['none','time','speed','direction','delta','position','jumpForce','gravity','grounded','velocity','bulletSpeed','cooldown','spawn','hit','followSpeed','stopRadius','distance'];
 const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
 const error=()=>{throw new Error('進度紀錄格式不正確，未載入或覆寫。');};
 function validate(value){
  if(!value||value.version!==1||typeof value.source!=='string'||!value.source.trim()||value.source.length>500000||typeof value.context!=='string'||value.context.length>4000||!['cs','cpp','py'].includes(value.language))error();
  const total=value.source.split('\n').length;if(total>5000||value.total!==total||!Array.isArray(value.lines)||value.lines.length!==total||!Number.isSafeInteger(value.savedAt)||value.savedAt<0)error();
  const lines=value.lines.map((line,i)=>{
   if(!line||line.line!==i+1||!text(line.title,120)||!text(line.explanation,1800)||!text(line.visual,500)||!focuses.includes(line.focus)||typeof line.done!=='boolean')error();
   const coverage=line.coverage||(line.done?'ai':'pending');if(!['ai','format','rule','missing','pending'].includes(coverage)||line.done!==['ai','format','rule'].includes(coverage))error();
   for(const [key,max] of [['logic',1800],['application',1600]])if(line[key]!==undefined&&!text(line[key],max))error();
   if(line.engine!==undefined&&!['gemini','ollama','chatgpt','openai','local'].includes(line.engine))error();
   return {line:i+1,title:line.title,explanation:line.explanation,visual:line.visual,focus:line.focus,done:line.done,coverage,...(line.logic?{logic:line.logic}:{}),...(line.application?{application:line.application}:{}),...(line.done&&['ai','rule'].includes(coverage)?{engine:line.engine||value.report?.engine||'gemini'}:{}),...(text(line.model,200)?{model:line.model}:{})};
  });
  let report=null;
  if(value.report){const r=value.report;if(!['move','jump','shoot','follow','none'].includes(r.mechanism)||!text(r.summary,2000)||!text(r.mappingNote,2000)||!text(r.application,2000)||!Array.isArray(r.sections)||r.sections.length>16||!Array.isArray(r.contextNotes)||r.contextNotes.length>9||r.contextNotes.some(n=>!text(n,700)))error();
   if(r.engine!==undefined&&!['gemini','ollama','chatgpt','openai','local'].includes(r.engine))error();
   report={engine:r.engine||'gemini',...(text(r.model,200)?{model:r.model}:{}),mechanism:r.mechanism,summary:r.summary,mappingNote:r.mappingNote,application:r.application,sections:r.sections.map(s=>{if(!s||!text(s.name,120)||!text(s.purpose,700)||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<1||s.end<s.start||s.end>total)error();return {name:s.name,start:s.start,end:s.end,purpose:s.purpose};}),contextNotes:[...r.contextNotes]};
  }
  if(!report&&lines.some(line=>line.done))error();
  const end=value.end??0,selected=value.selected??0,scope=value.scope??'whole',range=value.range??{start:1,end:Math.min(total,120)};
  if(!Number.isInteger(end)||end<0||end>total||!Number.isInteger(selected)||selected<0||selected>=total||!['whole','range'].includes(scope)||!range||!Number.isInteger(range.start)||!Number.isInteger(range.end)||range.start<1||range.end<range.start||range.end>total||range.end-range.start>=120)error();
  if(value.historyId!==undefined&&(typeof value.historyId!=='string'||!/^[a-f0-9]{64}$/.test(value.historyId)))error();
  if(value.title!==undefined&&!text(value.title,100))error();if(value.createdAt!==undefined&&(!Number.isSafeInteger(value.createdAt)||value.createdAt<0))error();
  return {version:1,...(value.historyId?{historyId:value.historyId}:{}),...(value.title?{title:value.title}:{}),...(value.createdAt!==undefined?{createdAt:value.createdAt}:{}),savedAt:value.savedAt,source:value.source,context:value.context,language:value.language,total,end,selected,scope,range:{start:range.start,end:range.end},lines,report};
 }
 function merge(previous,incoming){
  const next=validate(incoming);let old;try{old=previous?validate(previous):null;}catch{old=null;}
  if(old&&old.source===next.source&&old.language===next.language&&old.context===next.context){next.lines=next.lines.map((line,i)=>!line.done&&old.lines[i].done?old.lines[i]:line);next.end=Math.max(old.end,next.end);next.report=next.report||old.report;}
  return next;
 }
 function indexedAdapter(indexedDB,name){
  let opening;
  function open(){if(!indexedDB)return Promise.reject(new Error('此瀏覽器無法使用本機進度儲存。'));if(opening)return opening;
   opening=new Promise((resolve,reject)=>{const request=indexedDB.open(name,1);let refused=false;
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('progress'))request.result.createObjectStore('progress');};
    request.onerror=()=>{opening=null;reject(request.error);};request.onblocked=()=>{refused=true;opening=null;reject(new Error('其他分頁正在更新進度資料庫，請關閉其他分頁後再試。'));};
    request.onsuccess=()=>{if(refused){request.result.close();return;}const db=request.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
   });return opening;
  }
  async function transact(transform){const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('progress',transform?'readwrite':'readonly'),store=tx.objectStore('progress'),request=store.get('latest');let result=null,failed;
   request.onsuccess=()=>{try{result=transform?transform(request.result??null):request.result??null;if(transform){if(result===null)store.delete('latest');else store.put(result,'latest');}}catch(e){failed=e;tx.abort();}};
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(failed||tx.error||new Error('瀏覽器無法完成進度儲存。'));
  });}
  return {read:()=>transact(),update:fn=>transact(fn)};
 }
 function create({indexedDB=root.indexedDB,name='pixelcode.analysis-progress.v1',adapter}={}){
  const backend=adapter||indexedAdapter(indexedDB,name);let chain=Promise.resolve();
  const queue=task=>{const result=chain.catch(()=>{}).then(task);chain=result;return result;};
  return {load:()=>queue(async()=>{const record=await backend.read();return record?validate(record):null;}),save:value=>{const snapshot=validate(value);return queue(()=>backend.update(previous=>merge(previous,snapshot)));},clear:()=>queue(()=>backend.update(()=>null))};
 }
 root.PixelProgress=Object.freeze({validate,merge,create});
})(globalThis);

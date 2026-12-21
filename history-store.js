(function(root){
 'use strict';
 const P=root.PixelProgress;
 function titleFor(record){const source=record.source,match=source.match(/\b(?:class|struct|interface)\s+([A-Za-z_][A-Za-z0-9_]*)/)||source.match(/^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/m);return (match?match[1]+'.'+{cs:'cs',cpp:'cpp',py:'py'}[record.language]:source.split('\n').find(line=>line.trim())?.trim()||'未命名程式').slice(0,100);}
 function metadata(r){return {id:r.historyId,title:r.title,createdAt:r.createdAt,savedAt:r.savedAt,total:r.total,completed:r.lines.filter(l=>l.done).length,language:r.language,engine:r.report?.engine||'gemini',mechanism:r.report?.mechanism||'none',sections:r.report?.sections||[]};}
 function create({indexedDB=root.indexedDB,crypto=root.crypto,name='pixelcode.analysis-history.v1',legacy=P.create()}={}){
  let opening,initializing,chain=Promise.resolve();
  function open(){if(!indexedDB)return Promise.reject(Error('此瀏覽器無法保存解讀歷程。'));return opening??=new Promise((resolve,reject)=>{
   const request=indexedDB.open(name,1);let refused=false;
   request.onupgradeneeded=()=>{for(const store of ['records','catalog','settings'])if(!request.result.objectStoreNames.contains(store))request.result.createObjectStore(store);};
   request.onblocked=()=>{refused=true;opening=null;reject(Error('其他分頁正在更新歷程，請關閉其他分頁後再試。'));};
   request.onerror=()=>{opening=null;reject(request.error);};request.onsuccess=()=>{const db=request.result;if(refused){db.close();return;}db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
  });}
  async function transaction(write,operation){const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction(['records','catalog','settings'],write?'readwrite':'readonly');let result,failed;
   const stores=Object.fromEntries(['records','catalog','settings'].map(name=>[name,tx.objectStore(name)]));
   const read=(store,key,done)=>{const req=key===undefined?stores[store].getAll():stores[store].get(key);req.onsuccess=()=>{try{done(req.result);}catch(error){failed=error;tx.abort();}};};
   try{operation(stores,read,value=>{result=value;});}catch(error){failed=error;tx.abort();}
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(failed||tx.error||Error('瀏覽器無法保存歷程，已保留現有資料。'));
  });}
  async function identity(record){if(!crypto?.subtle)throw Error('此網址無法建立本機歷程，請使用 localhost 或 HTTPS。');const input=JSON.stringify([record.source,record.language,record.context,record.report?.engine==='local'?'rules':'ai']);const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
  async function writeRecord(value,{activate=true,migrate=false}={}){
   const snapshot=P.validate(value),id=await identity(snapshot);
   return transaction(true,(stores,read,done)=>read('records',id,previous=>{
    const record=P.merge(previous,snapshot);record.savedAt=Math.max(previous?.savedAt||0,snapshot.savedAt);record.historyId=id;record.title=snapshot.title||previous?.title||titleFor(record);record.createdAt=previous?.createdAt??snapshot.createdAt??snapshot.savedAt;
    stores.records.put(record,id);stores.catalog.put(metadata(record),id);
    if(migrate)read('settings','active',active=>{if(!active)stores.settings.put(id,'active');stores.settings.put(true,'legacy-imported');done(record);});
    else{if(activate)stores.settings.put(id,'active');done(record);}
   }));
  }
  async function initialize(){if(initializing)return initializing;initializing=(async()=>{
   const migrated=await transaction(false,(_,read,done)=>read('settings','legacy-imported',done));if(migrated)return;
   const record=legacy?await legacy.load():null;
   // A concurrent new record wins the active pointer; migration never overwrites it.
   if(record)await writeRecord(record,{migrate:true,activate:false});
   else await transaction(true,(stores,_,done)=>{stores.settings.put(true,'legacy-imported');done();});
  })().catch(error=>{initializing=null;throw error;});return initializing;}
  const queue=task=>{const result=chain.catch(()=>{}).then(async()=>{await initialize();return task();});chain=result;return result;};
  return {
   load:id=>queue(()=>transaction(false,(_,read,done)=>{if(id)read('records',id,r=>done(r?P.validate(r):null));else read('settings','active',active=>{if(active)read('records',active,r=>done(r?P.validate(r):null));else read('catalog',undefined,items=>{items.sort((a,b)=>b.savedAt-a.savedAt||a.id.localeCompare(b.id));if(items[0])read('records',items[0].id,r=>done(r?P.validate(r):null));else done(null);});});})),
   list:()=>queue(()=>transaction(false,(_,read,done)=>read('catalog',undefined,items=>done(items.sort((a,b)=>b.savedAt-a.savedAt||a.id.localeCompare(b.id)))))),
   save:value=>{const snapshot=P.validate(value);return queue(()=>writeRecord(snapshot));},
   activate:id=>queue(()=>transaction(true,(stores,read,done)=>read('records',id,record=>{if(!record)throw Error('找不到這份歷程。');stores.settings.put(id,'active');done(P.validate(record));}))),
   clear:id=>queue(()=>transaction(true,(stores,read,done)=>read('settings','active',active=>{const target=id||active;if(target){stores.records.delete(target);stores.catalog.delete(target);if(active===target)stores.settings.delete('active');}done();})))
  };
 }
 root.PixelHistory=Object.freeze({create,titleFor});
})(globalThis);

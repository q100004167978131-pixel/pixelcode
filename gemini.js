'use strict';
let geminiRequest=null,geminiCache=null,geminiJob=null;
const providerLabels={gemini:'Gemini',ollama:'Ollama',chatgpt:'ChatGPT',openai:'OpenAI'};
const selectedModels={};let providerStatusVersion=0,loginPoll;
function activeProvider(){return isAIEngine($('analysisMode').value)?$('analysisMode').value:'gemini';}
function aiSelected(){return isAIEngine($('analysisMode').value);}
const isLocal=['127.0.0.1','localhost'].includes(location.hostname);
function hasCloudAI(){return typeof PixelCloudClient!=='undefined'&&PixelCloudClient.available;}
function useCloudAI(provider=activeProvider()){return hasCloudAI()&&PixelCloudClient.isCloud(provider);}
if(!isLocal){$('analysisMode').value=hasCloudAI()?'gemini':'local';for(const option of $('analysisMode').options){if(isAIEngine(option.value)&&!useCloudAI(option.value)){option.disabled=true;option.textContent+='（需本機版）';}}$('hostingNotice').hidden=false;}else{for(const option of $('analysisMode').options||[]){if(option.value==='openai'){option.disabled=true;option.textContent+='（線上版）';}}}
const progressStore=typeof PixelHistory!=='undefined'?PixelHistory.create():PixelProgress.create();
let activeHistoryId=null,restoringHistory=false,historyEntries=[],historyVisible=6,historyOpening=false;
let progressReady=Promise.resolve(),progressLoading=false,progressSaving=true,progressHasSaved=false,viewSaveTimer;
function currentSource(){return $('sourceInput').value.replace(/\r\n?/g,'\n');}
function currentContext(){return $('codeContext').value.trim();}
function matchingCache(){return geminiCache&&geminiCache.source===currentSource()&&geminiCache.language===$('pasteLanguage').value&&geminiCache.context===currentContext();}
function completedLines(){return matchingCache()?geminiCache.lines.filter(line=>line.done).length:0;}
function scopeIsWhole(){return $('analysisScope').value!=='range';}
function setGeminiBusy(busy){
 const ai=aiSelected(),whole=scopeIsWhole(),complete=matchingCache()&&completedLines()===geminiCache.total;
 $('analyze').disabled=busy||(ai&&progressLoading)||(ai&&whole&&Boolean(complete));$('cancelAnalysis').hidden=!busy;
 for(const id of ['analysisScope','aiStart','aiEnd','analysisMode','aiModel','connectChatGPT','disconnectChatGPT','addChatGPTAccount','chatgptProfile','visitorApiKey','applyVisitorKey','forgetVisitorKey'])$(id).disabled=busy;
 $('nextChunk').hidden=!ai||busy||!matchingCache()||Boolean(complete);$('nextChunk').disabled=busy;
 if(ai)$('analyze').textContent=whole?(complete?'整份解讀已完成':completedLines()?'接續自動解讀整份':'開始自動解讀整份'):'解讀所選範圍';else $('analyze').textContent='辨識程式與找影片';
 $('loadSavedProgress').disabled=progressLoading||!progressHasSaved;$('clearSavedProgress').disabled=progressLoading||!progressHasSaved||(!activeHistoryId&&!matchingCache()&&analysis?.engine!=='local');
}
function paintProgress(detail=''){
 const total=matchingCache()?geminiCache.total:0,done=completedLines(),format=matchingCache()?geminiCache.lines.filter(line=>line.coverage==='format').length:0;
 $('batchProgress').max=Math.max(1,total);$('batchProgress').value=done;$('batchProgress').setAttribute('aria-valuetext',done+' / '+total+' 行');
 $('batchProgressBox').hidden=!aiSelected()||!total;
 $('geminiProgress').textContent=total?'解說進度 '+done+' / '+total+' 行（'+Math.floor(done/total*100)+'%）'+(format?' · '+format+' 個空白行由本機補註':'')+(detail?' · '+detail:''):'';
}
function cancelGemini(){
 if(!geminiJob)return;const job=geminiJob;geminiJob=null;geminiRequest=null;job.controller.abort();setGeminiBusy(false);paintProgress('已停止');
 $('analysisMessage').textContent='已停止自動解讀，已完成的解說保留。可按「接續整份未完成解讀」繼續；已送出的請求仍可能計入額度。';
}
function updateRange(){const count=Math.max(1,currentSource().split('\n').length);for(const id of ['aiStart','aiEnd'])$(id).max=String(count);let start=Number($('aiStart').value)||1;start=Math.max(1,Math.min(start,count));$('aiStart').value=String(start);$('aiEnd').value=String(Math.min(start+119,count));}
function updateAnalysisMode(){
 if(!isLocal&&!hasCloudAI()){$('analysisMode').value='local';$('tryGemini').hidden=true;}
 const ai=aiSelected(),provider=activeProvider(),label=providerLabels[provider],cloud=useCloudAI(provider),size=cloud?60:{gemini:120,ollama:12,chatgpt:60,openai:60}[provider];
 $('aiOptions').hidden=!ai;$('aiRangeControls').hidden=scopeIsWhole();$('geminiProgress').hidden=!ai;
 $('setupLink').hidden=cloud||provider!=='gemini';$('modelOptions').hidden=!ai||(provider==='gemini'&&!cloud);$('chatgptOptions').hidden=!ai||provider!=='chatgpt';
 $('analysisHelp').textContent=ai?'按一次開始，'+label+' 會每段最多 '+size+' 行自動接續解讀。切換服務保留已完成行，只補讀未完成部分；遇到服務或額度限制時停止。':'在瀏覽器比對常見 API 與命名線索，提供預設說明；不使用 AI。';
 $('rangeNote').textContent=provider==='ollama'?'本機模型每段最多 12 行，不使用雲端 API 額度。速度、品質與可處理的上下文長度取決於電腦及模型。':'每段最多 '+size+' 行，自動接續；收到額度或速率限制時保留進度並停止，本機不另設每日次數上限。';
 const destination=provider==='ollama'?'程式碼與補充說明只傳到這台電腦的 Ollama，不送到雲端模型。':provider==='chatgpt'?'每段會將完整程式碼與補充說明送至 OpenAI，使用目前連接的 ChatGPT 帳號方案額度。':'每段會將完整程式碼與補充說明送至 Google Gemini；免費方案的輸入可能用來改善產品。';
 $('sourcePrivacy').textContent=(ai?destination:'本機規則在瀏覽器處理貼碼，不送出 AI 請求。')+' 原碼與解說自動保存在同一瀏覽器，登入憑證與金鑰不包含在進度備份內。影片搜尋只使用預設遊戲關鍵字，不會帶入原碼。';
 if(!isLocal&&!hasCloudAI()){$('analysisHelp').textContent='線上版直接使用瀏覽器規則，提供預設解說、像素示意與影片搜尋。完整 AI 解讀請使用已啟動的本機版本。';$('sourcePrivacy').textContent='貼碼與歷程保存在這個瀏覽器，不會上傳至網站伺服器。規則模式不呼叫 AI，也不執行原碼；影片搜尋只使用預設遊戲關鍵字。';}
 if(cloud){$('analysisHelp').textContent=label+' 使用你自己的 API 金鑰，每段最多 60 行，自動接續並保存進度；額度或服務錯誤會停止。';$('sourcePrivacy').textContent='每段會把完整程式碼與補充背景，經本站雲端後端送往 '+label+'。金鑰只用於當次轉送，不寫入歷程或後端資料庫；程式解說保存在此瀏覽器。';}
 if(hasCloudAI())PixelCloudClient.configure($('analysisMode').value,Boolean(geminiJob));
 $('progressStorage').hidden=false;$('aiStatus').textContent=ai?label+' AI · 自動分段解讀':'本機規則 · 預設解說';setGeminiBusy(Boolean(geminiJob));paintProgress();
}
function showStatus(status){
 const provider=activeProvider();if(status.provider!==provider)return;
 $('geminiStatus').textContent=useCloudAI(provider)?status.message:provider==='gemini'?(status.configured?(status.tierConfirmed?'金鑰已設定 · 已確認 Free tier':'請先確認專案 Free tier'):'等待設定 Gemini 金鑰')+' / 無本機每日次數上限，額度與速率以 Gemini 回應為準':status.message||'尚未就緒';
 if(provider==='gemini'&&!useCloudAI(provider))return;
 const select=$('aiModel'),models=status.models||[],remember=selectedModels[provider]||select.dataset.provider===provider&&select.value||status.model;
 if(select.dataset.catalog!==JSON.stringify(models)||select.dataset.provider!==provider){select.replaceChildren();for(const model of models){const o=document.createElement('option');o.value=model.id;o.textContent=model.name;select.append(o);}if(!models.length){const o=document.createElement('option');o.value='';o.textContent='尚無可用模型';select.append(o);}select.dataset.provider=provider;select.dataset.catalog=JSON.stringify(models);}
 if(models.some(m=>m.id===remember))select.value=remember;selectedModels[provider]=select.value;
 $('modelHint').textContent=useCloudAI(provider)?'使用你自己的 API 額度；不會自動切換模型或重試失敗請求。':provider==='ollama'?'只列出已下載的本機模型。小模型的解讀品質可能較弱；不會自動改用雲端。':'Using ChatGPT plan · 模型清單以目前登入帳號可用選項為準。';
 if(provider==='chatgpt'){
  const session=status.session||{},profile=$('chatgptProfile');$('chatgptAccount').textContent=session.identity?.email||session.identity?.name||session.profileLabel||'尚未連接自己的 ChatGPT 帳號';
  const profiles=status.profiles||[];if(profile.dataset.catalog!==JSON.stringify(profiles)){profile.replaceChildren();for(const p of profiles){const o=document.createElement('option');o.value=p.id;o.textContent=(p.identity?.email||p.identity?.name||p.label)+(p.sharing?' · 已授權方案額度':' · 需登入／授權');profile.append(o);}profile.dataset.catalog=JSON.stringify(profiles);}if(session.profileId)profile.value=session.profileId;
  $('connectChatGPT').textContent=session.status==='connected'&&!session.sharing?'授權使用自己的 ChatGPT 方案額度':'Sign in with ChatGPT';
  $('chatgptLoginLink').hidden=!status.loginURL;if(status.loginURL)$('chatgptLoginLink').href=status.loginURL;
  $('cancelChatGPTLogin').hidden=!status.pending;$('connectChatGPT').disabled=Boolean(status.pending)||Boolean(geminiJob);$('addChatGPTAccount').disabled=Boolean(status.pending)||Boolean(geminiJob);$('chatgptProfile').disabled=Boolean(status.pending)||Boolean(geminiJob);
  if(status.pending&&!loginPoll)loginPoll=setInterval(()=>refreshGeminiStatus(),3000);if(!status.pending&&loginPoll){clearInterval(loginPoll);loginPoll=null;}
 }
}
async function getGeminiStatus(signal){
 const provider=activeProvider();if(useCloudAI(provider)){const status=await PixelCloudClient.status(provider,signal);showStatus(status);return status;}const response=await fetch('/api/status'+(provider==='gemini'?'':'?provider='+provider),{cache:'no-store',signal});if(!response.ok)throw new Error('無法檢查本機 AI 服務，已停止請求。');
 const status=await response.json();if(status.provider!==provider||status.remaining!==null)throw new Error('尚未連上新版 AI 服務。');showStatus(status);return status;
}
async function refreshGeminiStatus(){
 if(!isLocal&&!useCloudAI()){$('geminiStatus').textContent='請先選擇 Gemini 或 OpenAI API。';$('setupLink').hidden=true;return;}
 const version=++providerStatusVersion;try{await getGeminiStatus();}catch{if(version===providerStatusVersion)$('geminiStatus').textContent=useCloudAI()?'尚未連上雲端分析服務，請稍後重新檢查；已保存的進度不受影響。':'尚未連上本機 AI 服務，請啟動本機伺服器。';}
}
async function accountAction(action,body={}){
 if(!isLocal){$('analysisMessage').textContent='請開啟本機版本連接自己的 AI 帳號。';return;}
 try{const response=await fetch('/api/chatgpt/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw new Error(result.error||'帳號操作失敗');if(result.loginURL){$('chatgptLoginLink').href=result.loginURL;$('chatgptLoginLink').hidden=false;}$('analysisMessage').textContent=result.message||'帳號設定已更新。';await refreshGeminiStatus();}catch(error){$('analysisMessage').textContent=error.message;}
}
function renderAIOverview(result){
 const sections=result.sections||[],notes=result.contextNotes||[];const overview=$('programOverview'),list=$('programSections');overview.hidden=sections.length===0;list.replaceChildren();
 for(const section of sections){
  const item=document.createElement('li'),button=document.createElement('button'),description=document.createElement('p');button.className='text-button overview-location';button.textContent=section.name+' · 第 '+section.start+'–'+section.end+' 行';description.textContent=section.purpose;
  button.addEventListener('click',()=>{selectLine(section.start-1);if(geminiJob)return;$('aiStart').value=String(section.start);$('aiEnd').value=String(Math.min(section.end,section.start+119));$('analysisMessage').textContent='已定位「'+section.name+'」。可逐行閱讀；預設自動接續整份，或切換「只解讀選定行」處理此區塊。';});item.append(button,description);list.append(item);
 }
 $('contextNotes').hidden=notes.length===0;$('contextNotesList').replaceChildren();for(const note of notes){const item=document.createElement('li');item.textContent=note;$('contextNotesList').append(item);}
 const missing=(geminiCache?.lines||result.lines||[]).filter(line=>line.coverage==='missing'&&!line.done).map(line=>line.line);
 $('coverageNote').hidden=missing.length===0;$('coverageMessage').textContent=missing.length?'已有回覆的分段中，'+missing.length+' 行尚未收到解說（第 '+missing.slice(0,12).join('、')+(missing.length>12?'…':'')+' 行）。其他解說保留；整批結束後可接續補讀。':'';
 $('locateMissing').onclick=()=>{if(!missing.length)return;selectLine(missing[0]-1);if(geminiJob)return;$('aiStart').value=String(missing[0]);$('aiEnd').value=String(Math.min(missing[0]+29,missing[missing.length-1]));$('analysisMessage').textContent='已定位未完成的行。按「接續整份未完成解讀」即可自動補讀，不會重讀已完成的行。';};
}
function ensureCache(source,context,lang){
 if(matchingCache())return;
 geminiCache={source,context,language:lang,total:source.split('\n').length,end:0,lines:source.split('\n').map((_,i)=>({line:i+1,title:'尚未 AI 解讀此行',explanation:'自動解讀會依序處理這一行；停止後可在此頁接續未完成的解讀。',visual:'尚無此行的 AI 動畫對應。',focus:'none',done:false}))};
}
async function requestGeminiRange(job,range,signal){
 const {source,context,lang,provider,model}=job;const cloudBody={source,language:lang,start:range.start,end:range.end,context,provider,model};const response=useCloudAI(provider)?await PixelCloudClient.analyze(cloudBody,signal):await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({source,language:lang,start:range.start,end:range.end,context,provider,model})});
 let result;try{result=await response.json();}catch{throw new Error('本機服務未回傳完整結果，已停止自動解讀。');}if(!response.ok)throw new Error(result.error||'AI 解讀失敗。');
 if(signal.aborted||geminiJob!==job||!matchingCache())throw new DOMException('Aborted','AbortError');
 for(const line of result.lines){if(line.coverage==='missing'&&geminiCache.lines[line.line-1].done)continue;geminiCache.lines[line.line-1]={...line,engine:result.engine||job.provider,model:result.model||job.model,done:line.coverage!=='missing'};}geminiCache.end=range.end;
 geminiCache.report={engine:result.engine||job.provider,model:result.model||job.model,mechanism:result.mechanism,summary:result.summary,mappingNote:result.mappingNote,application:result.application,sections:result.sections||[],contextNotes:result.contextNotes||[]};
 const keepSelected=isAIEngine(analysis?.engine)&&analyzedSource===source?selected:range.start-1;
 showGeminiReport(geminiCache.report,keepSelected);
 await saveProgress();
}
function showGeminiReport(report,selectedLine){
 const result={...report},source=geminiCache.source,lang=geminiCache.language;
 const supported=result.mechanism!=='none';result.parameters=supported?modes[result.mechanism].params.map(p=>({key:p[0],value:p[4],reason:'動畫教學預設值，並非執行原碼或提取的參數。'})):[];
 result.lines=geminiCache.lines;applyAnalysis(result,source,lang);localReport=null;selectLine(selectedLine);
 $('detectedModes').replaceChildren();$('detectionEvidence').replaceChildren();renderVideoLinks(supported?[result.mechanism]:[]);
 if(!supported)$('videoEmpty').textContent='程式已完成 AI 解讀；內建影片搜尋目前只對應移動、跳躍、射擊與追蹤，這份程式暫無適用配對。';
 renderAIOverview(result);if(geminiCache.lines.some(line=>line.coverage==='missing'&&!line.done))$('resultLabel').textContent=engineName(report.engine)+' AI · 已保留解說，部分行待補讀';
}
async function analyzeWithGemini(options={}){
 await progressReady;
 if(geminiJob)return;
 const source=currentSource(),context=currentContext(),lang=$('pasteLanguage').value,count=source.split('\n').length;
 if(!isLocal&&!useCloudAI()){$('analysisMessage').textContent='請選擇 Gemini 或 OpenAI API，並填入自己的金鑰。';return;}
 if(!source.trim()){$('analysisMessage').textContent='請先貼上程式碼。';$('sourceInput').focus();return;}
 if(count>5000||source.length>500000){$('analysisMessage').textContent='最多可貼上 5,000 行、500,000 字元；完整內容仍保留在輸入區。';return;}
 if(context.length>4000){$('analysisMessage').textContent='補充說明最多 4,000 字元。';return;}
 const whole=options.resume===true||scopeIsWhole(),start=Number($('aiStart').value),end=Number($('aiEnd').value);
 if(!whole&&(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>count||end-start+1>120)){$('analysisMessage').textContent='請輸入有效行號，選定範圍每次最多 120 行。';return;}
 if(options.resume){$('analysisScope').value='whole';$('aiRangeControls').hidden=true;}
 progressSaving=true;ensureCache(source,context,lang);const provider=activeProvider(),size=useCloudAI(provider)?60:{gemini:120,ollama:12,chatgpt:60,openai:60}[provider],model=selectedModels[provider]||undefined;const ranges=GeminiQueue.plan(geminiCache.lines,whole?{size}:{size,start,end,includeDone:true});
 if(!ranges.length){$('analysisMessage').textContent='整份程式的逐行解說已完成。';setGeminiBusy(false);paintProgress('已完成');return;}
 const job={source,context,lang,provider,model,whole,controller:new AbortController(),ranges};geminiJob=job;geminiRequest=job.controller;setGeminiBusy(true);paintProgress('準備 '+ranges.length+' 段');
 try{
  await GeminiQueue.run({ranges,signal:job.controller.signal,getStatus:getGeminiStatus,execute:(range,signal)=>requestGeminiRange(job,range,signal),onState:state=>{
   if(geminiJob!==job)return;const segment=(state.completed+1)+' / '+state.total;
   if(state.phase==='waiting'){$('analysisMessage').textContent='第 '+segment+' 段等待中：'+Math.ceil(state.remainingMs/1000)+' 秒後自動接續。';paintProgress('等待下一段');}
   if(state.phase==='checking')$('analysisMessage').textContent='正在確認下一段的可用額度…';
   if(state.phase==='requesting'){$('aiStart').value=String(state.range.start);$('aiEnd').value=String(state.range.end);$('analysisMessage').textContent=providerLabels[job.provider]+' 自動解讀第 '+segment+' 段（第 '+state.range.start+'–'+state.range.end+' 行）…';paintProgress('第 '+segment+' 段');}
   if(state.phase==='segment-complete')paintProgress('已處理 '+state.completed+' / '+state.total+' 段');
  }});
  if(geminiJob!==job)return;const remaining=count-completedLines();paintProgress(remaining?'本批完成，仍有未解讀行':'整份完成');
  $('analysisMessage').textContent=remaining?(whole?'所有分段已處理，仍有 '+remaining+' 行未收到 AI 解說。':'選定範圍已處理，整份仍有 '+remaining+' 行未解讀。')+'已保留成果，可按「接續整份未完成解讀」。':'整份程式已解讀完成，共 '+count+' 行。可點選各行閱讀解說。';
 }catch(error){if(error.name!=='AbortError'&&geminiJob===job){paintProgress('已停止，保留進度');$('analysisMessage').textContent=error.message+' 已完成的解說保留；問題解除後可接續，不會自動重試。';}}
 finally{if(geminiJob===job){geminiJob=null;geminiRequest=null;setGeminiBusy(false);refreshGeminiStatus();}}
}
function snapshotProgress(){
 if(analysis?.engine==='local'&&analyzedSource===currentSource()&&analyzedLanguage===$('pasteLanguage').value){const total=analyzedSource.split('\n').length;return PixelProgress.validate({version:1,savedAt:Date.now(),source:analyzedSource,context:currentContext(),language:analyzedLanguage,total,end:total,selected,scope:'whole',range:{start:1,end:Math.min(total,120)},...(activeHistoryId?{historyId:activeHistoryId}:{}),...($('historyTitle').value.trim()?{title:$('historyTitle').value.trim()}:{}),lines:analysis.lines.map(l=>({...l,done:true,coverage:'rule',engine:'local'})),report:{engine:'local',mechanism:analysis.mechanism,summary:analysis.summary,mappingNote:analysis.mappingNote,application:analysis.application,sections:analysis.sections||[],contextNotes:[]}});}
 if(!matchingCache()||!geminiCache.report)return null;
 const total=geminiCache.total,start=Math.max(1,Math.min(total,Number($('aiStart').value)||1)),end=Math.max(start,Math.min(total,start+119,Number($('aiEnd').value)||start));
 return PixelProgress.validate({version:1,...(activeHistoryId?{historyId:activeHistoryId}:{}),...($('historyTitle').value.trim()?{title:$('historyTitle').value.trim()}:{}),savedAt:Date.now(),source:geminiCache.source,context:geminiCache.context,language:geminiCache.language,total,end:geminiCache.end,selected:isAIEngine(analysis?.engine)?selected:0,scope:scopeIsWhole()?'whole':'range',range:{start,end},lines:geminiCache.lines,report:geminiCache.report});
}
async function saveProgress(){
 if(!progressStore||!progressSaving)return;clearTimeout(viewSaveTimer);const snapshot=snapshotProgress();if(!snapshot)return;const cache=geminiCache;
 $('progressStorageStatus').textContent='正在儲存解讀進度…';
 try{const stored=await progressStore.save(snapshot);progressHasSaved=true;
  if(snapshot.source===currentSource()&&snapshot.language===$('pasteLanguage').value&&snapshot.context===currentContext()){
   activeHistoryId=stored.historyId||null;
   if(progressSaving&&cache&&cache===geminiCache&&snapshot.report.engine!=='local'){let changed=false;for(let i=0;i<stored.lines.length;i++)if(stored.lines[i].done&&!cache.lines[i].done){cache.lines[i]=stored.lines[i];changed=true;}if(changed&&isAIEngine(analysis?.engine)){renderCode();renderAIOverview(cache.report);paintProgress();}}
   $('progressStorageStatus').textContent='已自動儲存 '+stored.lines.filter(line=>line.done).length+' / '+stored.total+' 行至歷程，重新開啟後可還原。';
  }
  await refreshHistory();setGeminiBusy(Boolean(geminiJob));return stored;
 }catch{$('progressStorageStatus').textContent='無法儲存進度；目前解說仍在此頁。請備份成果或確認瀏覽器儲存空間。';throw new Error('瀏覽器儲存進度失敗，已暫停解讀，避免成果無法保存。');}
}
function restoreProgress(value){
 const record=PixelProgress.validate(value);restoringHistory=true;cancelGemini();clearAnalysis();clearTimeout(viewSaveTimer);activeHistoryId=record.historyId||null;$('historyTitle').value=record.title||'';
 $('sourceInput').value=record.source;$('codeContext').value=record.context;$('pasteLanguage').value=record.language;$('language').value=record.language;language=record.language;sourceChanged();
 geminiCache=record.report?.engine==='local'?null:{source:record.source,context:record.context,language:record.language,total:record.total,end:record.end,lines:record.lines,report:record.report};
 const savedEngine=record.report?.engine||'gemini';$('analysisMode').value=isLocal?(savedEngine==='openai'?'gemini':savedEngine):(hasCloudAI()?(['gemini','openai','local'].includes(savedEngine)?savedEngine:'gemini'):'local');$('analysisScope').value=record.scope;updateRange();$('aiStart').value=String(record.range.start);$('aiEnd').value=String(record.range.end);
 if(record.report?.engine==='local'){showLocalReport(PixelRules.scan(record.source,record.language),record.report.mechanism);analysis.sections=record.report.sections;selectLine(record.selected);renderAIOverview({...record.report,lines:record.lines});}else if(record.report)showGeminiReport(record.report,record.selected);else renderLanguage();
 restoringHistory=false;clearTimeout(viewSaveTimer);progressSaving=true;progressHasSaved=true;updateAnalysisMode();refreshGeminiStatus();paintProgress('已從瀏覽器還原');
 $('progressStorageStatus').textContent='已載入歷程：'+record.lines.filter(l=>l.done).length+' / '+record.total+' 行。';
 $('analysisMessage').textContent=record.lines.every(l=>l.done)?'已還原整份程式的解說，不需重新分析。':'已還原 '+record.lines.filter(l=>l.done).length+' / '+record.total+' 行。按「接續整份未完成解讀」只補讀剩餘部分；不會自動發出 AI 請求。';
}
async function initializeProgress(){
 if(!progressStore)return;progressLoading=true;setGeminiBusy(Boolean(geminiJob));const initial=JSON.stringify([currentSource(),currentContext(),$('pasteLanguage').value]);
 try{const record=await progressStore.load();progressHasSaved=Boolean(record);if(record){
   if(!geminiJob&&JSON.stringify([currentSource(),currentContext(),$('pasteLanguage').value])===initial&&!currentSource()&&!currentContext())restoreProgress(record);
   else $('progressStorageStatus').textContent='找到先前保存的解說，可按「載入已存進度」還原。';
  }else $('progressStorageStatus').textContent='完成每一段後會自動新增或更新這份程式的歷程。';
 }catch{$('progressStorageStatus').textContent='無法讀取儲存紀錄。請檢查瀏覽器儲存設定，或匯入備份。';progressHasSaved=true;}
 finally{progressLoading=false;await refreshHistory();setGeminiBusy(Boolean(geminiJob));}
}
async function loadSavedProgress(){
 await progressReady;cancelGemini();try{const record=await progressStore.load();if(record)restoreProgress(record);else $('progressStorageStatus').textContent='目前沒有已保存的解讀進度。';}catch{$('progressStorageStatus').textContent='進度紀錄無法載入，尚未覆寫目前內容。';}
}
async function clearSavedProgress(){
 await progressReady;cancelGemini();clearTimeout(viewSaveTimer);progressSaving=false;
 try{await progressStore.clear(activeHistoryId||undefined);activeHistoryId=null;progressHasSaved=false;await refreshHistory();$('progressBackup').value='';$('progressStorageStatus').textContent='已從歷程移除此份程式，其他歷程保留。目前畫面仍保留；重新解讀後會再次保存。';setGeminiBusy(false);}catch{$('progressStorageStatus').textContent='無法清除儲存紀錄，請檢查瀏覽器設定。';}
}
async function exportProgress(){
 await progressReady;try{const record=snapshotProgress()||await progressStore.load();if(!record)throw new Error();$('progressBackup').value=JSON.stringify(record);$('progressStorageStatus').textContent='進度備份已產生，可複製下方內容另存，或在同一欄匯入還原。';}catch{$('progressStorageStatus').textContent='目前沒有可匯出的解讀紀錄。';}
}
async function importProgress(){
 await progressReady;cancelGemini();try{const raw=$('progressBackup').value;if(raw.length>20000000)throw new Error();const record=PixelProgress.validate(JSON.parse(raw));const stored=await progressStore.save(record);restoreProgress(stored);$('progressStorageStatus').textContent='備份已儲存在此瀏覽器並還原，不需重新分析。';}catch{$('progressStorageStatus').textContent='備份格式不正確或無法儲存，未載入該備份。';}
}
function scheduleViewSave(){clearTimeout(viewSaveTimer);if(!restoringHistory&&progressSaving&&(matchingCache()||analysis?.engine==='local'))viewSaveTimer=setTimeout(()=>saveProgress().catch(()=>{}),350);}
function invalidateGemini(){clearTimeout(viewSaveTimer);if(activeHistoryId){activeHistoryId=null;$('historyTitle').value='';}geminiCache=null;paintProgress();updateRange();setGeminiBusy(Boolean(geminiJob));}
async function saveLocalHistory(result,report){
 if(restoringHistory)return;
 result.sections=report.mechanisms.map(m=>({name:m.name+'線索',start:Math.min(...m.evidence.map(e=>e.line)),end:Math.max(...m.evidence.map(e=>e.line)),purpose:'本機規則找到的 '+m.name+' 線索，並非 AI 語意解讀。'}));
 progressSaving=true;await saveProgress();
}
function renderHistory(){
 const query=$('historySearch').value.trim().toLocaleLowerCase(),languageFilter=$('historyLanguage').value||'all';
 const entries=historyEntries.filter(r=>(languageFilter==='all'||r.language===languageFilter)&&(!query||(r.title+' '+r.sections.map(s=>s.name).join(' ')).toLocaleLowerCase().includes(query)));
 const list=$('historyList');list.replaceChildren();
 $('historyStatus').textContent=historyEntries.length?'共 '+historyEntries.length+' 份歷程'+(entries.length!==historyEntries.length?' · 符合條件 '+entries.length+' 份':''):'尚無解讀歷程。完成解讀後，會自動保存在這裡。';
 for(const entry of entries.slice(0,historyVisible)){
  const card=document.createElement('article');card.className='history-card';card.dataset.historyId=entry.id;
  const open=document.createElement('button');open.className='history-open';open.setAttribute('aria-label','開啟歷程：'+entry.title);const title=document.createElement('strong');title.textContent=entry.title;const meta=document.createElement('span');meta.textContent={cs:'C# / Unity',cpp:'C++ / Unreal',py:'Python / Pygame'}[entry.language]+' · '+engineName(entry.engine);const progress=document.createElement('span');progress.textContent=entry.completed+' / '+entry.total+' 行 · '+(entry.completed===entry.total?'已完成':'可接續');open.append(title,meta,progress);open.addEventListener('click',()=>openHistory(entry.id));
  const bar=document.createElement('progress');bar.max=entry.total;bar.value=entry.completed;bar.setAttribute('aria-label',entry.title+' 的解讀進度');
  const date=document.createElement('p');date.className='history-date';date.textContent='更新於 '+new Date(entry.savedAt).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});card.append(open,bar,date);
  if(entry.sections.length){const details=document.createElement('details'),summary=document.createElement('summary'),sections=document.createElement('div');summary.textContent=entry.sections.length+' 個分類與行號';sections.className='history-sections';for(const section of entry.sections){const button=document.createElement('button');button.className='text-button';button.textContent=section.name+' · 第 '+section.start+'–'+section.end+' 行';button.addEventListener('click',()=>openHistory(entry.id,section.start));sections.append(button);}details.append(summary,sections);card.append(details);}
  list.append(card);
 }
 $('historyMore').hidden=entries.length<=historyVisible;
}
async function refreshHistory(){
 if(!progressStore?.list)return;
 try{historyEntries=await progressStore.list();progressHasSaved=historyEntries.length>0;renderHistory();}catch{$('historyStatus').textContent='無法讀取歷程，原有資料未移除。請檢查瀏覽器儲存設定。';}
}
async function openHistory(id,line){
 await progressReady;if(historyOpening)return;historyOpening=true;cancelGemini();clearTimeout(viewSaveTimer);
 try{await saveProgress();const record=progressStore.activate?await progressStore.activate(id):await progressStore.load(id);if(!record)throw Error('找不到這份歷程。');restoreProgress(record);if(line){selectLine(line-1);scheduleViewSave();}$('analysisResult').scrollIntoView?.({block:'start'});}
 catch(error){$('analysisMessage').textContent='無法開啟歷程：'+error.message;}
 finally{historyOpening=false;setGeminiBusy(Boolean(geminiJob));}
}
$('refreshHistory').addEventListener('click',()=>refreshHistory());
$('historySearch').addEventListener('input',()=>{historyVisible=6;renderHistory();});
$('historyLanguage').addEventListener('change',()=>{historyVisible=6;renderHistory();});
$('historyMore').addEventListener('click',()=>{historyVisible+=6;renderHistory();});
$('historyTitle').addEventListener('change',()=>saveProgress().catch(()=>{}));
window.addEventListener('focus',()=>refreshHistory());
$('aiModel').addEventListener('change',()=>{selectedModels[activeProvider()]=$('aiModel').value;});
$('connectChatGPT').addEventListener('click',()=>accountAction('connect',{reconsent:true}));
$('addChatGPTAccount').addEventListener('click',()=>accountAction('connect',{newProfile:true}));
$('cancelChatGPTLogin').addEventListener('click',()=>accountAction('cancel'));
$('disconnectChatGPT').addEventListener('click',()=>accountAction('disconnect'));
$('chatgptProfile').addEventListener('change',()=>accountAction('select',{profileId:$('chatgptProfile').value}));
$('cancelAnalysis').addEventListener('click',cancelGemini);
$('analysisMode').addEventListener('change',()=>{cancelGemini();if(matchingCache()&&geminiCache.report)showGeminiReport(geminiCache.report,selected);else clearAnalysis();updateAnalysisMode();refreshGeminiStatus();$('analysisMessage').textContent='已切換解讀方式，已完成的解說保留；按接續只補讀剩餘行。';});
$('analysisScope').addEventListener('change',()=>{updateAnalysisMode();$('analysisMessage').textContent=scopeIsWhole()?'按一次開始，將自動分段接續整份程式。':'將只解讀所選行號範圍。';});
$('aiStart').addEventListener('change',updateRange);
$('nextChunk').addEventListener('click',()=>analyzeWithGemini({resume:true}));
$('refreshGemini').addEventListener('click',refreshGeminiStatus);
$('tryGemini').addEventListener('click',()=>{$('analysisMode').value='gemini';clearAnalysis();updateAnalysisMode();$('analysisMessage').textContent='已切換 Gemini，原碼仍保留。按一次開始即可自動解讀整份。';});
$('codeContext').addEventListener('input',()=>{clearAnalysis();invalidateGemini();$('analysisMessage').textContent='補充說明已更新，請重新開始解讀。';});
$('sourceInput').addEventListener('input',invalidateGemini);
$('fillSample').addEventListener('click',invalidateGemini);
for(const id of ['language','pasteLanguage'])$(id).addEventListener('change',invalidateGemini);
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',cancelGemini));
window.addEventListener('focus',refreshGeminiStatus);
$('loadSavedProgress').addEventListener('click',loadSavedProgress);$('clearSavedProgress').addEventListener('click',clearSavedProgress);$('exportProgress').addEventListener('click',exportProgress);$('importProgress').addEventListener('click',importProgress);
$('code').addEventListener('click',scheduleViewSave);$('analysisScope').addEventListener('change',scheduleViewSave);$('goToLine').addEventListener('click',scheduleViewSave);
updateAnalysisMode();updateRange();refreshGeminiStatus();
$('analysisMessage').textContent=isLocal?'貼上整份程式後按一次開始，將自動分段解讀；不會在貼上時自動傳送程式。':(hasCloudAI()?'選擇 Gemini 或 OpenAI API，填入自己的金鑰並按「套用金鑰」，即可直接解讀整份程式。':'貼上程式後可用規則提供預設解說與影片搜尋；完整 AI 解讀請使用本機版。');
progressReady=initializeProgress();

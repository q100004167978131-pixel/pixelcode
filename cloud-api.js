(function(root){
 'use strict';
 const $=id=>document.getElementById(id),local=['127.0.0.1','localhost'].includes(location.hostname),keys=Object.create(null),lastAttempt=Object.create(null);
 const endpoint=typeof PixelCloud!=='undefined'&&/^https:\/\/[a-z0-9.-]+\.chatgpt\.site$/.test(PixelCloud.endpoint)?PixelCloud.endpoint:'';
 const names={gemini:'Gemini',openai:'OpenAI'},intervals={gemini:15000,openai:1000};
 function isCloud(provider){return Boolean(endpoint)&&Object.hasOwn(names,provider)&&!local;}
 function configure(provider,busy=false){
  const enabled=isCloud(provider);$('visitorCredentials').hidden=!enabled;if(!enabled)return;
  $('visitorKeyLabel').textContent='你的 '+names[provider]+' API 金鑰';
  if($('visitorApiKey').dataset.provider!==provider){$('visitorApiKey').value=keys[provider]||'';$('visitorApiKey').dataset.provider=provider;}
  $('visitorApiKey').placeholder=provider==='openai'?'貼上你自己的 OpenAI API 金鑰':'貼上你自己的 Gemini API 金鑰';
  for(const id of ['visitorApiKey','applyVisitorKey','forgetVisitorKey'])$(id).disabled=busy;
  $('visitorKeyStatus').textContent=keys[provider]?'此頁已暫存 '+names[provider]+' 金鑰；真正的有效性會在解讀時由提供者驗證。':'尚未填入 '+names[provider]+' 金鑰。請先建立自己的金鑰，再貼上並按「套用金鑰」。';
 }
 async function status(provider,signal){
  const response=await fetch(endpoint+'/api/status?provider='+provider,{cache:'no-store',credentials:'omit',signal});if(!response.ok)throw Error('雲端分析服務暫時無法連線，已保留進度。');
  const data=await response.json();if(data.provider!==provider||data.quotaSource!=='visitor-key'||data.cloud!==true)throw Error('雲端分析服務版本不符，尚未傳送程式碼。');
  return {...data,configured:Boolean(keys[provider]),tierConfirmed:true,retryAfterMs:Math.max(0,(lastAttempt[provider]||0)+intervals[provider]-Date.now()),message:keys[provider]?'使用你自己的 '+names[provider]+' API 額度；金鑰只暫存在此頁。':'請先在上方貼入自己的 '+names[provider]+' API 金鑰，並按「套用金鑰」。'};
 }
 async function analyze(body,signal){
  const provider=body.provider;if(!isCloud(provider)||!keys[provider])throw Error('請先套用自己的 API 金鑰。');lastAttempt[provider]=Date.now();
  return fetch(endpoint+'/api/analyze',{method:'POST',cache:'no-store',credentials:'omit',headers:{'content-type':'application/json','authorization':'Bearer '+keys[provider]},body:JSON.stringify(body),signal});
 }
 $('applyVisitorKey').addEventListener('click',()=>{
  const provider=$('analysisMode').value,key=$('visitorApiKey').value.trim();if(!isCloud(provider))return;
  if(!/^[A-Za-z0-9_.:/+=-]{20,2048}$/.test(key)||(provider==='openai'&&!key.startsWith('sk-'))){$('visitorKeyStatus').textContent='金鑰格式不正確。請從官方金鑰頁複製完整內容，不要貼在聊天中。';return;}
  keys[provider]=key;$('visitorApiKey').value=key;configure(provider);if(typeof refreshGeminiStatus==='function')refreshGeminiStatus();
 });
 $('forgetVisitorKey').addEventListener('click',()=>{const provider=$('analysisMode').value;if(typeof cancelGemini==='function')cancelGemini();delete keys[provider];$('visitorApiKey').value='';configure(provider);$('visitorKeyStatus').textContent='已清除此頁的金鑰。已保存的程式解說不受影響。';if(typeof refreshGeminiStatus==='function')refreshGeminiStatus();});
 root.PixelCloudClient=Object.freeze({available:Boolean(endpoint),isCloud,configure,status,analyze});
})(globalThis);

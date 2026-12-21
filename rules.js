/* Local, deterministic teaching rules. No code execution, network or storage. */
(function(root){
 'use strict';
 const limits=Object.freeze({lines:5000,characters:500000});
 const names={move:'移動',jump:'跳躍',shoot:'射擊',follow:'追蹤'};
 const videos={
  move:[['Hollow Knight：橫向角色移動','Hollow Knight gameplay movement'],['Celeste：平台移動','Celeste gameplay movement']],
  jump:[['Super Mario：平台跳躍','Super Mario Bros gameplay jumping'],['Celeste：跳躍與平台','Celeste gameplay jumping']],
  shoot:[['Metal Slug：橫向射擊','Metal Slug gameplay shooting'],['Enter the Gungeon：俯視角射擊','Enter the Gungeon gameplay shooting']],
  follow:[['Vampire Survivors：敵人靠近玩家','Vampire Survivors gameplay enemies chasing player'],['Terraria：敵人追蹤玩法','Terraria gameplay enemies chasing player']]
 };
 // Preserve line positions while removing comments and string contents from matching.
 function sanitize(source,language){let out='',quote='',triple=false,block=false,lineComment=false,verbatim=false;
  for(let i=0;i<source.length;i++){const c=source[i],n=source[i+1];
   if(c==='\n'){out+='\n';lineComment=false;if(quote&&!triple&&!verbatim)quote='';continue;}
   if(lineComment){out+=' ';continue;}
   if(block){if(c==='*'&&n==='/'){out+='  ';i++;block=false;}else out+=' ';continue;}
   if(quote){
    if(triple&&source.slice(i,i+3)===quote.repeat(3)){out+='   ';i+=2;quote='';triple=false;}
    else if(verbatim&&c===quote&&n===quote){out+='  ';i++;}
    else if(!verbatim&&c==='\\'){out+=' ';if(n&&n!=='\n'){out+=' ';i++;}}
    else if(!triple&&c===quote){out+=' ';quote='';verbatim=false;}else out+=' ';continue;
   }
   if((language==='py'&&c==='#')||(language!=='py'&&c==='/'&&n==='/')){out+=' ';lineComment=true;continue;}
   if(language!=='py'&&c==='/'&&n==='*'){out+='  ';i++;block=true;continue;}
   if(c==='"'||c==="'"){quote=c;triple=language==='py'&&source.slice(i,i+3)===c.repeat(3);verbatim=language==='cs'&&source[i-1]==='@';out+=' ';if(triple){out+='  ';i+=2;}continue;}
   out+=c;
  }return out;
 }
 const declaration=c=>/^\s*(?:(?:public|private|protected|static|virtual|override|async|inline|const)\s+)*(?:void|def|class|struct|function)\b/i.test(c);
 function scan(source,language){
  if(typeof source!=='string'||!['cs','cpp','py'].includes(language))throw new Error('請選擇支援的語言。');
  source=source.replace(/\r\n?/g,'\n');if(!source.trim())throw new Error('請先貼上程式碼。');if(source.length>limits.characters||source.split('\n').length>limits.lines)throw new Error('每次最多 5,000 行、500,000 字元；內容已保留，請分段辨識。');
  const clean=sanitize(source,language),lines=clean.split('\n'),evidence={move:[],jump:[],shoot:[],follow:[]};
  const target=/\b(?:target|player|hero|TargetActor)\b/i;
  const hasFollowAnchor=lines.some(c=>target.test(c)&&(/\b(?:MoveTowards|MoveToActor|MoveToLocation)\s*\(/i.test(c)||/\w.*-/.test(c)));
  const hasNormalize=/\b(?:normalized|normalize|GetSafeNormal|GetSafeNormal2D|GetClampedToMaxSize)\b|offset\s*\/\s*distance/i.test(clean);
  const hasPositionUpdate=/\b(?:AddActorWorldOffset|MovePosition|MoveTowards)\s*\(|(?:position|enemy|\.x|\.y|\.z)\s*\+=/i.test(clean);
  const add=(id,i,weight,label,focus,text)=>evidence[id].push({line:i+1,weight,label,focus,text});
  lines.forEach((line,i)=>{
   let c=line;if(declaration(c)){const boundary=language==='py'?c.indexOf(':'):c.indexOf('{');c=boundary>=0?c.slice(boundary+1):'';}if(!c.trim())return;const followLine=hasFollowAnchor && (target.test(c)||/\b(?:dir|direction|offset|enemy)\b/i.test(c));
   if(/\bAddMovementInput\s*\(/i.test(c))add('move',i,4,'AddMovementInput 呼叫','direction','Unreal 的移動輸入呼叫。實際移動仍取決於 Pawn／Character 的移動元件及輸入設定。');
   if(/\bAddActorWorldOffset\s*\(/i.test(c)&&!followLine&&!/\b(?:vy|jumpForce|jump_force|verticalVelocity)\b/i.test(c))add('move',i,3,'Actor 世界位置位移','position','Unreal 以世界座標位移 Actor 的呼叫。這是位置更新線索，實際方向與碰撞設定仍需對照原碼。');
   if(/\b(?:Translate|MovePosition)\s*\(/i.test(c)&&!followLine&&!/\b(?:up|jump|vy)\b/i.test(c))add('move',i,3,'位置移動 API','position','呼叫位置移動方法。規則辨識為一般移動，不能確定方向、碰撞或速度單位。');
   if(/(?:\b(?:player|position|transform\.position)\.x|\bx)\s*(?:\+=|-=|=\s*[^;\n]*[+-])|Vector3\.right|Vector2\.right/i.test(c)&&!followLine)add('move',i,3,'水平位置變更','position','出現水平座標或向右向量的更新線索，通常用於左右移動；完整行為仍需對照呼叫環境。');
   if(/\b(?:dx|horizontalMovement|moveX)\s*=.*\b(?:speed|dt|deltaTime|DeltaTime)\b/i.test(c)&&!followLine)add('move',i,1,'水平位移計算','delta','這裡看起來在計算水平位移。單靠計算還不能證明角色位置真的更新。');
   if(/\b(?:Jump|jump)\s*\(\s*\)/.test(c))add('jump',i,4,'Jump 呼叫','velocity','出現跳躍命名的函式呼叫。Unreal Character 的 Jump 可請求跳躍；自訂同名函式需另行確認實作。');
   if(/\b(?:vy|velocityY|verticalVelocity|velocity|Velocity|linearVelocity)\b[^;\n]*=\s*[^;\n]*\b(?:jumpForce|jump_force|jumpSpeed|jump_speed|JumpVelocity)\b/i.test(c))add('jump',i,4,'起跳速度指派','velocity','把起跳參數放入垂直速度的線索。正負方向依 Unity、Unreal 或螢幕座標不同，不能直接當作相同單位。');
   if(/\b(?:AddForce|LaunchCharacter|AddImpulse)\s*\([^;\n]*(?:jump|Vector[23]\.up|FVector\([^)]*jump)/i.test(c))add('jump',i,4,'向上施力／發射角色','jumpForce','出現向上或跳躍相關的施力呼叫。引擎的質量、力模式與碰撞設定會影響結果。');
   if(/\b(?:vy|velocityY|verticalVelocity|velocity\.y|velocity\.z)\s*[+-]=[^;\n]*\bgravity\b/i.test(c))add('jump',i,1,'重力更新垂直速度','gravity','重力正在改變垂直速度；它也可能只是自由落體，不能單憑這行確定有跳躍。');
   if(/\b(?:spawn_?bullet|SpawnProjectile|FireProjectile|shoot|fire|SpawnBullet)\s*\(/i.test(c))add('shoot',i,4,'射擊／生成子彈呼叫','spawn','出現射擊或子彈生成命名的呼叫。這是命名線索，自訂函式的實際內容仍需確認。');
   if(/\bInstantiate\s*\([^;\n]*(?:bullet|projectile)|\bSpawnActor\s*<[^>]*(?:bullet|projectile)|\bSpawnActor\s*\([^;\n]*(?:bullet|projectile)/i.test(c))add('shoot',i,4,'生成子彈物件','spawn','以 Instantiate 或 SpawnActor 生成名稱含有子彈／投射物的物件，常見於射擊流程。');
   if(/\b(?:UpdateBullets|update_bullets)\s*\(/i.test(c))add('shoot',i,3,'子彈更新呼叫','bulletSpeed','這個命名表示更新子彈；子彈移動、碰撞與回收細節位於輔助函式內。');
   if(/\b(?:bullet|projectile)\w*\.(?:x|position)\s*\+=/i.test(c))add('shoot',i,3,'投射物位置更新','bulletSpeed','出現投射物位置的更新，常見於子彈飛行；規則不會推算傷害或碰撞結果。');
   if(/\b(?:MoveTowards|MoveToActor|MoveToLocation)\s*\(/i.test(c)&&target.test(c))add('follow',i,4,'朝目標移動 API','direction','出現朝目標位置移動的 API。直線接近與導航尋路的行為不同，預設示意不處理障礙物。');
   if(target.test(c)&&/\w.*-/.test(c)&&hasNormalize&&hasPositionUpdate)add('follow',i,3,'目標向量、方向化與位置更新','direction','這行用目標與自身位置的差值取得方向線索，其他行還出現方向化與位置更新，因而推測為追蹤。');
  });
  const mechanisms=Object.keys(names).map(id=>({id,name:names[id],score:evidence[id].reduce((s,e)=>s+e.weight,0),evidence:evidence[id]})).filter(m=>m.score>=3).sort((a,b)=>b.score-a.score);
  return {source,clean,language,mechanisms,evidence};
 }
 function explain(report,id){const cleanLines=report.clean.split('\n'),hits=new Map();for(const item of report.evidence[id]||[])if(!hits.has(item.line))hits.set(item.line,item);return report.source.split('\n').map((original,i)=>{
  const c=cleanLines[i].trim(),hit=hits.get(i+1);
  let title='未套用專用解說',explanation='這行不符合目前的預設規則，無法可靠判斷其完整用途。請對照變數定義、函式實作與引擎文件。',visual='此行沒有可確認的像素對應。',focus='none';
  if(hit){title=hit.label;explanation=hit.text;focus=hit.focus;visual=`對照「${names[id]}」的預設機制提示；不代表這行已被執行或還原。`;}
  else if(!original.trim()){title='空白行';explanation='分隔程式區塊，沒有可執行的內容。';}
  else if(!c){title='註解／字串內容';explanation='註解與字串不參與機制辨識，以免文字中的 jump、bullet 等詞造成誤判。這段內容不代表遊戲動作。';}
  else if(/^[{};]+$/.test(c)){title='區塊界線';explanation='標示語法區塊的開始或結束；本身不是移動、跳躍或射擊動作。';}
  else if(declaration(c)){title='函式或型別宣告';explanation='這裡宣告函式或型別。宣告不代表已執行，行為取決於它何時被呼叫。';}
  else if(/^if\b|^else\b|\bif\s*\(/i.test(c)){title='條件判斷';explanation='依條件決定哪些指令會執行。此版本不會計算條件真假，也不解析完整控制流程。';}
  else if(/^(?:for|while|foreach)\b/i.test(c)){title='迴圈';explanation='重複處理某個區塊；次數與終止條件要依原碼判斷，本工具不會執行迴圈。';}
  else if(/\breturn\b/.test(c)){title='結束／回傳';explanation='通常用於結束函式或回傳資料；此規則不推導回傳值。';}
  else if(/\b(?:dt|DeltaTime|deltaTime)\b/.test(c)){title='每幀時間線索';explanation='出現每幀時間的常見名稱，常用於把每秒速度換算為每幀位移；名稱本身不保證值的單位。';focus=id==='none'?'none':'time';visual='可用暫停與單步對照預設更新流程。';}
  else if(/(?:^|[^=!<>])=(?!=)|\+=|-=/.test(c)){title='宣告／資料更新';explanation='這裡包含指派或更新資料的語法。未符合專用規則，因此不會把變數名稱當成確定的遊戲行為。';}
  return {line:i+1,title,explanation,visual,focus};
 });}
 function links(ids){return [...new Set(ids)].flatMap(id=>(videos[id]||[]).flatMap(([title,query])=>[{mode:id,title,query,platform:'YouTube',url:'https://www.youtube.com/results?search_query='+encodeURIComponent(query)},{mode:id,title,query,platform:'bilibili',url:'https://search.bilibili.com/all?keyword='+encodeURIComponent(query)}]));}
 root.PixelRules=Object.freeze({scan,explain,links,names,limits});
})(globalThis);

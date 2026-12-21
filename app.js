'use strict';
const $ = id => document.getElementById(id);
const CODE_PAGE_SIZE=200;
let codePage=0;
const modes = {
 move:{name:'角色移動',file:'Movement',scene:'SECTOR 01 / 位移測試',hint:'按住 ◀ ▶ 或左右方向鍵；放開後回到自動演示',params:[['speed','移動速度',40,220,120,1,'px/s']],concept:'每一幀，都是一小段位移',description:'速度乘上經過的時間，就是這一幀應該移動的距離。使用 deltaTime，才能讓不同更新頻率下的移動速度保持接近一致。',formula:'位移 = 方向 × 速度 × Δt',application:'橫向平台遊戲的左右走動、俯視角冒險的角色控制，都會用到輸入、速度與位置更新。這裡示範的是不含碰撞與加速度的基本移動。'},
 jump:{name:'重力跳躍',file:'Jump',scene:'SECTOR 02 / 重力測試',hint:'按空白鍵或「跳躍」起跳；落地後才能再次跳躍',params:[['jumpForce','起跳速度',220,480,340,10,'px/s'],['gravity','重力加速度',400,1000,700,20,'px/s²']],concept:'跳躍，是速度與重力的拉鋸',description:'起跳時給角色一個向上的速度。之後每一幀重力都把速度往下拉；速度經過零的瞬間，就是跳躍的最高點。',formula:'垂直速度 += 重力 × Δt',application:'平台跳躍、躲避地面攻擊、跨越障礙物，都能從這套模型延伸。實際遊戲還常加入提早按鍵緩衝、土狼時間與可變跳躍高度。'},
 shoot:{name:'發射子彈',file:'Shooting',scene:'SECTOR 03 / 射擊測試',hint:'按空白鍵或「射擊」；也可開啟自動發射觀察冷卻',params:[['bulletSpeed','子彈速度',220,600,380,10,'px/s'],['cooldown','發射間隔',0.12,0.8,0.35,0.01,'s']],concept:'子彈，也有自己的生命週期',description:'一次射擊包含冷卻判斷、生成、逐幀移動，以及命中或離開畫面後的回收。間隔越短，同時存在的子彈通常越多。',formula:'可發射 = 按下射擊 且 冷卻 ≤ 0',application:'橫向射擊、彈幕與遠距離武器都會用到這些步驟。原型使用簡單矩形命中判定，正式遊戲可加入物件池、不同彈道與傷害系統。'},
 follow:{name:'敵人追蹤',file:'Chase',scene:'SECTOR 04 / 追蹤測試',hint:'點選場景移動黃色目標；敵人會追蹤到停止半徑',params:[['followSpeed','追蹤速度',30,160,80,5,'px/s'],['stopRadius','停止半徑',16,100,40,2,'px']],concept:'先知道方向，再決定走多遠',description:'用目標位置減去敵人位置，得到方向與距離。將方向正規化後乘上移動距離，並限制步長，避免敵人在目標附近來回抖動。',formula:'步長 = min(速度 × Δt, 距離 − 停止半徑)',application:'俯視角遊戲的簡單近戰敵人、寵物跟隨與自動靠近拾取，都可使用直線追蹤。有牆壁或複雜地形時，還需要尋路與避障。'}
};
let localReport=null;
let analysis=null,analyzedSource='',analyzedLanguage='cs';
let mode='move',language='cs',selected=0,params={},rows=[],running=true,timescale=1,autoShoot=true,manualDir=0,sim={},keys=new Set(),last=0,accumulator=0;
const canvas=$('scene'),ctx=canvas.getContext('2d');
function row(code,title,text,visual,focus){return {code,title,text,visual,focus};}
function makeRows(){
 const p=params, cs=language==='cs',py=language==='py', dt=cs?'Time.deltaTime':py?'dt':'dt';
 const code=(a,b,c)=>cs?a:py?c:b;
 const f=n=>String(Number(n.toFixed(2)));
 let r=[];
 const add=(a,b,c,t,e,v,k)=>r.push(row(code(a,b,c),t,e,v,k));
 if(mode==='move'){
 add(`float speed = ${f(p.speed)}f;`,`float speed = ${f(p.speed)}.0f;`,`speed = ${f(p.speed)}`,'設定移動速度','速度表示每秒移動的距離。拖動「移動速度」，這個數值和場景會一起更新。','角色旁的綠色速度箭頭會隨速度伸長。','speed');
 add('void Update() {','void update(float dt) {','def update(dt):','每幀更新','遊戲迴圈每一幀呼叫更新函式；dt 是這一幀經過的秒數。','下方讀值顯示這一刻的位置與方向。','time');
 add('    float dir = Input.GetAxisRaw("Horizontal");','    float dir = rightHeld - leftHeld;','    direction = int(right_held) - int(left_held)','讀取移動方向','按右得到 +1，按左得到 −1，兩個都沒按則為 0。場景無按鍵時會自動來回走動，方便觀察。','方向箭頭顯示目前移動方向；按住左右鍵可接管。','direction');
 add(`    float dx = dir * speed * ${dt};`,'    float dx = dir * speed * dt;','    dx = direction * speed * dt','把速度換成位移','每幀位移 = 方向 × 每秒速度 × 每幀秒數。在 60 Hz 下，120 px/s 約為每幀 2 px。','黃色短線標出一幀的位移（放大顯示）。','delta');
 add('    transform.position += Vector3.right * dx;','    player.x += dx;','    player.x += dx','更新角色位置','將這一幀的水平位移加到角色位置。這就是畫面中角色往前走的原因。','角色中心的十字與地面座標標記標示目前 x 位置。','position');
 add('}','}','    # 位置更新完成','更新完成','下一幀再重新讀取輸入並計算位移。沒有輸入時，實際程式中的 dir 為 0，角色停止。','可按暫停與單步，逐幀觀察變化。','time');
 }else if(mode==='jump'){
 add(`float jumpForce = ${f(p.jumpForce)}f;`,`float jumpForce = ${f(p.jumpForce)}.0f;`,`jump_force = ${f(p.jumpForce)}`,'設定起跳速度','數值越大，起跳越快。在重力不變時，角色會跳得更高、滯空更久。','虛線標出理論最高點，與起跳速度一起改變。','jumpForce');
 add(`float gravity = ${f(p.gravity)}f;`,`float gravity = ${f(p.gravity)}.0f;`,`gravity = ${f(p.gravity)}`,'設定重力加速度','重力持續改變垂直速度。重力越大，下落越快；起跳速度相同時跳得越低。','角色旁的橘色向下箭頭代表重力。','gravity');
 add('void Update() {','void update(float dt) {','def update(dt):','每幀更新','這段邏輯要在每一幀呼叫。vy 與 grounded 是跨幀保留的角色狀態。','使用單步觀察每幀的速度與高度。','time');
 add('    if (Input.GetKeyDown(KeyCode.Space) && grounded) {','    if (jumpPressed && grounded) {','    if jump_pressed and grounded:','檢查能否起跳','只有收到起跳輸入、而且腳踩地面時才能跳，避免在空中無限起跳。','落地狀態在角色腳下以綠色標記呈現。','grounded');
 add('        vy = jumpForce; grounded = false;','        vy = -jumpForce; grounded = false;','        vy = -jump_force; grounded = False','給予向上初速',!py?'Unity 的 Y 軸／Unreal 的 Z 軸向上，所以向上初速是正值；場景轉為螢幕座標。':'螢幕座標的 y 軸向下，因此向上速度設為負值；同時清除落地狀態。','向上的速度箭頭代表起跳動量。','velocity');
 if(!py)add('    }','    }','','結束起跳判斷','接下來的重力與位置更新，每幀都會執行。','按住空白鍵不會連續觸發起跳。','grounded');
 add('    vy -= gravity * Time.deltaTime;','    vy += gravity * dt;','    vy += gravity * dt','重力改變速度',!py?'每幀扣除向上的速度；vy 變為負值後開始下落。':'每幀增加向下的速度；vy 從負值變為正值後開始下落。','速度箭頭由向上縮短、到零，再轉向下。','gravity');
 add('    transform.position += Vector3.up * vy * Time.deltaTime;','    player.y += vy * dt;','    player.y += vy * dt','速度改變高度','用新的垂直速度乘上 dt，更新這一幀的高度。這裡使用半隱式 Euler 積分。','虛線連接角色與地面，讓高度變化更清楚。','position');
 add('    if (transform.position.y <= groundY && vy <= 0) {','    if (player.y >= groundY && vy >= 0) {','    if player.y >= ground_y and vy >= 0:','偵測地面','當角色下落並到達地面，就進行最簡單的地板碰撞處理；此範例不處理平台側面碰撞。','腳下地面會在落地時顯示標記。','grounded');
 add('        transform.position = new Vector3(transform.position.x, groundY, transform.position.z);','        player.y = groundY;','        player.y = ground_y','修正到地面位置','把角色位置夾回地面，避免下一幀穿過地板。此處位置表示角色腳底。','角色腳底固定在地板上。','position');
 add('        vy = 0; grounded = true;','        vy = 0; grounded = true;','        vy = 0; grounded = True','完成落地','清除垂直速度並允許下一次跳躍。','落地後按空白鍵可再次起跳。','grounded');
 if(!py)add('    }','    }','','結束碰撞判斷','地面處理結束。','腳下標記代表目前能否起跳。','grounded');
 if(!py)add('}','}','','更新完成','等待下一幀更新。','試著單步通過跳躍最高點。','time');
 }else if(mode==='shoot'){
 add(`float bulletSpeed = ${f(p.bulletSpeed)}f;`,`float bulletSpeed = ${f(p.bulletSpeed)}.0f;`,`bullet_speed = ${f(p.bulletSpeed)}`,'子彈的移動速度','速度越高，子彈到達靶子的時間越短。每顆子彈出生時會記錄這個速度。','子彈後方拖尾顯示它的行進方向。','bulletSpeed');
 add(`float cooldown = ${f(p.cooldown)}f;`,`float cooldown = ${f(p.cooldown)}f;`,`cooldown = ${f(p.cooldown)}`,'兩次發射的最短間隔','間隔單位是秒。0.35 秒的冷卻，理論上每秒最多發射約 2.86 發。','角色上方的進度條顯示冷卻剩餘量。','cooldown');
 add('void Update() {','void update(float dt) {','def update(dt):','每幀更新','timer 與 bullets 是跨幀保留的冷卻與子彈清單。','可暫停後單步觀察每顆子彈的位置。','time');
 add('    timer -= Time.deltaTime;','    timer -= dt;','    timer -= dt','倒數冷卻','每一幀扣除經過的時間。timer 小於等於零後，才能再次發射。','冷卻進度條逐漸縮短。','cooldown');
 add('    if (Input.GetKey(KeyCode.Space) && timer <= 0) {','    if (fireHeld && timer <= 0) {','    if fire_held and timer <= 0:','檢查射擊輸入','只有射擊鍵按住而且冷卻結束時才生成子彈。原型也提供自動發射方便比較參數。','按住射擊鍵，觀察發射間隔。','spawn');
 add('        SpawnBullet(muzzle.position, bulletSpeed);','        spawnBullet(muzzle, bulletSpeed);','        spawn_bullet(muzzle, bullet_speed)','在槍口生成子彈','生成函式建立子彈並記錄初始位置和速度。這是需自行實作的輔助函式。','槍口的短暫閃光代表一顆新子彈出生。','spawn');
 add('        timer = cooldown;','        timer = cooldown;','        timer = cooldown','重設冷卻','每次發射後重設計時器，避免每一幀都生出子彈。','進度條重新填滿，再開始倒數。','cooldown');
 if(!py)add('    }','    }','','結束生成判斷','即使這幀沒有新子彈，已存在的子彈仍要繼續移動。','觀察飛行中的子彈。','bulletSpeed');
 add('    UpdateBullets(Time.deltaTime);','    updateBullets(dt);','    update_bullets(dt)','更新並回收子彈','輔助函式應執行 x += speed × dt，並在命中靶子或離開邊界後移除子彈。場景已實作這些步驟。','命中時出現粒子並累計命中次數。','hit');
 if(!py)add('}','}','','更新完成','下一幀繼續倒數、生成與更新子彈。','可關閉自動發射，再用射擊按鈕測試。','time');
 }else{
 add(`float speed = ${f(p.followSpeed)}f;`,`float speed = ${f(p.followSpeed)}.0f;`,`speed = ${f(p.followSpeed)}`,'設定追蹤速度','追蹤速度是每秒走過的距離，不會隨目標遠近而改變。','敵人旁的箭頭顯示追蹤方向。','followSpeed');
 add(`float stopRadius = ${f(p.stopRadius)}f;`,`float stopRadius = ${f(p.stopRadius)}.0f;`,`stop_radius = ${f(p.stopRadius)}`,'與目標保持距離','當敵人中心到目標中心的距離小於停止半徑，就停止移動。','黃色圓圈就是停止半徑。','stopRadius');
 add('void Update() {','void update(float dt) {','def update(dt):','每幀重新觀察目標','目標位置改變時，下個更新就會重新計算追蹤方向。','點選場景可搬動目標。','time');
 add('    Vector2 offset = target.position - transform.position;','    Vec2 offset = target - enemy;','    offset = target - enemy','算出指向目標的向量','目標位置減去敵人位置，得到從敵人指向目標的向量。','虛線從敵人中心指向黃色目標。','direction');
 add('    float distance = offset.magnitude;','    float distance = length(offset);','    distance = offset.length()','量出彼此的距離','向量長度是兩者中心的直線距離。它用來決定是否需要繼續追蹤。','場景的連線與下方讀值顯示距離。','distance');
 add('    if (distance > stopRadius) {','    if (distance > stopRadius) {','    if distance > stop_radius:','只在範圍外移動','距離足夠近時就停止；這也避免對長度為零的向量做正規化。','敵人進入停止圈後會停下。','stopRadius');
 add('        Vector2 dir = offset / distance;','        Vec2 dir = offset / distance;','        direction = offset / distance','正規化方向','將向量除以它的長度，得到長度為 1 的方向，避免離得越遠就跑得越快。','箭頭方向會隨目標位置轉動。','direction');
 add('        float step = Mathf.Min(speed * Time.deltaTime, distance - stopRadius);','        float step = std::min(speed * dt, distance - stopRadius);','        step = min(speed * dt, distance - stop_radius)','限制這一幀的步長','最多走 speed × dt；如果快要到達停止圈，就只走剩下的距離，防止衝過頭。','靠近圈的邊界後平穩停止。','delta');
 add('        transform.position += (Vector3)(dir * step);','        enemy += dir * step;','        enemy += direction * step','沿著方向移動','把方向乘上步長，得到水平與垂直的位移，然後更新敵人位置。','敵人沿著虛線靠近目標。','position');
 if(!py){add('    }','    }','','結束距離判斷','範圍內不再更新位置。','可把目標移到別處，重新觸發追蹤。','stopRadius');add('}','}','','更新完成','下一幀重新計算距離。這是沒有障礙物的直線追蹤。','點選四周，試試不同方向。','time');}
 }
 return language==='cpp'?unrealRows(r):r;
}
function escapeHTML(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function highlight(s){return escapeHTML(s).replace(/\b(float|void|if|def|int|true|false|True|False|Vector2|Vector3|Vec2)\b/g,'<span class="token-keyword">$1</span>').replace(/\b(\d+(?:\.\d+)?f?)\b/g,'<span class="token-number">$1</span>');}
function renderCode(){const sourceLines=analysis?analyzedSource.split('\n'):[];rows=analysis?analysis.lines.map((l,i)=>row(sourceLines[i],l.title,l.explanation,l.visual,l.focus)):makeRows();selected=Math.min(selected,rows.length-1);codePage=Math.floor(selected/CODE_PAGE_SIZE);renderCodePage();explain();}
function renderCodePage(){const start=codePage*CODE_PAGE_SIZE,end=Math.min(start+CODE_PAGE_SIZE,rows.length);$('code').innerHTML=rows.slice(start,end).map((r,n)=>{const i=start+n;return `<button class="code-line ${i===selected?'selected':''}" data-line="${i}" aria-pressed="${i===selected}"><span class="line-number">${String(i+1).padStart(2,'0')}</span><span>${highlight(r.code)}</span></button>`;}).join('');$('codePager').hidden=rows.length<=CODE_PAGE_SIZE;$('pageInfo').textContent=`第 ${start+1}–${end} 行／共 ${rows.length.toLocaleString()} 行`;$('prevCodePage').disabled=codePage===0;$('nextCodePage').disabled=end>=rows.length;$('lineJump').max=String(rows.length);$('lineJump').value=String(selected+1);}
function isAIEngine(engine){return ['gemini','ollama','chatgpt','openai'].includes(engine);}
function engineName(engine){return {gemini:'Gemini',ollama:'Ollama',chatgpt:'ChatGPT',openai:'OpenAI',local:'本機規則'}[engine]||'AI';}
function updateLineContext(){
 const r=rows[selected];if(!r)return;const number=selected+1,l=analysis?.lines?.[selected],section=(analysis?.sections||[]).filter(s=>number>=s.start&&number<=s.end).sort((a,b)=>(a.end-a.start)-(b.end-b.start))[0];
 $('conceptTitle').textContent='第 '+number+' 行的邏輯 · '+r.title;
 $('conceptText').textContent=l?.logic?l.logic+' '+r.text:r.text+(section?' 所屬區塊「'+section.name+'」：'+section.purpose:'');
 const original=analysis?analyzedSource.split('\n')[selected]:r.code;
 const structural=!original?.trim()||/^[{};]+$/.test(original.trim());
 $('application').textContent=l?.application?'第 '+number+' 行：'+l.application:(structural?'第 '+number+' 行是空白或區塊界線，沒有獨立的遊戲效果；請連同前後指令閱讀。':analysis?'第 '+number+' 行「'+r.title+'」：'+r.text+' '+(section?'此行屬於「'+section.name+'」，可對照其區塊用途：'+section.purpose:'整份程式的應用背景：'+analysis.application):'第 '+number+' 行「'+r.title+'」：'+r.text+' '+modes[mode].application);
 $('formula').textContent=l?.visual||r.visual;
}
function explain(){const r=rows[selected];$('lineBadge').textContent=`LINE ${String(selected+1).padStart(2,'0')}`;$('explainTitle').textContent=r.title;if(analysis?.lines?.[selected]?.engine)$('lineBadge').textContent+=' · '+engineName(analysis.lines[selected].engine);$('explainText').textContent=r.text;$('visualText').textContent=r.visual;updateLineContext();}
function selectLine(i){if(!Number.isInteger(i)||i<0||i>=rows.length)return;selected=i;const nextPage=Math.floor(i/CODE_PAGE_SIZE);if(nextPage!==codePage){codePage=nextPage;renderCodePage();}else document.querySelectorAll('.code-line').forEach(el=>{const active=Number(el.dataset.line)===i;el.classList.toggle('selected',active);el.setAttribute('aria-pressed',String(active));});$('lineJump').value=String(i+1);explain();if(typeof scheduleViewSave==='function')scheduleViewSave();}
function reset(){sim={x:mode==='jump'?220:110,y:260,vx:0,vy:0,dir:1,grounded:true,t:0,timer:0,bullets:[],hits:0,particles:[],target:{x:475,y:180},flash:0};accumulator=0;manualDir=0;keys.clear();updateReadouts();}
function setMode(next){for(const id of ['programOverview','contextNotes','coverageNote','tryGemini'])$(id).hidden=true;analysis=null;$('analysisResult').hidden=true;setSceneEnabled(true);mode=next;selected=0;$('copy').textContent='複製範例';$('parameterHint').textContent='範例與動畫同步更新';params=Object.fromEntries(modes[mode].params.map(p=>[p[0],p[4]]));reset();document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));});$('sceneName').textContent=modes[mode].scene;$('sceneHint').textContent=modes[mode].hint;$('conceptTitle').textContent=modes[mode].concept;$('conceptText').textContent=modes[mode].description;$('formula').textContent=modes[mode].formula;$('application').textContent=modes[mode].application;
 $('sliders').innerHTML=modes[mode].params.map(([key,label,min,max,val,step,unit])=>`<div class="slider-row"><label for="param-${key}">${label}</label><input id="param-${key}" data-param="${key}" type="range" min="${min}" max="${max}" value="${val}" step="${step}"><output for="param-${key}" id="value-${key}">${val} ${unit}</output></div>`).join('')+(mode==='shoot'?'<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:14px 0"><input id="autoShoot" type="checkbox" checked> 自動發射</label>':'');
 $('left').hidden=$('right').hidden=mode!=='move';$('action').hidden=mode==='move';$('action').textContent=mode==='jump'?'跳躍':mode==='shoot'?'射擊':'移動目標';autoShoot=true;renderLanguage();renderVideoLinks([mode]);}
function renderLanguage(){const ext={cs:'cs',cpp:'cpp',py:'py'};$('filename').textContent=modes[mode].file+'.'+ext[language];$('context').textContent=language==='cs'?'Unity 核心片段 · 需置於 MonoBehaviour；1 單位對應演示 1 px':language==='cpp'?'Unreal Actor 核心片段 · X/Z 平面；數值為引擎單位，場景為像素示意；需補齊成員與輔助函式':'Pygame 邏輯片段 · dt 為秒；跨幀狀態需置於類別或宣告 global';renderCode();}
function jump(){if(mode==='jump'&&sim.grounded){sim.vy=-params.jumpForce;sim.grounded=false;}}
function shoot(){if(mode==='shoot'&&sim.timer<=0){sim.bullets.push({x:sim.x+24,y:sim.y-25,speed:params.bulletSpeed});sim.timer=params.cooldown;sim.flash=.09;}}
function action(){if(mode==='jump')jump();else if(mode==='shoot')shoot();else if(mode==='follow'){sim.target={x:80+Math.random()*480,y:100+Math.random()*150};}}
function update(dt){if(analysis?.mechanism==='none')return;sim.t+=dt;sim.flash=Math.max(0,sim.flash-dt);
 if(mode==='move'){let dir=manualDir||(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0);if(!dir){if(sim.x>=550)sim.dir=-1;if(sim.x<=80)sim.dir=1;dir=sim.dir;}sim.vx=dir*params.speed;sim.x=Math.max(25,Math.min(610,sim.x+sim.vx*dt));}
 if(mode==='jump'){sim.vy+=params.gravity*dt;sim.y+=sim.vy*dt;if(sim.y>=260){sim.y=260;sim.vy=0;sim.grounded=true;}}
 if(mode==='shoot'){sim.timer-=dt;if(autoShoot||keys.has('Space'))shoot();for(const b of sim.bullets)b.x+=b.speed*dt;sim.bullets=sim.bullets.filter(b=>{if(b.x>=535){sim.hits++;for(let i=0;i<7;i++)sim.particles.push({x:539,y:b.y,vx:-30-Math.random()*80,vy:(Math.random()-.5)*130,life:.5});return false;}return b.x<660;});}
 if(mode==='follow'){const dx=sim.target.x-sim.x,dy=sim.target.y-(sim.y-20),d=Math.hypot(dx,dy);const step=Math.min(params.followSpeed*dt,Math.max(0,d-params.stopRadius));if(d>0){sim.x+=dx/d*step;sim.y+=dy/d*step;}}
 for(const p of sim.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}sim.particles=sim.particles.filter(p=>p.life>0);
}
function updateReadouts(){let values;if(mode==='move')values=[['水平位置',sim.x.toFixed(1),'px'],['移動速度',Math.abs(sim.vx).toFixed(0),'px/s'],['方向',sim.vx<0?'−1':sim.vx>0?'+1':'0','']];if(mode==='jump')values=[['離地高度',Math.max(0,260-sim.y).toFixed(1),'px'],['垂直速度',(language!=='py'?-sim.vy:sim.vy).toFixed(0),'px/s'],['落地狀態',sim.grounded?'已落地':'在空中','']];if(mode==='shoot')values=[['場上子彈',sim.bullets.length,'顆'],['冷卻剩餘',Math.max(0,sim.timer).toFixed(2),'s'],['命中次數',sim.hits,'次']];if(mode==='follow')values=[['目標距離',Math.hypot(sim.target.x-sim.x,sim.target.y-(sim.y-20)).toFixed(1),'px'],['停止半徑',params.stopRadius,'px'],['狀態',Math.hypot(sim.target.x-sim.x,sim.target.y-(sim.y-20))>params.stopRadius+.1?'追蹤中':'已到達','']];$('readouts').innerHTML=values.map(([label,val,unit])=>`<div class="readout"><label>${label}</label><strong>${val}<span>${unit}</span></strong></div>`).join('');}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
function line(x,y,x2,y2,color,dashed=false){ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.setLineDash(dashed?[5,5]:[]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([]);}
function text(s,x,y,color='#c7d4cc',align='left'){ctx.fillStyle=color;ctx.font='12px Consolas, monospace';ctx.textAlign=align;ctx.fillText(s,x,y);}
function arrow(x,y,dx,dy,color){line(x,y,x+dx,y+dy,color);const a=Math.atan2(dy,dx);line(x+dx,y+dy,x+dx-7*Math.cos(a-.5),y+dy-7*Math.sin(a-.5),color);line(x+dx,y+dy,x+dx-7*Math.cos(a+.5),y+dy-7*Math.sin(a+.5),color);}
function sprite(x,y,color='#dfff00',enemy=false){x=Math.round(x)-12;y=Math.round(y)-36;rect(x+4,y,16,4,color);rect(x,y+4,24,16,color);rect(x+4,y+20,16,10,color);rect(x+2,y+30,7,6,color);rect(x+15,y+30,7,6,color);rect(x+5,y+9,4,5,'#162532');rect(x+16,y+9,4,5,'#162532');rect(x+6,y+20,12,4,enemy?'#aa386c':'#437d91');}
function draw(){if(analysis?.mechanism==='none'){ctx.clearRect(0,0,640,340);rect(0,0,640,340,'#0a1321');text(isAIEngine(analysis.engine)?'TEXT ANALYSIS READY':'NO PIXEL MAPPING',320,158,'#c5d9d0','center');text(isAIEngine(analysis.engine)?'程式解讀已完成 · 目前無適用動畫':'規則線索不足：請查看逐行預設說明',320,190,'#93a9ae','center');return;}const focus=rows[selected]?.focus;ctx.clearRect(0,0,640,340);rect(0,0,640,340,'#0a1321');for(let x=0;x<640;x+=32)line(x,0,x,340,'#19293d');for(let y=20;y<340;y+=32)line(0,y,640,y,'#19293d');
 if(mode!=='follow'){
 rect(0,260,640,5,'#38c1d5');rect(0,265,640,75,'#152334');for(let x=0;x<640;x+=32){rect(x,265,30,14,'#1c3148');rect(x+7,288,5,4,'#345572');}for(let x=0;x<640;x+=80){line(x,265,x,270,'#507e99');text(String(x),x+3,287,'#59829c');}
 // Distant sensor pylons and metallic blocks.
 for(const x of [36,302,462,596]){rect(x,247,4,13,'#497b91');rect(x-4,250,12,4,'#497b91');}rect(385,238,30,22,'#253d56');rect(389,242,22,3,'#ed4f9b');
 }
 if(mode==='move'){
 rect(sim.x-16,258,32,4,'#0c1b23');sprite(sim.x,sim.y);if(['speed','direction','delta'].includes(focus)){const len=focus==='delta'?Math.abs(sim.vx)/60*10:30+params.speed*.18;arrow(sim.x,sim.y-54,Math.sign(sim.vx||1)*len,0,'#38e0eb');text(focus==='delta'?'Δx ×10':`${Math.abs(sim.vx).toFixed(0)} px/s`,sim.x,sim.y-68,'#38e0eb','center');}if(focus==='position'){line(sim.x,sim.y-46,sim.x,302,'#efd18e',true);text(`x = ${sim.x.toFixed(1)}`,sim.x,318,'#efd18e','center');}}
 if(mode==='jump'){
 const maxH=params.jumpForce**2/(2*params.gravity),top=260-maxH;line(150,Math.max(58,top),305,Math.max(58,top),'#5f7e7d',true);text(`MAX ≈ ${maxH.toFixed(0)} px${top<58?' (offscreen)':''}`,320,Math.max(58,top)+4,'#8ba6a0');rect(204,258,32,4,'#0c1b23');sprite(sim.x,sim.y);if(focus==='gravity')arrow(sim.x+38,sim.y-35,0,params.gravity*.06,'#edb675');if(['velocity','jumpForce'].includes(focus)){arrow(sim.x-32,sim.y-20,0,sim.vy*.16,'#38e0eb');text('vy',sim.x-54,sim.y-32,'#38e0eb');}if(focus==='position'){line(sim.x+25,sim.y,sim.x+25,260,'#efd18e',true);text(`${Math.max(0,260-sim.y).toFixed(0)} px`,sim.x+40,(sim.y+260)/2,'#efd18e');}if(focus==='grounded'){rect(202,260,36,4,sim.grounded?'#dfff00':'#ecb16c');text(sim.grounded?'GROUNDED':'AIRBORNE',sim.x,310,sim.grounded?'#dfff00':'#ecb16c','center');}}
 if(mode==='shoot'){
 sprite(sim.x,sim.y);rect(sim.x+7,sim.y-28,21,8,'#a3b9ad');if(sim.flash>0){rect(sim.x+29,sim.y-30,10,12,'#e5ff43');}for(const b of sim.bullets){rect(b.x-12,b.y+1,12,2,'#647657');rect(b.x,b.y,8,4,'#ed4f9b');}rect(540,188,8,72,'#78928a');rect(522,194,42,50,'#789aaf');rect(529,201,28,36,'#3e637d');rect(536,210,14,18,'#ed4f9b');rect(540,216,6,6,'#dfff00');for(const p of sim.particles)rect(p.x,p.y,4,4,'#ed4f9b');if(focus==='cooldown'){rect(sim.x-20,sim.y-58,65,6,'#344c4c');rect(sim.x-20,sim.y-58,65*Math.max(0,sim.timer/params.cooldown),6,'#dfff00');text('COOLDOWN',sim.x-20,sim.y-68,'#a1b7ab');}if(focus==='hit'){text(`HITS ${sim.hits}`,543,168,'#e5ff43','center');}if(focus==='bulletSpeed')arrow(265,215,70,0,'#dfff00');if(focus==='spawn')text('SPAWN',sim.x+20,sim.y-50,'#e5ff43');}
 if(mode==='follow'){
 const t=sim.target;ctx.strokeStyle=focus==='stopRadius'?'#e5ff43':'#6c7663';ctx.setLineDash([5,5]);ctx.beginPath();ctx.arc(t.x,t.y,params.stopRadius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);line(sim.x,sim.y-20,t.x,t.y,focus==='direction'||focus==='distance'?'#32e8ec':'#526e72',true);sprite(t.x,t.y+18,'#e3ff38');text('TARGET',t.x,t.y-30,'#e3ff38','center');sprite(sim.x,sim.y,'#6fe7ee',true);if(['direction','followSpeed','delta'].includes(focus)){const d=Math.hypot(t.x-sim.x,t.y-(sim.y-20));if(d>0)arrow(sim.x,sim.y-50,(t.x-sim.x)/d*40,(t.y-(sim.y-20))/d*40,'#dfff00');}if(focus==='distance')text(`${Math.hypot(t.x-sim.x,t.y-(sim.y-20)).toFixed(0)} px`,(sim.x+t.x)/2,(sim.y-20+t.y)/2-10,'#e3ff38','center');}
 if(focus==='position'){line(sim.x-7,sim.y-18,sim.x+7,sim.y-18,'#edcb82');line(sim.x,sim.y-25,sim.x,sim.y-11,'#edcb82');}
 if(focus==='time')text('FIXED STEP 1/60 s',22,65,'#dfff00');
}
function playState(){ $('play').textContent=running?'暫停':'播放';$('playStatus').textContent=running?'演示中':'已暫停';$('playStatus').classList.toggle('paused',!running);}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('language').addEventListener('change',e=>{clearAnalysis();language=e.target.value;$('pasteLanguage').value=language;renderLanguage();updateReadouts();});
$('code').addEventListener('click',e=>{const b=e.target.closest('[data-line]');if(b)selectLine(Number(b.dataset.line));});
$('prevCodePage').addEventListener('click',()=>selectLine((codePage-1)*CODE_PAGE_SIZE));$('nextCodePage').addEventListener('click',()=>selectLine((codePage+1)*CODE_PAGE_SIZE));
function jumpToLine(){const line=Number($('lineJump').value);if(!Number.isInteger(line)||line<1||line>rows.length){toast('請輸入 1 到 '+rows.length+' 的行號');return;}selectLine(line-1);$('code').querySelector('[data-line="'+(line-1)+'"]')?.scrollIntoView({block:'nearest'});}
$('goToLine').addEventListener('click',jumpToLine);$('lineJump').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();jumpToLine();}});
$('sliders').addEventListener('input',e=>{const key=e.target.dataset.param;if(!key)return;params[key]=Number(e.target.value);const info=modes[mode].params.find(p=>p[0]===key);$('value-'+key).textContent=`${params[key]} ${info[6]}`;if(analysis)$('simulationNote').textContent='實驗參數已調整：只影響機制示意，不會改寫你貼上的程式碼。';const oldFocus=rows[selected]?.focus;renderCode();const linked=rows.findIndex(r=>r.focus===key);if(linked>=0&&oldFocus!==key)selectLine(linked);updateReadouts();});
$('sliders').addEventListener('change',e=>{if(e.target.id==='autoShoot')autoShoot=e.target.checked;});
$('play').addEventListener('click',()=>{running=!running;playState();});$('step').addEventListener('click',()=>{running=false;playState();update(1/60);updateReadouts();draw();});$('reset').addEventListener('click',reset);$('timescale').addEventListener('change',e=>timescale=Number(e.target.value));
for(const [id,dir] of [['left',-1],['right',1]]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);manualDir=dir;});for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>manualDir=0);}
$('action').addEventListener('click',()=>{action();updateReadouts();draw();});
canvas.addEventListener('pointerdown',e=>{canvas.focus();if(mode==='follow'){const bounds=canvas.getBoundingClientRect();sim.target={x:Math.max(30,Math.min(610,(e.clientX-bounds.left)/bounds.width*640)),y:Math.max(75,Math.min(280,(e.clientY-bounds.top)/bounds.height*340))};}else if(mode==='jump'||mode==='shoot')action();});
window.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA','BUTTON','A'].includes(document.activeElement.tagName))return;if(['ArrowLeft','ArrowRight','Space'].includes(e.code)){e.preventDefault();keys.add(e.code);if(e.code==='Space'&&!e.repeat)action();}});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();manualDir=0;});
$('copy').addEventListener('click',async()=>{if(analysis){try{await navigator.clipboard.writeText(analyzedSource);toast('已複製原始程式碼');}catch{toast('請直接選取原始程式碼複製');}return;}const content=`// PixelCode: ${modes[mode].name}\n${rows.map(r=>r.code).join('\n')}`;try{await navigator.clipboard.writeText(language==='py'?content.replace('//','#'):content);toast('已複製教學片段（需補齊環境與狀態）');}catch{toast('無法存取剪貼簿，請直接選取程式文字複製');}});
let toastTimer;function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000);}
function frame(now){if(last&&running){accumulator+=Math.min((now-last)/1000,.05)*timescale;while(accumulator>=1/60){update(1/60);accumulator-=1/60;}}last=now;draw();if(!frame.readout||now-frame.readout>90){updateReadouts();frame.readout=now;}requestAnimationFrame(frame);}
setMode('move');requestAnimationFrame(frame);

function unrealRows(sourceRows){
 const replacements={
 'void update(float dt) {':'void APixelActor::Tick(float DeltaTime) {',
 '    player.x += dx;':'    AddActorWorldOffset(FVector(dx, 0.f, 0.f));',
 '        vy = -jumpForce; grounded = false;':'        vy = jumpForce; grounded = false;',
 '    vy += gravity * dt;':'    vy -= gravity * DeltaTime;',
 '    player.y += vy * dt;':'    AddActorWorldOffset(FVector(0.f, 0.f, vy * DeltaTime));',
 '    if (player.y >= groundY && vy >= 0) {':'    if (GetActorLocation().Z <= groundZ && vy <= 0) {',
 '        player.y = groundY;':'        FVector p = GetActorLocation(); p.Z = groundZ; SetActorLocation(p);',
 '        spawnBullet(muzzle, bulletSpeed);':'        SpawnBullet(GetActorLocation(), bulletSpeed);',
 '    updateBullets(dt);':'    UpdateBullets(DeltaTime);',
 '    Vec2 offset = target - enemy;':'    FVector delta = Target->GetActorLocation() - GetActorLocation();\n    FVector2D offset(delta.X, delta.Z);',
 '    float distance = length(offset);':'    float distance = offset.Size();',
 '        Vec2 dir = offset / distance;':'        FVector2D dir = offset / distance;',
 '        float step = std::min(speed * dt, distance - stopRadius);':'        float step = FMath::Min(speed * DeltaTime, distance - stopRadius);',
 '        enemy += dir * step;':'        AddActorWorldOffset(FVector(dir.X * step, 0.f, dir.Y * step));'
 };
 return sourceRows.flatMap(r=>{
  let code=replacements[r.code]||r.code.replace(/\bdt\b/g,'DeltaTime');
  const result=code.split('\n').map(c=>({...r,code:c}));
  if(r.code==='void update(float dt) {')result.push(row('    Super::Tick(DeltaTime);','呼叫父類別更新','Unreal Actor 覆寫 Tick 時先呼叫 Super::Tick。需在建構函式啟用 PrimaryActorTick.bCanEverTick。','每一幀都會呼叫 Tick 更新邏輯。','time'));
  if(r.focus==='direction'&&mode==='follow')for(const item of result)item.text+=' Target 必須先設定並檢查有效性；此例將世界 X/Z 投影成 2D。';
  return result;
 });
}
function setSceneEnabled(enabled){for(const id of ['play','step','reset','timescale','action','left','right'])$(id).disabled=!enabled;$('readouts').hidden=!enabled;$('sliders').parentElement?.classList.toggle('unmapped',!enabled);}
function clearAnalysis(){if(typeof cancelGemini==='function')cancelGemini();if(analysis){setMode(mode);$('analysisMessage').textContent='已回到預設範例。';}}
function sourceChanged(){localReport=null;clearAnalysis();const value=$('sourceInput').value.replace(/\r\n?/g,'\n'),count=value?value.split('\n').length:0;$('codeCount').textContent=count.toLocaleString()+' / '+PixelRules.limits.lines.toLocaleString()+' 行 · '+value.length.toLocaleString()+' / '+PixelRules.limits.characters.toLocaleString()+' 字元';$('analysisMessage').textContent=count>PixelRules.limits.lines||value.length>PixelRules.limits.characters?'超過本機辨識上限；完整內容仍保留在輸入區，請分段辨識。':'尚未辨識：下方目前顯示預設範例。';}
$('sourceInput').addEventListener('input',sourceChanged);
$('pasteLanguage').addEventListener('change',()=>{sourceChanged();language=$('pasteLanguage').value;$('language').value=language;renderLanguage();updateReadouts();});
$('fillSample').addEventListener('click',()=>{localReport=null;clearAnalysis();$('sourceInput').value=makeRows().map(r=>r.code).join('\n');$('pasteLanguage').value=language;sourceChanged();});
$('backToExamples').addEventListener('click',()=>{localReport=null;clearAnalysis();});
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{localReport=null;$('analysisMessage').textContent='目前顯示預設範例；貼上的程式仍保留在輸入區。';}));
function applyAnalysis(result,source,lang){
 const supported=result.mechanism!=='none',isAI=isAIEngine(result.engine);setMode(supported?result.mechanism:'move');analysis=result;analyzedSource=source;analyzedLanguage=lang;language=lang;$('language').value=lang;$('pasteLanguage').value=lang;
 for(const p of result.parameters){params[p.key]=p.value;const range=$('param-'+p.key);if(range){range.value=String(p.value);const spec=modes[mode].params.find(a=>a[0]===p.key);$('value-'+p.key).textContent=`${p.value} ${spec[6]}`;}}
 selected=0;renderCode();$('copy').textContent='複製原碼';$('parameterHint').textContent='教學動畫參數 · 不改寫原碼';$('filename').textContent='你的程式.'+{cs:'cs',cpp:'cpp',py:'py'}[lang];$('context').textContent=isAIEngine(result.engine)?engineName(result.engine)+' AI 逐行解讀 · 原碼不會執行或改寫':'本機規則 · 預設逐行解說 · 原碼不會執行或改寫';$('analysisResult').hidden=false;$('resultLabel').textContent=isAI?engineName(result.engine)+' AI 解讀完成 · '+(supported?modes[mode].name:'目前無對應動畫'):'本機規則 · '+(supported?modes[mode].name:'未匹配');$('resultSummary').textContent=result.summary;$('mappingNote').textContent=result.mappingNote;$('parameterNotes').replaceChildren();for(const p of result.parameters){const li=document.createElement('li');li.textContent=`${p.key} = ${p.value}：${p.reason}`;$('parameterNotes').append(li);}
 $('simulationNote').textContent='這是預設機制示意，使用教學預設數值；不解析原碼參數、不編譯或執行原碼。調整滑桿不會改寫貼碼。';$('application').textContent=result.application;
 if(!supported){running=false;playState();setSceneEnabled(false);$('sceneHint').textContent=isAI?'程式已完成解讀；這段功能沒有對應的內建動畫，請閱讀左側解說。':'本機規則未匹配；可切換 Gemini 解讀程式邏輯。';$('sceneName').textContent='TEXT ANALYSIS / 逐行解說';$('conceptTitle').textContent=isAI?'程式解讀完成 · 目前無適用動畫':'本機規則未匹配';$('conceptText').textContent=isAI?result.summary:result.mappingNote;$('formula').textContent=isAIEngine(result.engine)?'你仍可逐行閱讀 AI 對程式邏輯的解讀。':'你仍可逐行閱讀預設語法說明。';document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false');});}
 else{running=true;playState();reset();}
 if(isAI){$('conceptTitle').textContent='整份程式的邏輯';$('conceptText').textContent=result.summary;}$('analysisMessage').textContent=isAI?engineName(result.engine)+' 已完成程式解讀。':'本機辨識完成。點選程式行閱讀預設解說，或往下查看 YouTube 搜尋連結。';explain();draw();
}
function renderVideoLinks(ids){$('videoEmpty').textContent='本機規則未匹配，暫不配對影片。可切換 Gemini 解讀，或使用預設範例。';
 const area=$('videoLinks');area.replaceChildren();const links=PixelRules.links(ids);$('videoEmpty').hidden=links.length>0;
 for(const item of links){const card=document.createElement('a');card.className='video-link';card.href=item.url;card.target='_blank';card.rel='noopener noreferrer';const label=document.createElement('span');label.className='line-badge';label.textContent=PixelRules.names[item.mode]+' · '+item.platform+' 搜尋';const title=document.createElement('strong');title.textContent=item.title;const query=document.createElement('span');query.textContent=item.query;card.append(label,title,query);area.append(card);}
}
function showLocalReport(report,id){
 const chosen=report.mechanisms.find(m=>m.id===id),supported=Boolean(chosen);
 const names=report.mechanisms.map(m=>m.name).join('、');
 const note='本工具只比對常見 API、運算與命名線索，不能理解任意程式，也不會檢查編譯、控制流程或執行結果。';
 const result={engine:'local',mechanism:supported?id:'none',summary:supported?'找到 '+names+' 線索；目前查看「'+chosen.name+'」。':'本機規則未匹配這段程式；可切換 Gemini 解讀完整邏輯',mappingNote:note+(supported?' 預設解說與動畫僅供該機制對照，不代表已還原你的程式。':' 這不代表程式有錯；可能使用了未涵蓋的 API、自訂命名，或沒有這四種機制。'),application:supported?modes[id].application:'未取得足夠機制線索，因此暫不配對遊戲或影片。',lines:PixelRules.explain(report,supported?id:'none'),parameters:supported?modes[id].params.map(p=>({key:p[0],value:p[4],reason:'使用教學預設值；不是由原始程式提取。'})):[]};
 applyAnalysis(result,report.source,report.language);localReport=report;if(chosen)selectLine(chosen.evidence[0].line-1);
 const switcher=$('detectedModes');switcher.replaceChildren();for(const m of report.mechanisms){const button=document.createElement('button');button.className='button'+(m.id===id?' dark':'');button.setAttribute('aria-pressed',String(m.id===id));button.textContent=m.name+'（'+new Set(m.evidence.map(e=>e.line)).size+' 行線索）';button.addEventListener('click',()=>showLocalReport(report,m.id));switcher.append(button);}
 const evidence=$('detectionEvidence');evidence.replaceChildren();
 if(chosen){const heading=document.createElement('h3');heading.textContent='這次辨識的依據';evidence.append(heading);const list=document.createElement('ul'),more=document.createElement('button');more.className='button';let shown=0;function appendEvidence(){const end=Math.min(shown+100,chosen.evidence.length);for(const item of chosen.evidence.slice(shown,end)){const li=document.createElement('li');const button=document.createElement('button');button.className='text-button evidence-line';button.textContent='第 '+item.line+' 行：'+item.label;button.addEventListener('click',()=>{selectLine(item.line-1);$('code').querySelector('[data-line="'+(item.line-1)+'"]')?.scrollIntoView({block:'nearest',behavior:'smooth'});});li.append(button);list.append(li);}shown=end;more.hidden=shown>=chosen.evidence.length;more.textContent='顯示更多依據（'+shown+'／'+chosen.evidence.length+'）';}more.addEventListener('click',appendEvidence);evidence.append(list,more);appendEvidence();}
 renderVideoLinks(report.mechanisms.map(m=>m.id));if(typeof saveLocalHistory==='function')saveLocalHistory(result,report).catch(()=>{});
 if(!supported){const hosted=typeof isLocal!=='undefined'&&!isLocal&&!(typeof hasCloudAI==='function'&&hasCloudAI());$('tryGemini').hidden=hosted;$('analysisMessage').textContent=hosted?'規則未匹配不代表程式有錯；完整 AI 解讀請使用本機版，或選擇預設範例。':'目前使用本機規則，未匹配不代表程式無法解讀。原碼仍保留，可按「切換 Gemini 解讀」。';}
}
$('analyze').addEventListener('click',()=>{
 if(isAIEngine($('analysisMode')?.value)){analyzeWithGemini();return;}
 try{const report=PixelRules.scan($('sourceInput').value,$('pasteLanguage').value);showLocalReport(report,report.mechanisms[0]?.id||'none');}
 catch(error){$('analysisMessage').textContent=error.message;if(!$('sourceInput').value.trim())$('sourceInput').focus();}
});
$('aiStatus').textContent='本機規則辨識 · 不需金鑰';$('analyze').disabled=false;$('analyze').textContent='辨識程式與找影片';$('cancelAnalysis').hidden=true;$('analysisMessage').textContent='貼上程式後按「辨識程式與找影片」。內容只在你的瀏覽器內處理。';

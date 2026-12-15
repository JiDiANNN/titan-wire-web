/* Original game art with browser implementations of recovered ordinary-mode rules. */
(function(){
'use strict';
const $=id=>document.getElementById(id),canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false});
const {World,clamp,MODE_RULES}=GameCore,world=new World(640,960);
const {nativeRect,animationFrame,heroAction}=NativeArt;
const {CHARACTERS,initialProgress,unlocked,addKill}=GameProgress;
const characters={levi:{prefix:'リヴァイ'},eren:{prefix:'エレン'},mikasa:{prefix:'ミカサ'}};
const sheets={},sequences={},particles=[],popups=[],trail=[];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const RECORD_KEY='titan-wire-classic-records-v2';
let character='eren',mode='normal',uiState='menu',assetsReady=false,sceneTime=0,lastTime=0,dpr=1;
let audio=null,soundEnabled=true,aim=null,activePointer=null,newRecord=false,previousHud='',lastAnnouncement='',bests={},helpPaused=false,lastFocus=null,toastUntil=0,flash=0;
let actorMotion={action:'',character:'',started:0};
try{bests=JSON.parse(localStorage.getItem(RECORD_KEY)||'{}');if(!bests||typeof bests!=='object'||Array.isArray(bests))bests={};}catch(_){bests={};}
const MODE_RECORD_KEY='titan-wire-mode-records-v1';let modeBests={};
try{const value=JSON.parse(localStorage.getItem(MODE_RECORD_KEY)||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))modeBests=value;}catch(_){}
const best=()=>Number(mode==='normal'?bests[character]:modeBests[mode+':'+character])||0;
const PROGRESS_KEY='titan-wire-progress-v1';
let rawProgress=null;try{rawProgress=JSON.parse(localStorage.getItem(PROGRESS_KEY)||'null');}catch(_){}
const progress=initialProgress(rawProgress,bests);
function persistProgress(){try{localStorage.setItem(PROGRESS_KEY,JSON.stringify(progress));}catch(_){}}
persistProgress();
function updateMenu(){
 const rules=MODE_RULES[mode];
 const selected=CHARACTERS.find(c=>c.id===character),next=CHARACTERS.find(c=>!unlocked(progress,c.id));
 $('progress-total').textContent=progress.total;
 $('progress-label').textContent=next?'再讨伐 '+(next.threshold-progress.total)+' 只，'+next.name+'参战':'全员集结，向巨人拔刀。';
 const previous=next?.id==='levi'?100:0;
 $('progress-fill').style.width=(next?clamp((progress.total-previous)/(next.threshold-previous)*100,0,100):100)+'%';
 for(const button of document.querySelectorAll('[data-character]')){
  const c=CHARACTERS.find(c=>c.id===button.dataset.character),open=unlocked(progress,c.id);
  button.dataset.locked=String(!open);button.classList.toggle('selected',c.id===character);button.setAttribute('aria-pressed',String(c.id===character));
  button.setAttribute('aria-label',c.name+(open?'，已解锁':'，未解锁，累计 '+c.threshold+' 只解锁'));
  button.disabled=!!rules.forcedCharacter&&c.id!==rules.forcedCharacter;
  $('char-status-'+c.id).textContent=open?(c.threshold===0?'已在待命':'准许出击'):'累计 '+c.threshold+' 只解锁';
 }
 $('skill-name').textContent=selected.skill;$('skill-description').textContent=selected.description;
 $('skill-stats').textContent='无双基础 '+selected.duration+' 秒 · '+(selected.id==='levi'?'速度 ×2 · ':'')+'连打可延长';
 if(!rules.stars){$('skill-name').textContent=mode==='smile'?'清扫装束 · 擦净笑脸':'连续斩击 · 突破重围';$('skill-description').textContent=mode==='smile'?'击中脸部，将脏脸擦成笑脸。目标留在场上，清理满 100 个完成作战。':'巨人每组 5 只密集出现，保留兵长的强牵引与斩击加速，连续迎战。';$('skill-stats').textContent='本模式不积累无双星 · 累计讨伐 500 只后开放';}
 $('mode').value=mode;$('mode-description').textContent=rules.description;$('mode-tag').textContent='人类反击作战 · '+rules.name;
 $('best-label').textContent=mode==='smile'?'最佳清扫':'最佳战果';
 $('best').textContent=best();
 $('start').disabled=!assetsReady||!unlocked(progress,character);
 $('start').textContent=!assetsReady?'正在准备装备…':unlocked(progress,character)?(selected.id==='levi'?'兵长':selected.name)+'，出击！':'再讨伐 '+(selected.threshold-progress.total)+' 只，准许出击';
}
function saveBest(){if(world.score>best()){if(mode==='normal')bests[character]=world.score;else modeBests[mode+':'+character]=world.score;newRecord=true;try{localStorage.setItem(RECORD_KEY,JSON.stringify(bests));localStorage.setItem(MODE_RECORD_KEY,JSON.stringify(modeBests));}catch(_){}}$('best').textContent=best();}
function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);ctx.imageSmoothingEnabled=true;}
new ResizeObserver(resize).observe(canvas);
function setState(state){
 uiState=state;$('game').className='state-'+state;$('game').dataset.state=state;
 for(const id of ['menu','menu-footer','menu-header'])$(id).classList.toggle('hidden',state!=='menu');
 for(const id of ['hud','controls'])$(id).classList.toggle('hidden',!['playing','paused'].includes(state));
 $('pause-modal').classList.toggle('hidden',state!=='paused');$('over-modal').classList.toggle('hidden',state!=='over');
 previousHud='';updateHud();if(state==='menu')updateMenu();
}
function initAudio(){if(!soundEnabled)return;try{if(!audio)audio=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch(_){}}
function tone(f,d=.12,end=f,vol=.035,type='sine'){
 if(!soundEnabled||!audio||audio.state!=='running')return;
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+d);
 g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+d);
}
function toast(text,seconds=3){$('toast').textContent=text;$('toast').classList.remove('hidden');toastUntil=performance.now()+seconds*1000;}
function start(){
 if(!assetsReady||!unlocked(progress,character))return;initAudio();newRecord=false;world.start(character,mode);actorMotion.action='';
 particles.length=popups.length=trail.length=0;activePointer=null;flash=0;lastAnnouncement='';setState('playing');canvas.focus();
}
function togglePause(){if(uiState==='playing'){world.pause();setState('paused');$('resume').focus();}else if(uiState==='paused'){world.resume();setState('playing');canvas.focus();}activePointer=null;}
function menu(){saveBest();world.reset(character,mode);particles.length=popups.length=trail.length=0;setState('menu');$('toast').classList.add('hidden');$('start').focus();}
function showResult(){saveBest();$('over-title').textContent=world.status==='complete'?'清扫完成！':'本次作战结束';$('result-kills').textContent=world.score;$('result-unit').textContent=mode==='smile'?'个目标 / 100':'战果 · 实际讨伐 '+world.kills+' 体';$('result-time').textContent=MODE_RULES[mode].name+' · 作战时间 '+Math.floor(world.time/60)+':'+String(Math.floor(world.time%60)).padStart(2,'0');$('new-record').classList.toggle('hidden',!newRecord);setState('over');$('retry').focus();}
function updateHud(){
 const signature=[world.mode,world.hearts,world.score,world.energy,world.burst>0].join(',');
 if(signature!==previousHud){
  previousHud=signature;
  for(const [id,n,total,label] of [['hearts',world.hearts,5,'点生命'],['stars',world.energy,5,'颗星']]){
   const node=$(id);node.setAttribute('aria-label',n+' '+label);
   [...node.children].forEach((img,i)=>{img.classList.toggle('empty',i>=n);img.classList.toggle('hidden',id==='hearts'&&i>=world.maxHearts);});
  }
  $('kills').textContent=world.score;$('stars').classList.toggle('hidden',!world.rules.stars);$('hud-mode').textContent=world.rules.name;
  $('control-note').textContent=mode==='smile'?'点击前方树木或目标，擦净脸部 · '+world.kills+'/100':'点击前方城墙或巨人，连续借力';
  const fever=world.burst>0;$('fever').classList.toggle('hidden',!fever);$('control-note').classList.toggle('hidden',fever);
 }
 $('fever-meter').style.width=(100*world.burst/(character==='levi'?5:3))+'%';
 const visible=['playing','paused'].includes(uiState),warn=world.encounter.phase==='warning',fever=world.burst>0;
 const message=visible?(warn?world.encounter.type:fever?'fever':''):'';
 $('announcement').classList.toggle('hidden',!message);
 if(message&&message!==lastAnnouncement){
  const sizes={'titan-b':'6m',titan:'15m',colossal:'50m',mutant:'mutant',armor:'armor','smile-0':'6m','smile-1':'15m','smile-2':'50m',fever:'fever'};
  const label=message==='fever'?'无双发动！连续点击延长时间！':message==='mutant'?'奇行种接近！避开突进。':message==='armor'?'铠之巨人接近！避开冲撞。':sizes[message]+'级'+(mode==='smile'?'清扫目标接近！':'巨人接近！');
  $('announcement-image').src='./assets/armin-'+sizes[message]+'.png';$('announcement-image').alt=label;$('announcement-text').textContent=label;
 }
 lastAnnouncement=message;
}
function screenPosition(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*640/r.width,y:(e.clientY-r.top)*960/r.height};}
function shoot(point){if(!point)return false;return world.grapple(point.x/world.zoom+world.camera,(point.y-world.ground*(1-world.zoom))/world.zoom);}
canvas.tabIndex=-1;
canvas.addEventListener('pointerdown',e=>{
 if(uiState!=='playing'||world.status!=='playing'||!$('help-modal').classList.contains('hidden')||activePointer!==null||e.isPrimary===false)return;
 e.preventDefault();initAudio();activePointer=e.pointerId;canvas.setPointerCapture(e.pointerId);aim=screenPosition(e);
 if(world.burst>0)world.mashFever();else shoot(aim);
});
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')aim=screenPosition(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(e.pointerId===activePointer)activePointer=null;});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
$('fever').addEventListener('pointerdown',e=>{e.preventDefault();if(e.isPrimary!==false){initAudio();world.mashFever();}});
$('fever').addEventListener('click',e=>{if(e.detail===0)world.mashFever();});
$('pause').addEventListener('click',togglePause);$('resume').addEventListener('click',togglePause);
$('start').addEventListener('click',start);$('retry').addEventListener('click',start);
$('back-menu').addEventListener('click',menu);$('over-menu').addEventListener('click',menu);
for(const button of document.querySelectorAll('[data-character]'))button.addEventListener('click',()=>{
 if(MODE_RULES[mode].forcedCharacter&&button.dataset.character!==MODE_RULES[mode].forcedCharacter)return;
 character=button.dataset.character;world.reset(character,mode);
 for(const other of document.querySelectorAll('[data-character]')){other.classList.toggle('selected',other===button);other.setAttribute('aria-pressed',String(other===button));}
 updateMenu();
});
$('mode').addEventListener('change',()=>{mode=MODE_RULES[$('mode').value]?$('mode').value:'normal';if(MODE_RULES[mode].forcedCharacter)character=MODE_RULES[mode].forcedCharacter;world.reset(character,mode);actorMotion.action='';updateMenu();});
$('sound').addEventListener('click',()=>{soundEnabled=!soundEnabled;$('sound').setAttribute('aria-pressed',String(soundEnabled));$('sound').setAttribute('aria-label',soundEnabled?'关闭音效':'开启音效');if(soundEnabled){initAudio();tone(600);}});
$('help').addEventListener('click',()=>{lastFocus=document.activeElement;helpPaused=uiState==='playing';if(helpPaused)world.pause();$('help-modal').classList.remove('hidden');$('close-help').focus();});
function closeHelp(){$('help-modal').classList.add('hidden');if(helpPaused)world.resume();lastFocus?.focus();}
$('close-help').addEventListener('click',closeHelp);
document.addEventListener('keydown',e=>{
 const modal=document.querySelector('.modal:not(.hidden)');
 if(e.code==='Tab'&&modal){const buttons=[...modal.querySelectorAll('button:not(:disabled)')];if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===buttons.at(-1)){e.preventDefault();buttons[0]?.focus();}}
 if(!$('help-modal').classList.contains('hidden')){if(e.code==='Escape')closeHelp();return;}
 if(e.code==='Escape'||e.code==='KeyP'){if(['playing','paused'].includes(uiState)&&!e.repeat){e.preventDefault();togglePause();}return;}
 if(e.code==='Enter'&&['menu','over'].includes(uiState)&&!e.repeat&&(document.activeElement===canvas||document.activeElement===document.body)){e.preventDefault();start();return;}
 if(uiState!=='playing'||e.repeat)return;
 if(e.code==='Space'&&(document.activeElement===canvas||document.activeElement===document.body)){e.preventDefault();if(world.burst>0)world.mashFever();else shoot(aim);}
 if(e.code==='KeyE'){e.preventDefault();world.mashFever();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&uiState==='playing')togglePause();});
window.addEventListener('blur',()=>{if(uiState==='playing')togglePause();});
function frameList(group,token){const key=group+':'+token;if(!sequences[key])sequences[key]=Object.keys(SPRITES[group].frames).filter(n=>n.includes(token)).sort((a,b)=>(parseInt(a.match(/\d+$/)?.[0])||0)-(parseInt(b.match(/\d+$/)?.[0])||0));return sequences[key];}
function drawSprite(group,name,x,y,height,opt={}){
 const f=SPRITES[group]?.frames[name],img=sheets[group];if(!f||!img)return;
 const width=height*f.w/f.h;ctx.save();ctx.translate(x,y);if(opt.angle)ctx.rotate(opt.angle);if(opt.alpha!==undefined)ctx.globalAlpha*=opt.alpha;
 ctx.drawImage(img,f.x,f.y,f.w,f.h,opt.left?0:-width/2,opt.bottom?-height:-height/2,width,height);ctx.restore();
}
function drawNative(group,name,x,y,sx=1,sy=sx,alpha=1){
 const f=SPRITES[group]?.frames[name],img=sheets[group];if(!f||!img)return;
 const r=nativeRect(f,x,y,sx,sy);ctx.save();ctx.globalAlpha*=alpha;
 ctx.drawImage(img,f.x,f.y,f.w,f.h,r.x,r.y,r.width,r.height);ctx.restore();
}
function nativeClip(group,action,elapsed){
 const clip=SPRITES[group]?.animations?.[action];
 return clip?animationFrame(clip,elapsed):null;
}
function ellipse(x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
function drawEnvironment(cam){
 const z=world.zoom,W=640/z,g=world.ground,top=-g*(1-z)/z;
 ctx.fillStyle='#95eff8';ctx.fillRect(0,top,W,world.height-top+250);
 for(let i=-1;i<W/640+2;i++)drawNative('town','背景（雲2）',i*640-cam%640,g-1250);
 if(mode==='smile'){
  const scenery=SPRITES.smile.scenery,period=scenery.period;
  for(let tile=Math.floor(cam/period)-1;tile<=Math.floor((cam+W)/period)+1;tile++)for(const tree of scenery.trees){const x=tile*period+tree.x-cam;if(x>-650&&x<W+650)drawNative('smile',tree.name,x,g-tree.y,tree.sx,tree.sy);}
 }else{
 // Stage1: house center Y400, wall center Y774.51, floor center Y-95.
 // Every layer and actor shares the same world units and camera transform.
 for(let i=-1;i<W/270+2;i++)drawNative('town','背景（防壁）',i*270-cam%270,g-774.5103,.86,1);
 for(let i=-1;i<W/808+2;i++)drawNative('town','背景（民家）',i*808-cam%808,g-400);
 }
 // Original stage tiles overlap slightly; shared fractional edges otherwise leak sky.
 const tile=806;
 for(let i=-1;i<W/tile+2;i++)drawNative('town','背景（地面）',i*tile-cam%tile,g+95,1.2663055658,1);
}
function drawTitan(t,cam){
 if(t.x-cam < -500||t.x-cam>world.viewWidth+500)return;
 if(t.cleanable){
  drawNative('smile',t.alive?'スマイル1':'スマイル2',t.x-cam,world.ground-t.rootHeight,t.scale);
  if(!t.alive&&t.death<.5)drawNative('smile',nativeClip('smile','damage',t.death),t.x-cam,world.ground-t.weakHeight,t.scale);
  return;
 }
 if(t.hazard){const action=t.type==='mutant'?'enemyFly':'armorDash',y=world.ground-t.rootHeight;drawNative(t.type,nativeClip(t.type,action+'Effect',t.age),t.x-cam,y,t.scale);drawNative(t.type,nativeClip(t.type,action,t.age),t.x-cam,y,t.scale);return;}
 const action=!t.alive?'down':t.attacking?'attack':'walk';
 const frame=nativeClip(t.type,action,!t.alive?t.death:t.attacking?t.attackTime:t.age+t.phase);
 const alpha=t.alive?1:clamp(1-Math.max(0,t.death-.5)/.8,0,1);
 ellipse(t.x-cam,world.ground-49,t.halfWidth*.8,8,'#302b2928');
 drawNative(t.type,frame,t.x-cam,world.ground-t.rootHeight,t.scale,t.scale,alpha);
}
function drawHero(x,y,menuMode=false){
 const group=mode==='smile'?'clean-levi':character;
 const p=world.player,intro=!menuMode&&world.skill&&world.skill.phase!=='active';
 const action=menuMode?'dash':intro?(world.skill.phase==='charging'&&character!=='eren'?'tame':'wireMove'):heroAction(p,world.hook,world.burst>0),clock=menuMode?sceneTime:world.time;
 if(actorMotion.action!==action||actorMotion.character!==character){actorMotion={action,character,started:clock};}
 const key=nativeClip(group,action,!menuMode&&world.skill?world.skill.elapsed:clock-actorMotion.started)||nativeClip(group,'glide',clock);
 if(intro&&world.skill.phase==='charging')drawNative(character,nativeClip(character,'change',world.skill.elapsed),x+(character==='eren'?0:-50),y+(character==='eren'?0:30),2);
 if(!menuMode&&p.grounded&&action==='dash')drawNative('effects',nativeClip('effects','dashEffect',world.time),x-69.5319,y+58.7027);
 if(!menuMode&&(world.hook?.phase==='attached'||world.burst>0))drawNative('effects',nativeClip('effects','gass',world.time),x-58.7032,y+18.8076);
 const alpha=!menuMode&&world.invulnerable>0&&Math.floor(sceneTime*13)%2?.35:1;
 const size=!menuMode&&world.skill?.phase==='active'&&character==='eren'?1.8:1;
 drawNative(group,key,x,y,size,size,alpha);
 if(!menuMode&&world.skill?.phase==='active'&&character==='eren'){
  drawNative('eren',nativeClip('eren','attackWave',world.skill.elapsed),x-87,y-120,2);
  drawNative('eren',nativeClip('eren','wave',world.skill.elapsed),x-130,y+260,2);
 }
 if(!menuMode&&p.slash>0){ctx.save();ctx.strokeStyle='#fff7d7';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x+20,y,80,-1.3,1.5);ctx.stroke();ctx.restore();}
}
function drawRope(h,cam){
 const p=world.player;ctx.strokeStyle='#262d2b';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(p.x-cam-12,p.y+10);ctx.lineTo(h.tipX-cam,h.tipY);ctx.stroke();
 drawSprite('effects','フック',h.tipX-cam,h.tipY,12);
}
function handleEvents(){
 for(const e of world.events.splice(0)){
  if(e.type==='warning')tone(900,.15,700,.05,'triangle');
  if(e.type==='hook')tone(2200,.1,520,.025,'triangle');
  if(e.type==='hurt'){tone(130,.25,45,.08,'triangle');flash=.3;}
  if(e.type==='burst'){tone(180,.5,900,.09,'triangle');trail.length=0;}
  if(e.type==='blade')tone(1900,.18,450,.04,'triangle');
  if(e.type==='enemy-attack')tone(130,.12,80,.03,'triangle');
  if(e.type==='kill'){
   const opened=addKill(progress);persistProgress();saveBest();updateMenu();
   if(opened.length)toast('新战友已解锁：'+opened.map(c=>c.name).join('、'),4);
   tone(1100,.17,100,.023,'sawtooth');popups.push({x:e.x,y:e.y-30,life:1,text:'+'+(e.points||1)});
   if(!reducedMotion)for(let i=0;i<16;i++)particles.push({x:e.x,y:e.y,vx:(Math.random()-.5)*300,vy:(Math.random()-.5)*230,life:.5});
  }
  if(e.type==='over'||e.type==='complete')showResult();
 }
}
function render(dt){
 const rect=canvas.getBoundingClientRect();
 if(uiState==='menu'){const s=Math.max(canvas.width/640,canvas.height/960);ctx.setTransform(s,0,0,s,(canvas.width-640*s)/2,(canvas.height-960*s)/2);}
 else ctx.setTransform(canvas.width/640,0,0,canvas.height/960,0,0);
 ctx.fillStyle='#bdac86';ctx.fillRect(0,0,640,960);
 const z=world.zoom,cam=uiState==='menu'?sceneTime*40:world.camera;
 ctx.save();ctx.translate(0,world.ground*(1-z));ctx.scale(z,z);drawEnvironment(cam);
 if(uiState==='menu'){drawHero(410,world.ground-110,true);}
 else{
  for(const t of world.titans)drawTitan(t,cam);
  for(const b of world.projectiles)drawNative('levi',nativeClip('levi','flySword',b.age),b.x-cam,b.y);
  const p=world.player;
  if(world.status==='playing'&&!reducedMotion){trail.push({x:p.x,y:p.y});if(trail.length>9)trail.shift();}
  if(world.burst>0&&!reducedMotion)for(let i=0;i<trail.length;i++){ctx.globalAlpha=i/trail.length*.15;drawHero(trail[i].x-cam,trail[i].y);}ctx.globalAlpha=1;
  for(const h of world.returningHooks)drawRope(h,cam);if(world.hook)drawRope(world.hook,cam);drawHero(p.x-cam,p.y);
  for(let i=particles.length-1;i>=0;i--){const a=particles[i];if(world.status==='playing'){a.life-=dt;a.x+=a.vx*dt;a.y+=a.vy*dt;a.vy+=220*dt;}if(a.life<=0){particles.splice(i,1);continue;}ellipse(a.x-cam,a.y,2,1,'#fff0c9');}
  for(let i=popups.length-1;i>=0;i--){const a=popups[i];if(world.status==='playing'){a.life-=dt;a.y-=dt*35;}if(a.life<=0){popups.splice(i,1);continue;}ctx.globalAlpha=Math.min(1,a.life*2);ctx.textAlign='center';ctx.font='bold 26px system-ui';ctx.lineWidth=3;ctx.strokeStyle='#514f32';ctx.strokeText(a.text,a.x-cam,a.y);ctx.fillStyle='#fff6c3';ctx.fillText(a.text,a.x-cam,a.y);ctx.globalAlpha=1;}
 }
 ctx.restore();
 if(flash>0){if(world.status==='playing')flash=Math.max(0,flash-dt);ctx.fillStyle='rgba(170,31,15,'+flash*.55+')';ctx.fillRect(0,0,640,960);}
}
function tick(now){
 const dt=Math.min(.05,(now-(lastTime||now))/1000);lastTime=now;
 if(world.status==='playing'||uiState==='menu')sceneTime+=dt;
 if(assetsReady&&uiState==='playing'){world.update(dt);handleEvents();updateHud();}
 if(assetsReady)render(dt);
 if(toastUntil&&now>toastUntil){$('toast').classList.add('hidden');toastUntil=0;}
 requestAnimationFrame(tick);
}
function hudImage(name){
 const f=SPRITES.hud.frames[name],c=document.createElement('canvas');c.width=f.w;c.height=f.h;c.getContext('2d').drawImage(sheets.hud,f.x,f.y,f.w,f.h,0,0,f.w,f.h);return c.toDataURL();
}
async function loadAssets(){
 if(!window.SPRITES)throw new Error('素材索引没有加载，请刷新重试。');
 await Promise.all(Object.entries(SPRITES).map(([name,atlas])=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{sheets[name]=img;resolve();};img.onerror=()=>reject(new Error('部分素材加载失败，请刷新重试。'));img.src=atlas.url+(atlas.url.includes('?')?'&':'?')+'v=6';})));
 for(const [id,name]of [['hearts','ライフ'],['stars','星']]){const src=hudImage(name);for(let i=0;i<5;i++){const img=new Image();img.src=src;img.alt='';$(id).append(img);}}
 assetsReady=true;updateMenu();previousHud='';updateHud();
}
world.reset(character,mode);setState('menu');resize();$('best').textContent=best();
loadAssets().catch(e=>{$('start').textContent='装备加载失败';$('load-error').textContent=e.message;$('load-error').classList.remove('hidden');});
requestAnimationFrame(tick);
if('serviceWorker'in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=6').catch(()=>{}));
})();


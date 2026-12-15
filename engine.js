/* Recovered ordinary-mode rules: warning 2.5s, gravity450, hook1600,
 * return2000, pow800/450, original Unity fixed timestep .02. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function segmentDistance(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy,t=d?clamp(((px-ax)*dx+(py-ay)*dy)/d,0,1):0;return Math.hypot(px-ax-dx*t,py-ay-dy*t);}
const TYPES=['titan-b','titan','colossal'], WARNING_SECONDS=2.5;
const MODE_RULES={
 normal:{id:0,name:'普通模式',lives:5,stars:true,group:1,description:'5 点生命。听完阿尔敏的播报，迎击下一只巨人。'},
 hard:{id:1,name:'困难模式',lives:3,stars:true,group:1,description:'3 点生命。奇行种与铠之巨人加入战场，超大型巨人计 3 份战果。'},
 expert:{id:2,name:'极限模式',lives:1,stars:true,group:1,description:'仅 1 点生命。保留困难模式的敌人组合，每一次突进都必须精准。'},
 smile:{id:4,name:'利威尔清扫',lives:1,stars:false,group:5,forcedCharacter:'levi',goal:100,description:'兵长专属。换上扫除装束，擦净巨人的脸；清理 100 个目标后过关。'},
 musou:{id:6,name:'兵长无双',lives:5,stars:false,group:5,forcedCharacter:'levi',description:'兵长专属。每组 5 只巨人密集登场，不积累无双星，靠连续斩击突破重围。'}
};
// Prefab sprite scales, root elevations and WeakPoint transforms from the APK.
const TITAN_SPECS={
 'titan-b':{scale:1.7,h:418.2,rootHeight:40,weakX:-23.30078125,weakHeight:288.66204834,weakRadius:62.53,halfWidth:117.3},
 titan:{scale:3,h:792,rootHeight:30,weakX:-10.00036621,weakHeight:704.58636475,weakRadius:55,halfWidth:159},
 colossal:{scale:3.1,h:1224.5,rootHeight:15,weakX:-112.3215332,weakHeight:1129.59594727,weakRadius:60,halfWidth:182.9},
 mutant:{scale:1.5,h:163.5,rootHeight:630,weakX:0,weakHeight:630,weakRadius:0,halfWidth:168,hazard:true,acceleration:900},
 armor:{scale:2,h:504,rootHeight:300,weakX:0,weakHeight:300,weakRadius:0,halfWidth:288,hazard:true,acceleration:550},
 'smile-0':{scale:1.7,h:442,rootHeight:40,weakX:-.4158,weakHeight:452.6946,weakRadius:47.78,halfWidth:117.3,cleanable:true},
 'smile-1':{scale:3.2,h:832,rootHeight:30,weakX:-1.5304,weakHeight:809.8796,weakRadius:81.6,halfWidth:220.8,cleanable:true},
 'smile-2':{scale:4.5,h:1170,rootHeight:15,weakX:-17.2273,weakHeight:1117.8954,weakRadius:129.2,halfWidth:310.5,cleanable:true}
};
const ATTACKS={
 'titan-b':{areaX:137.9799,areaHeight:207.1188,areaRadius:152.7,x:132.6584,height:229.5192,w:150,h:340,frames:13},
 titan:{areaX:306.2731,areaHeight:487.5023,areaRadius:250,x:215.4532,height:527.6044,w:200,h:600,frames:13},
 colossal:{areaX:381.412,areaHeight:844.8899,areaRadius:420,x:205.1383,height:796.3826,w:400,h:1000,frames:17}
};
const SKILLS={
 eren:{duration:3,speed:1100,height:290,charge:4/30,offsetX:131.6775,offsetY:116.058},
 mikasa:{duration:3,speed:1100,height:435,charge:10/30,offsetX:17.1537,offsetY:0},
 levi:{duration:5,speed:2200,height:435,charge:29/30,offsetX:17.1537,offsetY:0}
};
const FEVER_GIANT={scale:1.7,h:448.8,rootHeight:40,weakX:-16.146,weakHeight:424.3425,weakRadius:40,halfWidth:90.1};
function circleRect(x,y,r,rx,ry,w,h){return Math.hypot(x-clamp(x,rx-w/2,rx+w/2),y-clamp(y,ry-h/2,ry+h/2))<r;}
class World {
 constructor(width=640,height=960,seed=Date.now()){this.width=width;this.height=height;this.seed=seed>>>0;this.reset('levi');}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 get ground(){return this.height-45;}
 get zoom(){return Math.max(.5,1.3-(this.ground-this.player.y)/1000);}
 get viewWidth(){return this.width/this.zoom;}
 reset(character=this.character||'levi',mode=this.mode||'normal'){
  this.mode=MODE_RULES[mode]?mode:'normal';this.rules=MODE_RULES[this.mode];
  this.character=this.rules.forcedCharacter||character;this.status='ready';this.time=0;this.camera=0;
  this.score=0;this.kills=0;this.energy=0;this.burst=0;this.maxHearts=this.rules.lives;this.hearts=this.maxHearts;
  this.invulnerable=0;this.hitstop=0;this.accumulator=0;this.hook=null;this.returningHooks=[];
  this.events=[];this.titans=[];this.spawnQueue=[];this.queueTime=0;this.projectiles=[];this.skill=null;this.nextId=1;this.encounters=0;this.encounter={phase:'idle',timer:0,type:null};
  this.player={x:100,y:this.ground-110,vx:100,vy:0,slash:0,damaged:0,grounded:false};
 }
 resize(width,height){const dy=height-this.height;this.width=width;this.height=height;this.player.y+=dy;for(const h of [this.hook,...this.returningHooks].filter(Boolean)){h.y+=dy;h.tipY+=dy;}}
 start(character,mode){this.reset(character,mode);this.status='playing';this.beginWarning();}
 pause(){if(this.status==='playing')this.status='paused';}
 resume(){if(this.status==='paused')this.status='playing';}
 beginWarning(){
  let type;
  if(this.mode==='smile')type='smile-'+(Math.floor(this.random()*100)%3);
  else if(this.mode==='hard'||this.mode==='expert'){
   const roll=Math.floor(this.random()*100);type=roll<10?'armor':roll<20?'mutant':roll<40?'colossal':roll<70?'titan':'titan-b';
  }else type=this.encounters===0&&this.mode==='normal'?'titan-b':TYPES[Math.floor(this.random()*100)%3];
  this.encounter={phase:'warning',timer:WARNING_SECONDS,type};this.events.push({type:'warning',enemy:type});
 }
 spawnTitan(type=this.encounter.type,x=this.camera+this.viewWidth+80){
  const t={id:this.nextId++,type,x,...TITAN_SPECS[type],speed:200,phase:this.random()*7,alive:true,death:0,age:0,fever:false,attacking:false,attackTime:0,inAttackArea:false};
  if(t.hazard){t.speed=0;if(type==='mutant'){t.rootHeight=this.ground-this.player.y;t.weakHeight=t.rootHeight;}}
  if(t.cleanable)t.speed=0;
  this.titans.push(t);return t;
 }
 spawnWave(type){
  const count=this.mode==='smile'&&Math.floor(this.random()*3)===1?50:this.rules.group;
  let x=this.camera+this.viewWidth+80;this.spawnTitan(type,x);
  for(let i=1;i<count;i++){x+=50+Math.floor(this.random()*150);this.spawnQueue.push({type,x});}
  this.queueTime=.05;
 }
 neck(t){return {x:t.x+t.weakX,y:this.ground-t.weakHeight};}
 grapple(x,y){
  const p=this.player;
  if(this.status!=='playing'||this.burst>0||p.slash>0||p.damaged>0||this.hitstop>0)return false;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<=p.x||y>=this.ground||x>this.camera+this.viewWidth+1)return false;
  const onWall=y>=this.ground-1147.51&&y<=this.ground-30;
  const onTitan=this.titans.some(t=>t.alive&&Math.abs(x-t.x)<t.halfWidth&&(t.hazard?Math.abs(y-(this.ground-t.rootHeight))<t.h/2:y>=this.ground-t.rootHeight-t.h&&y<this.ground));
  if(!onWall&&!onTitan){this.events.push({type:'miss',x,y});return false;}
  if(this.hook)this.returningHooks.push({...this.hook,phase:'returning'});
  p.vx*=.5;p.vy*=.5;
  // A fixed shot point; no automatic nape targeting or tracking.
  this.hook={x,y,tipX:p.x,tipY:p.y,phase:'flying'};this.events.push({type:'hook',x,y});return true;
 }
 release(){/* Original touch-began controls: lifting a finger does not detach. */}
 retract(){if(this.hook)this.returningHooks.push({...this.hook,phase:'returning'});this.hook=null;}
 startFever(){
  if(!this.rules.stars)return false;
  this.energy=0;this.burst=SKILLS[this.character].duration;this.hook=null;this.returningHooks=[];
  this.encounter={phase:'fever',timer:0,type:null};this.spawnQueue=[];this.titans=this.titans.filter(t=>!t.alive);
  this.skill={phase:'rising',elapsed:0,bladeFired:false};this.player.vx=this.player.vy=0;this.player.slash=0;this.player.grounded=false;
  this.events.push({type:'burst'});
 }
 activateFever(){
  this.skill.phase='active';this.skill.elapsed=0;this.player.x+=100;
  for(let i=0;i<(this.character==='levi'?50:25);i++){const t=this.spawnTitan('titan',this.player.x+800+i*350);Object.assign(t,FEVER_GIANT);t.fever=true;}
 }
 mashFever(){if(this.status!=='playing'||this.burst<=0)return false;this.burst=Math.min(this.character==='levi'?5:3,this.burst+1/12);return true;}
 kill(t){
  if(!t.alive||t.hazard||this.status!=='playing')return;
  const points=(this.mode==='hard'||this.mode==='expert')&&t.type==='colossal'?3:1;
  const fever=this.burst>0;t.alive=false;t.death=0;this.score+=points;this.kills++;this.events.push({type:'kill',...this.neck(t),points,cleaned:!!t.cleanable});
  if(this.rules.goal&&this.kills>=this.rules.goal){this.status='complete';this.spawnQueue=[];this.events.push({type:'complete'});return;}
  if(fever)return;
  if(this.rules.stars)this.energy++;
  this.player.slash=16/30;this.hitstop=.09;this.player.vx*=.5;this.player.vy*=.5;this.retract();
  // HitAttackRivay adds forward velocity after an ordinary nape hit.
  if(this.mode==='smile'&&this.player.vx<1000){this.player.vx+=300;this.player.vy-=100;}
  else if(this.character==='levi'&&this.player.vx<1000)this.player.vx+=3000;
  if(!this.spawnQueue.length&&!this.titans.some(t=>t.alive))this.encounter={phase:'recovery',timer:.65,type:null};
  if(this.energy===5&&this.rules.stars)this.startFever();
 }
 hurt(){
  if(this.status!=='playing'||this.invulnerable>0||this.burst>0)return false;
  this.hearts--;this.invulnerable=1;this.player.damaged=.4;this.player.vy+=200;this.retract();
  this.events.push({type:'hurt',x:this.player.x,y:this.player.y});
  if(!this.hearts){this.status='over';this.events.push({type:'over'});}return true;
 }
 update(dt){
  if(this.status!=='playing'||!Number.isFinite(dt)||dt<=0)return;
  this.accumulator+=Math.min(.1,dt);
  while(this.accumulator+1e-9>=.02&&this.status==='playing'){this.accumulator=Math.max(0,this.accumulator-.02);this.step(.02);}
 }
 step(dt){
  if(this.hitstop>0){this.hitstop=Math.max(0,this.hitstop-dt);return;}
  this.time+=dt;const p=this.player,previous={x:p.x,y:p.y};this.invulnerable=Math.max(0,this.invulnerable-dt);
  p.slash=Math.max(0,p.slash-dt);p.damaged=Math.max(0,p.damaged-dt);const wasFever=this.burst>0;
  if(wasFever){
   const skill=SKILLS[this.character];this.skill.elapsed+=dt;p.vy=0;
   if(this.skill.phase==='rising'){
    p.vx=0;const target=this.ground-skill.height;p.y+=clamp(target-p.y,-550*dt,550*dt);
    if(Math.abs(p.y-target)<.01){this.skill.phase='charging';this.skill.elapsed=0;}
   }else if(this.skill.phase==='charging'){
    p.vx=0;
    if(this.character==='levi'&&!this.skill.bladeFired&&this.skill.elapsed>=7/30){
     this.skill.bladeFired=true;this.projectiles.push({age:0,localX:0,x:p.x+124.918,y:p.y-2.633});this.events.push({type:'blade'});
    }
    if(this.skill.elapsed>=skill.charge)this.activateFever();
   }else{this.burst=Math.max(0,this.burst-dt);p.vx=skill.speed;}
  }
  else{
   const h=this.hook;
   if(h){const dx=h.x-h.tipX,dy=h.y-h.tipY,d=Math.hypot(dx,dy),step=1600*dt;
    if(d<=step){h.tipX=h.x;h.tipY=h.y;h.phase='attached';}else{h.tipX+=dx/d*step;h.tipY+=dy/d*step;}
    if(h.x<p.x||(h.phase==='attached'&&Math.hypot(h.x-p.x,h.y-p.y)<20))this.retract();
   }
   if(this.hook?.phase==='attached'){const k=(this.character==='levi'&&this.mode!=='smile'?800:450)*.02;p.vx+=(this.hook.x-p.x)*k*dt;p.vy+=(this.hook.y-p.y)*k*dt;}
   else{p.vy+=450*dt;p.vx=clamp(p.vx+(p.grounded?50:0),100,p.grounded?450:1000);p.vy=clamp(p.vy,-1000,800);}
   const drag=1/(1+.01*dt);p.vx*=drag;p.vy*=drag;
  }
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.grounded=false;
  // Stage1 floor top is world Y49; sphere radius50 and centerY-.5.
  // Contact must remain stable so dash does not flicker into glide each frame.
  if(!wasFever&&p.y>=this.ground-99.5&&p.vy>=0){p.y=this.ground-99.5;p.vy=0;p.grounded=true;}
  for(const h of this.returningHooks){const dx=p.x-h.tipX,dy=p.y-h.tipY,d=Math.hypot(dx,dy),step=2000*dt;if(d<=step)h.done=true;else{h.tipX+=dx/d*step;h.tipY+=dy/d*step;}}
  this.returningHooks=this.returningHooks.filter(h=>!h.done).slice(-2);
  if(this.spawnQueue.length){this.queueTime-=dt;while(this.queueTime<=1e-8&&this.spawnQueue.length){const next=this.spawnQueue.shift();this.spawnTitan(next.type,next.x);this.queueTime+=.05;}}
  for(const t of this.titans){
   if(!t.alive){t.death+=dt;continue;}
   const oldX=t.x;t.age+=dt;
   if(t.hazard){
    t.speed-=t.acceleration*dt;t.x+=t.speed*dt;
    if(!wasFever){
     const cy=this.ground-t.rootHeight;
     const hit=t.type==='mutant'?segmentDistance(t.x-135.1743,cy-13.6301,previous.x+t.x-oldX,previous.y,p.x,p.y)<100:circleRect(p.x,p.y,50,t.x-12.3835,cy+6.8352,650,250);
     if(hit)this.hurt();
    }
    continue;
   }
   if(t.cleanable){const n=this.neck(t);if(segmentDistance(n.x,n.y,previous.x,previous.y,p.x,p.y)<t.weakRadius+50)this.kill(t);continue;}
   if(t.attacking){t.attackTime+=dt;if(t.attackTime>=ATTACKS[t.type].frames/30){t.attacking=false;t.attackTime=0;}}
   if(!t.attacking)t.x+=t.speed*dt;
   const n=this.neck(t);
   if(wasFever&&this.skill.phase==='active'){
    const s=SKILLS[this.character],cy=p.y-s.offsetY;
    const d=segmentDistance(n.x,n.y,previous.x+s.offsetX-80.65+t.x-oldX,cy,p.x+s.offsetX+80.65,cy);
    if(d<t.weakRadius+30){this.kill(t);continue;}
   }else if(!wasFever){
    const d=segmentDistance(n.x,n.y,previous.x+t.x-oldX,previous.y,p.x,p.y);
    if(d<t.weakRadius+50){this.kill(t);continue;}
    const a=ATTACKS[t.type],inside=Math.hypot(p.x-t.x-a.areaX,p.y-(this.ground-a.areaHeight))<a.areaRadius+50;
    if(inside&&!t.inAttackArea&&!t.attacking){t.attacking=true;t.attackTime=0;this.events.push({type:'enemy-attack',id:t.id});}
    t.inAttackArea=inside;
    if(t.attacking&&t.attackTime>=7/30&&t.attackTime<11/30&&circleRect(p.x,p.y,50,t.x+a.x,this.ground-a.height,a.w,a.h))this.hurt();
   }
  }
  for(const blade of this.projectiles){
   const oldX=blade.x;blade.age+=dt;blade.localX+=1500*dt;blade.x=p.x+124.918+blade.localX;blade.y=p.y-2.633;
   for(const t of this.titans)if(t.alive){const n=this.neck(t);if(segmentDistance(n.x,n.y,oldX,blade.y,blade.x,blade.y)<t.weakRadius+30)this.kill(t);}
  }
  this.projectiles=this.projectiles.filter(b=>b.localX<1000);
  const target=Math.max(0,p.x-140/this.zoom),cs=Math.max(900,p.vx>1000?p.vx-10:900)*dt;
  this.camera+=clamp(target-this.camera,-cs,cs);
  if(wasFever&&this.burst===0){this.titans=this.titans.filter(t=>!t.alive);this.skill=null;this.projectiles=[];this.beginWarning();}
  else if(!wasFever)this.updateEncounter(dt);
  this.titans=this.titans.filter(t=>t.alive||(t.cleanable?t.x+t.halfWidth>=this.camera-50:t.death<1.3));
 }
 updateEncounter(dt){
  const e=this.encounter;
  if(e.phase==='warning'||e.phase==='recovery'){
   e.timer=Math.max(0,e.timer-dt);if(e.timer>1e-8)return;
   if(e.phase==='warning'){this.spawnWave(e.type);this.encounters++;this.encounter={phase:'active',timer:0,type:e.type};this.events.push({type:'enemy-enter',enemy:e.type});}
   else this.beginWarning();
  }else if(e.phase==='active'){
   for(const t of this.titans)if(t.alive&&(t.x+t.halfWidth<this.camera-50||(!t.cleanable&&t.age>7&&t.x-this.player.x>this.viewWidth+350))){t.alive=false;t.death=1.3;}
   if(!this.spawnQueue.length&&!this.titans.some(t=>t.alive))this.encounter={phase:'recovery',timer:.65,type:null};
  }
 }
}
const api={World,segmentDistance,clamp,WARNING_SECONDS,TYPES,TITAN_SPECS,ATTACKS,SKILLS,MODE_RULES};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GameCore=api;
})(typeof window!=='undefined'?window:globalThis);


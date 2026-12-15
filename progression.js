/* Website progression adapts the original mission/rank unlocks. */
(function(root){
 'use strict';
 const CHARACTERS=[
  {id:'eren',name:'艾伦',english:'EREN',threshold:0,skill:'巨人化 · 拳击',description:'集齐五星，化身巨人。以怒涛般的拳击，撕开绝望的包围。',duration:3,speed:1100},
  {id:'mikasa',name:'三笠',english:'MIKASA',threshold:100,skill:'连续斩击',description:'集齐五星，跃起蓄力。连斩后颈，为身后的战友开路。',duration:3,speed:1100},
  {id:'levi',name:'利威尔',english:'LEVI',threshold:500,skill:'飞刃 · 回旋斩',description:'飞刃先行，回旋斩随后。更强牵引、更快突进，贯穿巨人的防线。',duration:5,speed:2200}
 ];
 const clean=n=>Number.isSafeInteger(Number(n))&&Number(n)>=0?Number(n):0;
 function initialProgress(raw,bests={}){
  if(raw&&raw.version===1)return {version:1,total:clean(raw.total)};
  return {version:1,total:Object.values(bests).reduce((sum,n)=>sum+clean(n),0)};
 }
 function unlocked(progress,id){return progress.total>=(CHARACTERS.find(c=>c.id===id)?.threshold??Infinity);}
 function addKill(progress){const before=progress.total;progress.total=Math.min(Number.MAX_SAFE_INTEGER,before+1);return CHARACTERS.filter(c=>c.threshold>before&&c.threshold<=progress.total);}
 const api={CHARACTERS,initialProgress,unlocked,addKill};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GameProgress=api;
})(typeof window!=='undefined'?window:globalThis);

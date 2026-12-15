/* Preserve tk2d world dimensions, pivots and authored animation frame holds. */
(function(root){
 'use strict';
 function nativeRect(frame,x,y,sx=1,sy=sx){
  const n=frame.native;
  return {x:x+n.offsetX*sx,y:y+n.offsetY*sy,width:n.width*sx,height:n.height*sy};
 }
 function animationFrame(clip,elapsed){
  const index=Math.max(0,Math.floor((elapsed+1e-8)*clip.fps));
  let frame=index;
  if(clip.wrapMode===2)frame=Math.min(index,clip.frames.length-1);
  else if(clip.wrapMode===1&&index>=clip.frames.length){
   const start=clip.loopStart||0;frame=start+(index-start)%(clip.frames.length-start);
  }else frame=index%clip.frames.length;
  return clip.frames[frame];
 }
 function heroAction(player,hook,fever){
  if(fever)return 'specialAttack';
  if(player.damaged>0)return 'damage';
  if(player.slash>0)return 'Attack';
  if(player.grounded)return 'dash';
  return hook?.phase==='attached'?'wireMove':'glide';
 }
 const api={nativeRect,animationFrame,heroAction};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NativeArt=api;
})(typeof window!=='undefined'?window:globalThis);

// The source viewer changes objects every 3.8 seconds and advances the clock
// at 820 simulated ticks per wall second. Keep one full pass for inspection.
export const duration=3116;
export const rate=.82;
export const names=['Tetra','Halo','Chip','Amanita','Arcade','Baton','Hi-Five','Marker','Puff','Dice','Hoops','Axle'];
export function palm(hand){
  const point=Array.from(hand.com.slice(6,9),v=>v*1000);
  return {body:2,point,direction:[.75,-.6,-Math.sqrt(.0775)],side:1};
}
function capture(hand){
  return {pos:hand.pos.slice(),rot:hand.rot.slice(),ctrl:hand.ctrl.slice(),
    omega:hand.v.at(-2),time:hand.clock[0],index:hand.index};
}
export function simulation(files){
  const {Hand,mj,assets}=files;
  let hand,tick=0,events,before,after,pushes=new Map();
  files.observe((op,...args)=>{if(events)events.push({op,args})});
  function reset(index,clear=true){
    hand?.dispose();
    if(clear)pushes.clear();
    tick=0;events=[];
    hand=new Hand(mj,assets,index);
    before=after=capture(hand);
    return frame();
  }
  function frame(){
    return {before,after,events,tick,pushes:pushes.size,parts:hand.parts.length};
  }
  function seek(goal){
    if(!Number.isInteger(goal)||goal<0||goal>duration)throw Error('Invalid CARD time');
    if(goal<tick)reset(hand.index,false);
    if(goal===tick)return frame();
    events=null;
    while(tick<goal){
      const last=tick===goal-1;
      if(last){
        before=capture(hand);
        events=[];
      }
      const hit=pushes.get(tick);
      if(hit)hand.push(hit);
      hand.advance(1);
      tick++;
    }
    after=capture(hand);
    return frame();
  }
  function push(hit=palm(hand)){
    if(tick>=duration)return frame();
    pushes.set(tick,hit);
    return seek(tick+1);
  }
  function close(){
    hand?.dispose();
    hand=null;
    files.observe(()=>{});
  }
  return {reset,seek,push,frame,close,get hand(){return hand}};
}

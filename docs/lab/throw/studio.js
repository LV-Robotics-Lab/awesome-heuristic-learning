import {createScene} from './scene.js';

export function studio(view){
  const canvas=document.createElement('canvas');
  canvas.className='robot-view';
  canvas.style.touchAction='none';
  view.prepend(canvas);
  const listeners=new AbortController(),points=new Map();
  let stage,auto=true,disposed=false,current=null,frame=0;
  function render(){
    frame=0;
    if(!stage||disposed||!current)return;
    stage.render();
    if(stage.moving)again();
  }
  function again(){if(!frame&&!disposed)frame=requestAnimationFrame(render)}
  function pose({shot}){
    if(shot.path&&!shot.swing)auto=true;
    current=shot;
    stage.setFrame(shot.frame);
    if(shot.path){
      stage.setPath(shot.path,true);
      if(auto)stage.setCamera('main',0);
    }
    if(auto&&shot.swing!=null){
      const dt=shot.frame.t-shot.swing;
      // Use the original tracking camera from the moment a red swing starts.
      // Nothing here peeks at the release time or a future ball position.
      const time=Math.min(0,4.5*dt-1.35)+Math.max(0,dt-.30);
      stage.lesson(time,shot.frame.bodies.white.p,shot.frame.bodies.red.p);
    }
    if(frame)cancelAnimationFrame(frame);
    // Draw in the same turn as the corresponding visit and sensor values.
    render();
  }
  function home(){auto=false;stage?.setCamera('main',300);again()}
  function listen(type,f){canvas.addEventListener(type,f,{signal:listeners.signal,passive:false})}
  const separation=()=>{
    const [a,b]=points.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  listen('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,e);
  });
  listen('lostpointercapture',e=>points.delete(e.pointerId));
  listen('pointermove',e=>{
    if(!stage||!points.has(e.pointerId))return;
    const old=points.get(e.pointerId);
    const gap=points.size===2&&separation();
    points.set(e.pointerId,e);
    auto=false;
    if(gap>0)stage.zoom(separation()/gap);
    else if(points.size===1)stage.orbit(e.x-old.x,e.y-old.y);
    again();
  });
  listen('wheel',e=>{
    auto=false;e.preventDefault();
    stage?.zoom(Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.002));
    again();
  });
  listen('dblclick',home);
  const watch=new ResizeObserver(()=>{if(stage&&!disposed){stage.resize();again()}});
  const ready=createScene(canvas,true).then(world=>{
    if(disposed){world.dispose();return}
    stage=world;stage.resize();watch.observe(view);
  });
  return {pose,home,ready,destroy(){
    disposed=true;watch.disconnect();listeners.abort();
    cancelAnimationFrame(frame);
    stage?.dispose();
    canvas.remove();
  }};
}

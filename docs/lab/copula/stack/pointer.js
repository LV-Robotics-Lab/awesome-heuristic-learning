// Inputs from Copula Lab's test-letter-drag.mjs (MIT). Only target coordinates
// and gesture times. There are no recorded forces, poses, actions or verdicts.
// Keep the cursor in a fixed top viewport when the spectator changes view.
import {PerspectiveCamera} from './r174/three.module.min.js';
import {OrbitControls} from './r174/OrbitControls.js';
import {View} from './live/view.js';
import {invoke} from '../../calls.js';

const normal=[
  [14.54,[.0165,-.131],[.0165,-.032]],
  [15.42,null,[.0955,-.032]],
  [16.32],
  [16.42,[.0955,-.032],[.0955,-.131]],
  [17.26],
  [17.64,[-.0395,-.112],[-.0395,-.006]],
  [18.49,null,[-.1365,-.006]],
  [18.98]
];
const collision=[
  [14.54,[-.0395,-.112],[-.1365,-.006]],
  [15.7],
  [16.42,[.0165,-.131],[.0955,-.131]],
  [17.2]
];

export function pointerInputs(view,s,stress){
  const events=new Map((stress?collision:normal).map(([t,...args])=>[Math.round(t*500),args]));
  const w=820,h=480;
  const camera=new PerspectiveCamera(31,w/h,.005,12);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera);
  controls.maxPolarAngle=Math.PI*.49;
  controls.minDistance=.1;controls.maxDistance=3.3;
  controls.enableDamping=true;controls.dampingFactor=.15;
  const canvas=Object.assign(new EventTarget(),{
    getBoundingClientRect:()=>({left:0,top:0,width:w,height:h}),
    style:{},setPointerCapture(){}
  });
  const target={sim:{task:s.task,word:s.word,blocks:true,p:s.p},nodes:view.nodes,camera,controls,canvas};
  View.prototype.frame.call(target,'top');
  camera.updateMatrixWorld(true);
  View.prototype.dragControls.call(target);
  const scale=h/(2*(Math.max(1.52,1.07*h/w/.55)-.005)*Math.tan(31*Math.PI/360));
  function pointer(type,[u,v]=[0,0]){
    const e=new PointerEvent(type,{shiftKey:true,pointerId:1,button:0,
      clientX:Math.fround(w/2+u*scale),clientY:Math.fround(h/2+(.048-v)*scale)});
    invoke(type,()=>canvas.dispatchEvent(e));
  }
  function apply(tick){
    const [from,to]=events.get(tick);
    // Use exactly the ray cast and hit fallback in View.dragControls.
    // All mouse motion between two Step presses occurs at one physics tick.
    invoke('View.sync',()=>view.sync());
    view.scene.updateMatrixWorld(true);
    if(from)pointer('pointerdown',from);
    pointer(to?'pointermove':'pointerup',to);
    const drag=target.sim.drag;
    s.drag=drag?{i:drag.i,x:drag.x,y:drag.y}:null;
    return [!!to,drag?.i,drag?.x,drag?.y];
  }
  return {events,apply};
}
export const samples=new Set([18.59,19.01,19.15,24,32.798].map(t=>Math.round(t*500)));

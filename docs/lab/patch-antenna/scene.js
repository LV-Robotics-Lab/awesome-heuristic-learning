import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {lights,board,radiation,release} from './geometry.js';

export function arena(canvas,probeChanged,boardChanged){
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!context)return null;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  renderer.autoClear=false;
  const main=new T.Scene(),far=new T.Scene();
  lights(main);lights(far);
  const unit=new T.Group();unit.scale.setScalar(1/45.5);unit.position.z=-.035;main.add(unit);
  const sheet=board(unit),globe=radiation(far);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,12);
  camera.up.set(0,0,1);
  camera.position.set(1.22,-2.54,2.22);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minZoom=.7;orbit.maxZoom=3;orbit.zoomSpeed=.7;
  orbit.enableDamping=false;orbit.saveState();
  const el=canvas.parentElement;
  const marks=[...el.querySelectorAll('.ant-axis')];
  let data,mask,mode='both',probe=0,previous,fit,focus='split',bounds;
  let active=true;
  function render(){
    if(!active||!data)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<12||h<8)return;
    if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
    const split=data.pred?(focus==='split'?Math.round(.45*w):focus==='sheet'?w:0):w;
    const projected=w-split;
    fit=split;
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    function viewport(scene,x,width,r){
      frame(width/h,r);
      renderer.setViewport(x,0,width,h);renderer.setScissor(x,0,width,h);
      renderer.render(scene,camera);
    }
    if(split)viewport(main,0,split,1.03);
    marks.forEach(node=>node.hidden=!projected);
    if(projected){
      viewport(far,split,projected,1.16);
      marks.forEach((node,n)=>{
        const p=new T.Vector3().setComponent(n,1.09).project(camera);
        node.style.left=(split+projected*(p.x+1)/2)+'px';node.style.top=(h*(1-p.y)/2)+'px';
        node.hidden=Math.abs(p.x)>.93||Math.abs(p.y)>.93;
      });
    }
    renderer.setScissorTest(false);
  }
  function frame(k,r){
    camera.left=-r*Math.max(1,k);camera.right=-camera.left;
    camera.top=r*Math.max(1,1/k);camera.bottom=-camera.top;camera.updateProjectionMatrix();
  }
  function point(e){
    if(!previous||Math.hypot(e.clientX-previous.x,e.clientY-previous.y)>4)return;
    bounds=canvas.getBoundingClientRect();
    const x=e.clientX-bounds.left-fit;
    if(!data)return;
    if(x<0&&fit>0){
      frame(fit/bounds.height,1.03);
      const hit=sheet.pick(camera,(x+fit)/fit*2-1,1-(e.clientY-bounds.top)*2/bounds.height);
      if(hit)boardChanged(hit);
      else render();
      return;
    }
    if(!data.pred||fit===bounds.width)return;
    const q=globe.pick(camera,x/(bounds.width-fit)*2-1,1-(e.clientY-bounds.top)*2/bounds.height);
    if(q!==undefined)probeChanged(q);
  }
  canvas.addEventListener('pointerdown',e=>{previous={x:e.clientX,y:e.clientY}});
  canvas.addEventListener('pointerup',point);
  orbit.addEventListener('change',render);
  const observer=new ResizeObserver(render);observer.observe(el);
  return {
    show(input,snapshot,settings){
      const changed=mask!==input||snapshot!==data;
      const redraw=changed||mode!==settings.mode;
      mask=input;data=snapshot;mode=settings.mode;probe=settings.probe;focus=settings.focus;
      if(changed)sheet.decorate(mask,data);
      sheet.layers(settings.layers);
      if(data.pred){
        if(redraw)globe.mesh(data,mode);
        globe.probe(probe,mode);
      }
      render();
    },
    clear(){sheet.clear()},
    reset(){sheet.clear();orbit.reset();render()},
    dispose(){
      active=false;
      observer.disconnect();orbit.dispose();release(main);release(far);
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}

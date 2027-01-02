import {arena,pixelPoint} from '../drive/arena.js';

export function scene(car,layer,signal){
  const task={rows:[{fn:'tire'}],trail:[]};
  let state,viewer,overview=false;
  const g=layer.getContext('2d');
  function draw(){
    if(!state)return;
    const {frame,live,wheel}=state;
    task.state=state.world;
    task.live=wheel==null?null:{line:0,raw:[wheel]};
    task.trail=state.trail;
    task.action={t:frame.t};
    if(!viewer){
      // The old sensor is detached. Its 19×48 samples are unused by this driver.
      viewer=arena(car,document.createElement('canvas'),task);
      viewer.overlay(false);
      if(overview)viewer.map(true);
    }
    viewer.draw();
    const w=layer.clientWidth,h=layer.clientHeight,dpr=Math.min(2,devicePixelRatio);
    if(!w||!h)return;
    if(layer.width!==Math.round(w*dpr)||layer.height!==Math.round(h*dpr)){
      layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr);
    }
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    if(overview)return;
    const [x,y,angle]=state.world.state,scale=Math.min(w/42,h/42);
    function point(col,row){
      const [u,v]=pixelPoint(frame,col,row),a=u-x,b=v-y;
      return [w/2+scale*(a*Math.cos(angle)+b*Math.sin(angle)),.76*h-scale*(b*Math.cos(angle)-a*Math.sin(angle))];
    }
    function line(a,b,color,stroke){
      g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=color;g.lineWidth=stroke;g.stroke();
    }
    g.lineCap='round';
    if(live[7]!=null){
      const stop=64-live[7],corners=[[45.5,64],[49.5,64],[49.5,stop],[45.5,stop]];
      g.fillStyle='#72ffe43e';g.beginPath();for(const q of corners)g.lineTo(...point(...q));g.closePath();g.fill();
      line(point(47.5,64),point(47.5,stop),'#a2ffedbe',1.5);
      if(stop>=4)line(point(45,stop),point(50,stop),'#ffd169',3);
    }
    line(point(0,54),point(95,54),'#ecfffb77',1);
    for(const [a,b] of live[3]||[]){
      const selected=a===live[4]?.[0];
      line(point(a,54),point(b,54),selected?'#53f5df':'#ffb564',selected?3:2);
      if(selected){
        const mid=point((a+b)/2,54);
        line(point(47.5,66),mid,'#ffc289',1.7);
        g.beginPath();g.arc(...mid,3.7,0,Math.PI*2);g.fillStyle='#fff';g.fill();
        g.strokeStyle='#122627';g.lineWidth=1.5;g.stroke();
      }
    }
  }
  const resize=new ResizeObserver(draw);
  resize.observe(layer);
  signal.addEventListener('abort',()=>{resize.disconnect();viewer?.close()},{once:true});
  return {
    draw(value){state=value;draw()},
    isMap:()=>overview,
    toggle(){overview=!overview;viewer?.map(overview);draw();return overview}
  };
}

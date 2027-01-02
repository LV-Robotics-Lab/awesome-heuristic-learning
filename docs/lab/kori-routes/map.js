import {bestLine,summaryLine} from './guide.js';

const colors=['#076e72','#744aa4','#a86b13','#3164b3','#c34755','#568022','#117e9f',
  '#9a4a74','#604c38','#508283','#b86c42','#705397','#5c7636','#396393','#837842'];
const hot='#e95422';
const pair=(a,b)=>Math.min(a,b)*1024+Math.max(a,b);
const quant=(a,b)=>Math.floor(.5+Math.hypot(a[0]-b[0],a[1]-b[1]));
export function snapshot(scene,e){
  const {points,capacity}=scene;
  const status=new Map(),paths=[],edges=new Set(),tsp=!capacity;
  const [id,current,step,returning]=e.args;
  let length=0,bad=0,served=0;
  e.routes.forEach((r,i)=>{
    const color=colors[i%colors.length],load=r.reduce((s,k)=>s+(points[k][2]||0),0);
    const completed=e.output?i<current?r.length:i===current?step:0:0;
    const left=r.slice(completed).reduce((s,k)=>s+(points[k][2]||0),0);
    const stops=tsp?(r.length===points.length&&e.line!==29?[...r,r[0]]:r):[0,...r,0];
    let cost=0;
    for(let j=1;j<stops.length;j++){
      const a=stops[j-1],b=stops[j];
      cost+=quant(points[a],points[b]);edges.add(pair(a,b));
    }
    r.forEach((v,j)=>status.set(v,{color,truck:i+1,order:j+1,done:j<completed}));
    if(load>capacity)bad++;
    length+=cost;
    served+=completed;
    const covered=i<current||i===current&&returning?stops.length-1:Math.max(0,completed-Number(tsp));
    paths.push({ids:r,stops,load,left,color,cost,covered});
  });
  const active=e.output?paths[current]:null;
  const delivery=e.output?{id,truck:current+1,step,returning:!!returning,active,served}:null;
  return {status,paths,edges,length,bad,delivery};
}

export function atlas({tr:t,panel,signal}){
  const $=s=>panel.querySelector(s),canvas=$('.kr-canvas'),box=canvas.parentNode,tooltip=$('.kr-tip');
  const c=canvas.getContext('2d');
  let record,e,prev,scene,drawn,xy=[],selected=-1,hoverX=0,hoverY=0;
  function circle(x,y,r,fill,edge,width=1){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(fill){c.fillStyle=fill;c.fill()}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
  }
  function rect(x,y,w,h,r,color){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function line(a,b,color,width){
    c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function warehouse(x,y){
    c.save();c.translate(x,y);
    circle(0,0,14,'#273f3d30');circle(0,-1,13,'#203f43','#fff',1.6);
    rect(-7,-3,14,9,1,'#fffdf2');rect(-4,-1,8,7,1,'#203f43');
    c.beginPath();c.moveTo(-8,-3);c.lineTo(0,-8);c.lineTo(8,-3);
    c.strokeStyle='#ffac71';c.lineWidth=2.3;c.stroke();
    for(const k of [1,3])line([-3,k],[3,k],'#fff',.8);
    c.restore();
  }
  function vehicle(x,y,color,tsp,flip){
    c.save();c.translate(x,y);if(flip)c.scale(-1,1);
    circle(0,0,12,'#ff9f4735');circle(0,0,7,'#ffffffa0');circle(0,0,4,hot,'white',1.8);
    c.translate(0,-12);
    rect(-13,-9,26,14,4,'#fff');
    rect(-11,-8,tsp?21:14,11,2,color);
    rect(3,-5,8,8,2,hot);
    rect(5,-4,4,3,1,'#f7f3ce');
    if(!tsp){rect(-8,-6,7,6,1,'#ffd683');rect(-5,-6,1,3,.2,'#d39d4c')}
    for(const x of [-7,7])circle(x,3,2.6,'#182934','#fff',.8);
    c.restore();
  }
  function home(x,y,color,done,size){
    if(size<4){circle(x,y,size,color,'white',.8);return}
    c.save();c.translate(x,y);c.scale(size/5,size/5);
    circle(0,.7,6.5,'#0c33301c');
    if(done){
      circle(0,0,5.6,color,'white',1.2);
      line([-2.4,.1],[-.5,2],'#fff',1.5);line([-.5,2],[2.8,-2],'#fff',1.5);
    }else{
      c.beginPath();c.moveTo(-4.6,4.3);c.lineTo(-4.6,-1.2);c.lineTo(0,-5.2);
      c.lineTo(4.6,-1.2);c.lineTo(4.6,4.3);c.closePath();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
      c.fillStyle=color;c.fill();rect(-1.25,1,2.5,3.4,.4,'#fff8e9');
    }
    c.restore();
  }
  function redraw(){
    if(!scene)return;
    const {points,capacity}=scene,tsp=!capacity;
    const w=box.clientWidth,h=box.clientHeight,ratio=Math.min(2,window.devicePixelRatio||1);
    if(!w||!h)return;
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,w,h);
    c.lineCap=c.lineJoin='round';
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const scale=Math.min((w-42)/(x1-x0),(h-46)/(y1-y0));
    xy=points.map(([x,y])=>[w/2+(x-(x1+x0)/2)*scale,h/2+4-(y-(y1+y0)/2)*scale]);
    const {paths,status,delivery}=drawn;
    const crowded=tsp||paths.length>scene.fleet;
    const width=tsp?(points.length>225?1.8:2.3):crowded?1.45:2.55;
    const edges=[],added=[];
    for(const [i,path] of paths.entries()){
      const {stops,color,covered}=path;
      for(let j=1;j<stops.length;j++){
        const a=stops[j-1],b=stops[j],changed=!delivery&&prev?.edges.size&&!prev.edges.has(pair(a,b));
        const muted=delivery?j>covered:crowded&&!tsp;
        const leg=[xy[a],xy[b],muted?color+(delivery?'59':'95'):color,width];
        if(changed&&e.line!==bestLine(record.task)&&e.line!==54)added.push(leg);
        else edges.push(leg);
      }
    }
    if(!crowded)for(const [a,b] of edges)line(a,b,'#ffffffcd',width+2.3);
    for(const leg of edges)line(...leg);
    for(const [a,b] of added){line(a,b,'#fff7d9',width+3);line(a,b,hot,width+1)}
    if(delivery){
      const {active:{stops,covered}}=delivery;
      if(covered>0)line(xy[stops[covered-1]],xy[stops[covered]],hot,width+1.6);
    }
    const size=tsp?Math.min(3.9,Math.max(2,Math.min(w,h)/Math.sqrt(points.length)*.115)):points.length<55?5.4:4.5;
    xy.forEach(([x,y],i)=>{
      if(i===0&&!tsp)return;
      const s=status.get(i);
      home(x,y,s?s.color:status.size?'#9ea8a3':'#45636b',s?.done,size);
    });
    if(!tsp)warehouse(...xy[0]);
    const selectedID=tsp?(e.line===24||e.line===29||e.line===65?e.args[0]:-1):
      (e.line===48||e.line===156?e.args[0]:-1);
    if(selectedID!==-1)circle(...xy[selectedID],size+4,null,hot,2);
    if(delivery){
      const {id,active,returning}=delivery;
      const [x,y]=xy[id];
      vehicle(x,y,active.color,tsp,active.covered>0&&xy[active.stops[active.covered-1]][0]>x);
      if(returning&&!tsp)circle(x,y,16,null,active.color,2);
    }else if(tsp&&e.line===76){
      for(const k of e.args.slice(0,3))circle(...xy[paths[0].ids[k]],7,null,hot,2);
    }
    if(selected>=0)tip();
  }
  function tip(){
    const [x,y,q]=scene.points[selected],s=drawn.status.get(selected),tsp=!scene.capacity;
    const name=!tsp&&selected===0?t('Depot','仓库'):tsp?t('City ','城市 ')+selected:t('Stop ','客户 ')+selected;
    const detail=s?(!tsp?'T'+s.truck+' · ':'')+'#'+s.order:'';
    tooltip.textContent=[name,'('+x+', '+y+')',q?t('Qty ','需求 ')+q:'',detail].filter(Boolean).join(' · ');
    tooltip.hidden=false;
    tooltip.style.left=Math.max(4,Math.min(box.clientWidth-tooltip.offsetWidth-4,hoverX+12))+'px';
    tooltip.style.top=Math.max(3,Math.min(box.clientHeight-tooltip.offsetHeight-3,
      hoverY<(tooltip.offsetHeight+20)?hoverY+16:hoverY-14-tooltip.offsetHeight))+'px';
  }
  function hide(){selected=-1;tooltip.hidden=true}
  function hover(ev){
    if(!scene)return;
    const {left,top}=canvas.getBoundingClientRect();
    hoverX=ev.clientX-left;hoverY=ev.clientY-top;
    let best=ev.pointerType==='touch'?22:14;
    hide();
    xy.forEach(([x,y],i)=>{
      const dist=Math.hypot(hoverX-x,hoverY-y);
      if(dist<best){best=dist;selected=i}
    });
    if(selected>=0)tip();
  }
  canvas.addEventListener('pointermove',hover,{signal});
  canvas.addEventListener('pointerdown',hover,{signal});
  canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')hide()},{signal});
  const observer=new ResizeObserver(redraw);observer.observe(box);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return function paint(result,data,index){
    if(record!==result)hide();
    prev=index&&record===result&&result.events[index-1]===e?drawn:
      index?snapshot(data,result.events[index-1]):null;
    scene=data;record=result;e=result.events[index];
    drawn=snapshot(data,e);
    if(e.line===summaryLine(record.task)&&drawn.length!==record.cost)throw Error('Map differs from output');
    redraw();return drawn;
  };
}

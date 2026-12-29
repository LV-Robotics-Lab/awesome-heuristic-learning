import {referenceFile} from '../reference.js';
import {lines,start,step} from './geometry.js';

const rootUrl='code-as-policies/code-as-policies.github.io';
const revision='b17226b82733b6d081d2206b8eab26aec0f815d5';
const source='https://github.com/'+rootUrl+'/tree/'+revision+'/codegen/draw';
const hashes=[
  'df67c3ca455bc660f1c1fca44b625c3cc540d5334f7dfa440c7343bf83585e30',
  '6459c6d3ee40d1f44d0c820502dab93e556f7037688e44ce47069ff6fd7110ca',
  '6f6c582bd7639c3c684cb03f0b7494de853ad4399230b03b5610890c3d843adf',
];

// Reference text only. Geometry continues to run if the hosts are unavailable.
async function originals(signal) {
  const controller=new AbortController();
  const stop=()=>controller.abort();
  const timeout=setTimeout(stop,2700);
  signal?.addEventListener('abort',stop,{once:true});
  try {
    const files=await Promise.all(hashes.map(async (hash,i)=>{
      const file='/codegen/draw/'+(i+1)+'.txt';
      for(const base of ['https://raw.githubusercontent.com/'+rootUrl+'/'+revision,'https://code-as-policies.github.io']){
        if(controller.signal.aborted)break;
        try{
          const response=await referenceFile(base+file,{credentials:'omit',signal:controller.signal});
          if(!response.ok)continue;
          const bytes=await response.arrayBuffer();
          const digest=await crypto.subtle.digest('SHA-256',bytes);
          const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
          if(key===hash)return new TextDecoder().decode(bytes);
        } catch {}
      }
      return null;
    }));
    return files.every(Boolean)?files.join('\n\n'):null;
  } finally {clearTimeout(timeout);signal?.removeEventListener('abort',stop)}
}

function render(canvas,s,tr){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<60||h<120)return;
  const scale=Math.min(3,Math.max(devicePixelRatio,2));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  const orange='#ff6035', light='#f2f1eb', dim='#bfc5be', blue='#88d8d6';
  const small=w<405;
  const label=(t,x,y,color=dim,size=small?12:13,align='left')=>{
    c.font='500 '+size+'px Geist,system-ui,sans-serif';
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(t,x,y);
  };
  const title=[
    tr('Draw a hexagon of radius 5 cm','画一个半径为 5 cm 的正六边形'),
    tr('Bisect the hexagon','画一条线平分六边形'),
    tr('Double both shapes','将两个图形都放大两倍'),
  ][s.instruction];
  label(title,14,20,light,small?14:16);
  for(let i=0;i<3;i++) {
    c.fillStyle=i===s.instruction?orange:'#4c514e';
    c.fillRect(w-63+i*17,18,13,4);
  }
  const cx=w/2,cy=(h+8)/2;
  const unit=Math.min((h-84)/20,(w-38)/24);
  const screen=([x,y])=>[cx+x*100*unit,cy-y*100*unit];
  const dot=(p,r,color)=>{
    const [x,y]=screen(p); c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  };
  const trace=(pts,color,width,dash=[])=>{
    if(pts.length<2)return;
    c.beginPath();c.lineCap='round';c.lineJoin='round';c.setLineDash(dash);
    pts.forEach((pt,k)=>{const [x,y]=screen(pt);if(k===0)c.moveTo(x,y);else c.lineTo(x,y)});
    c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
  };
  c.save();c.beginPath();c.rect(14,40,w-28,h-72);c.clip();
  for(let i=-Math.ceil(w/unit/2);i<=w/unit/2;i++)
    for(let j=-Math.ceil(h/unit/2);j<=h/unit/2;j++){
      c.fillStyle=(i%5===0&&j%5===0)?'#626961':'#393e39';
      c.fillRect(cx+unit*i-1,cy-unit*j-1,1.65,1.65);
    }
  trace([[-1,0],[1,0]],'#49504a',1);
  trace([[0,-1],[0,1]],'#49504a',1);
  if(s.preview.length){
    trace(s.preview,'#bfc5be90',1.4,[3,5]);
    for(const point of s.preview)dot(point,2.8,'#a1aba3');
  }
  s.paths.forEach((points,i)=>{
    trace(points,i===0?orange:blue,small?2.8:3.5);
    const indices=i===0?(s.instruction===2?10:5):points.length-1;
    points.forEach((point,k)=>{
      if(!k||indices&&k%indices===0){
        dot(point,4.5,'#171917');dot(point,3,i===0?orange:blue);
      }
    });
  });
  if(s.cursor){
    const ink=s.paths.length===1?orange:blue;
    dot(s.cursor,12,ink+'36');dot(s.cursor,7,ink);dot(s.cursor,4,light);
  }
  c.restore();
  label(tr('1 cm grid','网格 1 cm'),14,h-17);
  if(s.offset!=null)label(tr('Hexagon Δx ','六边形 Δx ')+(s.offset*1000).toFixed(2)+' mm',w-14,h-17,light,small?12:13,'right');
  else label(tr('XY waypoints only','只计算平面路径点'),w-14,h-17,dim,small?12:13,'right');
}

export async function load({view,zh,signal}){
  const tr=(a,b)=>zh?b:a;
  const raw=await originals(signal);
  signal?.throwIfAborted();
  const canvas=document.createElement('canvas');
  canvas.style.cssText='display:block;width:100%;height:100%;background:#171917';
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',tr('Whiteboard waypoints for a hexagon, bisector and doubled shapes','白板六边形、平分线和放大图形的绘图路径'));
  view.replaceChildren(canvas);
  let state=start(),frame=-1;
  const draw=()=>{
    if(frame===state.revision)return;
    render(canvas,state,tr);
    frame=state.revision;
  };
  const observer=new ResizeObserver(()=>{frame=-1;draw()});
  observer.observe(canvas);draw();
  return {
    raw,lines,source,dt:.74,draw,
    *tick(){return yield* step(state)},
    reset(){state=start();frame=-1},
    readout:()=>['X','Y'].map((axis,i)=>[axis,state.cursor?(100*state.cursor[i]).toFixed(2)+' cm':'—']),
    time:()=>tr('Command ','指令 ')+(state.instruction+1)+' / 3',
    destroy(){observer.disconnect();canvas.remove()},
  };
}

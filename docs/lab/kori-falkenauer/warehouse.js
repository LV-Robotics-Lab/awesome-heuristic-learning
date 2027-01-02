import {inspect,sum,fileFor,numberFor} from './engine.js';
import {size} from './guide.js';

const colors=[['#d8a756','#b88538','#f4cd8f'],['#59ab9d','#33796f','#93d2c3'],
  ['#7a99c6','#4c6993','#b5c8e2'],['#d8784e','#9d4f30','#efae92'],['#a189b4','#74558c','#c5afd7']];
const ink='#1d403d',soft='#56746c',amber='#d56432',green='#267962';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function warehouse({panel,signal,tr:t},pause){
  const canvas=panel.querySelector('.kf-canvas'),g=canvas.getContext('2d');
  const left=panel.querySelector('.kf-prev'),right=panel.querySelector('.kf-next');
  const count=panel.querySelector('.kf-picked');
  let data,op,focus,view,frame,selected=[],hovered=[];
  function rect(x,y,w,h,fill,r=0,stroke){
    g.beginPath();g.roundRect(x,y,w,h,r);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.stroke()}
  }
  function label(text,x,y,size,color=ink,side='center',weight=550,max){
    g.fillStyle=color;g.font=weight+' '+size+'px system-ui,sans-serif';
    g.textAlign=side;g.textBaseline='middle';
    if(max)g.fillText(text,x,y,max);else g.fillText(text,x,y);
  }
  function line(x,y,xx,yy,color){
    g.strokeStyle=color;
    g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.stroke();
  }
  function parcel(x,y,w,h,value,mark=false){
    const [base,shade,tape]=colors[(value*17+Math.floor(value/10))%colors.length];
    rect(x,y,w,h,shade,Math.min(3,h/3));
    rect(x+.7,y+.7,w-1.4,Math.max(1,h-2.4),base,Math.min(2,h/4));
    rect(x+2,y+1.5,w-4,Math.min(3,h/4),tape,1);
    if(h>15)rect(x+w*.18,y+1,w*.1,h-3,tape);
    if(h>=11&&w>31){
      const fs=Math.min(w<50?10:12,Math.floor(h-2));
      const tw=Math.min(w-7,Math.max(19,size(value).length*6.8+6));
      rect(x+(w-tw)/2,y+(h-fs-2)/2,tw,fs+2,'#fff9e9',1.5);
      label(size(value),x+w/2,y+h/2+.3,fs,'#334037','center',620,tw-3);
    }
    if(mark){g.lineWidth=2;rect(x-1,y-.5,w+2,h+1,null,3,'#f67034');g.lineWidth=1}
  }
  function draw(p=1){
    if(!op)return;
    const {rows,args:[a,b,c],line:n}=op,{loads,loose}=view,{capacity,items}=data;
    const r=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2);
    const w=r.width,h=r.height;
    if(w<50||h<75)return;
    if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    }
    g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,w,h);
    const small=w<415,pad=small?9:16,fs=small?11:12;
    const band=clamp(.24*h,56,88),belt=band-15;
    const bottom=clamp(.22*h,55,79),floor=h-bottom-22,ceiling=band+12;
    const gradient=g.createLinearGradient(0,0,0,floor);
    gradient.addColorStop(0,'#f7f7f0');gradient.addColorStop(1,'#e2e9e3');
    rect(0,0,w,h,gradient);rect(0,0,w,band,'#dce9e4');
    const summary=t('Waiting ','待装 ')+loose.length+' / '+items.length;
    label(summary,pad,13,fs,ink,'left');
    label(t('Box limit ','每箱上限 ')+size(capacity),w-pad,13,fs,ink,'right');
    const front=n===61?items.slice():loose.slice();
    for(const value of [...selected].reverse()){
      const k=front.indexOf(value);
      if(k>=0){front.splice(k,1);front.unshift(value)}
    }
    const space=small?43:53,visible=Math.floor((w-2*pad)/space);
    const first=pad+((w-2*pad)-visible*space)/2;
    rect(pad-2,belt,w-2*pad+4,10,'#50726d',5);
    for(let x=pad+6;x<w-pad;x+=13){
      rect(x-3,belt+2,6,6,'#b0c8be',3);rect(x-1,belt+4,2,2,'#49655e',1);
    }
    for(let i=0;i<Math.min(front.length,visible);i++){
      const value=front[i],dh=Math.min(belt-23,Math.max(15,(belt-17)*value/(capacity*.68)));
      parcel(first+i*space+2,belt-dh,space-5,dh,value,i<selected.length);
    }
    if(!front.length)label(t('All items packed','已全部装入'),w/2,(belt+21)/2,fs,green);
    const total=rows.length,slots=clamp(Math.floor((w-pad*2)/(small?68:85)),3,8);
    const stride=(w-2*pad)/slots,bw=Math.min(82,stride-9),bh=Math.max(44,floor-ceiling-12);
    const start=clamp(focus-Math.floor(slots/2),0,Math.max(0,total-slots));
    const top=floor-bh;
    rect(0,floor,w,22,'#c4d3ca');line(0,floor+.5,w,floor+.5,'#adc2b8');
    hovered=[];
    for(let j=0;j<slots;j++){
      const k=start+j,x=pad+stride*(j+.5),x0=x-bw/2;
      if(k>=total){
        g.setLineDash([3,4]);rect(x0+3,top+2,bw-6,bh-4,null,3,'#b3c7be');g.setLineDash([]);
        continue;
      }
      const row=rows[k],gap=capacity-loads[k];
      const active=k===focus,picked=n===154&&k>=a-b||n===162&&k>=c-b;
      const border=picked?amber:active?green:'#91a69a';
      const inner=bh-8;
      rect(x0+2,top+3,bw,bh-1,'#0b282519',4);
      rect(x0,top,bw,bh,'#fffaf0',4,border);
      if(active||picked){
        g.lineWidth=2;rect(x0-1,top-1,bw+2,bh+2,null,5,border);g.lineWidth=1;
      }
      rect(x0+2,top+2,bw-4,5,'#dac4a1',2);
      line(x0+4,top+3,x0-3,top-3,'#a08d68');
      line(x0+bw-4,top+3,x0+bw+3,top-3,'#a08d68');
      let y=floor-4;
      const changed=n===138?3:n===46&&row.at(-1)!==a?2:[22,33,46].includes(n)?1:0;
      for(let i=0;i<row.length;i++){
        const val=row[i],ph=inner*val/capacity;
        y-=ph;
        const mark=active&&k===op.focus&&i>=row.length-changed;
        const dy=mark?(1-p)**2*Math.min(30,y-band-5):0;
        parcel(x0+4,y-dy,bw-8,ph-.7,val,mark&&p<.95);
      }
      if(gap>0){
        const span=inner*gap/capacity;
        if(span>4){
          g.setLineDash([3,2]);line(x0+4,y-1,x0+bw-4,y-1,'#9c815d');g.setLineDash([]);
          if(span>19)label('+'+size(gap),x,y-span/2+1,fs,'#987345');
        }
      }
      label('#'+(k+1),x,top-11,fs,active||picked?border:soft,'center',active?700:500);
      label(size(loads[k])+'/'+size(capacity),x,floor+11,fs-1,active?ink:soft,'center',active?700:500,bw-3);
      hovered.push({x:x0,y:top-13,w:bw,h:bh+34,k});
    }
    if(!total)label(t('Ready to pack','等待装箱'),w/2,top+bh/2,fs,soft);
    const rack=floor+22;
    rect(0,rack,w,h-rack,'#fffef8');
    label(t('Boxes ','箱数 ')+total,pad,rack+13,fs,ink,'left');
    if(n===154||n===158||n===162){
      const msg=n===154?t('Reopen ','拆开 ')+b:n===158?t('Returned ','放回 ')+c:t('Repacked ','重装 ')+a+' → '+b;
      label(msg,w-pad,rack+13,fs,amber,'right');
    }else label(t('Full ','满箱 ')+loads.filter(x=>x===capacity).length,w-pad,rack+13,fs,green,'right');
    const ww=w-2*pad,gh=bottom-28;
    const cols=Math.max(Math.ceil(total/Math.max(1,Math.floor(gh/5))),Math.floor(ww/11));
    const strideX=ww/cols,strideY=Math.min(11,gh/Math.max(1,Math.ceil(total/cols)));
    for(let j=0;j<total;j++){
      const x=pad+(j%cols)*strideX,y=rack+23+Math.floor(j/cols)*strideY;
      const pick=n===154&&j>=a-b||n===162&&j>=c-b;
      rect(x,y,strideX-1,strideY-1,j===focus||pick?'#d7632f':loads[j]===capacity?green:'#95b9ae',1);
      hovered.push({x,y,w:strideX,h:strideY,k:j});
    }
  }
  function focusBox(to){
    focus=clamp(to,0,op.rows.length-1);
    const held=op.rows[focus];
    const free=data.capacity-sum(held||[]);
    count.textContent=held?'#'+(focus+1)+' · '+held.map(size).join(' + ')+' · '+size(free)+t(' free',' 余量'):
      t('Waiting for a box','等待第一个箱子');
    count.title=count.textContent;
    Object.assign(canvas.dataset,{box:focus,free,count:op.rows.length,waiting:view.loose.length,
      file:fileFor(op.line),line:numberFor(op.line),items:held?.join(',')||''});
    left.disabled=!held||!focus;right.disabled=!held||focus===op.rows.length-1;
    canvas.ariaLabel=t('Boxes packed','当前箱数')+' '+op.rows.length+' · '+count.textContent;
  }
  function go(to){pause();focusBox(to);draw()}
  left.onclick=()=>go(focus-1);
  right.onclick=()=>go(focus+1);
  canvas.onclick=e=>{
    const hit=hovered.find(r=>e.offsetX>=r.x&&e.offsetX<r.x+r.w&&e.offsetY>=r.y&&e.offsetY<=r.y+r.h);
    if(hit)go(hit.k);
  };
  const observer=new ResizeObserver(()=>draw());observer.observe(canvas);
  signal.addEventListener('abort',()=>{observer.disconnect();cancelAnimationFrame(frame)},{once:true});
  return (trial,event,ms)=>{
    cancelAnimationFrame(frame);op=event;data=trial;
    const {args:[a,b,c],rows,line:n}=event;
    view=inspect(rows,trial.items,trial.capacity);
    selected=n===44?[a,b].filter(Boolean):n===140?[a,b,c]:n===134?[a]:[];
    const least=view.loads.length?view.loads.indexOf(Math.min(...view.loads)):0;
    focusBox(event.focus>=0?event.focus:n===140?rows.length-1:least);
    if(ms&&[22,33,46,138].includes(n)){
      const start=performance.now();
      const step=now=>{
        const p=clamp((now-start)/ms,0,1);draw(p);
        if(p<1)frame=requestAnimationFrame(step);
      };
      step(start);
    }else draw();
  };
}

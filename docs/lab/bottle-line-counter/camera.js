import {bytes,width,height,plane,pixels} from './counter.js';

const line=6528/36;
const toImage=q=>({x:q.x/36,y:(q.y-2380)/36+9,w:q.w/36,h:q.h/36});
const amber='#ffd898',mint='#78f4c1',ink='#11211b';

function source(){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),raw=ctx.createImageData(width,height);
  const input=new Uint8Array(bytes);
  let frame,mode;
  return (f,m)=>{
    if(frame===f&&mode===m)return canvas;
    frame=f;mode=m;
    const src=m==='original'?f:pixels(f,m,input);
    const data=raw.data;
    for(let i=0,j=0;i<plane;i++,j+=4){
      data[j]=src[i];data[j+1]=src[i+plane];data[j+2]=src[i+2*plane];data[j+3]=255;
    }
    ctx.putImageData(raw,0,0);canvas.pixelBytes=data;
    return canvas;
  };
}
function rect(ctx,x,y,w,h,r,c){
  ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
}
function badge(ctx,x,y,label,bg,fg){
  ctx.font='bold 11px ui-monospace,monospace';
  const w=ctx.measureText(label).width+9;
  const left=Math.max(1,Math.min(width-w-1,x-w/2));
  rect(ctx,left,y,w,15,3,bg);
  ctx.fillStyle=fg;ctx.textAlign='center';ctx.fillText(label,left+w/2,y+11.5);
}

export function camera(panel,t,select){
  const main=panel.querySelector('.bc-frame'),ctx=main.getContext('2d');
  const photo=source(),stamp=source();
  const cells=[...panel.querySelectorAll('.bc-card')].map((el,i)=>{
    const cell={el,i,ctx:el.querySelector('canvas').getContext('2d'),
      label:el.querySelector('b'),info:el.querySelector('output')};
    el.onclick=()=>{if(cell.entry)select(cell.entry)};
    return cell;
  });
  const empty=panel.querySelector('.bc-empty');
  const frames=panel.querySelector('.bc-cards');
  function gallery(records,input,mode){
    const items=records.slice(-4);
    empty.hidden=!!items.length;
    frames.hidden=!items.length;
    cells.forEach(cell=>{
      const r=items[cell.i];
      cell.el.hidden=!r;
      if(!r){cell.entry=null;return}
      const {box,when,k}=r;
      if(cell.entry?.box===box&&cell.mode===mode&&cell.entry.when===when)return;
      cell.entry=r;cell.mode=mode;
      cell.el.classList.toggle('bc-done',!!when);
      const pos=toImage(box),s=cell.ctx;
      const x=Math.min(width-49,Math.max(0,pos.x-24));
      const y=Math.min(height-82,Math.max(0,pos.y-pos.h/2-7));
      s.drawImage(stamp(input[k],mode),x,y,49,82,0,0,98,164);
      cell.label.textContent='#'+box.id+(when?' ✓':'');
      cell.info.textContent=when?(when/1000).toFixed(3)+' s':pos.x>=300?t('Neck','瓶口'):t('Cap','瓶盖');
      cell.el.setAttribute('aria-label',t('Inspect bottle ','查看瓶子 ')+cell.label.textContent+' · '+cell.info.textContent);
    });
  }
  return ({input,mode,r,op,previous,show,cycling})=>{
    const {k,boxes,records,red,necks}=r;
    const img=photo(input[k],mode);
    ctx.setTransform(3,0,0,3,0,0);
    ctx.drawImage(img,0,0);
    ctx.fillStyle='rgba(255,206,101,.20)';
    ctx.fillRect(6441/36,0,174/36,height);
    ctx.strokeStyle='#ffe28b';ctx.lineWidth=1.25;
    ctx.beginPath();ctx.moveTo(line,0);ctx.lineTo(line,height);ctx.stroke();
    ctx.fillStyle='#ffdf83';
    ctx.beginPath();ctx.moveTo(line-5,0);ctx.lineTo(line+5,0);ctx.lineTo(line,7);ctx.fill();
    if(show){
      if(op.line>=1){
        // One dot per red-dominant sample inside the cap strip.
        for(const {x,score} of red){
          if(!score)continue;
          ctx.fillStyle=score>=2?'#ff875a':'#ffd9cd';
          for(let y=28;y<48;y+=2){
            const j=y*width+x;
            const data=img.pixelBytes;
            const delta=data[4*j]-Math.max(data[4*j+1],data[4*j+2]);
            if(delta>(x>=242&&x<266?8:58))ctx.fillRect(x,y,1,1);
          }
        }
      }
      // Tap the integer scores actually written by scan, in image coordinates.
      if(op.line>=3)for(const {x,score} of necks){
        if(score<11)continue;
        rect(ctx,x-1,63,2,2,1,'#b3f8ff');
      }
    }
    const confirmed=records.slice(0,op.total);
    const cards=[...confirmed];
    const seen=new Set(cards.map(e=>e.box.id));
    for(let i=0;i<op.found;i++){
      const q=boxes[i];
      const {x,y,w,h}=toImage(q);
      const active=i===op.focus&&!cycling;
      const assigned=i<op.assigned;
      // A frame may already contain future final IDs in memory. Show a
      // track only when this call has assigned it or just confirmed it.
      const counted=assigned&&q.done||i===op.focus&&op.sourceLine===113;
      const color=counted?mint:assigned?amber:'#b5ecff';
      ctx.strokeStyle='rgba(5,10,9,.50)';ctx.lineWidth=active?3.6:2;
      ctx.strokeRect(x-w/2,y-h/2,w,h);
      ctx.strokeStyle=color;ctx.lineWidth=active?2:.95;
      ctx.strokeRect(x-w/2,y-h/2,w,h);
      if(assigned||counted){
        badge(ctx,x,y-h/2-15,'#'+q.id,color,ink);
        if(!counted&&q.id&&!seen.has(q.id)&&cards.length<4){
          cards.push({box:q,k,when:0});
          seen.add(q.id);
        }
      }
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,active?2.6:1.7,0,Math.PI*2);ctx.fill();
    }
    // Until the new association arrives keep the preceding neck close-up
    // in the strip. Its button retains the actual earlier frame and ID.
    if(op.assigned<boxes.length&&previous){
      for(const q of previous.boxes)if(q.id&&!q.done&&!seen.has(q.id)&&cards.length<4){
        cards.push({box:q,k:previous.k,when:0});seen.add(q.id);
      }
    }
    gallery(cards,input,mode);
  };
}

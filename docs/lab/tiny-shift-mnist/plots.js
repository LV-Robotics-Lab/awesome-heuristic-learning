import {graphic} from '../kori-digits/draw.js';
const mint='#88debc',orange='#ff9569',paper='#f1f0e8',faint='#99aba3',dark='#0d120f';
function ramp(v){
  const q=Math.max(-1,Math.min(1,v/120)),a=Math.sqrt(Math.abs(q));
  return 'rgb('+[18+(q>0?115:236)*a,26+(q>0?193:110)*a,23+(q>0?155:78)*a].map(Math.round).join(',')+')';
}
export function cropped(canvas,pixels,dx,dy){
  graphic(canvas,pixels);
  if(!pixels)return;
  const g=canvas.getContext('2d');
  for(let i=0;i<784;++i){
    const x=i%28,y=Math.floor(i/28);
    if(x+dx<0||x+dx>=28||y+dy<0||y+dy>=28){
      g.fillStyle=pixels[i]?orange:'#482a204f';g.fillRect(x*10,y*10,10,10);
    }
  }
}
function frame(canvas){
  const dpr=Math.min(2,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
  canvas.width=w*dpr;canvas.height=h*dpr;
  const g=canvas.getContext('2d');
  g.scale(dpr,dpr);g.fillStyle=dark;g.fillRect(0,0,w,h);
  g.font='12px ui-monospace, monospace';g.textAlign='center';g.textBaseline='middle';
  return {g,w,h};
}
function matrix(g,data,cols,rows,x,y,w,h,colour=ramp){
  const a=w/cols,b=h/rows;
  for(let k=0;k<data.length;k++){
    const i=k%cols,j=Math.floor(k/cols);
    g.fillStyle=colour(data[k]);
    g.fillRect(x+Math.floor(i*a),y+Math.floor(j*b),Math.ceil(a),Math.ceil(b));
  }
}
function dial(g,x,y,r,a,l=1){
  g.strokeStyle='#34413b';g.lineWidth=1;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
  g.fillStyle=g.strokeStyle=a<0?orange:mint;g.lineWidth=Math.max(1.3,r*.095);
  g.globalAlpha=.38+.62*l;g.beginPath();g.moveTo(x,y);
  const dx=x+.82*r*Math.cos(a),dy=y-.82*r*Math.sin(a);
  g.lineTo(dx,dy);g.stroke();
  g.beginPath();g.arc(dx,dy,Math.max(1,r*.09),0,2*Math.PI);g.fill();g.globalAlpha=1;
}
function scores(g,w,h,e,data){
  const gap=w/10,top=Math.max(...data.map(Math.abs))||1,mid=(h-15)/2;
  g.fillStyle='#45564f';g.fillRect(0,mid,w,1);
  data.forEach((s,i)=>{
    const v=mid*.91*s/top;
    g.fillStyle=e.label===i?mint:s<0?'#cb7752':'#7f9b93';
    g.fillRect((i+.18)*gap,mid,gap*.64,-v);
    g.fillStyle=e.label===i?mint:paper;
    g.fillText(i,(i+.5)*gap,h-8);
  });
}
export function plot(canvas,e,batch){
  const {g,w,h}=frame(canvas);
  if(!e||!h||!w)return;
  if(e.missing){
    g.fillStyle=faint;g.fillText('a · b = 0',w/2,h/2);return;
  }
  const k=e.pos;
  if(k<=2){
    const m=k===1?28:32;
    const side=Math.floor(Math.min(h-4,w*.58));
    const x=(w-side)/2,y=(h-side)/2;
    matrix(g,e.pixels,m,m,x,y,side,side,x=>'rgba(238,244,240,'+x/255+')');
    g.strokeStyle=k===1?faint:mint;g.strokeRect(x,y,side,side);
    if(k===2){
      g.setLineDash([2,2]);g.strokeStyle=orange;g.strokeRect(x+side/16,y+side/16,side*7/8,side*7/8);
    }
    g.fillStyle=paper;g.fillText(m,w*.107,h/2);g.fillText(m,w*.893,h/2);
  }else if(k===3){
    const r=Math.min((h-20)/2,w*.185);
    e.angles.forEach((angle,i)=>{
      const x=w*(i+.5)/2;
      dial(g,x,h/2-7,r,angle);g.fillStyle=faint;g.fillText((i?'b ':'a ')+angle.toFixed(2),x,h-9);
    });
  }else if(k===4){
    const cols=e.count/5,s=Math.min((w-32)/cols,h/5);
    for(let j=0;j<5;++j)for(let i=0;i<cols;++i){
      const x=w/2+(i-cols/2)*s;
      g.fillStyle=!i&&j===2?orange:'#4a8973';g.fillRect(x+1,j*s+1,s-2,s-2);
      if(i===0){g.fillStyle=faint;g.fillText(j-2,x-11,(j+.5)*s)}
    }
  }else if(k===5){
    const cols=Math.max(1,Math.floor((w-8)/8)),rows=Math.ceil(e.length/cols);
    g.fillStyle=paper;g.font=Math.min(12,(h-4)/rows)+'px ui-monospace,monospace';
    const bytes=canvas.dataset.key;
    for(let j=0;j<rows;++j)g.fillText(bytes.slice(j*cols,(j+1)*cols),w/2,(j+.5)*h/rows,w-7);
  }else if(k===6)matrix(g,e.weights,e.weights.length/10,10,0,0,w,h);
  else if(k<=9){
    const cols=e.images.length/2===1?2:3,rows=e.images.length/cols,s=Math.max(1,Math.floor(Math.min((w-8)/cols,(h-4)/rows))-2);
    const step=Math.min((w-1)/cols,s+7);
    e.images.forEach((v,i)=>matrix(g,v,32,32,Math.round(w/2+(i%cols-(cols-1)/2)*step-s/2),Math.round(h/2+(Math.floor(i/cols)-(rows-1)/2)*(s+2)-s/2),s,s));
  }else if(k<=11){
    const n=e.angles.length/10,r=Math.min((w-14)/(4*n),h/10);
    e.angles.forEach((a,i)=>{
      dial(g,(i<5*n?w*.255:w*.745)+(i%n-(n-1)/2)*2*r,h*.5+(Math.floor(i/n)%5-2)*2*r,r*.86,a,e.magnitude[i]/120);
    });
  }else if(k===12)matrix(g,e.features,e.features.length/10,10,0,0,w,h);
  else scores(g,w,h,e,batch[13].scores);
}

export function weightView(dialog,model,t){
  const key=model.key,n=key.length;
  const cells=dialog.querySelector('.ts-bytegrid'),header=dialog.querySelector('output');
  dialog.querySelector('pre').textContent="key = b'"+key+"'\nW = [*key] ** c_[11:21]";
  const input=dialog.querySelector('input');
  input.max=n-1;
  function draw(){
    const j=Number(input.value),b=key.charCodeAt(j);
    header.textContent='['+j+']   '+JSON.stringify(key[j])+' → '+b;
    cells.replaceChildren();
    for(let i=0;i<10;++i){
      const result=BigInt.asIntN(64,BigInt(b)**BigInt(i+11));
      const line=document.createElement('div');
      const score=document.createElement('strong');
      score.textContent=result;score.style.color=result<0?orange:mint;
      line.append(i+'   '+b+' ** '+(i+11),score);cells.append(line);
    }
  }
  input.value=0;input.oninput=draw;draw();dialog.showModal();
}

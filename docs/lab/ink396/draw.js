import {steps} from './engine.js';

const orange='#ff673d', paper='#f3f4ed',teal='#9ddacd',soft='#aaafa9',muted='#737972';
function setup(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(window.devicePixelRatio||1,3);
  canvas.width=Math.round(scale*w);canvas.height=Math.round(scale*h);
  const g=canvas.getContext('2d');
  g.scale(scale,scale);
  return {w,h,g};
}
function text(g,label,x,y,size=13,color=soft,align='left'){
  g.font='500 '+size+'px Geist,system-ui,sans-serif';
  g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(label,x,y);
}
function line(g,a,b,color,width=1){
  g.beginPath();g.moveTo(...a);g.lineTo(...b);
  g.lineWidth=width;g.strokeStyle=color;g.stroke();
}
function dot(g,xy,r,color){
  g.fillStyle=color;g.beginPath();g.arc(...xy,r,0,2*Math.PI);g.fill();
}
function fromBytes(s) {
  return s.p?.map(v=>[(v%9-4)*2,(Math.floor(v/9)-4.5)*2]);
}
function stage(s,t) {
  if(s.output)return t('Generated image','生成结果');
  if(s.d)return t('Distance to stroke','到笔画的距离');
  if(s.z)return t('Slant & stretch','倾斜与拉伸');
  if(s.q)return t('Cubic spline','三次样条');
  if(s.knots)return t('Moved points','扰动后的控制点');
  if(s.base)return t('Control points','控制点');
  if(s.steps)return t('Noise step ','降噪 ')+s.steps+' / 6';
  if(s.p)return t('Nine bytes','九个字节');
  if(s.key)return t('Select a glyph','选择字形');
  return s.x?t('Initial noise','初始噪声'):t('Digit generator','生成手写数字');
}

// While the noise contracts, draw a diagnostic preview of the perturbed
// knots. It never feeds the generator. The solid curve first appears at zoom.
export function sheet(canvas,s,c,model,t) {
  const {w,h,g}=setup(canvas);
  if(w<5||h<5)return;
  const side=Math.min(w,h-28),left=(w-side)/2,top=(h-side-25)/2,dx=side/28;
  const xy=([x,y])=>{
    const u=s.z?x/(1+s.h/10)-y*(s.a/5+.1):x;
    return [left+dx*(u+model.center+.5),top+dx*(y+model.center+.5)];
  };
  g.fillStyle='#0e100f';
  g.beginPath();g.roundRect(left,top,side,side,8);g.fill();
  g.save();g.clip();
  if(s.output||s.d){
    const pixels=document.createElement('canvas');pixels.width=pixels.height=28;
    const ctx=pixels.getContext('2d'),img=ctx.createImageData(28,28);
    for(let i=0;i<784;i++){
      const v=s.output?Math.floor(s.output[i]*255):Math.floor(255*Math.exp(-.35*s.d[i]));
      img.data.set(s.output?[v,v,v,255]:[v,Math.round(.48*v),Math.round(.29*v),255],4*i);
    }
    ctx.putImageData(img,0,0);
    g.imageSmoothingEnabled=false;
    g.drawImage(pixels,left,top,side,side);
  }else{
    g.fillStyle='#313532';
    for(let r=0;r<28;r++)for(let k=0;k<28;k++){
      g.fillRect(left+(k+.5)*dx-.65,top+(r+.5)*dx-.65,1.3,1.3);
    }
    const base=s.base||fromBytes(s);
    if(base){
      const motion=base.map(([x,y],i)=>[x+model.jitter*s.x[i],y+model.jitter*s.x[i+9]]);
      const points=s.knots||(s.base?base:motion);
      if(s.z){
        for(let z=-12;z<=12;z+=4)line(g,xy([z,-15]),xy([z,15]),'#274239');
      }
      for(let i=0;i<9;i++){
        if(!s.q&&points!==base)line(g,xy(base[i]),xy(points[i]),'#487267',1.2);
        dot(g,xy(base[i]),Math.max(1.7,dx*.25),teal);
      }
      if(s.q){
        for(let i=1;i<s.q.length;i++){
          line(g,xy(s.q[i-1]),xy(s.q[i]),paper,Math.max(1.7,dx*.24));
        }
        for(const q of s.q)dot(g,xy(q),1.25,paper);
      }else{
        g.setLineDash([3,3]);
        for(let i=1;i<9;i++)line(g,xy(points[i-1]),xy(points[i]),'#ff8966',1.4);
        g.setLineDash([]);
      }
      points.forEach((p,i)=>{
        const pos=xy(p);
        dot(g,pos,Math.max(dx*.47,3),orange);
        if(!s.q&&w>=166)text(g,i+1,pos[0],pos[1]+.15,Math.max(9,dx*.67),'#150d09','center');
      });
    }else text(g,c,w/2,top+side/2,side*.64,'#363934','center');
  }
  g.restore();
  const caption=stage(s,t);
  text(g,caption,w/2,h-10,w<170?12:14,s.output?teal:paper,'center');
  canvas.setAttribute('aria-label',t('Digit ','数字 ')+c+' · '+caption);
}

// Each horizontal sample is the exact vector after one execution of the update.
export function signals(canvas,s,trail,t){
  const {w,h,g}=setup(canvas);
  if(w<5||h<5)return;
  const pad=w<160?0:2,fs=w<162?11:13;
  const title=t('Noise','噪声');
  text(g,title,pad,10,fs+1,paper);
  text(g,'−',w-49,10,fs,teal);
  text(g,'0',w-29,10,fs,muted);
  text(g,'+',w-5,10,fs,orange,'center');
  const lh=(h-46)/7,dx=(w-21)/21;
  for(let j=0;j<7;j++){
    const v=trail[j],y=23+j*lh;
    text(g,j||'in',pad,y+lh/2,fs,j===trail.length-1?paper:muted);
    for(let k=0;k<21;k++){
      const z=v?.[k]||0;
      g.fillStyle=v?(z<0?teal:orange):'#2b302d';
      g.globalAlpha=v ? .08+.92*Math.min(Math.abs(z)/10,1) : .65;
      g.fillRect(19+dx*k,y,Math.max(.5,dx-1),lh-2);
      g.globalAlpha=1;
    }
  }
  for(const [x,n,label] of [[0,9,'x'],[9,9,'y'],[18,3,'a h w']]){
    const a=19+dx*x, b=19+dx*(x+n)-1;
    line(g,[a,h-20],[b,h-20],muted);
    text(g,n===3&&w<195?'⋯':label,(a+b)/2,h-9,fs,soft,'center');
  }
  canvas.title=t('Rows show the input and updates at s = ','各行依次为输入和更新结果，s = ')+steps.join(', ');
  canvas.setAttribute('aria-label',s.x?'X = '+Array.from(s.x,v=>v.toFixed(2)).join(', '):title);
}

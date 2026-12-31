const hot='#ff986d',mint='#7ee3ba';
export function drawInput(canvas,pixels,geom,row){
  const c=canvas.getContext('2d'),n=canvas.width,w=Math.sqrt(pixels.length),side=n/w;
  c.fillStyle='#0d120f';c.fillRect(0,0,n,n);
  for(let i=0;i<pixels.length;i++){
    const a=pixels[i],x=i%w,y=i/w|0;
    c.fillStyle=a?'rgb('+(18+.88*a)+' '+(23+.88*a)+' '+(20+.87*a)+')':'#161e19';
    c.fillRect(x*side,y*side,side-1,side-1);
  }
  if(!geom)return;
  if(row){
    c.fillStyle='rgb(255 151 103 / .52)';
    c.fillRect(side*(row.to%w),side*(row.to/w|0),side*(row.from-row.to+1),side);
  }
  const x=(geom.cx+.5)*side,y=(geom.cy+.5)*side;
  c.setLineDash([10,7]);c.lineWidth=3;c.strokeStyle='#477e71';
  c.beginPath();c.moveTo(x,0);c.lineTo(x,n);c.stroke();
  c.setLineDash([]);c.strokeStyle=hot;
  c.beginPath();c.moveTo(x-y*geom.skew,0);c.lineTo(x+(n-y)*geom.skew,n);c.stroke();
  c.fillStyle=hot;c.strokeStyle='#101b14';c.beginPath();c.arc(x,y,10,0,Math.PI*2);c.fill();c.stroke();
}
export function drawFeatures(canvas,bins,index){
  const c=canvas.getContext('2d'),w=canvas.width/16,h=canvas.height/8;
  const peak=bins?Math.max(1,...bins):1;
  c.fillStyle='#111a15';c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle=mint;
  for(let i=0;i<128;i++){
    const x=i>>3,y=i%8;
    c.globalAlpha=.075+.92*Math.sqrt((bins?.[i]||0)/peak);
    c.fillRect(w*x+1,h*y+1,w-(x%4===3?5:2),h-2);
  }
  c.globalAlpha=1;
  if(index==null)return;
  c.strokeStyle=hot;c.lineWidth=4;
  c.strokeRect(w*(index>>3)+2,h*(index%8)+2,w-4,h-4);
}
export function heatIndex(e){
  const r=e.currentTarget.getBoundingClientRect();
  return 8*Math.min(15,Math.max(0,Math.floor(16*(e.clientX-r.left)/r.width)))+
    Math.min(7,Math.max(0,Math.floor(8*(e.clientY-r.top)/r.height)));
}
export const fmt=v=>v==null?'—':v===0?'0':v.toExponential(2);
export function scorePlot(el,t){
  const rows=Array.from({length:10},(_,i)=>{
    const button=document.createElement('button');
    button.innerHTML='<b>'+i+'</b><span><i></i></span><output>—</output>';el.append(button);
    return button;
  });
  return function paint(scores,active){
    const max=scores?Math.max(...scores.map(Math.abs),1):1;
    rows.forEach((b,i)=>{
      const n=scores?.[i],width=50*Math.abs(n||0)/max;
      b.disabled=!scores;
      b.classList.toggle('ft-best',scores!=null&&n===Math.max(...scores));
      b.setAttribute('aria-pressed',String(i===active));
      const bar=b.querySelector('i');bar.style.width=width+'%';bar.style.left=(n<0?50-width:50)+'%';
      bar.style.background=n<0?'#b5947d':mint;
      b.lastElementChild.textContent=fmt(n);
      b.title=n==null?'':t('Digit ','数字 ')+i+' · S['+(9-i)+'] = '+n;
    });
  };
}

// A spectrum is sampled on the exact released wavelength grid. Values are
// never interpolated for picking. Only the author's own shift branch resamples.
export function plot(canvas,onPick,signal){
  const context=canvas.getContext('2d');
  const pad=43,right=15,top=13,bottom=27;
  let state=null;
  function paint(next){
    state=next;
    if(!state||signal.aborted)return;
    const {wavelengths,bands,original,intervention,current,selected,hit,spike}=state;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(width<=pad+right||height<=top+bottom)return;
    const scale=Math.min(devicePixelRatio||1,3);
    if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
      canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    }
    const ctx=context,N=original.length;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,width,height);
    const values=[...original,...(intervention||[]),...(current||[])];
    const lo=Math.min(...values),hi=Math.max(...values),range=hi-lo||1;
    const a=lo-.045*range,b=hi+.045*range;
    const xof=i=>pad+i/(N-1)*(width-right-pad);
    const yof=v=>top+(b-v)/(b-a)*(height-top-bottom);
    const path=(x,y,X,Y,col,w=1,dash=[])=>{
      ctx.strokeStyle=col;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
    };
    ctx.font='11px ui-monospace, Menlo, Consolas, monospace';
    const by=height-bottom;
    for(const [rank,band] of bands.entries()){
      const indexes=[];
      for(let i=0;i<wavelengths.length;i++){
        if(wavelengths[i]>=band.start_nm&&wavelengths[i]<=band.end_nm)indexes.push(i);
      }
      if(!indexes.length)continue;
      const x=xof(Math.max(0,indexes[0]-.5)),end=xof(Math.min(N-1,indexes.at(-1)+.5));
      ctx.fillStyle=hit?'#ee88543b':'#d6b29119';
      ctx.fillRect(x,top,end-x,by-top);
      path(x,top,end,top,hit?'#ee8956':'#aa8973',1.5);
      ctx.fillStyle=hit?'#ffac75':'#c79d7f';
      ctx.textAlign='center';
      ctx.fillText(String(rank+1),(x+end)/2,top-3);
    }
    const xticks=width<355?2:4;
    ctx.textBaseline='middle';
    for(let k=0;k<=xticks;k++){
      const x=xof(k/xticks*(N-1));
      path(x,top,x,by,'#a6cdba1c',.75);
      ctx.textAlign=k===xticks?'right':k===0?'left':'center';
      ctx.fillStyle='#b6bfb8';
      const nm=wavelengths[0]+(wavelengths[N-1]-wavelengths[0])*k/xticks;
      ctx.fillText(Math.round(nm)+(k===xticks?' nm':''),x,by+15);
    }
    const yticks=height>164?4:2;
    for(let k=0;k<=yticks;k++){
      const v=lo+(hi-lo)*k/yticks,y=yof(v);
      path(pad,y,width-right,y,'#cbddd821',.8);
      ctx.textAlign='right';ctx.fillStyle='#acb6af';
      ctx.fillText(v.toFixed(2),pad-6,y);
    }
    ctx.textBaseline='alphabetic';
    function curve(data,color,weight,dash=[]){
      ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.lineJoin='round';ctx.setLineDash(dash);
      ctx.beginPath();data.forEach((y,i)=>ctx.lineTo(xof(i),yof(y)));ctx.stroke();
    }
    curve(original,'#c2d2c9',1.5,[3,3]);
    if(intervention)curve(intervention,'#ff995f',1.7);
    if(current)curve(current,'#7de8b9',2.2);
    if(spike!==undefined&&spike!==selected)path(xof(spike),top,xof(spike),by,'#ff995fa8',1,[3,2]);
    const xpos=xof(selected),z=(current||intervention||original)[selected],ypos=yof(z);
    path(xpos,top,xpos,by,'#f8fff1aa',1,[2,3]);
    ctx.fillStyle='#1e2a20';ctx.strokeStyle=current?'#7de8b9':intervention?'#ff995f':'#d9e6de';
    ctx.lineWidth=2;ctx.setLineDash([]);ctx.beginPath();ctx.arc(xpos,ypos,4.5,0,2*Math.PI);ctx.fill();ctx.stroke();
    canvas.setAttribute('aria-valuenow',String(selected));
    canvas.setAttribute('aria-valuemax',String(N-1));
    canvas.setAttribute('aria-valuetext',wavelengths[selected].toFixed(2)+' nm · '+z.toFixed(6));
  }
  function choose(e){
    if(!state)return;
    const box=canvas.getBoundingClientRect(),n=state.wavelengths.length;
    const x=(e.clientX-box.left-pad)/(box.width-pad-right);
    onPick(Math.max(0,Math.min(n-1,Math.round(x*(n-1)))));
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);choose(e);
  };
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))choose(e)};
  canvas.onkeydown=e=>{
    if(!state)return;
    const max=state.wavelengths.length-1;
    const inc=({ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,PageUp:10,PageDown:-10,
      Home:-max,End:max})[e.key];
    if(inc==null)return;
    e.preventDefault();onPick(Math.min(max,Math.max(0,state.selected+inc)));
  };
  const obs=new ResizeObserver(()=>paint(state));
  obs.observe(canvas);
  signal.addEventListener('abort',()=>obs.disconnect(),{once:true});
  return paint;
}

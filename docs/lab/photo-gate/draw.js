export const signed=x=>(x>0?'+':'')+x.toFixed(3);
export function rgb(canvas,payload,w){
  const bytes=atob(payload),g=canvas.getContext('2d');
  canvas.width=canvas.height=w;
  const out=g.createImageData(w,w);
  for(let i=0;i<w*w;i++){
    for(let j=0;j<3;j++)out.data[i*4+j]=bytes.charCodeAt(i*3+j);
    out.data[i*4+3]=255;
  }
  g.putImageData(out,0,0);
}

export function heat(canvas,data){
  canvas.width=canvas.height=30;
  const g=canvas.getContext('2d'),output=g.createImageData(30,30);
  const min=Math.min(...data),range=Math.max(...data)-min||1;
  const ramp=[[17,30,44],[21,75,81],[66,155,134],[194,219,147],[255,184,96],[246,89,39]];
  data.forEach((v,i)=>{
    const value=(ramp.length-1)*(v-min)/range,k=Math.min(ramp.length-2,Math.floor(value)),a=value-k;
    for(let j=0;j<3;j++)output.data[i*4+j]=ramp[k][j]*(1-a)+ramp[k+1][j]*a;
    output.data[i*4+3]=255;
  });
  g.putImageData(output,0,0);
}

export function shadeGrid(buttons,e,selected,label){
  const data=e.pooled||e.cells.map(cell=>cell.score),peak=Math.max(...data.map(Math.abs))||1;
  buttons.forEach((button,i)=>{
    const x=data[i],alpha=.13+.65*Math.abs(x)/peak;
    const tint=e.pooled?'76,121,126':x>0?'180,76,37':'26,118,112';
    button.style.backgroundColor='rgba('+tint+','+alpha+')';
    button.textContent=e.pooled?x.toFixed(1):signed(x);
    button.title=label+' '+(i+1)+' · '+x.toPrecision(6);
    button.setAttribute('aria-pressed',String(i===selected));
    button.disabled=!!e.pooled;
  });
}

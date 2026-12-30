// Primitive artwork only. These helpers have no clock or simulation state.
export const light='#e4f8fc',peer='#9be7f3',orange='#ff9e5e',mint='#74ead5';
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

export function withPose(g,x,y,angle,scale,draw){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);
  draw();
  g.restore();
}

export function linear(g,x1,y1,x2,y2,...colors){
  const gradient=g.createLinearGradient(x1,y1,x2,y2);
  for(let i=0;i<colors.length;i++)gradient.addColorStop(i/(colors.length-1),colors[i]);
  return gradient;
}

export function beam(g,x,y,r,color){
  const fog=g.createRadialGradient(x,y,0,x,y,r);
  fog.addColorStop(0,color);fog.addColorStop(1,'transparent');
  g.fillStyle=fog;g.fillRect(x-r,y-r,r*2,r*2);
}

export function path(g,points,fill,stroke,width=1){
  g.beginPath();
  for(const [i,p] of points.entries()){
    if(!i)g.moveTo(...p);
    else if(p.length===2)g.lineTo(...p);
    else if(p.length===4)g.quadraticCurveTo(...p);
    else g.bezierCurveTo(...p);
  }
  if(fill){g.closePath();g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}

export function line(g,x,y,u,v,color,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}

export function disk(g,x,y,w,h,color,stroke,width=1){
  g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);
  if(color){g.fillStyle=color;g.fill()}
  if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}
}

export function box(g,x,y,w,h,r,color,edge){
  g.beginPath();g.roundRect(x,y,w,h,r);
  if(color){g.fillStyle=color;g.fill()}
  if(edge){g.strokeStyle=edge;g.lineWidth=1;g.stroke()}
}

export function text(g,s,x,y,color=light,align='center',size=11){
  g.font='600 '+size+'px ui-monospace,Menlo,Consolas,monospace';
  g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y);
}

export function dashed(g,d,fn){g.save();g.setLineDash(d);fn();g.restore()}

export function arrow(g,x,y,u,v,color,width=1.7){
  const length=Math.hypot(u,v);
  if(length<1)return;
  const size=clamp(length*.24,2,6);
  withPose(g,x,y,Math.atan2(v,u),1,()=>{
    line(g,0,0,Math.max(0,length-size*.6),0,color,width);
    path(g,[[length,0],[length-size,size*.6],[length-size,-size*.6]],color);
  });
}

export function trail(g,points,color,alt=false){
  if(points.length<2)return;
  const trace=()=>path(g,points,null,color,alt?1.4:1.8);
  if(alt)dashed(g,[3,3],trace);else trace();
  points.forEach(([x,y],i)=>{
    if(i%4===0)disk(g,x,y,1.8,1.8,color);
  });
}

export function jet(g,x,y,size,length,shade='#ff842e'){
  if(length<1)return;
  const taper=(top,span,fill)=>{
    path(g,[[x-top,y],[x-top*1.4,y+span*.35,x,y+span],
      [x+top*1.4,y+span*.35,x+top,y]],fill);
  };
  beam(g,x,y+length*.34,Math.max(size*2,length*.64),shade+'8c');
  taper(size,length,linear(g,0,y,0,y+length,'#fff8be',shade,shade+'35'));
  taper(size*.58,length*.66,linear(g,0,y,0,y+length*.66,'#e1fcff','#fff2aa','#ffd174'));
}

export function frame(g,x,y,w,h,color,width=1){
  const z=Math.min(6,w/3,h/3);
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const u=x+w*sx/2,v=y+h*sy/2;
    path(g,[[u-z*sx,v],[u,v],[u,v-z*sy]],null,color,width);
  }
}

// Crosshair at the controller's last noisy position sample. The short segment
// connects it to the true point at acquisition, before the integration step.
export function sample(g,observation,project){
  if(!observation)return;
  const [x,y]=project(observation.truth),[u,v]=project(observation.measured);
  line(g,x,y,u,v,'#172f47',2.8);line(g,x,y,u,v,'#ffec76',1.25);
  disk(g,u,v,5,5,'#172f4752','#172f47',2.8);
  disk(g,u,v,5,5,null,'#ffec76',1.1);
  line(g,u-8,v,u+8,v,'#ffec76',1.2);line(g,u,v-8,u,v+8,'#ffec76',1.2);
}

// Deterministic positions for static texture details only.
export function grain(i){
  const f=Math.sin(i*143.2+301.7)*7144.07;
  return f-Math.floor(f);
}

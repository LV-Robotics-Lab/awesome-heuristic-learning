// Optional read-only inspector for top-camera basketball images. This
// duplicates policy.vision's orange mask and four-neighbour connectivity
// for display. The actual selected xy comes from the running policy.locate.
// Neither this file nor the annotations are loaded by the controller.
const W=384;
export function orange(rgb){
  const m=new Uint8Array(W*W);
  for(let y=0;y<W;y++){
    if(!(y>.085*W&&y<.535*W))continue;
    for(let x=0;x<W;x++){
      if(!(x>.07*W&&x<.96*W))continue;
      const i=W*y+x,r=rgb[3*i],g=rgb[3*i+1],b=rgb[3*i+2];
      if(r>140&&g>50&&g<180&&r-g>65&&g-b>45)m[i]=1;
    }
  }
  const groups=[];
  for(let i=0;i<m.length;i++){
    if(!m[i])continue;
    let sx=0,sy=0,left=W,top=W,right=0,bottom=0;
    m[i]=0;
    const nodes=[i];
    for(let j=0;j<nodes.length;j++){
      const p=nodes[j],x=p%W,y=(p-x)/W;
      sx+=x;sy+=y;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
      for(const v of [p-W,p+W,p-1,p+1])if(m[v]){nodes.push(v);m[v]=0}
    }
    const count=nodes.length;
    if(count>=4)groups.push({nodes,stats:[count,sx/count,sy/count,left,right,top,bottom]});
  }
  return groups.sort((a,b)=>{
    for(let i=0;i<7;i++)if(a.stats[i]!==b.stats[i])return b.stats[i]-a.stats[i];
    return 0;
  });
}

export function locate(rgb,point){
  if(!point)return;
  const parts=orange(rgb);
  if(!parts.length)return;
  // Inverse of policy.world at the assumed 0.032 m height.
  const f=192/Math.tan(Math.PI/8)/(1.5-.032),x=191.5+point[0]*f,y=191.5-(point[1]-.5)*f;
  const [,u,v]=parts[0].stats;
  if(Math.hypot(x-u,y-v)>1e-7)return;
  return {x,y,point,parts};
}

export function magnify(ctx,item,t){
  const {x,y,point,parts}=item.detection;
  // A 48-pixel neighbourhood at integer magnification. Preserve the
  // unmodified image in item.rgb. The original can be restored in one click.
  const side=48,L=Math.round(x)-24,T=Math.round(y)-24;
  const clusters=new Uint8Array(W*W);
  for(const [j,part] of parts.entries())for(const i of part.nodes)clusters[i]=j===0?1:2;
  const rgb=item.rgb;
  ctx.save();
  ctx.fillStyle='#151c18';ctx.fillRect(0,0,W,W);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const k=L+i+W*(T+j),flag=clusters[k];
    const r=rgb[k*3],g=rgb[k*3+1],b=rgb[k*3+2];
    ctx.fillStyle=flag===1?'#ffad50':flag===2?'#5bcee1':'rgb('+r+','+g+','+b+')';
    ctx.globalAlpha=flag?1:.38;ctx.fillRect(8*i,8*j,8,8);
  }
  ctx.globalAlpha=1;
  const cx=8*(x-L+.5),cy=8*(y-T+.5);
  ctx.beginPath();ctx.arc(cx,cy,6,0,2*Math.PI);
  ctx.moveTo(cx-15,cy);ctx.lineTo(cx+15,cy);
  ctx.moveTo(cx,cy-15);ctx.lineTo(cx,cy+15);
  ctx.lineWidth=5;ctx.strokeStyle='#1a211f';ctx.stroke();
  ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();
  ctx.fillStyle='#141b19';ctx.fillRect(0,0,W,53);ctx.fillRect(0,W-76,W,76);
  ctx.font='bold 22px system-ui,sans-serif';
  ctx.fillStyle='#ffad50';ctx.fillText(t('Selected ','入选 ')+parts[0].stats[0]+' px',11,32);
  const remaining=parts.slice(1).reduce((s,p)=>s+p.stats[0],0);
  ctx.fillStyle='#5bcee1';ctx.fillText(t('Other ','其他 ')+remaining+' px',213,32);
  ctx.font='21px monospace';ctx.fillStyle='#fff';
  ctx.fillText(t('Centre ','质心 ')+x.toFixed(2)+', '+y.toFixed(2)+' px',12,338);
  ctx.fillStyle='#c4e9d7';
  ctx.fillText('xy '+point.map(v=>(1000*v).toFixed(2)).join(', ')+' mm',12,367);
  ctx.restore();
}

// Display in the 512-unit physics frame. None of these overlays enters the
// separate 96 px sensor buffer. Only computed candidates can reach this view.
const policy='#ce4d15',pointer='#7640ca',tau=2*Math.PI;
const truss=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
function board(canvas){
  const c=canvas.getContext('2d');
  c.save();c.setTransform(canvas.width/512,0,0,canvas.height/512,0,0);
  c.lineCap=c.lineJoin='round';
  return c;
}
function line(c,ps,color,width=2,dash=[]){
  c.beginPath();c.setLineDash(dash);
  for(const [i,p] of ps.entries())i?c.lineTo(...p):c.moveTo(...p);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function dot(c,[x,y],r,ink,edge='#fff',width=2){
  c.beginPath();c.arc(x,y,r,0,tau);
  if(ink){c.fillStyle=ink;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
function arrow(c,a,b,color,dash=[5,4],radius=16){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(len<radius+4)return;
  const x=(b[0]-a[0])/len,y=(b[1]-a[1])/len;
  const point=(s,d=0)=>[a[0]+x*s-y*d,a[1]+y*s+x*d];
  line(c,[point(radius),point(len-7)],'#ffffffe0',5,dash);
  line(c,[point(radius),point(len-7)],color,2.7,dash);
  if(len<radius+25)return;
  line(c,[point(len-17,5),point(len-8),point(len-17,-5)],'#fff',5);
  line(c,[point(len-17,5),point(len-8),point(len-17,-5)],color,2.8);
}
function drawTag(c,point,tag){
  const [x,y]=point;
  c.font='bold 15px ui-monospace, monospace';c.textAlign='center';c.textBaseline='middle';
  c.lineWidth=4;c.strokeStyle='#fffcf0';c.fillStyle='#623712';
  const p=[Math.max(21,Math.min(491,x)),y<29?y+19:y-19];
  c.strokeText(tag,...p);c.fillText(tag,...p);
}

export function drawContacts(canvas,s){
  if(s.op.key==='step'||!s.center)return;
  const c=board(canvas),mid=s.center;
  if(s.raw&&!s.axis){
    const a=Math.atan2(s.raw[1],s.raw[0]);
    arrow(c,mid,[mid[0]+80*Math.cos(a),mid[1]+80*Math.sin(a)],policy,[],1);
  }
  if(s.axis&&!s.rows.length){
    const [x,y]=mid,[u,v]=s.axis;
    const [a,b]=s.vision?[u,v]:[-v,u];
    arrow(c,mid,[x+80*a,y+80*b],policy,[],1);
  }
  dot(c,mid,4.7,policy);
  const point=s.rows.find(r=>r.i===(s.selected??s.active));
  if(s.angles&&s.op.key==='angle'){
    const a=Math.atan2(s.physical[1]-mid[1],s.physical[0]-mid[0]);
    const d=s.angles.reduce((v,x)=>Math.abs(x)<Math.abs(v)?x:v);
    const p=t=>[mid[0]+55*Math.cos(t),mid[1]+55*Math.sin(t)];
    line(c,[mid,p(a)],'#72afff');
    line(c,Array.from({length:24},(_,i)=>p(a+d*i/23)),policy,3.5);
    line(c,[mid,p(a+d)],policy);
  }
  for(const row of s.rows){
    if(row.i<0||row===point)continue;
    dot(c,row.point,4.7,'#fff0ac','#775124');
  }
  if(point&&point.i!==-1){
    line(c,[mid,point.point],'#ffe17b',2,[4,5]);
    dot(c,point.point,9.7,s.selected==null?'#fff9ea':'#fbc032','#5a3918',2.2);
    dot(c,point.point,4.5,'#653515');
    drawTag(c,point.point,'Q'+point.i);
  }
  if(s.proposal){
    const b=s.target||s.proposal;
    arrow(c,s.physical,b,policy);
    if(!s.target)dot(c,b,6.9,'#fff6e1',policy,2.5);
  }else if(point?.target&&point.i>=0){
    arrow(c,s.physical,point.target,'#9a7442',[2,6]);
    dot(c,point.target,5.8,null,'#9a7442',2);
  }
  c.restore();
}

// Compute both after-states with the separate world before drawing. Dashes
// point to the requested XY. Solid lines join the ten measured disc positions.
export function comparison(canvas,s,point,pair){
  const c=board(canvas),a=s.physical.slice(0,2);
  c.clearRect(0,0,512,512);
  if(!pair){
    if(point){arrow(c,a,point,pointer);dot(c,point,7,null,pointer,3)}
    c.restore();return;
  }
  for(const [i,{state,action,track}] of pair.entries()){
    const color=i?pointer:policy;
    c.save();
    c.translate(state[4],state[5]);c.rotate(state[6]);
    line(c,[...truss,truss[0]],color,2.6,i?[7,4]:[]);
    c.restore();
    arrow(c,a,action,color);
    dot(c,action,7,'#fff',color,3);
    const [x,y]=action;
    line(c,[[x-3,y],[x+3,y]],color);
    line(c,[[x,y-3],[x,y+3]],color);
    line(c,[a,...track],color,4);
    for(const p of track)dot(c,p,2.1,color,'#fff',.9);
    dot(c,state,15,color+'26',color,2.7);
  }
  c.restore();
}

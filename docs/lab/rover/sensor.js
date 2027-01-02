// The camera signal is one bottom edge per angular bin, not RGB. Only dots
// and the bearing bracket represent observations. The room is context.
const rad=Math.PI/180;
const rects=[
  [138,272,317,350,'table',59],[251,222,317,272,'table',59],
  [0,0,146,104,'sofa',63],[239,0,317,83,'round',44]
];
const colors={wall:['#b9cbc8','#dce7e4'],sofa:['#377674','#67a69b'],
  round:['#aa6d48','#d69d67'],table:['#aa6d48','#d69d67'],walker:['#754466','#b1779d']};
export function project(f,a){
  const x=f.x,y=f.y,dx=Math.cos(a),dy=Math.sin(a);
  const wallX=((dx>0?317:0)-x)/dx,wallY=((dy>0?350:0)-y)/dy;
  let dist=Math.min(wallX,wallY),name='wall',height=215,shade=Number(wallY<wallX);
  for(const [x0,y0,x1,y1,k,h] of rects){
    const u=(x0-x)/dx,w=(x1-x)/dx,v=(y0-y)/dy,z=(y1-y)/dy;
    const tx=Math.min(u,w),ty=Math.min(v,z),near=Math.max(tx,ty);
    if(near>0&&near<dist&&near<=Math.min(Math.max(u,w),Math.max(v,z))){
      dist=near;name=k;height=h;shade=Number(tx>ty);
    }
  }
  if(f.person_active){
    const u=f.person_x-x,v=f.person_y-y,t=u*dx+v*dy,d=u*u+v*v-t*t;
    if(t>0&&d<225){
      const h=t-Math.sqrt(225-d);
      if(h<dist){name='walker';height=142;dist=h;shade=Number(u*dy>v*dx)}
    }
  }
  return {dist,name,height,shade};
}
export function sensor(canvas,pick){
  const c=canvas.getContext('2d');
  const W=640,H=480,w=W/60;
  canvas.width=W;canvas.height=H;
  canvas.onclick=e=>{
    const box=canvas.getBoundingClientRect();
    pick(Math.min(60,Math.max(0,Math.round((e.clientX-box.left)/box.width*60))));
  };
  const band=(x,y,b,h,col)=>{c.fillStyle=col;c.fillRect(x,y,b,h)};
  function draw(s){
    const f=s.frame,phi=f.phi_deg*rad;
    band(0,0,W,H/2,'#f6f5eb');band(0,H/2,W,H/2,'#ecddc0');
    for(let j=0;j<=60;j++){
      const edge=j*w-w/2;
      const {dist,name,height,shade}=project(f,phi+(j-30)*rad*64/60);
      const proj=h=>H*(.5+Math.atan((50-h)/dist)/rad/50.2);
      const y=proj(0),top=proj(height);
      band(edge,top,w+1,y-top,colors[name][shade]);
      if(name==='wall')band(edge,proj(9),w+1,y-proj(9),'#95a9a3');
      else if(name==='table'||name==='round')band(edge,top,w+1,proj(height-6)-top,'#ebbb83');
      else if(name==='walker')band(edge,proj(54),w+1,y-proj(54),'#494258');
    }
    if(f.target_visible){
      const m=W*(.5+f.target_bearing_deg/64),d=W*f.target_ang_size_deg/64;
      band(m-d/2,145,d,8,'#087451');
      band(m-d/2,138,5,30,'#087451');band(m+d/2-5,138,5,30,'#087451');
      band(m-4,132,8,33,'#087451');
    }
    const k=s.column;
    band(k*w-7,0,14,H,'#ffffeb6b');
    for(const [rows,col,offset,size] of [[s.pred,'#006896',-3,4.6],[f.columns_base_row,'#fa5429',3,5.6]]){
      if(!rows)continue;
      for(const [i,y] of rows.entries()){
        if(y<0)continue;
        const y0=Math.max(7,Math.min(H-7,y*H));
        c.lineWidth=1.7;c.strokeStyle='#fff';c.fillStyle=col;c.beginPath();
        c.arc(i*w+offset,y0,i===k?size+3:size,0,Math.PI*2);c.fill();c.stroke();
      }
    }
    const centre=k*w;
    band(centre-1,12,2,80,'#18272e');
    c.fillStyle='#18272e';c.beginPath();c.moveTo(centre,108);c.lineTo(centre-8,90);c.lineTo(centre+8,90);c.fill();
  }
  return draw;
}

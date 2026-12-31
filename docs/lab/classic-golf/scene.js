// A planar instrument view. Positions and rotations come from env.unwrapped.state.
// The simulation and the policy never read these pixels.
import {brief,metric,metricName,sign,torque} from './details.js';

const ink='#0b1a21',white='#eef4e9',cool='#8ceacc',hot='#ff8250',gold='#ffcc7f',blue='#9fc8dd';
const tau=2*Math.PI;
export function scene(canvas,t){
  const c=canvas.getContext('2d',{alpha:false});
  let w,h,scale,last;
  const save=fn=>{c.save();fn();c.restore()};
  function path(points,fill,line,lw=1){
    c.beginPath();
    points.forEach(([x,y],n)=>n?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=lw;c.stroke()}
  }
  const stroke=(p,color,width)=>path(p,null,color,width);
  function rect(x,y,a,b,fill,r=0){
    c.beginPath();if(r)c.roundRect(x,y,a,b,r);else c.rect(x,y,a,b);
    c.fillStyle=fill;c.fill();
  }
  function circle(x,y,r,color,line,lw=1){
    c.beginPath();c.arc(x,y,r,0,tau);
    if(color){c.fillStyle=color;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=lw;c.stroke()}
  }
  function label(txt,x,y,color=white,size=12,align='left'){
    c.fillStyle=color;c.textAlign=align;
    c.font='500 '+size+'px ui-monospace, Menlo, monospace';
    c.fillText(txt,x,y);
  }
  function gradient(a,b,y=0,y2=h){
    const g=c.createLinearGradient(0,y,0,y2);g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  function arrow(x,y,dx,dy,color,width=2,head=8){
    const dir=Math.atan2(dy,dx),span=Math.hypot(dx,dy);
    if(span<2)return;
    save(()=>{
      c.translate(x,y);c.rotate(dir);
      stroke([[0,0],[span-head*.75,0]],color,width);
      path([[span,0],[span-head,-head*.54],[span-head,head*.54]],color);
    });
  }
  function rotation(x,y,r,a){
    if(a==null||Math.abs(a)<.005)return;
    const ccw=a>0,d=ccw?-1:1,start=-.25*Math.PI,stop=start+d*(.15+Math.min(3.6,Math.sqrt(Math.abs(a))*2.5));
    c.beginPath();c.strokeStyle=gold;c.lineWidth=2;c.arc(x,y,r,start,stop,ccw);c.stroke();
    arrow(x+r*Math.cos(stop),y+r*Math.sin(stop),-8*d*Math.sin(stop),8*d*Math.cos(stop),gold,1,7);
  }
  function rack(){
    rect(0,0,w,h,gradient('#162733','#152129'));
    const g=c.createRadialGradient(w*.51,h*.47,10,w*.51,h*.47,Math.max(w,h)*.64);
    g.addColorStop(0,'#27535e77');g.addColorStop(1,'#0c171e77');rect(0,0,w,h,g);
    const unit=Math.max(18,Math.min(34,h/9));
    for(let x=w/2%unit;x<w;x+=unit)for(let y=h/2%unit;y<h;y+=unit)circle(x,y,1,'#b4dae31d');
  }
  function hub(x,y,r,body=hot){
    circle(x,y+2,r*1.14,'#071116a0');circle(x,y,r,ink,'#617e89',1.3);
    circle(x,y,r*.72,body);circle(x,y,r*.45,'#304952');
    circle(x,y,r*.24,white);
  }
  function link(a,b,lw,color,ghost=false){
    if(!ghost){
      stroke([a,b],'#06151ca6',lw+5);
      stroke([a,b],'#354e55',lw+2);
    }
    stroke([a,b],color,lw);
    if(!ghost)stroke([[a[0]-1,a[1]-1],[b[0]-1,b[1]-1]],'#ffffff40',Math.max(1,lw*.26));
  }

  function swing(k,cur){
    rack();
    const ac=k==='acro',L=ac?Math.min(w*.205,h*.205):Math.min(w*.28,h*.37);
    const base=[w*.5,h*(ac?.49:.535)];
    const points=([a,b])=>{
      const joint=[base[0]+(ac?1:-1)*L*Math.sin(a),base[1]+(ac?1:-1)*L*Math.cos(a)];
      return ac?[base,joint,[joint[0]+L*Math.sin(a+b),joint[1]+L*Math.cos(a+b)]]:[base,joint];
    };
    const measure=ac?2*L:L;
    const [x,y]=base;
    const anchorSize=Math.max(7,Math.min(15,L*.18));
    rect(x-13,0,26,y,'#0a202a');
    rect(x-8,0,3,y,'#a2c1c43a');rect(x+5,0,2,y,'#a2c1c423');
    for(let i=9;i<y-12;i+=17)rect(x-3,i,6,9,'#41515a',2);
    circle(x,y,measure,null,'#829caf51',1.2);
    for(let i=0;i<60;i++){
      const a=i*tau/60,r=measure-(i%5?3:8);
      stroke([[x+r*Math.sin(a),y-r*Math.cos(a)],[x+measure*Math.sin(a),y-measure*Math.cos(a)]],
        i%5?'#7393a26e':'#bedbe291',1);
    }
    if(ac){
      const goal=y-L;
      rect(0,0,w,goal,gradient('#41867219','#65dcaf18',0,goal));
      save(()=>{c.setLineDash([7,5]);stroke([[0,goal],[w,goal]],gold,1.6)});
      label('h > 1',15,goal-7,gold,12);
      if(w>380)label(t('target','目标'),w-15,goal-7,gold,12,'right');
      stroke([[x-measure,y],[x+measure,y]],'#7393a26e',1);
    }else{
      const cutoff=Math.acos(.99);
      c.beginPath();c.moveTo(x,y);c.arc(x,y,L+12,-Math.PI*.5-cutoff,-Math.PI*.5+cutoff);
      c.closePath();c.fillStyle='#61e6b239';c.fill();
      c.beginPath();c.arc(x,y,L+11,-Math.PI*.5-cutoff,-Math.PI*.5+cutoff);
      c.strokeStyle=cool;c.lineWidth=3;c.stroke();
      if(w>390)label('cos θ > .99',x+26,y-L+3,cool,11);
    }
    const paint=(s,ghost)=>{
      const p=points(s);
      if(ghost){
        for(let i=1;i<p.length;i++)link(p[i-1],p[i],3,ghost,true);
        circle(...p.at(-1),4,ghost);
        return;
      }
      const width=Math.min(15,Math.max(7,L*.17));
      link(p[0],p[1],width,ac?'#9bbcc4':'#dae6d9');
      if(ac)link(p[1],p[2],width*.9,'#f5703c');
      hub(...p[0],anchorSize,'#d5e2d4');
      if(ac)hub(...p[1],anchorSize*.91);
      if(ac)hub(...p[2],anchorSize*.83,cool);
      else{
        const [u,v]=p[1];
        circle(u,v,anchorSize*1.27,ink,'#ffa274',1.3);
        circle(u,v,anchorSize*1.04,gradient('#ff9363','#e95228',v-anchorSize,v+anchorSize));
        circle(u-anchorSize*.25,v-anchorSize*.31,anchorSize*.33,'#fff2c97c');
      }
      rotation(...(ac?p[1]:p[0]),anchorSize*1.65,torque(k,cur.applied));
    };
    return {paint,tip:s=>points(s).at(-1)};
  }

  function track(cur){
    rack();
    const D=Math.min(w/5.58,h/1.82),X=x=>w*.5+D*x,ground=h*.76;
    const left=X(-2.55),right=X(2.55);
    rect(left,ground,right-left,D*.2,gradient('#366170','#132732',ground,ground+D*.2),4);
    rect(left,ground,right-left,4,'#96aeb2',2);
    rect(left+5,ground+D*.14,right-left-10,2,'#203641');
    for(let i=-24;i<=24;i++){
      const pos=X(i/10),big=i%4===0;
      rect(pos,ground+5,big?1.5:1,D*(big?.069:.03),big?'#cde6e0':'#97a8ab89');
      if((!i||Math.abs(i)===24)||w>400&&Math.abs(i)===12)
        label(i>0?'+'+(i/10):String(i/10),pos,ground+D*.16+11,blue,11,'center');
    }
    for(const x of [X(-2.4),X(2.4)]){
      rect(x-3,ground-15,6,19,hot,2);
      rect(x-4,ground-15,8,3,'#ffbd82',1);
    }
    const tip=([x,v,a])=>[X(x)+D*Math.sin(a),ground-D*.19-D*Math.cos(a)];
    const paint=(s,ghost)=>{
      const x=X(s[0]),y=ground-D*.19,l=Math.max(4,D*.047);
      if(ghost){
        link([x,y],tip(s),3,ghost,true);
        circle(...tip(s),4,ghost);return;
      }
      const carW=D*.55,carH=D*.173;
      save(()=>{
        c.setLineDash([4,4]);
        for(const a of [-1,1]){
          const p=[x+a*D*Math.sin(Math.PI/15),y-D*Math.cos(Math.PI/15)];
          stroke([[x,y],p],'#ffc77794',1.25);
          label(a>0?'+12°':'−12°',p[0]+a*5,p[1]+2,'#edcca5',11,a>0?'left':'right');
        }
      });
      rect(x-carW*.52,ground-carH-D*.045,carW*1.04,carH,ink,4);
      const fy=ground-carH-D*.09;
      rect(x-carW*.5,fy,carW,carH,gradient('#ff956a','#f36231',fy,fy+carH),4);
      rect(x-carW*.48,fy+carH*.7,carW*.96,carH*.15,'#802e24',1);
      rect(x-carW*.46,fy+2,carW*.23,2,'#fff1b7',1);
      for(const u of [x-carW*.31,x+carW*.31])hub(u,ground-D*.046,D*.052,'#bbdada');
      link([x,y],tip(s),l,white);
      hub(...tip(s),l*1.14,hot);hub(x,y,D*.078);
      if(cur.applied!=null){
        const a=cur.applied===0?-1:1;
        arrow(x+a*(carW*.54+2),y,a*Math.min(53,D*.4),0,gold,3,10);
      }
    };
    return {paint,tip};
  }

  function valley(k,cur){
    const goal=k==='continuous'?.45:.5;
    const sx=(w-40)/1.8,X=x=>20+(x+1.2)*sx;
    const top=h*.27,range=h*.57;
    const Y=x=>top+(1-Math.sin(3*Math.max(-1.2,Math.min(.6,x))))*range*.5;
    rect(0,0,w,h,gradient('#213f51','#7aa1a3'));
    const sunX=w*.255,sunY=h*.32;
    circle(sunX,sunY,h*.118,'#ffd48a15');circle(sunX,sunY,h*.09,'#ffbc8570');
    const ridge=(x,y,a,b,color)=>{
      const points=[[-1,1],[-.47,.4],[-.28,.49],[0,0],[.24,.23],[.29,.21],[.6,.62],[1,1]];
      path([...points.map(([u,v])=>[x+a*u,y+v*b]),[x+a,h],[x-a,h]],color);
    };
    ridge(w*.04,h*.32,w*.6,h*.62,'#456879');
    ridge(w*.7,h*.21,w*.46,h*.55,'#3c6070');
    ridge(w*.32,h*.37,w*.41,h*.6,'#355465');
    ridge(w*.48,h*.43,w*.4,h*.6,'#294554');
    for(let i=0;i<24;i++){
      const x=-1.2+((i*.2657)%1.8),xx=X(x),yy=Y(x)+3,r=Math.max(2,h*(.012+(i*.00761)%.015));
      if(Math.abs(x-goal)<.06)continue;
      rect(xx-1,yy-3*r,2,3*r,'#233b41');
      for(let j=0;j<2;j++)path([[xx-r,yy-r*(1+j)],[xx,yy-r*(3.7+j)],[xx+r,yy-r*(1+j)]],
        j?'#355957':'#254846');
    }
    const curve=Array.from({length:201},(_,i)=>[w*i/200,Y((w*i/200-20)/sx-1.2)]);
    path([...curve,[w,h],[0,h]],gradient('#203a38','#102727',h*.3,h));
    stroke(curve,'#0c2027',8);stroke(curve,'#a3bdab',3);
    const big=w>435;
    for(let i=-12;i<=6;i+=big?3:6){
      const xx=X(i/10),yy=Y(i/10);
      rect(xx-.55,yy+4,1,6,'#95c6b17d');
      if(big||i!==6)label((i/10).toFixed(1),xx,yy+22,'#d0e1d887',10,'center');
    }
    if(k==='mountain'){
      const px=X(-.4),py=Y(-.4);
      save(()=>{c.setLineDash([3,4]);stroke([[px,py],[px,py-h*.36]],'#ffe7b794',1.4)});
      label('x = −.4',px,py-h*.36-5,'#fff3c6',11,'center');
    }
    const gx=X(goal),gy=Y(goal),fl=Math.min(h*.19,49);
    rect(gx-1,gy-fl,2,fl+1,white);
    path([[gx,gy-fl],[gx+18,gy-fl+6],[gx,gy-fl+13]],'#ff713a');
    label(String(goal),gx-5,gy-fl+12,gold,12,'right');
    const sz=Math.max(22,Math.min(49,w*.085,h*.18)),tip=s=>[X(s[0]),Y(s[0])-sz*.24];
    const paint=(s,ghost)=>save(()=>{
      const x=X(s[0]),y=Y(s[0]);
      c.translate(x,y-2);c.rotate(Math.atan(-1.5*range*Math.cos(3*s[0])/sx));
      if(ghost){
        c.strokeStyle=ghost;c.lineWidth=2;
        c.beginPath();c.roundRect(-sz*.46,-sz*.51,sz*.92,sz*.47,4);c.stroke();return;
      }
      const r=sz*.144;
      rect(-sz*.48,-sz*.33,sz*.96,sz*.21,'#e85427',3);
      path([[-.42,-.33],[-.25,-.54],[.12,-.54],[.28,-.36],[.44,-.33]].map(([a,b])=>[a*sz,b*sz]),hot);
      path([[-.355,-.35],[-.21,-.506],[-.065,-.506],[-.065,-.35]].map(([a,b])=>[a*sz,b*sz]),ink);
      path([[-.026,-.35],[-.026,-.506],[.09,-.506],[.23,-.35]].map(([a,b])=>[a*sz,b*sz]),'#182e38');
      rect(-sz*.45,-sz*.32,sz*.88,sz*.045,'#ff9d65');
      rect(sz*.39,-sz*.31,sz*.1,sz*.07,'#ffefb2',1);
      rect(-sz*.5,-sz*.305,sz*.075,sz*.09,'#fa584d',1);
      for(const p of [-.303,.294])save(()=>{
        c.translate(sz*p,-r);c.rotate(s[0]*sx/r);
        circle(0,0,r,ink,'#465456',1);circle(0,0,r*.55,white);
        rect(-.8,-r*.4,1.6,r*.8,'#273944');
      });
      const a=torque(k,cur.applied);
      if(a)arrow(Math.sign(a)*sz*.58,-sz*.22,Math.sign(a)*sz*.72,0,gold,2.5,8);
    });
    return {paint,tip};
  }

  function paint({k,cur,hist,probe,headline}){
    last={k,cur,hist,probe,headline};
    const box=canvas.getBoundingClientRect();w=box.width;h=box.height;
    if(w<10||h<10)return;
    scale=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    }
    c.setTransform(scale,0,0,scale,0,0);
    c.lineCap='round';c.lineJoin='round';
    const rig=k==='cart'?track(cur):k==='acro'||k==='pendulum'?swing(k,cur):valley(k,cur);
    const pathOf=s=>rig.tip(s);
    const recent=hist.slice(Math.max(0,cur.step-(k==='acro'?11:25)),cur.step+1);
    if(recent.length>1){
      const pts=recent.map(v=>pathOf(v.state));
      stroke(pts,'#8ceacc4d',2.1);
      pts.forEach(([x,y],i)=>circle(x,y,1.7,'rgba(158,255,225,'+(.15+.75*i/pts.length)+')'));
    }
    if(probe){
      for(const [list,color] of [[probe.normal,cool],[probe.changed,gold]]){
        save(()=>{c.setLineDash([3,3]);stroke([cur.state,...list.map(x=>x[0])].map(pathOf),color,2)});
        rig.paint(list.at(-1)[0],color);
      }
    }
    rig.paint(cur.state);
    const key=metricName(k,t),n=brief(metric(k,cur.state),4),wide=w>420;
    if(k==='cart'||k==='acro'||k==='pendulum'){
      label(key,14,20,blue,12);label(n,14,40,white,wide?17:14);
      label(k==='cart'?'x':k==='acro'?'ω₁':'ω',w-14,20,blue,12,'right');
      label(sign(cur.state[k==='cart'?0:k==='acro'?2:1],4),w-14,40,white,wide?17:14,'right');
    }else label('x '+n+'    v '+sign(cur.state[1],5),14,20,white,12);
    if(headline){
      const [s,ok]=headline;
      c.font='500 12px ui-monospace,Menlo,monospace';
      const sw=Math.min(w-18,c.measureText(s).width+26);
      const y=probe?7:h-34;
      const x=w>455&&probe?12:(w-sw)/2;
      const py=probe&&w>455?52:y;
      rect(x,py,sw,26,'#081219ec',7);
      label(s,x+sw/2,py+17,ok?cool:gold,12,'center');
    }
  }
  const watch=new ResizeObserver(()=>{if(last)paint(last)});watch.observe(canvas);
  return {paint,dispose:()=>watch.disconnect(),clear(){last=null}};
}

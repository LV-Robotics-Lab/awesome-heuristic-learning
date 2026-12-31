// Orthographic views of two independent MuJoCo states. Use one camera for
// both lanes, fixed to the starting layout, so a failed transfer stays visible.
import {Vector3 as V,Quaternion} from '../vendor/three.core.min.js';

const PI=Math.PI,Z=new V(0,0,1);
const faces=[
  [1,0,0, 0,1,0, 0,0,1, .08,.21,.5],
  [0,1,0, 1,0,0, 0,0,1, .21,.08,.5],
  [0,0,1, 1,0,0, 0,1,0, .5,.08,.21],
];
const colors=[[236,231,213],[113,211,187],[255,115,64],[250,194,111]];
const offsets=[[],[[0,0]],[[-1,1],[1,-1]],[[-1,1],[0,0],[1,-1]],
  [[-1,1],[1,1],[1,-1],[-1,-1]],[[-1,1],[1,1],[0,0],[1,-1],[-1,-1]],
  [[-1,1],[1,1],[-1,0],[1,0],[1,-1],[-1,-1]]];

export function surface(canvas,signal){
  const g=canvas.getContext('2d'),dim=()=>[canvas.clientWidth,canvas.clientHeight];
  let yaw=.39,rise=.69,zoom=1,held=null,state,focus;
  function render(){
    if(!state?.xy||signal.aborted)return;
    const [width,height]=dim(),scale=Math.min(2.25,devicePixelRatio||1.25);
    if(width<1||height<1)return;
    if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
      canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    }
    g.setTransform(scale,0,0,scale,0,0);
    const H=height/2,W=width;
    const {xy,angles,i,angle,hit,poses}=state;
    const n=xy.length,start=xy[0],end=xy.at(-1);
    const rot=Math.atan2(end[1]-start[1],end[0]-start[0])+yaw;
    const side=new V(Math.cos(rot),Math.sin(rot),0);
    const upper=new V(-Math.sin(rot)*Math.sin(rise),Math.cos(rot)*Math.sin(rise),Math.cos(rise));
    const eye=side.clone().cross(upper);
    const light=new V(-.38,.22,.9).normalize().addScaledVector(eye,.22).normalize();
    const shade=(c,f)=>'rgb('+c.map(b=>Math.min(255,Math.round(b*f))).join(',')+')';
    const hull=xy.map(([a,b])=>new V(a,b,.5));
    const xs=hull.map(v=>v.dot(side)),ys=hull.map(v=>v.dot(upper));
    const pad=1.85,x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const k=zoom*Math.min((W-14)/(x1-x0+pad),(H-9)/(y1-y0+1.95));
    const target=Number.isInteger(focus)&&zoom>1.12?focus:null;
    const midX=target==null?(x0+x1)/2:xs[target],midY=target==null?(y0+y1)/2:ys[target];
    const project=v=>[W/2+(v.dot(side)-midX)*k,H/2-(v.dot(upper)-midY)*k];
    const line=(a,b,c,w)=>{
      g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(...project(a));g.lineTo(...project(b));g.stroke();
    };
    function roundPoly(corners,r){
      g.beginPath();
      for(let j=0;j<corners.length;j++){
        const a=corners[(j+corners.length-1)%corners.length],b=corners[j],c=corners[(j+1)%corners.length];
        if(!j)g.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);
        g.arcTo(b[0],b[1],(b[0]+c[0])/2,(b[1]+c[1])/2,r);
      }
      g.closePath();
    }
    function tile({p,q,j,mark}){
      const color=colors[mark];
      for(const d of faces){
        const normal=new V(...d.slice(0,3)).applyQuaternion(q);
        if(normal.dot(eye)<0)normal.negate();
        const incidence=normal.dot(eye);
        if(incidence<.001)continue;
        const center=p.clone().addScaledVector(normal,d[9]);
        const u=new V(...d.slice(3,6)).applyQuaternion(q);
        const v=new V(...d.slice(6,9)).applyQuaternion(q);
        const a=d[10],b=d[11];
        const pt=(x,y)=>project(center.clone().addScaledVector(u,x).addScaledVector(v,y));
        const face=[pt(-a,-b),pt(a,-b),pt(a,b),pt(-a,b)];
        const strength=.71+.31*Math.max(0,normal.dot(light))+.09*normal.z+.07*incidence;
        const grad=g.createLinearGradient(...face[2],...face[0]);
        grad.addColorStop(0,shade(color,strength+.075));
        grad.addColorStop(1,shade(color,Math.max(.37,strength-.08)));
        roundPoly(face,Math.min(k*.024,incidence*k*a*.59));
        g.fillStyle=grad;g.fill();
        g.strokeStyle=shade(color,strength*.64);g.lineWidth=.55;g.stroke();
        g.strokeStyle=shade(color,strength+.25);g.lineWidth=Math.max(.5,k*.014);
        g.beginPath();g.moveTo(...face[3]);g.lineTo(...face[2]);g.stroke();
        if(!d[0]||incidence<.065)continue;
        const [x,y]=project(center),u0=pt(1,0),v0=pt(0,1);
        g.save();g.transform(u0[0]-x,u0[1]-y,v0[0]-x,v0[1]-y,x,y);
        g.fillStyle='rgba(26,31,28,.62)';g.fillRect(-.167,-.008,.334,.016);
        for(const sign of [-1,1]){
          const dots=offsets[1+(sign===1?j+3:j*5)%6];
          for(const [dx,dy] of dots){
            g.beginPath();g.arc(.1*dx,sign*.248+.122*dy,.034,0,2*PI);
            g.fillStyle='#293331';g.fill();
          }
        }
        g.restore();
      }
    }
    function lane(index){
      g.save();g.translate(0,index*H);
      g.beginPath();g.rect(0,0,W,H);g.clip();
      const bg=g.createLinearGradient(0,0,W*.32,H);
      bg.addColorStop(0,'#202c2a');bg.addColorStop(1,'#33413e');
      g.fillStyle=bg;g.fillRect(0,0,W,H);
      const radius=Math.ceil((W+H)/(k*Math.sin(rise)))+1;
      const xCenter=Math.round(hull[target??(n>>1)].x),yCenter=Math.round(hull[target??(n>>1)].y);
      for(let r=0;r<2;r++){
        // A unit on this grid equals a domino's standing height.
        g.beginPath();
        for(let j=-radius;j<=radius;j++){
          for(let edge=0;edge<2;edge++){
            const b=edge?radius:-radius;
            const coord=project(new V(xCenter+(r?j:b),yCenter+(r?b:j),0));
            if(!edge)g.moveTo(...coord);else g.lineTo(...coord);
          }
        }
        g.strokeStyle='rgba(183,216,199,.105)';g.lineWidth=.65;g.stroke();
      }
      const data=poses?.[index];
      const tiles=hull.map((v,j)=>{
        const b=j*7;
        const p=data?new V().fromArray(data,b):v.clone();
        const q=data?new Quaternion(data[b+4],data[b+5],data[b+6],data[b+3]):
          new Quaternion().setFromAxisAngle(Z,index&&i===j&&angle!=null?angle:angles[j]);
        const mark=i===j?(index?2:3):hit?.[index]?.[j]?1:0;
        return {p,q,j,mark,depth:p.dot(eye)};
      });
      // A projected footprint follows the current cuboid, including after impact.
      for(const {p,q} of tiles){
        const up=Z.clone().applyQuaternion(q);
        const foot=p.clone();foot.z=0;
        const origin=project(foot);
        const tip=foot.clone().addScaledVector(up,.46);tip.z=0;
        const other=project(tip);
        const dx=other[0]-origin[0],dy=other[1]-origin[1];
        g.save();g.translate(origin[0]+.055*k,origin[1]+.05*k);g.rotate(Math.atan2(dy,dx));
        g.scale(k*.43+Math.hypot(dx,dy),k*.32);
        const shadow=g.createRadialGradient(0,0,.03,0,0,1);
        shadow.addColorStop(0,'rgba(0,6,5,.75)');shadow.addColorStop(1,'rgba(0,6,5,0)');
        g.fillStyle=shadow;g.fillRect(-1,-1,2,2);g.restore();
      }
      for(const item of tiles.slice().sort((a,b)=>a.depth-b.depth))tile(item);
      const point=focus??i;
      if(point!=null&&tiles[point]&&(!state.frames||state.frames[index]===0||focus!=null)){
        const {p,q}=tiles[point];
        const at=p.clone().addScaledVector(Z,.63);
        const [x,y]=project(at);
        const rad=W<420?8.5:10;
        const top=Math.max(rad+3,y-rad);
        g.beginPath();g.arc(x,top,rad,0,2*PI);
        g.fillStyle='#14201e';g.fill();g.strokeStyle=index?'#ff8859':'#ffd695';g.lineWidth=1.3;g.stroke();
        g.fillStyle='#fff';g.textAlign='center';g.font='600 '+(W<420?10:11)+'px ui-monospace,monospace';
        g.fillText(String(point+1),x,top+3.6);
        const tip=p.clone().addScaledVector(new V(1,0,0).applyQuaternion(q),.45);
        if(!state.frames||!state.frames[index])line(p,tip,index?'#ff8555':'#f5c476',1.7);
      }
      g.restore();
    }
    lane(0);lane(1);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    held=[e.clientX,e.clientY,yaw,rise];canvas.setPointerCapture(e.pointerId);
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!held)return;
    yaw=held[2]+(e.clientX-held[0])*.009;
    rise=Math.max(.23,Math.min(1.55,held[3]+(e.clientY-held[1])*.009));
    render();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{held=null},{signal});
  const observer=new ResizeObserver(render);observer.observe(canvas);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return {
    draw(data,current){state=data;focus=current;render()},
    top(on){rise=on?1.54:.69;yaw=on?0:.39;render()},
    zoom(on){zoom=on?1.95:1;render()},
  };
}

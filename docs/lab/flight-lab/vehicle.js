import * as T from '../vendor/three.module.min.js';

const steel=(color,metalness=.35)=>new T.MeshStandardMaterial({color,roughness:.47,metalness});
const paint=(color,p={})=>new T.MeshBasicMaterial({color,...p});
const point=(x,y,z)=>new T.Vector3(x,y,z);
function put(parent,geometry,material,x,y,z){
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);parent.add(obj);return obj;
}

// A visual racing airframe. The upstream simulator scores the point at its
// centre. The roll and pitch signs of the four motors follow dynamics.hpp.
export function vehicle(){
  const body=new T.Group(),motors=[];
  const orange=steel(0xff4a14,.13),dark=steel(0x19252e),carbon=steel(0x10202b);
  const silver=steel(0xa7bdc4),cream=steel(0xece7dc,.14),blue=paint(0x49fff5);
  const prism=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,16);
  function box(group,m,x,y,z,w,h,d){
    const cube=put(group,prism,m,x,y,z);cube.scale.set(w,h,d);return cube;
  }
  function drum(group,m,x,y,z,r,h){
    const obj=put(group,cyl,m,x,y,z);obj.scale.set(r,h,r);return obj;
  }
  function tube(group,material,p,q,r){
    const delta=q.clone().sub(p),center=q.clone().add(p).multiplyScalar(.5);
    const o=drum(group,material,...center.toArray(),r,delta.length());
    o.quaternion.setFromUnitVectors(point(0,1,0),delta.normalize());return o;
  }
  box(body,carbon,0,-.005,0,.165,.022,.068);
  box(body,cream,.006,.013,0,.143,.017,.057);
  box(body,dark,-.008,.035,0,.111,.034,.047);
  for(const x of [-.038,.023])box(body,orange,x,.035,0,.012,.036,.05);
  box(body,silver,-.007,.052,0,.034,.001,.029);
  box(body,orange,.074,.011,0,.037,.052,.058).rotation.z=.13;
  const glass=paint(0x1a2b39);
  for(const [x,r,h,m] of [[.096,.018,.013,carbon],[.104,.014,.005,silver],[.108,.012,.004,glass]]){
    drum(body,m,x,.018,0,r,h).rotation.z=-Math.PI/2;
  }
  for(const d of [-1,1]){
    tube(body,carbon,point(-.05,.012,d*.019),point(-.119,.082,d*.057),.0024);
    tube(body,cream,point(-.119,.082,d*.057),point(-.131,.095,d*.065),.0038);
    tube(body,orange,point(-.045,.042,d*.011),point(-.081,.024,d*.032),.003);
    box(body,blue,-.085,.003,d*.021,.005,.014,.019);
    box(body,orange,-.037,-.018,d*.026,.072,.01,.008);
  }
  const foil=new T.Shape();
  foil.moveTo(.009,-.005);foil.bezierCurveTo(.03,-.012,.04,-.003,.065,.009);
  foil.lineTo(.062,.016);foil.bezierCurveTo(.052,.017,.023,.007,.009,.006);foil.closePath();
  const blade=new T.ExtrudeGeometry(foil,{depth:.001,bevelEnabled:false,curveSegments:6});
  const lenses=new T.RingGeometry(.015,.065,40);
  for(let i=0;i<4;i++){
    const dx=i%2?1:-1,dz=i<2?1:-1;
    const x=dx*.091,z=dz*.101;
    const a=box(body,carbon,x*.55,0,z*.55,.136,.014,.021);
    a.rotation.y=-Math.atan2(z,x);
    const stripe=box(body,dx>0?orange:cream,x*.73,.0075,z*.73,.058,.002,.009);
    stripe.rotation.y=a.rotation.y;
    const hub=new T.Group();body.add(hub);hub.position.set(x,0,z);
    drum(hub,carbon,0,-.002,0,.018,.026);
    drum(hub,orange,0,.012,0,.016,.018);
    drum(hub,dark,0,.017,0,.017,.009);
    drum(hub,silver,0,.026,0,.006,.011);
    const rotor=new T.Group();rotor.position.y=.025;hub.add(rotor);
    const material=paint(dx>0?0xff7336:0x8effed,{side:T.DoubleSide,transparent:true,depthWrite:false});
    for(let j=0;j<3;j++){
      const arm=new T.Group();arm.rotation.y=2*Math.PI*j/3;
      rotor.add(arm);put(arm,blade,material,0,0,0).rotation.x=Math.PI/2;
    }
    const fog=paint(dx>0?0xff6831:0xc9fff3,{transparent:true,depthWrite:false,side:T.DoubleSide});
    const disc=put(hub,lenses,fog,0,.025,0);
    disc.rotation.x=-Math.PI/2;
    const rim=put(hub,new T.RingGeometry(.063,.065,40),paint(dx>0?0xff6b30:0x8effed,
      {side:T.DoubleSide,transparent:true,opacity:.8}),0,.0251,0);
    rim.rotation.x=-Math.PI/2;
    motors.push({rotor,material,fog,rim});
  }
  return {
    body,
    pose(s,angles,index){
      body.position.set(s[6],-s[8],s[7]);
      // Conjugate by Rx(pi/2) to turn the source down axis into -Y.
      body.quaternion.set(s[18],-s[20],s[19],s[21]);
      motors.forEach(({rotor,material,fog,rim},i)=>{
        const spin=Math.min(1,(1+s[22+i])*.72);
        rotor.rotation.y=angles[i];
        material.opacity=.96-.79*spin;fog.opacity=.28*spin;
        rim.material.color.set(i===index?0xffff52:(i%2?0xff6b30:0x8effed));
        rim.scale.setScalar(i===index?1.14:1);
      });
    }
  };
}

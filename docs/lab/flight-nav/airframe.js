import * as T from '../vendor/three.module.min.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const paint=(color,metalness=.36,roughness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness});
const lamp=color=>new T.MeshBasicMaterial({color});
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);
const disk=(r,h,b=r)=>new T.CylinderGeometry(r,b,h,20);
export const pos=(p,k=0)=>v(p[k],p[k+2],-p[k+1]);
export const rot=p=>new T.Quaternion(p[3],p[5],-p[4],p[6]).normalize();

export function add(parent,geometry,material,x=0,y=0,z=0){
  const o=new T.Mesh(geometry,material);
  o.position.set(x,y,z);parent.add(o);
  return o;
}

// Sim axes +x, -x, +y, -y. The simulator has a 26 cm arm and 62 mm blades.
// The shrouds, paint and camera housing are display details.
export function aircraft(world,second=false){
  const body=new T.Group();
  world.add(body);
  const grey=paint(0x344358),charcoal=paint(0x172234,.52),orange=paint(second?0xeca532:0xf75927);
  const coat=paint(second?0xffb630:0xf9f9ef,.15,.29),brass=paint(0xd9964b,.76,.32);
  const white=lamp(0xfffacc),front=lamp(0x83ffea),back=lamp(0xff4124);
  const prop=paint(0x2b425b,.36,.49),glass=paint(0x0e2839,.64,.21);
  const lens=paint(0x52c6cd,.54,.08);
  const spin=new T.MeshBasicMaterial({color:second?0xffd475:0xb4ebff,transparent:true,side:T.DoubleSide,
    depthWrite:false,opacity:.24});
  const housing=add(body,disk(.094,.046,.089),charcoal);housing.scale.z=.86;
  add(body,box(.145,.026,.12),grey,0,.024);
  add(body,box(.135,.054,.098),coat,-.018,.054);
  for(const x of [-.054,.017])add(body,box(.016,.056,.1),charcoal,x,.054);
  add(body,box(.018,.003,.08),orange,.041,.082);
  for(const x of [-1,1]){
    add(body,box(.047,.02,.052),orange,.093*x,.009);
    add(body,box(.006,.014,.033),x>0?front:back,.118*x,.009);
    for(const z of [-1,1]){
      add(body,box(.012,.066,.012),grey,.058*x,-.047,z*.053).rotation.x=-z*.33;
      add(body,box(.045,.009,.022),charcoal,.058*x,-.08,z*.064);
    }
  }
  const eye=new T.Group();
  body.add(eye);eye.position.set(.068,-.024,0);eye.rotation.z=-Math.PI/2;
  add(eye,box(.038,.042,.05),charcoal);add(eye,disk(.022,.015),grey,0,.022);
  add(eye,disk(.017,.012),glass,0,.032);add(eye,disk(.011,.003),lens,0,.039);
  const hubs=[];
  for(const [i,deg] of [0,180,90,-90].entries()){
    const arm=new T.Group();body.add(arm);
    arm.rotation.y=deg*Math.PI/180;
    add(arm,box(.192,.022,.032),charcoal,.164);
    add(arm,box(.147,.008,.026),i===0?orange:coat,.157,.013);
    add(arm,box(.028,.01,.024),i<2?orange:grey,.212,.017);
    add(arm,disk(.032,.024),grey,.26,0);
    add(arm,disk(.023,.033),charcoal,.26,.02);
    add(arm,disk(.024,.008),brass,.26,.027);
    add(arm,disk(.022,.012),i===0?front:i===1?back:white,.26,-.015);
    const hub=new T.Group();arm.add(hub);
    hub.position.set(.26,.05,0);hubs.push(hub);
    add(hub,disk(.01,.016,.015),orange);
    for(let j=0;j<3;j++){
      const blade=new T.Group();hub.add(blade);blade.rotation.y=j*2*Math.PI/3;
      add(blade,box(.052,.003,.015),prop,.034,0,0).rotation.x=i<2?.35:-.35;
      add(blade,box(.006,.004,.014),coat,.059,0).rotation.x=i<2?.35:-.35;
    }
    add(arm,new T.CircleGeometry(.062,28),spin,.26,.05).rotation.x=Math.PI/2;
    add(arm,new T.TorusGeometry(.061,.001,4,32),grey,.26,.05).rotation.x=Math.PI/2;
  }
  return {body,move(p,rpm,time){
    body.position.copy(pos(p));body.quaternion.copy(rot(p));
    // Blade azimuth is decorative. The bars use the measured rotor states.
    for(let i=0;i<4;i++)hubs[i].rotation.y=(i<2?-1:1)*(i+time*(rpm?.[i]||0)*Math.PI/30);
  }};
}

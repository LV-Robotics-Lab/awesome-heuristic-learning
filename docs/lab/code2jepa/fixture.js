// Our contact fixture, version 1. The public Python release has no robot,
// evaluator, mass, servo or object definitions. Values here are local choices.
// Geometry dimensions are full lengths in mm. The policy and MJCF use SI.
export const version='tabletop-1';
export const tasks=['letters','push','cube','marker','bud'];
export const layouts=[0,1,2,3,4,5,6,7];
export const limits={letters:1100,push:1250,cube:334,marker:560,bud:705};
const {sin,cos,PI}=Math;
const si=x=>Number((x/1000).toFixed(9));
const vec=a=>a.join(' ');
const xyz=p=>vec(p.map(si));
const box=(name,at,dims,a=0)=>({name,at,dims,a,type:'box'});
const cyl=(name,at,r,l)=>({name,at,dims:[r,l],type:'cylinder',a:0});
function xmlShape(s,extra=''){
  const size=s.type==='box'?s.dims.map(x=>x/2):[s.dims[0],s.dims[1]/2];
  const rot=s.type==='box'?[0,0,s.a]:[-PI/2,0,0];
  return '<geom name="'+s.name+'" type="'+s.type+'" pos="'+xyz(s.at)+'" size="'+xyz(size)+'" euler="'+vec(rot)+'" '+extra+'/>';
}

// Each letter is a rigid compound. The stroke under the documented grasp
// point has a 16 mm footprint across the opening and a 20 mm height.
function letter(c){
  const out=[];
  const stroke=(x,y,w,h,a=0)=>out.push(box(c+out.length,[x,y,0],[w,h,20],a));
  if(c==='J'){
    stroke(26,7,16,82);stroke(6,-37,52,16);stroke(-20,-25,16,33);
  }else if(c==='E'){
    stroke(-26,0,16,96);stroke(8,40,52,16);stroke(5,0,46,16);stroke(8,-40,52,16);
  }else if(c==='P'){
    stroke(-26,0,16,96);stroke(5,40,46,16);stroke(5,-3,46,16);stroke(26,19,16,43);
  }else{
    stroke(-16,-.5,16,96,-.29146);stroke(16,-.5,16,96,.29146);
    stroke(0,-10,36,14);stroke(0,40,10,13);
  }
  return out;
}
function random(seed){
  let state=(seed+344123)>>>0;
  return n=>{
    state=(1664525*state+1013904223)>>>0;
    return n*(2*state/4294967296-1);
  };
}

function workpiece(task,seed,shift){
  const r=random(seed),dx=shift[0],dy=shift[1];
  const start=(x,y,z,a)=>[si(x+dx),si(y+dy),si(z),a];
  const pieces=[],walls=[];
  if(task==='cube'){
    const local=seed?[r(48),r(43)]:[-31,18];
    pieces.push({name:'core',p:start(...local,33,0),
      shapes:[box('base',[-11,0,0],[44,66,66])],mass:.058,goal:local.map(si)});
    return {pieces,walls,layer:box('layer',[22,0,0],[22,66,66])};
  }
  if(task==='letters'||task==='push'){
    for(const [i,c] of [...'JEPA'].entries()){
      const x=-158+98*i+(seed?r(3):0),y=73+(seed?r(15):0),a=seed?r(.235):.1;
      pieces.push({name:c,p:start(x,y,10,a),shapes:letter(c),mass:.037,goal:[si(-138+92*i),-.114]});
    }
  }else if(task==='marker'){
    for(const side of [-1,1]){
      const i=pieces.length;
      pieces.push({name:'pen'+i,p:start(side*125+(seed?r(20):0),45+(seed?r(18):0),9,seed?r(.83):side*.49),
        shapes:[cyl('barrel'+i,[0,0,0],9,154)],mass:.024,goal:[0,-.095]});
    }
    for(let i=0;i<24;i++){
      const a=i*2*PI/24;
      walls.push(box('cup'+i,[38*cos(a),-95+38*sin(a),40],[4,10.3,76],a));
    }
    walls.push(box('liner',[0,-95,1],[72,72,2]));
  }else if(task==='bud'){
    for(const side of [-1,1]){
      const i=pieces.length;
      pieces.push({name:'bud'+i,p:start(side*129+(seed?r(17):0),-104+(seed?r(14):0),9.5,seed?r(.48):side*.19),
        shapes:[box('ear'+i,[0,0,0],[19,18,19]),box('stem'+i,[0,-26,-5.2],[8,35,8.6])],
        mass:.009,goal:[si(side*24),-.085]});
    }
    const wall=(x,y,z,w,d,h)=>walls.push(box('case'+walls.length,[x,y-85,z],[w,d,h]));
    wall(0,0,2,108,58,4);wall(0,27,29,98,4,50);wall(0,-27,20,108,4,32);
    for(const s of [-1,1])wall(52*s,0,20,4,50,32);
    // The stem sits 5.2 mm ahead of the head after a positive quarter-turn.
    for(const x of [-24,24]){
      for(const s of [-1,1]){
        wall(x+10*s,5,18,5,22,28);wall(x,5+10*s,18,16,5,28);
      }
    }
    return {pieces,walls,lid:box('cover',[0,-28,1.5],[108,56,5]),rims:[
      box('front',[0,-54,-11.6],[108,4,21.4]),
      ...[-1,1].map((s,i)=>box('side'+i,[s*52,-26,-11.6],[4,52,21.4]))
    ]};
  }else throw Error('Unknown workpiece');
  return {pieces,walls};
}

// Three translations, two rotations and two independently driven sliders.
// Gripping is entirely by contact. Objects never become children of a tool.
function effector(side,cube,actuators){
  const root=side<0?'L':'R';
  let joints='';
  function drive(id,axis,angular=false,jaw=false){
    const armature=angular?.00032:jaw?.009:.032;
    const kp=angular?42:jaw?1250:4100;
    actuators.push('<position joint="'+id+'" kp="'+kp+'" dampratio="1"/>');
    return '<joint name="'+id+'" type="'+(angular?'hinge':'slide')+'" axis="'+vec(axis)+'" armature="'+armature+'"/>';
  }
  for(const [i,axis] of [[1,0,0],[0,1,0],[0,0,1],[0,0,1],[1,0,0]].entries()){
    joints+=drive(root+'xyzac'[i],axis,i>2);
  }
  const pieces=[];
  let xml='<body name="'+root+'" gravcomp="1">'+joints+
    '<inertial mass=".09" pos="0 0 0" diaginertia=".000084 .000084 .000084"/>';
  for(const sign of [-1,1]){
    const name=root+(sign<0?'0':'1'),axis=cube?[0,sign,0]:[sign,0,0];
    const foot=cube?box(name,[0,sign*2.75,0],[11,5.5,28]):box(name,[sign*2,0,0],[4,14,13]);
    const finger=cube?box(name+'arm',[side*18,sign*6.5,0],[26,6,14]):
      box(name+'arm',[sign*3.2,0,25],[4,11,38]);
    pieces.push({name,foot,finger,sign,side});
    xml+='<body name="'+name+'" gravcomp="1">'+drive(name,axis,false,true)+
      '<inertial mass=".018" pos="0 0 0" diaginertia=".000005 .000005 .000005"/>'+
      xmlShape(foot,'priority="2" condim="6" friction="1.25 .011 .001"')+
      xmlShape(finger)+'</body>';
  }
  return {xml:xml+'</body>',pieces};
}

export function build(options){
  const {task,seed,offset}=options;
  if(!tasks.includes(task)||!layouts.includes(seed)||offset.length!==2||
     offset.some(x=>!Number.isFinite(x)||Math.abs(x)>20))throw Error('Invalid layout');
  const cube=task==='cube';
  const world=workpiece(task,seed,offset);
  const {pieces,walls,layer,lid}=world;
  const servos=[],grippers=[-1,1].map(s=>effector(s,cube,servos));
  const bodies=pieces.map(({name,p,shapes,mass})=>{
    const fraction=mass/shapes.length;
    let body='<body name="'+name+'" pos="'+vec(p.slice(0,3))+'" euler="0 0 '+p[3]+'">'+
      '<freejoint name="'+name+'"/>'+shapes.map(s=>xmlShape(s,'mass="'+fraction+'"')).join('');
    if(layer)body+='<body name="face"><joint name="turn" type="hinge" axis="1 0 0" frictionloss=".002" damping=".0003"/>'+
      xmlShape(layer,'mass=".029"')+'</body>';
    return body+'</body>';
  });
  if(lid)bodies.push('<body name="lid" pos="0 -.057 .059">'+
    '<joint name="lid" type="hinge" axis="1 0 0" range="-1.85 0" frictionloss=".0018" damping=".0005"/>'+
    xmlShape(lid,'mass=".011"')+world.rims.map(s=>xmlShape(s,'mass=".001"')).join('')+'</body>');
  const xml='<mujoco model="Code2JEPA local contact fixture">'+
    '<compiler angle="radian"/>'+
    '<option timestep=".002" integrator="implicitfast" cone="elliptic" impratio="50" iterations="60" tolerance="1e-10"/>'+
    '<default><geom friction=".56 .004 .0002" condim="4" solref=".004 1" solimp=".96 .99 .001"/></default>'+
    '<worldbody><geom name="floor" type="plane" size=".35 .245 .01"/>'+
    walls.map(s=>xmlShape(s)).join('')+grippers.map(g=>g.xml).join('')+bodies.join('')+
    '</worldbody><actuator>'+servos.join('')+'</actuator></mujoco>';
  const home=(cube?[-1,1].map(s=>[.183*s,0,.159,0,.1]):[-1,1].map(s=>[.255*s,.01,.161,0,0,.06]));
  const pushes=task==='push'?[{tick:15,index:0,a:1.38},{tick:285,index:1,a:-1.57}]:[];
  return {version,task,seed,offset,xml,home,pushes,limit:limits[task],...world,
    fingers:grippers.flatMap(g=>g.pieces)};
}

export {box,cyl,xmlShape,random,effector,si};

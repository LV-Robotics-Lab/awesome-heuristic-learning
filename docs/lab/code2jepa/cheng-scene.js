// Independent geometry for Zhenglin Cheng's callback API. No unpublished
// simulator files are implied. The helpers consume the same physical jaws as
// Code2JEPA, including a free joint per loose piece.
import {tasks,layouts,box,cyl,xmlShape,random,effector,si} from './fixture.js';
const {cos,sin,PI}=Math;
export const version='cheng-contact-1';

function objects({task,seed,offset}){
  const r=random(seed),[dx,dy]=offset;
  const pieces=[],walls=[];
  function add(name,x,y,z,a,shapes,mass,goal){
    pieces.push({name,p:[si(x+dx),si(y+dy),si(z),a],shapes,mass,goal:goal.map(si)});
  }
  const jitter=k=>seed?r(k):0;
  if(task==='letters'||task==='push'){
    // The program infers ordering from aspect ratios. No name or identity
    // enters the scan. Permute the pickup order on the seven other layouts.
    const lanes=[-144,-48,48,144];
    if(seed)for(let i=3;i>0;i--){
      const j=Math.floor((1+r(1))*(i+1)/2);
      [lanes[i],lanes[j]]=[lanes[j],lanes[i]];
    }
    for(const [i,c] of [...'JEPA'].entries()){
      const width=31+3*i,height=30;
      add(c,lanes[i]+jitter(9),79+jitter(13),15,-PI/2+.119+jitter(.066),
        [box('tile'+c,[0,0,0],[width,height,30])],.033,[-73.5+49*i,-110]);
    }
    return {pieces,walls,guide:box('guide',[0,-110,-.5],[196,62,1])};
  }
  if(task==='cube'){
    const x=jitter(15),y=jitter(16);
    add('core',x,y,27,jitter(.21),[box('bottom',[0,0,-9],[54,54,36])],.07,[x,y]);
    return {pieces,walls,layer:box('layer',[0,0,18],[54,54,18])};
  }
  if(task==='marker'){
    // One reach, with a second marker across the table as a distractor.
    add('pen0',-131+jitter(19),-13+jitter(23),8,-PI/2+jitter(.32),
      [cyl('barrel0',[0,0,0],8,150)],.021,[145,120]);
    add('pen1',123+jitter(11),-39+jitter(16),8,jitter(.13),
      [cyl('barrel1',[0,0,0],8,150)],.021,[145,120]);
    for(let i=0;i<24;i++){
      const a=i*2*PI/24;
      walls.push(box('cup'+i,[145+36*cos(a),120+36*sin(a),117.5],[4,9.56,231],a));
    }
    walls.push(box('liner',[145,120,1],[68,68,2]));
    return {pieces,walls};
  }
  for(const s of [-1,1]){
    const i=pieces.length;
    add('bud'+i,-112+jitter(18),s*63+jitter(14),25,jitter(.19),
      [box('head'+i,[0,0,0],[16,16,12]),box('stem'+i,[0,0,-15.5],[8,8,19])],
      .009,[114+13*s,0]);
  }
  const wall=(x,y,z,w,d,h)=>walls.push(box('tray'+walls.length,[114+x,y,z],[w,d,h]));
  wall(0,0,2,62,56,4);
  for(const s of [-1,1]){
    wall(0,18*s,11.5,62,20,15);wall(26*s,0,11.5,10,16,15);
  }
  wall(0,0,11.5,10,16,15);
  // Back hinge supports, clear of the two pockets.
  for(const sign of [-1,1])wall(sign*23,27,26.5,7,4,15);
  return {pieces,walls,lid:box('cover',[0,-28,1.5],[62,56,5]),rims:[
    box('front',[0,-54,-9],[62,4,16]),box('side0',[-29,-26,-9],[4,52,16]),
    box('side1',[29,-26,-9],[4,52,16])]};
}

export function chengScene(options){
  const {task,seed,offset}=options;
  if(!tasks.includes(task)||!layouts.includes(seed)||offset.length!==2||
      offset.some(x=>!Number.isFinite(x)||Math.abs(x)>20))throw Error('Invalid layout');
  const world=objects(options);
  const {pieces,walls,layer,lid,guide}=world;
  const motors=[],tools=[-1,1].map(side=>effector(side,false,motors));
  const bodies=pieces.map(({name,p,shapes,mass})=>{
    let attrs='<body name="'+name+'" pos="'+p.slice(0,3).join(' ')+'" euler="0 0 '+p[3]+'">'+
      '<freejoint name="'+name+'"/>'+shapes.map(s=>xmlShape(s,'mass="'+mass/shapes.length+'"')).join('');
    if(layer)attrs+='<body name="face"><joint name="turn" type="hinge" axis="0 0 1" frictionloss=".0017" damping=".00035"/>'+
      xmlShape(layer,'mass=".035"')+'</body>';
    return attrs+'</body>';
  });
  if(lid)bodies.push('<body name="lid" pos=".114 .028 .0365">'+
    '<joint name="lid" type="hinge" axis="1 0 0" range="-1.85 0" solreflimit=".004 1" solimplimit=".98 .998 .001" frictionloss=".0015" damping=".0004"/>'+
    xmlShape(lid,'mass=".008"')+world.rims.map(r=>xmlShape(r,'mass=".001"')).join('')+'</body>');
  const xml='<mujoco model="999-byte local contact fixture">'+
    '<compiler angle="radian"/>'+
    '<option timestep=".002" integrator="implicitfast" cone="elliptic" impratio="50" iterations="60" tolerance="1e-10"/>'+
    '<default><geom friction=".56 .004 .0002" condim="4" solref=".004 1" solimp=".96 .99 .001"/></default>'+
    '<worldbody><geom name="floor" type="plane" size=".35 .245 .01"/>'+
    (guide?xmlShape(guide,'contype="0" conaffinity="0"'):'')+
    walls.map(s=>xmlShape(s)).join('')+tools.map(t=>t.xml).join('')+bodies.join('')+
    '</worldbody><actuator>'+motors.join('')+'</actuator></mujoco>';
  const cube=task==='cube';
  const home=cube?[[-.16,0,.197,0,0,.068],[.16,0,.16,-PI/2,-PI/2,.068]]:
    [[-.222,0,.212,-PI,0,.056],[.614,.175,.22,0,0,.04]];
  const pushes=task==='push'?[{tick:29,index:0,a:PI/2}]:[];
  const n=cube?2:1,p=cube?PI/2:guide?-PI/2:0;
  return {version,cheng:true,task,seed,offset,xml,home,n,p,pushes,limit:3200,
    ...world,fingers:tools.flatMap(g=>g.pieces)};
}

import * as T from '../vendor/three.module.min.js';

// Coordinates and rotations come from Gymnasium's continuous state. None of
// these meshes are used by the policy, and there is no animation timeline.
function parts(){
  const objects = new Set(), inks = new Map();
  const group=(o,x=0,y=0,z=0)=>{
    const g=new T.Group();
    g.position.set(x,y,z);o.add(g);return g;
  };
  function shape(o,geo,color,x,y,z){
    objects.add(geo);
    if(!inks.has(color)){
      inks.set(color,new T.MeshStandardMaterial({color,roughness:.68,metalness:.08,flatShading:true,side:T.DoubleSide}));
    }
    const m=new T.Mesh(geo,inks.get(color));
    m.position.set(x,y,z);o.add(m);return m;
  }
  const cube=new T.BoxGeometry();
  const box=(o,x,y,z,w,h,d,c)=>{
    const b=shape(o,cube,c,x,y,z);b.scale.set(w,h,d);return b;
  };
  const tube=(o,x,y,z,r,h,c,axis='y',sides=24,r1=r)=>{
    const b=shape(o,new T.CylinderGeometry(r1,r,h,sides),c,x,y,z);
    if(axis==='x')b.rotation.z=Math.PI/2;
    else if(axis==='z')b.rotation.x=Math.PI/2;
    return b;
  };
  function panel(o,points,c,z0,z1,round=0){
    const shape2=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const g=new T.ExtrudeGeometry(shape2,{depth:z1-z0,bevelEnabled:!!round,bevelSegments:2,bevelSize:round,bevelThickness:round});
    return shape(o,g,c,0,0,z0);
  }
  return {box,tube,shape,group,panel,free(){objects.forEach(a=>a.dispose());inks.forEach(m=>m.dispose())}};
}

function valley(root,{box,tube,shape,group,panel}){
  // Extend a flat shoulder beyond the reachable interval for the scenery.
  const y=x=>3.5*(.45*Math.sin(3*Math.min(.6,Math.max(-1.2,x)))+.55);
  const slope=x=>Math.atan(3.5*1.35/5*Math.cos(3*x));
  const X=x=>5*(x+.3);
  // Layers behind the track have no contact with the car.
  const sky=group(root,0,0,-3.7);
  const sun=shape(sky,new T.CircleGeometry(.84,48),0xffc37e,-2.58,3.11,-1.3);
  sun.rotation.x=-.15;
  function ridge(x0,y0,w,z,color){
    const peaks=[[x0-w, -2],[x0-.47*w,.52*y0],[x0-.3*w,.54*y0],[x0,y0],[x0+.13*w,.91*y0],
      [x0+.36*w,.5*y0],[x0+.49*w,.48*y0],[x0+w,-2]];
    panel(sky,peaks,color,z,z+.07);
  }
  ridge(-5.1,3.96,4.1,-1,0x47646b);
  ridge(2.3,4.68,6.2,-.9,0x47646b);
  ridge(-1.7,3.15,4.2,-.8,0x375561);
  ridge(4.4,3.6,4.4,-.7,0x314d56);
  ridge(-3.6,3.03,4.1,-.55,0x28464c);
  ridge(1.6,2.65,4,-.35,0x263e45);
  function band(c,top,bottom,z0,z1){
    const outline=[];
    for(let i=0;i<=220;i++){
      const x=-1.9+3.2*i/220;
      outline.push([X(x),y(x)+top]);
    }
    for(let i=220;i>=0;i--){
      const x=-1.9+3.2*i/220;
      outline.push([X(x),bottom===null?-1.8:y(x)+bottom]);
    }
    panel(root,outline,c,z0,z1);
  }
  band(0x24403b,-.11,null,-1,.58);
  band(0x427062,-.08,-.21,-1.02,.6);
  band(0x28302f,0,-.11,-.58,.61);
  band(0xe1dcc1,.007,-.038,.49,.62);
  band(0x97aa98,.006,-.03,-.56,-.49);
  for(let i=-10;i<43;i++){
    const x=-1.18+i*.056;
    box(root,X(x),y(x)+.006,0,.138,.01,.033,0xdacdab).rotation.z=x< -1.2||x>.6?0:slope(x);
  }
  for(let i=0;i<18;i++){
    const x=-1.16+(i*.743%1)*1.57,sc=.45+(i*.347%1)*.79;
    const trunk=group(root,X(x),y(x)-.05,-.71-(i%2)*.22);
    tube(trunk,0,.23,0,.038,.46,0x554334,'y',8);
    tube(trunk,0,.51,0,.23,.63,i%2?0x356554:0x47856a,'y',8,0);
    tube(trunk,0,.75,0,.18,.59,i%2?0x488867:0x549b78,'y',8,0);
    trunk.scale.setScalar(sc);
  }
  // At x=0.5 a pole is planted on the far verge. Its base marks the goal.
  const flag=group(root,X(.5),y(.5),-.44);
  tube(flag,0,.555,0,.02,1.11,0xfff8d7);
  panel(flag,[[0,1.09],[.51,.92],[0,.76]],0xff5523,-.012,.012);
  for(let i=0;i<9;i++)for(let j=0;j<2;j++){
    box(flag,(j-.5)*.084,.006,(i+.5)*.106,.084,.011,.106,(i+j)%2?0x1e2527:0xf8eed7).rotation.z=slope(.5);
  }
  const car=group(root);
  const wheels=[];
  panel(car,[[-.45,.153],[-.45,.27],[-.32,.326],[.23,.326],[.462,.269],[.489,.158]],0xff531c,-.202,.202,.034);
  panel(car,[[-.296,.324],[-.14,.519],[.081,.519],[.255,.324]],0xff733b,-.158,.158,.02);
  for(const z of [-.181,.173]){
    panel(car,[[-.249,.346],[-.128,.493],[-.059,.493],[-.059,.346]],0x1f3948,z,z+.009);
    panel(car,[[-.028,.346],[-.028,.493],[.07,.493],[.203,.346]],0x1f3948,z,z+.009);
  }
  box(car,0,.535,0,.255,.036,.36,0xffeee0);
  box(car,-.106,.264,.241,.078,.019,.018,0x4b3032);
  box(car,.484,.255,.136,.037,.064,.091,0xffebb2);
  box(car,-.465,.249,.132,.035,.065,.115,0xbb2e16);
  box(car,.002,.15,.227,.87,.048,.032,0x20282c);
  for(const sign of [-1,1])for(const side of [-1,1]){
    const o=group(car,.294*sign,.142,.219*side);
    tube(o,0,0,0,.142,.099,0x161b23,'z');
    tube(o,0,0,.054*side,.091,.024,0xdfded7,'z');
    tube(o,0,0,.07*side,.036,.028,0x485766,'z');
    box(o,0,.054,.072*side,.025,.065,.012,0x7c888c);
    wheels.push(o);
  }
  return {target:2.26,width:10.08,height:5.15,oblique:.08,tilt:.17,
    pose(state){
      const [x]=state;
      car.position.set(X(x),y(x)+.012,0);
      car.rotation.z=slope(x);
      for(const o of wheels)o.rotation.z=-X(x)/.142;
    }};
}

function balance(root,{box,tube,group,panel}){
  // One model unit here represents one metre. The pole is 1 m long.
  const base=0x253b40,ivory=0xe8e8d9,alloy=0x95afb0;
  box(root,0,-.21,0,5.19,.28,.61,base);
  box(root,0,-.055,0,5.17,.04,.62,0x415860);
  for(const z of [-.123,.123]){
    tube(root,0,-.019,z,.019,5.1,alloy,'x');
  }
  box(root,0,-.149,.311,4.81,.092,.01,0x15232a);
  for(let i=-24;i<=24;i++){
    const main=i%5===0;
    box(root,i/10,-.125-(main?.013:0),.322,.006,main?.058:.031,.009,main?ivory:0x93abae);
  }
  for(const sign of [-1,1]){
    box(root,2.4*sign,.012,0,.044,.048,.54,0xfd6636);
    box(root,2.495*sign,.03,0,.108,.126,.43,0x52656c);
    for(let j=0;j<3;j++)box(root,sign*(2.47+.025*j),.042,.222,.009,.074,.013,0xffcd72).rotation.z=-.3;
  }
  const body=group(root),lever=group(body,0,.165,.16);
  const rollers=[];
  for(const d of [-1,1]){
    for(const z of [-.128,.128]){
      const hub=group(body,d*.16,.052,z);
      tube(hub,0,0,0,.054,.07,0x1b2326,'z');
      tube(hub,0,0,.037,.034,.012,ivory,'z');
      box(hub,0,.012,.046,.009,.034,.01,base);rollers.push(hub);
    }
  }
  panel(body,[[-.25,.065],[-.25,.185],[-.18,.24],[.18,.24],[.25,.185],[.25,.065]],0xff6126,-.13,.13,.009);
  box(body,0,.097,.146,.444,.02,.009,0x7b2e14);
  tube(lever,0,.5,0,.029,1,ivory);
  for(let i=0;i<3;i++)tube(lever,0,.31+.17*i,0,.03,.015,0x43656a);
  tube(lever,0,.947,0,.041,.115,0xff582b);
  tube(lever,0,0,.02,.073,.084,0x203137,'z');
  tube(lever,0,0,.073,.042,.025,0xa0babb,'z');
  tube(lever,0,0,.095,.018,.027,0xff712c,'z');
  // Fixed angular limits, measured relative to the moving joint.
  for(const s of [-1,1]){
    const mark=group(body,0,.165,-.14);
    mark.rotation.z=s*Math.PI/15;
    for(let i=1;i<=8;i++)box(mark,0,.125*i,0,.008,.054,.009,0x72908d);
  }
  box(root,0,0,-.6,.011,2.72,.012,0x30494d);
  for(let i=-10;i<=10;i++){
    if(i)box(root,i*.25,.54,-.64,.0025,1.37,.003,0x263c3f);
  }
  for(let i=0;i<=5;i++)box(root,0,.25*i,-.64,5.3,.003,.003,0x263c3f);
  return {target:.50,width:4.04,height:1.88,oblique:.08,tilt:.115,
    pose([x,v,a]){
      body.position.x=x;
      lever.rotation.z=-a;
      for(const o of rollers)o.rotation.z=-x/.054;
      return .75*x;
    }};
}

// The yellow line lies in the plane of the tip. The overhead shaft is a
// passive pivot. Both moving links have unit distance between their hubs.
function swingUp(root,{group,box,tube,panel,shape}){
  const steel=0xa5b1b5,bronze=0xf6a957,teal=0x83d4c7,ink=0x26393c,black=0x1b272c;
  const floor=-2.3;
  box(root,0,floor-.06,-.25,12,.12,6,0x2a3c40);
  for(let x=-6;x<=6;x++)box(root,x,floor,-.25,.014,.005,6,0x45565a);
  for(let z=-3;z<=2;z++)box(root,0,floor,z,12,.005,.012,0x435259);
  // Cantilever bearing, weighted feet and an open gantry behind the swing.
  for(const sign of [-1,1]){
    const x=sign*2.18;
    box(root,x,floor+.095,-.67,.56,.19,1.55,black);
    box(root,x,floor+.18,-.67,.39,.16,.87,ink);
    box(root,x,-.42,-.87,.15,3.54,.19,0x43535b);
    box(root,x+sign*.046,-.42,-.765,.022,3.47,.02,0x819498);
    box(root,x,1,-.86,.25,.21,.245,bronze);
    box(root,x,1.36,-.87,.19,.08,.22,ink);
    box(root,x,1,-.275,.09,.08,1.18,ink);
    box(root,x,1,.315,.14,.12,.13,0xffb543);
    for(let y=-2;y<=1.25;y+=.25){
      box(root,x-sign*.04,y,-.763,y%1===0?.11:.062,.012,.011,0xb7c8c4);
    }
  }
  box(root,0,0,-.88,4.4,.21,.2,0x495a64);
  for(const y of [-.08,.08])box(root,0,y,-.765,4.38,.018,.02,0x869799);
  box(root,0,0,-.71,.46,.42,.14,0x35424b);
  tube(root,0,0,-.4,.135,.64,0x73868a,'z');
  tube(root,0,0,-.055,.205,.115,black,'z',48);
  const top=group(root);
  // Unit vectors rotate from the downward vertical, so the end height is
  // exactly -cos(a) - cos(a+b), including at the ±π wrap.
  function link(parent,color){
    panel(parent,[[-.097,-.05],[.097,-.05],[.08,-.96],[-.08,-.96]],color,-.045,.045,.012);
    box(parent,0,-.49,.055,.045,.54,.009,0x405159);
    for(const y of [-.23,-.75])tube(parent,0,y,.06,.022,.012,steel,'z',8);
  }
  link(top,0xe0e4de);
  tube(top,0,0,.062,.144,.13,0x687e87,'z',40);
  tube(top,0,0,.135,.097,.04,steel,'z',40);
  tube(top,0,0,.161,.048,.02,ink,'z',6);
  tube(top,0,-1,.01,.183,.22,black,'z',40);
  const elbow=group(top,0,-1,.19);
  link(elbow,0xf5632d);
  tube(elbow,0,0,.049,.164,.13,0xff742b,'z',40);
  tube(elbow,0,0,.13,.12,.035,ink,'z',40);
  tube(elbow,0,0,.157,.07,.034,steel,'z',16);
  box(elbow,0,.077,.16,.025,.104,.017,bronze);
  tube(elbow,0,-1,.048,.129,.126,ink,'z',40);
  tube(elbow,0,-1,.125,.095,.05,teal,'z',40);
  tube(elbow,0,-1,.155,.04,.02,0xe3fff2,'z',32);
  for(let i=0;i<23;i++)box(root,(i-11)*.19,1,.31,.125,.019,.02,0xffbc65);
  // The arrow follows the physical elbow, showing torque in the plane of motion.
  function arrow(color){
    const ring=group(root,0,0,.5);
    shape(ring,new T.TorusGeometry(.315,.028,8,32,Math.PI*1.25),color,0,0,0);
    const tip=new T.ConeGeometry(.082,.165,18);
    const angle=1.25*Math.PI;
    const head=shape(ring,tip,color,.315*Math.cos(angle),.315*Math.sin(angle),0);
    head.rotation.z=angle;
    return ring;
  }
  const active=arrow(0xffba77),reversed=arrow(0x88ffd5);
  return {target:-.19,width:4.92,height:4.67,oblique:.12,tilt:.047,
    pose([a,b],state){
      const command=state.reversed?state.preview:(state.pending??state.action??1)-1;
      active.visible=state.threshold!=null&&!state.reversed&&command!==0;
      reversed.visible=state.threshold!=null&&state.reversed;
      const ring=state.reversed?reversed:active;
      ring.position.set(Math.sin(a),-Math.cos(a),.5);
      ring.scale.y=command<0?-1:1;
      top.rotation.z=a;
      elbow.rotation.z=b;
      return 0;
    }};
}

export function studio(holder){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  holder.prepend(renderer.domElement);
  const world=new T.Scene();
  const cam=new T.OrthographicCamera(-1,1,1,-1,.01,150);
  const key=new T.DirectionalLight(0xfff3e4,2.8);
  key.position.set(4,7,6);
  const rim=new T.DirectionalLight(0xafaed9,1.08);
  rim.position.set(-5,3,-3);
  world.add(key,rim,new T.HemisphereLight(0xf5faff,0xaa9893,1.63));
  let setup,objects,root,env,lastW,lastH;
  function render(){
    if(!setup||!env)return;
    const w=holder.clientWidth,h=holder.clientHeight;
    if(!w||!h)return;
    if(w!==lastW||h!==lastH){
      lastW=w;lastH=h;renderer.setSize(w,h,false);
    }
    const size=Math.max(setup.height,setup.width*h/w);
    cam.top=size/2;cam.bottom=-size/2;cam.right=w/h*cam.top;cam.left=-cam.right;
    const target=setup.pose(env.state,env)||0;
    cam.position.set(target+setup.oblique*8,setup.target+setup.tilt*8,8);
    cam.lookAt(target,setup.target,0);cam.updateProjectionMatrix();
    renderer.render(world,cam);
  }
  const watch=new ResizeObserver(render);watch.observe(holder);
  return {
    select(key){
      if(root){world.remove(root);objects.free()}
      root=new T.Group();objects=parts();world.add(root);
      setup=({mountain:valley,cart:balance,acro:swingUp})[key](root,objects);
      holder.dataset.scene=key;
    },
    paint(current){env=current;render()},
    dispose(){
      watch.disconnect();objects?.free();renderer.dispose();
      renderer.forceContextLoss();renderer.domElement.remove();
    }
  };
}

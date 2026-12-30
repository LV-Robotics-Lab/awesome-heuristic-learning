// These guides live in the spectator's Three.js scene only. They never enter
// MuJoCo, camera observations or the controller's input vector.
export function letterTargets(T,scene,goals){
  const inks=['#185998','#007350','#bd3025','#996108'];
  goals.forEach(([x,y],i)=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const c=canvas.getContext('2d');
    c.fillStyle=c.strokeStyle=inks[i];
    c.beginPath();c.roundRect(8,8,176,176,19);
    c.globalAlpha=.069;c.fill();
    c.globalAlpha=.72;c.lineWidth=4.4;c.setLineDash([14,9]);c.stroke();
    c.textAlign='center';c.textBaseline='middle';c.font='700 110px system-ui';
    c.globalAlpha=.53;c.fillText('JEPA'[i],96,99);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(.073,.078),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    mesh.position.set(x,y,.00032);
    scene.add(mesh);
  });
  // Show the measured horizontal displacement from the onset of each push.
  const arrow=new T.Group();
  const ink=new T.MeshBasicMaterial({color:0xe64610,transparent:true,depthWrite:false});
  const shaft=new T.Mesh(new T.PlaneGeometry(1,.0036),ink);
  const tip=new T.Shape();
  tip.moveTo(0,0);tip.lineTo(-.014,.008);tip.lineTo(-.011,0);tip.lineTo(-.014,-.008);tip.closePath();
  const head=new T.Mesh(new T.ShapeGeometry(tip),ink);
  arrow.add(shaft,head);scene.add(arrow);
  arrow.visible=false;
  return frame=>{
    const {delta}=frame.act||{};
    if(!delta){arrow.visible=false;return}
    const [x,y,dx,dy,age]=delta;
    const span=Math.hypot(dx,dy);
    arrow.visible=span>.017&&age<33;
    if(!arrow.visible)return;
    arrow.position.set(x,y,.035);arrow.rotation.z=Math.atan2(dy,dx);
    ink.opacity=Math.min(.92,(33-age)/12);
    shaft.scale.x=span-.011;shaft.position.x=shaft.scale.x/2;
    head.position.x=span;
  };
}

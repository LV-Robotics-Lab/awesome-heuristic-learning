import * as T from '../vendor/three.module.min.js';

// Spectator geometry only. The original collision plane remains untouched.
export function lane(scene,renderer){
  const tex=(w,h,paint)=>{
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    paint(c.getContext('2d'));
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return map;
  };
  const map=tex(1280,512,g=>{
    g.fillStyle='#234349';g.fillRect(0,0,1280,512);
    g.fillStyle='#25474e';g.fillRect(0,256,1280,256);
    g.fillStyle='#35565c';
    for(let x=0;x<1280;x+=64)g.fillRect(x,0,1,512);
    for(let y=64;y<512;y+=64)g.fillRect(0,y,1280,1);
    for(let i=0;i<5;i++){
      const x=i*256;
      g.fillStyle=i?'#44666b':'#638486';g.fillRect(x,0,i?2:5,512);
      g.fillStyle='#a6c7bf';g.fillRect(x,0,5,43);g.fillRect(x,469,5,43);
      g.fillStyle='#85aeaf';
      for(let j=0;j<4;j++)g.fillRect(x+64*j,255,31,2);
    }
    g.fillStyle='#cbe6df';g.fillRect(0,0,1280,8);g.fillRect(0,504,1280,8);
    for(const y of [24,488]){
      g.fillStyle='#fca377';
      for(let x=48;x<156;x+=36){
        g.beginPath();g.moveTo(x,y-12);g.lineTo(x+16,y);g.lineTo(x,y+12);
        g.lineTo(x+10,y+12);g.lineTo(x+26,y);g.lineTo(x+10,y-12);g.fill();
      }
    }
  });
  map.wrapS=T.RepeatWrapping;map.repeat.x=12;
  const strip=new T.Mesh(new T.PlaneGeometry(60,2),new T.MeshStandardMaterial({map,roughness:.9}));
  strip.position.set(25,0,-.0001);
  strip.receiveShadow=true;
  scene.add(strip);
  const start=new T.Mesh(new T.PlaneGeometry(.052,2),new T.MeshBasicMaterial({color:0xff9662}));
  start.position.set(0,0,.0003);
  scene.add(start);
  for(let x=0;x<55;x+=5){
    const mark=tex(256,96,g=>{
      g.fillStyle=x?'#e1eae5':'#ffa577';g.font='bold 67px sans-serif';
      g.textAlign='center';g.textBaseline='middle';g.fillText(x?x+' m':'START',128,49);
    });
    const label=new T.Mesh(new T.PlaneGeometry(.7,.2625),new T.MeshBasicMaterial({map:mark,transparent:true,depthWrite:false}));
    label.position.set(x+.16,-1.19,.0003);
    scene.add(label);
  }
}

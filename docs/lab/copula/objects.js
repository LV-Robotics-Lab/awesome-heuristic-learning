// Copula Lab, MIT. Object visuals from experiments/letters/src/view.js.
import * as T from '../vendor/three.module.min.js'
import {mat,mesh,box,paint,contactShadow} from './shapes.js'
const {PI}=Math, ink=0x202c40,blue=0x376bf1
function tube(g,color,r,length,pos,axis='z',open=false) {
  const m=mesh(g,new T.CylinderGeometry(r,r,length,48,1,open),color,...pos)
  if(axis==='z') m.rotation.x=PI/2
  if(axis==='x') m.rotation.z=PI/2
  return m
}
export function marker(parent,color) {
  // Wrap the print around the barrel so it turns with the physical marker.
  const label=paint(512,896,(c,w,h)=>{
    c.fillStyle='#f8f7ef'
    c.fillRect(0,0,w,h)
    for(const u of [64,320]) {
      c.save()
      c.translate(u,h-34)
      c.rotate(-Math.PI/2)
      c.fillStyle='#252529'
      c.font='800 61px Inter, sans-serif'
      c.fillText('WHITEBOARD',0,1)
      c.font='600 25px Inter, sans-serif'
      c.fillText('LOW ODOR    •    DRY ERASE',4,41)
      c.fillStyle=color
      c.fillRect(469,-52,161,96)
      c.fillStyle='#fafafa'
      c.font='700 36px Inter, sans-serif'
      c.fillText('2 mm',493,8)
      c.restore()
    }
    for(const u of [192,448]){
      c.fillStyle='#36363a'
      for(let i=0;i<165;i+=5) c.fillRect(u-35,645+i,70,i%4===0?4:2)
      for(let i=0;i<5;i++) c.fillRect(u-36+i*16,267,5,320+i%2*37)
    }
  })
  const plastic=mat(color,{roughness:.37,metalness:.015})
  const barrel=tube(parent,mat(0xffffff,{map:label,roughness:.49,metalness:0}),.0085,.084,[-.014,0,0],'x')
  barrel.rotation.z=-PI/2
  tube(parent,plastic,.0086,.005,[-.0585,0,0],'x')
  tube(parent,plastic,.00675,.001,[-.0615,0,0],'x')
  tube(parent,0x353639,.0086,.00055,[-.0558,0,0],'x')
  tube(parent,0xf6f5ee,.0087,.004,[.027,0,0],'x')
  tube(parent,plastic,.00896,.029,[.043,0,0],'x')
  tube(parent,plastic,.00915,.0012,[.0291,0,0],'x')
  tube(parent,plastic,.00855,.002,[.0585,0,0],'x')
  tube(parent,plastic,.0074,.0015,[.06025,0,0],'x')
  box(parent,plastic,[.034,.0052,.002],[.039,0,-.008],.0009)
  box(parent,0xf3f2eb,[.066,.006,.0016],[-.012,0,-.0082],.00065)
}

export function cup(parent) {
  // A single glazed cup with a rolled lip, a recessed foot and a shaded interior.
  const profile=[[0,0],[34,0],[35,1],[35,2],[36.8,2.4],[37.6,3.8],[38,6],
    [38,64],[37.73,65],[37,65.73],[36,66],[35,65.73],[34.27,65],[34,64],
    [34,8],[33.5,6],[32,4.5],[30,4],[0,4]]
  const geometry=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r/1000,h/1000)),112)
  const colors=[]
  for(let i=0;i<geometry.attributes.position.count;i++) {
    const j=i%profile.length
    const light=j<2?.55:j<7?.89:j<12?1:.27+profile[j][1]*.0105
    colors.push(...new T.Color(0x9cbc9e).multiplyScalar(light).toArray())
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mug=mesh(parent,geometry,mat(0xffffff,{vertexColors:true,roughness:.34,metalness:0}))
  mug.rotation.x=PI/2
  contactShadow(parent,0,0,.123,.123)
}

export function cube(scene,base,face) {
  box(scene,ink,[.034,.056,.14],[-.01,0,.07])
  box(scene,0x43506a,[.078,.09,.009],[-.01,0,.004])
  box(scene,blue,[.035,.057,.003],[-.01,0,.12])
  // The six colors are fixed in the two bodies' own coordinate frames.
  // Three's box groups follow +X, -X, +Y, -Y, +Z, -Z.
  const palette=[0x1558d7,0x40b848,0xe52338,0xff6911,0xffdb14,0xffffff]
  for(let i=0;i<3;i++) for(let j=0;j<3;j++) for(let k=0;k<3;k++){
    const parent=i===2?face:base
    const v=[i===2?0:(i-1)*.02,(j-1)*.02,(k-1)*.02]
    const resin=mat(0xffffff,{vertexColors:true,metalness:0,roughness:.42})
    const part=box(parent,resin,[.0196,.0196,.0196],v,.00185)
    const geom=part.geometry, colors=new Float32Array(geom.attributes.position.count*3)
    for(const {start,count,materialIndex:f} of geom.groups) {
      const outer=[i,j,k][f>>1]===(f%2?0:2)
      const tint=new T.Color(outer?palette[f]:0x242526)
      for(let q=start;q<start+count;q++) tint.toArray(colors,3*q)
    }
    geom.setAttribute('color',new T.BufferAttribute(colors,3))
  }
}

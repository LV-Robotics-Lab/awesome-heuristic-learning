import * as T from '../vendor/three.module.min.js'
import {OrbitControls} from '../vendor/OrbitControls.js'

function unpackVisual(bytes){
  const length=new DataView(bytes.buffer,bytes.byteOffset,4).getUint32(0,true)
  const rows=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+length)))
  let at=bytes.byteOffset+4+length
  const parts=[]
  for(const [offset,material,nv,ni] of rows) {
    const geom=new T.BufferGeometry()
    const buffer=new T.InterleavedBuffer(new Float32Array(bytes.buffer,at,nv*6),6)
    geom.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
    geom.setAttribute('normal',new T.InterleavedBufferAttribute(buffer,3,3))
    geom.setIndex(new T.BufferAttribute(new Uint32Array(bytes.buffer,at+nv*24,ni),1))
    parts.push({offset,material,geom})
    at+=nv*24+ni*4
  }
  return parts
}
const colours={white:0xf2f5f4,off_white:0xcdd7dc,dark_grey:0x293944,green:0x82cec0,
  light_blue:0x3f96c4,'tool/tool_mat0':0x294962,'tool/base_mat0':0x39434f,'tool/tip_mat0':0xff6b36}
const good=0x8bf0b4,wait=0x5dcdff,todo=0xffbd43,invalid=0xf46860

export function stage(canvas,visual,onPick){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio||1))
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(29,1,.015,80)
  eye.up.set(0,0,1)
  const orbit=new OrbitControls(eye,canvas)
  orbit.minDistance=.33;orbit.maxDistance=10
  orbit.maxPolarAngle=Math.PI*.89
  const ambient=new T.HemisphereLight(0xd4e3f5,0x637576,1.8)
  ambient.position.set(0,0,4);scene.add(ambient)
  for(const [x,y,z,intensity,colour] of [[3,-6,5,2.4,0xfff6ea],[-4,3,4,2.2,0xbde6fc],[3,1,-1,.74,0xf1f7ff]]){
    const sun=new T.DirectionalLight(colour,intensity)
    sun.position.set(x,y,z);scene.add(sun)
  }
  const mesh=(geo,mat,parent=scene)=>{
    const obj=new T.Mesh(geo,mat)
    parent.add(obj);return obj
  }
  const floor=new T.GridHelper(14,56,0x425562,0x3d5058)
  floor.rotation.x=Math.PI/2;floor.position.z=-.99
  floor.material.transparent=true;floor.material.opacity=.38
  scene.add(floor)
  scene.fog=new T.FogExp2(0x162226,.075)
  const parts=unpackVisual(visual)
  const solid=(color,met=.15,rough=.53)=>new T.MeshStandardMaterial({color,metalness:met,roughness:rough})
  const mat=Object.fromEntries(Object.entries(colours).map(([name,c])=>[name,solid(c)]))
  const dark=solid(0x77939f,.12),baseMat=solid(0x627980,.24)
  const boxes=solid(0x63849a,.16),edges=new T.LineBasicMaterial({color:0x9dc7d7,transparent:true,opacity:.6})
  const spot=new T.SphereGeometry(.016,12,8),normalG=new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(0,0,.095)])
  const normalM=new T.LineBasicMaterial({color:0xfff4be,depthTest:false,transparent:true})
  const normal=new T.Line(normalG,normalM)
  normal.renderOrder=5;scene.add(normal)
  const bright=c=>new T.MeshBasicMaterial({color:c,fog:false})
  const bead=mesh(new T.SphereGeometry(.014,12,8),bright(0xff612f))
  const halo=mesh(new T.TorusGeometry(.033,.0035,6,28),bright(0xd1f4ff))
  const focus=mesh(new T.TorusGeometry(.041,.003,6,32),bright(0xffb236))
  focus.material.depthTest=false;focus.material.transparent=true;focus.renderOrder=5
  const pathG=new T.BufferGeometry()
  pathG.setAttribute('position',new T.BufferAttribute(new Float32Array(3*64),3))
  const tail=new T.Line(pathG,new T.LineBasicMaterial({color:0xff7c42,transparent:true,opacity:.9}))
  tail.frustumCulled=false;scene.add(tail)
  const scratch=new T.Matrix4()
  function frame(obj,pos,rot,id){
    const j=id*9
    obj.matrixAutoUpdate=false
    obj.matrix.set(rot[j],rot[j+1],rot[j+2],pos[3*id],
      rot[j+3],rot[j+4],rot[j+5],pos[3*id+1],
      rot[j+6],rot[j+7],rot[j+8],pos[3*id+2],0,0,0,1)
    obj.matrixWorldNeedsUpdate=true
  }
  let w,cell,bodies,armMat,targets,selected=-1,free=[],mode='all',tracking=true
  let hooks=[],last=null,solidArms=[],capsules=[],fixtures=[],wire=false,touchPoint=null,touchNormal=null
  const ring=mesh(new T.TorusGeometry(.038,.004,7,36),bright(invalid))
  const cross=mesh(new T.SphereGeometry(.008,10,8),bright(0xffcf91))
  for(const marker of [ring,cross]){
    marker.visible=false;marker.material.depthTest=false;marker.material.transparent=true;marker.renderOrder=7
  }
  const hitMat=new T.MeshStandardMaterial({color:0xff5841,metalness:.1,roughness:.61,transparent:true,opacity:.89})
  const peerMat=new T.MeshStandardMaterial({color:0xffbe5d,metalness:.12,roughness:.51,transparent:true,opacity:.98})
  const neighbours=[0xe77b68,0xf7b655].map(color=>new T.MeshBasicMaterial({color,transparent:true,opacity:.43,depthWrite:false}))
  const otherMat=new T.MeshBasicMaterial({color:0x69aece,transparent:true,opacity:.2,depthWrite:false})
  const graphMat=solid(0xb5c3d2,.13,.6)
  const selMat=solid(0xff874e,.18,.5)
  const draw=()=>{
    if(!w||!canvas.clientWidth||!canvas.clientHeight)return
    ring.quaternion.copy(eye.quaternion);halo.quaternion.copy(eye.quaternion);focus.quaternion.copy(eye.quaternion)
    ring.scale.setScalar(mode==='touch'?.5:1);cross.scale.setScalar(mode==='touch'?.52:1)
    bead.visible=halo.visible=mode!=='touch'||!ring.visible
    renderer.render(scene,eye)
  }
  function fit(){
    const span=Math.max(2.36,2.90/eye.aspect)
    const z=span/(2*Math.tan(eye.fov*Math.PI/360))
    const aim=mode==='touch'&&touchPoint?touchPoint:mode==='work'?new T.Vector3(0,0,.81):new T.Vector3(0,0,.92)
    const view=mode==='top'?[.22,-.24,1]:mode==='work'?[.98,-.66,.45]:[1,-.42,.22]
    const dir=new T.Vector3(...view).normalize()
    if(mode==='touch'&&touchPoint&&touchNormal){
      const side=new T.Vector3().crossVectors(touchNormal,eye.up)
      if(side.lengthSq()<.08)side.crossVectors(touchNormal,new T.Vector3(0,1,0))
      if(side.dot(touchPoint)<0)side.negate()
      dir.copy(side.normalize()).addScaledVector(eye.up,.18).normalize()
    }
    eye.position.copy(aim).addScaledVector(dir,z*(mode==='touch'?.115:mode==='work'?.43:mode==='top'?1.33:1.06))
    orbit.target.copy(aim);orbit.update()
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(!width||!height)return
    eye.aspect=width/height;eye.updateProjectionMatrix()
    renderer.setSize(width,height,false)
    if(tracking)fit()
    draw()
  }
  function clear(){
    if(cell)scene.remove(cell)
    for(const item of free)item.dispose()
    free=[];w=null
  }
  function load(world){
    clear()
    w=world
    const {p,api,scratch}=w
    cell=new T.Group();scene.add(cell)
    bodies=new Map()
    const group=i=>{
      if(!bodies.has(i)){
        const node=new T.Group()
        bodies.set(i,node);cell.add(node)
      }
      return bodies.get(i)
    }
    armMat=[];targets=[];hooks=[];solidArms=[];capsules=[];fixtures=[];touchPoint=null;touchNormal=null
    p.arms.forEach((name,a)=>{
      const start=p.names.indexOf(name)
      const paint=mat.white.clone(),trim=mat.off_white.clone()
      armMat.push([paint,trim]);free.push(paint,trim)
      for(const {offset,material,geom} of parts){
        const m=material==='white'?paint:material==='off_white'?trim:mat[material]
        const obj=mesh(geom,m,group(start+offset))
        obj.userData.arm=a
        hooks.push(obj);solidArms.push(obj)
      }
    })
    for(let i=0;i<api.geoms();i++){
      const b=api.mesh(i)
      if(b<0)continue
      const robot=p.arms.findIndex(name=>b>p.names.indexOf(name)&&b<=p.names.indexOf(name)+17)
      const arr=new Int32Array(api.memory.buffer,api.scratch(),4)
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(new Float32Array(api.memory.buffer,arr[0],arr[1]).slice(),3))
      geo.setIndex(new T.BufferAttribute(new Uint32Array(api.memory.buffer,arr[2],arr[3]).slice(),1))
      geo.computeVertexNormals()
      const obj=mesh(geo,b>2?boxes:i===1?dark:baseMat,group(b))
      obj.position.fromArray(scratch,2)
      obj.quaternion.set(scratch[6],scratch[7],scratch[8],scratch[5])
      free.push(geo)
      if(robot>=0){
        obj.userData.arm=robot
        obj.visible=false
        hooks.push(obj)
        capsules.push({obj,b,robot})
      }else if(b>2){
        fixtures.push({obj,b})
        const outline=new T.EdgesGeometry(geo,25)
        obj.add(new T.LineSegments(outline,edges))
        free.push(outline)
      }
    }
    p.target_pos.forEach((pos,t)=>{
      const m=bright(todo),obj=mesh(spot,m,cell)
      obj.position.fromArray(pos)
      obj.userData.target=t
      free.push(m);targets.push(obj)
    })
    selected=-1;last=null
    fit()
  }
  function show({q,a,t=-1,history=[],valid,failed,owner,probe=false,contact=null,collision=false}){
    if(!w)return
    const {p,pose,x,rot,site}=w
    pose(q)
    bodies.forEach((obj,i)=>frame(obj,x,rot,i))
    if(a!==selected){
      selected=a
      armMat.forEach(([paint,trim],i)=>{
        paint.color.setHex(i===a?0xff9460:colours.white)
        trim.color.setHex(i===a?0xeb6933:colours.off_white)
      })
    }
    wire=collision
    const mask=contact?.ids
    for(const obj of solidArms)obj.visible=!wire
    for(const {obj,b,robot} of capsules){
      obj.visible=wire
      if(wire){
        const own=mask?.findIndex(id=>{
          const start=p.names.indexOf(p.arms[robot])
          return id>=start&&id<start+18
        })
        obj.material=mask?(mask[0]===b?hitMat:mask[1]===b?peerMat:neighbours[own]||otherMat):(robot===a?selMat:graphMat)
      }
    }
    for(const {obj,b} of fixtures)obj.material=wire&&mask?.includes(b)?(b===mask[0]?hitMat:peerMat):boxes
    ring.visible=cross.visible=!!contact
    if(contact){
      touchNormal=contact.normal?new T.Vector3(...contact.normal):null
      ring.material.color.setHex(contact.depth>0?todo:invalid)
      touchPoint=new T.Vector3(...contact.point)
      cross.position.copy(touchPoint);ring.position.copy(touchPoint)
    }
    const tip=p.tip[a]
    bead.position.fromArray(site,3*tip)
    halo.position.copy(bead.position)
    const pos=pathG.getAttribute('position')
    const n=Math.min(63,history.length)
    for(let i=0;i<n;i++){
      const point=history[history.length-n+i]
      pos.setXYZ(i,point[0],point[1],point[2])
    }
    pos.setXYZ(n,bead.position.x,bead.position.y,bead.position.z)
    pos.needsUpdate=true;pathG.setDrawRange(0,n+1)
    tail.visible=n>0
    tail.material.depthTest=!probe;tail.renderOrder=probe?4:0
    targets.forEach((obj,k)=>{
      const status=failed?.[k]?invalid:valid?.[k]?good:owner?.[k]>=0?wait:todo
      obj.material.color.setHex(status)
      obj.visible=!probe||k===t
      obj.scale.setScalar(k===t?1.24:status===wait?1.16:status===good?.72:1)
    })
    focus.visible=normal.visible=t>=0&&!contact
    if(t>=0&&!contact){
      focus.position.fromArray(p.target_pos[t])
      normal.position.copy(focus.position)
      const r=p.target_rot[t].flat()
      scratch.set(r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1)
      normal.quaternion.setFromRotationMatrix(scratch)
    }
    draw()
  }
  const ro=new ResizeObserver(resize)
  ro.observe(canvas)
  orbit.addEventListener('change',draw)
  orbit.addEventListener('start',()=>{tracking=false})
  const start=e=>{last=[e.clientX,e.clientY]}
  const end=e=>{
    if(!last||!w||Math.hypot(e.clientX-last[0],e.clientY-last[1])>5)return
    const r=canvas.getBoundingClientRect()
    const ray=new T.Raycaster()
    ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},eye)
    const found=ray.intersectObjects([...targets.filter(o=>o.visible),...hooks.filter(o=>o.visible)],false)[0]
    if(found)onPick(found.object.userData)
    last=null
  }
  canvas.addEventListener('pointerdown',start);canvas.addEventListener('pointerup',end)
  resize()
  return {load,show,clear,view(key){mode=key;tracking=true;fit();draw()},dispose(){
    ro.disconnect();orbit.dispose();clear()
    canvas.removeEventListener('pointerdown',start);canvas.removeEventListener('pointerup',end)
    for(const {geom} of parts)geom.dispose()
    for(const obj of [...Object.values(mat),dark,baseMat,boxes,edges,spot,hitMat,peerMat,...neighbours,otherMat,graphMat,selMat])obj.dispose()
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    renderer.dispose()
  }}
}

"""Build the local browser modules from Copula Lab's letters experiment.

Read a local intact-zero-hl checkout and the Three.js 0.174.0 npm tarball.
No network access, installations, Vite, game recordings or generated paths.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import tarfile

HERE = Path(__file__).resolve().parent
PINS = json.loads((HERE/'upstream.json').read_text())
PREFIX = 'experiments/letters/'
BANNER = """// Derived from Copula Lab, 2026, MIT. See ../NOTICE.md.
// Recreate with tools/copula-stack/prepare.py.
"""


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, why):
    if not ok:
        raise ValueError(why)


def change(text, before, after, count=1):
    require(text.count(before) == count, before)
    return text.replace(before, after)


def three(src, archive, output):
    spec = json.loads(src['package-lock.json'])['packages']['node_modules/three']
    require(spec['version'] == '0.174.0', spec)
    digest = base64.b64encode(hashlib.sha512(archive.read_bytes()).digest()).decode()
    require(spec['integrity'] == 'sha512-'+digest, 'Three.js tarball integrity')
    files = ['LICENSE','build/three.module.min.js','build/three.core.min.js']
    for name in ('controls/OrbitControls','environments/RoomEnvironment',
                 'objects/MarchingCubes','geometries/RoundedBoxGeometry'):
        files.append('examples/jsm/'+name+'.js')
    output.mkdir(exist_ok=True)
    with tarfile.open(archive,'r:gz') as tar:
        for name in files:
            data=tar.extractfile('package/'+name).read()
            if name.startswith('examples/'):
                data=data.replace(b"from 'three'",b"from './three.module.min.js'")
            (output/Path(name).name).write_bytes(data)
    return spec['integrity']


def browser(name, s):
    """Map bare imports, preserve the sensor, handle DOM lifecycle and trace calls."""
    s = s.replace("from 'three'", "from '../r174/three.module.min.js'")
    s = re.sub(r"from 'three/addons/[^/]+/([^']+)'",r"from '../r174/\1'",s)
    s = re.sub(r"from '\./(\S+\.json)'",r"from '../original/\1' with {type:'json'}",s)
    for mod in ('starts','letter-start','letter-recovery','optics'):
        s=s.replace(f"from './{mod}.js'",f"from '../original/{mod}.js'")
    if name=='view':
        s="import {piper} from '../../starts.js'\n"+s
        i=s.index("  const response=await fetch('./piper.bin.gz')")
        j=s.index('  const parts=[]',i)
        s=s[:i]+"  const raw=await piper()\n"+s[j:]
        s=change(s,"    new ResizeObserver(()=>{","    this.resize=new ResizeObserver(()=>{")
        s=change(s,"    }).observe(canvas)","    })\n    this.resize.observe(canvas)")
        s=change(s,"      const w=canvas.clientWidth,h=canvas.clientHeight",
                 "      const w=canvas.clientWidth,h=canvas.clientHeight\n      if(!w||!h)return")
        # Scope the cleanup to this canvas. Bindings must survive multiple resets.
        s=change(s,'    this.canvas=canvas','    this.canvas=canvas\n    this.listeners=new AbortController()')
        s=change(s,'      this.sim.drag={i,x,y,dx:x-pt.x,dy:y-pt.y}',
                 '      this.onSlide?.()\n      this.sim.drag={i,x,y,dx:x-pt.x,dy:y-pt.y}')
        # Do not let an orbit gesture alter a scripted, force-only push.
        s=change(s,'      else if(ray.ray.intersectPlane(plane,pt)) {',
                 '      else if(drag.dx!==undefined&&ray.ray.intersectPlane(plane,pt)) {')
        s=change(s,'      if(this.sim?.drag) this.sim.drag=null',
                 '      if(this.sim?.drag?.dx!==undefined) this.sim.drag=null')
        s=change(s,'  bind(sim,dark) {',"""  dispose(){
    this.resize.disconnect()
    this.listeners.abort()
    this.controls.dispose()
    this.sensor?.target.dispose()
    this.oblique?.dispose()
    this.standardMap.dispose()
    this.key.shadow.dispose()
    disposeGroup(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
  bind(sim,dark) {""")
    if name in ('letter-camera','camera','letter-hand'):
        s="import {invoke} from '../../../calls.js'\n"+s
        if name=='camera':
            s=change(s,'    v.sync()',"    invoke('View.sync',()=>v.sync())")
            s=change(s,'      r.render(v.scene,c)',"      invoke('render',()=>r.render(v.scene,c))")
            s=change(s,'      r.readRenderTargetPixels(this.target,0,0,w,h,this.pixels)',
                     "      invoke('readRenderTargetPixels',()=>r.readRenderTargetPixels(this.target,0,0,w,h,this.pixels))")
        elif name=='letter-camera':
            s=change(s,'const target=new T.WebGLRenderTarget','const target=view.oblique=new T.WebGLRenderTarget')
            s=change(s,'  const top=capture()', "  const top=invoke('TableCamera.capture',capture)")
            s=change(s,'  const shots=side()', "  const shots=invoke('sideViews',side)")
            s=change(s,'        r.render(view.scene,camera)',"        invoke('render',()=>r.render(view.scene,camera))")
            s=change(s,'        r.readRenderTargetPixels(target,0,0,w,h,pixels)',
                     "        invoke('readRenderTargetPixels',()=>r.readRenderTargetPixels(target,0,0,w,h,pixels))")
        else:
            s=change(s,"document.querySelector('#dropTarget')","this.canvas.parentElement.querySelector('.stack-drop')")
            s=change(s,"window.addEventListener('blur',()=>{if(grab){grab.s.hand?.release();clear()}})",
                     "window.addEventListener('blur',()=>{if(grab){grab.s.hand?.release();clear()}},{signal:this.listeners.signal})")
            s=change(s,'      mj.mj_step(m,d)',"      invoke('mj_step',()=>mj.mj_step(m,d))")
            s=change(s,'    if(s.rgb)s.eye.observe(s.readFrame())',
                     "    if(s.rgb&&!s.traceDrop)invoke('observe',()=>s.eye.observe(invoke('readFrame',()=>s.readFrame())))")
            s=change(s,"if(s.hand?.open)s.hand.step(s,540)","if(s.hand?.open)this.settleHand?.()")
            s=change(s,'        new LetterHand(s,i)','        this.beforeHand?.()\n        new LetterHand(s,i)')
    if name=='reposition':
        s=change(s,"document.querySelector('#dropTarget')","view.canvas.parentElement.querySelector('.stack-drop')",2)
        s=change(s,"window.addEventListener('blur',()=>{if(view.preview)reset()})",
                 "window.addEventListener('blur',()=>{if(view.preview)reset()},{signal:view.listeners.signal})")
        s=change(s,'  el.dataset.label=label','  el.dataset.label=view.translateDrop?.(label)??label')
    return BANNER+s


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream',type=Path,help='Path to intact-zero-hl')
    parser.add_argument('tarball',type=Path,help='three-0.174.0.tgz from the official npm registry')
    parser.add_argument('--root',type=Path,default=HERE.parents[1])
    args=parser.parse_args()
    out=args.root/'docs/lab/copula/stack'
    out.mkdir(exist_ok=True,parents=True)
    for name in ('original','live'):
        (out/name).mkdir(exist_ok=True)
    src={}
    for path,digest in PINS['sha256'].items():
        b=(args.upstream/path).read_bytes()
        require(sha(b)==digest,path)
        src[path.removeprefix(PREFIX)] = b
    td=three(src,args.tarball,out/'r174')
    if (out.parent/'piper.bin').exists():
        require((out.parent/'piper.bin').read_bytes()==src['public/piper.bin.gz'],'mesh')
    if (out.parent/'LICENSE.txt').exists():
        require((out.parent/'LICENSE.txt').read_bytes()==src['LICENSE'],'license')
    for name,b in src.items():
        if name.startswith('src/'):
            (out/'original'/Path(name).name).write_bytes(b)
    def read(module):
        return src['src/'+module+'.js'].decode()
    modules=['airpods','camera','earpiece','letter-camera','letter-hand','reposition','shapes','studio','view']
    for name in modules:
        text=browser(name,read(name))
        (out/'live'/(name+'.js')).write_text(text)
    steps=instrument(read)
    (out/'live/steps.js').write_text(BANNER+steps)
    manifest={k:v for k,v in PINS.items() if k!='sha256'}
    manifest.update(three=td,mesh=sha(src['public/piper.bin.gz']),
                    originals={k[4:]:sha(v)for k,v in src.items() if k.startswith('src/')},
                    generated={str(p.relative_to(out)):sha(p.read_bytes()) for d in ['live','r174']
                               for p in sorted((out/d).glob('*')) if p.is_file()})
    (out/'manifest.js').write_text('export default '+json.dumps(manifest,indent=2)+';\n')
    print('Verified',len(src),'inputs at',PINS['ref'],'and built',len(manifest['generated']),'modules and notices.')

def instrument(read):
    """Insert generator stops after statements. Keep the controller and scoring separate."""
    head="""import {invoke,nested} from '../../../calls.js'
import {Eye} from '../original/vision.js'
import {sideSlope} from '../original/letter-recovery.js'

"""
    recovery=read('letter-recovery')
    helpers=recovery[recovery.index('const distance'):recovery.index('export class LetterEye')]
    helpers=helpers.replace('export const sideSlope=.6\n','')
    observe=recovery[recovery.index('  observe({top'):recovery.index('  control(q,v)')]
    observe=change(observe,'  observe({top,left,right}){','export function* observe({top,left,right},log){')
    observe=change(observe,"    if(!this.atHome)return super.observe(top)||!!this.pick","""    if(!this.atHome){
      const ok=invoke('Eye.observe',()=>Eye.prototype.observe.call(this,top))||!!this.pick
      yield log('track',this.visible,.05)
      return ok
    }""")
    observe=change(observe,'    this.xy.fill(0)\n    this.rot.fill(0)',
                   """    this.xy.fill(0)
    this.rot.fill(0)
    yield log('clear',this.lastView,.085)""")
    observe=change(observe,'    const complete=super.observe(top)',"""    const complete=invoke('Eye.observe',()=>Eye.prototype.observe.call(this,top))
    yield log('top',this.visible,.14)""")
    observe=change(observe,'    let upper','    yield log("near",[complete,near,this.miss?.count||0],.09)\n    let upper')
    observe=change(observe,'        this.side.observe(frame)',"""        invoke('Eye.observe',()=>this.side.observe(frame))
        const shifts=[]
        yield log('side',[sign,this.side.visible],.085)""")
    observe=change(observe,'          if(dz>.005','          shifts.push({i,dx:(p[0]-q[0])*1000,dz:dz*1000})\n          if(dz>.005')
    observe=change(observe,'        })\n      }\n    }','''        })
        yield log('parallax',[sign,shifts,upper],.14)
      }
    }''')
    observe=change(observe,"      m.phase='recover'\n      return true","""      m.phase='recover'
      yield log('wait',this.waiting,.12,true)
      return true""")
    observe=change(observe,"      const place=park?temporarySpot(i,points,this.goals):goal","""      yield log('upper',[i,dz,park],.25,true)
      const place=park?invoke('temporarySpot',()=>temporarySpot(i,points,this.goals)):goal
      yield log('dest',[i,place,park],.22)""")
    observe=change(observe,"      this.events.push(this.pick)","""      this.events.push(this.pick)
      yield log('pick',[i,dz],.20)""")
    observe=change(observe,'      const i=separateNeighbours(points,this.goals)',"""      const i=invoke('separateNeighbours',()=>separateNeighbours(points,this.goals))
      yield log('separate',i,i>=0?.25:.06,i>=0)""")
    observe=change(observe,"        m.g=[this.goals[i]]\n        m.i=-1","""        m.g=[this.goals[i]]
        m.i=-1
        yield log('first',i,.10)""")
    observe=change(observe,"      if(!place){this.waiting='Make room beside the letters';m.phase='recover';return true}","""      if(!place){this.waiting='Make room beside the letters';m.phase='recover';yield log('wait',this.waiting,.12,true);return true}""")
    motor=read('policy-v2')
    # No recomputation of the action. The original plan and finish methods
    # populate the very queue consumed by this pausable copy of Policy.step.
    head+=helpers+motor[motor.index('const P='):motor.index('export class Policy')].replace(
        'const dist=(a,b)=>hypot','const dist=(a,b)=>Math.hypot')
    step=motor[motor.index('  step(q,v,p,M)'):motor.rindex('\n}')]
    step=change(step,'  step(q,v,p,M) {','function* step(q,v,p,M,log) {')
    step=change(step,"      s.n=0\n    }","""      s.n=0
      yield log('retry',s.i,.21,true)
    }""")
    step=change(step,"    if(!s.queue.length && s.phase=='lift') s.finish(p)","""    if(!s.queue.length && s.phase=='lift'){
      invoke('Policy.finish',()=>s.finish(p))
      yield log('transfer',s.queue[0][1],.15,true)
    }""")
    step=change(step,"    if(!s.queue.length && (s.i+1<s.g.length || s.task=='j')) s.plan(p,M)","""    if(!s.queue.length && (s.i+1<s.g.length || s.task=='j')){
      invoke('Policy.plan',()=>s.plan(p,M))
      yield log('plan',[s.arm,s.queue.length],s.queue.length?.15:0,!!s.queue.length)
    }""")
    step=change(step,'        s.n=n\n      }',"""        s.n=n
        yield log('begin',[phase,s.arm,n,f],phase==='recover'&&n===1?0:.13,n>1)
      }""")
    step=change(step,"      if(!s.n) s.queue.shift()","""      if(!s.n)s.queue.shift()
      yield log('smooth',[s.phase,s.n,r])""")
    step=change(step,"    return ctrl","""    yield log('feedback',[ctrl[0],ctrl[7]])
    return ctrl""")
    control=recovery[recovery.index('  control(q,v)'):recovery.rindex('\n}')]
    control=change(control,"  control(q,v){","function* control(q,v,log){")
    control=change(control,"      m.arm=-1","      m.arm=-1\n      yield log('hold',q[6])")
    control=change(control,"      }else this.miss=null","""      }else this.miss=null
      yield log('finger',[i,q[8*m.arm+6],this.miss?.count||0],.20,true)""")
    control=change(control,"      return m.step(q,v,[[x,y,z+dz]],[this.rot[i]])","""      yield log('correct',[i,z,dz])
      return yield* nested('Policy.step',step.call(m,q,v,[[x,y,z+dz]],[this.rot[i]],log))""")
    control=change(control,"    return super.control(q,v)","""    return yield* nested('Policy.step',step.call(m,q,v,this.xy,this.rot,log))""")
    # Use the author's own post-step warning/contact refresh (advance(0)).
    # Each live tick is exactly one iteration of Simulation.advance.
    engine=read('physics')
    body=engine[engine.index('  advance(ticks)'):engine.index('    const warnings=d.warning')]
    body=change(body,"  advance(ticks) {","export function* advance(log,single){\n    const ticks=1,initialCount=this.count")
    body=change(body,"      if(this.blocks) this.disturb()","""      if(this.blocks) {
        invoke('Simulation.disturb',()=>this.disturb())
        if(this.drag)yield log('push',[this.drag.i,...d.xfrc_applied.slice((19+this.drag.i)*6,(19+this.drag.i)*6+2)])
      }""")
    body=change(body,"        if(this.eye.needsFrame(this.count)){","""        const needed=invoke('needsFrame',()=>this.eye.needsFrame(this.count))
        yield log('need',[this.count,needed])
        if(needed){""")
    body=change(body,"          const pixels=this.readFrame()\n          if(!this.eye.observe(pixels)){","""          const pixels=invoke('readFrame',()=>this.readFrame())
          yield log('capture',single?1:pixels.left?3:1,this.count===0?.22:.035)
          let ok
          if(single){
            ok=invoke('agent.observe',()=>this.eye.observe(pixels))
            yield log('oldObservation',this.eye.visible,.09)
          }else ok=yield* nested('LetterEye.observe',observe.call(this.eye,pixels,log))
          if(!ok){""")
    body=change(body,"            this.failed='Markers obscured'","            this.failed='Markers obscured'\n            yield log('reject',this.failed,.05,true)")
    body=change(body,"        d.ctrl.set(this.eye.control(d.qpos.slice(0,16),d.qvel.slice(0,16)))","""        const q=d.qpos.slice(0,16),v=d.qvel.slice(0,16)
        yield log('joints',[q[6],q[14]])
        let command
        if(single){
          const old=agent.phase
          const gap=this.eye.d.h>=0?q[this.eye.d.h*8+6]:0
          command=invoke('agent.control',()=>this.eye.control(q,v))
          const phase=agent.phase
          yield log('oldCommand',[old,phase,agent.i,gap],old!==phase?.18:0,old!==phase)
        }else command=yield* nested('LetterEye.control',control.call(this.eye,q,v,log))
        invoke('ctrl.set',()=>d.ctrl.set(command))
        yield log('write',[command[6],command[13]])""")
    body=change(body,"      this.mj.mj_step(this.model,d)","      invoke('mj_step',()=>this.mj.mj_step(this.model,d))")
    body+="""    invoke('Simulation.advance(0)',()=>this.advance(0))
    if(this.count>initialCount)yield log('physics',[this.time,d.ncon,this.doneTicks],.002)
}
"""
    return '\n'.join([head,observe,step,control,body])


if __name__=='__main__':
    main()

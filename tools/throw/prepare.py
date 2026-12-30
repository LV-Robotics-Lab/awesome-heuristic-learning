"""Rebuild the local throw simulation from the pinned TypeScript source."""
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

H = Path(__file__).resolve().parent
DEST = H.parents[1]/'docs/lab/throw'
SRC = Path(sys.argv[1]).resolve()
DEPS = Path(sys.argv[2]).resolve()/'node_modules'
PINS = json.loads((H/'source.json').read_text())
REV = PINS['revision']
tree = 'https://github.com/Misakago/make-it-miss/tree/'+REV
def check(b, sha):
    assert hashlib.sha256(b).hexdigest()==sha, sha
for f,sha in PINS['files'].items():
    check((SRC/f).read_bytes(),sha)
for package,revision in [('esbuild','0.27.3'),('three','0.188.0')]:
    assert json.loads((DEPS/package/'package.json').read_text())['version']==revision
DEST.mkdir(parents=True,exist_ok=True)
for file in ('LICENSE','NOTICE','public/models/PANDA-LICENSE.txt','public/models/PANDA-NOTICE.txt',
             'public/models/panda.bin','public/mark.svg','public/physics/panda.xml','public/physics/LICENSE'):
    name='physics-LICENSE.txt' if file=='public/physics/LICENSE' else Path(file).name
    shutil.copyfile(SRC/file,DEST/name)
shutil.copyfile(DEPS/'three/LICENSE',DEST/'three-LICENSE.txt')
def manifest(n):
    return json.loads((SRC/'experiments'/n/'manifest.json').read_bytes())
single=manifest('transfer')
two=manifest('film-test')
runtime=DEST.parent/'vendor/mj42'
for k,digest in single['runtime'].items():
    b=(runtime/'init.js').read_bytes() if k.endswith('.js') else gzip.decompress((runtime/'mujoco.bin').read_bytes())
    check(b,digest)

def pack(x):
    return json.dumps(x,separators=(',',':'))
# Only inputs are packaged. Published decisions, rankings and recordings never
# reach the simulator, including during fitting.
inputs={'practice':single['training']['scenario']}
for kind,group,count in [('single',single,96),('pair',two,120)]:
    rows=group['scenes']
    assert [int(r['id']) for r in rows]==list(range(1,count+1))
    inputs[kind]=[r['scenario'] for r in rows]
(DEST/'starts.json').write_text(pack(inputs)+'\n')
(DEST/'revision.js').write_text("export const revision='"+REV+"';\n")
for file in ['sim/learn','policy/practice','policy/toss','lab/fixedWait']:
    (DEST/(Path(file).name+'.txt')).write_bytes((SRC/'src'/(file+'.ts')).read_bytes())

def mark(source,changes):
    for before,after in changes:
        if source.count(before)!=1:
            raise ValueError('Unexpected source at '+before)
        source=source.replace(before,after,1)
    return source

def replace_range(source, start, end, change):
    a=source.index(start)
    b=source.index(end, a)
    return source[:a]+change+source[b:]

def plant(s):
    # The gallery already owns an initialized copy of the pinned MuJoCo.
    s=replace_range(s,"import loadMujoco","import { GEOMETRY","")
    s=replace_range(s,'async function load()', 'const vec =', '')
    s=replace_range(s,'  static async create()', '  private readonly worlds', '')
    return "import {invoke} from 'calls'\n"+mark(s,[
        ('private constructor(', 'constructor('),
        ('const target = joints(p)',"const target = invoke('joints',()=>joints(p))"),
        ('mj.mj_step(m,d)',"invoke('mj_step',()=>mj.mj_step(m,d))"),
        ('sample?.(t + dt)',"if(sample)invoke('sample',()=>sample(t + dt))"),
    ])

def program(s):
    return "import {invoke} from 'calls'\nimport {drain} from '../lift'\n"+mark(s,[
        ('return (obs) => {','function* lines(obs){'),
        ('for (const local of locals) vars[local.name] = registers[local.index] = local.read(registers)',
         """for (const local of locals) {
        vars[local.name] = registers[local.index] = invoke(local.name,()=>local.read(registers))
        yield [local.name, vars[local.name]]
      }"""),
        ('const aimX = x(registers), aimY = y(registers)',
         """const aimX = invoke('aim[0]',()=>x(registers)), aimY = invoke('aim[1]',()=>y(registers))
      yield ['aim',[aimX,aimY]]"""),
        ('release(registers) !== 0',"""invoke('release',()=>release(registers)) !== 0
      yield ['open',open,obs.ready,obs.blocked]"""),
        ('pending[i] = updates[i](registers)',"pending[i] = invoke('update',()=>updates[i](registers))"),
        ('return { aim: [aimX, aimY],',"""if(states.length)yield ['waitTicks',pending[0]]
      return { aim: [aimX, aimY],"""),
        ('\n}\n\n/** Decode',"""
  return Object.assign(obs=>drain(lines(obs)), {lines})
}

/** Decode""")
    ])

def simulation(s):
    s=replace_range(s,"export async function createSim", "function distance", "")
    return "import {invoke,nested} from 'calls'\nimport {drain} from '../lift'\n"+mark(s,[
        ("private observe(input", "private *observe(input"),
        ("// Keep the actual", """yield ['observe',this.observation,this.phase]
    // Keep the actual"""),
        ("if (this.age===this.arc.ticks/2) this.release()", """if (this.age===this.arc.ticks/2) {
        invoke('release',()=>this.release())
        yield ['release',this.t]
      }"""),
        ("this.decision = this.controller(this.observation)",
         "this.decision = yield* nested('controller',this.controller.lines(this.observation))"),
        ("if (!this.toss) return this.release()", """if (!this.toss){
        invoke('release',()=>this.release())
        yield ['release',this.t]
        return
      }"""),
        ("this.event('swing',this.task.ball)", "this.event('swing',this.task.ball)\n      yield ['swing',this.t,ticks]"),
        ("step(input: StepInput): Frame {", """step(input: StepInput): Frame {return drain(this.advance(input))}
  *advance(input){"""),
        ("this.plant.tick(this.setpoint,this.closed,input.cup,input.barrier,dropping ? this.sample : undefined)",
         """invoke('Plant.tick',()=>this.plant.tick(this.setpoint,this.closed,input.cup,input.barrier,dropping ? this.sample : undefined))"""),
        ("this.ticks++","""this.ticks++
    yield ['solve',this.t,this.phase,this.closed]"""),
        ("if (this.phase === 'settle') this.settle()", """if (this.phase === 'settle') {
      invoke('settle',()=>this.settle())
      yield ['settle',this.stable,this.result]
    }"""),
        ("if (!this.result) this.observe(input)", "if (!this.result) yield* nested('observe',this.observe(input))"),
    ])

def experiment(s):
    return "import {nested,invoke} from 'calls'\nimport {drain} from '../lift'\n"+mark(s,[
        ('next() {', 'next(){ return drain(this.advance()) }\n  *advance(){'),
        ('this.frame=this.sim.step(this.drive.next())', """const input=invoke('Drive.next',()=>this.drive.next())
    yield ['drive',input]
    this.frame=yield* nested('Episode.step',this.sim.advance(input))"""),
    ])

def learn(s):
    return "import {invoke} from 'calls'\n"+mark(s,[
        ('function learnThrow(', 'function* learnThrow('),
        ('const trace=log.filter(', "yield ['launch',launchVz,launchZ,flight.length]\n  const trace=log.filter("),
        ('const candidates:Policy[]=',"yield ['amplitude',amplitude,estimates.length]\n  const candidates:Policy[]="),
        ('const forecasts=candidates.map((policy,i)=>{', """const forecasts=[]
  for(const [i,policy] of candidates.entries()){"""),
        ('const act=compilePolicy(policy)',"const act=invoke('compilePolicy',()=>compilePolicy(policy))"),
        ('return {order:i===0?2:i+1,rmseMm}\n  })', """forecasts.push({order:i===0?2:i+1,rmseMm})
    yield ['forecast',i,rmseMm,checks.length]
  }"""),
        ('policy:parsePolicy(candidates[chosen],before),', "policy:invoke('parsePolicy',()=>parsePolicy(candidates[chosen],before)),"),
    ])

def validation(s):
    return mark(experiment(s),[
        ('function evaluateRepair(', 'function* evaluateRepair('),
        ('const pairs=validateScenes(spec.scenario,original).map(([name,scenario],index)=>{',
         """const pairs=[]
  for(const [index,[name,scenario]] of validateScenes(spec.scenario,original).entries()){"""),
        ('const before=new Run(sim,{scenario,policy:original}).finish()',
         "const before=invoke('Run.finish · before',()=>new Run(sim,{scenario,policy:original}).finish())"),
        ('const after=new Run(sim,{scenario,policy:proposed}).finish(index===0?record:undefined)',
         "const after=invoke('Run.finish · after',()=>new Run(sim,{scenario,policy:proposed}).finish(index===0?record:undefined))"),
        ('return pair\n  })', """pairs.push(pair)
    yield ['pair',pair,index]
  }""")
    ])

def art(s):
    return mark(s,[("loadAsync('/mark.svg')","loadAsync(new URL('./mark.svg', import.meta.url).href)")])
def panda(s):
    return mark(s,[("fetch('/models/panda.bin')","fetch(new URL('./panda.bin', import.meta.url))")])
transforms={
    'sim/plant':plant,'sim/index':simulation,'policy/program':program,
    'lab/experiment':validation,'sim/learn':learn,
    'scene/index':art,'scene/panda':panda,
}
entry="""
export {Episode} from './sim/index'
export {Plant} from './sim/plant'
export {Run,evaluateRepair} from './lab/experiment'
export {learnThrow} from './sim/learn'
export {drain} from './lift'
export {practicePolicy} from './policy/practice'
export {tossPolicy} from './policy/toss'
export {parsePolicy} from './policy/program'
export {waitAfterTrigger} from './lab/fixedWait'
export {pathPoints} from './lab/track'
"""
lift="""
import {invoke as call,nested as frame} from 'calls'
let depth=0
// An auxiliary episode or a validation window contributes one call at
// its boundary. Only the on-screen trial tracks individual expressions.
export function invoke(name,fn){return depth?fn():call(name,fn)}
export function nested(name,it){return depth?it:frame(name,it)}
export function drain(it){
  depth++
  try{let next;do next=it.next();while(!next.done);return next.value}
  finally{depth--}
}
"""
with TemporaryDirectory() as temp:
    work=Path(temp)
    source=work/'src'
    for f in PINS['files']:
        if not f.startswith('src/') and f!='experiments/learning.json':
            continue
        dest=work/f
        dest.parent.mkdir(exist_ok=True,parents=True)
        rel=f[4:-3]
        s=(SRC/f).read_text()
        if rel in transforms:
            s=transforms[rel](s).replace("from 'calls'","from '../lift'")
        dest.write_text(s)
    (source/'lift.ts').write_text(lift)
    (source/'runtime.ts').write_text(entry)
    def bundle(file,output,opt=()):
        target=work/'bundle.js'
        subprocess.run([str(DEPS/'.bin/esbuild'),file,'--bundle','--format=esm','--target=es2022',
                        '--charset=utf8','--external:calls','--outfile=bundle.js',*opt],check=True,
                        cwd=work,env={**os.environ,'NODE_PATH':str(DEPS),'GOMAXPROCS':'1'})
        text=target.read_text().replace('from "calls"', 'from "../calls.js"')
        if '://'+str(work) in text or str(work) in text:
            raise ValueError('Unexpected absolute paths in build')
        notice=("// Adapted from Misakago and contributors, Make It Miss (Apache-2.0).\n"
                "// "+tree+"\n"
                "// Solver loading, asset paths and resumable observation points changed for this gallery.\n"
                "// See tools/throw/prepare.py and the adjacent LICENSE and NOTICE files.\n")
        (DEST/output).write_text(notice+text)
    if len(sys.argv)>3:
        # Build the untouched upstream loop for an independent local comparison.
        for f in PINS['files']:
            if f.startswith('src/'):
                shutil.copyfile(SRC/f,work/f)
        (source/'runtime.ts').write_text(entry.replace("export {drain} from './lift'",''))
        subprocess.run([str(DEPS/'.bin/esbuild'),'src/runtime.ts','--bundle','--format=esm',
                        '--target=es2022','--charset=utf8','--external:@mujoco/mujoco','--external:node:*',
                        '--outfile='+str(Path(sys.argv[3]).resolve())],check=True,
                       cwd=work,env={**os.environ,'NODE_PATH':str(DEPS),'GOMAXPROCS':'1'})
        sys.exit(0)
    bundle('src/runtime.ts','engine.js')
    bundle('src/scene/index.ts','scene.js',['--minify','--legal-comments=inline'])

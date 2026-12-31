"""Build the Go2 task from a pinned Three Hits checkout. Does not read results."""
from pathlib import Path
from types import SimpleNamespace
import argparse
import gzip
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap

REV = 'd42639ec3598a6a9fe2bf3f7b8f17d4dc64c63f9'
CHECK = {
    'policy.cpp': 'c05acaf02c86a9a3c20a45e7d22d0fec26fa3ca30d745b077f7fd4c77407ac2d',
    'sim.py': '16b8bbb7dba195dfb3a474c79bc0db0714a301422bedc18795b3334b593e67b1',
    'model/go2.xml': '50adb09a4365293e2acdaf2010ae35a82b0f09fea18ae51806fef91e310ed04a',
    'unitree/go2.xml': '2014a3d76e30f17ab9447d8a67bd015291f74fa4d71ae30d005f1a32bd693d4b',
    'LICENSE': '38389f851612ae3c3ac494c0411e395354239f172a18adc857afded977c81302',
    'unitree/LICENSE': 'a5d73fc4aca9074e3e6fe0b1a0ba763cf9514b2249b7390ed20fe8d53630bf25',
    'model/LICENSE': '7e2dfda59b98e38d123f539b59ecb637ffd8908d19e09f7765884a309f010d40',
    'SOURCE.md': '85db75e47244c4dc170b4a4f52e6edf6a2c69eec5aacaaf24ee5420d2ab663c3',
}
DEST = Path(__file__).resolve().parents[2] / 'docs/lab/go2/hits'

# Insert only after an executed statement. The single-statement conditionals at
# 37 and 72 get braces so that the hit record itself remains conditional.
OBSERVE = {
    13: 's[34],s[35],s[36],s[37]', 14: 'A', 15: 'B', 16: 'C', 17: 'sum,weights',
    18: 'i', 19: 'q[0],q[1],q[2]', 20: 'a,b,c,sign', 21: 'x', 22: 'h',
    23: 'y', 24: 'z', 25: 'rel', 26: 'w,s[34+i]', 27: 'sum,last[i]-rel', 28: 'weights',
    29: 'last[i]', 33: 'acc', 34: 'velocity', 35: 'recovery',
    36: 'fabs(acc)>22,recovery', 37: 't>0 && weights>5 && recovery==0,weights,recovery',
    38: 'velocity,sum/(dt*weights)', 39: 'drift', 40: 'strafe',
    43: 't', 44: 'q[0],dq[0]', 45: 'period,duty,height', 46: 'ramp',
    47: 'velocity,drift,strafe,recovery', 48: 'yaw', 49: 'turn', 50: 'i',
    51: 'side,b', 53: 'phase', 54: 'f', 55: 'vx,vy', 56: 'path', 57: 'x',
    58: 'y,z', 60: 'd', 61: 'bend', 62: 'cmd[0],cmd[1],cmd[2]', 64: 'force',
    65: 'ff[0],ff[1],ff[2]', 66: 'k', 67: 'j', 68: 'desired', 69: 'u,q[j],cmd[k],dq[j]',
    72: 'f>0.15 && f<0.49 && s[34+i]>32 && k==1,f,s[34+i]', 73: 'u',
    74: 'limit', 75: 'out[j],u', 76: 'prev[j]', 79: 't', 83: 'sensors[0]', 84: 'torques[0]'
}

PRELUDE = '''
static double records[320][7];
static int count;
static inline void observe(int row,int i,int k,double a,double b=0,double c=0,double d=0){
    if(count==320) __builtin_trap();
    auto& r=records[count++];
    r[0]=row;r[1]=i;r[2]=k;r[3]=a;r[4]=b;r[5]=c;r[6]=d;
}
'''

# Run the original and observed entry points independently. The fast path
# always uses the observed program. Tests can run both for every control tick.
EPILOGUE = '''
static double packet[38], motors[12], checkmotors[12];
static RawPolicy reference;
static Policy measured;
extern "C" {
double* input(){return packet;}
double* output(){return motors;}
double* trace(){return &records[0][0];}
const Policy* memory_state(){return &measured;}
void reset(){measured=Policy{}; reference=RawPolicy{};}
int control(int check){
    count=0;
    tick(&measured,packet,motors);
    if(check){
        raw_tick(&reference,packet,checkmotors);
        for(int j=0;j<12;j++) if(motors[j]!=checkmotors[j]) return -1;
        if(__builtin_memcmp(&measured,&reference,sizeof(measured))!=0) return -2;
    }
    return count;
}
}
static_assert(sizeof(Policy)==22*sizeof(double));
'''

def compile_policy(source, compiler, target):
    lines = []
    for n, line in enumerate(source.splitlines(), 1):
        if n not in OBSERVE:
            lines.append(line)
            continue
        leg = 'i' if 18 <= n <= 29 or 50 <= n <= 76 else '-1'
        axis = 'k' if 66 <= n <= 76 else '-1'
        record = f'observe({n},{leg},{axis},{OBSERVE[n]});'
        if n in (37, 72):
            lines += [record, line+' {']
        elif n in (38, 73):
            lines += [line, record, '}']
        elif n == 47:
            # Record the call at entry. The return values follow it.
            lines += ['observe(47,-1,-1,velocity,drift,strafe,recovery);', line, record]
        else:
            lines += [line, record]
    # Namespace the three C entry points and class, leaving the original
    # computation untouched. Avoid renaming the tick member.
    raw = source.replace('Policy', 'RawPolicy').replace('void tick(void*', 'void raw_tick(void*')
    raw = raw.replace('create_policy', 'raw_create').replace('destroy_policy', 'raw_destroy')
    raw = raw.replace('constexpr double dt', 'inline constexpr double dt')
    # Shared constants were declared by raw.
    lines[4] = ''
    code = raw+'\n'+PRELUDE+'\n'+'\n'.join(lines)+'\n'+EPILOGUE
    exports = 'input output trace memory_state reset control'.split()
    with tempfile.TemporaryDirectory() as folder:
        src = Path(folder)/'policy.cpp'
        src.write_text(code)
        subprocess.run([str(compiler), '-std=c++17', '-O3', '-ffp-contract=off',
                        '-mexec-model=reactor', '-fno-exceptions', '-fno-rtti',
                        '-Wl,--strip-all', *(f'-Wl,--export={name}' for name in exports),
                        src, '-o', target], check=True)

def configs(root, sim, group):
    # Capture only model XML and initial conditions from the original constructors.
    # Keep every written XML decimal. A shared template avoids storing 500 copies.
    sim.mj = SimpleNamespace(MjModel=SimpleNamespace(from_xml_string=lambda s:s),
                             MjData=lambda _:SimpleNamespace(qpos=sim.np.zeros(22)),
                             mj_forward=lambda *_:None)
    result = dict(stations=sim.STATIONS, width=sim.WIDTH, length=sim.LENGTH,
                  radius=sim.RADIUS, steps=sim.LIMIT, dt=sim.DT, finish=sim.FINISH, cases=[])
    for seed in range(90031000, 90031500):
        cfg = sim.design(seed,group)
        xml = sim.scene(cfg).replace(str(root/'model/assets'), 'assets')
        start = sim.reset(None,cfg).qpos.tolist()
        dom = sim.ET.fromstring(xml)
        changes = []
        def field(node, name):
            changes.append(node.attrib[name])
            node.attrib[name] = f'@@{len(changes)-1}@@'
        field(dom.find('.//default[@class="foot"]/geom'), 'friction')
        wb = dom.find('worldbody')
        for i in range(sim.N):
            field(wb.find(f'geom[@name="slab{i}"]'), 'pos')
        for i in range(3):
            h = wb.find(f'body[@name="hammer{i}"]')
            field(h,'pos')
            field(h.find(f'geom[@name="bob{i}"]'), 'mass')
        if group == 'stress':
            field(wb.find('body/inertial'), 'mass')
            field(dom.find('.//default[@class="go2"]/joint'), 'damping')
        pieces = re.split(r'@@([0-9]+)@@',sim.ET.tostring(dom,encoding='unicode'))
        template = pieces[::2]
        changes = [changes[int(index)] for index in pieces[1::2]]
        assert len(template)==len(changes)+1
        assert result.setdefault('template',template)==template
        assert ''.join(x+y for x,y in zip(template,changes+['']))==xml
        result['cases'].append(dict(seed=seed, start=start, values=changes,
            friction=cfg['mu'], heights=cfg['heights'], masses=cfg['mass'],
            gates=[x-a for x,a in zip(sim.STATIONS,cfg['lead'])],
            **{k:cfg[k] for k in ('bias','lag','payload','damping') if k in cfg}))
    return gzip.compress(json.dumps(result,separators=(',',':'),allow_nan=False).encode(),9,mtime=0)

def build(root, compiler, out):
    files = {}
    out.mkdir(parents=True,exist_ok=True)
    for name, digest in CHECK.items():
        assert hashlib.sha256((root/name).read_bytes()).hexdigest()==digest, name
    sys.path.insert(0, str(root))
    import sim
    assert sim.np.__version__=='2.6.0'
    for name in ('policy.cpp','sim.py','LICENSE','model/LICENSE','unitree/LICENSE','SOURCE.md'):
        dst = name.replace('/','-')+('' if name.endswith('.md') else '.txt')
        shutil.copyfile(root/name,out/dst)
    compile_policy((root/'policy.cpp').read_text(),compiler,out/'policy.wasm')
    for group in ('course','unitree','stock','stress'):
        data = configs(root,sim,group)
        (out/(group+'.bin')).write_bytes(data)
        print(group,len(data))
    source = (root/'sim.py').read_text()
    noise = textwrap.dedent(source[source.index('        rng=np.random.default_rng(seed+817521)'):
                                   source.index('        lag=cfg')])
    code = 'import numpy as np\nLIMIT = 6250\ndef perturbations(seed, bias):\n'
    code += textwrap.indent(noise.replace("cfg['bias']", 'bias'), '    ')
    code += '    return np.column_stack((cs, sn, noise))\n'
    (out/'noise.py').write_text(code)
    for path in sorted(out.iterdir()):
        if path.suffix in ('.wasm','.bin','.py') or path.name in ('policy.cpp.txt','sim.py.txt'):
            files[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    pin = dict(rev=REV,sha256=files)
    (out/'pin.js').write_text('export const pin = '+json.dumps(pin, indent=2)+';\n')

if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root', type=Path)
    cli.add_argument('compiler', type=Path)
    cli.add_argument('--out', type=Path, default=DEST)
    args = cli.parse_args()
    build(args.root.resolve(),args.compiler,args.out)

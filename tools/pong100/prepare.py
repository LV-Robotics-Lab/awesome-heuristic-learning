"""Convert observations and check actions for the pinned Pong policy archive."""
from pathlib import Path
import argparse, ast, csv, gzip, hashlib, json, re, subprocess

PIN='c81573d573b183f02d9437dadf9b63d886655d2d'
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/'docs/lab/pong100'
DIGEST=lambda b:hashlib.sha256(b).hexdigest()


def policy(raw):
    # The pinned functions have one state argument and no environment dependencies.
    # Accept only the arithmetic, comparisons, branches and dictionary reads they use.
    tree=ast.parse(raw)
    if len(tree.body)!=1 or not isinstance(tree.body[0],ast.FunctionDef) or tree.body[0].name!='policy':
        raise ValueError('expected one policy function')
    allowed='Add And Assign Attribute BinOp BoolOp Call Compare Constant Div FunctionDef Gt GtE If IfExp Load Lt LtE Module Mult Name Not Or Return Store Sub Subscript USub UnaryOp While arg arguments'.split()
    for node in ast.walk(tree):
        if type(node).__name__ not in allowed: raise ValueError(type(node).__name__)
        if isinstance(node,ast.Attribute) and not (node.attr=='get' and isinstance(node.value,ast.Name) and node.value.id=='state'):
            raise ValueError('expected state.get')
        if isinstance(node,ast.Name) and node.id.startswith('_'): raise ValueError(node.id)
        if isinstance(node,ast.Call) and not (isinstance(node.func,ast.Attribute) or
                (isinstance(node.func,ast.Name) and node.func.id in ('abs','max'))):
            raise ValueError('unexpected call')
    scope={'__builtins__':{},'abs':abs,'max':max}
    exec(compile(tree,'archived-policy','exec'),scope)
    return scope['policy']


def prepare(root,local):
    OUT.mkdir(exist_ok=True,parents=True)
    # Read tracked project files from the exact commit even if a working tree differs.
    blobs=dict((name,sha) for line in subprocess.check_output(['git','-C',root,'ls-tree','-r',PIN],text=True).splitlines()
               for item,name in [line.split('\t')] for sha in [item.split()[2]])
    def read(path):
        b=(root/path).read_bytes()
        if hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()!=blobs[path]: raise ValueError(path)
        return b
    ids={}
    versions=[]
    for i in range(1,101):
        raw=read(f'policy_archive/{i:03d}/pong_policy.py')
        first=ids.setdefault(raw,i)
        versions.append(first)
        if local and first==i:
            dest=OUT.parents[1]/f'media/sources/pong-{i:03d}.py.txt'
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(raw)
    assert list(ids.values())==[1,2,3,4,6,7,10,17,30,33,39,40,43,45,52,53,56,78,81]
    assert ids[read('pong_policy.py')]==81
    margins=[]
    for row in csv.DictReader(read('results/policy_archive_eval.csv').decode().splitlines()):
        assert int(row['archive'])==len(margins)+1
        margins.append(float(row['average_margin']))
    assert len(margins)==100
    # x=0 is reserved for an invisible ball. The last byte is the logged action
    # and is excluded from every policy's input.
    tape=bytearray()
    games=[]
    states=[]
    for seed in range(30):
        lines=read(f'eval_traces/pong_policy_trace_{seed+1:02d}.md').decode().splitlines()
        assert f'Seed: {seed}.' in lines
        points=[]
        start=len(states)
        for line in lines:
            if line.startswith('## Point '):
                points.append(len(states)-start)
            if not re.match(r'^\d+ ',line):continue
            i,*values=line.split()
            assert int(i)==len(states)-start
            if len(values)==2 and values[0]=='S':
                x=y=dx=dy=py=pdy=0
                a=int(values[-1])
                state={'ball_visible':False}
            else:
                x,y,dx,dy,py,pdy,a=map(int,values)
                assert x>0
                state=dict(ball_visible=True,ball_x=x,ball_y=y,ball_dx=dx,ball_dy=dy,player_y=py,player_dy=pdy)
            states.append(state)
            tape.extend([x,y,dx+128,dy+128,py,pdy+128,a])
        assert points[0]==0
        games.append(dict(seed=seed,start=start,count=len(states)-start,points=points))
    assert len(states)==171386
    targets=tape[6::7]
    checks={}
    for source,i in ids.items():
        actions=bytes(map(policy(source),states))
        if i==81:assert actions==targets
        checks[i]={'digest':DIGEST(actions),'different':sum(a!=b for a,b in zip(actions,targets))}
    meta=dict(commit=PIN,frames=len(states),versions=versions,margins=margins,games=games,
              digest=DIGEST(tape),sources={i:DIGEST(s) for s,i in ids.items()})
    (OUT/'archive.js').write_text('export const archive='+json.dumps(meta,separators=(',',':'))+';\n')
    (OUT/'observations.bin').write_bytes(gzip.compress(tape,mtime=0))
    (HERE/'reference.json').write_text(json.dumps(checks,indent=2)+'\n')
    print('Frames',len(states),'snapshots',len(versions),'distinct',len(ids),'first vs final',checks[1]['different'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--local-originals',action='store_true')
    args=parser.parse_args()
    prepare(args.root,args.local_originals)

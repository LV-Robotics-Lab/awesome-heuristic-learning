"""Verify simulator, policy, literal decompression and sealed trial plan."""
import ast
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import zlib

PIN='5a20842e9496fb78fe7e08a869d981a204645059'
ARCHIVE='4bc07a4001f2c895f864aef8fa0c0847ac839cd5fc34103d11071f1d90fee6b0'
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/lab/five4564'
EVIDENCE='results/holdout_100/'
FAIL=3934075752061555
POLICY='38b1fe2c193237d43d83450ffd201a3700e24610ddccc39b3db0831747c08ea7'
MINIFIED='635e6acdc551639e3eaab64049ae140a4f3fb36fc7437bf3b7d26986935d4548'
FILES={
    'LICENSE':'2bce494ced4bcc505b9c367ca8c15185bd4d4a5ce8cf9be53dd1ac369ab24a67',
    'assets/agilex_piper/LICENSE':'e32d78fd3761052ab0b2bb42fef8a7a9ad3f298d315d305333c349d2aff1f134',
    'NOTICE.md':'67958490bf1133b3b39aa3a48234147b9fd186cee7b2d7754032cbc5b20b47df',
    EVIDENCE+'manifest.json':'1ba6d6c280b7c5da63aa53bc0142f2bdf86944389af42a75aed8de31fe8dab91',
    EVIDENCE+'episodes.jsonl':'5c10719e240a02fb34b87009c9186814311754651db3d577675ad490980cbfb1',
    'minified_policy.py':MINIFIED, 'sim/policy.py':POLICY,
}
TASKS=dict(jepa='jepa_arrange',disturb='jepa_perturb',marker='marker_insert',pods='airpods_insert',cube='rubiks_turn')


def checked(path,want):
    b=path.read_bytes()
    if sha256(b).hexdigest()!=want:
        raise ValueError(f'Unexpected file {path}')
    return b


def verify(root):
    root=Path(root).resolve()
    manifest=json.loads(checked(root/EVIDENCE/'manifest.json',FILES[EVIDENCE+'manifest.json']))
    assert manifest['holdout'] and manifest['policy_bytes']==4564 and len(manifest['jobs'])==1000
    for f,want in {**manifest['sha256'],**FILES}.items():
        checked(root/f,want)
    b=(root/'sim/policy.py').read_bytes()
    assert len(b)==4564
    # Parse only the one expected string literal. Do not run an opaque decoder.
    tree=ast.parse(b)
    blob=tree.body[1].value.args[0].args[0].func.value
    assert isinstance(blob,ast.Constant) and type(blob.value) is str
    raw=blob.value.encode('latin-1')
    blob.value=''
    skeleton=ast.parse("""import zlib;exec(zlib.decompress("".encode('l1')))""")
    assert ast.dump(tree)==ast.dump(skeleton)
    text=zlib.decompress(raw)
    assert len(text)==10333 and text==(root/'minified_policy.py').read_bytes()
    expected=[json.loads(s) for s in (root/EVIDENCE/'episodes.jsonl').read_text().splitlines()]
    records={r['seed']:r for r in expected}
    jobs=manifest['jobs']
    assert len(jobs)==len(records)==len(expected)
    count=Counter()
    for task,seed,radius in jobs:
        r=records[seed]
        assert task in TASKS.values() and radius in [0,5] and 0<seed<2**53
        assert task==r['task'] and r['condition']==('shifted' if radius else 'normal')
        count[task,radius]+=1
    assert len(count)==10 and set(count.values())=={100}
    assert [r['seed'] for r in expected if not r['passed']]==[FAIL]
    return jobs,records


def group(jobs):
    return {key:[[seed for task,seed,mm in jobs if task==name and mm==radius]
                 for radius in (0,5)] for key,name in TASKS.items()}


def examples(jobs):
    seeds=group(jobs)
    ids=[FAIL,seeds['disturb'][0][3],seeds['disturb'][0][1]]
    for pair in seeds.values():
        ids.extend([pair[0][0],pair[1][0]])
    return list(dict.fromkeys(ids))

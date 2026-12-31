
"""Verify pinned files, the authors' two offline checks and each policy's command sequence."""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
import lzma
from pathlib import Path
import platform
import re
import subprocess
import sys
import tempfile
from urllib.request import urlopen

HERE=Path(__file__).resolve().parent
MANIFEST=(HERE.parents[1]/'docs/lab/lambda-star/manifest.js').read_text()
SHA=re.search(r"sha='([a-f0-9]{40})'",MANIFEST)[1]
FILES=json.loads(re.search(r'files=(\{.*?\});',MANIFEST,re.S)[1])
EXTRA=json.loads((HERE/'reference.json').read_text())


def verify(root, download):
    for path, expected in {**FILES,**EXTRA}.items():
        dest=root/path
        if download:
            first=f'https://raw.githubusercontent.com/sc2musa/lambda-star/{SHA}/{path}'
            second=f'https://cdn.jsdelivr.net/gh/sc2musa/lambda-star@{SHA}/{path}'
            for link in [first,second]:
                try:
                    with urlopen(link,timeout=25) as response:
                        data=response.read(1_000_001)
                    if hashlib.sha256(data).hexdigest()==expected:
                        break
                except OSError:
                    pass
            else:
                raise ValueError('Cannot verify '+path)
            dest.parent.mkdir(exist_ok=True,parents=True)
            dest.write_bytes(data)
        if hashlib.sha256(dest.read_bytes()).hexdigest()!=expected:
            raise ValueError('Unexpected bytes for '+path)


def original(root,*command):
    run=subprocess.run([sys.executable,'-I','-S','-B',*command],
                       cwd=root,capture_output=True,text=True,check=True)
    return run.stdout


def compare(root):
    numbers=original(root,'check_results.py')
    if 'DIFF' in numbers or 'all checked numbers agree' not in numbers:
        raise ValueError(numbers)
    checks=sum(line.startswith('ok ') for line in numbers.splitlines())
    spec=importlib.util.spec_from_file_location('code_policy',root/'prompts/tools/code_policy.py')
    driver=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(driver)
    outputs={}
    for key in ['final','mid']:
        folder='policies/'+key
        summary=original(root,'run_policy_offline.py','--policy',folder)
        agent=driver.PolicyInstance.from_directory(root/folder)
        histogram=Counter()
        digest=hashlib.sha256()
        same=empty=0
        first=None
        prefixes=[]
        with lzma.open(root/'example_game/final_seed700900009.jsonl.xz','rt',encoding='utf-8') as f:
            for i,line in enumerate(f,1):
                record=json.loads(line)
                result=agent.tick(record['observation'])
                commands=[r['intent'] for r in result['emitted_intents']]
                histogram.update(c['kind'] for c in commands)
                equal=commands==record['commands']
                if equal:
                    same+=1
                    empty+=int(not commands)
                elif first is None:
                    first=i
                canonical=json.dumps(commands,sort_keys=True,allow_nan=False,separators=(',',':'))
                digest.update(canonical.encode('utf-8')+b'\n')
                prefixes.append([digest.hexdigest(),same,sum(histogram.values()),first])
        if f'steps with exactly the commands of the recorded game: {same} of {i}' not in summary:
            raise ValueError('Disagreement with original offline check')
        if any(f'{k} {v}' not in summary for k,v in histogram.items()):
            raise ValueError('Command totals differ')
        outputs[key]={'policyBundleSha256':agent.identity['bundle_sha256'],
                      'decisions':i,'matches':same,'bothEmpty':empty,'firstDifference':first,
                      'commands':sum(histogram.values()),'byKind':dict(histogram),
                      'commandsSha256':digest.hexdigest(),'prefixes':prefixes}
    return {'sha':SHA,'nativePython':platform.python_version(),'paperAndReadmeChecks':checks,'policies':outputs}


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cache',type=Path,help='local tree of the pinned public files')
    args=ap.parse_args()
    sys.dont_write_bytecode=True
    with tempfile.TemporaryDirectory() as d:
        root=Path(d)
        if args.cache:
            source=args.cache.resolve()
            verify(source,False)
            for path in {**FILES,**EXTRA}:
                (root/path).parent.mkdir(parents=True,exist_ok=True)
                (root/path).write_bytes((source/path).read_bytes())
        verify(root,not args.cache)
        print(json.dumps(compare(root),separators=(',',':')))


if __name__=='__main__':
    main()

"""Compare browser verdicts against the matched YQ release records."""
import json
from pathlib import Path
import sys
from pack import CASES


def compare(rgb, path):
    root=rgb/'results/match'
    cases=list(map(json.loads,(root/'cases.jsonl').read_text().splitlines()))
    peers={item['index']:item for p in root.glob('pairs-*.jsonl') for item in map(json.loads,p.open())}
    seen=set()
    results=[]
    counts=dict(verdict=0,images=0,duration=0)
    for row in map(json.loads,path.open()):
        task,i,program=row['task'],row['layout'],row['revision']
        assert i in CASES[task] and (i,program) not in seen
        assert peers[i]['seed']==cases[i]['scene']['seed']
        seen.add((i,program))
        reference=peers[i][{'brian':'baseline','release':'entry'}[program]]
        actual=row['result']
        same=actual['success']==reference['success']
        count=actual.get('frames')==reference.get('frames')
        delta=actual.get('steps',0)-reference['steps']
        counts['verdict']+=same;counts['images']+=count;counts['duration']+=delta==0
        results.append(dict(case=i, task=task, revision=program, seed=str(peers[i]['seed']),
            browser=actual, upstream=reference, delta_steps=delta, frames_by_step=row["sample"],
            call_paths=row["paths"], operations=row["counts"]))
    assert seen=={(i,s) for ids in CASES.values() for i in ids for s in ('brian','release')}
    summary=dict(cases=len(seen)//2, runs=len(seen), matched=counts,
        max_delta_steps=max(abs(r['delta_steps']) for r in results),
        total_steps=sum(r['browser']['steps'] for r in results),
        total_images=sum(sum(r['browser']['frames']) for r in results))
    print(json.dumps(dict(summary=summary, trials=results), indent=2))

if __name__=='__main__':
    compare(Path(sys.argv[1]),Path(sys.argv[2]))

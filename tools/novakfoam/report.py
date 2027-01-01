"""Build the evidence table. The policy worker has no dependency on this file."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

def read(path):
    return json.loads(path.read_text())

def runs(path):
    items = {}
    for line in path.read_text().splitlines():
        item = json.loads(line)
        row = item.get('result', item)
        items[row['seed']] = item
    assert sorted(items) == list(range(100,120))
    return items

def compact(row):
    return {'pass':row['pass'], 'moves':row['moves'], 'mm':row['gt_max_pos_err_mm'],
            'deg':row['gt_max_yaw_err_deg'], 'vision':row['vision_pass'], 'gt':row['gt_pass'],
            'flat':row['upright_ok'], 'settled':row['settle_ok']}

def describe(move):
    return [move['label'], move['grasp_idx'], move['staging']] if move else None

def split(a, b):
    src, dst = a['moves_log'], b['moves_log']
    for i in range(max(len(src),len(dst))):
        p, q = describe(src[i] if i < len(src) else None), describe(dst[i] if i < len(dst) else None)
        if p != q:
            return [i+1, p, q]
    return None

def main():
    p = argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('work',type=Path)
    p.add_argument('browser',type=Path)
    p.add_argument('dest',type=Path)
    a = p.parse_args()
    native = runs(a.work/'native.jsonl')
    assert native == runs(a.source/'holdout_newmat_dr_v5.jsonl')
    client = runs(a.browser)
    cross, same = [read(a.work/'frames'/name) for name in ('paired.json','aligned.json')]
    table = []
    for seed, original in sorted(native.items()):
        run = client[seed]
        result = run['result']
        assert original['init_poses'] == result['init_poses'] and original['dr'] == result['dr']
        assert original == dict(read(a.work/f'frames/{seed}/inputs.json')['result'],
                                policy_sha256=sha256((a.source/'policy.py').read_bytes()).hexdigest())
        r, s = [x['runs'][seed-100] for x in (cross,same)]
        assert seed == r['seed'] == s['seed']
        assert s['same'] and s['paths'] == 9*original['moves']
        table.append(dict(seed=seed, native=compact(original), browser=compact(result),
                          first=split(original,result), steps=run['steps'], samples=run['samples'],
                          fixedImages=r, aligned=s))
    a.dest.write_text(json.dumps(dict(browser=cross['version'],native=['3.12.15','2.2.6','5.1.0'],
                                      aligned=same['cv'],rows=table),ensure_ascii=False,indent=2)+'\n')
    for k in ('native','browser'):
        print(k,sum(r[k]['pass'] for r in table),sum(r[k]['moves'] for r in table))
    print('Different decisions',sum(r['first'] is not None for r in table))
    print('Different verdicts',[r['seed'] for r in table if r['native']['pass'] != r['browser']['pass']])

if __name__ == '__main__':
    main()

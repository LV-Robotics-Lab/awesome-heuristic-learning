"""Check all published layouts and why the separate 5,000 have no unique row IDs.

The two extra manifests illustrate generator sensitivity only. They are not
claimed as the author's hidden starts. No additional task is evaluated here.
"""
from argparse import ArgumentParser
import importlib.util
import json
from pathlib import Path

from source import COMMIT, SPLITS, inputs, sha


def digest(rows):
    return sha(''.join(json.dumps(r)+'\n' for r in rows).encode())


def main(checkout):
    original = inputs(checkout)  # verify pin.json before importing any source
    spec = importlib.util.spec_from_file_location('trial_generator', checkout/'benchmark/generate.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    master = int((checkout/'benchmark/trials/seed.txt').read_text())
    all_splits = module.generate(master)
    for name in SPLITS:
        items = [r for k,(r,_) in original.items() if k.startswith(name+'-')]
        assert len(items)==1000 and all_splits[name]==items
    unique = {row['seed'] for row,_ in original.values()}
    assert len(unique)==3000
    extra = 987654321
    a = module.generate(extra, dev=0, standard=0, perturbed=1000)['perturbed']
    b = module.generate(extra, dev=200, standard=200, perturbed=1000)['perturbed']
    assert len(a)==len(b)==5000 and a!=b
    print(json.dumps({
        'commit':COMMIT, 'primary_seed':master, 'regenerated':len(unique),
        'above_javascript_safe_integer':sum(s>2**53-1 for s in unique),
        'separate_validation':{
            'master':extra,
            'purpose':'Generator sensitivity only. Neither manifest is asserted to be the evaluation set.',
            'rows_per_variant':len(a),
            'dev_0_standard_0_perturbed_1000':digest(a),
            'dev_200_standard_200_perturbed_1000':digest(b),
            'same_row_same_position':sum(x==y for x,y in zip(a,b,strict=True)),
            'seeds_in_both':len({x['seed'] for x in a}&{y['seed'] for y in b})
        }
    },indent=2))


if __name__=='__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    main(parser.parse_args().checkout)

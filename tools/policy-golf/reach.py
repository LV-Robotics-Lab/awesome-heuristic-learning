"""Test the four FetchReach programs from the published size comparison."""
from pathlib import Path
import argparse
import json
import sys
from types import ModuleType
sys.path.insert(0,str(Path(__file__).resolve().parent))
from verify import checked, HERE
from report import csv_bytes


def run(root):
    files = checked(root)
    common = ModuleType('common')
    exec(compile(files['common.py'],str(root/'common.py'),'exec'),common.__dict__)
    main = json.loads(files['results/verified.json'])['fetch-reach']
    other = json.loads(files['results/frontier.json'])['fetch-reach']
    records = []
    for row in sorted([main, *other],key=lambda x:x['bytes']):
        assert len(files[row['file']]) == row['bytes']
        ref = set(row['failed'])
        assert min(row['n']-row['success'],40) == len(ref)
        count = 0
        for seed in range(300000,300500):
            trial = common.episode(('fetch-reach',str(root/row['file']),seed))
            count += int(trial['success'])
            first = trial['steps'] if trial['any_step'] else ''
            records.append((row['bytes'],seed,first,int(trial['success'])))
        print(row['file'], 'published', row['success'], 'native',count,flush=True)
    return csv_bytes(('bytes','seed','first','terminal'),records)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout',type=Path)
    parser.add_argument('--write',action='store_true')
    args = parser.parse_args()
    data = run(args.checkout)
    output = HERE/'reach.csv'
    if args.write:
        output.write_bytes(data)
    elif data != output.read_bytes():
        raise SystemExit('FetchReach outputs differ')

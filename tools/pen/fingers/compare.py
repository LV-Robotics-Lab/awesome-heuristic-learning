"""Compare paired Dex5-S runs. No third-party packages required."""
import argparse
import csv
import gzip
import io
import json
import math
import re
from pathlib import Path


HERE = Path(__file__).resolve().parent
SITE = HERE.parents[2] / 'docs/lab/pen/fingers'
PLAN = json.loads((SITE/'plan.json').read_text())
KEY = ['group', 'split', 'seed']
DATA = ['hold', 'sequence', 'passed', 'turns', 'touch', 'floor', 'end', 'warning']
FIELDS = KEY + [os+'_'+field for os in ('native','chrome') for field in DATA]


def rows(folder, group, part, count):
    with (folder / f'{group}-{part}.csv').open(newline='') as stream:
        table = csv.DictReader(stream)
        assert table.fieldnames == KEY + DATA
        records = list(table)
    first = PLAN['first'] + PLAN['size']*PLAN['splits'].index(part)
    assert len(records) == count
    for n,row in enumerate(records):
        assert [row[k] for k in KEY] == [group,part,str(first+n)]
        assert re.fullmatch('[a-f0-9]{64}',row['sequence'])
        assert 0 < int(row['hold']) < 100
        assert row['passed'] in ('1','0') and row['warning'] in ('1','0')
        assert math.isfinite(float(row['turns'])) and float(row['turns']) >= 0
        end = int(row['end'])
        assert 0 < end <= 12000
        if row['touch']:
            assert 0 < int(row['touch']) <= end
        if row['floor']:
            assert int(row['floor']) == end
        if row['passed'] == '1':
            assert row['touch'] and not row['floor'] and row['warning']=='0' and end==12000
            assert float(row['turns']) >= 10
    return records


def stats(records):
    def total(key):
        return sum(int(r[key]) for r in records)
    def changed(key):
        return sum(r['native_'+key]!=r['chrome_'+key] for r in records)
    def turns(r):
        return abs(float(r['native_turns'])-float(r['chrome_turns']))
    gap = max(records,key=turns)
    return dict(n=len(records), native_pass=total('native_passed'), chrome_pass=total('chrome_passed'),
                pass_flips=changed('passed'), command_changes=changed('sequence'),
                hold_changes=changed('hold'), touch_changes=changed('touch'), floor_changes=changed('floor'),
                max_turn_difference=round(turns(gap),4), largest_gap_seed=gap['seed'] if turns(gap) else '',
                native_steps=total('native_end'), chrome_steps=total('chrome_end'),
                native_warnings=total('native_warning'), chrome_warnings=total('chrome_warning'))


def table(rows):
    dest=io.StringIO()
    writer=csv.DictWriter(dest,fieldnames=rows[0].keys(),lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    return dest.getvalue().encode()


def collect(a,b,groups,parts,count):
    summary,paired=[],[]
    for g in groups:
        for p in parts:
            native=rows(a,g,p,count)
            chrome=rows(b,g,p,count)
            sample=json.loads((b/f'{g}-{p}.json').read_text())
            assert sample['sequence']==chrome[0]['sequence']
            assert sample['physics']==int(chrome[0]['end'])
            assert sample['writes']==(sample['physics']+3)//4
            block=[]
            for x,y in zip(native,chrome,strict=True):
                values=[x[k] for k in KEY]+[r[k] for r in (x,y) for k in DATA]
                block.append(dict(zip(FIELDS,values,strict=True)))
            paired.extend(block)
            summary.append(dict(group=g,script=PLAN['groups'][g]['script'],split=p,**stats(block)))
    return summary,paired


def illustrate(paired):
    def selected(r,bands,rule):
        # Same eleven pairs for the adapted and the coarse programs.
        return r['split'] in bands and r['group'][2]==rule and r['group'][:2]+'g' in PLAN['groups']
    for bands,mode in [('T','t'),('A','t'),('DE','t'),('DE','g')]:
        group=[r for r in paired if selected(r,bands,mode)]
        assert len(group)==11*len(bands)*PLAN['size']
        print(bands,mode,stats(group))
    # Match the timing used by the published no-fine baseline across all 11 settings.
    matched = [g[:2] for g in PLAN['groups'] if g[2]=='g']
    coarse = {g+('a' if g+'a' in PLAN['groups'] else 'g') for g in matched}
    assert len(coarse)==11
    for bands in ('T','A','DE'):
        group=[r for r in paired if r['group'] in coarse and r['split'] in bands]
        assert len(group)==11*len(bands)*PLAN['size']
        print(bands,'no-fine · original holds',stats(group))
    for key in ('05t','05a','05g','05m'):
        group=[r for r in paired if r['group']==key and r['split'] in 'DE']
        print('DE',key,stats(group))


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('native',type=Path)
    ap.add_argument('chrome',type=Path)
    ap.add_argument('--out',type=Path,default=HERE)
    ap.add_argument('--mini',action='store_true')
    ap.add_argument('--splits',default=PLAN['splits'])
    args=ap.parse_args()
    parts='T' if args.mini else args.splits
    assert len(set(parts))==len(parts) and set(parts)<=set(PLAN['splits'])
    if args.out.resolve()==HERE and not args.mini:
        assert parts==PLAN['splits'], 'Use a separate output folder for partial results'
    summary,paired=collect(args.native,args.chrome,sorted(PLAN['groups']),parts,1 if args.mini else PLAN['size'])
    args.out.mkdir(exist_ok=True,parents=True)
    print('Total',stats(paired))
    if args.mini:
        (args.out/'example.csv').write_bytes(table(paired))
    else:
        (args.out/'summary.csv').write_bytes(table(summary))
        (args.out/'trials.csv.gz').write_bytes(gzip.compress(table(paired),mtime=0))
        if parts==PLAN['splits']:
            illustrate(paired)

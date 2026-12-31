"""Compare each closed loop against native runs under the same condition."""
import argparse
import csv
import gzip
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from pack import np, ROBOTS

def read(results,kind,level):
    rows={}
    for line in (results/f'{kind}-{level}.jsonl').read_text().splitlines():
        row=json.loads(line)
        assert row['level']==level and row['full']==(kind=='full')
        key=(row['robot'],row['condition'],row['seed'])
        assert key not in rows
        rows[key]=row
    return rows


def compare(folder):
    rows=[]
    for level in (1,0):
        ref=read(folder,'full',level)
        timed=read(folder,'timed',level)
        assert timed.keys()==ref.keys()
        for name in ROBOTS:
            root=folder/'run'/name
            for condition in ('official','official_delay','hardware'):
                for seed in range(3):
                    key=(name,condition,seed)
                    rid=f'{level}-{condition}-{seed}'
                    data=json.loads((root/'browser'/(rid+'.json')).read_text())
                    native=ref[key]
                    wall=timed[key]
                    assert all(data[k]==native[k]==wall[k] for k in ('robot','level','seed','condition','lag_ms','planned'))
                    assert not data['faults'] and data['keys']['E190']==4*data['steps']
                    block=np.load(root/'full'/(rid+'.npz'))
                    cols=('qpos','qvel','ctrl','force')
                    n=tuple(block[k].shape[1] for k in cols)
                    trace=gzip.decompress((root/'browser'/(rid+'.f64.gz')).read_bytes())
                    buf=np.frombuffer(trace,'<f8').reshape(data['steps'],sum(n))
                    steps=min(native['steps'],data['steps'])
                    row={'robot':name,'level':level,'condition':condition,'seed':seed,'lag_ms':data['lag_ms']}
                    for tag,rec in [('chrome',data),('native',native),('native_timed',wall)]:
                        row.update({tag+'_done':int(rec['done']),tag+'_survival':int(rec['survival']),tag+'_steps':rec['steps'],
                                    tag+'_return':round(rec['normalized_return'],9),
                                    tag+'_body_mm':round(rec['errors']['body_position_m']*1000,6)})
                    row.update(events=data['n'],physics=data['keys']['E190'],guards=data['guards'],
                               drops=data['keys'].get('E177',0)-data['keys'].get('E178',0),pushes=data['keys'].get('E185',0),
                               native_overruns=wall['ms']['misses'])
                    for col,b in zip(cols,np.split(buf,np.cumsum(n)[:-1],axis=1),strict=True):
                        diff=np.abs(b[:steps]-block[col][:steps])
                        assert np.isfinite(diff).all()
                        row['first_'+col]=f'{diff[0].max():.8g}'
                        row['peak_'+col]=f'{diff.max():.8g}'
                        if col=='qpos':
                            dist=np.linalg.norm(diff[:,:3],axis=-1)*1000
                            row['root_final_mm']=round(dist[-1],5)
                            row['root_peak_mm']=round(dist.max(),5)
                    panel=json.loads((root/'browser'/(rid+'.comparison.json')).read_text())
                    for field,value in panel.items():
                        row['matched_'+field]=value if isinstance(value,int) else f'{value:.10g}'
                    rows.append(row)
    return rows


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=Path)
    p.add_argument('--write',action='store_true')
    args=p.parse_args()
    rows=compare(args.folder)
    out=Path(__file__).parent/'results.csv'
    if args.write:
        with out.open('w',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
            writer.writeheader()
            writer.writerows(rows)
    for key in ('chrome_done','native_done','native_timed_done','physics','events','drops','pushes','guards','native_overruns'):
        print(key,sum(r[key] for r in rows))
    for key in ('first_qpos','first_ctrl','root_final_mm','root_peak_mm'):
        ar=np.array([float(r[key]) for r in rows])
        print(key,'median',np.median(ar),'max',np.max(ar))
    count=sum(r['matched_count'] for r in rows)
    mse=sum(r['matched_count']*float(r['matched_rms'])**2 for r in rows)/count
    print('matched',count,'rms',mse**.5,'max',max(float(r['matched_maximum']) for r in rows),
          'faults',sum(r['matched_faults'] for r in rows),'guards',sum(r['matched_guards'] for r in rows))
    for c in ('official','official_delay','hardware'):
        for l in (1,0):
            a=[r for r in rows if r['condition']==c and r['level']==l]
            print(c,l,'mean mm',*[round(np.mean([r[tag+'_body_mm'] for r in a]),3)
                                  for tag in ('chrome','native','native_timed')])

if __name__=='__main__':
    main()

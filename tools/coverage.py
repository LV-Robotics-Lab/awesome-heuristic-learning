"""Build the two-essay source index from pinned Git trees and numeric evidence.

Usage: python3 tools/coverage.py BEATING_NEURAL_NETS LEARNING_BEYOND_GRADIENTS ENVPOOL
Optional: --check (read only). This tool does not execute upstream code.
"""
import argparse
import ast
import csv
import hashlib
import io
import json
import math
import re
import subprocess
import statistics
from collections import defaultdict
from pathlib import Path

if __package__:
    from .lbg.resize_panel import measure as resize_panel
else:
    from lbg.resize_panel import measure as resize_panel

ROOT = Path(__file__).resolve().parents[1]
BNN = 'ddc91fccf671defefda8c1cdb3f2c64766b1ec75'
GO = 'fec97ae6f94a085f1cb5a778f6124891bc632cba'
EVAL = 'e474aa969ba603e232554e2f2ac97b1f5824fb5d'
LBG = '35bd097e17a71ee3fcb3ec2ec462ae26204d2bbe'
EP = '3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74'
LOCAL = ROOT / 'tools/lbg'
OUT = ROOT / 'docs/jiayi/records.js'


def git(root, *args):
    return subprocess.check_output(['git', '-C', root, *args]).decode()


class Tree:
    def __init__(self, directory, sha):
        self.directory = directory
        self.sha = sha
        self.blobs = {}
        for row in git(directory, 'ls-tree', '-r', sha).splitlines():
            key, name = row.split('\t')
            self.blobs[name] = key.split()[-1]

    def read(self, path):
        local = self.directory / path
        if local.is_file():
            raw = local.read_bytes()
            key = hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
            if key == self.blobs[path]:
                return raw.decode()
        return git(self.directory, 'show', self.sha+':'+path)

    def table(self, path, sep=','):
        return list(csv.DictReader(io.StringIO(self.read(path)), delimiter=sep))


def names(tree, expected):
    assert len(tree.blobs) == expected, (tree.sha,len(tree.blobs))
    return list(tree.blobs)


def article(bnn):
    """Enumerate actual link occurrences in the source section, including repeats."""
    text=bnn.read('beating-neural-nets.en.md')
    part=text.split('### Beyond Model, Neural Network and LLM\n')[1].split('\n### ')[0]
    destinations=re.findall(r'\]\(([^)]+)\)',part)
    # The inline image and its anchor share one URL. Only the latter is a link.
    assert destinations[8]==destinations[9] and destinations[8].endswith('published.svg')
    destinations.pop(8)
    assert len(destinations)==23, destinations
    def stable(url):
        if url.startswith('cifar100/'):
            url='https://github.com/Trinkle23897/beating-neural-nets/blob/main/'+url
        return url.replace('/main/cifar100/', '/'+BNN+'/cifar100/')
    urls=list(map(stable,destinations))
    for url in urls:
        assert url.startswith('https://')
        if '/blob/'+BNN+'/' in url:
            assert url.split('/blob/'+BNN+'/')[1] in bnn.blobs
    programs=['py17','wasm42','py167','cooccur','pairs256','pairs1024','rules','photos']
    results=bnn.table('cifar100/no-imports/results/scores.tsv','\t')
    rows={(r['model'],r['split']):r for r in results}
    links=[url for url in urls if '/no-imports/native/' in url or '/no-imports/wasm/' in url or '/no-imports/python/' in url]
    assert len(links)==8 and len(set(links))==7
    records=[]
    for i,(key,link) in enumerate(zip(programs,links)):
        val, test = (rows[key,s] for s in ('val','test'))
        count=int(test['deployed_bytes'])
        expected=f'{count:,} B'
        assert expected+'](' in part
        assert int(test['images'])==10000
        records.append([key,count,val['top1'],test['top1'],urls.index(link,15 if i==5 else 0)])
    assert [r[-1] for r in records]==[10,11,12,13,14,15,17,19]
    return dict(refs=urls,programs=records)


def policies(ep, group):
    path='envpool/'+group+'/heuristic.py'
    module=ast.parse(ep.read(path))
    if group=='mujoco/gym':
        return {c.name+'-v5':'#L'+str(c.lineno)+'-L'+str(c.end_lineno)
                for c in module.body if isinstance(c,ast.ClassDef) and not c.name.startswith('_')}
    registry=next(n.value for n in module.body if isinstance(n,ast.AnnAssign) and n.target.id=='GAMES')
    imports={n.asname or n.name:i.module.replace('.','/')+'.py'
             for i in module.body if isinstance(i,ast.ImportFrom) for n in i.names}
    assert all(imports[k.id] in ep.blobs for k in registry.elts)
    return {k.id.lower():imports[k.id] for k in registry.elts}


def controls(bnn,ep):
    source=policies(ep,'mujoco/gym')
    engines=[json.loads((ROOT/'tools/envpool'/f).read_text()) for f in ('browser.json','scalar.json')]
    digest=hashlib.sha256(bnn.read('results/mujoco-episodes.csv').encode()).hexdigest()
    assert all(e['archive']==digest and len(e['scenes'])==11 for e in engines)
    assert [e['scalar'] for e in engines]==[False,True]
    runs=defaultdict(list)
    for r in bnn.table('results/mujoco-episodes.csv'):
        runs[r['task']].append(r)
    matching={}
    for line in (LOCAL/'mujoco.txt').read_text().splitlines():
        match=re.fullmatch(r'(\S+) n 256 HL (\S+) \((\d+)/256 exact replays\) NN omitted',line)
        assert match,line
        key=match[1]
        matching[key]=(float(match[2]),int(match[3]))
    result=[]
    for r in bnn.table('results/mujoco11.csv'):
        key=r['task']
        assert sorted(int(x['seed']) for x in runs[key])==list(range(60040000,60040256))
        score=sum(float(x['score']) for x in runs[key])/256
        assert abs(score-float(r['heuristic_mean_256']))<.0051
        local,exact=matching[key]
        assert 0<=exact<=256 and (exact!=256 or abs(score-local)<1e-7)
        a,b=(e['scenes'][key.removesuffix('-v5')] for e in engines)
        assert a==b and a['episodes']==a['exact']==256 and not a['differences'] and a['max']==0
        assert a['decisions']==sum(int(x['steps']) for x in runs[key])
        result.append([key,source[key],round(score,5),round(local,5),exact,a['exact']])
    assert all(e['steps']==sum(int(x['steps']) for case in runs.values() for x in case) for e in engines)
    assert len(result)==len(matching)==len(source)==11
    return result


def openings(bnn,ep,searches):
    source=policies(ep,'atari')
    def key(r):
        return r['game'],r['input'],int(r['noops'])
    all_rows=bnn.table('results/atari-openings.csv')
    recorded={key(r):r for r in all_rows}
    assert len(recorded)==len(all_rows)==3472
    actual={}
    file=LOCAL/'openings.csv'
    with file.open() as f:
        for r in csv.DictReader(f):
            k=key(r)
            assert k not in actual and all(recorded[k][n]==r[n] for n in ('seed','score'))
            actual[k]=float(r['recomputed'])
            assert math.isfinite(actual[k])
    assert actual.keys()==recorded.keys()
    groups=defaultdict(list)
    for r in all_rows:
        groups[key(r)[:2]].append(key(r))
    standard={r['game']:r for r in bnn.table('results/atari57.csv')}
    assert len(standard)==57 and standard.keys()==searches.keys()
    assert len(groups)==112 and len(source)==104
    assert {x[0].lower() for x in groups}==source.keys()
    records=[]
    for (game,mode),keys in groups.items():
        assert sorted(k[2] for k in keys)==list(range(31))
        # Position in the array is the opening delay. Keep every score,
        # including equal pairs, so a reader can inspect the denominator.
        def number(value):
            x=float(value)
            return int(x) if x.is_integer() else x
        scores=[[int(recorded[k]['seed']),number(recorded[k]['score']),number(actual[k])]
                for k in sorted(keys)]
        original=statistics.fmean(r[1] for r in scores)
        rerun=statistics.fmean(r[2] for r in scores)
        reference=None
        if game in standard and mode=='NoFrameskip':
            row=standard[game]
            rounded=row['heuristic_noop_mean']
            assert round(original,len(rounded.partition('.')[2]))==float(rounded)
            old=searches[game][3]
            assert old==float(row['lbg_native_best'])
            assert ('higher' if original>old else 'lower' if original<old else 'equal')==row['heuristic_vs_lbg']
            reference=number(row['agent57_mean'])
        records.append([game,mode,source[game.lower()],game in standard,
                        round(original,3),round(rerun,3),scores,reference])
    paired=[r for r in records if r[7] is not None]
    assert len(paired)==57
    assert sum(r[4]>r[7] for r in paired)==19 and sum(r[4]==r[7] for r in paired)==1
    return records


def early_atari(lbg):
    """Recompute the earlier essay's statistics from aggregates, without imputing trials."""
    directory = 'atari/atari57/'
    def read(stem):
        return lbg.table(directory + stem + '.csv')
    def equal(x, y):
        assert math.isclose(x, float(y), rel_tol=1e-12, abs_tol=1e-12), (x, y)
    assert not any(p.startswith(directory) and p.endswith('.py') for p in lbg.blobs)
    modes = ('native_obs', 'ram')
    norm = {r['env_id']: (float(r['random_score']), float(r['denom']))
            for r in read('atari57_hns_normalization_inferred')}
    stats = {}
    for row in read('atari57_env_mode_summary'):
        game, mode = row['env_id'], row['obs_mode']
        assert mode in modes and (game, mode) not in stats and int(row['num_runs']) == 3
        offset, divisor = norm[game]
        assert divisor > 0
        scores = [float(row['best_score_' + field]) for field in ('mean', 'max')]
        for score, key in zip(scores, ('best_hns_mean', 'best_hns_max')):
            equal((score - offset) / divisor, row[key])
        stats[game, mode] = scores
    assert len(norm) == 57 and len(stats) == 114
    names = ('OpenAI Baselines PPO2', 'CleanRL EnvPool PPO', 'Codex best input mean', 'Codex best single run')
    games, columns = {}, defaultdict(list)
    for row in read('openrl_atari57_per_game_hns_comparison'):
        name, game = row['game'], row['env_id']
        assert name + '-v5' == game and name not in games
        offset, divisor = norm[game]
        obs, ram = (stats[game, mode] for mode in modes)
        best = [(max(a, b) - offset) / divisor for a, b in zip(obs, ram)]
        for k, value in zip(names[2:], best):
            equal(value, row[k])
        for k, value in zip(names, [float(row[k]) for k in names[:2]] + best):
            columns[k].append(value)
        games[name] = [offset, divisor, *obs, *ram, *(float(row[k]) for k in names[:2])]
    assert len(games) == 57
    summary = read('openrl_atari57_hns_comparison_summary')
    assert sorted(r['method'] for r in summary) == sorted(names)
    for row in summary:
        scores = columns[row['method']]
        equal(statistics.fmean(scores), row['mean'])
        equal(statistics.median(scores), row['median'])
        assert sum(x >= 1 for x in scores) == int(row['ge1'])
    return games


def hardware(bnn):
    """Keep post IDs, author names and exact article line numbers in source order."""
    rows=[]
    zh=bnn.read('beating-neural-nets.md').splitlines()
    for i,line in enumerate(bnn.read('beating-neural-nets.en.md').splitlines(),1):
        if not line.startswith('| <time '):
            continue
        post=re.search(r'\]\((https://x\.com/[A-Za-z_0-9]+/status/(\d+))\)<br><small>(.+?)</small>',line)
        assert post and post[1] in zh[i-1], i
        # Some teams list multiple names as links separated by HTML line breaks.
        author=re.sub(r'\[([^]]+)\]\(https://x\.com/\w+\)', r'\1', post[3]).replace('<br>', ', ')
        assert author and not any(x in author for x in ('<', '[', 'https://')), (i,author)
        rows.append([post[1],author,i])
    ids=[url.rsplit('/',1)[1] for url,_,_ in rows]
    clips=re.findall(r"'(\d{19})':", bnn.read('site/demos.js'))
    page=(OUT.parent/'index.js').read_text()
    reports=re.findall(r"""'(\d{19})':\["(?:arms|walk)",""",page)
    assert len(ids)==len(set(ids))==23
    assert sorted(ids)==sorted(clips)==sorted(reports), (ids, clips, reports)
    return rows


def go_rounds(bnn,go):
    """Match both lineages to the browser players, including repeated evaluations."""
    catalog=json.loads((ROOT/'docs/lab/go63/rounds/catalog.json').read_text())
    assert catalog['revision']==GO
    groups={}
    for version in ('6.3','6.2'):
        base='go/'+version+'/'
        series=catalog['series'][version]
        rows=bnn.table(base+'lineage.csv')
        assert len(rows)==len(series['rounds'])==301
        index=[]
        code,weights,players={},{},{}
        for i,r in enumerate(rows):
            assert int(r['round'])==i and r['source']==f'rounds/{i:03}.h'
            assert base+r['source'] in bnn.blobs
            sha,w=r['source_sha256'],r['weights_sha256']
            # The editor runs the pinned Go release. Check byte identity with that
            # release even if a later tree retains the same path and CSV row.
            assert bnn.blobs[base+r['source']]==go.blobs[base+r['source']]
            player=series['rounds'][i]
            first=players.setdefault((sha,w),i)
            assert first==int(r['first_seen'])==player['first']
            source=code.setdefault(sha,i)
            assert source==player['source'] and series['modules'][str(source)]['sha']==sha
            weight=None
            if w:
                weight=weights.setdefault(w,i)
                item=series['tables'][str(weight)]
                assert item['sha']==w and item['path']==r['weights']
                assert bnn.blobs[base+r['weights']]==go.blobs[base+r['weights']]
            assert weight==player['weights'] and bool(w)==bool(r['weights'])
            assert [int(r[k]) for k in ('pachi','gnu','kata')]==player['wins']
            index.append([first,source,r['weights']])
        groups[version]=index
    return groups


def build():
    parser=argparse.ArgumentParser(description=__doc__)
    for k in ['bnn','lbg','ep']:
        parser.add_argument(k,type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    bnn=Tree(args.bnn, BNN)
    evaluated=Tree(args.bnn,EVAL)
    lbg=Tree(args.lbg,LBG)
    ep=Tree(args.ep,EP)
    changed=set(bnn.blobs)^set(evaluated.blobs)
    changed.update(p for p in bnn.blobs if bnn.blobs[p]!=evaluated.blobs.get(p))
    # Keep the study trees current without moving the baseline evidence.
    releases=set()
    for version,start in (('6.2',2),('6.3',9)):
        prefix='go/'+version+'/rounds/'
        files={p for p in changed if p.startswith(prefix)}
        assert {prefix+f'{i:03}.h' for i in range(301)} <= files
        assert {p.removesuffix('.xz') for p in files if '.bin' in p} == {
            prefix+f'{i:03}.bin' for i in range(start,301)}
        assert prefix+'README.md' in files and len(files)==603-start
        releases.update(files)
    assert changed == releases | {
        'README.md', 'verify.py', 'go/rounds.py', 'go/6.2/README.md', 'go/6.3/README.md',
        'go/6.2/lineage.csv', 'go/6.3/lineage.csv',
        'beating-neural-nets.en.md', 'beating-neural-nets.md', 'index.html', 'build.py',
        'site/style.css', 'site/template.html', 'site/demos.js', 'site/comments.js', 'site/comments.css', 'REPRODUCE.md', 'REPRODUCE.zh.md',
        'unitree/.gitattributes', 'unitree/355b.py', 'unitree/355b.csv', 'unitree/1000b.csv', 'unitree/1000b.py', 'unitree/README.md',
        'imagenet/evaluate.py', 'imagenet/6.3/model/model.py', 'imagenet/test_evaluate.py',
        'prompts/imagenet/6.3/mac.md', 'env/mujoco_eval.py', 'env/test_mujoco_eval.py'
    }, changed
    # The upstream merge must agree with the fork used in the browser comparison.
    reach = json.loads((ROOT / 'tools/pen/reach/results.json').read_text())['source']
    for name in ('1000b.py', '365b.py', 'eval.py', '1000b.csv'):
        raw = subprocess.check_output(['git', '-C', args.bnn, 'show', BNN + ':unitree/' + name])
        assert hashlib.sha256(raw).hexdigest() == reach[name], name
    assert 'oid sha256:' + reach['scene.npz'] in git(args.bnn, 'show', BNN + ':unitree/scene.npz')
    # The hold controller predates its upstream merge. Check the executable,
    # drop identities and every count in the paired report before publishing.
    hold = ROOT / 'docs/lab/pen/stages/hold.bin'
    assert hold.read_bytes() == subprocess.check_output(
        ['git', '-C', args.bnn, 'show', BNN + ':unitree/355b.py'])
    drops = list(csv.DictReader(io.StringIO(bnn.read('unitree/355b.csv'))))
    assert len(drops) == len({(d['pen_mm'], d['seed']) for d in drops}) == 6656
    groups = defaultdict(list)
    for d in drops:
        groups[d['pen_mm'], 88000000 <= int(d['seed']) < 88001024].append(d)
    assert {k: (len(g), *(sum(int(d[p+'_pass']) for d in g) for p in ('355b','365b','1000b')))
            for k,g in groups.items()} == {
        ('16', True): (1024, 982, 899, 963), ('16', False): (4096, 3890, 3585, 3881),
        ('14.4', False): (512, 455, 381, 381), ('17.6', False): (512, 486, 434, 489),
        ('19.2', False): (512, 433, 294, 424)}
    assert '{body}' in lbg.read('site/template.html')
    all_files={'bnn':names(bnn,1773),'lbg':names(lbg,128)}
    for path in [p for p in all_files['lbg'] if p.endswith('.mp4')]:
        assert any(path.rsplit('/',1)[1] in m.get('file','') for m in
                   json.loads((ROOT/'data/media.json').read_text()).values()) or path.endswith('/montezuma_400_render_seed10001.mp4')
    searches=early_atari(lbg)
    bundle=dict(bnn=BNN,eval=EVAL,lbg=LBG,ep=EP,files=all_files,
                article=article(bnn),rounds=go_rounds(bnn,Tree(args.bnn,GO)),hardware=hardware(bnn),
                mujoco=controls(bnn,ep),atari=openings(bnn,ep,searches),
                searches=searches,resize=resize_panel()[0])
    output='// Generated by tools/coverage.py from pinned source trees.\nwindow.evidence='+json.dumps(bundle,ensure_ascii=False,separators=(',',':'))+';\n'
    if args.check:
        assert OUT.read_text()==output
    else:
        OUT.parent.mkdir(exist_ok=True)
        OUT.write_text(output)
    print(f'Indexed {sum(map(len, all_files.values()))} paths, 602 Go rounds, {len(bundle["hardware"])} robot demonstrations, 23 section links, 11 control tasks, 114 search summaries and 112 Atari configurations.')


if __name__=='__main__':
    build()

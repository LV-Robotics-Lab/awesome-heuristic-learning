"""Join the original evidence, fresh serial native tests and Chrome runs.

Any mismatch in a source, release, phase, command array or selected edit stops
the comparison. Differences during contact are measurements and stay visible.
"""
from argparse import ArgumentParser
import csv
from hashlib import sha256
import json
import math
from pathlib import Path
from statistics import median

from pins import ROOT, verify
from fetch import PUBLISHED, ALTERNATE

SEEDS = range(1034200, 1034328)
LONG = [1034200, 1034202, 1034312, 1034241, 1034228, 1034281, 1034242]
FIRST = range(845230, 845358)
FRESH = range(1845230, 1846254)
STANDARD = [*FIRST, *FRESH]
EXTRA = json.loads((ROOT / 'frontier.json').read_text())['seed']

# Key, URL parameter, source schedule. The two long variants share the
# switch time, including the 8-pose control.
PLANS = [
    ('b', 'seven-base', 'normal'), ('s', 'seven', 'replace7_late'),
    ('e', 'seven-early', 'replace7_early'), ('c', 'seven-third', 'replace2_late')
]
HOURS = [('j', 'seven-hour-base', 'normal'), ('h', 'seven-hour', 'replace7_late')]


def read_jsonl(path, fields):
    out = {}
    with path.open() as handle:
        for r in map(json.loads, handle):
            k = tuple(r[name] for name in fields)
            if len(k) == 1:
                k = k[0]
            assert k not in out, k
            out[k] = r
    return out


def write_csv(path, rows):
    with path.open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def original(path, index):
    with path.open() as f:
        src = list(csv.DictReader(f))
    rows = {index(r): r for r in src}
    assert len(rows) == len(src)
    return rows


def optional(x):
    return float(x) if x not in (None, '') else None


def wrap(row, hour=False):
    if not row:
        return None
    return [int(row['active' if hour else 'passed']), round(row['turns'], 6),
            row['floor'], round(row['min'], 6) if row.get('min') is not None else None]


def fmt(x):
    return round(x, 9) if isinstance(x, float) else x


def export(rows):
    fields = ['passed', 'turns', 'floor', 'last']
    if 'maintained' in rows['paper']:
        fields.append('maintained')
    if 'active' in rows['paper']:
        fields += ['active', 'min', 'after', 'at3600', 'turns3600', 'steps']
    return {key+'_'+f: fmt(record.get(f)) if record else None
            for key, record in rows.items() for f in fields}


def compact(data, long=False):
    if long:
        last, m = optional(data['post_last10']), optional(data['min10'])
        post = optional(data['post_turns'])
    else:
        last, m, post = optional(data['last10']), None, None
    floor = optional(data['floor_s'])
    row = dict(passed=int(data['passed']), turns=float(data['turns']),
               floor=None if floor is None else round(200*floor), last=last)
    if long:
        row.update(active=int(data['active_hour']), min=m, after=post,
                   at3600=int(data['active_at_3600']), turns3600=float(data['turns_at_3600']),
                   steps=round(200*float(data['end_s'])))
    else:
        row['maintained'] = int(data['maintained'])
    return row


def measured(web, long=False):
    score = web['score']
    out = dict(passed=int(score['passed']), turns=score['turns'], floor=score['floor'])
    if long:
        blocks = web['blocks']
        dropped = score['floor'] is not None
        on_clock = web['full']
        out.update(active=int(score['active']), min=None if dropped else blocks['min'],
                   last=None if dropped else blocks['last'], after=None if dropped else abs(blocks['net']),
                   at3600=int(bool(on_clock and on_clock['active'])),
                   turns3600=on_clock['turns'] if on_clock else score['turns'], steps=score['steps'])
        assert dropped or blocks['n'] == 360
        assert out['active'] == bool(not dropped and out['min'] >= 1)
    else:
        out.update(last=web['minute'].get('last10'), maintained=int(web['minute']['maintained']))
    return out


def overlap(a, b):
    return dict(both=len(a & b), firstOnly=len(a-b), secondOnly=len(b-a),
                firstOnlySeeds=sorted(a-b), secondOnlySeeds=sorted(b-a))


def differences(rows, k, a='native', b='chrome'):
    return sorted(x['seed'] for x in rows if x[a+'_'+k] != x[b+'_'+k])


def report(rows, key, source=False):
    sites = ['paper', 'native', 'chrome'] if source else ['native', 'chrome']
    d = {site: sum(r[site+'_'+key] for r in rows) for site in sites}
    d.update(total=len(rows), nativeChrome=differences(rows, key))
    if source:
        d.update(paperNative=differences(rows, key, 'paper', 'native'),
                 paperChrome=differences(rows, key, 'paper', 'chrome'))
    return d


def shaft(pose):
    w, x, y, z = pose[3:]
    return 1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)


def delta(a, b):
    return max(abs(x-y) for x, y in zip(a, b, strict=True))


class JointCheck:
    def __init__(self):
        self.steps = 0
        self.writes = 0
        self.count = 0
        self.max_eye = 0.
        self.turns = []
        self.center = []
        self.axis = []
        self.before = []
        self.before_axis = []
        self.paired = 0
        self.samples = 0
        self.touch = []

    def __call__(self, seed, native, result):
        self.count += 1
        self.steps += result['steps']
        self.writes += result['writes']
        assert result['steps'] == result['writes']*4
        assert result['commands'] == native['commands'], (seed, 'target array')
        assert result['intro'] == native['intro'], (seed, 'cut')
        pos = result['frames']
        assert pos['0'] == native['samples']['0'], (seed, 'true initial position')
        err = delta(native['eye'], result['eye'])
        assert err < 1e-13, (seed, 'observation', err)
        self.max_eye = max(self.max_eye, err)
        score = result['score']
        stats = native.get('stats', native)
        self.turns.append(abs(score['turns'] - stats['turns']))
        if bool(score['touch']) != native['touch']:
            self.touch.append([seed, result['grip']])
        a = native['samples']
        self.paired += int(native['steps'] == result['steps'])
        for at in a.keys() & pos.keys():
            if at == '0':
                continue
            self.samples += 1
            u, v = a[at], pos[at]
            self.center.append(1000*math.dist(u[:3], v[:3]))
            dot = sum(x*y for x, y in zip(shaft(u), shaft(v)))
            self.axis.append(math.degrees(math.acos(min(1., max(-1., dot)))))
            if all(hit is None or int(at)<hit for hit in (native['floor'],score['floor'])):
                self.before.append(self.center[-1])
                self.before_axis.append(self.axis[-1])

    def info(self):
        def diff(a):
            return dict(median=median(a), max=max(a))
        return dict(runs=self.count, fullCommandHashMatches=self.count, steps=self.steps, writes=self.writes,
                    maxReadingError=self.max_eye, equalDurations=self.paired, contactChanges=self.touch,
                    absoluteTurnDifference=diff(self.turns), posePairs=self.samples,
                    centerDifferenceMm=diff(self.center), directedAxisDifferenceDeg=diff(self.axis),
                    beforeEitherFloor=dict(posePairs=len(self.before),centerDifferenceMm=diff(self.before),
                                           directedAxisDifferenceDeg=diff(self.before_axis)))


def seven(folder, evidence, chrome, table, dest):
    ref = original(evidence/'seven.csv', lambda r: (int(r['seed']), r['mode']))
    cohort = original(evidence/'catch_check.csv', lambda r: int(r['seed']))
    published = original(evidence/'hour78.csv', lambda r: (int(r['seed']), int(r['poses'])))
    local = read_jsonl(folder/'minute.jsonl', ['seed'])
    long = read_jsonl(folder/'hours.jsonl', ['seed'])
    assert len(ref) == 512 and len(cohort) == 128 and len(published) == 256
    assert set(local) == set(SEEDS) and set(long) == set(LONG)
    checked, extended = JointCheck(), JointCheck()
    rows, trials, catches = [], [], []
    for seed in SEEDS:
        item = local[seed]
        check = item['check']
        expected = cohort[seed]
        start = int(expected['phase'])
        cut = 500+(42-start-500) % 48
        assert start == check['phase'] and abs(cut/50-check['cut_s']) < 1e-12
        p8, p7 = [chrome[g, seed] for _, g, _ in PLANS[:2]]
        assert p8['prefix'] == p7['prefix'] and p8['check'] == p7['check']
        assert p8['cut'] == p7['cut'] == cut
        assert p8['check']['ready'] == bool(not p8['check']['floor'] and p8['check']['first5'] >= 2 and
                                             p8['check']['last5'] >= 2)
        catches.append(dict(seed=seed, phase=start, cut=cut,
            paper_ready=int(expected['ready']), native_ready=int(check['ready']), chrome_ready=int(p8['check']['ready']),
            paper_first5=optional(expected['first5']), native_first5=optional(check['first5']),
            chrome_first5=p8['check']['first5'], paper_last5=optional(expected['last5']),
            native_last5=optional(check['last5']), chrome_last5=p8['check']['last5'],
            paper_before_s=optional(expected['before_floor_s']), native_before_s=optional(check['before_floor_s']),
            chrome_before_s=(p8['check']['floor']/200 if p8['check']['floor'] else None),
            published_prefix=expected['prefix_sha'], native_prefix=check['prefix_sha'], chrome_prefix=p8['prefix']))
        for code, grip, mode in PLANS:
            original_run = ref[seed, mode]
            record = item['runs'][mode]
            result = chrome[grip, seed]
            assert start == int(original_run['phase']) == result['phase'] == record['stats']['phase']
            assert result['eye'] == p8['eye'] and result['refSHA'] == p8['refSHA']
            assert record['eye'] == item['runs']['normal']['eye']
            checked(seed, record, result)
            outcomes = dict(paper=compact(original_run), native=compact(record['stats']), chrome=measured(result))
            table[seed][code] = [wrap(val) for val in outcomes.values()]
            rows.append(dict(seed=seed, grip=grip, phase=start, prefixTicks=result['intro'],
                             targetSHA256=record['commands'], **export(outcomes)))
        for code, grip, mode in HOURS:
            n = 8 if mode == 'normal' else 7
            author = published[seed, n]
            assert int(author['phase']) == start and float(author['cut_s']) == cut/50
            outcomes = dict(paper=compact(author, True), native=None, chrome=None)
            if seed in LONG:
                raw = long[seed]['runs'][mode]
                web = chrome[grip, seed]
                assert raw['stats']['prefix_sha'] == check['prefix_sha']
                assert web['prefix'] == p8['prefix'] and web['check'] == p8['check']
                assert web['cut'] == web['intro'] == cut
                assert raw['stats']['phase'] == web['phase'] == start
                w = p7 if n == 7 else p8
                assert abs(w['score']['turns']-web['minute']['turns']) < 1e-10
                assert w['score']['floor'] == web['minute']['floor']
                extended(seed, raw, web)
                outcomes.update(native=compact(raw['stats'], True), chrome=measured(web, True))
            table[seed][code] = [wrap(val, True) for val in outcomes.values()]
            trials.append(dict(seed=seed, poses=n, phase=start, prefixTicks=cut, **export(outcomes)))
    write_csv(dest/'seven.csv', rows)
    write_csv(dest/'hour.csv', trials)
    write_csv(dest/'prefix.csv', catches)
    info = {'fullMinute':checked.info(), 'commonPrefixes':len(catches),
            'identicalNativeChromePrefixes':sum(x['native_prefix']==x['chrome_prefix'] for x in catches),
            'prefixesIdenticalToPublished':{'native':sum(x['published_prefix']==x['native_prefix'] for x in catches),
                                         'chrome':sum(x['published_prefix']==x['chrome_prefix'] for x in catches)},
            'ready':report(catches,'ready',True),
            'heldToCut':{site:sum(x[site+'_before_s'] is None for x in catches)
                         for site in ('paper','native','chrome')}}
    for _, grip, mode in PLANS:
        group = [r for r in rows if r['grip'] == grip]
        info[mode] = dict(formal=report(group,'passed',True), maintained=report(group,'maintained',True),
                          last10Missing=sum(x['chrome_last'] is None for x in group),
                          firstFloorChanges=differences(group,'floor'))
    info['minutePairs'] = {}
    for site in ('paper', 'native', 'chrome'):
        passed = {mode: {r['seed'] for r in rows if r['grip'] == grip and r[site+'_passed']}
                  for _, grip, mode in PLANS}
        info['minutePairs'][site] = dict(
            lateThenNormal=overlap(passed['replace7_late'], passed['normal']),
            lateThenEarly=overlap(passed['replace7_late'], passed['replace7_early']))
    info['extended'] = dict(selected=LONG, checks=extended.info())
    eligible = {r['seed'] for r in catches if r['paper_ready']}
    for site in ['paper','native','chrome']:
        sample = trials if site == 'paper' else [r for r in trials if r['seed'] in LONG]
        win = lambda n: {r['seed'] for r in sample if r['poses']==n and r[site+'_active']}
        a, b = win(8), win(7)
        info['extended'][site] = dict(total=len(sample)//2, eight=len(a), seven=len(b), both=len(a & b),
                                      neither=len(sample)//2-len(a | b))
        if site=='paper':
            info['extended']['authorEligible'] = dict(total=len(eligible), eight=len(a&eligible), seven=len(b&eligible),
                both=len(a & b & eligible), eightOnly=len((a-b)&eligible), sevenOnly=len((b-a)&eligible),
                neither=len(eligible-(a|b)))
    for n in (7,8):
        subset = [r for r in trials if r['seed'] in LONG and r['poses']==n]
        info['extended'][str(n)] = report(subset,'active',True)
    return info


def noesis(folder, chrome, table, dest):
    vm = read_jsonl(folder/'rust.jsonl',['seed','wide'])
    python = read_jsonl(folder/'python.jsonl',['seed','wide'])
    assert len(vm)==2*(len(STANDARD)+1)
    info, cycles, rows = {}, {}, []
    all_runs = JointCheck()
    refs = JointCheck()
    widths = []
    for wide in [False,True]:
        tag = '17.6' if wide else '16'
        grip = 'noesis-wide' if wide else 'noesis'
        key, base = ('w','q') if wide else ('n','p')
        matched, duplicate, meta = [], [], None
        for seed in [*STANDARD,EXTRA]:
            record, web = vm[seed,wide], chrome[grip,seed]
            assert not record['python'] and bool(web['wide'])==wide
            other = chrome['noesis',seed]
            assert web['eye']==other['eye'] and web['frames']['0']==other['frames']['0']
            assert record['eye']==vm[seed,False]['eye']
            p, r, a = record['plan'], record['vm'], web['vm']
            if meta is None:
                meta = r
            assert r == meta
            assert p['refSHA']==web['refSHA'] and p['rustSHA']==a['rustSHA']==web['commands']
            assert p['refStart']==web['refStart'] and p['rustStart']==a['start']==web['phase']
            assert p['behavior']==a['behavior'] and p['changed']==a['changed'] and p['peak']==a['peak']
            assert all(r[x]==a[x] for x in ('matrixSHA','binarySHA','topology','fuel','bound'))
            assert (r['bytes'],r['canonical'],r['binary'],r['weights'],r['tokens'])==(324,323,227,176,27)
            assert a['changes']==62 and a['lookups']==48
            same = p['refSHA']==p['rustSHA']
            assert same==(p['changed']==0)==(p['refStart']==p['rustStart'])
            assert same==(seed!=EXTRA)
            for who in ('ref','rust'):
                phase = p[who+'Start']
                value = p[who+'SHA']
                assert cycles.setdefault((tag,phase),value)==value
            all_runs(seed,record,web)
            assert abs(web['offset']-p['ref'])<1e-12 and abs(a['phase']-p['rust'])<1e-12
            native, result = python.get((seed,wide)), chrome.get((grip+'-base',seed))
            if native:
                assert native['python'] and native['plan']==p and native['eye']==record['eye']
                assert native['commands']==p['refSHA']
                if same:
                    assert all(native[k]==record[k] for k in ('samples','floor','touch','passed','turns'))
                matched.append(seed)
            if result:
                assert result['vm']==a and result['eye']==web['eye'] and result['commands']==p['refSHA']
                if same:
                    assert result['frames']==web['frames'] and result['score']==web['score']
                if native:
                    refs(seed,native,result)
                duplicate.append(seed)
            table[seed][key] = [None,wrap(record),wrap(web['score'])]
            table[seed][base] = [None,wrap(native),wrap(result['score']) if result else None]
            rows.append(dict(seed=seed,mm=tag,set='extra' if seed==EXTRA else '128' if seed in FIRST else '1024',
                native_python_phase=p['ref'],native_vm_phase=p['rust'],chrome_python_phase=web['offset'],
                chrome_vm_phase=a['phase'],python_start=p['refStart'],vm_start=p['rustStart'],
                changed_rows=p['changed'],peak_rad=p['peak'],
                native_passed=int(record['passed']),chrome_passed=int(web['score']['passed']),
                native_turns=fmt(record['turns']),chrome_turns=fmt(web['score']['turns']),
                native_floor=record['floor'],chrome_floor=web['score']['floor'],
                native_python_passed=int(native['passed']) if native else None,
                chrome_python_passed=int(result['score']['passed']) if result else None,
                native_python_turns=fmt(native['turns']) if native else None,
                chrome_python_turns=fmt(result['score']['turns']) if result else None,
                native_python_floor=native['floor'] if native else None,
                chrome_python_floor=result['score']['floor'] if result else None))
        group = [r for r in rows if r['mm']==tag and r['set']!='extra']
        info[tag]=dict(module=meta,confirmedCycles=len({r['vm_start'] for r in group}),
            exactProgramMatches=sum(r['changed_rows']==0 for r in group),
            phaseGapMax=max(abs(r['native_python_phase']-r['native_vm_phase']) for r in group),
            phaseGapSeed=max(group,key=lambda r:abs(r['native_python_phase']-r['native_vm_phase']))['seed'],
            vmNativeChromeMaxPhaseError=max(abs(r['native_vm_phase']-r['chrome_vm_phase']) for r in group),
            nativePythonRepeats=len(matched),chromePythonRepeats=len(duplicate),all=report(group,'passed'),
            extra=rows[-1])
        for n in ('128','1024'):
            info[tag][n]=report([r for r in group if r['set']==n],'passed')
        assert EXTRA in matched and EXTRA in duplicate
        widths.append(meta)
    assert widths[0]['topology']==widths[1]['topology']
    assert widths[0]['matrixSHA']!=widths[1]['matrixSHA']
    assert EXTRA not in STANDARD and len(STANDARD)==len(set(STANDARD))==1152
    info['paired'] = all_runs.info()
    info['python'] = refs.info()
    info['widths'] = {}
    for host in ['native','chrome']:
        a,b=[{r['seed'] for r in rows if r['mm']==tag and r['set']!='extra' and r[host+'_passed']} for tag in ('16','17.6')]
        counts=overlap(a,b)
        info['widths'][host]=dict(both=counts['both'],regularOnly=counts['firstOnly'],wideOnly=counts['secondOnly'],
                                  regularOnlySeeds=counts['firstOnlySeeds'],wideOnlySeeds=counts['secondOnlySeeds'],
                                  neither=len(STANDARD)-len(a|b))
    write_csv(dest/'noesis.csv',rows)
    write_csv(dest/'cycles.csv',[dict(mm=tag,phase=k,targetSHA256=value)
        for (tag,k),value in sorted(cycles.items())])
    return info


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument('conan',type=Path)
    p.add_argument('run',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--assets',type=Path)
    args=p.parse_args()
    verify('conan',args.conan)
    run, dest=args.run,args.output
    dest.mkdir(exist_ok=True,parents=True)
    chrome=read_jsonl(run/'chrome.jsonl',['grip','seed'])
    seen={(r['chrome'],r['python'],r['numpy'],r['pyodide'],r['accelerated']) for r in chrome.values()}
    assert len(seen)==1,seen
    browser,py,np,pyodide,fused=seen.pop()
    environments=set()
    for path in ('rust','python','minute','hours'):
        with (run/(path+'.jsonl')).open() as f:
            for line in f:
                environments.add(json.dumps(json.loads(line)['version'],sort_keys=True))
    assert len(environments)==1
    table={s:{} for s in [*SEEDS,*STANDARD,EXTRA]}
    output=dict(pins={k:commit for k,(_,commit,_) in PUBLISHED.items()},alternate=ALTERNATE,
                native=json.loads(environments.pop()),chrome=browser,pyodide=pyodide,pyodidePython=py,pyodideNumpy=np,fused=fused,
                penPhase=seven(run,args.conan/'evidence',chrome,table,dest),
                noesis=noesis(run,chrome,table,dest))
    for key,values in table.items():
        assert values,key
    if args.assets:
        args.assets.mkdir(parents=True,exist_ok=True)
        raw=(json.dumps(table,allow_nan=False,separators=(',',':'))+'\n').encode()
        (args.assets/'bench.json').write_bytes(raw)
        sha=sha256(raw).hexdigest()
        (args.assets/'table.js').write_text('export const digest="'+sha+'";\n')
        output['outcomeTable']=sha
    (dest/'results.json').write_text(json.dumps(output,indent=2,allow_nan=False)+'\n')
    tested=sum(group['runs'] for group in (
        output['penPhase']['fullMinute'], output['penPhase']['extended']['checks'],
        output['noesis']['paired'], output['noesis']['python']))
    print('Saved',dest,'with',tested,'matched runs and',len(chrome),'Chrome rows read.')


if __name__=='__main__':
    main()

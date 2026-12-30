"""Cross-check run identities and summarize the two independently measured runs."""
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent


def paired():
    a,b=[json.loads((HERE/name).read_text()) for name in ('native.json','browser.json')]
    assert a['policy']==b['policy'] and a['observations']==b['camera']
    index=lambda r:f"{r['group']}-{r['seed']}"
    assert len(a['rows'])==len(b['rows'])==600
    assert len(set(map(index,b['rows'])))==600
    assert b['steps']==sum(r['steps'] for r in b['rows'])==600*18800
    for r,s in zip(a['rows'],b['rows']):
        assert index(r)==index(s)
        assert s['sameOutcome']==(s['ok']==r['ok'])
        assert s['sameSunk']==(s['sunk']==r['sunk'])
        assert s['steps']==18800
        assert s['velocityError']<1e-10
    print('Comparison with local native inputs')
    for group in ('center','full','dense'):
        native=[r for r in a['rows'] if r['group']==group]
        browser=[r for r in b['rows'] if r['group']==group]
        assert len(native)==len(browser)==200
        ok=lambda rows:sum(r['ok'] for r in rows)
        print(group,'native',ok(native),'browser',ok(browser))
    for x,label in [(a,'Native vs release'),(b,'Browser vs native')]:
        print(label,', '.join(index(r) for r in x['rows'] if not r['sameOutcome']) or 'all outcomes agree')
    print('Browser vs native max velocity component difference',b['maxVelocityError'])
    print('Max difference in planned hit time',b['maxHitError'])
    print('Max difference in peak white speed',b['maxPeakError'])
    details=b['examples']
    print(len(details),'sampled trajectories')
    if not details:
        return
    for name in next(iter(details.values()))['maxAbsolute']:
        print(name,max((v['maxAbsolute'][name],k) for k,v in details.items()))
    print('Identical contact order',sum(v['contactSequenceMatches'] for v in details.values()))
    print('Identical order and times',sum(v['contactSequenceAndTimesMatch'] for v in details.values()))
    for group in ('full','dense'):
        e=details[group+'-918240612']
        assert e['calls']['mj_step']==18800
        print(group,e['contacts'],e['maxContactTimeDelta'])


if __name__=='__main__':
    paired()

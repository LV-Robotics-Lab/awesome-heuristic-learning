"""Independent planner check. Only for the diagnostic interpreter."""
import json
import numpy as np
import policy


def compare(raw,parameters):
    row=json.loads(raw)['result']
    c=json.loads(parameters)
    before=row['initial']
    agent=policy.Session(c)
    max_pick=max_drop=0.
    mismatches=[]
    count=0
    for i,attempt in enumerate(row['trace'],1):
        m=agent.next_move(before)
        count+=1
        if not m or (m.label,m.slot,m.stage)!=(attempt['label'],attempt['slot'],attempt['stage']):
            mismatches.append([i,'decision'])
            break
        max_pick=max(max_pick,float(np.max(np.abs(np.array(m.pick)-attempt['pick']))))
        max_drop=max(max_drop,float(np.max(np.abs(np.array(m.dst)-attempt['dst']))))
        if max(max_pick,max_drop)>1e-8:
            mismatches.append([i,'target'])
            break
        after=attempt['detected']
        agent.observe(m,before,after,attempt['held'])
        before=after
    if not mismatches and row['moves']<policy.MAX_MOVES:
        if agent.next_move(before) is not None:
            mismatches.append([count+1,'stop'])
        count+=1
    return json.dumps(dict(decisions=count,disagreements=mismatches,maxPick=max_pick,maxDrop=max_drop))

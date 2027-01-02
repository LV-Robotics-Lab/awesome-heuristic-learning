"""Instrument the supplied stopping rule and scoring adapter without running downloaded code."""
import json

tape = []

def record(pos, path, **values):
    label = "classify" if pos < 100 else "classify › scores"
    tape.append(dict(pos=pos, owner=label, calls=[dict(path=path,n=1)], **values))

def decide(cond, cap, ranked, prefix):
    record(8, "classify › stop test", cap=cap, gap=ranked[0][1]-ranked[1][1], decision=cond)
    return cond

def hits(prefix, rules, that):
    # Explain each regex hit. Map the padded lower-case offsets back to the original characters.
    offsets = [-1]
    for i,c in enumerate(prefix):
        offsets.extend([i]*len(c.lower()))
    offsets.append(len(prefix))
    text=" "+prefix.lower()+" "
    spans={}
    for lang,total in that:
        if not total:
            continue
        expr=dict(rules)[lang]
        found=[]
        for m in re.finditer("(?s)(?=("+expr+"))",text):
            a,b=m.span(1)
            found.append([max(0,offsets[a]),min(len(prefix),offsets[b-1]+1)])
        assert len(found)==total
        spans[lang]=found
    return spans

def init(source, policy, adapter):
    global rules,run,bare
    scope=globals()
    exec(compile(adapter,"scores.py","exec"),scope)
    bare=scores
    rules=patterns(source)
    assert len(rules)==20
    def instrument(text,name,points):
        lines=text.splitlines(True)
        for i,expect,add in points:
            s=lines[i-1]
            assert expect in s
            lines[i-1]=s.rstrip()+"\n"+s[:len(s)-len(s.lstrip())]+add+"\n"
        return "".join(lines)
    adapter=instrument(adapter,"scores.py",[
        (14,"prefix.lower()", "record(114,'classify › scores › lower',lower=text)"),
        (18,"len(re.findall", "record(118,'classify › scores › re.findall',code=code,hits=hits,current=len(ranked))")
    ])
    exec(compile(adapter,'scores.py','exec'),scope)
    policy=instrument(policy,"stop.py",[
        (6,"prefix=text[:cap]", "record(6,'classify › prefix',prefix=prefix,cap=cap)"),
        (7,"ranked=sorted","record(7,'classify › sorted',top=ranked,spans=hits(prefix,rules,ranked))")
    ])
    policy=policy.replace('for cap in range(10,81,10):','for cap in range(10,81,10):\n        record(5,"classify › range",cap=cap)')
    policy=policy.replace('if ranked[0]', 'if decide(ranked[0]').replace('or cap==80:', 'or cap==80,cap,ranked,prefix):')
    exec(compile(policy,'stop.py','exec'),scope)
    def run(text):
        tape.clear()
        pred,n=classify(text,lambda s:scores(s,rules))
        record(9,"classify",winner=pred,n=n)
        return [pred,n]
    return json.dumps(rules,ensure_ascii=False)

def first(text):
    return max(bare(text,rules),key=lambda p:p[1])[0]

def evaluate(text):
    run(text)
    tape[-1]["full"]=first(text)
    tape[-1]["fixed"]=first(text[:29])
    return json.dumps(tape,ensure_ascii=False,separators=(",",":"))

def batch(texts):
    return json.dumps([run(t)+[first(t)] for t in json.loads(texts)],separators=(",",":"))

"""Keep archived scores, current bundle runs and the instrumentation check separate."""
from pathlib import Path
import csv
import json
import sys

root = Path(__file__).resolve().parent
release, study = map(Path, sys.argv[1:3])

def lines(name):
    return [json.loads(s) for s in (study/name).read_text().splitlines() if s]

def save(name, samples):
    content = "".join(json.dumps(row,separators=(",",":"))+"\n" for row in samples)
    (root/name).write_text(content)

direct = {item["value"]:item for item in lines('upstream.log')}
examples = lines('exact.jsonl')
assert set(direct) == {"flick","1630419923","1630420058","1630419917","1630420033"}
assert len(examples) == len({e["value"] for e in examples}) == 9
for row in examples:
    assert row["match"] and row["maxDiff"] == 0
    assert row["errors"] == 0
    row.pop("ms")
    v = row['value']
    if v in direct:
        bundle = direct[v]
        assert bundle['turns']==row['turns']
        assert round(1000*bundle['t'])==row['ticks']-200
        for key, value in row['audit'].items():
            assert bundle[key]==value, (v,key,bundle[key],value)
        row["bundleMatch"] = True
save("examples.jsonl",examples)
save("release.jsonl",list(direct.values()))
print("examples",sum(x["ticks"] for x in examples),sum(x["events"] for x in examples))
if "--full" not in sys.argv:
    sys.exit(0)
trials = list(csv.DictReader((release/"trials.csv").open()))
measured = {int(s['value']):s for s in lines("all.jsonl")}
assert len(measured)==len(trials)==160
matches, wins, turns, times, steps, events = 0,0,0,0,0,0
with (root/"held-out.csv").open("w") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["seed","source","published","published_verified","published_planned","published_ms","current","verified","planned","current_ms","issues","trace_events"])
    for t in trials:
        seed=int(t["seed"])
        c=measured[seed]
        assert not c["errors"]
        status="pass" if c["pass"] else "fail"
        ms=round(1000*float(t["simulation_seconds"]))
        w.writerow([seed,t["source"],t["outcome"],t["quarter_turns_passed"],t["quarter_turns_planned"],ms,
                    status,c["verified"],c["turns"],c["ticks"]-200," ".join(c["issues"]),c["events"]])
        matches+=t['outcome']==status
        wins+=c['pass']
        turns+=int(t["quarter_turns_planned"])==c["turns"]
        times+=ms==c["ticks"]-200
        steps+=c["ticks"]
        events+=c["events"]
print({"matches":matches,"wins":wins,"plans":turns,"times":times,"steps":steps,"events":events})

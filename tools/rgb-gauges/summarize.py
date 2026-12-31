"""Join the plain and instrumented Chrome tests, without altering paired.csv."""
import csv
import json
import sys
from pathlib import Path
from statistics import mean


def load(where):
    metadata = json.loads((where/"summary.json").read_text())
    rows = {}
    with (where/"checked.jsonl").open() as source:
        for line in source:
            item = json.loads(line)
            assert item["id"] not in rows
            for field in ("native","hash","version","versions","instrumented"):
                assert item["meta"][field] == metadata[field]
            rows[item["id"]] = item
    assert len(rows) == metadata["count"]
    return metadata, rows


def main(plain, measured, dest):
    dest.mkdir(exist_ok=True, parents=True)
    original, runs = load(plain)
    debug, trace = load(measured)
    assert not original["instrumented"] and debug["instrumented"]
    assert original["version"] == debug["version"] and original["versions"] == debug["versions"]
    assert runs.keys() == trace.keys()
    compact, variants, differences, starts = [], {}, {}, {}
    for key, item in runs.items():
        ref = trace[key]
        ref["native"]["instrumented"] = False
        n, b, live = item["native"], item["browser"], ref["browser"]
        assert n == ref["native"]
        assert "apply" in live["phases"] and "decide" in live["phases"]
        assert b == {k:v for k,v in live.items() if k != "phases"}
        entry = dict(set=n["group"], seed=n["seed"], policy=n["name"], author=n["author"], native=n["steps"],
                     chrome=b["steps"], won=int(b["status"]=="won"), reset_ulp=b["resetULP"],
                     tested=b["tested"], same_input_action_differences=b["sameInputMismatch"],
                     common_prefix_rgb_differences=b["pixelMismatch"], first_rgb_step_1based=(
                         "" if b["firstPixel"] is None else 1+b["firstPixel"]),
                     common_prefix_torque_differences=b["stepMismatch"],
                     matches_author_trace=int(n["authorTrace"]==b["trace"]),
                     matches_native_trace=int(n["trace"]==b["trace"]),
                     chrome_sha256=b["trace"])
        compact.append(entry)
        group = n["group"]
        variants.setdefault(group,{}).setdefault(n["name"],{})[n["seed"]] = b
        if b["resetULP"]:
            starts[n["seed"]]=[n["fingerprint"],b["resetDigest"]]
        if n["authorTrace"]!=b["trace"] or n["trace"]!=b["trace"]:
            differences[key]=dict(steps=[n["author"],n["steps"],b["steps"]],
                                  trace=[n["authorTrace"],n["trace"],b["trace"]],first_rgb_step=entry["first_rgb_step_1based"],
                                  common_actions_differ=b["stepMismatch"], max_raw_state_delta=b["stateMax"])
    paired={}
    for group, programs in sorted(variants.items()):
        pairs=[]
        for i in range(1,4):
            b,c=(programs[f"{k}{i}_2"] for k in ("B","C"))
            assert b.keys()==c.keys()
            delta=[c[s]["score"]-b[s]["score"] for s in b]
            pairs.append(dict(pair=i, mean_difference=mean(delta), faster_C=sum(x>0 for x in delta),
                              same=delta.count(0), faster_B=sum(x<0 for x in delta)))
        paired[group]=dict(cost={k:mean(501-x["score"] for x in v.values()) for k,v in programs.items()},
                           pairs=pairs,mean_B_minus_C=mean(x["mean_difference"] for x in pairs))
    same=lambda a,b:sum(r["native"][a]==r["browser"][b] for r in runs.values())
    report=dict(plain=original,live=debug,
                checks=dict(matched_live_steps=sum(r["chrome"] for r in compact),
                            shared_step_actions=sum(min(r["native"],r["chrome"]) for r in compact),
                            shared_step_action_differences=sum(r["common_prefix_torque_differences"] for r in compact),
                            matched_native_same_input_traces=same("trace","sameTrace"),
                            official_native_match=sum(r["native"]["trace"]==r["native"]["authorTrace"] for r in runs.values()),
                            divergent_unquantized_starts=starts),groups=paired,differing_digests=differences)
    with (dest/"browser.csv").open("w",newline="") as f:
        rows=csv.DictWriter(f,fieldnames=list(compact[0]),lineterminator="\n")
        rows.writeheader()
        rows.writerows(compact)
    (dest/"browser.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps([report["checks"],paired],indent=2))


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))

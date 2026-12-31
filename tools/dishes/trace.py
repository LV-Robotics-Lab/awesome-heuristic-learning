"""Independently check that instrumentation and the live contact ledger do not change the controller."""
import argparse
import json
from pathlib import Path
import sys
from native import check_sources

def execute(src, baseline, output):
    check_sources(src)
    lab = Path(__file__).resolve().parents[2]/"docs/lab/dishes"
    sys.path[:0]=[str(lab),str(src/"src")]
    from controller import Trial
    ref=json.loads(baseline.read_bytes())
    report={}
    for mode in ("both","left","right","raised"):
        driver=Trial(mode)
        while not driver.done:
            # Exercise actual line-level yields mid-command as well as fast motion.
            driver.advance(43,single=driver.n in (0,481,782),plans=True)
        row=json.loads(driver.current())
        hashes=row["sha256"]
        values=dict(n=row["n"],sha256=hashes,branches=row["counts"])
        if mode=="both":
            assert hashes==ref["sha256"],(hashes,ref["sha256"])
            for plate, log in zip(row["ledger"],ref["rows"],strict=True):
                for k in ("grip","release","later","rear","strikes","visible","last"):
                    assert plate[k]==log[k],(k,plate,log)
                assert abs(plate["removal"]-log["removal"])<1e-11
            values.update(matches_untouched_run=True,matches_replay_ledger=True)
        elif "controls" in ref:
            for k,v in row["control"].items():
                assert abs(v-ref["controls"]["park_"+mode][k])<1e-9,(mode,k,v)
            values.update(matches_untouched_metrics=True)
        report[mode]=values
        output.write_text(json.dumps(report,indent=2)+"\n")
        print(mode,row["n"],row["counts"],flush=True)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("src",type=Path)
    parser.add_argument("baseline",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    execute(args.src.resolve(),args.baseline,args.output)

"""Validate the coroutine adaptation with CPython on native RGB replies.

For each exposure we require its recorded camera ID and simulator step
before handing the image to the planner. No browser or arena is run here.
"""
from argparse import ArgumentParser
import io
import json
from pathlib import Path
import sys
import types
from native import environment
from source import WITNESSES, check, sha


def verify(cp, src, np, folder, trace):
    row = json.loads((folder/'record.json').read_text())
    blob = io.BytesIO((folder/'rgb.bin').read_bytes())
    idx = rows = 0
    batches, actions, labels = [], [], []
    reply = io.BytesIO()

    def get(size):
        delivered = reply.read(size)
        assert len(delivered) == size == 384*384*3
        return delivered

    fixes, retries, outer = [], [], []
    def pause(line, path, payload):
        if line in {93,113,266}:
            values, extra, _ = json.loads(payload)
            if not values[0]:
                return
            if line == 93:
                outer.append(dict(tick=rows,i=values[1],position=values[2]))
            elif line == 113:
                retries.append(dict(tick=rows,i=values[1],mm=1000*extra[0]))
            else:
                fixes.append(dict(tick=rows,i=values[1],mm=extra[0],pose=values[2],prior=values[3]))
    cp._js = types.SimpleNamespace(pause=pause, mask=lambda x: None)
    cp.clear_trace()
    program = dict(__name__="camera", _input=get)
    cp.compile_policy(src, program, trace)
    brain = program["brain"]()
    try:
        for ev in brain:
            if not isinstance(ev, tuple):
                continue
            k, buf = ev
            if k < 6:
                f = row["trace"][idx]
                assert buf is None and f["view"] == k and f["tick"] == rows
                idx += 1
                incoming = blob.read(384*384*3)
                assert sha(incoming) == f["sha256"]
                reply = io.BytesIO(incoming)
            else:
                a = np.frombuffer(buf, dtype=np.float64).reshape(k,16)
                actions.append(a[:,:14].tobytes())
                labels.extend(program["P"][int(r[14])]+str(int(r[15]))+"\n" for r in a)
                rows += k
                batches.append(k)
    finally:
        brain.close()
    assert rows == row["steps"] and idx == len(row["trace"]) and not blob.read()
    cmd = sha(b''.join(actions))
    phase = sha(''.join(labels).encode())
    assert row["command_sha256"] == cmd, (folder.name, cmd, row["command_sha256"])
    assert row["phase_sha256"] == phase
    return dict(case=folder.name, steps=rows, frames=idx, batches=batches, command=cmd, phase=phase), \
        dict(corrections=fixes, reapproach=retries, outer=outer)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("witness", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("keys", nargs="*")
    args = p.parse_args()
    root = args.checkout.resolve()
    check(root)
    engine = environment(root)
    sys.path.insert(0,str(root/'sim'))
    sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'docs/lab/hlr6'))
    import instrument as cp
    cp.np = engine.numpy
    text = (root/'source/camera.py').read_text()
    rows = []
    for key in args.keys or WITNESSES:
        (a,_),(b,measurements) = [verify(cp,text,cp.np,args.witness/key,enabled) for enabled in (False,True)]
        assert a == b
        rows.append({**a, **measurements})
        args.output.write_text(json.dumps(rows,indent=2)+'\n')
        print(key,a["steps"],a["command"][:12], flush=True)

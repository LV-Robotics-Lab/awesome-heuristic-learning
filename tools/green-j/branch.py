"""Follow a real control-flow difference in edit 308 on YQ #12.

Used in native Python and Pyodide. The interpreter must execute the observed
line. Neither the scoring rules nor the controller are patched.
"""
import json
import sys

events = []


def trace_program(frame, event, argument):
    if not (frame.f_code.co_filename.endswith("program.py") and frame.f_code.co_name == "policy"):
        return None
    n = frame.f_lineno
    if event != "line" or n not in (31, 33, 38, 42, 52, 63):
        return trace_program
    f = frame.f_locals
    info = {"line": n, "c": int(f["c"])}
    if n == 31:
        blobs = f["B"]
        info.update(grouped=bool(f["G"]), pixels=list(map(len, blobs)),
                    spread=[float(b.std()) if len(b) else None for b in blobs],
                    separation=(min(float(abs(a.mean() - b.mean())) for k, b in enumerate(blobs)
                                    for a in blobs[:k]) if all(map(len, blobs)) else None))
    elif n == 33:
        info.update(total=len(f["b"]))
    elif n == 38:
        point = f["n"]
        info.update(x=float(point.real), y=float(point.imag), arm=int(f["r"]))
    elif n == 52:
        info.update(wrist_pixels=len(f["b"]))
    elif n == 63:
        info.update(picked=int(f["q"]), scores=[float(t[0]) for t in f["A"]])
    if not events or events[-1] != info:
        events.append(info)
    return trace_program


def report():
    sys.settrace(None)
    return json.dumps(events, allow_nan=False)


if sys.platform == "emscripten":
    sys.settrace(trace_program)
elif __name__ == "__main__":
    from pathlib import Path
    from native import run

    saved = []
    sys.settrace(trace_program)
    run(*map(Path, sys.argv[1:4]), [12], paints=["JEPA"], revisions=["308"], write=saved.append)
    observed = json.loads(report())
    print(json.dumps({"row": saved[0], "events": observed}, allow_nan=False))

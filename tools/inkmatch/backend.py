"""Compile the author's batch(..., threads=1) path only, with optional trace points.

The original match.cpp remains the source of all geometry, alignment and
measurement operations. A plain build permits a separate numerical control.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
DOC = HERE.parents[1] / "docs/lab/inkmatch"
PIN = json.loads((HERE / "lock.json").read_bytes())["hashes"]["match.cpp"]

# Every call we report below was observed at entry to the actual C++ routine.
# Omit the scalar inner helpers (sq, delta) and the anonymous cell-scoring
# lambda. Enter/leave report nesting. Mark copies the live costs and fields.
HEADER = """
extern "C" __attribute__((import_module("env"),import_name("stack")))
void stack_event(int id);
extern "C" __attribute__((import_module("env"),import_name("mark")))
void mark(int line, int series, int pass, const void* u, const void* v,
          const void* scalars, int count);
static int active;
static int path_id;
extern "C" __attribute__((export_name("watch"))) void watch(int on){active=on;}
struct Visit {
    int id;
    explicit Visit(int k) : id(k){ if(active)stack_event(k); }
    ~Visit(){ if(active)stack_event(-id); }
};
"""
SIGNATURES = {21:21, 47:47, 63:62, 122:122, 163:162, 210:210, 271:270, 273:273}
LANES = {258:1, 260:2, 263:3, 265:4}


def transform(src, traced):
    assert hashlib.sha256(src).hexdigest() == PIN
    rows = []
    if traced:
        rows.append(HEADER)
    for i, line in enumerate(src.decode().splitlines(), 1):
        if i >= 287:  # std::thread pool only
            break
        if i in (4, 5):  # no std::thread or std::vector required
            continue
        if traced and i in LANES:
            rows.append("  if (active) path_id = %d;" % LANES[i])
        rows.append(line)
        if not traced:
            continue
        if i in SIGNATURES:
            assert line.endswith("{")
            rows.append("  Visit visit(%d);" % SIGNATURES[i])
        generation = {
            213: "213,0,0,nullptr,nullptr,f-10,10",
            255: "255,0,z,nullptr,nullptr,f,3",
            92:  "92,path_id,t,u,v,f,3",
            96:  "96,path_id,t,u,v,nullptr,0",
            192: "192,path_id,t,u,v,f,3",
            207: "207,path_id,t,u,v,&reg,1",
            258: "258,path_id,4,nullptr,nullptr,f,9",
            260: "260,path_id,4,nullptr,nullptr,f,9",
            263: "263,path_id,6,nullptr,nullptr,f,8",
            265: "265,path_id,6,nullptr,nullptr,f,8",
            280: "278,0,i,nullptr,nullptr,f + i * Width,Width",
        }
        if i in generation:
            rows.append("  if (active) mark(%s);" % generation[i])
    rows.append("  return -1;\n}")
    # Static scratch space for 20 glyphs on each side, 400 pairs at most.
    # Slots are disjoint from the C++ stack and subject to JS shape checks.
    rows.append("""
static Pt QA[20*N], GA[20*N];
static float OUTPUT[20*20*Width];
extern "C" __attribute__((export_name("q"))) Pt* qbuf(){return QA;}
extern "C" __attribute__((export_name("g"))) Pt* gbuf(){return GA;}
extern "C" __attribute__((export_name("out"))) float* obuf(){return OUTPUT;}
""")
    return "\n".join(rows)+"\n"


def compile_one(root, sdk, dest, traced):
    text = transform((root/"match.cpp").read_bytes(), traced)
    with tempfile.TemporaryDirectory() as work:
        src = Path(work)/"batch.cpp"
        src.write_text(text)
        dest.parent.mkdir(exist_ok=True, parents=True)
        subprocess.run([str(sdk/"bin/clang++"), "-std=c++17", "-O3", "-ffast-math",
                        "-fno-exceptions", "-fno-rtti", "-mexec-model=reactor",
                        "-Wl,--export=batch", "-Wl,-z,stack-size=1048576",
                        "-Wl,--strip-all", str(src), "-o", str(dest)], check=True)
    print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("source", type=Path)
    ap.add_argument("sdk", type=Path)
    ap.add_argument("--out", type=Path, default=DOC/"match.wasm")
    ap.add_argument("--plain", type=Path, help="Optional non-instrumented control build")
    args = ap.parse_args()
    compile_one(args.source, args.sdk, args.out, True)
    if args.plain:
        compile_one(args.source, args.sdk, args.plain, False)

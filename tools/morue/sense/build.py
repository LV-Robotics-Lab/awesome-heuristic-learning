#!/usr/bin/env python3
"""Produce ChessSense's native UCI engine or its instrumented single-worker WASI module."""
# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
from hashlib import sha256
import argparse
import json
import os
import re
import subprocess

T = Path(__file__).resolve().parent
H = T.parents[2] / 'docs/lab/morue/sense'
UP = T / 'upstream'
STOCK = UP / 'stockfish/src'
SENSE = UP / 'chesssense'
EVAL = SENSE / 'evaluation'
ENGINE = SENSE / 'engine'
TABLE = 'b6d2832cc875a2a64f62dcf8bf142c3a9682148ac219b0f358db998a01eaf741'
SEARCH = 'benchmark bitboard misc movegen movepick position search thread timeman tt uci ucioption tune'.split()
ORIGINAL = [ENGINE / 'hook.cpp', ENGINE / 'api.h', EVAL / 'eval.cpp', EVAL / 'model.h',
            EVAL / 'terms.h', EVAL / 'pairs.h', EVAL / 'bits.h',
            *(STOCK / (name + '.cpp') for name in ['search','thread','position','uci','tt'])]
FLAGS = ['-std=c++17', '-O3', '-DNDEBUG', '-DIS_64BIT', '-DNNUE_EMBEDDING_OFF', '-DUSE_POPCNT', '-DNO_PREFETCH']

def replace(text, old, new):
    assert text.count(old) == 1, old
    return text.replace(old, new)

def region(text, start, end, new):
    first = text.index(start)
    stop = text.index(end, first + len(start))
    return text[:first] + new + text[stop:]

def write(path, text):
    if not path.exists() or path.read_text() != text:
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(text)

def verify_probe():
    deployed = H.parent / 'table-probe.js'
    if not deployed.exists() or sha256(deployed.read_bytes()).digest() != sha256((T/'weights.mjs').read_bytes()).digest():
        raise RuntimeError('The gallery table-probe.js must match tools/morue/sense/weights.mjs byte for byte.')

def prepare(build):
    # Work on copies. The displayed source and all line annotations refer to the unmodified inputs.
    for folder in (STOCK, ENGINE, EVAL):
        for path in folder.rglob('*'):
            if path.suffix not in ['.h','.cpp']: continue
            relative = path.relative_to(folder)
            s = path.read_text()
            original = s
            if relative == Path('thread.h'):
                s = region(s,'#include <condition_variable>', '#include <vector>', '')
                s = replace(s,'#include "thread_win32_osx.h"', '')
                s = region(s,'  std::mutex mutex;', 'public:', '  size_t idx;\n')
            if relative == Path('thread.cpp'):
                s = region(s, 'Thread::Thread(size_t n)', '/// Thread::clear()', '''
Thread::Thread(size_t n) : idx(n) {}
Thread::~Thread() = default;
''')
                s = region(s, 'void Thread::start_searching()', '/// ThreadPool::set()', '''
void Thread::start_searching() { search(); }
void Thread::wait_for_search_finished() {}
void Thread::idle_loop() {}
''')
            if relative == Path('tt.cpp'):
                s = replace(s, '#include <thread>', '')
                s = region(s, '  std::vector<std::thread> threads;', '/// TranspositionTable::probe()', '''
  std::memset(table, 0, clusterCount * sizeof(Cluster));
}
''')
            if relative == Path('misc.cpp'):
                s = region(s, '  static std::mutex m;', '  return os;', '')
            if relative == Path('search.cpp'):
                s = ''.join(line.replace('evaluate(pos)', f'(sense::at(ss, {i}), evaluate(pos))')
                            for i,line in enumerate(s.splitlines(keepends=True), 1))
                # Observe all root child calls. A later move can trigger up to three searches.
                lines = s.splitlines(keepends=True)
                for loc in (1248,1264,1286):
                    assert 'value = -search<' in lines[loc-1]
                    depth = 'd' if loc == 1248 else 'newDepth'
                    lines[loc-1] += f"          if (rootNode && sense::enabled) sense::stage({loc}, {depth}, value);\n"
                s = ''.join(lines)
                s = replace(s, '      ss->moveCount = ++moveCount;', '''      ss->moveCount = ++moveCount;
      if (rootNode && sense::enabled)
          sense::start(thisThread->rootDepth, depth, moveCount, move, alpha, beta);''')
                s = replace(s, '              rm.score = -VALUE_INFINITE;\n      }', '''              rm.score = -VALUE_INFINITE;
      }
      if (rootNode && sense::enabled)
          sense::finish(value, moveCount == 1 || value > alpha);''')
                s = replace(s, '      ss << "info"', '''      sense::report(d, v);
      ss << "info"''')
                s = replace(s, '  sync_cout << "bestmove "', '''  sense::selected(bestThread->rootMoves[0].pv[0], bestThread->rootMoves[0].score);
  sync_cout << "bestmove "''')
            if relative == Path('hook.cpp'):
                s = s[:s.index('int main(')]
                s = replace(s, '  Value v = Value(raw_eval(pos)) + Tempo;', '''  int raw = raw_eval(pos);
  Value v = Value(raw) + Tempo;''')
                s = replace(s, '  return std::clamp(v,', '''  if (sense::recording) sense::leaf(pos, raw, v);
  return std::clamp(v,''')
            if relative == Path('bits.h'):
                s = replace(s, '#include <immintrin.h>', '#include "portable.h"')
            if relative == Path('eval.cpp'):
                s = region(s,'    __m256i m =', '  void remove(int a)', '''
    int mid = row[a][0], end = row[a][1];
    for (int i=0; i<n; ++i) {
        mid += row[list[i]][0];
        end += row[list[i]][1];
    }
    mg += S * mid;
    eg += S * end;
  }
''')
                s = s.replace('thread_local ', '')
                s = region(s,'  FILE* f =', '  const auto pairs =', '''
  static_assert(sizeof(int)*2 + sizeof(int16_t)*DENSE*2 == 668152);
  int head[2];
  std::memcpy(head, path, sizeof(head));
  if (head[0] != MAGIC || head[1]) return false;
  std::vector<int16_t> d(DENSE * 2);
  std::memcpy(d.data(), path + sizeof(head), d.size()*sizeof(int16_t));
''')
                s = replace(s, '  if (fast > LAZY', '''  if (sense::recording)
    sense::components(me.base, me.phase, cache.mg, cache.eg, me.mg, me.eg, pe.mg, pe.eg, fast);
  if (fast > LAZY''')
                s = replace(s, '  return output(p.stm ? -v : v);', '''  if (sense::recording) sense::detail(mg, eg, v);
  return output(p.stm ? -v : v);''')
            if s != original:
                s = '// Modified 2027-01-01 by LV Robotics Lab for ChessSense single-worker execution and trace.\n' + s
                if relative.name in ('search.cpp', 'eval.cpp', 'hook.cpp'):
                    s = '#include "trace.h"\n' + s
            write(build / relative, s)
    write(H / 'source.json', json.dumps({p.name:p.read_text() for p in ORIGINAL}, separators=(',',':'), ensure_ascii=False) + '\n')

def compile_cpp(cxx, flags, files, out, build, linker, fresh):
    commands = []
    objects = []
    deps = [T / 'build.py', T / 'trace.h', T / 'portable.h']
    stamp = max(p.stat().st_mtime_ns for p in deps + list(UP.rglob('*.h')))
    for p in files:
        obj = build / (p.stem + '.o')
        cmd = [cxx, *flags, '-c', str(p), '-o', str(obj)]
        commands.append(cmd)
        if fresh or not obj.exists() or obj.stat().st_mtime_ns < max(stamp,p.stat().st_mtime_ns):
            print('Compiling', p.name, flush=True)
            subprocess.run(cmd, check=True)
        objects.append(obj)
    command = [cxx, *map(str,objects), *linker, '-o', str(out)]
    commands.append(command)
    write(build / 'commands.json', json.dumps(commands))
    subprocess.run(command, check=True)
    print(sha256(out.read_bytes()).hexdigest(),out)

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('target', choices=['native','wasm','prepare'])
    ap.add_argument('work', type=Path)
    ap.add_argument('--fresh',action='store_true')
    ap.add_argument('--simde',type=Path,help='Folder containing simde/x86 for non-x86 native builds.')
    ap.add_argument('--wasi',type=Path,default=os.getenv('WASI_SDK_PATH'))
    args = ap.parse_args()
    verify_probe()
    if sha256((H / 'table.bin').read_bytes()).hexdigest() != TABLE:
        raise RuntimeError('The original table.bin does not match the pinned version.')
    work = args.work.resolve()
    build = work / ('native-obj' if args.target == 'native' else 'wasm-obj')
    build.mkdir(parents=True,exist_ok=True)
    flags = FLAGS.copy()
    if args.target == 'native':
        cxx = os.getenv('CXX','c++')
        files = [STOCK / f'{n}.cpp' for n in SEARCH] + [STOCK / 'syzygy/tbprobe.cpp', ENGINE / 'hook.cpp', EVAL / 'eval.cpp']
        flags += ['-I'+str(STOCK), '-I'+str(ENGINE), '-DUSE_PTHREADS', '-pthread']
        if args.simde:
            write(build / 'immintrin.h', '#define SENSE_SIMDE\n#include "portable.h"\n')
            flags += ['-I'+str(build), '-I'+str(args.simde.resolve()), '-I'+str(T)]
        else:
            flags += ['-march=haswell','-DUSE_AVX2','-DUSE_SSE41','-DUSE_SSSE3','-DUSE_SSE2','-DUSE_PEXT']
        compile_cpp(cxx, flags, files, work/'sense-native', build, ['-pthread'], args.fresh)
        return
    prepare(build)
    if args.target == 'prepare': return
    if not args.wasi: ap.error('Set WASI_SDK_PATH or --wasi.')
    cxx = str(args.wasi / 'bin/clang++')
    flags += ['-I'+str(build), '-I'+str(T), '-fno-exceptions','-ffunction-sections','-fdata-sections']
    files = [build / f'{n}.cpp' for n in SEARCH + ['hook','eval']] + [T / 'bridge.cpp']
    linker = ['-mexec-model=reactor','-Wl,--gc-sections,--strip-all,--threads=1,-z,stack-size=8388608']
    compile_cpp(cxx, flags, files, H/'engine.wasm', build, linker, args.fresh)
    js = H / 'engine.js'
    check = sha256((H/'engine.wasm').read_bytes()).hexdigest()
    write(js, re.sub("const wasmSHA = '[^']+';", "const wasmSHA = '"+check+"';", js.read_text()))

if __name__ == '__main__':
    main()

"""Build the upstream Heuristic-Mimic MPC for WebAssembly or build the original reference process."""
import argparse
import gzip
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs" / "lab" / "r1"
PIN = "c419088d525d664a3a7426128deb498cd56528f8"
UNITS = ["portable", "mpc", "controller", "arm_clearance", "window_reference", "planner"]


def change(path, *pairs):
    original = code = path.read_text()
    for before, after in pairs:
        if before not in code:
            raise ValueError(f"Unexpected upstream in {path.name} at {before}")
        code = code.replace(before, after)
    if code != original:
        path.write_text(code)


def single_thread(build):
    (build / "omp.h").write_text("""#pragma once
inline int omp_get_thread_num(){return 0;}
inline double omp_get_wtime(){return 0;}
inline void omp_set_dynamic(int){}
""")


def darwin(build):
    # Host test harness only. The original runtime still communicates via
    # SOCK_DGRAM and two threads, with virtual planner latencies as on Linux.
    (build / "sys").mkdir(exist_ok=True)
    (build / "sys/eventfd.h").write_text("""#pragma once
#include <unistd.h>
#include <stdlib.h>
#include <errno.h>
#define EFD_CLOEXEC 0
#define CPU_SETSIZE 64
#define CPU_SET(i,cpus) ((void)0)
#define CPU_COUNT(cpus) 0
#define TIMER_ABSTIME 1
using cpu_set_t = unsigned long;
inline int pthread_setaffinity_np(pthread_t, size_t, const cpu_set_t*){return ENOTSUP;}
inline int clock_nanosleep(int,int,const timespec*,timespec*){abort();}
inline int other_fd[1024];
inline int eventfd(int,int){
    int fds[2];
    if(pipe(fds)!=0 || fds[0]>=1024)return -1;
    other_fd[fds[0]]=fds[1];
    return fds[0];
}
inline ssize_t notify_write(int fd, const void* data, size_t n){return write(other_fd[fd],data,n);}
""")
    change(build / "src/runtime/worker.h", ("::write(event,", "notify_write(event,"),
           ("::write(finished,", "notify_write(finished,"))


def setup(args):
    web = bool(args.wasi)
    build = args.build.resolve() / ("wasm" if web else "native")
    build.mkdir(exist_ok=True, parents=True)
    shutil.copytree(args.source / "controller", build / "src", dirs_exist_ok=True)
    compiler = args.wasi.resolve() / "bin/clang++" if web else os.environ.get("CXX", "c++")
    flags = [str(compiler), "-O3", "-std=c++17", "-ffp-contract=off", "-DCODEMIMIC_PORTABLE",
             "-DEIGEN_DONT_PARALLELIZE", "-DEIGEN_RUNTIME_NO_MALLOC", "-Wno-unused-result",
             "-I.", "-Isrc/cpp", "-Isrc/runtime", "-isystem", str(args.eigen.resolve())]
    if web:
        single_thread(build)
        flags += ["-msimd128", "-DNDEBUG", "-fno-exceptions"]
        change(build / "src/cpp/online/cpu_chain.h",
               ("clock_gettime(CLOCK_THREAD_CPUTIME_ID, &ts);", "return 0.;"))
        for name in ["mpc.cc", "rne.h"]:
            p = build / "src/cpp/online" / name
            p.write_text(re.sub(r'throw std::(?:invalid_argument|logic_error)\("[^"]+"\);',
                                'std::abort();', p.read_text()))
    elif sys.platform == "darwin":
        single_thread(build)
        darwin(build)
        flags += ["-pthread", "-march=native"]
    else:
        flags += ["-pthread", "-march=native", "-fopenmp"]
    return build, flags


def bridge(build):
    """Keep the original estimator, safety checks, tracking and runtime loop.

    The reference socket becomes a datagram buffer. The worker executes jobs
    synchronously and hides results until their release in virtual time.
    """
    rt = build / 'src/runtime'
    ref = rt / 'reference.h'
    s = ref.read_text()
    s = s.replace('#include <sys/socket.h>', '').replace('#include <poll.h>', '')
    s = s[:s.index('    timespec ts;')] + '    return 1000.;  // virtual packet validation\n' + s[s.index('}\n\nusing Pose'):]
    s = s[:s.index('        pollfd input')] + """        Initial packet;
        if (wire.read(&packet, sizeof packet) != sizeof packet) return false;
""" + s[s.index('        epoch = packet.'):]
    ref.write_text(s.replace('recv(fd, &next, sizeof next, MSG_DONTWAIT | MSG_TRUNC)',
                             'wire.read(&next, sizeof next)'))
    p = rt / 'io.h'
    s = p.read_text()
    p.write_text(s[:s.index('class Simulation')] + s[s.index('inline constexpr double home'):])
    change(rt / 'state.h', ('++packets;', '++packets; events.add(1,seq,state.x[2]);'))
    change(rt / 'tracking.h',
           ('tracker.observe(x, Eigen::Map<const online::Velocity>(state.v), measured);',
            'tracker.observe(x, Eigen::Map<const online::Velocity>(state.v), measured); events.add(5,measured,tracker.pose()[2]);'),
           ('tracker.use(*waiting);', 'tracker.use(*waiting); events.add(6,measured);'),
           ('if (!tracker.ready()) return stand;', 'if (!tracker.ready()) { events.add(7,stand.q[3],stand.q[9]); return stand; }'),
           ('const auto u = tracker.command(online::Tracker::DELAY);',
            'const auto u = tracker.command(online::Tracker::DELAY); events.add(8,u.q[3],u.q[9]);'))
    src = (rt / 'runtime.cc').read_text()
    tick = build / 'tick.inc'
    tick.write_text(src[src.index('            const int64_t slot = i/5;'):src.index('\n        }\n        return "interrupted"')])
    change(tick,
           ('if (worker.failed())', 'events.add(2,slot,reference.current()[2]); if (worker.failed())'),
           ('if (reference.end_slot >= 0)', 'events.add(3,estimator.last.quat[0],reference.current()[3]); if (reference.end_slot >= 0)'),
           ('++applied;', '++applied; events.add(4,t,result->start);'),
           ('if (!io.write(Output{i,', 'events.add(9,cmd.tau[3],cmd.tau[9]); if (!io.write(Output{i,'),
           ('if (last_slot < 0) first_ms = (now()-(options.virtual_time ? first_window : reference.epoch))*1000;', ''),
           ('tick.record(now()-begin-io.waiting, .004);', ''))
    # Suspend *after* each real operation. The front end resumes the same
    # stack. No replay, repeated solves or stepping into a branch not taken.
    change(tick,
           ('return ', 'co_return '),
           ('if (fault)', 'co_yield 4; if (fault)'),
           ('if (worker.failed())', 'co_yield 5; if (worker.failed())'),
           ('if (reference.end_slot >= 0)', 'co_yield 6; if (reference.end_slot >= 0)'),
           ('if ((quiet_since >= 0', 'events.add(18,stop_wait,slow); co_yield 7; if ((quiet_since >= 0'),
           ('if (last_slot < 0) feedback.reset(estimator.state);',
            'if (last_slot < 0) { feedback.reset(estimator.state); events.add(19); }'),
           ('if (auto* result = worker.take(t))', 'events.add(20,t); if (auto* result = worker.take(t))'),
           ('if (expired(t, last_plan', 'co_yield 8; if (expired(t, last_plan'),
           ('if (!limit(cmd,', 'co_yield 9; if (!limit(cmd,'),
           ('if (!io.write(Output{i,', 'co_yield 10; if (!io.write(Output{i,'),
           ('bool requested = false;', 'co_yield 11; bool requested = false;'),
           ('++submitted;', '++submitted; co_yield 12;'),
           ('co_return "planner_timeout";', 'co_return "planner_timeout"; if(requested) co_yield 13;'))
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(HERE / 'bridge.cc', build / 'bridge.cc')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source", type=Path)
    ap.add_argument("eigen", type=Path)
    ap.add_argument("build", type=Path)
    ap.add_argument("--wasi", type=Path, help="WASI SDK 35 path. Omit to build the native reference.")
    ap.add_argument("--skip-units", action="store_true")
    ap.add_argument("--units-only", action="store_true")
    args = ap.parse_args()
    build, flags = setup(args)
    def run(*params):
        subprocess.run(flags + list(params), cwd=build, check=True)
    units = UNITS if args.wasi else UNITS + ["search"]
    if not args.skip_units:
        for unit in units:
            print(build.name, unit, flush=True)
            extra = ["-ffast-math"] if unit == "search" else []
            run(*extra, "-c", "src/cpp/online/" + unit + ".cc", "-o", unit + ".o")
    if args.units_only:
        return
    objects = [unit + ".o" for unit in units]
    if not args.wasi:
        run('-DCODEMIMIC_SOURCE_SHA="v0.3"', "src/runtime/runtime.cc", *objects, "-o", "controller")
        return
    bridge(build)
    run("-std=c++20", "-mexec-model=reactor", "-Wl,-z,stack-size=8388608", "-Wl,--initial-memory=33554432",
        "-Wl,--strip-all", "bridge.cc", *objects, "-o", "planner.wasm")
    data = (build / "planner.wasm").read_bytes()
    (OUT / "planner.bin").write_bytes(gzip.compress(data, mtime=0))
    print(len(data), hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()

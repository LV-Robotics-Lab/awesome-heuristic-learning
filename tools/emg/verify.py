"""Test the release against the browser. No recordings in the report.

The official mini archive is optional. --stream reads it through bounded
HTTP ranges and keeps only one recording at a time. Use only if permitted
by the linked Meta data terms. This check does not download the full set.
"""
# Copyright (c) 2026 Alex.Zhang for the original parity test and evaluation.
# SPDX-License-Identifier: LicenseRef-MITNC-1.0 — see LICENSE.txt.
import argparse
import base64
import hashlib
import json
import platform
import subprocess
import tarfile
from pathlib import Path
from tempfile import TemporaryDirectory

import h5py
import numpy as np

from build import HERE, SHA, build, checked

URL = "https://fb-ctrl-oss.s3.amazonaws.com/emg2pose/emg2pose_dataset_mini.tar"
SIZE, ETAG = 647198208, '"4c29df0f0dc1c8c89b8cff4ffdb64ee3-78"'
PREFIX = 1795208
PREFIX_SHA = '1422393fd632f2316144cf70419064f264f07caf74e8b4f8dcc71663eb597c8b'
WIN, CTX = 11790, 1790


def diag(mode):
    if mode == "author":
        rng = np.random.default_rng(7)
        return (np.round(rng.standard_normal((WIN, 16)) * 12., 4),
                np.round(rng.uniform(-.3, .7, 20), 6))
    t = (np.arange(WIN)-CTX) / 2000
    level = np.select([t < 0, t < 1.8, t < 2.5, t < 3.6], [0., 1.75, 0., 2.25], 1.125)
    amp = np.repeat([4., 1.25], 8)
    x = (level * np.where(np.arange(WIN) & 8, -1, 1))[:, None] * amp
    if mode == "zero":
        x.fill(0)
    elif mode == "future":
        x[5790:] += 9999
    elif mode == "swap":
        x = x[:, ::-1].copy()
    p = np.array([.15, -.04, .13, .14, .10, .08, .14, .08, 0., .10, .17, .10,
                  0., .13, .18, .12, -.04, .16, .20, .14])
    return x, p


def fetch(start, count):
    assert start >= 0 and 0 < count <= 80000000 and start + count <= SIZE
    cmd = ["curl", "-fsSL", "--retry", "2", "--connect-timeout", "12", "--max-time", "300",
           "--max-filesize", str(count), "-H", "If-Match: "+ETAG,
           "--range", f"{start}-{start+count-1}", URL]
    data = subprocess.check_output(cmd)
    assert len(data) == count, (start, count, len(data))
    return data


def stream(path):
    cursor = 0
    if path:
        assert path.stat().st_size == SIZE
        with path.open("rb") as src:
            with tarfile.open(fileobj=src, mode="r:") as tar:
                for member in tar:
                    if member.isfile() and member.name.endswith(".hdf5"):
                        assert member.size < 80000000
                        yield member.name, tar.extractfile(member).read()
        return
    h = fetch(cursor, 512)
    while h.strip(b"\0"):
        member = tarfile.TarInfo.frombuf(h, "utf-8", "strict")
        cursor += 512
        size = 512 * ((member.size + 511) // 512)
        payload = fetch(cursor, size + 512)
        if member.isfile() and member.name.endswith(".hdf5"):
            yield member.name, payload[:member.size]
        h = payload[size:size+512]
        cursor += size


def difference(y, browser):
    assert y.shape == (10000, 20)
    return float(np.max(np.abs(y - browser)))


class Checks:
    def __init__(self, args):
        build(args.release, True)
        self.code = checked(args.release, "micro_emg2pose.py")
        code = {}
        exec(self.code, code)
        self.fn = code["P"]
        self.evaluator = {"__name__": "reference"}
        # Do not invoke the parallel CLI. Call its single-file evaluator below.
        exec(checked(args.release, "eval_emg2pose.py"), self.evaluator)
        self.chrome = subprocess.Popen(["node", HERE / "compare.mjs", args.site],
                                       stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def call(self, file=None, mode=None, offsets=(0,)):
        data = dict(file=str(file) if file else None, mode=mode, offsets=offsets)
        print(json.dumps(data), file=self.chrome.stdin, flush=True)
        result = self.chrome.stdout.readline()
        if not result:
            raise RuntimeError("Browser comparison failed. See the browser error above.")
        answer = json.loads(result)
        self.version = answer["version"]
        assert len(answer["records"]) == len(offsets)
        for record in answer["records"]:
            flat = np.frombuffer(base64.b64decode(record.pop("bytes")), "<f8")
            record["y"] = np.repeat(flat.reshape(250, 20), 40, axis=0)
        return answer["records"]

    def close(self):
        self.chrome.stdin.close()
        self.chrome.wait(timeout=30)

    def compare(self, x, p, record):
        assert record["rows"] == 10000
        assert record["start"] == -1 or record["start"] >= 4040
        y = self.fn(x.astype(float), p.astype(float))
        pert = x.astype(float)
        pert[5790:] += 9999.
        yn = self.fn(pert, p.astype(float))
        assert np.array_equal(y[:4040], yn[:4040])
        assert np.array_equal(y[0], p)
        browser = record["y"]
        d64 = difference(y, browser)
        assert d64 < 1e-12, d64
        # This is the separate path used by eval_emg2pose.py for recordings.
        y32 = self.fn(x.astype("f"), p.astype("f")).astype("f")
        d32 = difference(y32, browser)
        assert d32 < 1e-5, d32
        return dict(max_abs_rad64=d64, max_abs_rad_eval32=d32)

    def diagnostics(self, tmp):
        results = {}
        for mode in ("author", "pulse", "swap", "zero", "future"):
            x, p = diag(mode)
            if mode == "author":
                f = tmp / "seed-seven.json"
                f.write_text(json.dumps(dict(sample_rate=2000, side="right",
                                             X=x.tolist(), p=p.tolist())))
                rec = self.call(f)[0]
            else:
                rec = self.call(mode=mode)[0]
            results[mode] = dict(first_changed_row=rec["start"], **self.compare(x, p, rec))
            if mode == "author":
                which = [0, 2500, 5000, -1]
                results[mode]["author_four_rows_rad64"] = float(np.max(np.abs(
                    self.fn(x, p)[which] - rec["y"][which])))
            if mode == "zero":
                assert (rec["y"] == p).all()
            if mode == "pulse":
                pulse = rec["y"]
            if mode == "future":
                assert np.array_equal(pulse[:4040], rec["y"][:4040])
                assert np.any(pulse[4040] != rec["y"][4040])
        return results

    def measured(self, rows, record):
        x = rows["emg"]
        targets = np.nan_to_num(rows["joint_angles"][CTX:], nan=0., posinf=0., neginf=0.)
        p = targets[0]
        ok = np.abs(targets).max(axis=1) > 1e-8
        diff = self.compare(x, p, record)
        score = record["score"]
        assert ok[0] and int(ok.sum()) == score["count"]
        for label, y in [("mae", record["y"]), ("static", p.astype(float))]:
            exact = np.rad2deg(np.abs(y - targets)[ok].mean())
            assert abs(exact - score[label]) < 1e-8
        return {**score, **diff}

    def prefix(self, f):
        assert hashlib.sha256(f.read_bytes()).hexdigest() == PREFIX_SHA
        dtype = [("time", "<f8"), ("joint_angles", "<f4", 20), ("emg", "<f4", 16)]
        rows = np.fromfile(f, dtype=dtype, count=WIN, offset=3128)
        return self.measured(rows, self.call(f)[0])

    def recording(self, path):
        with h5py.File(path) as f:
            ts = f["emg2pose/timeseries"]
            meta = f["emg2pose"].attrs
            assert meta["sample_rate"] == 2000 and meta["num_channels"] == 16
            starts = self.evaluator["compute_valid_window_starts"](len(ts))
            keep = [s for s in starts if np.max(np.abs(np.nan_to_num(
                ts[s + CTX]["joint_angles"], nan=0., posinf=0., neginf=0.))) > 1e-8]
            split = meta.get("split", "unspecified")
            if not keep:
                return dict(split=split, windows=0, candidates=len(starts))
            results = self.call(path, offsets=keep)
            measured = [self.measured(ts[s:s+WIN], rec) for s, rec in zip(keep, results, strict=True)]
        ref = self.evaluator["_eval_file_worker"](
            (str(path.parent), path.name, "mini", starts, self.code, False))
        count = sum(m["count"] for m in measured)
        assert ref["num_windows"] == len(keep) and ref["n_valid_2k"] == count
        out = dict(split=split, candidates=len(starts), windows=len(keep), valid_rows=count)
        for field, code in (("mae", "trk"), ("static", "sta")):
            out[field + "_js"] = sum(m["count"] * m[field] for m in measured) / count
            out[field + "_py_eval"] = ref[f"mae_{code}_sum"] / count
            assert abs(out[field+"_js"]-out[field+"_py_eval"]) < 2e-5
        for field in ("max_abs_rad64", "max_abs_rad_eval32"):
            out[field] = max(m[field] for m in measured)
        return out

    def mini(self, tmp, tar):
        rows = []
        for i, (name, raw) in enumerate(stream(tar)):
            if not i:
                assert name.endswith("13_right.hdf5")
            assert name.endswith(("_left.hdf5", "_right.hdf5"))
            f = tmp / ("sample_" + name.split("_")[-1])
            f.write_bytes(raw)
            res = self.recording(f)
            rows.append(dict(member=i, file_sha256=hashlib.sha256(raw).hexdigest(), **res))
            print(i, res, flush=True)
            f.unlink()
        assert len(rows) == 30
        all_rows = [r for r in rows if r["windows"]]
        total = dict(recordings=len(rows), split=sorted(set(r["split"] for r in rows)))
        for k in ["candidates", "windows", "valid_rows"]:
            total[k] = sum(r.get(k, 0) for r in rows)
        total["angle_values_checked"] = total["windows"]*10000*20
        for k in ("max_abs_rad64", "max_abs_rad_eval32"):
            total[k] = max(r[k] for r in all_rows)
        for k in ("mae_js", "static_js", "mae_py_eval", "static_py_eval"):
            total[k] = sum(r[k]*r["valid_rows"] for r in all_rows)/total["valid_rows"]
        return dict(source=URL, etag=ETAG, totals=total, recordings=rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("--site", default="http://127.0.0.1:4198/")
    parser.add_argument("--scratch", type=Path)
    parser.add_argument("--out", type=Path)
    data = parser.add_mutually_exclusive_group()
    data.add_argument("--prefix", type=Path, help="Local wrist.emg")
    data.add_argument("--recording", type=Path, help="Local Meta _left.hdf5 or _right.hdf5")
    data.add_argument("--mini", type=Path, help="Local uncompressed emg2pose_dataset_mini.tar")
    data.add_argument("--stream", action="store_true", help="Read Meta mini directly, ~647 MB")
    args = parser.parse_args()
    if args.scratch:
        args.scratch = args.scratch.resolve()
    with TemporaryDirectory(dir=args.scratch) as td:
        tmp = Path(td)
        checks = Checks(args)
        try:
            out = dict(commit=SHA, python=platform.python_version(), numpy=np.__version__,
                       diagnostics=checks.diagnostics(tmp), chrome=checks.version)
            print(out, flush=True)
            if args.recording:
                out["recording"] = checks.recording(args.recording.resolve())
                print(out["recording"], flush=True)
            if args.stream or args.mini or args.prefix:
                f = tmp/"wrist.emg"
                if args.mini or args.prefix:
                    with (args.mini or args.prefix).open("rb") as src:
                        f.write_bytes(src.read(PREFIX))
                else:
                    f.write_bytes(fetch(0, PREFIX))
                out["first_window"] = checks.prefix(f)
                print(out["first_window"], flush=True)
            if args.stream or args.mini:
                out["mini"] = checks.mini(tmp, args.mini)
                print(out["mini"]["totals"], flush=True)
            if args.out:
                args.out.write_text(json.dumps(out, indent=2, allow_nan=False) + "\n")
        finally:
            checks.close()


if __name__ == "__main__":
    main()

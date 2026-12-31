"""Refit AlgoDig Fisher on MSWC zh-CN. Every file is written outside the checkout.

Run with CPython 3.11 and requirements.txt. Use of the MLCommons mirrors
requires agreeing not to attempt to identify speakers. Pass --download to
retrieve missing files after reviewing that condition.
"""
from __future__ import annotations

import argparse
import ast
import csv
import datetime
import gc
import hashlib
import io
import json
import os
import platform
import shutil
import sys
import tarfile
import time
import urllib.request
from importlib.metadata import version
from pathlib import Path
from statistics import fmean

for name in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "VECLIB_MAXIMUM_THREADS"):
    os.environ[name] = "1"
sys.dont_write_bytecode = True

import numpy as np
import soundfile as sf
from scipy.io import wavfile
from threadpoolctl import threadpool_limits

HERE = Path(__file__).resolve().parent
DEMO = HERE.parents[1] / "docs/lab/algodig"
LOCK = json.loads((HERE / "sources.json").read_text())
TAG = "zh-CN"
EXAMPLES = [56, 450, 5, 1, 2, 16, 35, 3, 14, 22, 19, 11, 17]


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def put(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")


def rows(path):
    with path.open(newline="", encoding="utf-8-sig") as fp:
        return list(csv.DictReader(fp))


def obtain(file, digest, urls, allow):
    if not file.exists():
        if not allow:
            raise FileNotFoundError(f"{file} missing. Read the download conditions in README.md.")
        file.parent.mkdir(exist_ok=True, parents=True)
        part = file.with_suffix(".part")
        for url in urls:
            try:
                with urllib.request.urlopen(url, timeout=100) as response, part.open("wb") as fp:
                    shutil.copyfileobj(response, fp)
                if sha(part) != digest:
                    raise ValueError("SHA-256 mismatch")
                part.replace(file)
                break
            except (ValueError, OSError) as e:
                print(url, e, file=sys.stderr)
                part.unlink(missing_ok=True)
    if sha(file) != digest:
        raise ValueError(f"SHA-256 mismatch for {file}")


def stage(work, download):
    src = work / "src" / LOCK["base"]
    for key, digest in LOCK["files"].items():
        repo = "nickfast2025/AlgoDig"
        full = LOCK["base"] + key
        urls = [f"https://raw.githubusercontent.com/{repo}/{LOCK['rev']}/{full}",
                f"https://cdn.jsdelivr.net/gh/{repo}@{LOCK['rev']}/{full}"]
        obtain(src / key, digest, urls, download)
        demo_file = DEMO / "upstream" / (Path(key).name + ".txt")
        if demo_file.exists():
            assert sha(demo_file) == digest
    meta = json.loads((src / "checksums/mswc.json").read_text(encoding="utf-8"))[TAG]
    for kind in ("splits", "audio"):
        key = f"{kind}/{TAG}.tar.gz"
        urls = [base + key for base in ("https://storage.googleapis.com/public-datasets-mswc/",
                                        "https://mswc.mlcommons-storage.org/",
                                        "https://mlc-datasets.oss-cn-guangzhou.aliyuncs.com/")]
        obtain(work / "data" / key, meta[kind + "_sha256"], urls, download)
    return src, meta


def fisher_entry(src):
    # Only the untouched Fisher entry and its timer. No GRU or PyTorch.
    from fisher_diagnostic import local, learn, matrices, gram, solve
    path = src / "many/train_many.py"
    tree = ast.parse(path.read_text(encoding="utf-8"))
    tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in {"fisher", "utc"}]
    assert len(tree.body) == 2
    env = {**globals(), **locals()}
    exec(compile(tree, str(path), "exec"), env)
    return env["fisher"]


def compare(src, train_keys, test_keys, choices, vocab):
    truth = np.array([int(a["label"]) for a in test_keys])
    groups = np.array([a["group"] for a in test_keys])
    train_groups = {a["group"] for a in train_keys}
    assert not set(groups).intersection(train_groups)
    assert not {a["source"] for a in test_keys}.intersection({a["source"] for a in train_keys})
    wrong = {k: np.array(v) != truth for k, v in choices.items()}
    g, t = wrong["fisher_global"], wrong["fisher_time"]
    result = dict(train_n=len(train_keys), train_people=len(train_groups), n=len(test_keys),
                  people=len(set(groups)), wrong_before=int(g.sum()), wrong_after=int(t.sum()),
                  fixed=int((g & ~t).sum()), broken=int((~g & t).sum()))
    totals = next(r for r in rows(src / "stats/languages.csv") if r["language"] == TAG)
    ref = rows(src / "stats/chinese_words.csv")
    result["publishedCountsMatch"] = all(int(totals[k]) == v for k, v in result.items())
    result["wordCountsMatch"] = len(ref) == 10 and all(
        r["word"] == vocab[i] and int(r["clips"]) == int((truth == i).sum())
        and all(int(r["errors_" + k]) == int(wrong[k][truth == i].sum())
                for k in ("fisher_global", "fisher_time")) for i, r in enumerate(ref))
    # The release replaces anonymous groups with table-local numeric keys.
    # Compare the multiset of triples, with no cross-table identification.
    sets = [groups == s for s in sorted(set(groups))]
    measured = [(int(i.sum()), 3 * int((~g[i]).sum()), 3 * int((~t[i]).sum())) for i in sets]
    reference = [tuple(int(r[k]) for k in ("n", "whole3", "regional3"))
                 for r in rows(src / "stats/speaker_counts.csv") if r["language"] == TAG]
    result["speakerCountsMultisetMatch"] = sorted(reference) == sorted(measured)
    rates = {}
    for k, e in wrong.items():
        rates[k + "_accuracy"] = float(np.mean(~e))
        rates[k + "_word"] = fmean(np.mean(~e[truth == i]) for i in range(10))
        rates[k + "_speaker"] = fmean(np.mean(~e[i]) for i in sets)
    result["rates"] = rates
    result["maxRateError"] = max(abs(rates[k] - float(totals[k])) for k in rates)
    return result


def train(work, src, meta):
    sys.path[:0] = list(map(str, [src / "many", src / "checks", src]))
    import inventory, sound_input, check_pool
    data, out = work / "data", work / "results"
    cache, prepared = data / "cache" / TAG, data / "prepared" / TAG
    (data / "metadata").mkdir(exist_ok=True)
    inv = inventory.plan(data / "splits" / (TAG + ".tar.gz"), TAG)[0]
    put(data / "metadata" / (TAG + ".json"), inv)
    sound_input.run(data, out, [TAG])
    info = inventory.get(out / "inventory" / (TAG + ".json"))
    vocab = info["vocabulary"]
    assert info["eligible"] and vocab == meta["vocabulary"]
    match = {k: sha(prepared / k) == v for k, v in meta["arrays"].items()}
    assert all(v for k, v in match.items() if not k.endswith("/cep.npy"))

    def load(k):
        return np.load(prepared / (k + ".npy"), allow_pickle=False)

    y, x, z = map(load, ("train/labels", "train/cep", "test/cep"))
    tr, ids = map(load, ("train/ids", "test/ids"))
    assert len(tr) == len(x) == len(y) == info["final"]["train_n"] == 2109
    assert len(ids) == len(z) == info["final"]["test_n"] == 530
    assert x.shape[1:] == z.shape[1:] == (28, 10) and set(y) == set(range(10))
    assert len(set(tr) | set(ids)) == len(y) + len(ids) and list(ids) == sorted(ids) and list(tr) == sorted(tr)
    cache.mkdir(parents=True, exist_ok=True)
    pred = out / "pred" / (TAG + ".csv")
    pred.parent.mkdir(exist_ok=True)
    choices, models = fisher_entry(src)(x, y, z, cache, TAG)
    with pred.open("w", newline="", encoding="utf-8") as fp:
        w = csv.writer(fp)
        w.writerow(["id", *choices])
        w.writerows(zip(ids, *choices.values()))
    check_pool.verify(data, out)
    train_keys = rows(prepared / "keys/train.csv")
    answers = rows(prepared / "keys/test.csv")
    assert [a["id"] for a in answers] == list(ids)
    proof = compare(src, train_keys, answers, choices, vocab)
    proof.update(sha256=sha(pred), fits=models, arrays=info["arrays"], matchesPublishedArrays=match,
                 audio=meta["audio_sha256"], splits=meta["splits_sha256"], formats=info["formats"],
                 interpreter=sys.version.split()[0], platform=platform.system() + " " + platform.machine(),
                 versions={k: version(k) for k in ("numpy", "scipy", "scikit-learn", "threadpoolctl", "soundfile")},
                 libsndfile=sf.__libsndfile_version__, compactAgreement=[530, 530])
    put(out / "native.json", proof)
    return answers, choices, vocab, proof


def capture(mono, rate, bridge, private, name):
    """Read uninstrumented Python frames on return. No browser values involved."""
    checkpoints = {}
    lengths = {}

    def profile(frame, event, value):
        if event != "return":
            return
        code = frame.f_code
        if code is bridge.program["describe"].__code__:
            checkpoints["normal"] = frame.f_locals["x"]
            checkpoints["cepstra"] = value
        elif code is bridge.program["contributions"].__code__:
            checkpoints["posterior"] = frame.f_locals["post"]
            checkpoints["contributions"] = value
        elif code is bridge.program["infer"].__code__:
            for label, key in (("resample", "y"), ("deltas", "raw"), ("standard", "f"),
                               ("whole", "whole"), ("regional", "regional")):
                checkpoints[label] = frame.f_locals[key]

    sys.setprofile(profile)
    try:
        result = bridge.program["infer"](mono, rate, bridge.params)
    finally:
        sys.setprofile(None)
    assert len(checkpoints) == 9
    with (private / f"{name}.bin").open("wb") as fp:
        for key, array in checkpoints.items():
            lengths[key] = int(array.size)
            fp.write(np.asarray(array, dtype="<f8").tobytes())
    return result, lengths


def local_wavs(private, mono, bridge):
    from scipy.signal import resample_poly
    import math, wave
    result = []
    for rate, bits, channels in ((8000, 16, 1), (16000, 16, 1), (44100, 24, 2), (48000, 32, 2)):
        g = math.gcd(rate, 48000)
        values = resample_poly(mono, rate // g, 48000 // g)
        if channels == 2:
            values = np.column_stack((values, values * .50))
        factor = 1 << (bits - 1)
        pcm = np.rint(values * factor).clip(-factor, factor-1).astype("<i4")
        name = str(rate)
        file = private / (name + ".wav")
        with wave.open(str(file), "wb") as wav:
            wav.setparams((channels, bits // 8, rate, 0, "NONE", "NONE"))
            wav.writeframes(pcm.view("u1").reshape(-1, 4)[:, :bits//8].tobytes())
        samples, sr = sf.read(file, always_2d=True, dtype="float64")
        (a, b, t, s), sizes = capture(samples.mean(1), sr, bridge, private, name)
        result.append(dict(id=rate, a=a.tolist(), b=b.tolist(), pick=[t, s], sha=sha(file), sizes=sizes))
    put(private / "custom.json", result)


def render_inputs(work, answers, choices, vocab, proof):
    # The browser never receives a test label inside its model worker.
    # Keep all 530 WAVs in the external scratch folder. Only 13 are selected
    # for the optional gallery export.
    sys.path.insert(0, str(DEMO))
    import bridge
    from features import describe
    from scipy.signal import resample_poly

    private = work / "validation"
    release = work / "export"
    private.mkdir(exist_ok=True)
    release.mkdir(exist_ok=True)
    own = work / "data" / "cache" / TAG / "fisher.npz"
    shutil.copyfile(own, release / "fisher.npz")
    bridge.load(DEMO, False)
    predict = bridge.program["infer"]
    refit = bridge.program["load_weights"](own)
    index = {v["id"]: i for i, v in enumerate(answers)}
    entries = [None] * len(answers)
    samples = {}
    agreed = [0, 0]
    normal = ("fisher_global", "fisher_time")
    with tarfile.open(work / "data/audio/zh-CN.tar.gz", "r|gz") as archive:
        for item in archive:
            if not item.isfile():
                continue
            buf = archive.extractfile(item).read()
            h = hashlib.sha256(buf).hexdigest()
            if h not in index:
                continue
            i = index[h]
            if entries[i] is not None:
                continue
            audio, rate = sf.read(io.BytesIO(buf), always_2d=True, dtype="float64")
            assert rate == 48000 and audio.shape[1] == 1
            mono = audio[:, 0]
            # Opus is decoded by the same libsndfile as in the training recipe.
            # The WAV export is lossless with respect to these decoded values.
            f32 = mono.astype("<f4")
            assert np.array_equal(f32, mono)
            wav = private / (str(i + 1) + ".wav")
            wavfile.write(wav, rate, f32)
            sr, checked = wavfile.read(wav)
            assert sr == rate and np.array_equal(checked, mono)
            feat = describe(resample_poly(mono * 32768, 1, 6))[:, :10]
            assert hashlib.sha256(feat.astype("<f4").tobytes()).hexdigest() == answers[i]["cep"]
            a, b, j, k = predict(mono, rate, refit)
            assert [j, k] == [choices[m][i] for m in normal]
            # Also test the exact published gallery weights on other machines.
            (u, v, t, s), sizes = capture(mono, rate, bridge, private, i + 1)
            if i + 1 == 56:
                local_wavs(private, mono, bridge)
            agreed[0] += int(t == j)
            agreed[1] += int(s == k)
            label = int(answers[i]["label"])
            entries[i] = dict(id=i+1, a=u.tolist(), b=v.tolist(), pick=[t, s], label=label, sha=sha(wav), sizes=sizes)
            if i + 1 in EXAMPLES:
                role = ("both" if t == label else "fixed") if s == label else ("broken" if t == label else "miss")
                ar, br, jr, kr = predict(mono, rate, bridge.params, reverse=True)
                assert np.max(abs(u - ar)) < 1e-12
                entries[i]["reverse"] = dict(a=ar.tolist(), b=br.tolist(), pick=[jr, kr])
                samples[i+1] = dict(id=i+1, label=label, role=role, sha=sha(wav), source=h)
                shutil.copyfile(wav, release / wav.name)
    assert all(entries) and len(samples) == len(EXAMPLES)
    put(private / "expected.json", entries)
    put(release / "clips.json", {"words": vocab, "clips": [samples[i] for i in EXAMPLES]})
    proof.update(galleryWeightHash=sha(DEMO / "fisher.npz"), galleryVersusRefit=agreed,
                 rowMajorHashes={k: hashlib.sha256(v.tobytes()).hexdigest() for k, v in bridge.params.items()},
                 waveformAndCepstraChecked=len(entries))
    put(work / "results/native.json", proof)
    print(json.dumps(proof, indent=2))


def main():
    if not __debug__:
        raise RuntimeError("Keep validation assertions enabled")
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("work", type=Path, help="An independent working folder outside the checkout")
    p.add_argument("--download", action="store_true", help="Get source and Chinese corpus from public mirrors")
    args = p.parse_args()
    work = args.work.resolve()
    if HERE.parents[1] in (work, *work.parents):
        raise ValueError("Choose a work directory outside the repository.")
    src, meta = stage(work, args.download)
    with threadpool_limits(1):
        answers, choices, vocab, proof = train(work, src, meta)
        render_inputs(work, answers, choices, vocab, proof)


if __name__ == "__main__":
    main()

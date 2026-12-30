"""Freeze the four v1.1.0 proof ledgers. Run from a checkout of the pinned release."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "docs" / "lab" / "loopback"
COMMIT = "e61c144dabfe36b26b4c840a96a801c1f357a0b1"
TASKS = {
    "lander": "sensor_fusion_lander",
    "corridor": "quantized_corridor",
    "navigation": "sticky_navigation",
    "rail": "regime_stabilizer",
}
# The audit imports the sandbox types. Native compilation uses its subprocesses.
MODULES = ("core", "tasks", "complex_tasks", "audit", "sandbox")


def modes(short):
    if short == "lander":
        return ("anchor", "first", "static", "dynamic")
    return ("anchor", "static", "dynamic", "candidate")


def temporary(hl, task, ledger, mode):
    """Rebuild the stage-1 prefix or the exact stage-2 pre-audit proposal.

    The original ledger keeps its original outcomes. The harness treats
    the proposal as active only while evaluating it. Preserve that temporary
    candidate_0001 identity here so its export cannot be mistaken for a win.
    """
    from loopback_hl.harness import _compute_descriptor

    first, second = ledger.records
    result = hl.DeltaLedger(ledger.anchor, ledger.config)
    result.append(first)
    if mode == "first":
        return result
    assert mode == "candidate" and second.status == hl.DeltaStatus.REJECTED_AUDIT
    proposal = task.default_candidate_proposals("loopback_demo")[1]
    assert second.source_code == proposal.source_code
    gated = hl.POLAGate().validate_and_probe(
        proposal, task.contract, task.sample_probe_observations(0, 8))
    assert gated.passed and gated.sha256 == second.sha256
    desc = _compute_descriptor(gated.probe_outputs, gated, task.contract.descriptor_dim)
    result.append(
        source_code=second.source_code, fn_name=second.fn_name, sha256=second.sha256,
        delta_id="candidate_0001", step=1, descriptor=desc, ast_nodes=gated.ast_nodes,
        cyclomatic_complexity=max(1, gated.cyclomatic_complexity),
        created_at_utc="2026-01-01T00:00:00+00:00",
        rationale=second.rationale, metadata=second.metadata,
    )
    return result


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def prepare(path, dest, freeze):
    inputs = json.loads((HERE / "upstream.json").read_text())
    for rel, signature in inputs.items():
        if digest(path / rel) != signature:
            raise ValueError(f"Different release file: {rel}")
    sys.path.insert(0, str(path))
    import loopback_hl as hl

    assert Path(hl.__file__).resolve().parent == path / "loopback_hl"
    assert hl.__version__ == "1.1.0"
    proof = json.loads((path / "benchmarks/results/v11_multitarget_proof.json").read_text())
    root = dest / "docs/lab/loopback"
    lineage = dest / "tools/loopback/ledgers"
    root.mkdir(parents=True, exist_ok=True)
    lineage.mkdir(parents=True, exist_ok=True)
    files = [f"loopback_hl/{name}.py" for name in MODULES]
    for rel in [*files, "LICENSE", "NOTICE"]:
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path / rel, root / rel)
    manifest = dict(commit=COMMIT, files={}, tasks={})
    for short, name in TASKS.items():
        task = hl.get_complex_task(name) if short == "lander" else hl.get_task(name)
        if freeze:
            payload = (HERE / "ledgers" / (short + ".json")).read_bytes()
            ledger = hl.DeltaLedger.from_dict(json.loads(payload))
            assert ledger.anchor == task.default_anchor()
            (lineage / (short + ".json")).write_bytes(payload)
        else:
            # benchmarks/verify_v11_proof.py, _build_ledger, two proposals.
            harness = hl.CAISHarness(task)
            seq = hl.SequenceBuilder(task.default_candidate_proposals("loopback_demo"))
            result = harness.run(seq, steps=2)
            print(short, [o.status.value for o in result.outcomes], result.final_audit.robustness_score)
            ledger = harness.ledger
            ledger.save(lineage / (short + ".json"))
        assert ledger.verify_integrity(strict=True)
        active = ledger.active_weighted_deltas()
        assert len(active) == proof["tasks"][name]["accepted_deltas"]
        task_data = {
            "name": name,
            "outcomes": [rec.status.value for rec in ledger.records],
            "programs": {},
        }
        manifest["tasks"][short] = task_data
        for mode in modes(short):
            source = hl.DeltaLedger(task.default_anchor()) if mode == "anchor" else ledger
            if mode in ("first", "candidate"):
                source = temporary(hl, task, ledger, mode)
            rel = "programs/" + short + "_" + mode + ".py"
            target = root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            artifact = hl.compile_policy(source.anchor, source, target="python",
                                         output_path=target, dynamic_routing=mode == "dynamic")
            assert digest(target) == artifact.sha256
            if freeze:
                assert digest(WEB / rel) == digest(target)
            assert hl.verify_compiled_file(target, target="python")
            files.append(rel)
            task_data["programs"][mode] = rel
            print(f"  {mode} {target.stat().st_size} B · {artifact.weights} · self-test passed")
    manifest["files"] = {rel: digest(root / rel) for rel in files}
    (root / "release.js").write_text(
        "// Generated by tools/loopback/prepare.py from v1.1.0\n"
        + "export const release=" + json.dumps(manifest, indent=2) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream", type=Path, help="loopback-hl " + COMMIT)
    parser.add_argument("--dest", type=Path, required=True, help="new directory for generated files")
    parser.add_argument("--frozen-ledgers", action="store_true",
                        help="rebuild exact programs from the checked-in ledgers")
    args = parser.parse_args()
    args.dest.mkdir(parents=True, exist_ok=False)
    prepare(args.upstream.resolve(), args.dest.resolve(), args.frozen_ledgers)

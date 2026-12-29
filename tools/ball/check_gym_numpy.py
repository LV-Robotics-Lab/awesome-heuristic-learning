"""Compare the browser's commands with the original Python for matched states."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import types

import numpy as np


HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / "docs" / "lab"


def checked(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Source mismatch in {path}. See GYM.md for the pinned commits.")
    return data.decode()


def ant_agent(folder):
    script = folder / "heuristic_ant.py"
    content = checked(script, "8a6e200f91d9392e7f752469c3266673dabac1ea3ee7bb50636a2e2ce934514c")
    trials = checked(folder / "heuristic_ant_trials.jsonl",
                     "91183109959a861e0d4b9fe3a8cffa3c63cfe01f6880c9678f03d60b1cdc0c1e")
    trial = json.loads(trials.splitlines()[9])
    assert trial["trial_name"] == "ant_h3_428_v1"
    assert (folder / "ant_envpool.xml").read_bytes() == (LAB / "ant/scene.xml.txt").read_bytes()

    # Execute only this checked script. It imports NumPy and standard modules.
    import sys
    module = types.ModuleType("heuristic_ant")
    module.__file__ = str(script)
    sys.modules[module.__name__] = module
    exec(compile(content, str(script), "exec"), vars(module))

    # Disable adaptations added after this trial in the current Python defaults.
    settings = dict(
        pitch_gain=0, pitch_rate_gain=0, roll_gain=0, roll_rate_gain=0,
        dphi_speed_gain=0, dphi_min=0, dphi_max=1, stance_duty=.5,
        stance_duty_speed_gain=0, stance_duty_min=.5, stance_duty_max=.5,
        hip_stance_scale=1, hip_swing_scale=1, ankle_stance_scale=1,
        ankle_swing_scale=1,
    )
    settings.update(trial["params"])
    return module.RhythmicAntAgent(module.AntPolicyConfig(**settings))


def pendulum_agent(folder):
    xml = folder / "third_party/mujoco_gym_xml_patches/inverted_double_pendulum_envpool.xml"
    assert xml.read_bytes() == (LAB / "envpool/scene.xml.txt").read_bytes()
    script = folder / "envpool/mujoco/gym/heuristic.py"
    content = checked(script, "bb5142081a8d59d766355d36c07f97336d39e6b452b141e9fa7f43c8ea235f03")
    # Load the original class without EnvPool's native extension or score keeper.
    tree = ast.parse(content)
    tree.body = [n for n in tree.body if isinstance(n, ast.ClassDef)
                 and n.name == "InvertedDoublePendulum"]
    scope = {"np": np, "_Survival": object}
    exec(compile(tree, str(script), "exec"), scope)
    return scope["InvertedDoublePendulum"]()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("learning_beyond_gradients", type=Path)
    parser.add_argument("envpool", type=Path)
    args = parser.parse_args()
    ant = ant_agent(args.learning_beyond_gradients / "mujoco/ant")
    cart = pendulum_agent(args.envpool)
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "gym.json"
        subprocess.run(["node", HERE / "check_gym.mjs", path], check=True)
        trials = json.loads(path.read_text())
    for trial in trials:
        errors = []
        ant.reset()
        for i, row in enumerate(trial["trace"]):
            q, v = np.array(row["q"]), np.array(row["v"])
            if trial["name"] == "ant":
                cmd = ant.act(np.r_[q[2:], v])
            else:
                obs = np.r_[q[0], np.sin(q[1:]), np.cos(q[1:]), np.clip(v, -10, 10)]
                cmd = cart(obs[None, :], i)[0]
            errors.extend(abs(cmd - np.array(row["u"])))
        print(trial["name"], trial["kicks"], len(errors), "commands, max error", max(errors))
        assert max(errors) < 1e-12


if __name__ == "__main__":
    main()

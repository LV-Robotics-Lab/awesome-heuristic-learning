"""Pin the public tracker, then lift its two local C functions for Apple Clang and WASI."""
import hashlib
import json
from pathlib import Path
import re


def check_sources(code, visual=False):
    for name, digest in json.loads(Path(__file__).with_name("sources.json").read_text()).items():
        if not visual and name.lower().endswith(".stl"):
            continue
        path = code / name
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('Unexpected T2 file ' + name)


def lift(text):
    fields = {
        "align_yaw": ("Sample *s", "s"),
        "run": ("int *trial, int winner, int *direct, int *kept, mjModel *m, mjData *d, "
                "double *prior, double *torque, double *saved, double targets[][31], "
                "const double drives[3][31], double *pred, double *v, double *imu_v, Sample *s",
                "&trial, winner, &direct, &kept, m, d, prior, torque, saved, targets, drives, pred, v, imu_v, s"),
    }
    helpers = []
    for name, (types, args) in fields.items():
        match, = re.finditer(r"^([ \t]+)(double|void) " + name + r"\(([^)]*)\) \{", text, re.M)
        end = text.index("\n" + match[1] + "}", match.end()) + len(match[1]) + 2
        body = text[match.end():end]
        if name == "run":
            body = re.sub(r"\b(trial|direct|kept)\b", r"(*\1)", body)
        helpers.append(f"static inline {match[2]} local_{name}({types}, {match[3]}) {{" + body + "\n")
        text = text[:match.start()] + text[end:]
        text = re.sub(r"\b" + name + r"\(", "local_" + name + "(" + args + ", ", text)
    assert text.count("int f(") == 1
    return text.replace("int f(", "\n".join(helpers) + "\nint f(")


def adapt(text, stem, timed=False):
    if stem == "estimator":
        text = lift(text)
    elif not timed:
        text, count = re.subn(r"double cpu\(void\) \{[^}]+\}", "double cpu(void) { return 0; }", text)
        assert count == 1
    directives = {
        "no-associative-math": "reassociate(off)",
        "fp-contract=off": "contract(off)",
        "no-fast-math": "reassociate(off) contract(off)",
    }
    text = re.sub(r'__attribute__\(\(optimize\("([^"]+)"\)\)\)\s*([^{]+\{)',
                  lambda m: m[2] + "\n#pragma clang fp " + directives[m[1]], text)
    assert "optimize(" not in text
    return text

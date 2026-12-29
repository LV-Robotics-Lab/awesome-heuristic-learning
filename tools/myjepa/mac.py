"""Run the upstream RGB tests on macOS, where MuJoCo cannot open /proc/self/fd."""
import os
from pathlib import Path
import runpy
import sys
import tempfile

import mujoco as mj


def install_adapter():
    save = mj.mj_saveLastXML

    def save_xml(path, model, *args, **kwargs):
        if not path.startswith("/proc/self/fd/"):
            return save(path, model, *args, **kwargs)
        fd = int(path.rsplit("/", 1)[1])
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / "rig.xml"
            save(str(file), model, *args, **kwargs)
            with os.fdopen(os.dup(fd), "wb") as target:
                target.write(file.read_bytes())
            os.lseek(fd, 0, os.SEEK_SET)

    def memfd(label):
        with tempfile.TemporaryFile() as temp:
            return os.dup(temp.fileno())

    if not hasattr(os, "memfd_create"):
        os.memfd_create = memfd
        mj.mj_saveLastXML = save_xml


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("rgb.check", "rgb.evaluate"):
        raise SystemExit("In the project root, use mac.py rgb.check or mac.py rgb.evaluate ...")
    sys.path.insert(0, os.getcwd())
    install_adapter()
    sys.argv = sys.argv[1:]
    runpy.run_module(sys.argv[0], run_name="__main__", alter_sys=True)

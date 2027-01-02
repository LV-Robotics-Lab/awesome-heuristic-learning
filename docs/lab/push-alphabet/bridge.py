"""Runtime adapter for ehehee/push-alphabet CPU Preview, Apache-2.0."""
import concurrent.futures
import json
import os
import sys
import types
from pathlib import Path

class _Serial:
    """Preserve order and return Future objects on a single-threaded worker."""
    def __init__(self, max_workers=1, **opts):
        self._max_workers = max_workers

    def submit(self, fn, *args, **kwargs):
        f = concurrent.futures.Future()
        try:
            f.set_result(fn(*args, **kwargs))
        except Exception as exc:
            f.set_exception(exc)
        return f

    def map(self, fn, *args, **opts):
        return map(fn, *args)

    def shutdown(self, *args, **kwargs):
        pass

def prepare(root):
    os.environ["PUSHX_ROLLOUT_THREADS"] = "1"
    concurrent.futures.ThreadPoolExecutor = _Serial
    sys.path.insert(0, str(root))
    from push_alphabet import CELL, words
    rec = types.ModuleType("ur5_bimanual_records_words")
    rec.__file__ = str(CELL / "records.py")
    rec.LetterSet = object
    # Only import CPU layout and sampling. Exclude RoboSimStudio registration,
    # camera calibration transforms, materials and video/task exporters.
    ranges = [(17,24),(39,66),(70,85),(103,103),(106,106),(111,111),(303,305),
              (315,315),(324,324),(328,328),(359,361),(365,368),(371,386),(393,394),
              (771,878),(927,959)]
    lines = Path(rec.__file__).read_text().splitlines()
    subset = "\n".join(line if any(lo<=n<=hi for lo,hi in ranges) else ""
                       for n,line in enumerate(lines,1))
    exec(compile(subset,rec.__file__,"exec"), rec.__dict__)
    words._REC = rec
    gap = sys.modules["gap"] = types.ModuleType("gap")
    gap.NodeContext = object  # Type annotation. CPU Preview supplies PreviewCtx.
    from push_alphabet import preview
    return preview

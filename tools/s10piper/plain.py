"""Independent check in a dedicated browser page, after the interactive runs.
Load the unmodified Python modules. The observer only reads completed steps.
"""
import importlib
import sys

if stream is not None:
    stream.close()
for name in list(sys.modules):
    if name.split(".")[0] in ("s10", "train"):
        del sys.modules[name]
original = importlib.import_module("train.rollout")
get_initial = importlib.import_module("train.search").initial

class Probe(original.World):
    def step(self):
        super().step()
        dump[self.k-1,:] = self.d.raw[:88]

original.World=Probe
def baseline(lesson,variant,short):
    global dump
    original.LESSONS["descent"]["seconds"]=8 if short else 10
    original.World.__init__.__globals__["build"].cache_clear()
    dump = np.empty((3000,88))
    params=get_initial() if variant=="initial" else original.read("configs/policy.json")
    row = original.run(params, lesson)
    row["loss"]=original.loss(row)
    return json.dumps(row,allow_nan=False)

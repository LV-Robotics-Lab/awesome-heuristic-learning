"""Export both sets of original decisions for offline comparison only."""
from pathlib import Path
import sys
import numpy as np

build=Path(sys.argv[1])/'build'
for name,count in [('pro',217),('elite',393)]:
    with np.load(build/(name+'_actions.npz')) as archive:
        plans=np.column_stack([archive['initial'],archive['final']])
        assert plans.shape==(count,136)
        plans.astype('<f8').tofile(build/(name+'_flat.bin'))

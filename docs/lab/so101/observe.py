"""Only the upstream simulation modules and data are installed into this interpreter."""
import sys
import json
sys.path.insert(0, '/so101')
for _blocked in ('rustypot', 'google', 'dotenv', 'serial', 'gso101.real', 'gso101.service', 'gso101.brain', 'gso101.record'):
    sys.modules[_blocked] = None
import cv2
import numpy as np
import scipy
from sim import swap, stack, world
import mujoco

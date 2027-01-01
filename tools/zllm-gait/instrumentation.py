"""Optional read-only call counters. Original source lines remain in source.bin."""
from pathlib import Path
import re

# Omit inline/vector arithmetic and private per-axis electrical helpers.
# Nothing here classifies calls based on a posthoc value.
DEFINITION = re.compile(
    r"^(?:SHOW\(\w+\) )?(?:static\s+)?(?:unsigned\s+|const\s+|struct\s+)?[a-zA-Z_]\w*\s+"
    r"([a-zA-Z_]\w*)\([^{};]*\)\s*\{", re.M
)


def annotate(root, files, plain):
    records = []
    if plain:
        return records
    for name in files:
        path = root / name
        text = path.read_text()

        def add(match):
            symbol = match[1]
            if name.startswith("host/") and symbol not in {
                "controller_init", "start", "coordinates", "measure", "decode", "expose",
                "see", "control", "encode", "dispatch", "imu", "ranger", "pressure",
                "sample_contacts", "point_speed", "measure_contacts", "motor", "integrate",
                "sample", "eye_render",
            }:
                return match[0]
            if name.startswith("electrical/") and not symbol.startswith(("hw_drive_", "hw_foc_update", "hw_pwm_cycle", "hw_controller_sensor_update", "hw_apply_gearbox_and_loss")):
                return match[0]
            records.append([name, symbol, text[:match.start()].count("\n")+1])
            return match[0] + f" Z_TRACE({len(records)});"

        path.write_text('#include "probe.h"\n#line 1\n' + DEFINITION.sub(add, text))
    return records

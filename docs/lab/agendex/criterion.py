"""Shared lift-and-contact rule for the cross-embodiment development experiment."""

LIFT_MM = 100
LIFT_M = LIFT_MM / 1000
SAMPLES = 121
RULE = {
    "height_mm": LIFT_MM,
    "continuous_samples": SAMPLES,
    "hz": 120,
    "contact_required": True,
}


def consecutive(previous, height_m, touch):
    return previous + 1 if touch and height_m >= LIFT_M else 0

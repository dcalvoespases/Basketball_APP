"""Half-court shot zones (ACB's 10 zones) computed from shot coordinates.

Coordinates are millimetres with the hoop at the origin, x towards mid-court (clipped at 0
behind the hoop) and y positive on the right. Calibrated against ACB's own `zoneShots`
(532 of 533 shots agree).
"""
import math
from collections import defaultdict

ZONES = [
    "restricted_area",
    "paint",
    "mid_range_left",
    "mid_range_center",
    "mid_range_right",
    "corner_three_left",
    "corner_three_right",
    "wing_three_left",
    "wing_three_right",
    "top_three",
]


def classify_shot(x: int, y: int, points: int, is_dunk: bool = False) -> str:
    if is_dunk:
        return "restricted_area"
    r = math.hypot(x, y)
    ang = math.degrees(math.atan2(y, x))
    side = "right" if y >= 0 else "left"
    if points == 3:
        if x < 1500 and abs(y) > 6000:
            return f"corner_three_{side}"
        return "top_three" if abs(ang) < 39 else f"wing_three_{side}"
    if r <= 1250:
        return "restricted_area"
    if abs(y) <= 2450 and x <= 4225:
        return "paint"
    return "mid_range_center" if abs(ang) <= 30 else f"mid_range_{side}"


def aggregate_zones(shots: list[dict]) -> list[dict]:
    """Per-zone attempts/made/pct for a list of shot dicts with `zone` and `made`."""
    acc: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for s in shots:
        a = acc[s["zone"]]
        a[0] += 1
        a[1] += 1 if s["made"] else 0
    return [
        {
            "zone": z,
            "attempts": acc[z][0],
            "made": acc[z][1],
            "pct": round(100 * acc[z][1] / acc[z][0], 1) if acc[z][0] else None,
        }
        for z in ZONES
    ]

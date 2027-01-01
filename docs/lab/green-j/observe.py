"""Read the original generator's state without resuming it a second time.

Loaded alongside the shared JEPA bridge in an isolated Python globals dict.
The monitor runs only on code objects belonging to the reviewed submission.
"""


def returned(node, offset, value):
    global pixels, eye, qline, adapted
    frame = sys._getframe(1)
    local = frame.f_locals
    eye = int(local["o"])
    qline = frame.f_lineno
    masks = value[3][:4]
    # 307 swaps two entries before returning from Q. Put these masks back
    # into paint order for the viewer only. The generator gets value unchanged.
    if edit == "307" and local["B"]:
        masks = (masks[2], masks[1], masks[0], masks[3])
    adapted = edit == "306" and local.get("G") is not None
    pixels = np.zeros((240, 320), np.uint8)
    for k, mask in enumerate(masks):
        # Keep separate bits because a pixel can pass multiple thresholds.
        pixels[mask.T] |= 1 << k


def activate(revision):
    global edit
    edit = revision
    q, = [child for child in calls if child.co_name == "Q"]
    monitor.register_callback(tool, monitor.events.PY_RETURN, returned)
    monitor.set_local_events(tool, q, monitor.get_local_events(tool, q) | monitor.events.PY_RETURN)


def view():
    return pixels


def snapshot():
    # At a genuine return from send(), read already computed locals. Some
    # sends have no target, e.g. a return or another camera request.
    info = dict(eye=eye, qline=qline, adapted=adapted,
                counts=[int(np.count_nonzero(pixels & (1 << k))) for k in range(4)])
    if program.gi_frame is None:
        return json.dumps(info)
    frame = program.gi_frame
    local = frame.f_locals
    info["policyLine"] = frame.f_lineno
    # Only attach a proposed center to an actual letter approach or grasp.
    # After a pass the generator may instead yield parking commands.
    active = {"yq": (32, 37), "301": (51, 58), "302": (36, 42),
              "303": (33, 39), "304": (34, 49), "305": (34, 39),
              "306": (67, 73), "307": (37, 42), "308": (42, 63)}
    if frame.f_lineno not in active[edit]:
        return json.dumps(info)
    c = local.get("c")
    if c not in (0, 1, 2, 3):
        return json.dumps(info)
    c = int(c)
    info.update(c=c, arm=int(local["r"]))
    n = local.get("n")
    if np.isscalar(n) and np.isfinite(n):
        info["center"] = [float(n.real), float(n.imag)]
    if edit == "301" and "I" in local:
        info["mapping"] = list(map(int, local["I"]))
        info["adapted"] = not bool(local["H"])
        if 41 in lines:
            # M indexes regions first, letter templates second.
            info["cost"] = local["M"].T.tolist()
    elif edit == "306" and "C" in local:
        info["mapping"] = list(map(int, local["C"]))
        info["adapted"] = local["G"] is not None
        if 56 in lines:
            info["cost"] = local["D"].tolist()
    elif edit == "303" and "K" in local:
        info["mapping"] = list(local["K"])
    elif edit in {"302", "305", "307"} and local.get("B") is not None:
        info["mapping"] = [2, 1, 0, 3] if local["B"] else [0, 1, 2, 3]
    elif edit in {"304", "308"}:
        if edit == "308":
            info["adapted"] = bool(local.get("G", False))
        if edit == "308" and 62 in lines:
            info["destination"] = int(local["q"])
            info["scores"] = [float(x[0]) for x in local["A"]]
        elif edit == "304" and 48 in lines:
            info["destination"] = int(local["C"])
            info["best"] = float(local["M"])
    elif edit == "yq":
        info["mapping"] = [0, 1, 2, 3]
    return json.dumps(info, allow_nan=False)


def release():
    if program is not None:
        program.close()
    for child in calls:
        monitor.set_local_events(tool, child, 0)
    for event in (monitor.events.PY_START, monitor.events.PY_RESUME,
                  monitor.events.LINE, monitor.events.PY_RETURN):
        monitor.register_callback(tool, event, None)
    monitor.free_tool_id(tool)
    calls.clear()

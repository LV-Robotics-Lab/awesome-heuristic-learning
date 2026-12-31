"""Use the page's own verified runtime and live program. No prerecorded commands."""
import struct


def run_episode(case, samples, trace=False):
    fixture = list(struct.iter_unpack("<6HB4d", samples))
    assert len(fixture) == case["steps"] and sha256(samples).hexdigest() == case["sha"]
    g = arena(case["seed"])
    name = case["name"]
    if trace:
        lane = Player(name, case["seed"])
        g = lane.game
        reference = raw(name)
        paused = set()
    else:
        decide = raw(name)
    assert case["fingerprint"] == CASES[case["seed"]][1]
    result = {"stepMismatch":0, "pixelMismatch":0, "sameInputMismatch":0, "stateMax":0.0,
              "firstPixel":None, "firstAction":None, "cloneFrames":0}
    path = sha256()
    inputs = sha256()
    outputs = sha256()
    while g.status == "playing":
        k = g.steps
        if trace:
            frame = g.image()
            previous = reference(frame)
            lane.begin()
            while not lane.committed:
                paused.add(lane.next()["phase"])
            action, why = lane.answer
            assert (action, why) == tuple(previous) and lane.frame == frame
        else:
            frame = g.image()
            action, why = decide(frame)
            g.step(action)
        add_hash(path, frame, (action, why))
        inputs.update(frame)
        outputs.update(bytes([action]))
        if k < len(fixture):
            native = fixture[k]
            if native[:6] != tuple(positions(frame)):
                if result["firstPixel"] is None:
                    result["firstPixel"] = k
                result["pixelMismatch"] += 1
            if action != native[6]:
                if result["firstAction"] is None:
                    result["firstAction"] = k
                result["stepMismatch"] += 1
            state_diff = max(abs(x-y) for x,y in zip(state(g), native[7:]))
            result["stateMax"] = max(state_diff, result["stateMax"])
    result.update(resetULP=g.reset_ulp, resetDigest=g.case_id, status=g.status, steps=g.steps, score=g.score, trace=path.hexdigest(), actions=outputs.hexdigest(),
                  frames=inputs.hexdigest(), tested=len(fixture))
    assert g.steps <= 500 and g.status in ("won", "lost")
    # Equal observation streams already provide a complete same-input comparison.
    # Otherwise run a separate fresh plain policy on precisely the native RGB frames.
    if result["frames"] != case["frames"]:
        same = raw(name)
        same_trace, pixels = sha256(), sha256()
        for row in fixture:
            frame = b"".join(BARS[x] for x in row[:6])
            pixels.update(frame)
            answer = same(frame)
            add_hash(same_trace, frame, answer)
            result["sameInputMismatch"] += int(row[6] != answer[0])
        result.update(cloneFrames=len(fixture),sameTrace=same_trace.hexdigest())
        assert pixels.hexdigest() == case["frames"]
    else:
        result.update(sameInputMismatch=result["stepMismatch"], sameTrace=result["trace"])
    if trace:
        assert lane.game.steps == lane.count and "decide" in paused
        result["phases"] = sorted(paused)
    return result


def check(request):
    row = json.loads(request)
    samples = Path("/fixtures").read_bytes()
    return json.dumps(run_episode(row, samples, row["instrumented"]), allow_nan=False, separators=(",", ":"))

"""Observe the reviewed j/ea return values. Keep policy.send and the source intact."""


def record_segmentation(code, offset, result):
    current = sys._getframe(1)
    caller = current.f_back
    assert current.f_code is code and caller.f_code in calls and reply is not None
    at = caller.f_lineno
    head = at in (81, 86, 197)
    local = current.f_locals
    policy = program.gi_frame.f_locals
    target = int(caller.f_locals['k']) if at in (207, 215) else None
    if code.co_name == 'ea':
        # Copy masks here. n() will crop its copy in place on the next line.
        m, channels = result[:2]
        region = namespace['fa'] if head else policy['ha']
        median = np.median(local['G'][namespace['fa']], axis=0)
        stages = [[int(raw.sum()), int((m & raw).sum()), int(final.sum()), int((final & region).sum())]
                  for raw, final in zip(local['c'][:4], channels[:4], strict=True)]
        info = dict(fn='ea', line=47, fg=int(m.sum()), threshold=float(.1*local['G'].max()),
                    route=at, median=median.tolist(), steps=stages)
    else:
        # Masked has no foreground stage. Its task test also checks r > 3.
        assert code.co_name == 'j' and at in (86, 197, 207)
        region = policy['L' if head else 'O0']
        m = np.zeros_like(region)
        channels = [*result, m]
        stages = [[int(raw.sum()), int((raw & region).sum())] for raw in result]
        info = dict(fn='j', line=39, route=at, median=np.median(reply, axis=(0, 1)).tolist(),
                    steps=stages, red=int((local['r'] > 3).sum()) if at == 86 else None)
    info.update(head=head, target=target, counts=[v[-1] for v in info['steps']])
    # Bit 7 holds the selected pre-cleanup color for the wrist diagnostics.
    selected = local['c'][target] if code.co_name == 'ea' and target is not None else m
    # Bits 0..5 carry the exact fg and five channels, bit 6 the applicable crop.
    bits = np.packbits(np.asarray([m, *channels, region, selected]), axis=0, bitorder='little')[0]
    js.gerald_masks(bits, json.dumps(info, allow_nan=False))


_tracked = namespace.get('ea', namespace.get('j')).__code__
monitor.register_callback(tool, monitor.events.PY_RETURN, record_segmentation)
monitor.set_local_events(tool, _tracked, monitor.events.PY_RETURN | monitor.events.PY_START |
                         monitor.events.PY_RESUME | monitor.events.LINE)

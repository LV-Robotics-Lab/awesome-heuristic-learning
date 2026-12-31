"""Line observer for the pinned, unmodified upstream modules.

Python's trace event precedes execution. Collect locals at the next event
in the same frame. A return event provides the actual return value.
"""
import json
import sys
from pathlib import Path

import solve
import transfer

ROOT = Path(solve.__file__).parent
PUZZLE = (ROOT / "puzzle.txt").read_text().strip()
SOURCE = {solve.__file__, transfer.__file__}
NAMES = [("Alice", "Bob", "Claire"), ("Zora", "Niko", "Claire")]


def prompts():
    rows = {}
    for edit in [0, 1]:
        people = NAMES[edit]
        for person, name in enumerate(people):
            q = PUZZLE.replace("At the end, Bob has", "At the end, " + name + " has")
            if edit:
                q = q.replace("Alice", people[0]).replace("Bob", people[1])
            rows[f"swap/{edit}/{person}"] = q
        end = 4 if edit else 3
        rows[f"walk/{edit}"] = (
            "Do you return to the starting point? Take 4 steps. Turn left. "
            "Take 3 steps. Turn left. Take 4 steps. Turn left. "
            f"Take {end} steps."
        )
        token = "<" if edit else "{"
        rows[f"stack/{edit}"] = (
            f"Complete the expression so all parentheses are closed. Input: {token} [ ( ) ] < ("
        )
        color = "red" if edit else "teal"
        rows[f"words/{edit}"] = (
            "Which description has the correct adjective order?\n"
            f"Options:\n(A) {color} tiny suitcase\n(B) tiny {color} suitcase"
        )
        clue = "right of the cat" if edit else "left of the fox"
        rows[f"rank/{edit}"] = (
            "Three badges are arranged in a fixed order: a fox, a cat, and a bird. "
            f"The bird is to the {clue}. The fox is to the left of the cat.\n"
            "Options:\n(A) The fox is first.\n(B) The bird is first.\n(C) The cat is first."
        )
    return rows


INPUTS = prompts()


def describe():
    return json.dumps({"inputs": INPUTS, "python": sys.version.split()[0],
                       "manual": len(solve.MANUAL), "words": len(solve.LEX)})


def selected(key, mode):
    text = INPUTS[key]
    if key.startswith("swap/") and mode == "transfer":
        return transfer.track, (text,)
    if key.startswith("words/") and mode == "manual":
        return solve.answer, (text, solve.MANUAL)
    if mode != "frozen":
        raise ValueError("Bad solver")
    return solve.answer, (text,)


def origin(frame):
    stack = []
    while frame and frame.f_code.co_filename in SOURCE:
        name = frame.f_code.co_name
        if name not in ("<genexpr>", "<listcomp>", "<dictcomp>"):
            stack.append(name)
        frame = frame.f_back
    return " › ".join(reversed(stack))


class Halt(BaseException):
    pass


def xy(z):
    return [int(z.real), int(z.imag)]


class Observer:
    def __init__(self, entry, gate, limit=0):
        self.entry = entry.__code__
        self.gate = gate
        self.limit = limit
        self.last_line = {}
        self.scene = {}
        self.calls = []
        self.count = 0
        self.stop = None

    def emit(self, frame, pos, kind, final=False, **details):
        self.count += 1
        if self.count > 128:
            raise RuntimeError("Unexpected trace length")
        self.scene.update(details)
        event = dict(pos=pos, kind=kind, last=final, owner=origin(frame),
                     calls=self.calls, step=self.count, **self.scene)
        self.calls = []
        if final:
            self.stop = json.dumps(event)
        elif self.gate is not None:
            if self.gate(json.dumps(event)) is False:
                raise Halt()
        elif self.limit and self.count == self.limit:
            self.stop = json.dumps(event)
            raise Halt()

    def __call__(self, frame, event, arg):
        if frame.f_code.co_filename not in SOURCE:
            return None
        name = frame.f_code.co_name
        line = frame.f_lineno
        if event == "call":
            if name not in ("<genexpr>", "<listcomp>", "<dictcomp>"):
                path = origin(frame)
                if self.calls and self.calls[-1]["path"] == path:
                    self.calls[-1]["n"] += 1
                else:
                    self.calls.append({"path": path, "n": 1})
            return self
        if event == "return":
            self.last_line.pop(id(frame), None)
            v = frame.f_locals
            if frame.f_code is self.entry:
                self.emit(frame, line, "result", True, result=arg)
            elif name == "<lambda>" and "k" in v and "who" in v:
                self.emit(frame, line, "option", option=v["k"], match=arg)
            elif name == "inversions":
                totals = [*self.scene.get("totals", []), arg]
                self.emit(frame, line, "order", totals=totals)
            elif name == "compile_fact":
                self.emit(frame, line, "rule", rule=v["s"], variable=v["a"],
                          bound=v.get("b"), slot=v.get("pos"))
            elif name == "extended":
                self.emit(frame, line, "fallback", matched=arg is not None)
            return self
        if event != "line":
            return self
        prev = self.last_line.get(id(frame))
        self.last_line[id(frame)] = line
        v = frame.f_locals
        if name == "answer":
            if prev == 124:
                self.emit(frame, prev, "split", size=len(v["q"]))
            elif prev == 126:
                self.emit(frame, prev, "choices", options=list(v["opts"]))
            elif (prev, line) in ((135, 136), (145, 146), (149, 150),
                                  (149, 151), (151, 152), (163, 164)):
                ok = (prev, line) != (149, 151)
                if prev != 149 or ok or "At the end, " in v["q"]:
                    self.emit(frame, prev, "test", passed=ok)
            elif prev == 136:
                self.emit(frame, prev, "stack", stack=[])
            elif prev == 137 and line == 138:
                self.emit(frame, prev, "token", token=v["c"],
                          index=self.scene.get("index", -1) + 1)
            elif prev in (139, 140):
                self.emit(frame, prev, "push" if prev == 139 else "pop",
                          stack=list(v["stack"]))
            elif prev == 164 and line == 165:
                self.emit(frame, prev, "scores", scores=dict(v["scores"]))
            elif prev == 165:
                self.emit(frame, prev, "tie", tie=line == 166)
        elif name == "swap":
            if prev == 95:
                self.emit(frame, prev, "entries", people=[s.split()[0] for s in v["entries"]])
            elif prev == 96 and line == 97:
                self.emit(frame, prev, "assigned", table=dict(v["state"]))
            elif prev == 97 and line == 98:
                self.emit(frame, prev, "pair", pair=[v["a"], v["b"]])
            elif prev == 98:
                self.emit(frame, prev, "swap", table=dict(v["state"]),
                          swaps=self.scene.get("swaps", 0) + 1)
            elif prev == 99:
                self.emit(frame, prev, "query", who=v["who"], pair=[])
        elif name == "track":
            if prev == 12 and line != 12:
                self.emit(frame, prev, "choices", options=list(v["options"]))
            elif prev == 14:
                self.emit(frame, prev, "clauses", clauses=len(v["clauses"]))
            elif prev == 27 and line != 27:
                self.emit(frame, prev, "assigned", table=dict(v["owners"]), name=v["name"])
            elif prev == 28:
                self.emit(frame, prev, "check", count=len(v["owners"]))
            elif prev == 35:
                self.emit(frame, prev, "pair", pair=list(v["pair"]))
            elif prev == 38:
                self.emit(frame, prev, "swap", table=dict(v["owners"]),
                          swaps=self.scene.get("swaps", 0) + 1)
            elif prev == 39:
                self.emit(frame, prev, "query", who=v["query"][0], pair=[])
        elif name == "navigate":
            if prev in (107, 110, 112, 114):
                history = self.scene.get("path", [])
                if prev in (107, 114):
                    history = [*history, xy(v["point"])]
                self.emit(frame, prev, {107:"start", 110:"words", 112:"turn", 114:"move"}[prev],
                          path=history, heading=xy(v["heading"]), instruction=v.get("s", ""))
        elif name == "rank":
            if prev == 51:
                self.emit(frame, prev, "names", labels=v["names"])
            elif prev == 85 and line == 86:
                self.emit(frame, prev, "try", places=v["p"], valid=None,
                          attempt=self.scene.get("attempt", 0) + 1)
            elif prev == 86 and line in (85, 87):
                self.emit(frame, prev, "testorder", valid=line == 87)
            elif prev == 87 and line == 88:
                self.emit(frame, prev, "narrow", allowed=sorted(v["possible"]))
        elif name == "inversions" and prev == 119 and line == 120:
            group = [*self.scene.get("groups", []), list(v["groups"])]
            tags = [v["lex"].get(w) for w in v["phrase"].split()[:-1]]
            self.emit(frame, prev, "tags", groups=group, tags=tags,
                      word_tags=[*self.scene.get("word_tags", []), tags])
        return self


def trace_one(key, mode, through=0):
    entry, args = selected(key, mode)
    hook = None
    if through < 0:
        import js
        from pyodide.ffi import run_sync
        hook = lambda text: run_sync(js.penGate(text))
    watch = Observer(entry, hook, through)
    before = sys.gettrace()
    try:
        sys.settrace(watch)
        value = entry(*args)
        if watch.stop is None or json.loads(watch.stop)["result"] != value:
            raise RuntimeError("Missing return event")
    except Halt:
        pass
    finally:
        sys.settrace(before)
    return watch.stop

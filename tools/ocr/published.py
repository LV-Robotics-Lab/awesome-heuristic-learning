"""Check four released example rows and recount the 35 published task scores."""
import csv
from decimal import Decimal
from hashlib import sha256
from io import StringIO
import json
import re

# The README's SHA in the release manifest predates its pinned Git blob.
RECORDS = {
    "README.md": (7812, "69415dc3bb6042d8104ac04c4fd5b44a279f937cb03befb95ab16c4bdd3c5e6a"),
    "results/comparison.csv": (4777, "f6cce0eaf5273514bad5cef1e0b4d0c7eb43cc809b8b6fec9923d9218654771f"),
}


def published(directory, result):
    def load(name):
        b = (directory / name.split("/")[-1]).read_bytes()
        if (len(b), sha256(b).hexdigest()) != RECORDS[name]:
            raise ValueError(f"Unexpected published file {name}")
        return b.decode("utf-8-sig")
    source = load("README.md")
    rows = [(json.loads(box), text) for box, text in re.findall(
        r"^(\[\d+, \d+, \d+, \d+\])\s+([^\r\n]+)", source, re.MULTILINE)]
    assert len(rows) == 4
    assert rows == [(item["box"], item["text"]) for item in result]
    data = list(csv.DictReader(StringIO(load("results/comparison.csv"))))
    tasks = [r for r in data if r["Scope"] == "Task"]
    groups = [r for r in data if r["Scope"] == "Benchmark"]
    total, = [r for r in data if r["Scope"] == "Overall"]
    assert len(tasks) == len({r["id"] for r in tasks}) == 35
    assert len(groups) == 3
    key = "OCR Without Neural Nets Primary"
    other = "Tesseract Primary"

    def counts(aggregate, members):
        size = sum(int(r["Samples"]) for r in members)
        assert size == int(aggregate["Samples"])
        wins = sum(Decimal(r[key]) > Decimal(r[other]) for r in members)
        return dict(sampleCount=size, tasks=len(members), wins=wins,
                    primary=aggregate[key], tesseract=aggregate[other])

    totals = counts(total, tasks)
    for column in (key, other):
        assert round(sum(Decimal(row[column]) for row in groups) / len(groups), 2) == Decimal(total[column])
    return dict(exampleMatchedRows=len(rows), exampleCharacters=sum(len(s) for _,s in rows),
                releaseSHA256={k:v[1] for k,v in RECORDS.items()}, publishedOverall=totals,
                publishedGroups={g["Benchmark"]:counts(g,[r for r in tasks if r["Benchmark"] == g["Benchmark"]])
                                 for g in groups})

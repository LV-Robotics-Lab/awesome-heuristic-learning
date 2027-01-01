"""Read only data. Tomanek & Stutts, 2021. DOI 10.17632/sbcf36976g.1, CC BY 4.0.

The packed file keeps 0..300 seconds of TC1..TC6 in each aluminum run.
No file from the Mendeley archive is executed or extracted to disk.
"""
from __future__ import annotations

import csv
import hashlib
import io
import struct
import zipfile
from decimal import Decimal
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
EXTRACT = HERE.parent.parent / "docs/lab/yang-rod/aluminum.bin"
ARCHIVE_HASH = "9226632888404fe792358bc5a33cf2edacbb16e35352a36a6c0c1c4c155e723a"
EXTRACT_HASH = "22561d286ed57a1107b49c892f710f84e90f0ea1ecc45734557a7b26948c3745"
FILES = [f"{temp}al{i}.csv" for temp in (50, 75, 100) for i in (1, 2, 3)]
SHAPE = (9, 1501, 6)


def checked(data: bytes, digest: str) -> bytes:
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Measurement checksum mismatch")
    return data


def read_zip(path: Path) -> bytes:
    blob = checked(path.read_bytes(), ARCHIVE_HASH)
    payload = bytearray()
    with zipfile.ZipFile(io.BytesIO(blob)) as data:
        names = {p.split("/")[-1]: p for p in data.namelist()}
        for name in FILES:
            entry = names[name]
            if data.getinfo(entry).file_size > 300_000:
                raise ValueError("Unexpected size")
            rows = csv.reader(io.StringIO(data.read(entry).decode("utf-8")))
            if next(rows)[:7] != ["Time", "TC1", "TC2", "TC3", "TC4", "TC5", "TC6"]:
                raise ValueError("Missing thermocouple columns")
            for n in range(SHAPE[1]):
                row = next(rows)
                if Decimal(row[0]) != Decimal(n) / 5:
                    raise ValueError("Unexpected observation time")
                for raw in row[1:7]:
                    value = Decimal(raw) * 100
                    if value != int(value):
                        raise ValueError("Sub-centidegree observation")
                    payload.extend(struct.pack("<h", int(value)))
    return checked(bytes(payload), EXTRACT_HASH)


def read_data(archive: Path | None = None) -> np.ndarray:
    content = read_zip(archive) if archive else checked(EXTRACT.read_bytes(), EXTRACT_HASH)
    return np.frombuffer(content, dtype="<i2").reshape(SHAPE).astype(float) / 100.0

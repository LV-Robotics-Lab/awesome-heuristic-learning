"""Build MyoSuite's 3.2.0 CPU configuration from the verified wheel in memory.

Adapted from MyoSuite fullbody_model.py, Apache-2.0, Copyright MyoSuite Authors.
Only the display lighting and floor texture differ. No wheel code is imported.
"""
import io
import json
import zipfile
from xml.etree import ElementTree as ET
from pathlib import PurePosixPath


def configuration(xml, filename, cfg):
    root = ET.fromstring(xml)
    joints = set(cfg["jointTokens"])
    muscles = set(cfg["muscleTokens"])
    sites = cfg["sites"]
    for parent in root.iter():
        if parent.tag == "size":
            parent.attrib.pop("nconmax", None)
            parent.attrib.pop("njmax", None)
            parent.set("memory", str(cfg["memory"]))
        if parent.tag == "option":
            parent.set("timestep", "0.002")
        if parent.tag == "body" and parent.get("name") in sites:
            ET.SubElement(parent, "site", name=sites[parent.get("name")], group="4",
                          type="box", size=".075 .05 .025", rgba="1 0 0 .5", pos="0 0 0")
        for node in list(parent):
            name = node.get("name", "")
            if node.tag == "joint" and name in joints:
                parent.remove(node)
            elif parent.tag == "actuator":
                if name in muscles:
                    parent.remove(node)
                else:
                    node.set("ctrllimited", "true")
                    node.set("ctrlrange", "-1 1")
            elif parent.tag == "tendon" and any(m in name for m in muscles):
                parent.remove(node)
    if filename == "scene/musclemimic_scene.xml":
        world, asset = root.find("worldbody"), root.find("asset")
        for child in list(world):
            if child.get("name") != "floor":
                world.remove(child)
        for child in list(asset):
            if child.tag == "texture" and child.get("type") == "skybox":
                asset.remove(child)
        ET.SubElement(asset, "texture", name="sky", type="skybox", builtin="gradient",
                      rgb1="0 0 0", rgb2="0 0 0", width="100", height="100")
        root.find("visual/rgba").set("haze", "0 0 0 0")
    return ET.tostring(root, encoding="utf-8")


def build(archive, cfg):
    prefix = "musclemimic_models/model/"
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        for info in z.infolist():
            if not info.filename.startswith(prefix) or info.is_dir():
                continue
            name = info.filename[len(prefix):]
            p = PurePosixPath(name)
            if p.is_absolute() or ".." in p.parts or "\\" in name:
                raise ValueError(name)
            if p.suffix.lower() not in (".xml", ".stl", ".obj"):
                continue
            data = z.read(info)
            yield name, configuration(data, name, cfg) if p.suffix == ".xml" else data


def stage():
    from pathlib import Path
    root = Path("/muscle")
    out = []
    for name, data in build(Path("/models.whl").read_bytes(), json.loads(Path("/settings.json").read_text())):
        dest = root / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(data)
        out.append(name)
    return json.dumps(out)

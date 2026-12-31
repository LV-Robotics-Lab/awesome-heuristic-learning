"""MyoSuite 3.2.0 arm recipe applied to the verified myo-sim 0.3.0 wheel.

Adapted from MyoSuite Authors, Apache-2.0, and myo-sim Authors, Apache-2.0.
No wheel code executes. The settings file records the names remaining after
MyoSuite's joint locks and moment-arm pruning, checked against Gym directly.
"""
import copy
import io
import json
import posixpath
import zipfile
from xml.etree import ElementTree as ET
from pathlib import PurePosixPath


def build(archive, cfg):
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        def read(name):
            path = PurePosixPath(name)
            if path.is_absolute() or ".." in path.parts or "\\" in name:
                raise ValueError(name)
            return z.read("myo_sim/models/" + name)

        def load(name):
            r = ET.fromstring(read(name))
            for p in r.iter():
                for ch in list(p):
                    if ch.tag != "include":
                        continue
                    f = posixpath.join(posixpath.dirname(name), ch.get("file"))
                    i = list(p).index(ch)
                    p[i:i+1] = list(load(posixpath.normpath(f)))
            return r

        root = ET.Element("mujoco",model="MuJoCo Model")
        ET.SubElement(root,"compiler",angle="radian",balanceinertia="true")
        default = ET.SubElement(root,"default")
        for name in ["torso/assets/myotorso_assets.xml","head/assets/myohead_simple_assets.xml"]:
            assets = load(name)
            root.append(assets.find("asset"))
            default.extend(assets.find("default"))
        scene = load("scene/myosuite_scene.xml")
        root.extend(x for x in scene if x.tag != "compiler")
        scene.find("statistic").attrib.update(extent="1.5",center="-.17 -.3 1.2")
        world = root.find("worldbody")
        ET.SubElement(world,"site",name="IFtip_target",size=".02 .02 .02",pos="-.2 -.2 1.2",rgba="0 0 1 .3")
        attachment = ET.SubElement(world,"body",name="Full Body",
                                   pos="0.00685025 -0.00150371 0.91886071",
                                   quat="0.99999984 -0.00039816 0.00000016 0.00039816")
        ET.SubElement(attachment,"site",name="torso_root_attach",size=".01")
        attachment.extend(load("torso/assets/myotorso_chain.xml"))
        neck = attachment.find(".//body[@name='cervical_spine']")
        anchor = neck.find("site[@name='arm_attach_r']")
        arm = ET.SubElement(ET.SubElement(neck,"frame",pos=anchor.get("pos")),"body",name="myoarm_r_root",
                            childclass="arm")
        ET.SubElement(arm,"site",name="arm_root_attach_r",size=".01")
        arm.extend(load("arm/assets/myoarm_r_chain.xml"))
        a = load("arm/assets/myoarm_r_assets.xml")
        armdefaults = a.find("default")
        armdefaults.set("class","arm")
        default.append(armdefaults)
        root.extend(a.find(k) for k in ("asset","contact","equality"))
        for parent in attachment.iter("body"):
            for joint in parent.findall("joint"):
                if joint.get("name") not in cfg["joints"]:
                    parent.remove(joint)
        finger = arm.find(".//body[@name='distph2_r']")
        tip = copy.deepcopy(finger.find("site[@name='IFtip_r']"))
        tip.set("name","IFtip")
        finger.append(tip)
        pairs = root.find("contact")
        for i, pair in enumerate(load("contacts/myoarm_contacts.xml").find("contact")):
            first, second = pair.get("geom1"), pair.get("geom2")
            if not first.endswith("_l") and not second.endswith("_l"):
                pair.set("name",f"{first}_{second}_{i}")
                pairs.append(pair)
        for part, tag, keep in [("tendon","tendon","tendons"),("muscle","actuator","muscles")]:
            comp = load(f"arm/assets/myoarm_r_{part}.xml").find(tag)
            selected = ET.SubElement(root,tag)
            for node in comp:
                if node.get("name") in cfg[keep]:
                    if "class" not in node.attrib:
                        node.set("class","arm")
                    selected.append(node)
        yield "arm.xml", ET.tostring(root,encoding="utf-8")
        for name in sorted({e.get("file") for e in root.iter() if e.get("file")}):
            yield name,read(name)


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

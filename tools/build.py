#!/usr/bin/env python3
"""Build a reproducible OpenWrt 24.10 IPK plus an offline sharing bundle."""
import argparse
import gzip
import hashlib
import io
import re
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("out", nargs="?", type=Path, default=ROOT / "dist")
parser.add_argument("--ipk-only", action="store_true", help="Skip the source and ZIP bundle")
args = parser.parse_args()
OUT = args.out
OUT.mkdir(exist_ok=True, parents=True)
NAME = "luci-app-zapret2-profiles"
versions = re.findall(r"^Version: (.*)$", (ROOT / "control/control").read_text(), re.M)
if len(versions) != 1 or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", versions[0]):
    raise ValueError("Expected one MAJOR.MINOR.PATCH version in control/control")
VERSION = versions[0]
PREFIX = f"{NAME}_{VERSION}"
# Explicit allowlist. Never include a developer's router backup, leases or scratch files.
DATA = [
    "etc/config/zapret2_profiles",
    "etc/init.d/zapret2-profiles",
    "usr/libexec/zapret2-profiles/common.sh",
    "usr/libexec/zapret2-profiles/strategy.awk",
    "usr/libexec/zapret2-profiles/worker.sh",
    "usr/libexec/zapret2-profiles/run",
    "usr/libexec/zapret2-profiles/status",
    f"usr/share/luci/menu.d/{NAME}.json",
    f"usr/share/rpcd/acl.d/{NAME}.json",
    "www/luci-static/resources/view/zapret2-profiles.js",
    "www/luci-static/resources/z2profiles/strategy.js",
]
CONTROL = ["control", "conffiles", "postinst", "prerm", "postrm"]
READMES = ("README.md", "README.en.md")
GUIDES = [
    "LICENSE", *READMES, "docs/COMPATIBILITY.md", "docs/COMPATIBILITY.en.md",
    "docs/images/active.png", "docs/images/setup.png", "docs/images/editor.png",
]
EXTRA = GUIDES + [
    ".gitignore", ".gitattributes", ".github/workflows/build.yaml", "AGENTS.md",
    "docs/DEVELOPMENT.md", "docs/DEVELOPMENT.en.md", "docs/RELEASE.md", "docs/RELEASE.en.md",
    "package.json", "package-lock.json",
    "tools/build.py", "tools/luci.py", "tools/screenshots.js", "tests/runtime.sh", "tests/luci.js",
    "tests/ui.js", "tests/openwrt.sh", "tests/release.py",
]
EXEC = {"run", "status", "zapret2-profiles", "postinst", "prerm", "postrm", "runtime.sh", "openwrt.sh"}

def archive(items):
    output = io.BytesIO()
    with tarfile.open(fileobj=output, mode="w", format=tarfile.GNU_FORMAT) as tar:
        dirs = {str(d) for path in items for d in Path(path).parents if str(d) != "."}
        for directory in sorted(dirs):
            entry = tarfile.TarInfo("./" + directory)
            entry.type = tarfile.DIRTYPE
            entry.mode = 0o755
            tar.addfile(entry)
        for path, content in items.items():
            entry = tarfile.TarInfo("./" + path)
            entry.mode = 0o755 if Path(path).name in EXEC else 0o644
            if path == "etc/config/zapret2_profiles":
                entry.mode = 0o600
            entry.size = len(content)
            tar.addfile(entry, io.BytesIO(content))
    result = io.BytesIO()
    with gzip.GzipFile(fileobj=result, mode="wb", compresslevel=9, mtime=0) as stream:
        stream.write(output.getvalue())
    return result.getvalue()

def files(folder, names):
    result = {}
    for name in names:
        path = ROOT / folder / name
        if not path.is_file() or path.resolve() != path:
            raise ValueError(f"Expected a regular source file at {path}")
        result[name] = path.read_bytes()
    return result

def checksums(items):
    return "".join(f"{hashlib.sha256(b).hexdigest()}  {p}\n" for p, b in items.items()).encode()

data = files("app", DATA)
defaults = data["etc/config/zapret2_profiles"]
if (re.search(rb"(?im)^\s*(list|option)\s+['\"]?((devices|custom|base|preset)[123]|presets)", defaults)
        or re.search(rb"(?i)(?:[0-9a-f]{2}:){5}[0-9a-f]{2}", defaults)
        or not re.search(rb"(?m)^\s*option enabled '0'\s*$", defaults)):
    raise ValueError("Refusing to distribute a populated or enabled router configuration")
control = files("control", CONTROL)
control["control"] += f"Installed-Size: {sum(map(len, data.values()))}\n".encode()
ipk = archive({"debian-binary": b"2.0\n", "data.tar.gz": archive(data), "control.tar.gz": archive(control)})
assets = {PREFIX + "_all.ipk": ipk}
if not args.ipk_only:
    source = ["app/" + p for p in DATA] + ["control/" + p for p in CONTROL] + EXTRA
    assets[PREFIX + "_source.tar.gz"] = archive({"zapret2-profiles/" + p: b for p, b in files("", source).items()})
    bundle = {**assets, **files("", GUIDES)}
    for guide in READMES:
        if (PREFIX + "_all.ipk").encode() not in bundle[guide]:
            raise ValueError(f"Update {guide} for the new release")
    bundle["SHA256SUMS"] = checksums(bundle)
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as package:
        for p, b in bundle.items():
            entry = zipfile.ZipInfo(p)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            package.writestr(entry, b)
    assets[PREFIX + ".zip"] = output.getvalue()
    assets["SHA256SUMS"] = checksums(assets)
for path, content in assets.items():
    (OUT / path).write_bytes(content)
    print(f"{path}  {len(content)} bytes")

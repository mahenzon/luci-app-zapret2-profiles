#!/usr/bin/env python3
"""Build a reproducible OpenWrt 24.10 IPK."""
import argparse
import gzip
import io
import re
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("out", nargs="?", type=Path, default=ROOT / "dist")
args = parser.parse_args()
OUT = args.out
OUT.mkdir(exist_ok=True, parents=True)
NAME = "luci-app-zapret2-profiles"
VERSION = re.search(r"^Version: (.+)$", (ROOT / "control/control").read_text(), re.M)[1]
PREFIX = f"{NAME}_{VERSION}"
# Explicit allowlist. Never include a developer's router backup, leases or scratch files.
DATA = [
    "etc/config/zapret2_profiles",
    "etc/init.d/zapret2-profiles",
    "usr/libexec/zapret2-profiles/common.sh",
    "usr/libexec/zapret2-profiles/worker.sh",
    "usr/libexec/zapret2-profiles/run",
    "usr/libexec/zapret2-profiles/status",
    f"usr/share/luci/menu.d/{NAME}.json",
    f"usr/share/rpcd/acl.d/{NAME}.json",
    "www/luci-static/resources/view/zapret2-profiles.js",
]
CONTROL = ["control", "conffiles", "postinst", "prerm", "postrm"]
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

data = files("app", DATA)
defaults = data["etc/config/zapret2_profiles"]
if (re.search(rb"(?im)^\s*(list|option)\s+['\"]?devices[123]", defaults)
        or re.search(rb"(?i)(?:[0-9a-f]{2}:){5}[0-9a-f]{2}", defaults)
        or not re.search(rb"(?m)^\s*option enabled '0'\s*$", defaults)):
    raise ValueError("Refusing to distribute a populated or enabled router configuration")
control = files("control", CONTROL)
control["control"] += f"Installed-Size: {sum(map(len, data.values()))}\n".encode()
ipk = archive({"debian-binary": b"2.0\n", "data.tar.gz": archive(data), "control.tar.gz": archive(control)})
output = OUT / (PREFIX + "_all.ipk")
output.write_bytes(ipk)
print(f"{output.name}  {len(ipk)} bytes")

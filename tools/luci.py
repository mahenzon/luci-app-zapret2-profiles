"""Prepare the six files used by the LuCI UI tests. No rootfs installation."""
import argparse
import hashlib
import io
from pathlib import Path
import tarfile
import urllib.request

URL = ("https://downloads.openwrt.org/releases/24.10.4/targets/armsr/armv8/"
       "openwrt-24.10.4-armsr-armv8-rootfs.tar.gz")
SHA256 = "b9e784570872f0c3875d75c54eba842fa6f8a9fb2503897080db240fff6431a3"
FILES = ["resources/" + name + ".js" for name in ("luci", "cbi", "validation", "ui", "form")]
FILES.append("bootstrap/cascade.css")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archive", nargs="?", type=Path, help="Local copy of the pinned rootfs")
args = parser.parse_args()
out = Path(__file__).resolve().parents[1] / "build/luci"
if args.archive:
    data = args.archive.read_bytes()
else:
    with urllib.request.urlopen(URL, timeout=60) as response:
        data = response.read(32 * 1024 * 1024)
if hashlib.sha256(data).hexdigest() != SHA256:
    raise SystemExit("OpenWrt rootfs SHA-256 mismatch")
out.mkdir(parents=True, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as rootfs:
    for name in FILES:
        item = rootfs.getmember("./www/luci-static/" + name)
        if not item.isfile():
            raise SystemExit("Expected a regular file for " + name)
        (out / Path(name).name).write_bytes(rootfs.extractfile(item).read())
print("Verified and extracted the OpenWrt 24.10.4 LuCI test resources")

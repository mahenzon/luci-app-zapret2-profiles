"""Verify release integrity and rebuild it offline from the shipped source."""
import hashlib
import io
import json
import posixpath
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(files):
    actual = files["SHA256SUMS"].decode().splitlines()
    expected = [hashlib.sha256(data).hexdigest() + "  " + name
                for name, data in files.items() if name != "SHA256SUMS"]
    require(sorted(actual) == sorted(expected), "Wrong checksum or incomplete manifest")


def unpack(data):
    files, modes = {}, {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        for member in archive:
            path = PurePosixPath(member.name)
            require(not path.is_absolute() and ".." not in path.parts, "Unsafe archive path")
            if member.isdir():
                continue
            name = str(path)
            require(member.isfile() and name not in files, f"Unexpected tar entry {name}")
            files[name] = archive.extractfile(member).read()
            modes[name] = member.mode
    return files, modes


version = re.search(r"^Version: (.+)$", (ROOT / "control/control").read_text(), re.M)[1]
prefix = "luci-app-zapret2-profiles_" + version
ipk, src, bundle = prefix + "_all.ipk", prefix + "_source.tar.gz", prefix + ".zip"
assets = {name: (OUT / name).read_bytes() for name in (ipk, src, bundle, "SHA256SUMS")}
verify(assets)
with zipfile.ZipFile(io.BytesIO(assets[bundle])) as archive:
    contents = {name: archive.read(name) for name in archive.namelist()}
    require(len(contents) == len(archive.namelist()), "Duplicate ZIP entries")
verify(contents)
guides = {"README.md", "README.en.md", "docs/COMPATIBILITY.md", "docs/COMPATIBILITY.en.md"}
require({name for name in contents if name.endswith(".md")} == guides, "Expected only user guides in ZIP")
for guide in guides:
    require(contents.get(guide) == (ROOT / guide).read_bytes(), f"Missing or outdated guide: {guide}")
for name in (ipk, src):
    require(contents[name] == assets[name], f"ZIP contains a different {name}")
for name, data in contents.items():
    if name.endswith(".md"):
        for link in re.findall(r'\]\(([^)]+)\)', data.decode()):
            if link.startswith(("https://", "#")):
                continue
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), link.split("#")[0]))
            require(target in contents, f"Broken offline link in {name} to {link}")
    elif name.endswith(".png"):
        require(data.startswith(b"\x89PNG\r\n\x1a\n"), f"Invalid screenshot {name}")

package, _ = unpack(assets[ipk])
require(set(package) == {"debian-binary", "control.tar.gz", "data.tar.gz"}
        and package["debian-binary"] == b"2.0\n", "Unexpected IPK layout")
control, hooks = unpack(package["control.tar.gz"])
require(re.findall(rb"^Version: (.*)$", control["control"], re.M) == [version.encode()]
        and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version),
        "Expected the same MAJOR.MINOR.PATCH version in the installer and its filename")
payload, modes = unpack(package["data.tar.gz"])
require(all(hooks[key] == 0o755 for key in ("postinst", "prerm", "postrm")), "Hook permissions")
conf = "etc/config/zapret2_profiles"
require(control["conffiles"].strip() == ("/" + conf).encode() and modes[conf] == 0o600,
        "Expected private conffile")
require(re.findall(rb"(?m)^\s*option enabled (.+)$", payload[conf]) == [b"'0'"]
        and not any(word in payload[conf] for word in (b"devices", b"custom", b"preset")), "Personal settings in defaults")
require("usr/libexec/zapret2-profiles/strategy.awk" in payload and
        "www/luci-static/resources/z2profiles/strategy.js" in payload, "Missing strategy editor or validator")
require(re.findall(rb"list domains1 '([^']+)'", payload[conf])
        == [b"www.youtube.com", b"youtube.com", b"i.ytimg.com"], "Wrong TV defaults")
for name, data in payload.items():
    require(data == (ROOT / "app" / name).read_bytes(), f"Mismatch in {name}")
    if name.endswith(".json"):
        json.loads(data)
    if name.endswith(("/run", "/status", "/init.d/zapret2-profiles")):
        require(modes[name] == 0o755, f"Not executable: {name}")

source, _ = unpack(assets[src])
for guide in ("docs/DEVELOPMENT.md", "docs/DEVELOPMENT.en.md", "docs/RELEASE.md", "docs/RELEASE.en.md"):
    require("zapret2-profiles/" + guide in source, f"Missing maintainer guide: {guide}")
license_text = (ROOT / "LICENSE").read_bytes()
require(contents.get("LICENSE") == source.get("zapret2-profiles/LICENSE") == license_text,
        "Release archives must include the project license")
with tempfile.TemporaryDirectory() as tmp:
    project = Path(tmp) / "zapret2-profiles"
    for name, data in source.items():
        relative = PurePosixPath(name).relative_to("zapret2-profiles")
        require(not set(relative.parts) & {".git", "build", "node_modules", "dist"},
                f"Unexpected source entry {name}")
        require(data == (ROOT / relative).read_bytes(), f"Source mismatch in {name}")
        target = project / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    if (ROOT / ".git").exists():
        tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
        # The build uses the working tree. The index still lists unstaged deletions.
        missing = [p for p in tracked if p and "zapret2-profiles/" + p not in source and (ROOT / p).exists()]
        require(not missing, f"Tracked files missing from source archive {missing}")
    subprocess.run([sys.executable, "tools/build.py"], cwd=project, check=True)
    for name, data in assets.items():
        require((project / "dist" / name).read_bytes() == data, f"Rebuild differs for {name}")

    # Check that a developer's personal UCI export cannot silently replace the defaults.
    config = project / "app" / conf
    for private in (b"list devices1 '02:00:00:00:00:01'", b"option custom3 '--lua-desync=multisplit'",
                    b"list presets 'private'", b"option preset2 'saved:Private'"):
        config.write_bytes(payload[conf] + b"\n\t" + private + b"\n")
        result = subprocess.run([sys.executable, "tools/build.py", "--ipk-only"], cwd=project,
                                capture_output=True)
        require(result.returncode and b"Refusing to distribute" in result.stderr, "Unsafe config accepted")
print("Release manifests, offline links, IPK defaults, permissions and source rebuild passed")

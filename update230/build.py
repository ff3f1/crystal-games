"""Build the 2.3.0 Android update or extract its playable web assets from the pinned 2.2.2 APK."""
import argparse
import copy
import hashlib
import shutil
import struct
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
BASE_SHA = "9836104ed4d72deb57ca6fdfe790fdb7b3d5933e7b20e017ff44ff74b34308e7"


def change_manifest(data):
    for old, new in (("2.2.2".encode("utf-16le"), "2.3.0".encode("utf-16le")),
                     (struct.pack("<I", 2202), struct.pack("<I", 2300))):
        if data.count(old) != 1:
            raise ValueError("Unexpected version in the base Android manifest")
        data = data.replace(old, new)
    return data


def is_signature(name):
    return name.startswith("META-INF/") and name.upper().endswith((".SF", ".RSA", ".DSA", ".EC", "MANIFEST.MF"))


def build(base, output, preview=None):
    if hashlib.sha256(base.read_bytes()).hexdigest() != BASE_SHA:
        raise ValueError("Expected the signed Fishing 2.2.2 (2202) APK")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temp, ZipFile(base) as original:
        root = Path(temp)
        for name in original.namelist():
            if name.startswith("assets/"):
                original.extract(name, root)
        assets = root / "assets"
        subprocess.run(["patch", "--batch", "--fuzz=0", "-s", "-p1", "-i", str(HERE / "game.patch")],
                       cwd=assets, check=True)
        shutil.copytree(HERE / "web", assets, dirs_exist_ok=True)
        result = root / "candidate.apk"
        with ZipFile(result, "w") as archive:
            for info in original.infolist():
                name = info.filename
                if is_signature(name):
                    continue
                if name == "AndroidManifest.xml":
                    data = change_manifest(original.read(name))
                elif name.startswith("assets/") and not info.is_dir():
                    data = (root / name).read_bytes()
                else:
                    data = original.read(name)
                archive.writestr(copy.copy(info), data)
            for path in sorted(assets.rglob("*")):
                name = path.relative_to(root).as_posix()
                if path.is_file() and name not in original.NameToInfo:
                    archive.writestr(ZipInfo(name, (2026, 12, 8, 0, 0, 0)), path.read_bytes(), compress_type=ZIP_DEFLATED)
        with ZipFile(result) as checked:
            if checked.testzip() is not None:
                raise ValueError("APK archive integrity check failed")
            for name in original.namelist():
                if not (name.startswith("assets/") or name == "AndroidManifest.xml" or is_signature(name)):
                    if checked.read(name) != original.read(name):
                        raise ValueError("Android runtime changed: " + name)
        if preview:
            shutil.copytree(assets, preview, dirs_exist_ok=True)
        result.replace(output)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("base", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--web", type=Path, help="Also unpack the playable web root to this directory")
    args = cli.parse_args()
    build(args.base, args.output, args.web)

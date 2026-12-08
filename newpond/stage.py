"""Reproduce the slice using only the verified original APK and this overlay."""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

apk, out = map(Path, sys.argv[1:])
root = Path(__file__).resolve().parent
expected = '9836104ed4d72deb57ca6fdfe790fdb7b3d5933e7b20e017ff44ff74b34308e7'
if hashlib.sha256(apk.read_bytes()).hexdigest() != expected:
    sys.exit('Expected the signed fishing-2.2.2.apk (2202)')
entries = ['js/util.js', 'assets/bg/pond_summer.webp', 'assets/base/pond.webp',
           'assets/fish-hd/pike.webp', 'assets/fish-hd/perch.webp',
           'assets/equipment/wobbler.png', 'assets/equipment/reel_spinning_gold.png',
           'assets/ui/icon.png', 'fonts/rubik-cyrillic-500-normal.woff2',
           'fonts/rubik-latin-500-normal.woff2']
with zipfile.ZipFile(apk) as src:
    for name in entries:
        dest = out / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(src.read('assets/' + name))
shutil.copytree(root / 'web', out, dirs_exist_ok=True)

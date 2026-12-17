"""Create the distributable from a fixed allowlist."""
from pathlib import Path
import json
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(ROOT / "tools/check_release.py")], check=True)
manifest = json.loads((ROOT / "release-manifest.json").read_text(encoding="utf-8"))
files = [
    "README.md", "CHANGELOG.md", "VALIDATION.txt", "installer.py",
    "ru.json", "contexts.json", "corrections.json", "release-manifest.json",
    "audit-summary.json", "INSTALL.cmd", "UPDATE.cmd", "UNINSTALL.cmd",
    "ENABLE.cmd", "DISABLE.cmd", "STATUS.cmd", "LAYER-ON.cmd", "LAYER-OFF.cmd",
    *["payload/" + name for name in manifest["payload_sha256"]],
]
dist = ROOT / "dist"
dist.mkdir(exist_ok=True)
target = dist / f"EasyEDA_Pro_Russian_Language_Pack_{manifest['version']}.zip"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    for name in files:
        z.write(ROOT / name, name)
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
print(target)

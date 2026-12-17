"""Reversible local installer for EasyEDA Pro 4.1.128 / IQHA RU 0.9.0-test."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ORIGINAL = "65b073139c6deddaf531a0d755f756dc3fe205df4abde7a069fa15ec99aaaa57"
VERSION = "4.1.128.eafc08c8"
PREFIX = b'"use strict";'
HOOK = b'try{require("./iqha-ru/loader.cjs")}catch(e){console.warn("[IQHA RU Loader]",e.message)};'
PACK = "IQHA EasyEDA RU 0.9.0-test"
PREVIOUS_HASHES = {'IQHA EasyEDA RU 0.4.0-alpha': {'layer-bar.js': 'fc437b82bfee2f773d6e093b5d4bc1d2e3ec4eab13c20e5980f170fd7b8eb392', 'loader.cjs': '5a5d792fe2f42dc0c7fea856ab9e4ef7d84ccb4a39f13b05d0bc7fa9832a77f6', 'dictionary.js': '03f26ff85f3cbd112d42bc77548e59a5ab78e403aad187e1f71b62112da46ddb'}, 'IQHA EasyEDA RU 0.5.0-test': {'layer-bar.js': 'fc437b82bfee2f773d6e093b5d4bc1d2e3ec4eab13c20e5980f170fd7b8eb392', 'loader.cjs': '5a5d792fe2f42dc0c7fea856ab9e4ef7d84ccb4a39f13b05d0bc7fa9832a77f6', 'dictionary.js': 'a5114d392bac00e739adce0900c71092975d2e46f0d913a75e3315cb811e53b6'}, 'IQHA EasyEDA RU 0.6.0-test': {'layer-bar.js': 'fc437b82bfee2f773d6e093b5d4bc1d2e3ec4eab13c20e5980f170fd7b8eb392', 'loader.cjs': '5a5d792fe2f42dc0c7fea856ab9e4ef7d84ccb4a39f13b05d0bc7fa9832a77f6', 'dictionary.js': '3586669a533413a3dde36c04bf3b3db4026bb8b5ebc5688e5c88fdb6fa6bce73'}, 'IQHA EasyEDA RU 0.7.0-test': {'layer-bar.js': 'fc437b82bfee2f773d6e093b5d4bc1d2e3ec4eab13c20e5980f170fd7b8eb392', 'loader.cjs': '5a5d792fe2f42dc0c7fea856ab9e4ef7d84ccb4a39f13b05d0bc7fa9832a77f6', 'dictionary.js': '29bcf0d9b14bd5d5589b2fc54eb4b90bd1503ac946f939a132ea8be8552dae77'}, 'IQHA EasyEDA RU 0.8.0-test': {'layer-bar.js': 'fc437b82bfee2f773d6e093b5d4bc1d2e3ec4eab13c20e5980f170fd7b8eb392', 'loader.cjs': '5a5d792fe2f42dc0c7fea856ab9e4ef7d84ccb4a39f13b05d0bc7fa9832a77f6', 'dictionary.js': 'bba26910b846035d29835dc518588999b0c2d4582cb09fe22c91e01c7933e2c3'}}
PAYLOAD = ("loader.cjs", "dictionary.js", "layer-bar.js")
FLAGS = ("disabled.flag", "no-layer-bar.flag")
SOURCE = Path(__file__).resolve().parent / "payload"

def digest(data):
    return hashlib.sha256(data).hexdigest()

def patched(data):
    if digest(data) != ORIGINAL or not data.startswith(PREFIX):
        raise RuntimeError("Unknown original app.js. No changes made.")
    return PREFIX + HOOK + data[len(PREFIX):]

def atomic(path, data):
    fd, temp = tempfile.mkstemp(prefix=".iqha-ru-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)

def assert_closed():
    if os.name != "nt":
        return
    result = subprocess.run(
        ["tasklist", "/FI", "IMAGENAME eq easyeda-pro.exe", "/FO", "CSV", "/NH"],
        capture_output=True, check=True
    )
    for row in csv.reader(result.stdout.decode("ascii", errors="replace").splitlines()):
        if row and row[0].strip().lower() == "easyeda-pro.exe":
            raise RuntimeError("Close EasyEDA Pro completely (including background processes).")

def resolve(path):
    if (path / "resources" / "app" / "app.js").is_file():
        return path / "resources" / "app"
    if (path / "app.js").is_file() and (path / "package.json").is_file():
        return path
    raise RuntimeError("EasyEDA installation not found. Use --path with the installation directory.")

def metadata(folder):
    m = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    backup = (folder / "app.js.original").read_bytes()
    if m.get("pack") not in (PACK, *PREVIOUS_HASHES) or m.get("version") != VERSION or digest(backup) != ORIGINAL:
        raise RuntimeError("Invalid backup or installer marker. No changes made.")
    if m.get("original_sha256") != ORIGINAL:
        raise RuntimeError("Invalid original hash in manifest.")
    if m.get("pack") in PREVIOUS_HASHES and m.get("payload_sha256") != PREVIOUS_HASHES[m["pack"]]:
        raise RuntimeError("Unrecognized previous manifest. No changes made.")
    expected = patched(backup)
    if m.get("patched_sha256") != digest(expected):
        raise RuntimeError("Invalid patched hash in manifest.")
    return backup, expected, m

def payload_verified(folder, m):
    return all((folder / name).is_file() and not (folder / name).is_symlink() and
               digest((folder / name).read_bytes()) == m["payload_sha256"][name]
               for name in PAYLOAD)

def new_metadata(expected, files):
    return dict(pack=PACK, version=VERSION, original_sha256=ORIGINAL,
                patched_sha256=digest(expected),
                payload_sha256={k:digest(v) for k,v in files.items()})

def upgrade(folder, m, expected, files):
    # 0.4.0 through 0.7.0 use the same startup hook, loader and optional layer bar.
    # Only dictionary.js and manifest.json are changed. Settings/backup survive.
    target = new_metadata(expected, files)
    if any(target["payload_sha256"][k] != PREVIOUS_HASHES[m["pack"]][k] for k in PAYLOAD if k != "dictionary.js"):
        raise RuntimeError("Unexpected change in loader or layer bar.")
    old_ok = payload_verified(folder, m)
    already_new = payload_verified(folder, target)
    if not old_ok and not already_new:
        raise RuntimeError("Installed payload changed. Uninstall first.")
    manifest_path = folder / "manifest.json"
    dictionary_path = folder / "dictionary.js"
    prior = dictionary_path.read_bytes()
    try:
        if not already_new:
            atomic(dictionary_path, files["dictionary.js"])
        atomic(manifest_path, json.dumps(target, indent=2).encode("utf-8"))
    except BaseException:
        # Even if this rollback fails, the original app backup was not touched.
        # A subsequent INSTALL can recover a dictionary-only interrupted upgrade.
        if not already_new:
            atomic(dictionary_path, prior)
        raise
    print("Updated:", m["pack"], "->", PACK, ". Original backup, custom flags and app.js preserved.")

def main():
    parser = argparse.ArgumentParser(description=PACK)
    parser.add_argument("action", choices=["install", "uninstall", "status", "disable", "enable", "layer-on", "layer-off"])
    parser.add_argument("--path", type=Path, default=Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "easyeda-pro")
    args = parser.parse_args()
    base = resolve(args.path)
    app = base / "app.js"
    folder = base / "iqha-ru"
    current = app.read_bytes()
    if folder.is_symlink() or app.is_symlink():
        raise RuntimeError("Symlink not supported.")
    version = json.loads((base / "package.json").read_text(encoding="utf-8-sig"))
    if version.get("version") != VERSION or version.get("main") != "./app.js":
        raise RuntimeError("Unsupported EasyEDA version. No changes made.")
    if args.action != "status":
        assert_closed()
    if args.action == "install":
        files = {name:(SOURCE/name).read_bytes() for name in PAYLOAD}
        if folder.exists():
            backup, expected, m = metadata(folder)
            if current == expected:
                if m.get("pack") in PREVIOUS_HASHES:
                    upgrade(folder, m, expected, files)
                    return
                if not payload_verified(folder, m):
                    raise RuntimeError("Installed payload changed. Uninstall first.")
                print("Already installed. Use enable to activate if disabled.")
                return
            raise RuntimeError("Existing backup folder found. Uninstall first to clean it up.")
        expected = patched(current)
        stage = Path(tempfile.mkdtemp(prefix=".iqha-ru-stage-", dir=base))
        try:
            (stage / "app.js.original").write_bytes(current)
            for name, data in files.items():
                (stage / name).write_bytes(data)
            m = new_metadata(expected, files)
            (stage / "manifest.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
            if app.read_bytes() != current or folder.exists():
                raise RuntimeError("Installation changed during setup.")
            stage.rename(folder)
            atomic(app, expected)
        finally:
            if stage.exists():
                shutil.rmtree(stage)
        print("Installed. Start EasyEDA Pro (local / Half Offline).")
    elif not folder.exists():
        if digest(current) == ORIGINAL:
            print("Not installed; original app.js verified.")
            if args.action not in ("status", "uninstall"):
                raise RuntimeError("Install the pack first.")
        else:
            raise RuntimeError("Unknown app.js. Use official repair installer. No changes made.")
    else:
        backup, expected, m = metadata(folder)
        if current not in (backup, expected):
            raise RuntimeError("app.js differs from both known versions. No changes made.")
        if args.action == "status":
            print("Pack:", m["pack"], "| Patched:", current == expected, "| Payload verified:", payload_verified(folder,m),
                  "| Automatic:", not (folder/"disabled.flag").exists(),
                  "| PCB bottom layer bar:", not (folder/"no-layer-bar.flag").exists())
        elif args.action == "uninstall":
            known = {"manifest.json", "app.js.original", *PAYLOAD, *FLAGS}
            actual = {f.name for f in folder.iterdir()}
            if current == expected:
                atomic(app, backup)
            if actual <= known and all(f.is_file() and not f.is_symlink() for f in folder.iterdir()):
                shutil.rmtree(folder)
                print("Uninstalled. Original app.js restored byte-for-byte.")
            else:
                print("Original app.js restored; backup folder retained (unknown files).")
        else:
            if current != expected or not payload_verified(folder, m):
                raise RuntimeError("Not a complete installation. Uninstall first.")
            flag = folder / ("disabled.flag" if args.action in ("enable", "disable") else "no-layer-bar.flag")
            if args.action in ("disable", "layer-off"):
                atomic(flag, b"")
            else:
                flag.unlink(missing_ok=True)
            print("Setting saved; takes effect at next launch.")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("ERROR:", e, file=sys.stderr)
        sys.exit(1)

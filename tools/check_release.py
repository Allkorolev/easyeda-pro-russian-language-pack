"""Check packaged payload integrity without proprietary EasyEDA files."""
from pathlib import Path
import json
import hashlib

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / "release-manifest.json").read_text(encoding="utf-8"))
expected = manifest["payload_sha256"]
for name, digest in expected.items():
    path = ROOT / "payload" / name
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if actual != digest:
        raise SystemExit(f"SHA-256 mismatch: {name}")
for file, key in [("ru.json", "additions"), ("corrections.json", "corrections")]:
    value = json.loads((ROOT / file).read_text(encoding="utf-8"))
    if len(value) != manifest[key]:
        raise SystemExit(f"Count mismatch: {file}")
contexts = json.loads((ROOT / "contexts.json").read_text(encoding="utf-8"))
if sum(map(len, contexts.values())) != manifest["context_additions"]:
    raise SystemExit("Context count mismatch")
if len(contexts) != manifest["context_groups"]:
    raise SystemExit("Context group count mismatch")
print(f"Verified release {manifest['version']}")

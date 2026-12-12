"""Extract exact V4 JPEG bytes and archive the original HTML, without changing shaders."""
from pathlib import Path
import sys, re, base64, hashlib, json, shutil

root = Path(__file__).resolve().parent
expected = "e837362a4f670bb88ac50509f6666aeee509b791ce2ade35572b12209629a388"
if len(sys.argv) != 2:
    raise SystemExit("Usage: python import_baseline.py <stone_realism_lab_v4.html>")
src = Path(sys.argv[1])
raw = src.read_bytes()
if hashlib.sha256(raw).hexdigest() != expected:
    raise SystemExit("This is not the archived V4 baseline (SHA-256 differs).")
matches = re.findall(rb"data:image/jpeg;base64,([A-Za-z0-9+/=]+)", raw)
names = ["reference.jpg", "granite.jpg", "paving.jpg", "grass.jpg"]
if len(matches) != len(names):
    raise SystemExit("Unexpected number of embedded JPEGs")
(root / "assets").mkdir(exist_ok=True)
(root / "baseline").mkdir(exist_ok=True)
hashes = {}
for name, data in zip(names, matches):
    binary = base64.b64decode(data, validate=True)
    (root / "assets" / name).write_bytes(binary)
    hashes[name] = hashlib.sha256(binary).hexdigest()
(root / "baseline" / "stone_realism_lab_v4.html").write_bytes(raw)
(root / "baseline" / "sha256.txt").write_text(expected + "  stone_realism_lab_v4.html\n", encoding="utf-8")
(root / "baseline" / "assets.sha256.json").write_text(json.dumps(hashes, indent=2) + "\n", encoding="utf-8")
print("Original V4 assets installed. No recompression.")

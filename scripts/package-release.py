"""Package explicit project files and verify the extracted offline release."""
from pathlib import Path
import hashlib
import json
import subprocess
import time
import urllib.request
import zipfile

root = Path(__file__).resolve().parents[1]
release_dir = root / "releases"
release_dir.mkdir(exist_ok=True)
prefix = "Little-Legions"
version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]
tag = "v" + ".".join(version.split(".")[:2]) + "-Xiangqi"
shared_files = ["Play.bat", "README.md", "VALIDATION.md"]
report_files = [
    "output/simulation-report.json", "output/release-browser-report.json",
    "output/campaign-browser-report.json", "output/stress-browser-report.json",
    "output/chessboard-browser-report.json",
    "output/motion-before-report.json", "output/motion-after-report.json",
    "output/motion-combat-report.json",
]

def tree(folder):
    return sorted(p for p in (root / folder).rglob("*") if p.is_file())

def named(names):
    return [root / name for name in names]

def pack(name, files):
    target = release_dir / name
    unique = sorted(set(files))
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for file in unique:
            archive.write(file, f"{prefix}/{file.relative_to(root).as_posix()}")
    with zipfile.ZipFile(target) as archive:
        bad = archive.testzip()
        if bad:
            raise RuntimeError(f"ZIP CRC failed: {bad}")
        entries = archive.namelist()
    return {
        "file": target.name, "bytes": target.stat().st_size,
        "sha256": hashlib.file_digest(target.open("rb"), "sha256").hexdigest(),
        "entries": len(entries), "crc": "passed",
    }

portable_files = named(shared_files + report_files + ["scripts/serve.mjs"])
portable_files += tree("dist") + tree("runtime") + tree("licenses")
screenshots = [
    "output/playwright/12-xiangqi-deployment.png",
    "output/playwright/13-xiangqi-battle.png",
    "output/playwright/14-xiangqi-result.png",
    "output/playwright/15-xiangqi-mobile.png",
    "output/playwright/16-xiangqi-classic.png",
    "output/playwright/17-xiangqi-campaign-complete.png",
    "output/playwright/18-xiangqi-general-awake.png",
    "output/playwright/19-xiangqi-eighty-pieces.png",
    "output/playwright/20-normal-facing.png",
    "output/playwright/21-cannon-flight.png",
    "output/playwright/22-smooth-chess-battle.png",
]
portable_files += named(screenshots)
portable = pack(f"Little-Legions-{tag}-Windows-x64.zip", portable_files)
print(json.dumps(portable, ensure_ascii=False), flush=True)

source_files = named(shared_files + report_files + [
    "DESIGN.md", "index.html", "package.json", "package-lock.json",
    "vite.config.js", ".gitignore",
])
source_files += tree("src") + tree("public") + tree("scripts") + tree("dist") + tree("licenses")
source_files += named(screenshots)
source = pack(f"Little-Legions-{tag}-Source-and-Models.zip", source_files)
print(json.dumps(source, ensure_ascii=False), flush=True)

check_dir = root / "output" / f"release-check-{tag}"
check_dir.mkdir(exist_ok=True)
with zipfile.ZipFile(release_dir / portable["file"]) as archive:
    archive.extractall(check_dir)
extracted = check_dir / prefix
node = extracted / "runtime" / "node.exe"
runtime_version = subprocess.check_output([str(node), "--version"], text=True).strip()
process = subprocess.Popen(
    [str(node), "scripts/serve.mjs", "--port=5180", "--no-open"],
    cwd=extracted, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    creationflags=subprocess.CREATE_NO_WINDOW,
)
requests = []
try:
    for attempt in range(40):
        try:
            with urllib.request.urlopen("http://127.0.0.1:5180/", timeout=1) as response:
                html = response.read()
                assert response.status == 200 and b"LITTLE LEGIONS" in html
            break
        except (OSError, AssertionError):
            if process.poll() is not None:
                raise RuntimeError(process.communicate())
            time.sleep(0.1)
    else:
        raise RuntimeError("Extracted release server did not start")
    for file in sorted((extracted / "dist").rglob("*")):
        if not file.is_file():
            continue
        relative = file.relative_to(extracted / "dist").as_posix()
        with urllib.request.urlopen(f"http://127.0.0.1:5180/{relative}", timeout=5) as response:
            served = response.read()
            assert response.status == 200 and served == file.read_bytes(), relative
            requests.append({"path": relative, "bytes": len(served), "status": 200})
finally:
    process.terminate()
    process.communicate(timeout=5)

report = {
    "version": version, "date": "2026-10-07", "packages": [portable, source],
    "extractedRuntime": runtime_version, "extractedServerRequests": requests,
    "result": "passed",
}
(release_dir / f"checksums-{tag}.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"result": "passed", "runtime": runtime_version, "verifiedFiles": len(requests)}, ensure_ascii=False), flush=True)

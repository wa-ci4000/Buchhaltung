"""Bundle the offline receipt reader for Electron and the Android WebView."""
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile

renderer = Path(__file__).resolve().parents[1] / 'renderer'
packages = {
    'pdfjs-dist@4.10.38': {'legacy/build/pdf.min.mjs': 'receipt-pdf.js', 'legacy/build/pdf.worker.min.mjs': 'receipt-pdf-worker.js'},
}
with tempfile.TemporaryDirectory() as tmp:
    for package, members in packages.items():
        if all((renderer / out).exists() for out in members.values()):
            continue
        filename = json.loads(subprocess.check_output(
            ['npm.cmd' if os.name=='nt' else 'npm', 'pack', package, '--ignore-scripts', '--json'], cwd=tmp, shell=os.name=='nt'
        ))[0]['filename']
        with tarfile.open(Path(tmp) / filename) as archive:
            for member, out in members.items():
                data = archive.extractfile('package/' + member).read()
                (renderer / out).write_bytes(data)

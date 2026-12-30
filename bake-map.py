"""Redraws js/planet.js, the picture behind the world map. Run it again whenever the land in js/terrain.js changes. Needs Node and Pillow."""
import base64, io, pathlib, subprocess, tempfile
from PIL import Image
root = pathlib.Path(__file__).parent; tmp = pathlib.Path(tempfile.mkdtemp()); W, H, PARTS = 6144, 3072, 4
jobs = [subprocess.Popen(['node', 'bake-map.js', str(W), str(tmp / str(i)), str(H * i // PARTS), str(H * (i + 1) // PARTS)], cwd=root) for i in range(PARTS)]
assert not any(j.wait() for j in jobs)
im = Image.frombytes('RGB', (W, H), b''.join((tmp / str(i)).read_bytes() for i in range(PARTS))).resize((W // 2, H // 2), Image.LANCZOS)  # drawn twice as large, then shrunk, for smooth coasts
out = io.BytesIO(); im.save(out, 'webp', quality=74, method=6); print(len(out.getvalue()) // 1024, 'KB')
(root / 'js/planet.js').write_text('// Picture of the whole planet for the world map, made from terrain.js by bake-map.py\nconst PLANET = "data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode() + '";\n')

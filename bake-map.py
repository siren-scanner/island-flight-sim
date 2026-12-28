"""Redraws js/planet.js, the picture behind the world map. Run it again whenever the land in js/terrain.js changes. Needs Node and Pillow."""
import base64, io, pathlib, subprocess, tempfile
from PIL import Image
root = pathlib.Path(__file__).parent; raw = pathlib.Path(tempfile.mkdtemp()) / 'planet.raw'
subprocess.run(['node', 'bake-map.js', '2048', str(raw)], cwd=root, check=True)
out = io.BytesIO(); Image.frombytes('RGB', (2048, 1024), raw.read_bytes()).save(out, 'webp', quality=72, method=6)
(root / 'js/planet.js').write_text('// Picture of the whole planet for the world map, made from terrain.js by bake-map.py\nconst PLANET = "data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode() + '";\n')

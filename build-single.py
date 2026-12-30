"""Packs the game into one HTML file that can be sent to someone and opened on its own."""
import pathlib, re
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()

# Stamp each file's link with its contents, so a phone can never mix a new page with old saved scripts
import hashlib
def stamp(m):
    path = m[2]
    return f'{m[1]}{path}?v={hashlib.sha256((root / path).read_bytes()).hexdigest()[:8]}"'
html = re.sub(r'((?:src|href)=")((?:js/)?[\w.]+\.(?:js|css))(?:\?v=\w+)?"', stamp, html)
(root / 'index.html').write_text(html)
html = re.sub(r'\?v=\w+"', '"', html)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (root / 'style.css').read_text() + '</style>')
pack = lambda m: '<script>\n' + re.sub(r'</(script)', r'<\\/\1', (root / m[1]).read_text(), flags=re.I) + '\n</script>'
html, n = re.subn(r'<script src="([^"]+)"></script>', pack, html)
assert n == 17 and 'src="js/' not in html
(root / 'Island-flight-sim.html').write_text(html)

# The same single file, zipped for apps that refuse .html attachments
import zipfile
with zipfile.ZipFile(root / 'Island-flight-sim.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(root / 'Island-flight-sim.html', 'Island-flight-sim.html')

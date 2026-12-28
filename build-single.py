"""Packs the game into one HTML file that can be sent to someone and opened on its own."""
import pathlib, re
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (root / 'style.css').read_text() + '</style>')
pack = lambda m: '<script>\n' + re.sub(r'</(script)', r'<\\/\1', (root / m[1]).read_text(), flags=re.I) + '\n</script>'
html, n = re.subn(r'<script src="([^"]+)"></script>', pack, html)
assert n == 10 and 'src="js/' not in html
(root / 'Island-flight-sim.html').write_text(html)

# The same single file, zipped for apps that refuse .html attachments
import zipfile
with zipfile.ZipFile(root / 'Island-flight-sim.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(root / 'Island-flight-sim.html', 'Island-flight-sim.html')

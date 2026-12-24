"""Snow mask over Russia: the land itself plus ever fainter rings, so the snow fades out towards its neighbours.
Run after the map changes: python3 tools/map/snow_mask.py (needs rsvg-convert and ImageMagick). The area is repeated in src/map/snow.ts, AREA."""
import json, re, subprocess

X, Y, W, H = 380, -950, 1400, 1650
SCALE = 0.5
reg = json.load(open('src/assets/map1800.json'))['reg']
ids = re.findall(r"'(\w+)'", re.search(r'WINTER_LANDS.*?=\s*\[(.*?)\]', open('src/game/data.ts').read(), re.S).group(1))
rus = ''.join(reg[i]['d'] for i in ids)
rings = ''.join(f'<path d="{rus}" fill="none" stroke="#fff" stroke-opacity="{o}" stroke-width="{w}" stroke-linejoin="round"/>' for w, o in [(140, 0.12), (100, 0.22), (64, 0.4), (32, 0.65)])
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * SCALE}" height="{H * SCALE}" viewBox="{X} {Y} {W} {H}">{rings}<path d="{rus}" fill="#fff"/></svg>'
png = subprocess.run(['rsvg-convert', '--unlimited'], input=svg.encode(), capture_output=True, check=True).stdout
subprocess.run(['magick', 'png:-', '-quality', '85', 'src/assets/snow-mask.webp'], input=png, check=True)

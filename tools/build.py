"""Собирает index.html из src/: вшивает фото и карту, подключает офлайн-режим."""
import base64, hashlib, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
html = (src / 'template.html').read_text(encoding='utf-8')
html = html.replace('__FACE__', base64.b64encode((src / 'face.jpg').read_bytes()).decode())
html = html.replace('__MAP__', (src / 'map1800.json').read_text(encoding='utf-8'))
html = html.replace('</head>', '''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Роман">
</head>''', 1)
html = html.replace('</body>', '''<script>
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
</script>
</body>''', 1)
(root / 'index.html').write_text(html, encoding='utf-8')
ver = hashlib.sha256(html.encode()).hexdigest()[:10]
(root / 'sw.js').write_text((src / 'sw.js').read_text(encoding='utf-8').replace('__VERSION__', ver), encoding='utf-8')
print('ok', ver)

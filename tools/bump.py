#!/usr/bin/env python3
"""Stamp design.html with a fresh version so phones load the new code right after a publish
(GitHub Pages lets browsers keep files for 10 minutes). Run before each commit of js/css changes."""
import json, re, time, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
page = root / 'design.html'
v = time.strftime('%Y%m%d%H%M%S')
s = page.read_text()
mods = sorted(p.name for p in (root / 'js/design').glob('*.js'))
m = re.search(r'(<script type="importmap">\s*)(\{.*?\})(\s*</script>)', s, re.S)
imap = json.loads(m.group(2))
imap['imports'] = {k: u for k, u in imap['imports'].items() if not k.startswith('./js/design/')}
for n in mods: imap['imports'][f'./js/design/{n}'] = f'./js/design/{n}?v={v}'
s = s[:m.start(2)] + json.dumps(imap, indent=2).replace('\n', '\n    ') + s[m.end(2):]
s = re.sub(r'src="js/design/main\.js(\?v=\d+)?"', f'src="js/design/main.js?v={v}"', s)
s = re.sub(r'href="css/design\.css(\?v=\d+)?"', f'href="css/design.css?v={v}"', s)
page.write_text(s)
print('design.html version', v)

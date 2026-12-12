"""Assemble ordered classic JavaScript; optionally inline all assets for sharing."""
from pathlib import Path
import argparse, base64, json, re, subprocess, shutil, hashlib
ROOT = Path(__file__).resolve().parents[1]

def source():
    paths = json.loads((ROOT / 'src/order.json').read_text(encoding='utf-8'))
    return ''.join((ROOT / path).read_text(encoding='utf-8') for path in paths)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--single', action='store_true', help='also export an offline single-file HTML')
    p.add_argument('--check', action='store_true', help='check JavaScript syntax using Node.js')
    args = p.parse_args()
    js = source()
    asset = re.compile(r'"(assets/[^"\n]+\.(?:webp|jpg|png|deflate))"')
    parts = re.compile(r'\["(assets/[^"\n]+\.png\.part0)","(assets/[^"\n]+\.png\.part1)"\]')
    digest = hashlib.sha256(js.encode('utf-8'))
    for path in sorted(set(asset.findall(js)) | {name for pair in parts.findall(js) for name in pair}):
        if not (ROOT/path).is_file(): raise FileNotFoundError(path)
        digest.update(path.encode('utf-8'))
        digest.update((ROOT/path).read_bytes())
    js = "'use strict';\nconst worldBuildKey = "+json.dumps(digest.hexdigest())+';\n'+js
    out = ROOT / 'dist'; out.mkdir(exist_ok=True)
    js = "'use strict';\nconst worldArtifactAvailable = "+json.dumps((out/'world.bworld').is_file())+';\n'+js
    bundle = out / 'scene.js'; bundle.write_text(js, encoding='utf-8')
    if args.check:
        subprocess.run(['node','--check',str(bundle)], check=True)
    if args.single:
        def inline(match):
            path = ROOT / match.group(1)
            data = base64.b64encode(path.read_bytes()).decode('ascii')
            if path.suffix != '.deflate':
                mime = {'.jpg':'jpeg','.png':'png','.webp':'webp'}[path.suffix]
                data = f'data:image/{mime};base64,{data}'
            return '"' + data + '"'
        def inline_parts(match):
            data = b''.join((ROOT/name).read_bytes() for name in match.groups())
            return '"data:image/png;base64,' + base64.b64encode(data).decode('ascii') + '"'
        html = (ROOT/'index.html').read_text(encoding='utf-8')
        css = (ROOT/'src/ui/style.css').read_text(encoding='utf-8')
        html = html.replace('<link rel="stylesheet" href="src/ui/style.css">', '<style>\n'+css+'</style>')
        html = html.replace('<script src="dist/scene.js"></script>', '<script>\n'+parts.sub(inline_parts, asset.sub(inline, js))+'</script>')
        (out/'zhiyuan_lake.html').write_text(html, encoding='utf-8')
    print('Built', bundle.relative_to(ROOT))

if __name__ == '__main__': main()

"""Fetch just the checked assets for the Blender build, without changing the live project."""
import hashlib,sys,urllib.request
from pathlib import Path
d=Path(__file__).resolve().parents[2]/'dist/master'
d.mkdir(exist_ok=True,parents=True)
hashes={
'birch-tree.glb':'ba0ffad2ec4dd56f657a8302f47c274fde675f0695d6f5ca61f1374fc564a1ce',
'oak-tree.glb':'bb1280e5d6fcbb8f77cb9ca437c4b5ca1443b39395129e3b41255eea34952adc',
'round-bush.glb':'a1ba7f42fb58ce75b433ee3ef9770c3679772f122dc167ece8a0609849853ff9',
'weeping-willow.glb':'eccfb72cb50bd2ff17b1f5adb4cb46e647d48c1b606b0d3f83880bc969ea5d39',
'sky.exr':'0afc1fb008d04094d6a4f65906ea89c5743f4168faab73aee71dd2fbd4a9eb3b',
'clear.exr':'905d651e58c5e22bd5eb5c03d0322518e10b4c6411f8ceb092fba67712cecde2'}
for name,checksum in hashes.items():
    if name=='clear.exr' and '--clear' not in sys.argv:continue
    if name.endswith('.glb'):url='https://models.vinish.dev/trees/'+name
    else:
        env='kloppenheim_06' if name=='sky.exr' else 'kloofendal_38d_partly_cloudy'
        url=f'https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/4k/{env}_puresky_4k.exr'
    path=d/name
    body=path.read_bytes() if path.is_file() else urllib.request.urlopen(url,timeout=90).read()
    if hashlib.sha256(body).hexdigest()!=checksum:raise ValueError('Asset content changed: '+name)
    if not path.is_file():path.write_bytes(body)
    print(name,'OK')

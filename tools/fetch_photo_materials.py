"""Bake optional 512px CC0 materials. Powered by Poly Haven (https://polyhaven.com/)."""
from pathlib import Path
import argparse, io, json, urllib.request, zipfile
from PIL import Image, ImageOps, ImageStat
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"assets/materials"
MANIFEST=ROOT/"src/assets/photo-materials.js"
ROLES={"plastic":"anti_skid_tiles","concrete":"concrete_layers_02","granite":"granite_tile_02","grass":"grass_ground","transition":"grassy_cobblestone","litter":"leaves_forest_ground"}
def download(url):
    req=urllib.request.Request(url,headers={"User-Agent":"ZhiyuanLakeRebuild/1.0 (offline asset installer)"})
    with urllib.request.urlopen(req,timeout=90) as r: return r.read()
# API channel keys differ from filename suffixes (Diffuse vs diff, Rough vs rough).
MAP_ALIASES = {
    "diff": ("Diffuse", "diff", "Albedo", "BaseColor", "Color", "col"),
    "nor_gl": ("nor_gl", "NormalGL", "Normal_GL"),
    "rough": ("Rough", "rough", "Roughness"),
}

def select_file(files, name):
    if isinstance(files.get("data"), dict):
        files = files["data"]
    keys = {str(k).casefold(): k for k in files}
    for alias in MAP_ALIASES.get(name, (name,)):
        key = keys.get(alias.casefold())
        if key is None or not isinstance(files[key], dict):
            continue
        group = files[key]
        resolutions = {str(k).casefold(): k for k in group}
        formats = ("jpg", "jpeg", "png", "webp") if name == "diff" else ("png", "jpg", "jpeg", "webp")
        for size in ("1k", "2k", "4k", "512", "8k"):
            variants = group.get(resolutions.get(size), {})
            if not isinstance(variants, dict):
                continue
            format_keys = {str(k).casefold(): k for k in variants}
            for fmt in formats:
                item = variants.get(format_keys.get(fmt), {})
                if isinstance(item, dict) and item.get("url"):
                    return key, size, fmt, item["url"]
    raise RuntimeError(
        "No supported file for " + name
        + "; API keys: " + ", ".join(map(str, files))
        + "; candidate variants: "
        + str({k: {s: list(v) if isinstance(v, dict) else type(v).__name__
                   for s, v in files[k].items()}
               for k in files if str(k).casefold() in
               {x.casefold() for x in MAP_ALIASES.get(name, (name,))}
               and isinstance(files[k], dict)})
    )

def load(files, name):
    key, size, fmt, url = select_file(files, name)
    print("  ", key, size, fmt, url, flush=True)
    with Image.open(io.BytesIO(download(url))) as im:
        return im.copy()

def resize(im,crop=None):
    if crop:
        w,h=im.size
        im=im.crop(tuple(round(x*d) for x,d in zip(crop,(w,h,w,h))))
        # Mirror a crop to preserve continuous values at tile boundaries.
        im=im.resize((256,256),Image.Resampling.LANCZOS)
        out=Image.new(im.mode,(512,512))
        out.paste(im,(0,0));out.paste(ImageOps.mirror(im),(256,0))
        out.paste(ImageOps.flip(im),(0,256))
        out.paste(ImageOps.flip(ImageOps.mirror(im)),(256,256))
        return out
    return im.resize((512,512),Image.Resampling.LANCZOS)
def lawn_color():
    url="https://ambientcg.com/get?file=Grass004_1K-JPG.zip"
    with zipfile.ZipFile(io.BytesIO(download(url))) as archive:
        with archive.open("Grass004_1K-JPG_Color.jpg") as f:
            return Image.open(f).convert("RGB")

def pack(role,diff,nor=None,rough=None,crop=None,macro=None):
    rgb=resize(diff.convert("RGB"),crop)
    if role=="grass":
        # Preserve RGB precision in browser decoders that premultiply alpha.
        # A=128 represents mean green at the larger, worn-ground scale.
        g=resize((macro if macro is not None else diff).convert("RGB")).getchannel("G")
        mean=ImageStat.Stat(g).mean[0]
        rgb.putalpha(g.point(lambda x:max(64,min(235,round(128+1.7*(x-mean))))))
        return rgb
    if role!="plastic": return rgb.convert("RGBA")
    lum=ImageOps.grayscale(rgb); mean=ImageStat.Stat(lum).mean[0]
    lum=lum.point(lambda x:max(0,min(255,round(128+(x-mean)*.85))))
    if nor is not None: nx,ny,_=resize(nor.convert("RGB"),crop).split()
    else: nx=ny=Image.new("L",(512,512),128)
    r=resize(rough.convert("L"),crop) if rough is not None else Image.new("L",(512,512),165)
    return Image.merge("RGBA",(lum,nx,ny,r))
def local_maps(folder):
    def find(stem,required=False):
        for suffix in (".png",".jpg",".jpeg",".webp"):
            p=folder/(stem+suffix)
            if p.is_file():
                with Image.open(p) as im:return im.copy()
        if required:raise FileNotFoundError(folder/(stem+".png"))
        return None
    return find("color",True),find("normal_gl"),find("roughness")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--local-dir",type=Path,help="Per-role folders with color.png and optional normal_gl.png, roughness.png")
    p.add_argument("--roles",nargs="+",choices=list(ROLES),default=list(ROLES))
    args=p.parse_args()
    text=MANIFEST.read_text(encoding="utf-8")
    prefix="const photoMaterialSources="
    a=text.index(prefix)+len(prefix);b=text.index(";",a)
    manifest=json.loads(text[a:b])
    OUT.mkdir(parents=True,exist_ok=True)
    sources_path=OUT/"sources.json"
    sources=json.loads(sources_path.read_text(encoding="utf-8")) if sources_path.exists() else {}
    failures=[]
    for role in args.roles:
        try:
            asset=ROLES[role];folder=args.local_dir/role if args.local_dir else None
            if folder and folder.is_dir():
                diff,nor,rough=local_maps(folder);crop=None
                source={"source":"user supplied; verify rights and scale","folder":str(folder)}
            else:
                print("Powered by Poly Haven:",role,asset,flush=True)
                files=json.loads(download("https://api.polyhaven.com/files/"+asset))
                diff=load(files,"diff");nor=rough=None
                if role=="plastic":nor=load(files,"nor_gl");rough=load(files,"rough")
                crop=(.375,.375,.625,.625) if role=="granite" else None
                source={"source":"https://polyhaven.com/a/"+asset,"license":"CC0","crop":crop}
                if role=="plastic":source["note"]="Anti-skid rubber surrogate, not actual HDPE pontoon."
            macro=None
            if role=="grass" and not (folder and folder.is_dir()):
                macro,diff=diff,lawn_color()
                source["macro"]=source["source"]
                source["source"]="https://ambientcg.com/view?id=Grass004"
                source["channels"]="RGB short lawn, A centred Grass Ground green channel"
            result=pack(role,diff,nor,rough,crop,macro)
            target=OUT/(role+".png");temp=OUT/(role+".tmp.png")
            result.save(temp,optimize=True);temp.replace(target)
            manifest[role]=target.relative_to(ROOT).as_posix();sources[role]=source
            print("OK",role,target.stat().st_size,flush=True)
        except Exception as e:
            failures.append(role);print("FAILED",role,str(e),flush=True)
    MANIFEST.write_text(text[:a]+json.dumps(manifest,ensure_ascii=False,separators=(",",":"))+text[b:],encoding="utf-8")
    sources_path.write_text(json.dumps(sources,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    if failures:raise SystemExit("Failed: "+", ".join(failures)+"; re-run with --roles. Successful assets retained.")
if __name__=="__main__":main()

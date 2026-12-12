"""Bake optional 512px CC0 materials. Powered by Poly Haven (https://polyhaven.com/)."""
from pathlib import Path
import argparse, io, json, urllib.request
from PIL import Image, ImageOps, ImageStat
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"assets/materials"
MANIFEST=ROOT/"src/assets/photo-materials.js"
ROLES={"plastic":"anti_skid_tiles","concrete":"concrete_layers_02","granite":"granite_tile_02","grass":"grass_path_3","transition":"grassy_cobblestone"}
def download(url):
    req=urllib.request.Request(url,headers={"User-Agent":"ZhiyuanLakeRebuild/1.0 (offline asset installer)"})
    with urllib.request.urlopen(req,timeout=90) as r: return r.read()
def load(files,name):
    for size in ("1k","2k"):
        for fmt in ("jpg","png"):
            item=files.get(name,{}).get(size,{}).get(fmt,{})
            if isinstance(item,dict) and item.get("url"):
                with Image.open(io.BytesIO(download(item["url"]))) as im: return im.copy()
    raise RuntimeError("Missing 1k/2k JPG/PNG: "+name)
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
def pack(role,diff,nor=None,rough=None,crop=None):
    rgb=resize(diff.convert("RGB"),crop)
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
            result=pack(role,diff,nor,rough,crop)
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

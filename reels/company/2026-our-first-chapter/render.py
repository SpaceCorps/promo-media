from __future__ import annotations
import argparse, hashlib, json, math, subprocess
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont
import numpy as np

ROOT = Path(__file__).resolve().parent

def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))

def sha256_file(p):
    h = hashlib.sha256()
    with Path(p).open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def local(path):
    p = (ROOT / path).resolve()
    if not p.is_relative_to(ROOT):
        raise ValueError(f"asset must remain in this project: {path}")
    return p

def clamp(v): return max(0, min(1, v))
def ease(v):
    v = clamp(v)
    return v*v*(3-2*v)
def easeout(v): return 1-(1-clamp(v))**3
def mix(a,b,t): return a+(b-a)*t
def tween(a,b,t): return tuple(mix(x,y,t) for x,y in zip(a,b))

class Renderer:
    def __init__(self, manifest, assets=None, *, decode=True):
        self.m = read_json(manifest)
        self.assets = read_json(assets or ROOT/"assets.json")
        t = self.m["timeline"]
        self.w,self.h = t["render_size"]
        self.ow,self.oh = t["output_size"]
        self.sw,self.sh = self.w,t["stage_height"]
        self.fps = t["fps"]
        self.scene = float(t["scene_seconds"])
        self.hold = float(t["hold_seconds"])
        self.final = float(t["finale_seconds"])
        self.n = len(self.m["scenes"])
        self.last = self.n*self.scene
        self.duration = self.last+self.final
        self.frame_count = round(self.duration*self.fps)
        self.stage=(0,0,self.sw,self.sh)
        self.bg=self.m["palette"]["background"]
        self.fonts={}
        self.cache={}
        mosaic=self.m["mosaic"]
        self.extras=mosaic["extra_tiles"]
        tw,th=mosaic["tile_size"]; gap=mosaic["gap"]; ox,oy=mosaic["origin"]
        cols=mosaic["columns"]
        self.grid=[(ox+(i%cols)*(tw+gap),oy+(i//cols)*(th+gap),tw,th)
                   for i in range(self.n+len(self.extras))]
        self.tile_size=(tw,th)
        self.validate()
        if decode:
            # Cache decoded source clips and stills. Only video tracks are used.
            self.tiles=[self.source(i,self.hold).resize(self.tile_size,Image.Resampling.LANCZOS)
                        for i in range(self.n)]
            self.tiles += [self.photo(extra).resize(self.tile_size,Image.Resampling.LANCZOS)
                           for extra in self.extras]
            self.lower=[self.make_footer(scene) for scene in self.m["scenes"]]

    def validate(self):
        if not (0 < self.hold < self.scene and self.final > 0) or not self.n:
            raise ValueError("timeline must contain scenes, a shorter hold and a positive finale")
        if self.w!=1600 or self.h!=900 or self.sh!=800:
            raise ValueError("v1 layout is authored at 1600x900, stage height 800; edit renderer layout for other internal dimensions")
        ids=[s["id"] for s in self.m["scenes"]]+[s["id"] for s in self.extras]
        if len(set(ids))!=len(ids):raise ValueError("scene IDs must be unique")
        for x,y,w,h in self.grid:
            if x<0 or y<0 or x+w>self.w or y+h>self.h:raise ValueError("mosaic tile falls outside frame; adjust columns, tile size, gap/origin")
        for scene in self.m["scenes"]:
            sources=scene["sources"]
            ats=[s["at"] for s in sources]
            if not sources or ats[0]!=0 or ats!=sorted(set(ats)) or ats[-1]>self.hold:
                raise ValueError(f"{scene['id']}: first cut at 0, later cuts ordered within hold")
            for s in sources:self.validate_source(s)
        for s in self.extras:self.validate_source(s)
        for weight,p in self.m["fonts"].items():
            if not local(p).is_file():raise ValueError(f"missing font {weight}")
        return self

    def validate_source(self,s):
        a=self.assets["assets"].get(s["asset"])
        if a is None:raise ValueError(f"unknown source: {s['asset']}")
        f=local(a["path"])
        if not f.is_file():raise ValueError(f"missing source: {f.name}")
        if a["kind"]=="image":
            if s.get("fit","contain") not in {"contain","cover","top"}:raise ValueError("unsupported fit")
        elif a["kind"]=="video":
            if s["start"]<0 or s["duration"]<=0 or len(s["crop"])!=4 or any(type(v) is not int or v<0 for v in s["crop"]) or not all(s["crop"][:2]):
                raise ValueError("invalid video parameters")
        else:raise ValueError("unsupported media kind")

    def verify_assets(self):
        # Validate all vendored assets; variant manifests may add paths + SHA in assets.json.
        for key,a in self.assets["assets"].items():
            p=local(a["path"])
            if sha256_file(p)!=a["sha256"]:raise ValueError(f"SHA256 mismatch: {key}")
            if a["kind"]=="video":
                j=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","json",str(p)]))
                if [s["codec_type"] for s in j["streams"]]!=["video"]:
                    raise ValueError(f"expected exactly one picture track and no audio: {key}")
        for p,digest in self.assets.get("fonts",{}).items():
            if sha256_file(local(p))!=digest:raise ValueError(f"font checksum mismatch: {p}")

    def font(self,size,weight="Regular"):
        key=(size,weight)
        if key not in self.fonts:self.fonts[key]=ImageFont.truetype(str(local(self.m["fonts"][weight])),size)
        return self.fonts[key]

    def txt(self,d,p,s,size=40,color="foreground",weight="Regular",anchor="lt"):
        d.text(tuple(p),s,font=self.font(size,weight),fill=self.m["palette"][color],anchor=anchor)

    def photo(self,source):
        a=self.assets["assets"][source["asset"]]
        mode=source.get("fit","contain")
        key=("image",source["asset"],mode)
        if key not in self.cache:
            im=Image.open(local(a["path"])).convert("RGB")
            if mode=="cover":result=ImageOps.fit(im,(self.sw,self.sh),Image.Resampling.LANCZOS)
            elif mode=="top":result=ImageOps.fit(im,(self.sw,self.sh),Image.Resampling.LANCZOS,centering=(.5,0))
            else:
                im.thumbnail((self.sw,self.sh),Image.Resampling.LANCZOS)
                result=Image.new("RGB",(self.sw,self.sh),self.bg)
                result.paste(im,((self.sw-im.width)//2,(self.sh-im.height)//2))
            self.cache[key]=result
        return self.cache[key]

    def video(self,source):
        a=self.assets["assets"][source["asset"]]
        key=("video",source["asset"],source["start"],source["duration"],tuple(source["crop"]))
        if key not in self.cache:
            crop=":".join(str(v) for v in source["crop"])
            vf=f"crop={crop},fps={self.fps},scale={self.sw}:{self.sh}"
            cmd=["ffmpeg","-hide_banner","-loglevel","error","-ss",str(source["start"]),"-i",str(local(a["path"])),"-t",str(source["duration"]),"-an","-vf",vf,"-f","rawvideo","-pix_fmt","rgb24","-"]
            raw=subprocess.check_output(cmd)
            self.cache[key]=np.frombuffer(raw,np.uint8).reshape((-1,self.sh,self.sw,3))
            if not len(self.cache[key]):raise ValueError(f"video has no decoded frames: {source['asset']}")
        return self.cache[key]

    def source(self,i,seconds):
        scene=self.m["scenes"][i]
        s=next(s for s in reversed(scene["sources"]) if s["at"]<=seconds)
        if self.assets["assets"][s["asset"]]["kind"]=="image":return self.photo(s)
        frames=self.video(s)
        k=min(len(frames)-1,max(0,int((seconds-s["at"])*self.fps)))
        return Image.fromarray(frames[k])

    @staticmethod
    def draw_img(frame,im,rect):
        x,y,w,h=[round(k) for k in rect]
        if w<1 or h<1:return
        if im.size!=(w,h):im=im.resize((w,h),Image.Resampling.BILINEAR)
        frame.paste(im,(x,y))

    def tile(self,frame,i):
        self.draw_img(frame,self.tiles[i],self.grid[i])

    def make_footer(self,scene):
        panel=Image.new("RGB",(self.w,self.h-self.sh),self.bg)
        d=ImageDraw.Draw(panel)
        self.txt(d,(42,22),scene["title"],51,"foreground","Medium")
        if scene.get("description"):
            self.txt(d,(1558,42),scene["description"],24,"muted","Regular","rt")
        return panel

    def footer(self,frame,i,alpha=1,dy=0):
        if alpha<=0:return
        panel=self.lower[i]
        if alpha<.999:panel=Image.blend(Image.new("RGB",panel.size,self.bg),panel,alpha)
        frame.paste(panel,(0,self.sh+round(dy)))

    def final_text(self,frame,alpha):
        if alpha<=0:return
        panel=Image.new("RGB",(self.m["mosaic"]["origin"][0],self.h),self.bg)
        d=ImageDraw.Draw(panel)
        for line in self.m["title"]["lines"]:
            self.txt(d,line["pos"],line["text"],line["size"],line["color"],line["weight"])
        if alpha<.999:panel=Image.blend(Image.new("RGB",panel.size,self.bg),panel,alpha)
        frame.paste(panel,(0,0))

    def render(self,t):
        fr=Image.new("RGB",(self.w,self.h),self.bg)
        if t<self.last:
            i=min(self.n-1,int(t/self.scene)); sec=t-i*self.scene
            if sec<self.hold:
                if i==0 or sec>.20:
                    self.draw_img(fr,self.source(i,sec),self.stage)
                    self.footer(fr,i,1)
                else:
                    for j in range(i):self.tile(fr,j)
                    a=mix(.18,1,easeout(sec/.20))
                    self.draw_img(fr,self.source(i,sec),tween(self.grid[i],self.stage,a))
                    self.footer(fr,i,ease(sec/.16),12*(1-a))
            else:
                trans=(sec-self.hold)/(self.scene-self.hold)
                for j in range(i):self.tile(fr,j)
                a=ease(trans/.93)
                self.draw_img(fr,self.source(i,self.hold),tween(self.stage,self.grid[i],a))
                if trans<.32:self.footer(fr,i,1-ease(trans/.32))
                if i<self.n-1 and trans>.73:
                    b=ease((trans-.73)/.27)*.18
                    self.draw_img(fr,self.source(i+1,0),tween(self.grid[i+1],self.stage,b))
        else:
            f=t-self.last
            for i in range(self.n):self.tile(fr,i)
            for i in range(self.n,len(self.tiles)):
                a=easeout((f-.07-(i-self.n)*.10)/.65)
                x,y,w,h=self.grid[i]
                self.draw_img(fr,self.tiles[i],tween((self.w+10,y,w,h),self.grid[i],a))
            self.final_text(fr,easeout((f-.32)/.72))
        return fr

    def render_video(self,out,start=0,end=None):
        out=Path(out).resolve()
        if out.exists():raise FileExistsError(f"refusing to overwrite {out}; choose a new output name")
        out.parent.mkdir(parents=True,exist_ok=True)
        a=round(start*self.fps); b=self.frame_count if end is None else round(end*self.fps)
        if not 0<=a<b<=self.frame_count:raise ValueError("invalid render range")
        cmd=["ffmpeg","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{self.w}x{self.h}","-r",str(self.fps),"-i","-","-an","-vf",f"scale={self.ow}:{self.oh}:flags=lanczos","-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart","-threads","4","-n",str(out)]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for k in range(a,b):p.stdin.write(self.render(k/self.fps).tobytes())
        finally:
            p.stdin.close(); p.wait()
        if p.returncode:raise RuntimeError(f"ffmpeg failed ({p.returncode})")
        print(f"rendered {b-a} frames; {(b-a)/self.fps:.3f}s: {out}")

    def verify_reference(self,reference):
        ref=read_json(reference)
        if self.frame_count!=ref["frame_count"] or self.fps!=ref["fps"] or (self.ow,self.oh)!=tuple(ref["output_size"]):
            raise ValueError("timeline differs from approved reference")
        fails=[]
        for item in ref["sample_raw_frame_sha256"]:
            k=item["frame"]
            actual=hashlib.sha256(self.render(k/self.fps).tobytes()).hexdigest()
            if actual!=item["sha256"]:fails.append(k)
        if fails:raise ValueError(f"raw reference frame mismatch at {fails}; compare dependency versions before changing design")
        print(f"PASS: {len(ref['sample_raw_frame_sha256'])} exact raw reference frames; {self.frame_count} frames, {self.frame_count/self.fps:.2f}s")

def main():
    parser=argparse.ArgumentParser(description="Reproduce or vary the approved 2026 SpaceCorps LinkedIn reel (silent)")
    parser.add_argument("--manifest",type=Path,default=ROOT/"project.json")
    parser.add_argument("--assets",type=Path,default=ROOT/"assets.json")
    parser.add_argument("--check",action="store_true",help="verify source checksums, duration, layout and video-only tracks without rendering")
    parser.add_argument("--verify-reference",action="store_true",help="render only original hashed reference frames")
    parser.add_argument("--stills",help="comma-separated seconds")
    parser.add_argument("--stills-dir",type=Path,default=ROOT/"out"/"proof")
    parser.add_argument("--output",type=Path,help="new output MP4 (will never overwrite)")
    parser.add_argument("--start",type=float,default=0,help="preview range start seconds")
    parser.add_argument("--end",type=float,help="preview range end seconds")
    args=parser.parse_args()
    if not (args.check or args.verify_reference or args.stills or args.output):
        parser.error("choose --check, --verify-reference, --stills or --output")
    r=Renderer(args.manifest,args.assets,decode=bool(args.verify_reference or args.stills or args.output))
    r.verify_assets()
    if args.check:print(f"PASS: checksums, video-only assets, project layout; {r.frame_count} frames, {r.frame_count/r.fps:.2f}s")
    if args.verify_reference:r.verify_reference(ROOT/"reference.json")
    if args.stills:
        args.stills_dir.mkdir(parents=True,exist_ok=True)
        for t in map(float,args.stills.split(",")):
            if not 0<=t<r.frame_count/r.fps:raise ValueError("still time outside timeline")
            dest=args.stills_dir/f"frame-{round(t*r.fps):04}.png"
            if dest.exists():raise FileExistsError(dest)
            r.render(t).save(dest)
    if args.output:r.render_video(args.output,args.start,args.end)

if __name__=="__main__":main()

"""Clock page shared by the server, the client and the scripted pilots (warp.c)."""
import mmap,struct,time,os,ctypes
_l=ctypes.CDLL(None,use_errno=True)
class TS(ctypes.Structure): _fields_=[('s',ctypes.c_long),('n',ctypes.c_long)]
def _raw(c):  # vdso-free true clock: asm-level syscall is not interposed inside libc's own /proc uptime, so read it through clock id tricks
    t=TS(); _l.__getattr__  # noqa
    _raw.f(c,ctypes.byref(t)); return t.s*10**9+t.n
_raw.f=ctypes.CDLL('libc.so.6').clock_gettime  # libc's own symbol, not the preloaded one
class Page:
    def __init__(s,path,w=1.0,create=False):
        if create:
            with open(path,'wb') as f: f.write(b'\0'*4096)
        s.fd=os.open(path,os.O_RDWR); s.m=mmap.mmap(s.fd,4096); s.path=path
        if create:
            r=(_raw(0),_raw(1)); s.put(w,r,r)
    def get(s): q,w,a,b,c,d=struct.unpack_from('<Qdqqqq',s.m,0); return w,(a,b),(c,d)
    def put(s,w,r,f):
        q=struct.unpack_from('<Q',s.m,0)[0]; struct.pack_into('<Q',s.m,0,q+1); struct.pack_into('<dqqqq',s.m,8,w,*r,*f); struct.pack_into('<Q',s.m,0,q+2)
    def speed(s,w):
        w0,r0,f0=s.get(); r=(_raw(0),_raw(1)); s.put(w,r,tuple(int(f0[i]+(r[i]-r0[i])/w0) for i in (0,1)))

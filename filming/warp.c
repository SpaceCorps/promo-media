// LD_PRELOAD: run a process's clock at 1/WARP of wall speed (monotonic+realtime), scaling waits to match.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <time.h>
#include <stdlib.h>
#include <stdarg.h>
#include <poll.h>
#include <pthread.h>
#include <sys/epoll.h>
#include <sys/syscall.h>
#include <sys/time.h>
#include <linux/futex.h>
#include <unistd.h>
#include <errno.h>
typedef long long ll;
#include <sys/mman.h>
#include <fcntl.h>
// shared page: seq, W, real origin[2], fake origin[2]; the director rewrites it to change speed without a jump
struct pg{volatile unsigned long seq; volatile double w; volatile ll r[2], f[2];};
static struct pg dflt, *P=&dflt;
static struct pg snap(void){struct pg s; unsigned long a; do{a=__atomic_load_n(&P->seq,__ATOMIC_ACQUIRE); s=*P; __atomic_thread_fence(__ATOMIC_ACQUIRE);}while((a&1)||a!=P->seq); return s;}
#define W (snap().w)
static long raw(long n,long a,long b,long c,long d,long e,long f){
  long r; register long r10 asm("r10")=d; register long r8 asm("r8")=e; register long r9 asm("r9")=f;
  asm volatile("syscall":"=a"(r):"a"(n),"D"(a),"S"(b),"d"(c),"r"(r10),"r"(r8),"r"(r9):"rcx","r11","memory");
  return r;}
static int (*vd)(clockid_t,struct timespec*);
static ll rd(int c){struct timespec t; if(vd) vd(c,&t); else raw(SYS_clock_gettime,c,(long)&t,0,0,0,0); return t.tv_sec*1000000000LL+t.tv_nsec;}
__attribute__((constructor(101))) static void init(void){
  vd=dlsym(RTLD_NEXT,"clock_gettime");
  dflt.w=1; const char*n=getenv("WARP_SHM");
  if(n){int fd=open(n,O_RDONLY); if(fd>=0){void*m=mmap(0,sizeof(struct pg),PROT_READ,MAP_SHARED,fd,0); if(m!=MAP_FAILED)P=m; close(fd);}} }
static int idx(int c){ return (c==0||c==5)?0:(c==1||c==4||c==6||c==7)?1:-1;}
static ll fk(int i,ll t){struct pg s=snap(); return s.f[i]+(ll)((t-s.r[i])/s.w);}
static ll un(int i,ll t){struct pg s=snap(); return s.r[i]+(ll)((t-s.f[i])*s.w);}
int clock_gettime(clockid_t c,struct timespec*t){int i=idx(c); if(i<0) return vd?vd(c,t):(int)raw(SYS_clock_gettime,c,(long)t,0,0,0,0);
  ll v=fk(i,rd(i)); t->tv_sec=v/1000000000LL; t->tv_nsec=v%1000000000LL; return 0;}
int gettimeofday(struct timeval*t,void*z){struct timespec s; clock_gettime(0,&s); t->tv_sec=s.tv_sec; t->tv_usec=s.tv_nsec/1000; return 0;}
time_t time(time_t*p){struct timespec s; clock_gettime(0,&s); if(p)*p=s.tv_sec; return s.tv_sec;}
static struct timespec mk(ll v){ if(v<0)v=0; struct timespec t={v/1000000000LL,v%1000000000LL}; return t;}
static ll ns(const struct timespec*t){return t->tv_sec*1000000000LL+t->tv_nsec;}
int clock_nanosleep(clockid_t c,int fl,const struct timespec*r,struct timespec*m){int i=idx(c); struct timespec t= (fl&TIMER_ABSTIME)? mk(un(i<0?1:i,ns(r))):mk(ns(r)*W);
  long x=raw(SYS_clock_nanosleep,i==0?0:1,fl,(long)&t,(long)m,0,0); return -x;}
int nanosleep(const struct timespec*r,struct timespec*m){int e=clock_nanosleep(1,0,r,m); if(e){errno=e;return -1;} return 0;}
int usleep(useconds_t u){struct timespec t=mk(u*1000LL); return nanosleep(&t,0);}
static int ms(int t){return t<=0?t:(int)(t*W+0.5);}
#define RET(x) do{long r_=(x); if(r_<0){errno=-r_;return -1;} return r_;}while(0)
int epoll_wait(int e,struct epoll_event*v,int n,int t){RET(raw(SYS_epoll_wait,e,(long)v,n,ms(t),0,0));}
int poll(struct pollfd*f,nfds_t n,int t){RET(raw(SYS_poll,(long)f,n,ms(t),0,0,0));}
int pthread_cond_timedwait(pthread_cond_t*c,pthread_mutex_t*m,const struct timespec*a){
  static int(*f)(pthread_cond_t*,pthread_mutex_t*,clockid_t,const struct timespec*); if(!f) f=dlsym(RTLD_NEXT,"pthread_cond_clockwait");
  // the clock of the cond is unknown: a small value is monotonic
  ll v=ns(a); int i= v< 1000000000LL*1000000000LL ?1:0; struct timespec t=mk(un(i,v)); return f(c,m,i?CLOCK_MONOTONIC:CLOCK_REALTIME,&t);}
int pthread_cond_clockwait(pthread_cond_t*c,pthread_mutex_t*m,clockid_t k,const struct timespec*a){return pthread_cond_timedwait(c,m,a);}
long syscall(long n,...){va_list l; va_start(l,n); long a[6]; for(int i=0;i<6;i++)a[i]=va_arg(l,long); va_end(l); struct timespec t;
  if(n==SYS_futex&&a[3]){int op=a[1]&FUTEX_CMD_MASK; if(op==FUTEX_WAIT){t=mk(ns((void*)a[3])*W);a[3]=(long)&t;}
    else if(op==FUTEX_WAIT_BITSET){int i=(a[1]&FUTEX_CLOCK_REALTIME)?0:1; t=mk(un(i,ns((void*)a[3])));a[3]=(long)&t;}}
  RET(raw(n,a[0],a[1],a[2],a[3],a[4],a[5]));}

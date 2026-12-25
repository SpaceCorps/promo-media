// node film.mjs still | node film.mjs OUTDIR : steps slots.html frame by frame into one mp4 per scene
import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import fs from 'node:fs';import http from 'node:http';
const require=createRequire(import.meta.url),{chromium}=require('playwright');const dir=new URL('.',import.meta.url).pathname;
const s=http.createServer((q,r)=>{const u=decodeURI(q.url);fs.readFile(u.endsWith('.woff2')?dir+'../../../reel-editor/fonts'+u:dir+u,(e,d)=>{r.writeHead(e?404:200,{'content-type':q.url.endsWith('html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log(String(e)));
await p.goto(`http://localhost:${s.address().port}/slots.html`);await p.evaluate(()=>load());const L=await p.evaluate(()=>lens()),shot=(k,t)=>p.evaluate(([k,t])=>{draw(k,t);return c.toDataURL('image/jpeg',.95).slice(23)},[k,t]).then(x=>Buffer.from(x,'base64'));
if(process.argv[2]==='still'){let i=0;for(const [k,t] of [['own',.9],['plug',1.15],['plug',3.2],['shield',2],['engine',2],['drone',2.9]])fs.writeFileSync(`/tmp/sk${i++}.jpg`,await shot(k,t))}
else for(const k in L){const f=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate','30','-i','-','-c:v','libx264','-crf','14','-preset','veryfast','-pix_fmt','yuv420p',`${process.argv[2]}/slot_${k}.mp4`],{stdio:['pipe','inherit','inherit']});
 for(let i=0;i<L[k]*30+6;i++)if(!f.stdin.write(await shot(k,i/30)))await new Promise(r=>f.stdin.once('drain',r));f.stdin.end();await new Promise(r=>f.on('close',r));console.log(k)}
await b.close();s.close();

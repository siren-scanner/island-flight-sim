// writes raw rgb equirectangular picture of the planet
const W=require('./js/terrain.js'),w=+process.argv[2],h=w/2,fs=require('fs'),B=Buffer.alloc(w*h*3),r0=+process.argv[4]||0,r1=+process.argv[5]||h;
const at=(lat,lon)=>{const p=W.dir(lat,lon),c=W.toChart(W.regions[0],p);if(Math.abs(c[0])<11900&&Math.abs(c[1])<11900&&p[2]>.9){W.found.dry=.35;return W.height(c[0],c[1],0)}return W.land(p)};
const t0=Date.now();for(let j=r0;j<r1;j++){for(let i=0;i<w;i++){const lat=90-(j+.5)/h*180,lon=(i+.5)/w*360-180,p=W.dir(lat,lon),y=at(lat,lon),dry=W.found.dry;let c;
if(y<0){const k=Math.min(-y/60,1);c=[34-22*k,132-66*k,146-54*k];const cold=Math.abs(p[1]);const ice=W.smooth(.955,.975,cold+W.f3(p,20,3)*.04);c=c.map((v,q)=>v+([226,236,242][q]-v)*ice)}else{const e=180/h*.9,gy=(at(lat-e,lon)-y)/(e*Math.PI/180*2e5),gx=(at(lat,lon+e)-y)/(e*Math.PI/180*2e5);const n=W.f3(p,60,3);c=W.tint(p,y,Math.hypot(gx,gy)*1.5,dry,n*1.3);const s=W.clamp(1+(gx+gy)*-3.2,.55,1.35);c=c.map(v=>v*s)}
for(let q=0;q<3;q++)B[(j*w+i)*3+q]=Math.max(0,Math.min(255,c[q]))}}
fs.writeFileSync(process.argv[3],B.subarray(r0*w*3,r1*w*3));console.log(Date.now()-t0,'ms')

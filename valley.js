// Valley scene: endless autumn valley, original ship and pursuers. Needs THREE (r147 UMD) and WebGL 2.
// Units are metres. You fly along the valley: "u" is the distance from its centre line, z falls as you go.
const TUNE = {
  cruise: 130, boost: 250,         // forward speed, m/s
  strafeX: 62, strafeY: 42,        // sideways and vertical speed at full stick
  bank: 1.05, pitch: 0.36,         // radians at full stick
  floorClear: 5, ceiling: 260,     // flight limits over the ground
  chaseBack: 24, chaseUp: 5.5,     // camera
  fov: 56, fovBoost: 74,
  chunk: 256, chunks: 24, chunksPhone: 19, behind: 8, // terrain tiles along the path, and how many stay behind you
  trees: 5200, treesPhone: 2900,   // per tile
  near: 70,                        // inside this radius trees are full 3D
  shutter: 1 / 60,                 // motion blur exposure, seconds
  lowOver: 10, treeOver: 48,       // flight line above the stream and above forested ground: crown height, on purpose
  glide: 1.5,                      // seconds of terrain averaged into the flight line
  washRadius: 26, wash: 1,         // how far and how hard passing craft shake the forest
  cloudBase: 540, cloudDepth: 950, // metres
  haze: 0.00062                    // haze density per metre
};
const PAL = { // sRGB, display colours
  spruce:'#2e3329', gold:'#9c8044', orange:'#85603a', lime:'#6c683c', red:'#70392e', brush:'#80683a',
  bolt:'#4dff3a', hull:'#a79f91', trim:'#2b525b', foe:'#34373c'
};
// Every visual setting as a plain number. Valley.create reads these; the page's Options panel writes them
const QUALITY = {
  low:    {trees:1300,near:26,nn:55, view:14,cloud:16,cloudL:1,cloudDiv:5,vf:10,fog:4, cs:128,hull:0,   refl:0, wave:2,rays:0, lazy:6,taps:5, fire:14,vols:2,fx:0,msaa:0},
  medium: {trees:2300,near:42,nn:115,view:17,cloud:28,cloudL:2,cloudDiv:4,vf:16,fog:8, cs:192,hull:384, refl:9, wave:3,rays:10,lazy:4,taps:7, fire:22,vols:3,fx:0,msaa:0},
  high:   {trees:3600,near:58,nn:240,view:20,cloud:40,cloudL:3,cloudDiv:4,vf:24,fog:9, cs:288,hull:640, refl:17,wave:3,rays:18,lazy:3,taps:11,fire:32,vols:6,fx:1,msaa:0},
  ultra:  {trees:5200,near:72,nn:420,view:24,cloud:58,cloudL:4,cloudDiv:3,vf:36,fog:12,cs:384,hull:1024,refl:26,wave:4,rays:26,lazy:1,taps:16,fire:46,vols:9,fx:1,msaa:4}
};
const Valley = (() => {
const TAU = Math.PI*2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const sm = (a,b,x) => { x = clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); };
const lin = h => new THREE.Color(h).convertSRGBToLinear();
const rng = s => () => (s = (s*16807)%2147483647)/2147483647;
const h2 = (i,j) => { let n = (Math.imul(i,374761393)+Math.imul(j,668265263))|0; n = Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967296; };
const noise = (x,y) => { const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);
  const a=h2(i,j),b=h2(i+1,j),c=h2(i,j+1),d=h2(i+1,j+1); return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; };
const fbm = (x,y,o) => { let s=0,a=.5,n=0; for(let k=0;k<o;k++){ s+=a*noise(x+k*17.3,y-k*9.1); n+=a; a*=.5; x*=2.03; y*=2.03; } return s/n; };
const SUN = new THREE.Vector3(-.60,.50,-.60).normalize(); // ahead and to the left: right-hand slope glows, and bends swing the sun into frame

/* ---------- Shape of the land ---------- */
const centre = z => 215*Math.sin(z*.00165)+48*Math.sin(z*.0049+1);
const bend = z => 215*.00165*Math.cos(z*.00165)+48*.0049*Math.cos(z*.0049+1);
const CLIFF = 250;                                          // horizontal depth of the rock face
function profile(z,s){ const k=s>0?70:0;
  return { W: 300+240*(fbm(z/360+k,k,2)-.5)+44*(noise(z/64,k+3)-.5)+14*(noise(z/19,k+5)-.5),
    H: 380+420*(fbm(z/520+k,k+8,2)-.28), n2: noise(z/47,k+11)-.5, n3: noise(z/33,k+15)-.5, k }; }
function height(P,d,x,z){
  const a=Math.min(d/P.W,1); let h=.4*P.W*Math.pow(a,1.45);
  h+=((fbm(x/90,z/90,3)-.5)*38+(noise(x/21,z/21)-.5)*6)*a;
  if(d<27) h=lerp(-1.8,h,sm(15.5,27,d));   // the river lies dead level, banks rise from it
  if(d>P.W){ const t=(d-P.W)/CLIFF;
    const zz=z+d*.8, b1=1-Math.abs(2*noise(zz/92,P.k+21)-1), b2=1-Math.abs(2*noise(zz/31,P.k+27)-1), g=t+((b1-.5)*.4+(b2-.5)*.15)*Math.min(1,t*4);   // buttresses and gullies
    h+=P.H*(.17*sm(0,.24,t)+.33*sm(.1,.4,g)+.13*Math.min(t,1)+.23*sm(.44,.66,g+P.n2*.2)+.14*sm(.72,.95,g+P.n3*.2));
    h+=((fbm(x/44,z/44,3)-.5)*78+(noise(x/11,z/11)-.5)*11)*Math.min(1,t*3);
    const e=d-P.W-CLIFF; if(e>0){ const g=1-Math.abs(2*fbm(x/300,z/300,3)-1); h+=e*(.12+.75*g*g); } }
  return h; }
const ground = (x,z) => { const u=x-centre(z), s=u<0?-1:1; return height(profile(z,s),Math.abs(u),x,z); };
function coarse(x,z){ const u=x-centre(z),k=u>0?70:0,W=300+240*(noise(z/360+k,k)-.5)*.9,d=Math.abs(u);
  return .4*W*Math.pow(Math.min(d/W,1),1.45)+(380+420*(noise(z/520+k,k+8)-.28))*sm(0,1,(d-W)/CLIFF)*.92; }
function sunlit(x,y,z){ let v=1; const g=SUN.y/Math.hypot(SUN.x,SUN.z),ux=SUN.x/Math.hypot(SUN.x,SUN.z),uz=SUN.z/Math.hypot(SUN.x,SUN.z);
  for(let i=1;i<10;i++){ const L=16*i*i*.72+20; v=Math.min(v,.5+(y+14+L*g-coarse(x+ux*L,z+uz*L))/(10+L*.09)); } return clamp(v,0,1); }

/* ---------- Textures, all painted at load ---------- */
function dataTex(d,w,h,o={}){ const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat); t.wrapS=t.wrapT=o.clamp?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter; t.minFilter=o.nomip?THREE.LinearFilter:THREE.LinearMipmapLinearFilter; t.generateMipmaps=!o.nomip; t.anisotropy=o.aniso||1; t.needsUpdate=true; return t; }
function pnoise(x,y,p,s){ const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),m=q=>((q%p)+p)%p;
  const a=h2(m(i)+s,m(j)),b=h2(m(i+1)+s,m(j)),c=h2(m(i)+s,m(j+1)),d=h2(m(i+1)+s,m(j+1)); return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; }
const pfbm=(x,y,p,o,s)=>{ let r=0,a=.5,n=0; for(let k=0;k<o;k++){ r+=a*pnoise(x*p,y*p,p,s+k*101); n+=a; a*=.55; p*=2; } return r/n; };
// R,G soft noise at two seeds, B,A white noise laid out for cheap 3D lookups
function noiseTex(){ const N=256,d=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){ const o=(j*N+i)*4; d[o]=255*clamp((pfbm(i/N,j/N,4,6,1)-.5)*1.5+.5,0,1); d[o+1]=255*clamp((pfbm(i/N,j/N,4,6,900)-.5)*1.5+.5,0,1);
    d[o+2]=255*h2(i,j+5000); d[o+3]=255*h2((i+37)&255,((j+17)&255)+5000); }
  return dataTex(d,N,N); }
// Fractured rock: RG normal, B height, A crack
function rockTex(){ const N=512,H=new Float32Array(N*N),K=new Float32Array(N*N);
  const vor=(x,y,p,s)=>{ x*=p;y*=p; const i=Math.floor(x),j=Math.floor(y); let a=9,b=9,h=0;
    for(let m=-1;m<2;m++)for(let n=-1;n<2;n++){ const ci=((i+n)%p+p)%p+s,cj=((j+m)%p+p)%p,dx=i+n+h2(ci,cj)-x,dy=j+m+h2(ci,cj+777)-y,q=dx*dx+dy*dy;
      if(q<a){ b=a;a=q;h=(h2(ci,cj+99)-.5)+dx*(h2(ci,cj+55)-.5)*1.7+dy*(h2(ci,cj+33)-.5)*1.7; } else if(q<b)b=q; }
    return [h,Math.sqrt(b)-Math.sqrt(a)]; };
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){ const x=i/N,y=j/N,w=(pfbm(x,y,6,3,40)-.5)*.07,a=vor(x+w,y+w,7,1),b=vor(x-w,y+w*.6,19,300),c=vor(x+w*.5,y,45,600);
    H[j*N+i]=.5+a[0]*.42+b[0]*.2+c[0]*.08+(pfbm(x,y,16,5,60)-.5)*.34; K[j*N+i]=sm(0,.1,a[1])*.6+sm(0,.12,b[1])*.4; }
  const d=new Uint8Array(N*N*4),g=(i,j)=>H[((j+N)%N)*N+(i+N)%N];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){ const o=(j*N+i)*4; d[o]=clamp(128-(g(i+1,j)-g(i-1,j))*430,0,255); d[o+1]=clamp(128-(g(i,j+1)-g(i,j-1))*430,0,255); d[o+2]=clamp(H[j*N+i]*255,0,255); d[o+3]=K[j*N+i]*255; }
  return dataTex(d,N,N,{aniso:4}); }
// Forest floor, painted once: soil, needles, fallen leaves, moss, twigs. Alpha is height
function groundTex(){ const N=HI?1024:512,[c,g]=canvas(N,N),r=rng(61),K=N/1024;g.scale(K,K);const P=1024,H=new Float32Array(1);
  const wrap=(x,y,m,f)=>{for(const a of[0,-P,P])for(const b of[0,-P,P])if(x+a>-m&&x+a<P+m&&y+b>-m&&y+b<P+m){g.save();g.translate(x+a,y+b);f();g.restore()}};
  g.fillStyle='rgb(62,50,34)';g.fillRect(0,0,P,P);
  for(let i=0;i<900;i++){const x=r()*P,y=r()*P,q=14+r()*60,d=r();const k=g.createRadialGradient(0,0,0,0,0,q);const cl=d<.45?'38,30,20':d<.7?'84,66,40':'70,72,34';k.addColorStop(0,`rgba(${cl},.42)`);k.addColorStop(1,`rgba(${cl},0)`);wrap(x,y,q,()=>{g.fillStyle=k;g.fillRect(-q,-q,q*2,q*2)})}
  g.lineCap='round';
  for(let i=0;i<9500;i++){const x=r()*P,y=r()*P,a=r()*TAU,l=5+r()*10,b=r(),t=.55+.6*r();g.lineWidth=.8+r()*.9;const col=b<.55?[150,112,52]:b<.8?[112,78,40]:[92,98,48];wrap(x,y,16,()=>{g.rotate(a);g.strokeStyle='rgba(18,13,8,.45)';g.beginPath();g.moveTo(-l/2,1.4);g.lineTo(l/2,1.4);g.stroke();g.strokeStyle=`rgb(${col.map(v=>v*t|0)})`;g.beginPath();g.moveTo(-l/2,0);g.quadraticCurveTo(0,(r()-.5)*4,l/2,0);g.stroke()})}
  for(let i=0;i<260;i++){const x=r()*P,y=r()*P,n=7+r()*12|0,t=.6+.6*r(),dry=r()<.55;wrap(x,y,34,()=>{for(let k=0;k<n;k++){const a=k/n*TAU+k,l=10+((k*37)%17);g.strokeStyle=dry?`rgb(${166*t|0},${128*t|0},${62*t|0})`:`rgb(${96*t|0},${106*t|0},${48*t|0})`;g.lineWidth=1.2;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(Math.cos(a)*l*.5,Math.sin(a)*l*.5-3,Math.cos(a)*l,Math.sin(a)*l);g.stroke()}})}
  for(let i=0;i<900;i++){const x=r()*P,y=r()*P,a=r()*TAU,q=3.5+r()*6,b=r(),t=.6+.55*r(),col=b<.4?[186,128,48]:b<.65?[150,70,36]:b<.8?[116,44,32]:[120,92,56];wrap(x,y,14,()=>{g.rotate(a);g.fillStyle='rgba(14,10,6,.5)';g.beginPath();g.ellipse(1,2,q,q*.5,0,0,TAU);g.fill();g.fillStyle=`rgb(${col.map(v=>v*t|0)})`;g.beginPath();g.ellipse(0,0,q,q*.48,0,0,TAU);g.fill();g.strokeStyle='rgba(40,24,12,.6)';g.lineWidth=.7;g.beginPath();g.moveTo(-q,0);g.lineTo(q,0);g.stroke()})}
  for(let i=0;i<46;i++){const x=r()*P,y=r()*P,a=r()*TAU,l=36+r()*90,w=1.6+r()*3;wrap(x,y,130,()=>{g.rotate(a);g.strokeStyle='rgba(12,9,6,.5)';g.lineWidth=w;g.beginPath();g.moveTo(-l/2,3);g.lineTo(l/2,3);g.stroke();g.strokeStyle='rgb(92,78,62)';g.beginPath();g.moveTo(-l/2,0);g.quadraticCurveTo(0,l*.08,l/2,0);g.stroke();g.strokeStyle='rgba(150,132,108,.6)';g.lineWidth=w*.35;g.beginPath();g.moveTo(-l/2,-w*.25);g.quadraticCurveTo(0,l*.08-w*.25,l/2,-w*.25);g.stroke()})}
  for(let i=0;i<120;i++){const x=r()*P,y=r()*P,q=3+r()*8,t=.7+.5*r();wrap(x,y,14,()=>{g.fillStyle='rgba(10,8,6,.55)';g.beginPath();g.ellipse(1.5,2.5,q,q*.7,0,0,TAU);g.fill();g.fillStyle=`rgb(${104*t|0},${98*t|0},${90*t|0})`;g.beginPath();g.ellipse(0,0,q,q*.68,0,0,TAU);g.fill()})}
  const d=new Uint8Array(g.getImageData(0,0,N,N).data.buffer.slice(0));for(let i=0;i<d.length;i+=4)d[i+3]=clamp((d[i]*.4+d[i+1]*.45+d[i+2]*.15)*1.55,0,255);
  return dataTex(d,N,N,{aniso:HI?8:4}); }
const canvas=(w,h)=>{ const c=document.createElement('canvas'); c.width=w;c.height=h; return [c,c.getContext('2d',{willReadFrequently:true})]; };
const grey=(l,a=1)=>{ l=clamp(l*255,0,255)|0; return `rgba(${l},${l},${l},${a})`; };
// One tree or shrub in brightness only; the shader tints it
function paintConifer(g,x0,W,H,seed,o){ const r=rng(seed),lean=(r()-.5)*7,cx=y=>x0+W/2+lean*Math.sin(y/H*3),top=6,bot=H-6; g.lineCap='round';
  for(let i=0;i<60;i++){const y=lerp(top+16,H,i/60);g.strokeStyle=tone(.16+.12*r(),-.4+.8*r(),.9);g.lineWidth=.8+3.4*i/60;g.beginPath();g.moveTo(cx(y),y);g.lineTo(cx(y+10),y+10);g.stroke()}
  const lv=o.levels;let gust=1;
  for(let k=lv;k>=0;k--){ const t=k/lv, y=lerp(top,bot-H*.045,Math.pow(t,.94)); gust=lerp(gust,.62+.62*r(),.5);const full=W*.47*Math.pow(t,o.taper)*(1-.32*sm(.86,1,t))*gust, n=2+Math.round(o.br*(.5+t)*(.7+.5*r()));
    const bs=Array.from({length:n},()=>r()*TAU).sort((a,b)=>Math.sin(a)-Math.sin(b));
    for(const ph of bs){ const co=Math.cos(ph),front=Math.sin(ph),L=full*co*(.7+.45*r())+(r()-.5)*2,len=Math.abs(L)+3+full*.12,dir=Math.sign(L)||1,droop=o.droop*len*(.5+.7*r())-front*6*t,m=Math.ceil(len/1.15)+4,light=(front>0?.86:.42)+.14*r(),c0=cx(y);
      g.strokeStyle=tone(.2*light,co*.6,front*.7+.2,.9);g.lineWidth=.9+t;g.beginPath();g.moveTo(c0,y);g.quadraticCurveTo(c0+dir*len*.5,y+droop*.2,c0+dir*len*.96,y+droop*.92);g.stroke();
      for(let i=0;i<m;i++){ const q=i/m,px=c0+dir*len*q,py=y+droop*q*q+(r()-.5)*2.8,up=r()<.34,l=(.26+.80*q)*light*(.66+.55*r())*(up?1.25:.88);
        g.strokeStyle=tone(l,clamp(co*(.35+.75*q)+(r()-.5)*.5,-1,1),clamp(front*.75+.3+(up?.25:-.1),-1,1),.96);g.lineWidth=o.w*(.55+.55*r()); const a=(up?-.35:o.hang)+(r()-.5)*o.spread,s=(2.4+4.6*r())*(1-.35*q)*o.s*(.5+.62*t);
        g.beginPath();g.moveTo(px,py);g.lineTo(px+dir*Math.cos(a)*s,py+Math.sin(a)*s);g.stroke(); } } }
  g.strokeStyle=tone(.6,0,.6);g.lineWidth=1.5;g.beginPath();g.moveTo(cx(top),top-4);g.lineTo(cx(top+16),top+16);g.stroke(); }
function paintShrub(g,x0,W,H,seed){ const r=rng(seed),cx=x0+W/2,base=H-4;
  for(let i=0;i<16;i++){ g.strokeStyle=grey(.2);g.lineWidth=1.6;g.beginPath();g.moveTo(cx+(r()-.5)*24,base);g.lineTo(cx+(r()-.5)*W*.7,base-H*(.25+.5*r()));g.stroke(); }
  const cl=Array.from({length:74},()=>{const a=-Math.PI*r(),q=Math.pow(r(),.55),sp=.72+.5*r();return[cx+Math.cos(a)*q*W*.41*sp,base-H*.10+Math.sin(a)*q*H*.80*sp*(.75+.25*Math.sin(a*3+seed)),W*(.035+.06*r()),.6+.55*r()]}).sort((a,b)=>a[1]-b[1]);
  for(const [x0,y0] of cl){g.strokeStyle=tone(.2,0,.4,.9);g.lineWidth=1;g.beginPath();g.moveTo(cx+(x0-cx)*.25,base);g.quadraticCurveTo(cx+(x0-cx)*.5,y0+(base-y0)*.4,x0,y0);g.stroke()}
  for(const [x0,y0,R,l] of cl)for(let i=0;i<62;i++){ const a=r()*TAU,q=Math.pow(r(),.6)*1.35,x=x0+Math.cos(a)*q*R,y=y0+Math.sin(a)*q*R*1.5; if(y>base)continue;
    const up=clamp((base-y)/(H*.8),0,1),top=.5-.5*Math.sin(a)*q; g.fillStyle=tone((.14+.46*up+.40*top)*(.5+.65*r())*l,(x-cx)/(W*.4)*.6+Math.cos(a)*q*.5,.35+.5*r()); g.beginPath();g.ellipse(x,y,.9+r()*1.5,.6+r()*.9,r()*3,0,TAU);g.fill(); } }
const HI=typeof VALLEY_HI==='boolean'?VALLEY_HI:!(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches),AK=HI?2:1,CW=256*AK,CH=512*AK;
const tone=(l,x,z,a=1)=>`rgba(${clamp(l*255,0,255)|0},${clamp(x*127+128,0,255)|0},${clamp(z*127+128,0,255)|0},${a})`; // brightness, and which way the foliage faces
function treeAtlas(){ const [c,g]=canvas(CW*4,CH*2);
  const sp={levels:HI?78:62,br:8,taper:.88,droop:.36,hang:1.0,spread:1.4,w:1.25,s:1.1}, la={levels:HI?82:66,br:7,taper:.76,droop:.06,hang:.55,spread:2.7,w:1.05,s:1.05};
  const cells=[[0,g=>paintConifer(g,8,240,512,11,sp)],[1,g=>paintConifer(g,30,196,512,23,{...sp,taper:1,br:6})],[2,g=>paintConifer(g,22,212,512,37,la)],[3,g=>paintConifer(g,38,180,512,41,{...la,taper:.62,br:7})],
    [4,g=>paintConifer(g,14,228,512,53,{...la,br:5,droop:.16})],[5,g=>paintConifer(g,40,176,512,67,{...sp,br:4,levels:48})],[6,g=>paintShrub(g,4,248,512,71)],[7,g=>paintShrub(g,4,248,512,83)]];
  for(const [i,f] of cells){ g.save();g.beginPath();g.rect((i%4)*CW,(i>>2)*CH,CW,CH);g.clip();g.translate((i%4)*CW,(i>>2)*CH);g.scale(AK,AK);f(g);g.restore(); }
  return [fixAlpha(g,CW*4,CH*2),c]; }
function branchTex(){ const K=HI?4:2,W=128*K,H=64*K,[c,g]=canvas(W,H),r=rng(5); g.scale(K/2,K/2);g.lineCap='round';
  g.strokeStyle=grey(.24);g.lineWidth=3;g.beginPath();g.moveTo(0,64);g.quadraticCurveTo(120,60,246,64);g.stroke();
  for(let i=0;i<54;i++){ const x=5+i*4.4,s=i%2?1:-1,L=(1-Math.pow(i/55,1.7))*54*(.55+.55*r())+6,bow=.55+.2*r();g.strokeStyle=grey(.26);g.lineWidth=1.3;g.beginPath();g.moveTo(x,64);g.lineTo(x+L*bow,64+s*L*.92);g.stroke();
    for(let q=0;q<L;q+=1.05){ const px=x+q*bow,py=64+s*q*.92,l=(.34+.62*q/L)*(.62+.55*r()); g.strokeStyle=grey(l);g.lineWidth=1.05;const d=r()<.5?1:-1,a=.55*s+d*(.75+.3*r());g.beginPath();g.moveTo(px,py);g.lineTo(px+Math.cos(a)*(4+3.4*r()),py+Math.sin(a)*(4+3.4*r()));g.stroke(); } }
  return fixAlpha(g,W,H); }
function fixAlpha(g,w,h){ const im=g.getImageData(0,0,w,h).data,d=new Uint8Array(im.length); // flip so v runs upward, and fill clear pixels with mid grey to avoid dark fringes
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){ const a=(y*w+x)*4,b=((h-1-y)*w+x)*4,k=im[a+3]; d[b]=k>20?im[a]:100;d[b+1]=k>20?im[a+1]:128;d[b+2]=k>20?im[a+2]:190;d[b+3]=k; }
  return dataTex(d,w,h,{clamp:true,aniso:4}); }
function panelTex(){ const N=HI?1024:512,K=N/1024,[c,g]=canvas(N,N),r=rng(9);g.scale(K,K);const P=1024;
  // red: paint tone, green: height, blue: roughness
  const col=(l,h,q,a=1)=>`rgba(${clamp(l*255,0,255)|0},${clamp(h*255,0,255)|0},${clamp(q*255,0,255)|0},${a})`;
  g.fillStyle=col(.8,.6,.5);g.fillRect(0,0,P,P);
  const seam=(x,y,w,h)=>{g.strokeStyle=col(.16,.12,.85);g.lineWidth=2.4;g.strokeRect(x,y,w,h);g.strokeStyle=col(.93,.72,.35,.5);g.lineWidth=1;g.strokeRect(x+2.4,y+2.4,w-4.8,h-4.8)};
  const rivets=(x,y,w,h)=>{for(let i=x+9;i<x+w-6;i+=11)for(const v of[y+7,y+h-7]){g.fillStyle=col(.42,.8,.5);g.beginPath();g.arc(i,v,1.5,0,TAU);g.fill();g.fillStyle=col(.95,.8,.3);g.fillRect(i-.6,v-1.2,1,1)}};
  const split=(x,y,w,h,d)=>{ if(d<=0||w<46||h<46||(d<4&&r()<.13)){ const l=.50+.42*Math.pow(r(),.7);g.fillStyle=col(l,.54+.12*r(),.42+.25*r());g.fillRect(x,y,w,h);seam(x,y,w,h);if(w>60&&h>40&&r()<.75)rivets(x,y,w,h);
      const q=r();if(q<.13&&w>70&&h>54){const n=Math.floor((h-26)/8);for(let i=0;i<n;i++){g.fillStyle=col(.13,.1,.9);g.fillRect(x+16,y+14+i*8,w-32,4);g.fillStyle=col(.9,.75,.4);g.fillRect(x+16,y+18+i*8,w-32,1.4)}}
      else if(q<.25&&w>64&&h>64){g.strokeStyle=col(.18,.15,.8);g.lineWidth=2;const m=Math.min(w,h)*.26;g.beginPath();g.arc(x+w/2,y+h/2,m,0,TAU);g.stroke();for(let i=0;i<8;i++){const a=i/8*TAU;g.fillStyle=col(.35,.82,.4);g.beginPath();g.arc(x+w/2+Math.cos(a)*m*.8,y+h/2+Math.sin(a)*m*.8,1.8,0,TAU);g.fill()}}
      else if(q<.36&&w>50){g.fillStyle=col(.24,.56,.6,.85);const n=2+Math.floor(r()*3);for(let i=0;i<n;i++)g.fillRect(x+12,y+13+i*5,10+r()*24,2.2)}
      else if(q<.42&&w>70&&h>40){g.fillStyle=col(.62,.86,.4);g.fillRect(x+w*.22,y+h*.3,w*.56,h*.4);g.strokeStyle=col(.2,.2,.8);g.lineWidth=1.5;g.strokeRect(x+w*.22,y+h*.3,w*.56,h*.4)}
      return; }
    const k=.28+.44*r(); if(w>h*(.7+.6*r())){split(x,y,w*k,h,d-1);split(x+w*k,y,w*(1-k),h,d-1)}else{split(x,y,w,h*k,d-1);split(x,y+h*k,w,h*(1-k),d-1)} };
  split(0,0,P,P,7);
  for(let i=0;i<2200;i++){ const d=r()<.62;g.strokeStyle=d?col(.13,.5,.85,.05+.15*r()):col(1,.6,.2,.05+.16*r());g.lineWidth=.5+r()*(d?3.4:1);const x=r()*P,y=r()*P;g.beginPath();g.moveTo(x,y);g.lineTo(x+(r()-.5)*7,y+r()*(d?90:22));g.stroke(); }
  return dataTex(new Uint8Array(g.getImageData(0,0,N,N).data.buffer.slice(0)),N,N,{aniso:8}); }

/* ---------- Shared light and air ---------- */
const COMMON=`
uniform vec3 uSun; uniform sampler2D uNoise; uniform float uTime,uHaze; uniform vec4 uW[3],uD[3],uL[4],uS[3]; uniform vec3 uLC[4]; uniform vec2 uZ; uniform sampler2D uCS; uniform vec4 uCM;
const vec3 SUNC=vec3(3.75,2.95,2.05), SKYC=vec3(.44,.50,.61), GNDC=vec3(.17,.125,.075);
float sat(float x){return clamp(x,0.,1.);}
vec3 air(vec3 c,vec3 p);vec3 airFar(vec3 c,vec3 p);
vec3 ambient(vec3 n){return mix(GNDC,SKYC,n.y*.5+.5);}
float cloudSun(vec3 p){vec2 q=(p.xz-uSun.xz/uSun.y*p.y-uCM.xy)*uCM.z;vec2 e=smoothstep(.5,.42,abs(q));float c=mix(.5,textureLod(uCS,q+.5,0.).r,e.x*e.y);
#ifndef FARLOD
  for(int i=0;i<3;i++){vec3 d=p-uW[i].xyz;float t=dot(d,uSun);float r=length(d-uSun*t);c*=1.-uW[i].w*.72*step(t,-2.)*(1.-smoothstep(1.6,6.5-t*.012,r))*smoothstep(-260.,-60.,t);}
#endif
  return c;}
vec3 localLight(vec3 p,vec3 n){vec3 c=vec3(0.);
#ifndef FARLOD
  for(int i=0;i<4;i++){vec3 d=uL[i].xyz-p;float q=dot(d,d);c+=uLC[i]*uL[i].w*(.35+.65*max(dot(n,d)*inversesqrt(q+1.),0.))/(1.+q*.011);}
#endif
  return c;}

float ign(vec2 f){return fract(52.9829189*fract(dot(f,vec2(.06711056,.00583715))));}
float farK(vec3 p){float z=cameraPosition.z-p.z;return min(smoothstep(uZ.x,uZ.x-1100.,z),smoothstep(uZ.y,uZ.y-800.,-z));}
void farFade(vec3 p){if(farK(p)<.004)discard;}
vec3 airK(vec3 c,vec3 p,float fk){vec3 d=p-cameraPosition;float L=length(d);vec3 v=d/L;float s=sat(dot(normalize(v.xz),normalize(uSun.xz))*.5+.5);
  float dens=uHaze*mix(1.,.5,smoothstep(0.,520.,p.y));float f=1.-exp(-max(L-60.,0.)*dens);f=max(f,smoothstep(.96,.40,fk)*.93);
  vec3 h=mix(vec3(.165,.195,.255),vec3(.42,.42,.44),s*s*.75+.0);h=mix(h,vec3(.62,.60,.59),sat(v.y*1.7)*.35);return mix(c,h,f);}
vec3 air(vec3 c,vec3 p){return airK(c,p,farK(p));}
vec3 airFar(vec3 c,vec3 p){return airK(c,p,1.);}
`;
const v4=(n,f)=>Array.from({length:n},f);
const WIND=`uniform sampler2D uNoise; uniform float uTime; uniform vec4 uW[3],uD[3],uB[3],uS[3];
// uW: craft position and presence. uD: heading xz, wash strength, speed. uB.x: room the hull needs. uS: blast xz, age, power.
vec2 push(vec3 b,float h,float ph){ vec2 A=vec2(0.);
  for(int i=0;i<3;i++){ vec3 d=b-uW[i].xyz;float s=-dot(d.xz,uD[i].xy);vec2 l=d.xz+uD[i].xy*s;float L=length(l)+.001;if(L>60.||s<-90.||s>uD[i].w*3.2)continue;float H=uW[i].y-b.y,side=fract(ph*.37)<.5?-1.:1.;
    vec2 dir=normalize(l+vec2(uD[i].y,-uD[i].x)*side*1.2*exp(-L*.9));
    // Parting: crowns in the way bow aside before the nose arrives, stay down under the wings, then whip back and overshoot
    float need=.62*smoothstep(17.,1.,H-h-uB[i].x*.5);   // how far the tip leans: only crowns close under the hull, and never far
    float t=max(s-13.,0.)/uD[i].w,env=s<0.?smoothstep(-uD[i].w*.2-12.,-10.,s):exp(-t*1.9)*cos(t*(6.2+fract(ph)*1.6));
    A+=dir*need*(1.-smoothstep(4.,20.,L))*env*uW[i].w;
    // Wash: a wider, looser shudder
    float a=uD[i].z*exp(-L*L/${(TUNE.washRadius**2).toFixed(1)})*exp(-max(0.,H-h)*.05)*smoothstep(-26.,8.,s)*exp(-max(s,0.)/uD[i].w*1.2),T=max(s,0.)/uD[i].w;
    A+=a*.17*(dir*(.4+.6*cos(T*8.5+ph*.2))+uD[i].xy*(.5*exp(-T*3.)+.5*sin(T*10.5+ph))); }
  for(int i=0;i<3;i++){ if(uS[i].w<=0.)continue;vec2 d=b.xz-uS[i].xy;float R=length(d)+.01,f=uS[i].z*85.-R;A+=d/R*uS[i].w*exp(-R*.022)*smoothstep(-8.,4.,f)*exp(-max(f,0.)*.022)*cos(max(f,0.)*.075)*1.1; }
  return A; }
vec2 breeze(vec3 b,float ph){float g=textureLod(uNoise,b.xz*.0017+vec2(uTime*.034,uTime*.021),0.).r;return vec2(.86,.4)*((g-.4)*1.5+sin(uTime*1.6+ph)*(.12+g*.3)+sin(uTime*3.7+ph*2.1)*.09)*.15;}
// Bends a trunk of height h along an arc, then tips it if it has been felled. rad is the offset from the trunk. T returns the trunk direction
vec3 bend(vec3 b,float k,float h,vec3 rad,vec4 fell,out vec3 T){ float ph=b.x*.37+b.z*.23;vec2 A=(push(b,h,ph)*(1.-step(.02,length(fell.xy)))+breeze(b,ph));float th=length(A);th=th/(1.+th*.75);vec2 d=th>.0005?A/length(A):vec2(1.,0.);th=max(th,.0005);
  float sb=max(0.,(k-.38)/.62),s2=sb*sb,f=th*s2,c=dot(rad.xz,d);   /* lower trunk stays put, bend builds towards the tip */vec3 D=vec3(d.x,0.,d.y),Y=vec3(0.,1.,0.);vec3 p=D*h*.62*th*s2*sb*(.3333-th*th*s2*s2*.0238)+Y*h*(k-.062*th*th*s2*s2*sb)+rad+D*c*(cos(f)-1.)-Y*c*sin(f);T=D*sin(f)+Y*cos(f);
  float g=length(fell.xy);if(g>.001){vec3 G=vec3(fell.x,0.,fell.y)/g;float q=dot(p,G),y=p.y,cg=cos(g),sg=sin(g);p+=G*(q*(cg-1.)+y*sg)+Y*(y*(cg-1.)-q*sg);q=dot(T,G);y=T.y;T+=G*(q*(cg-1.)+y*sg)+Y*(y*(cg-1.)-q*sg);}return p;}
vec3 wash(vec3 p,float h,float ph){vec2 a=push(p,h,ph);return vec3(a.x,length(a)*.4,a.y);}
`;
const U={uW:{value:v4(3,()=>new THREE.Vector4(0,-9999,0,0))},uD:{value:v4(3,()=>new THREE.Vector4(0,-1,0,100))},uL:{value:v4(4,()=>new THREE.Vector4(0,-9999,0,0))},uLC:{value:v4(4,()=>new THREE.Vector3())},uZ:{value:new THREE.Vector2(9e9,9e9)},uSc:{value:v4(5,()=>new THREE.Vector4(0,9e9,1,0))},uSky:{value:null},uCS:{value:null},uCM:{value:new THREE.Vector4(0,0,1/9000,0)},uB:{value:v4(3,()=>new THREE.Vector4(4,0,0,0))},uS:{value:v4(3,()=>new THREE.Vector4(0,0,99,0))},uSun:{value:SUN},uNoise:{value:null},uTime:{value:0},uHaze:{value:TUNE.haze}};
// Phones read textures at low precision unless told otherwise, which bands anything built from depth
const HP='precision highp sampler2D;\n';
const mat=(vs,fs,un={},o={})=>new THREE.ShaderMaterial({uniforms:Object.assign({},U,un),vertexShader:HP+vs,fragmentShader:HP+COMMON+fs,...o});

/* ---------- Terrain ---------- */
const F=26,K=40,B=14,SIDE=F+K+B,NC=SIDE*2+1,NZ=28;
const colD=(i,W)=> i<=F? W*Math.pow(i/F,1.15) : i<=F+K? W+CLIFF*(i-F)/K : W+CLIFF+Math.pow((i-F-K)/B,1.4)*900;
const RISE=`uniform vec2 uZ;float rise(float y,float z){float d=cameraPosition.z-z,k=min(smoothstep(uZ.x,uZ.x-1100.,d),smoothstep(uZ.y,uZ.y-800.,-d));return y;}
`; // ends of the world are blended into whatever lies behind them
const WATER=`#ifndef WQ
#define WQ 3
#endif
uniform sampler2D uSky;
vec3 skyAt(vec3 d){return textureLod(uSky,vec2(atan(d.x,-d.z)/6.2831853,clamp(sqrt(asin(clamp(d.y,0.,1.))/1.5708),.004,.996)),0.).rgb;}
float midstream(float z){return 215.*sin(z*.00165)+48.*sin(z*.0049+1.);}
float rapids(float z){return smoothstep(.50,.66,texture2D(uNoise,vec2(z*.0021,.61)).r);}
// Water height in river space (across, along). Two copies of the flow cross-fade so ripples travel without stretching
float wave(vec2 q,float rp){ float sp=mix(3.2,9.,rp)*(1.-q.x*q.x*.0035),h=0.;for(int i=0;i<2;i++){float t=fract(uTime*.25+float(i)*.5),w=1.-abs(t*2.-1.);vec2 p=q+vec2(texture2D(uNoise,q*.012).g*3.,-t*sp*4.)+float(i)*17.3;
    h+=w*(texture2D(uNoise,p*vec2(.030,.013)).r*1.25+texture2D(uNoise,p*vec2(.085,.047)+.3).g*mix(.42,.80,rp)
#if WQ>2
    +texture2D(uNoise,p*vec2(.27,.19)+.7).r*mix(.13,.30,rp)
#else
    +mix(.065,.15,rp)
#endif
#if WQ>3
    +texture2D(uNoise,p*vec2(.71,.55)).g*.055
#else
    +.027
#endif
    );}return h; }
vec2 wake(vec3 p,out float fm){ vec2 g=vec2(0.);fm=0.;for(int i=0;i<3;i++){vec3 d=p-uW[i].xyz;float s=-dot(d.xz,uD[i].xy);vec2 l=d.xz+uD[i].xy*s;float r=length(l),t=max(s,0.)/uD[i].w,a=uD[i].z*exp(-max(uW[i].y-p.y-4.,0.)*.055)*smoothstep(-14.,6.,s)*exp(-t*1.1),k=r-t*13.;
    g+=normalize(l+.001)*sin(k*1.5)*a*exp(-k*k*.018)*.7;fm=max(fm,a*(smoothstep(3.2,0.,abs(k-1.5))*.6+smoothstep(7.,0.,r)*.7*exp(-t*2.5)));}return g; }
vec3 waterN(vec3 p,float L,out float h,out float fm,out float rp){ vec2 q=vec2(p.x-midstream(p.z),p.z);rp=rapids(p.z);float e=.35+L*.004;h=wave(q,rp);vec2 g=vec2(wave(q+vec2(e,0.),rp)-h,wave(q+vec2(0.,e),rp)-h)/e*mix(.55,1.05,rp)/(1.+L*.004);g+=wake(p,fm);return normalize(vec3(-g.x,1.,-g.y)); }
`;
const TERR_V=RISE+`attribute vec4 aD; varying vec3 vP,vN; varying vec4 vD; void main(){vP=position;vP.y=rise(vP.y,vP.z);vN=normal;vD=aD;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);float zd=cameraPosition.z-position.z;if(zd>uZ.x-1.||-zd>uZ.y-1.)gl_Position.z=gl_Position.w*2.;}`; // beyond the horizon: clipped, not discarded, so hidden pixels are skipped early
const TERR_F=`
uniform vec4 uSc[5]; uniform sampler2D uRock,uGround; varying vec3 vP,vN; varying vec4 vD;
`+WATER+`
// The same picture never lies side by side: each spot blends two copies shifted by amounts that change slowly across the land
vec4 loose(sampler2D s,vec2 x,float k){ float l=k*9.,i=floor(l),f=l-i;vec2 a=sin(vec2(3.,7.)*i)*vec2(1.7,2.3),b=sin(vec2(3.,7.)*(i+1.))*vec2(1.7,2.3),dx=dFdx(x),dy=dFdy(x);vec4 c=textureGrad(s,x+a,dx,dy),d=textureGrad(s,x+b,dx,dy);return mix(c,d,smoothstep(.25,.75,f-.12*(c.r+c.g+c.b-d.r-d.g-d.b))); }
#ifdef FARLOD
vec4 tri(vec3 p,vec3 w,float s){return w.x>w.z?mix(texture2D(uRock,p.zy*vec2(1.,.55)*s),texture2D(uRock,p.xz*s),smoothstep(.35,.65,w.y)):mix(texture2D(uRock,p.xy*vec2(1.,.55)*s),texture2D(uRock,p.xz*s),smoothstep(.35,.65,w.y));}
#else
vec4 tri(vec3 p,vec3 w,float s){vec4 c=vec4(0.);if(w.x>.04)c+=texture2D(uRock,p.zy*vec2(1.,.55)*s)*w.x;if(w.y>.04)c+=texture2D(uRock,p.xz*s)*w.y;if(w.z>.04)c+=texture2D(uRock,p.xy*vec2(1.,.55)*s)*w.z;return c/(w.x*step(.04,w.x)+w.y*step(.04,w.y)+w.z*step(.04,w.z));}
#endif
const mat2 RT=mat2(.788,.616,-.616,.788);
void main(){
#ifdef ZP
  gl_FragColor=vec4(0.);return;
#endif

  vec3 N=normalize(vN),w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;
  float L=length(vP-cameraPosition),u=abs(vD.w),near=sat(1.-L/260.);
  // broad variation from three scales that never line up
  float n1=texture2D(uNoise,vP.xz*.0051).r,n2=texture2D(uNoise,RT*vP.xz*.0197).g,n4=texture2D(uNoise,vP.zx*.00137+.31).r;
  vec4 b=tri(vP,w,1./27.),c=vec4(.5,.5,.5,1.);
  float rock=sat(vD.y+(b.b-.5)*.9),n3=.5;
  vec3 al=vec3(0.);vec2 q=(b.rg-.5)*1.6;float ao=1.;float grav=0.,wat=0.,wm=99.;vec3 glow=vec3(0.);
#ifndef FARLOD
  n3=texture2D(uNoise,RT*vP.zx*.083).r*.6+texture2D(uNoise,vP.xz*.29).g*.4;
#endif
  if(rock>.01){
    vec4 a=tri(vP,w,1./118.);
#ifndef FARLOD
    if(near>0.)c=mix(c,tri(vP,w,1./6.),near);
#endif
    q=mix(q,(a.rg-.5)*2.1+(b.rg-.5)*1.6+(c.rg-.5)*1.1,rock);
    float streak=texture2D(uNoise,vec2((vP.x+vP.z)*.0052,vP.y*.0011)).r,band=texture2D(uNoise,vec2(vP.y*.0125+n1*.15,.37)).g;
    vec3 rk=mix(vec3(.085,.077,.073),vec3(.31,.265,.225),sat(a.b*.55+b.b*.5-.1+(streak-.5)*1.1+(band-.5)*.5+(n4-.5)*.35));rk*=mix(.5,1.,a.a*.5+b.a*.5);
    float ledge=smoothstep(.58,.8,N.y+(b.b-.5)*.5)*sat(1.3-(vP.y-150.)/520.);rk=mix(rk,mix(vec3(.10,.085,.03),vec3(.27,.15,.035),n2),ledge*.85);al=rk;ao=mix(.55,1.,b.a);
  }
  if(rock<.99){
    float mu=u+(n1-.5)*22.+(n2-.5)*7.;grav=1.-smoothstep(17.,25.,mu);wm=mu+(n3-.5)*2.4+sin(uTime*.9+vP.z*.13+n1*20.)*.18;wat=1.-smoothstep(12.,12.5,wm);float wet=1.-smoothstep(12.,15.5,wm);
    float gold=smoothstep(.34,.66,n2*.55+n4*.45),moss=smoothstep(.50,.66,n1*.6+n2*.4);
    vec3 tint=mix(vec3(.62,.60,.50),vec3(1.55,1.12,.62),gold);tint=mix(tint,vec3(.78,1.05,.50),moss*.75);
#ifdef FARLOD
    vec3 fl=vec3(.082,.062,.028)*tint*(.62+b.b*.7),scr=mix(vec3(.20,.175,.15),vec3(.40,.35,.30),b.b);float hf=.5;
#else
    // leaf litter, needles, twigs and moss
    vec4 g=loose(uGround,vP.xz*.105,n1*.6+n2*.4);vec3 fl=g.rgb*g.rgb*tint*1.25;float hf=g.a;
    if(near>0.)fl*=mix(1.,.55+texture2D(uGround,RT*vP.xz*.37).a*.95,near);
    vec3 scr=mix(vec3(.17,.15,.13),vec3(.42,.365,.315),loose(uRock,vP.xz*.115,n2).b*.6+n3*.4);
#endif
    fl=mix(fl,scr,vD.z);
    if(grav>.01){
#ifdef FARLOD
      vec3 gv=mix(vec3(.075,.070,.066),vec3(.22,.205,.185),b.b);
#else
      vec4 pb=loose(uRock,vP.xz*.19,n2*.7+n1*.3);float st=pb.b*.65+texture2D(uRock,RT*vP.zx*.071).b*.35;vec3 gv=mix(vec3(.075,.070,.066),vec3(.235,.220,.20),smoothstep(.25,.75,st))*mix(vec3(1.),vec3(1.1,.95,.8),n2)*mix(.55,1.,pb.b*.5+.5);q+=(pb.rg-.5)*grav*1.5*near;
#endif
      gv*=mix(1.,.38,wet);fl=mix(fl,gv,grav); }
#ifndef FARLOD
    // Burnt ground: a ragged front creeps outwards, black char and pale ash behind it, coals fading in the cracks
    for(int i=0;i<5;i++){ vec2 dv=vP.xz-uSc[i].xy;float R=uSc[i].z,ds=length(dv);if(ds>R*1.9)continue;float age=max(uTime-uSc[i].w,0.);
      float rag=(texture2D(uNoise,vP.xz*.021+R).r-.5)*.95+(n3-.5)*.42+(hf-.5)*.22,d=ds/R+rag,fr=mix(.30,1.,1.-exp(-age*.42)),k=1.-smoothstep(fr-.05,fr+.03,d);
      float ash=smoothstep(.45,.75,texture2D(uNoise,RT*vP.xz*.047+R).g+(hf-.5)*.5-d*.25)*smoothstep(1.5,7.,age);
      fl=mix(fl,mix(vec3(.0085,.0075,.007)*(.6+hf*1.4),vec3(.115,.108,.10)*(.45+hf*.8),ash*.75),k*(1.-wat)*.97);
      float line=exp(-pow((d-fr)*26.,2.))*smoothstep(.30,.72,n3*.55+hf*.5)*exp(-age*.24);
      float ck=loose(uRock,vP.xz*.137,n3*.4+n2*.6).a,vein=pow(1.-ck,3.)*.8+pow(sat(1.15-hf*1.6),3.)*.5,breath=.55+.45*sin(uTime*(1.1+n2)+n3*21.+n1*40.);
      float pat=smoothstep(.46,.70,texture2D(uNoise,vP.xz*.060-R).r+(n3-.5)*.35);
      glow+=(vec3(3.6,.95,.13)*line*1.5+vec3(1.9,.30,.018)*vein*pat*breath*k*exp(-age*.30)*(1.-ash))*(1.-wat); }
#endif
    q=mix((b.rg-.5)*.6+vec2(hf-.5)*.5*near,q,max(rock,grav));al=mix(fl,al,rock);ao=mix(mix(.62,1.,max(grav,vD.z*.6)),ao,rock);
  }
  vec3 T=normalize(cross(vec3(0.,1.,.001),N)),Bt=cross(N,T),n=normalize(N+(T*q.x+Bt*q.y)*mix(.5,1.15,rock));
  float sh=vD.x*cloudSun(vP);
  vec3 col=al*(SUNC*sat(dot(n,uSun))*sh+ambient(n)*ao*.8+localLight(vP,n))+glow*(1.-rock);
#ifdef FARLOD
  if(wat>0.&&rock<.5){float rp=rapids(vP.z);col=mix(col,mix(vec3(.05,.10,.105),vec3(.40,.44,.47),rp*smoothstep(.45,.6,texture2D(uNoise,vec2(vD.w*.03,vP.z*.02-uTime*.05)).r)*.8+.12),wat);}
#ifdef FADE
  gl_FragColor=vec4(air(col,vP),smoothstep(0.,.42,farK(vP)));
#else
  gl_FragColor=vec4(air(col,vP),1.);
#endif
#else
  if(wat>0.&&rock<.5){ // what you see through the surface. The reflection is added later, when the whole picture exists to reflect
    vec3 v=normalize(vP-cameraPosition);float h0,wk,rp;vec3 wn=waterN(vP,L,h0,wk,rp);float dp=smoothstep(12.4,3.,wm);
    vec2 rx=vP.xz+wn.xz*(.4+dp*2.2)+v.xz/max(-v.y,.25)*dp*1.1;vec3 bs=texture2D(uRock,rx*.14).rgb;float ca=texture2D(uNoise,rx*.11+uTime*.035).r-texture2D(uNoise,rx*.12-uTime*.03).g;ca=pow(1.-min(abs(ca)*5.,1.),5.);
    vec3 bed=mix(vec3(.05,.047,.04),vec3(.20,.185,.155),smoothstep(.25,.8,bs.b))*(SUNC*sh*.42*(1.+ca*1.6*(1.-dp*.7))+SKYC*.55),deep=vec3(.010,.052,.056)*(SUNC*sh*.55+1.25)+vec3(.02,.085,.075)*pow(sat(h0-.85),1.5)*SUNC*sh;
    vec3 wc=mix(bed*mix(vec3(1.),vec3(.42,.80,.78),dp),deep,1.-exp(-dp*3.1));
    float lace=texture2D(uNoise,vec2(u*sign(vD.w)*.33,vP.z*.24-uTime*mix(1.1,2.6,rp))).r*.6+texture2D(uNoise,vec2(u*.9,vP.z*.7-uTime*1.9)).g*.4;
    float foam=smoothstep(mix(1.36,1.06,rp),mix(1.56,1.30,rp),h0+lace*.22);foam=max(foam,(1.-smoothstep(.0,.75,abs(wm-11.7+lace*.9)))*.55);foam=max(foam,wk*smoothstep(.30,.6,lace));foam*=smoothstep(.25,.62,lace+foam*.35);
    wc=mix(wc,vec3(.60,.65,.67)*(SUNC*sh*.36+SKYC*.95),sat(foam)*.85)+localLight(vP,wn)*.10;wat*=1.-sat(foam)*.55;col=mix(col,wc,sat(wat*2.2));}
  gl_FragColor=vec4(air(col,vP),1.+wat*(1.-rock));
#endif
}`;

/* ---------- Trees ---------- */
const TREE_LIGHT=`
vec3 leafLight(vec3 al,vec3 n,vec3 p,float vis,float ao,float lum){
  vec3 v=normalize(p-cameraPosition);float s=vis*cloudSun(p);
  float d=sat(dot(n,uSun)*.72+.28),back=pow(sat(dot(v,uSun)*.5+.5),3.)*.4;
  return al*(SUNC*.86*(d+back)*s*mix(.2,1.,ao)+ambient(n)*ao*.74+localLight(p,n)*1.2);}
float dith(vec2 f){return fract(52.9829189*fract(dot(f,vec2(.06711056,.00583715))));}
`;
const IMP_V=RISE+WIND+`attribute vec4 iP,iT,iB; attribute vec2 iV; uniform float uNear; varying vec2 vUv,vQ,vB; varying vec3 vP,vR,vC,vT; varying float vVis,vFade,vCell,vFl;
void main(){ vec3 B=iP.xyz;B.y=rise(B.y,B.z);vec3 c=cameraPosition-B;float L=length(c);vec3 v=c/L,r=normalize(vec3(v.z,0.,-v.x)),up=normalize(vec3(0.,1.,0.)-v*v.y*.55);
  float cell=floor(iV.x+.5),fl=iV.y<0.?-1.:1.;vec2 q=position.xy;vec3 T;
#ifdef FARLOD
  T=vec3(0.,1.,0.);vec3 ax=vec3(0.,q.y*iP.w,0.);
#else
  vec3 ax=bend(iP.xyz,q.y,iP.w,vec3(0.),iB,T);
#endif
  r=normalize(cross(T,v)+r*.02);up=normalize(up-vec3(0.,1.,0.)+T);vB=vec2(iB.z,(uTime-iB.w)*step(.01,iB.z));
  vec3 p=B+r*q.x*iP.w*abs(iV.y)+ax-vec3(0.,1.,0.)*0.+(normalize(vec3(0.,1.,0.)-v*v.y*.55)-vec3(0.,1.,0.))*ax.y;
  vCell=cell;vFl=fl;vUv=vec2((mod(cell,4.)+.5+q.x*fl*.99)/4.,(1.-floor(cell/4.)+q.y*.995+.003)/2.);vQ=vec2(q.x*2.,q.y);vP=p;vR=r;vC=v;vT=iT.rgb;vVis=iT.w;
  vFade=cell>5.5?1.:smoothstep(uNear*.82,uNear,L);if(cell>5.5)vFade=smoothstep(3.,9.,L);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const IMP_F=`#define ATL vec2(${(CW*4).toFixed(1)},${(CH*2).toFixed(1)})
uniform sampler2D uAtlas; varying vec2 vUv,vQ,vB; varying vec3 vP,vR,vC,vT; varying float vVis,vFade,vCell,vFl;`+TREE_LIGHT+`
void main(){ if(vFade<.999&&vFade<dith(gl_FragCoord.xy)+.001)discard; farFade(vP); vec4 t=texture2D(uAtlas,vUv);
  float lod=max(0.,.5*log2(max(dot(dFdx(vUv*ATL),dFdx(vUv*ATL)),dot(dFdy(vUv*ATL),dFdy(vUv*ATL)))+1e-6));
  if(t.a*(1.+lod*.32)<.46)discard;
  vec2 fc=t.gb*2.-1.;vec3 n=normalize(vR*(fc.x*vFl*1.15+vQ.x*.55)+vC*(fc.y*.75+.15)+vec3(0.,.42,0.));float ao=mix(.16,1.,smoothstep(.02,.72,vQ.y))*mix(1.,.82,1.-abs(vQ.x));
  // foliage between this spot and the sun throws shade
#ifndef FARLOD
  vec2 sd=vec2(dot(uSun,vR)*vFl*.25,uSun.y*.5);float thick=(texture2D(uAtlas,vUv+sd*.05).a+texture2D(uAtlas,vUv+sd*.12).a)*.5;ao*=mix(1.,.55,thick*(1.-lod*.12));
#else
  ao*=.68;
#endif

  if(vCell>5.5)ao=mix(.4,1.,vQ.y);
  vec3 al=vT*(t.r*2.2)*mix(vec3(1.),vec3(1.12,1.02,.78),sat(t.r*1.6-.6)),glow=vec3(0.);
  if(vB.x>.01){float e=texture2D(uNoise,vP.xy*.31+vP.z*.23).r*.6+texture2D(uNoise,vP.zy*1.1+vP.x*.7).g*.4,ag=max(vB.y,0.),fr=(ag*.30+.10-vQ.y)+(e-.5)*.9,bn=smoothstep(-.02,.10,fr)*step(.001,vB.y);al*=mix(vec3(1.),vec3(.07,.065,.062),bn*vB.x);glow=vec3(3.4,.72,.06)*smoothstep(.10,.0,abs(fr-.02))*t.r*1.5*vB.x*bn*(.7+.3*sin(uTime*8.+vP.x*3.+vP.y*2.))*exp(-ag*.12);glow+=vec3(1.3,.22,.015)*pow(sat(e*1.7-.55),4.)*bn*vB.x*exp(-ag*.33)*t.r*1.5;}
  gl_FragColor=vec4(air(leafLight(al,n,vP,vVis,ao,t.r)+glow,vP),1.);
#ifdef FADE
  gl_FragColor.a=smoothstep(0.,.42,farK(vP));
#endif
}`;
const NEAR_V=WIND+`attribute vec4 iP,iT,iB; attribute vec2 iV; attribute vec3 aO; uniform float uNear; varying vec2 vUv,vB; varying vec3 vP,vN,vT; varying float vVis,vFade,vY,vR;
void main(){ float a=fract(iP.x*3.17+iP.z*1.31)*6.283,c=cos(a),s=sin(a),w=iP.w*abs(iV.y)*2.;mat2 R=mat2(c,s,-s,c);
  vec3 l=position,T;l.xz=R*l.xz*w;l.y=0.;float rr=length(l.xz);vec2 W=push(iP.xyz,iP.w,position.y*9.);vec3 p=iP.xyz+bend(iP.xyz,position.y,iP.w,l,iB,T);vB=vec2(iB.z,(uTime-iB.w)*step(.01,iB.z));
  p.y+=rr*(sin(uTime*2.6+a*5.+position.y*31.)*.05+sin(uTime*7.+position.y*57.+l.x)*(.015+min(length(W),1.5)*.07));vec3 o=aO;o.xz=R*o.xz;
  vN=normalize(o+T*.45);vUv=uv;vP=p;vT=iT.rgb;vVis=iT.w;vY=position.y;vR=length(position.xz)*2.4;
  float L=distance(cameraPosition,iP.xyz+vec3(0.,min(iP.w*.5,20.),0.));vFade=(1.-smoothstep(uNear*.86,uNear*1.02,distance(cameraPosition,iP.xyz)))*smoothstep(2.5,7.,distance(cameraPosition,p));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const NEAR_F=`uniform sampler2D uBranch; varying vec2 vUv,vB; varying vec3 vP,vN,vT; varying float vVis,vFade,vY,vR;`+TREE_LIGHT+`
void main(){ if(vFade<.999&&vFade<dith(gl_FragCoord.xy)+.001)discard; vec3 al,glow=vec3(0.);float ao=mix(.3,1.,smoothstep(0.,.65,vY))*mix(.65,1.,sat(vR));
  if(vUv.x<0.){float b=texture2D(uNoise,vP.xy*vec2(.9,.12)).r;al=mix(vec3(.03,.024,.018),vec3(.16,.125,.095),b);}
  else{vec4 t=texture2D(uBranch,vUv);if(t.a<.42)discard;al=vT*t.r*1.65;}
  if(vB.x>.01){float e=texture2D(uNoise,vP.xy*.31+vP.z*.23).r*.6+texture2D(uNoise,vP.zy*1.1+vP.x*.7).g*.4,ag=max(vB.y,0.),fr=(ag*.30+.10-vY)+(e-.5)*.9,bn=smoothstep(-.02,.10,fr)*step(.001,vB.y);al*=mix(vec3(1.),vec3(.07,.065,.062),bn*vB.x);glow=vec3(3.4,.72,.06)*smoothstep(.10,.0,abs(fr-.02))*1.*vB.x*bn*(.7+.3*sin(uTime*8.+vP.x*3.+vP.y*2.))*exp(-ag*.12);glow+=vec3(1.3,.22,.015)*pow(sat(e*1.7-.55),4.)*bn*vB.x*exp(-ag*.33)*1.;}
  gl_FragColor=vec4(air(leafLight(al,normalize(vN+normalize(cameraPosition-vP)*.6),vP,vVis,ao,1.)+glow,vP),1.);}`;
function nearTree(){ const p=[],uv=[],o=[],r=rng(31),quad=(a,b,c,d,n,u)=>{ for(const [v,t] of [[a,u[0]],[b,u[1]],[c,u[2]],[b,u[1]],[d,u[3]],[c,u[2]]]){p.push(...v);uv.push(...t);o.push(...n)} };
  for(let i=0;i<6;i++){ const a=i/6*TAU,b=(i+1)/6*TAU,R=.016; quad([Math.cos(a)*R,0,Math.sin(a)*R],[Math.cos(b)*R,0,Math.sin(b)*R],[0,.98,0],[0,.98,0],[Math.cos(a),0,Math.sin(a)],[[-1,0],[-1,0],[-1,0],[-1,0]]); }
  const LV=HI?40:30; for(let k=0;k<LV;k++){ const t=k/(LV-1),y=.97-.87*Math.pow(t,.95),len=.035+.2*Math.pow(t,.85)*(1-.2*sm(.85,1,t)),n=4+Math.round(4*t);
    for(let b=0;b<n;b++){ const a=(b+r()*.8)/n*TAU+k*1.9,l=len*(.75+.45*r()),ca=Math.cos(a),sa=Math.sin(a),hw=l*.36+.006,y1=y+(r()-.5)*.02,mid=y1-l*.05,end=y1-l*(.22+.2*r()),roll=(r()-.5)*.5;
      const P=(q,s,h)=>[ca*l*q-sa*hw*s,h+hw*s*roll-Math.abs(s)*hw*.35,sa*l*q+ca*hw*s],N=[ca*.8,.5,sa*.8];
      quad(P(0,-1,y1),P(0,1,y1),P(.55,-1,mid),P(.55,1,mid),N,[[0,0],[0,1],[.55,0],[.55,1]]);quad(P(.55,-1,mid),P(.55,1,mid),P(1,-1,end),P(1,1,end),N,[[.55,0],[.55,1],[1,0],[1,1]]);
      if(HI){const V=(q,z,h)=>[ca*l*q,h-z*hw*.62,sa*l*q],N2=[ca*.7-sa*.5,.15,sa*.7+ca*.5];quad(V(.06,-.4,y1),V(.06,1,y1),V(.96,-.3,end),V(.96,.9,end),N2,[[0,.3],[0,1],[1,.35],[1,.9]])} } }
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('aO',new THREE.Float32BufferAttribute(o,3));return g; }
const instAttrs=(g,n)=>{ for(const [k,s] of [['iP',4],['iT',4],['iV',2],['iB',4]])g.setAttribute(k,new THREE.InstancedBufferAttribute(new Float32Array(n*s),s).setUsage(THREE.DynamicDrawUsage)); return g; };
const TINT=Object.fromEntries(Object.entries(PAL).map(([k,v])=>[k,lin(v)]));

/* ---------- Ships: original designs, nose towards -Z ---------- */
function merge(parts,K){ const p=[],c=[]; for(const [g0,h,k=0] of parts){ const g=g0.index?g0.toNonIndexed():g0,a=g.attributes.position.array,q=lin(h); for(let i=0;i<a.length;i+=3){p.push(a[i],a[i+1],a[i+2]);c.push(q.r,q.g,q.b,k)} }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('aC',new THREE.Float32BufferAttribute(c,4));finish(g,p,K);return g; }
// Normals smoothed across soft edges only, plus ambient occlusion traced through a voxel copy of the hull
function finish(g,p,K=1){ const n=p.length/3,F=new Float32Array(n),N=new Float32Array(n*3),map=new Map(),key=i=>`${Math.round(p[i]*200)},${Math.round(p[i+1]*200)},${Math.round(p[i+2]*200)}`,fn=[];
  for(let t=0;t<n;t+=3){ const a=t*3,ux=p[a+3]-p[a],uy=p[a+4]-p[a+1],uz=p[a+5]-p[a+2],vx=p[a+6]-p[a],vy=p[a+7]-p[a+1],vz=p[a+8]-p[a+2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const m=Math.hypot(x,y,z)||1;fn.push([x/m,y/m,z/m,m]);for(let k=0;k<3;k++){const q=key(a+k*3);map.has(q)?map.get(q).push(t/3):map.set(q,[t/3])} }
  for(let i=0;i<n;i++){ const f=fn[(i/3)|0];let x=0,y=0,z=0;for(const o of map.get(key(i*3))){const h=fn[o],d=h[0]*f[0]+h[1]*f[1]+h[2]*f[2];if(d>.72){x+=h[0]*h[3];y+=h[1]*h[3];z+=h[2]*h[3]}}const m=Math.hypot(x,y,z)||1;N[i*3]=x/m;N[i*3+1]=y/m;N[i*3+2]=z/m }
  const S=.2*K,vox=new Set(),vk=(x,y,z)=>(Math.floor(x/S)+128)*65536+(Math.floor(y/S)+128)*256+Math.floor(z/S)+128;
  for(let t=0;t<n;t+=3){const a=t*3,e=Math.ceil(Math.max(Math.hypot(p[a+3]-p[a],p[a+4]-p[a+1],p[a+5]-p[a+2]),Math.hypot(p[a+6]-p[a],p[a+7]-p[a+1],p[a+8]-p[a+2]))/S*1.3)+1;for(let i=0;i<=e;i++)for(let j=0;j<=e-i;j++){const u=i/e,v=j/e,w=1-u-v;vox.add(vk(p[a]*w+p[a+3]*u+p[a+6]*v,p[a+1]*w+p[a+4]*u+p[a+7]*v,p[a+2]*w+p[a+5]*u+p[a+8]*v))}}
  const dirs=[];for(let i=0;i<26;i++){const y=1-2*(i+.5)/26,q=Math.sqrt(1-y*y),a=i*2.39996;dirs.push([Math.cos(a)*q,y,Math.sin(a)*q])}const memo=new Map();
  for(let i=0;i<n;i++){ const a=i*3,k=key(a)+(N[a]*4|0)+(N[a+1]*4|0)+(N[a+2]*4|0);if(memo.has(k)){F[i]=memo.get(k);continue}let o=0,w=0;for(const d of dirs){const c=d[0]*N[a]+d[1]*N[a+1]+d[2]*N[a+2];if(c<.12)continue;w+=c;for(let q=0;q<8;q++){const l=(.42+q*.24)*K,o0=.22*K;if(vox.has(vk(p[a]+N[a]*o0+d[0]*l,p[a+1]+N[a+1]*o0+d[1]*l,p[a+2]+N[a+2]*o0+d[2]*l))){o+=c*(1-q/9);break}}}F[i]=1-Math.min(.9,o/(w||1));memo.set(k,F[i]) }
  g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('aAO',new THREE.BufferAttribute(F,1)); }
function loft(secs){ const ring=([z,w,h,y])=>[[1,.4],[.55,1],[-.55,1],[-1,.4],[-1,-.4],[-.55,-1],[.55,-1],[1,-.4]].map(([a,b])=>[a*w,y+b*h,z]),p=[],R=secs.map(ring);
  for(let i=0;i<R.length-1;i++)for(let j=0;j<8;j++){const a=R[i][j],b=R[i][(j+1)%8],c=R[i+1][j],d=R[i+1][(j+1)%8];p.push(...a,...c,...b,...b,...c,...d)}
  for(const r of [R[0],R[R.length-1]])for(let j=1;j<7;j++)p.push(...r[0],...r[j],...r[j+1]);
  // wind every face outwards from the hull's axis
  const y0=secs.reduce((a,q)=>a+q[3],0)/secs.length,zm=(secs[0][0]+secs[secs.length-1][0])/2;for(let a=0;a<p.length;a+=9){const ux=p[a+3]-p[a],uy=p[a+4]-p[a+1],uz=p[a+5]-p[a+2],vx=p[a+6]-p[a],vy=p[a+7]-p[a+1],vz=p[a+8]-p[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,cx=(p[a]+p[a+3]+p[a+6])/3,cy=(p[a+1]+p[a+4]+p[a+7])/3-y0,cz=(p[a+2]+p[a+5]+p[a+8])/3-zm;
    if(x*cx+y*cy+z*cz*(Math.abs(z)>.9*Math.hypot(x,y,z)?1:.02)<0)for(let q=0;q<3;q++){const m=p[a+3+q];p[a+3+q]=p[a+6+q];p[a+6+q]=m}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));return g; }
function plate(pts,t,y=0){ const s=new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,-z))),g=new THREE.ExtrudeGeometry(s,{depth:t,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:1});g.rotateX(-Math.PI/2);g.translate(0,y,0);return g; }
const mirror=q=>q.map(([x,z])=>[-x,z]).reverse(), box=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
const cyl=(a,b,l,x,y,z,n=16,open=false)=>new THREE.CylinderGeometry(a,b,l,n,1,open).rotateX(Math.PI/2).translate(x,y,z);
const shipU={uPanel:{value:null},uVis:{value:1},uAir:{value:1},uSh:{value:null}};
const shipMat=()=>mat(`attribute vec4 aC; attribute float aAO; uniform mat4 uSM; varying vec3 vL,vP,vN,vLN,vS; varying vec4 vC; varying float vA; void main(){vL=position;vC=aC;vA=aAO;vLN=normal;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vS=(uSM*vec4(position+normal*.13,1.)).xyz*.5+.5;gl_Position=projectionMatrix*viewMatrix*w;}`,
`uniform sampler2D uPanel,uSky,uSh; uniform float uVis,uAir,uIx; varying vec3 vL,vP,vN,vLN,vS; varying vec4 vC; varying float vA;
vec3 env(vec3 d,float rough){ // sky above, dark amber forest below
  vec3 k=textureLod(uSky,vec2(atan(d.x,-d.z)/6.2831853,clamp(sqrt(asin(clamp(d.y,0.,1.))/1.5708),.01,.99)),rough*6.).rgb;if(uAir<.5)k=mix(vec3(.5,.53,.6),vec3(1.1,1.08,1.05),d.y);
  float n=uAir>.5?texture2D(uNoise,vP.xz*.004+d.xz*.35).r:.5;return mix(mix(vec3(.035,.032,.02),vec3(.30,.19,.075),n*n*1.4),k,smoothstep(-.12-rough*.4,.2+rough*.4,d.y));}
float shadow(){ if(uAir<.5||uIx<0.)return 1.;vec2 u=vS.xy;if(u.x<.01||u.x>.99||u.y<.01||u.y>.99)return 1.;float a=0.,r=ign(gl_FragCoord.xy+floor(fract(uTime*7.13)*64.)*5.588)*6.283;for(int i=0;i<8;i++){float f=float(i)+.5;vec2 o=vec2(cos(f*2.4+r),sin(f*2.4+r))*sqrt(f)*.0015;a+=step(vS.z-.006,texture2D(uSh,vec2((u.x+o.x+uIx)/3.,u.y+o.y)).r);}return a/8.;}
uniform mat4 uMW;
void main(){ vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-vP);if(uAir<.5)v=normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
  float glass=vC.a>.5&&vC.a<1.5?1.:0.,plain=step(1.5,vC.a);vec3 ln=abs(vLN);vec2 q=ln.y>.6?vL.xz:(ln.x>ln.z?vL.zy:vL.xy);
  vec3 tx=ln.y>.6?vec3(1.,0.,0.):(ln.x>ln.z?vec3(0.,0.,1.):vec3(1.,0.,0.)),ty=ln.y>.6?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec2 pq=q*.155;vec3 pt=texture2D(uPanel,pq).rgb;float a=pt.r,line=1.-smoothstep(.16,.42,a),mip=length(fwidth(pq))*1024.;
  if(glass+plain<.5){float e=1.1/1024.;vec2 gr=(vec2(texture2D(uPanel,pq+vec2(e,0.)).g,texture2D(uPanel,pq+vec2(0.,e)).g)-pt.g);vec3 nl0=normalize(vLN);nl0=normalize(nl0-(tx*gr.x+ty*gr.y)*1.25*smoothstep(4.,.8,mip));n=normalize(mat3(uMW)*nl0)*(gl_FrontFacing?1.:-1.);}
  float g1=texture2D(uNoise,vL.xz*.09+vL.y*.05).r,g2=texture2D(uNoise,vec2(vL.x*.9+vL.y*.6,vL.z*.07)).g,g3=texture2D(uNoise,q*1.9).r*.6+texture2D(uNoise,q*5.3).g*.4,edge=smoothstep(.62,.80,pt.g);
  float soot=smoothstep(1.6,5.4,vL.z)*smoothstep(.36,.62,g2)*.75+pow(sat(1.-vA),1.6)*.7,wear=sat(edge*.75*smoothstep(.40,.58,g3)+smoothstep(.76,.82,g3)*.6)*(1.-line);
  vec3 al=vC.rgb*mix(.30,1.06,a)*mix(.52,1.,smoothstep(.3,.62,g1))*mix(1.,.74,smoothstep(.42,.6,texture2D(uNoise,vec2(vL.x*.6+vL.y,vL.z*.045)).r));al=mix(al,vec3(.035,.031,.028),soot*.72);
  float metal=mix(.25,.9,wear),rough=clamp(mix(.24+pt.b*.5,.27,wear)+soot*.3+(g3-.5)*.3,.14,.95);al=mix(al,vec3(.42,.40,.38),wear*.55);
  if(glass>.5){al=vec3(.012,.016,.018);metal=0.;rough=.06;}if(plain>.5){al=vC.rgb;metal=.1;rough=.7;}
  vec3 F0=mix(vec3(glass>.5?.07:.045),al,metal),df=al*(1.-metal);
  float nl=sat(dot(n,uSun)),nv=max(dot(n,v),.03),sh=plain>.5?1.:shadow(),sun=uVis*(uAir>.5?mix(.12,1.,cloudSun(vP+uSun*9.)):1.)*sh;
  vec3 h=normalize(v+uSun);float nh=sat(dot(n,h)),A=rough*rough;A*=A;float D=A/(3.1416*pow(nh*nh*(A-1.)+1.,2.)),k=(rough+1.)*(rough+1.)*.125,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
  vec3 F=F0+(1.-F0)*pow(1.-sat(dot(h,v)),5.);vec3 c=(df*.92+min(D*G,14.)*F)*SUNC*1.12*nl*sun;
  vec3 r=reflect(-v,n),Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);float ao=vA*vA*.9+.06;
  c+=df*(env(n,1.)*1.15)*ao+env(r,rough)*Fr*mix(ao,1.,.25)*1.25;
  if(uAir>.5)c+=(df+F0*.4)*localLight(vP,n)*ao*1.6;
  if(uAir>.5)c=air(c,vP);gl_FragColor=vec4(c,uAir>.5?0.:1.);}`,Object.assign({uIx:{value:-1},uMW:{value:new THREE.Matrix4()},uSM:{value:new THREE.Matrix4()}},shipU),{side:THREE.DoubleSide,extensions:{derivatives:true}});
const keepA={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,transparent:true,depthWrite:false};
const glowMat=(c,o={})=>mat(`varying vec2 vUv;varying vec3 vP;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  `uniform vec3 uC;uniform float uK;varying vec2 vUv;varying vec3 vP;void main(){${o.body||'float f=pow(1.-length(vUv-.5)*2.,2.);f=sat(1.-length(vUv-.5)*2.);f*=f;'}gl_FragColor=vec4(uC*f*uK,1.);}`,{uC:{value:new THREE.Vector3(...c)},uK:{value:1}},{...keepA,side:THREE.DoubleSide});
// Smooth hull: superellipse rings [z, half-width, height up, height down, centre y], splined between stations
const soup=p=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));return g};
function skin(rings,flip,capA=true,capB=true){ const p=[],n=rings[0].length,T=(a,b,c)=>flip?p.push(...a,...c,...b):p.push(...a,...b,...c);
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const k=(j+1)%n,a=rings[i][j],b=rings[i][k],c=rings[i+1][j],d=rings[i+1][k];T(a,b,c);T(b,d,c)}
  const cap=(q,f)=>{const m=[0,1,2].map(e=>q.reduce((s,v)=>s+v[e],0)/n);for(let j=0;j<n;j++){const k=(j+1)%n;f?T(m,q[k],q[j]):T(m,q[j],q[k])}};if(capA)cap(rings[0],true);if(capB)cap(rings[rings.length-1],false);
  // make sure the solid faces outwards: its signed volume tells which way it is wound
  let vol=0;const o=[p[0],p[1],p[2]];for(let i=0;i<p.length;i+=9){const [a,b,c,d,e,f,u,v,w]=p.slice(i,i+9).map((q,k)=>q-o[k%3]);vol+=a*(e*w-f*v)-b*(d*w-f*u)+c*(d*v-e*u)}if(vol<0)for(let i=0;i<p.length;i+=9)for(let q=0;q<3;q++){const m=p[i+3+q];p[i+3+q]=p[i+6+q];p[i+6+q]=m}
  return soup(p) }
function hull(secs,e=2.5,n=HI?32:20,sub=HI?5:3){ const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t),rings=[],L=secs.length;
  for(let i=0;i<L-1;i++)for(let k=0;k<(i===L-2?sub+1:sub);k++){const t=k/sub,S=q=>secs[clamp(q,0,L-1)],v=[0,1,2,3,4].map(m=>m?cr(S(i-1)[m],S(i)[m],S(i+1)[m],S(i+2)[m],t):lerp(S(i)[0],S(i+1)[0],t));
    rings.push(Array.from({length:n},(_,j)=>{const a=j/n*TAU,c=Math.cos(a),s=Math.sin(a),f=x=>Math.sign(x)*Math.pow(Math.abs(x),2/e);return[f(c)*Math.max(.005,v[1]),v[4]+f(s)*Math.max(.005,s>0?v[2]:v[3]),v[0]]}))}
  return skin(rings,false) }
// Real aerofoil: root and tip each as {le:[x,y,z], te:[x,y,z], t: thickness}
function foil(A,B,steps=HI?7:4,cut=[0,1]){ const n=HI?11:7,prof=[];for(let i=0;i<=n;i++){const x=lerp(cut[0],cut[1],.5-.5*Math.cos(i/n*Math.PI));prof.push([x,1])}for(let i=n-1;i>0;i--){const x=lerp(cut[0],cut[1],.5-.5*Math.cos(i/n*Math.PI));prof.push([x,-1])}
  const th=x=>2.6*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x*x*x-.0985*x**4)+.02,V=q=>new THREE.Vector3(...q),span=V(B.le).sub(V(A.le)),ch=V(A.te).sub(V(A.le)),up=span.clone().cross(ch).normalize(),rings=[];if(up.y<0)up.negate();
  for(let s=0;s<=steps;s++){const q=s/steps,le=V(A.le).lerp(V(B.le),q),te=V(A.te).lerp(V(B.te),q),t=lerp(A.t,B.t,q);rings.push(prof.map(([x,sg])=>{const v=le.clone().lerp(te,x).addScaledVector(up,sg*th(x)*t);return[v.x,v.y,v.z]}))}
  const c=span.clone().cross(ch).dot(up)>0;return skin(rings,c) }
const lathe=(pts,x,y,z,n=HI?40:22)=>{const g=new THREE.LatheGeometry(pts.map(([r,q])=>new THREE.Vector2(r,q)),n);g.rotateX(Math.PI/2);g.translate(x,y,z);return g};
const pipe=(pts,r,n=HI?22:12)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),n,r,HI?8:5,false);
const mx=q=>({le:[-q.le[0],q.le[1],q.le[2]],te:[-q.te[0],q.te[1],q.te[2]],t:q.t});
const rbox=(w,h,d,x,y,z,rx=0,ry=0,rz=0)=>{const b=Math.min(w,h,d)*.22,g=skin([[-d/2,b],[-d/2+b,0],[d/2-b,0],[d/2,b]].map(([q,k])=>{const X=w/2-k,Y=h/2-k,c=b*.8;return[[X,Y-c],[X-c,Y],[c-X,Y],[-X,Y-c],[-X,c-Y],[c-X,-Y],[X-c,-Y],[X,c-Y]].map(([a,e])=>[a,e,q])}),false);if(rx||ry||rz)g.rotateX(rx).rotateY(ry).rotateZ(rz);return g.translate(x,y,z)};
// Small mechanical clutter scattered over a rectangle on top (or underside) of a surface
function clutter(parts,r,n,x0,x1,z0,z1,y,dir,cols){ for(let i=0;i<n;i++){const w=.05+r()*.22,d=.08+r()*.4,h=.03+r()*.09,x=lerp(x0,x1,r()),z=lerp(z0,z1,r()),q=r();parts.push([q<.72?rbox(w,h,d,x,y+dir*h*.4,z):new THREE.CylinderGeometry(w*.35,w*.35,h*1.6,10).translate(x,y+dir*h*.5,z),cols[Math.floor(r()*cols.length)]])} }
function nozzle(parts,x,y,z,R,D,M){ const n=HI?18:12;for(let i=0;i<n;i++){const a=i/n*TAU,g=rbox(R*.33,.05,.78,0,0,0,.13);g.translate(0,R*.97,.36);g.rotateZ(a);g.translate(x,y,z);parts.push([g,i%2?D:M])}
  parts.push([lathe([[R*.98,-.12],[R*1.07,-.1],[R*1.07,.03],[R*.98,.05]],x,y,z),M],[lathe([[R*.9,-.1],[R*.80,.35],[R*.84,.7]],x,y,z),'#1b1a19'],[lathe([[R*.34,-.1],[R*.30,.12],[.01,.42]],x,y,z,18),'#2a2826']);for(let i=0;i<8;i++){const a=i/8*TAU,g=rbox(.05,R*.6,.10,0,R*.58,.02);g.rotateZ(a);g.translate(x,y,z);parts.push([g,'#2a2826'])} }
function jet(g,x,y,z,R,hot,halo,flame,len){ const q=new THREE.Group();q.position.set(x,y,z);const d=new THREE.Mesh(new THREE.CircleGeometry(R,28),glowMat(hot,{body:'float r=length(vUv-.5)*2.;float f=sat(1.15-r*.75)*(.75+.45*smoothstep(.62,.70,r)*smoothstep(.86,.78,r));'})),h=new THREE.Mesh(new THREE.PlaneGeometry(R*7,R*7),glowMat(halo)),
    j=new THREE.Mesh(new THREE.CylinderGeometry(.05,R*.88,len,20,8,true).rotateX(Math.PI/2).translate(0,0,len/2),glowMat(flame,{body:'float y=1.-vUv.y;float f=pow(sat(y),2.2)*(.72+.28*cos(y*38.));'})),c=new THREE.Mesh(new THREE.CylinderGeometry(.02,R*.42,len*.62,14,1,true).rotateX(Math.PI/2).translate(0,0,len*.31),glowMat(flame.map(v=>v*1.6),{body:'float f=pow(sat(1.-vUv.y),1.6);'}));
  h.position.z=.2;j.add(c);q.add(d,h,j);q.jet=j;q.halo=h;g.add(q);return q }
let shipG=null,foeG=null;
function makeShip(){ const P=PAL,D='#3b3b3a',M='#7d776c',K='#1d1e1f',H2='#9c9587';
  if(!shipG){ const parts=[],r=rng(77),W=(A,B,c,cut)=>{parts.push([foil(A,B,undefined,cut),c],[foil(mx(A),mx(B),undefined,cut),c])};
    parts.push([hull([[-7.5,.05,.04,.05,-.15],[-7.1,.22,.13,.15,-.14],[-6.2,.42,.27,.28,-.11],[-4.9,.64,.43,.40,-.06],[-3.2,.86,.60,.50,-.01],[-1.2,1.02,.74,.58,.02],[1,1.08,.80,.60,.04],[2.8,.94,.70,.54,.06],[3.9,.70,.52,.44,.06],[4.35,.56,.40,.36,.06]],2.7),P.hull],
      [hull([[-6.9,.10,.05,.16,-.30],[-5.6,.30,.05,.26,-.34],[-3.8,.44,.05,.34,-.36],[-2.4,.40,.05,.26,-.38],[-1.6,.12,.05,.1,-.4]],2.3,18),H2],
      // canopy, its frame and the fairing behind it
      [hull([[-4.0,.06,.05,.10,.50],[-3.5,.30,.24,.2,.50],[-2.7,.46,.46,.2,.52],[-1.8,.50,.56,.2,.54],[-.9,.46,.50,.2,.56],[-.3,.38,.36,.2,.58]],2.2),'#0a0f12',1],
      [hull([[-.55,.42,.42,.2,.58],[.4,.40,.40,.2,.60],[1.8,.34,.34,.2,.60],[3.4,.22,.20,.2,.56],[4.1,.06,.06,.1,.52]],2.4,22),P.trim]);
    for(const [z,w,h,y] of [[-3.32,.355,.31,.505],[-2.35,.495,.525,.53],[-1.1,.49,.54,.555],[-.38,.41,.41,.575]])parts.push([hull([[z-.045,w,h,.1,y],[z+.045,w,h,.1,y]],2.2,26,1),M]);
    parts.push([pipe([[0,.72,-3.6],[0,1.01,-2.7],[0,1.115,-1.8],[0,1.075,-.9],[0,.96,-.35]],.028),M],[rbox(.05,.34,.24,0,1.12,1.2,-.35),K],[pipe([[0,1.0,2.5],[0,1.4,2.75],[0,1.75,2.85]],.018,8),K]);
    // wing in three pieces: slat, box, flap, with gaps between
    const wr={le:[.8,-.06,-1.0],te:[.95,-.06,2.5],t:.30},wt={le:[5.75,.06,-3.75],te:[5.95,.06,-1.75],t:.085};
    W(wr,wt,P.hull,[.10,.72]);W(wr,wt,M,[0,.085]);W({...wr},{le:[4.2,.02,-2.93],te:[4.38,.02,-.45],t:.15},H2,[.745,1]);
    W({le:[2.2,.13,-1.45],te:[2.4,.13,1.05],t:.05},{le:[4.9,.135,-3.05],te:[5.05,.135,-1.7],t:.035},P.trim);
    W({le:[.62,.05,-5.1],te:[.82,.02,-.8],t:.12},{le:[1.25,.0,-2.6],te:[1.4,-.02,-.9],t:.05},H2);
    // canted fins below the engines
    W({le:[2.05,-.55,2.5],te:[2.05,-.55,4.75],t:.15},{le:[2.95,-1.85,4.15],te:[2.95,-1.85,5.35],t:.05},P.trim);W({le:[2.0,.40,2.7],te:[2.0,.40,4.5],t:.13},{le:[2.55,1.15,4.0],te:[2.55,1.15,4.95],t:.045},P.hull);
    for(const s of [-1,1]){ const x=s*1.78,y=-.12;
      parts.push([lathe([[.60,-.30],[.66,-.42],[.735,-.40],[.775,-.24],[.80,.1],[.80,.34]],x,y,0),P.trim],[lathe([[.775,.36],[.80,.40],[.82,1.1],[.80,1.9],[.775,2.02]],x,y,0),P.hull],[lathe([[.75,2.0],[.75,2.14]],x,y,0),K],[lathe([[.775,2.12],[.79,2.16],[.77,3.0],[.72,3.7],[.69,3.82]],x,y,0),P.hull],[lathe([[.66,3.8],[.70,3.84],[.70,4.0],[.64,4.04]],x,y,0),M],
        [lathe([[.60,-.30],[.55,.1],[.52,.75]],x,y,0),K],[lathe([[.01,-.02],[.13,.18],[.19,.5],[.19,.72]],x,y,0,18),M]);
      for(let i=0;i<(HI?16:9);i++){const g=new THREE.BoxGeometry(.11,.40,.025);g.rotateY(.6);g.translate(0,.35,.62);g.rotateZ(i/(HI?16:9)*TAU);g.translate(x,y,0);parts.push([g,'#5a5752'])}
      nozzle(parts,x,y,4.12,.62,D,M);
      parts.push([hull([[-.5,.30,.22,.22,-.12],[.6,.52,.30,.30,-.10],[2.2,.50,.30,.30,-.10],[3.4,.22,.16,.16,-.08]],3,18,3).translate(s*1.08,.02,0),H2]);
      for(let i=0;i<7;i++)parts.push([rbox(.46,.05,.09,x,.70,1.02+i*.145),i%3?D:M]);
      parts.push([rbox(.62,.05,1.15,x,.685,1.46),K],[pipe([[x-s*.55,.52,.6],[x-s*.62,.62,1.4],[x-s*.5,.66,2.4],[x-s*.36,.60,3.3]],.045),M],[pipe([[x+s*.52,.50,2.3],[x+s*.60,.48,2.9],[x+s*.46,.50,3.6]],.035),D],[pipe([[s*.55,.72,.2],[s*.72,.70,1.2],[s*.98,.55,2.0],[s*1.3,.42,2.4]],.04),D]);
      // guns: sleeve, barrel, vents, muzzle
      const gx=s*3.42,gy=-.26;parts.push([hull([[-3.1,.10,.10,.10,gy],[-2.7,.17,.17,.17,gy],[-1.4,.20,.20,.19,gy],[-.2,.14,.15,.12,gy],[.2,.04,.04,.04,gy]],2.4,16,3).translate(gx,0,0),H2],[cyl(.055,.055,2.5,gx,gy,-4.1,12),D],[cyl(.085,.085,.42,gx,gy,-5.2,12),M],[cyl(.10,.075,.16,gx,gy,-5.46,12),K]);for(let i=0;i<4;i++)parts.push([cyl(.075,.075,.05,gx,gy,-3.4-i*.16,10),K]);
      // wing-tip rail, light, sensors, thruster ports
      parts.push([hull([[-4.35,.02,.02,.02,.06],[-3.9,.07,.07,.07,.06],[-2.4,.09,.09,.09,.06],[-1.5,.05,.05,.05,.06]],2.2,14,3).translate(s*5.9,0,0),D],[new THREE.SphereGeometry(.05,10,8).translate(s*5.97,.09,-3.2),'#0a0f12',1],[rbox(.03,.05,.5,s*.62,-.02,-5.0),K]);
      for(let i=0;i<3;i++)parts.push([cyl(.045,.06,.05,s*(.70+i*.03),.18-i*.13,-4.2,10).rotateY(0),K]);
      clutter(parts,r,HI?34:14,s*.5,s*.98,.3,3.2,.50,1,[D,M,K,H2]);clutter(parts,r,HI?22:8,s*1.4,s*2.1,2.2,3.6,.62,1,[D,M,H2]);clutter(parts,r,HI?22:8,s*.2,s*1.0,-1,3,-.56,-1,[D,M,K]) }
    clutter(parts,r,HI?26:10,-.2,.2,1.6,3.6,.88,1,[D,M,K]);
    for(let i=0;i<6;i++)parts.push([rbox(.42-.03*i,.05,.10,0,1.0-.045*i,.55+i*.2),K]);
    parts.push([hull([[4.3,.50,.35,.31,.06],[4.62,.42,.29,.26,.07],[4.7,.36,.24,.21,.07]],3,24,3),D]);for(let i=0;i<5;i++)parts.push([rbox(.62-.03*Math.abs(i-2),.035,.12,0,-.10+i*.085,4.70),i%2?M:K]);
    shipG=merge(parts) }
  const g=new THREE.Group(),SM=shipMat();g.hull=new THREE.Mesh(shipG,SM);SM.uniforms.uMW.value=g.hull.matrixWorld;g.add(g.hull);g.glow=[-1,1].map(s=>jet(g,s*1.78,-.12,4.62,.50,[3.2,1.15,.38],[.24,.075,.018],[.95,.3,.07],3.8));return g; }
function makeFoe(){ const F=PAL.foe,D='#1f2124',M='#55585c',K='#121315',E='#2b2e32';
  if(!foeG){ const parts=[],r=rng(41);
    parts.push([hull([[-4.2,.04,.04,.04,0],[-3.8,.26,.24,.24,0],[-3.0,.52,.50,.48,0],[-1.9,.78,.76,.74,0],[-1.05,.90,.88,.86,0]],2.8),F],[hull([[-1.0,.80,.78,.76,0],[-.72,.80,.78,.76,0]],2.6,28,1),K],[hull([[-.7,.98,.96,.94,0],[.2,1.08,1.06,1.04,0],[1.0,1.06,1.04,1.02,0]],2.8),F],[hull([[1.02,.88,.86,.84,0],[1.3,.88,.86,.84,0]],2.6,28,1),K],[hull([[1.32,1.04,1.02,1.0,0],[2.0,.98,.96,.94,0],[2.6,.86,.84,.82,0]],2.6),E],
      [hull([[-3.5,.05,.04,.1,.30],[-3.0,.20,.16,.1,.38],[-2.2,.33,.26,.1,.56],[-1.5,.32,.24,.1,.72],[-1.0,.22,.14,.1,.80]],2.1),'#050708',1]);
    for(const [z,w,h,y] of [[-2.75,.265,.225,.44],[-1.85,.345,.265,.645]])parts.push([hull([[z-.035,w,h,.1,y],[z+.035,w,h,.1,y]],2.1,22,1),M]);
    parts.push([lathe([[1.10,.30],[1.20,.34],[1.24,.55],[1.20,.78],[1.10,.82]],0,0,0),D]);for(let i=0;i<18;i++){const g=rbox(.16,.07,.34,0,1.235,.56);g.rotateZ(i/18*TAU);parts.push([g,i%3?E:M])}
    nozzle(parts,0,0,2.55,.74,D,M);
    for(let i=0;i<3;i++){ const a=i*TAU/3,put=(g,c,k)=>{g.rotateZ(a);parts.push(k?[g,c,k]:[g,c])}; // built on the top fin, then turned
      const f=(A,B,c,cut)=>put(foil(A,B,undefined,cut),c);
      const R0={le:[0,.85,-1.5],te:[0,.85,2.35],t:.32},R1={le:[0,3.0,.55],te:[0,3.0,3.1],t:.16};f(R0,R1,F,[.09,.66]);f(R0,R1,M,[0,.075]);f(R0,R1,E,[.70,1]);
      f({le:[0,3.08,.6],te:[0,3.08,3.15],t:.17},{le:[0,4.35,1.75],te:[0,4.35,3.75],t:.07},E);
      for(const q of [-1,1]){f({le:[q*.17,1.2,-.7],te:[q*.13,1.2,1.4],t:.035},{le:[q*.10,2.7,.6],te:[q*.075,2.7,2.0],t:.025},'#474b50');put(pipe([[q*.2,.98,1.5],[q*.19,1.6,1.75],[q*.14,2.4,2.05],[q*.1,2.9,2.3]],.04),M);put(pipe([[q*.24,1.0,-.2],[q*.21,1.5,.15],[q*.15,2.1,.5]],.03),K)
        for(let k=0;k<(HI?14:6);k++){const h=1.15+r()*1.6,th=.17-.05*(h-1);put(rbox(.04+r()*.05,.08+r()*.18,.08+r()*.3,q*(th+.01),h,1.1+(h-1)*.55+r()*.9),[D,M,K][Math.floor(r()*3)])}}
      put(hull([[-1.6,.05,.05,.05,1.02],[-.9,.24,.22,.2,1.05],[.6,.27,.25,.2,1.1],[2.1,.14,.12,.12,1.0]],2.5,16,3),E);
      // cannon on the fin tip
      put(hull([[.5,.05,.05,.05,4.42],[.9,.13,.13,.13,4.42],[2.4,.15,.15,.15,4.42],[3.7,.07,.07,.07,4.42]],2.4,16,3),D);put(cyl(.05,.05,1.9,0,4.42,-.35,12),K);put(cyl(.08,.08,.34,0,4.42,-1.2,12),M);for(let k=0;k<3;k++)put(cyl(.07,.07,.05,0,4.42,.15-k*.2,10),M);
      for(let k=0;k<(HI?16:7);k++){const an=.5+r()*1.1,z=-.5+r()*2.8,g=rbox(.08+r()*.2,.05+r()*.05,.1+r()*.35,0,1.03,z);g.rotateZ(an);put(g,[D,M,K,E][Math.floor(r()*4)])} }
    foeG=merge(parts) }
  const g=new THREE.Group(),SM=shipMat();g.hull=new THREE.Mesh(foeG,SM);SM.uniforms.uMW.value=g.hull.matrixWorld;g.add(g.hull);const q=jet(g,0,0,3.05,.60,[2.2,2.65,.5],[.2,.27,.04],[.45,.62,.1],4.4);g.halo=q.halo;g.jet=q.jet;return g; }

/* ---------- Cockpit interiors: baked in pits.js, eye at the origin ---------- */
let pitAt=null;const pitG={};
function pitAtlas(){ if(pitAt)return pitAt;const [c,g]=canvas(1024,1024),q=rng(77),Y=v=>1024-v; // red: light, green: flicker group
  g.fillStyle='#000';g.fillRect(0,0,1024,1024);const col=(a,b=0)=>{g.fillStyle=g.strokeStyle=`rgb(${a},${b},0)`};
  const glyph=(x,y,s)=>{for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(q()<.58)g.fillRect(x+i*s,y+j*s,s*.86,s*.86)},word=(x,y,s,n)=>{for(let i=0;i<n;i++)glyph(x+i*s*4.1,y,s)},bars=(x,y,w,h,n,v)=>{for(let i=0;i<n;i++){col(i/n<v?255:46);g.fillRect(x+i*w/n,y,w/n*.70,h)}};
  const panel=(x,y,w,h,k)=>{ g.save();g.beginPath();g.rect(x,y,w,h);g.clip();col(70);g.lineWidth=2;for(let i=1;i<8;i++){g.fillRect(x+i*w/8,y+10,1,h-20)}for(let i=1;i<5;i++)g.fillRect(x+10,y+i*h/5,w-20,1);
    if(k===0){ // terrain ahead
      for(let l=0;l<5;l++){col(255-l*42);g.lineWidth=5-l*.7;g.beginPath();for(let i=0;i<=64;i++){const u=i/64,v=Math.abs(u-.5)*2,yy=y+h*(.80-l*.10)-Math.pow(v,1.7)*h*(.30+l*.045)-noise(u*9+l*5,l*3)*h*.13*v;i?g.lineTo(x+u*w,yy):g.moveTo(x+u*w,yy)}g.stroke()}col(255,90);g.lineWidth=4;g.strokeRect(x+w*.46,y+h*.36,w*.08,h*.15);col(255);word(x+18,y+16,5,6);word(x+w-150,y+16,5,6);bars(x+18,y+h-30,w*.34,12,18,.7);bars(x+w*.62,y+h-30,w*.34,12,18,.45) }
    if(k===1){ // systems
      for(let i=0;i<6;i++){col(230,i===3?140:0);word(x+16,y+18+i*37,4.4,4);bars(x+110,y+18+i*37,w*.40,22,14,.35+q()*.6);col(255,i===1?200:0);word(x+w-134,y+18+i*37,4.4,i%2?6:4)} }
    if(k===2){ // contacts
      col(150);g.lineWidth=3;for(const e of [.2,.42,.66]){g.beginPath();g.ellipse(x+w*.42,y+h*.92,w*e*.62,h*e*1.25,0,Math.PI,TAU);g.stroke()}g.beginPath();g.moveTo(x+w*.42,y+h*.92);g.lineTo(x+w*.12,y+h*.1);g.moveTo(x+w*.42,y+h*.92);g.lineTo(x+w*.72,y+h*.1);g.stroke();for(const [a,b,f] of [[.33,.45,120],[.50,.30,60],[.56,.62,220]]){col(255,f);g.strokeRect(x+w*a-13,y+h*b-13,26,26);g.fillRect(x+w*a-4,y+h*b-4,8,8)}col(240);for(let i=0;i<6;i++)word(x+w*.78,y+16+i*38,4.2,5) }
    if(k===3){ // long strip
      col(255);word(x+16,y+20,7,5);word(x+w-170,y+20,7,5);bars(x+16,y+86,w*.36,34,16,.8);bars(x+w*.61,y+86,w*.36,34,16,.55);col(255,110);g.fillRect(x+w*.42,y+30,w*.15,18);col(200);for(let i=0;i<21;i++)g.fillRect(x+w*.40+i*w*.0098,y+88,3,i%5?14:32);col(255);word(x+16,y+158,5,20);col(150);word(x+16,y+204,5,20) }
    g.restore() };
  const F='ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace',tx=(t,x,y,h,w)=>{g.font=`700 ${h}px ${F}`;g.textBaseline='middle';g.textAlign='center';g.fillText(t,x,y,w)};col(255);
  ['COM 118.250','NAV 074.60','XPDR 2741','FUEL 3260 KG'].forEach((t,k)=>tx(t,256,Y(k*64+32),52,480)); // small read-outs
  ['HYD PUMP','GEN 1  GEN 2','ANTI ICE','COOLING','NAV LIGHTS','FUEL XFEED','ARM  SAFE','TRIM','CABIN AIR','IGNITION','STANDBY BAT','BRAKES','COM  INT','SHIELD BUS','CAUTION','VENT'].forEach((t,k)=>tx(t,(k%4)*256+128,Y(768+(k>>2)*64+32),44,236)); // placards
  g.fillRect(1000,0,24,24);
  const t=new THREE.CanvasTexture(c);t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return pitAt=t }
function pitGeo(k){ if(pitG[k])return pitG[k];if(!window.PITS)return null;const b=atob(window.PITS[k]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const d=new DataView(u.buffer),n=d.getUint32(0,true),m=d.getUint32(4,true),P=new Float32Array(n*3),N=new Int8Array(n*4),M=new Uint8Array(n*4),C=new Uint8Array(n*4),B=new Int8Array(n*4);
  for(let i=0,a=8;i<n;i++,a+=20){for(let e=0;e<3;e++){P[i*3+e]=d.getInt16(a+e*2,true)/4000;N[i*4+e]=d.getInt8(a+8+e);B[i*4+e]=d.getInt8(a+16+e)}M[i*4]=u[a+6];M[i*4+1]=u[a+7];M[i*4+2]=u[a+11];for(let e=0;e<4;e++)C[i*4+e]=u[a+12+e]}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,4,true));g.setAttribute('aM',new THREE.BufferAttribute(M,4));g.setAttribute('aC',new THREE.BufferAttribute(C,4,true));g.setAttribute('aB',new THREE.BufferAttribute(B,4));
  const o=8+n*20;g.setIndex(new THREE.BufferAttribute(n>65535?new Uint32Array(u.buffer.slice(o,o+m*4)):new Uint16Array(u.buffer.slice(o,o+m*2)),1));return pitG[k]=g }
const pitMat=(un)=>mat(`attribute vec4 aM,aC,aB;uniform mat4 uSM;uniform vec3 uStick,uHead;uniform float uTwin,uPil;varying vec3 vL,vP,vN,vLN,vS;varying vec4 vC,vB;varying vec3 vM;
    vec2 ro(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
    void hold(inout vec3 p,inout vec3 n,float w){vec3 b=uTwin>.5?vec3(sign(p.x)*.30,-.62,-.58):vec3(0.,-.60,-.66),h=uTwin>.5?b:vec3(0.,-.425,-.565);p-=h;p.xy=ro(p.xy,uStick.x*w);n.xy=ro(n.xy,uStick.x*w);p+=h-b;p.yz=ro(p.yz,uStick.y*w);n.yz=ro(n.yz,uStick.y*w);p+=b;}
    void main(){vec3 p=position,n=normal.xyz;vLN=n;vL=p;vM=vec3(aM.xy,aM.z/255.);vC=aC;vB=aB;
      if(aM.y>.5&&aM.y<1.5)hold(p,n,1.);else if(aM.y>1.5){vec3 c=vec3(0.,-.15,.03);p-=c;p.yz=ro(p.yz,uHead.y);n.yz=ro(n.yz,uHead.y);p.xz=ro(p.xz,uHead.x);n.xz=ro(n.xz,uHead.x);p.xy=ro(p.xy,uHead.z);n.xy=ro(n.xy,uHead.z);p+=c;}else if(uPil>.5)hold(p,n,smoothstep(-.05,-.42,p.z));
      vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*n);vS=(uSM*(w+vec4(vN*.030,0.))).xyz*.5+.5;gl_Position=projectionMatrix*viewMatrix*w;}`,
`uniform sampler2D uSky,uSh,uAt,uLive,uMap;uniform vec4 uBlip[3],uVal;uniform vec3 uAtt;uniform mat4 modelMatrix;uniform float uVis,uIx;uniform vec3 uGl;varying vec3 vL,vP,vN,vLN,vS;varying vec4 vC,vB;varying vec3 vM;
  vec3 envP(vec3 d,float ro){vec3 k=textureLod(uSky,vec2(atan(d.x,-d.z)/6.2831853,clamp(sqrt(asin(clamp(d.y,0.,1.))/1.5708),.01,.99)),ro*6.).rgb;float n=texture2D(uNoise,vP.xz*.004+d.xz*.35).r;return mix(mix(vec3(.040,.036,.022),vec3(.30,.19,.075),n*n*1.4),k,smoothstep(-.12-ro*.4,.2+ro*.4,d.y));}
  float shade(){vec2 u=vS.xy;if(uIx<0.||u.x<.01||u.x>.99||u.y<.01||u.y>.99)return 1.;float a=0.,r=ign(gl_FragCoord.xy+floor(fract(uTime*7.13)*64.)*5.588)*6.283;for(int i=0;i<10;i++){float f=float(i)+.5;vec2 o=vec2(cos(f*2.4+r),sin(f*2.4+r))*sqrt(f)*.0021;a+=step(vS.z-.0012,texture2D(uSh,vec2((u.x+o.x+uIx)/3.,u.y+o.y)).r);}return a*.1;}
  void main(){ float c0=vM.x;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(cameraPosition-vP),al=pow(vC.rgb,vec3(2.2));float open=vC.a;
    bool lampy=abs(c0-4.)<.5,scr=abs(c0-5.)<.5,prn=abs(c0-9.)<.5,blt=abs(c0-10.)<.5;vec2 uv=(vB.xy+128.)/255.;
    float metal=0.,rough=.6,sheen=0.,coat=0.;vec3 em=vec3(0.),bent=(scr||prn||blt)?n:normalize(mat3(modelMatrix)*vB.xyz+n*20.);
    vec3 ln=abs(vLN);vec2 q=ln.y>.6?vL.xz:(ln.x>ln.z?vL.zy:vL.xy);vec3 tx=ln.y>.6?vec3(1.,0.,0.):(ln.x>ln.z?vec3(0.,0.,1.):vec3(1.,0.,0.)),ty=ln.y>.6?vec3(0.,0.,1.):vec3(0.,1.,0.);
    /* wear, scratches and grime from one noise map at several scales */
    if(abs(c0-7.)<.5)q=vec2(atan(vL.x,-vL.z)*.14,vL.y);vec4 a1=texture2D(uNoise,q*1.7+vL.z*.11),a2=texture2D(uNoise,q*7.3+.31),a3=texture2D(uNoise,q*vec2(2.1,31.)+.7),a4=texture2D(uNoise,q*vec2(37.,2.7)+.2);
    float fine=a2.r*.5+a2.g*.5,blot=a1.r,fn2=texture2D(uNoise,q*23.+.13).r*.6+texture2D(uNoise,q*61.).g*.4,scr1=0.,bump=0.;
    /* hairline scratches: random short strokes in small cells, each with its own angle */
    for(int i=0;i<2;i++){vec2 g=q*(i==0?21.:47.)+float(i)*7.3,id=floor(g),f=fract(g)-.5;vec4 h=fract(sin(vec4(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9)),dot(id,vec2(91.3,47.7))))*43758.545);if(h.x>.66){float an=(h.y-.5)*1.5+(h.z>.6?1.57:0.);vec2 k=vec2(cos(an)*f.x+sin(an)*f.y,cos(an)*f.y-sin(an)*f.x+(h.w-.5)*.3);float w=max(.012,length(fwidth(q))*(i==0?21.:47.)*.7);scr1+=(1.-smoothstep(w*.4,w,abs(k.y+k.x*k.x*.2)))*smoothstep(.36,.16,abs(k.x))*min(1.,.014/w)*(.4+.6*h.w);}}
    if(prn){float t=texture2D(uAt,uv).r;if(t<.45||a2.g<.33)discard;al*=.75;rough=.8;}
    else if(blt){vec2 b=uv*2.-1.;float R=length(b);if(R>1.)discard;float sl=min(max(abs(b.x+b.y*.3),abs(b.y-b.x*.3)*0.),1.),sB=min(abs(b.x+b.y*.4),abs(b.y-b.x*.4));al*=mix(1.,.10,smoothstep(.22,.10,sB)*step(R,.66))*mix(.35,1.,smoothstep(1.,.80,R));al*=.7+.5*fine;n=normalize(n+(normalize(cross(n,vec3(.01,1.,.02)))*b.x+vec3(0.,1.,0.)*b.y)*.35*smoothstep(.5,1.,R));metal=.85;rough=.36+.3*blot;open*=.85;}
    else if(lampy){em=al*2.4*(.86+.14*step(.5,fract(uTime*(.6+fract(vL.x*91.+vL.z*57.)*1.7)+fract(vL.y*77.))));al*=.25;rough=.22;}
    else if(scr){float id=floor(vM.z*255.+.5),l=0.,al2=0.;vec2 z=uv*2.-1.,e=fwidth(uv);float px=max(e.x,e.y)*.75;
      #define LN(d,w) (1.-smoothstep(w,w+px*1.6,abs(d)))
      if(id<.5)l=texture2D(uAt,uv,-1.1).r;
      else if(id<1.5){vec3 m=texture2D(uMap,uv,-.9).rgb,o=texture2D(uLive,vec2(.5+uv.x*.5,.2+uv.y*.4),-1.2).rgb;l=max(m.r,o.r);al2=max(m.g,o.g);}
      else if(id<5.5){vec2 q0=id<2.5?vec2(0.,.6):id<3.5?vec2(.5,.6):id<4.5?vec2(0.,.2):vec2(0.);vec3 m=texture2D(uLive,q0+uv*vec2(.5,id<4.5?.4:.2),-1.2).rgb;l=m.r;al2=m.g;}
      else{ float R=length(z);if(R>.98)discard;l=LN(R-.95,.012)*.7;
        if(id<6.5){ /* radar: where the others are */
          l+=(LN(R-.32,.004)+LN(R-.64,.004))*.34+(LN(z.x,.003)+LN(z.y,.003))*.2*step(R,.95);float sw=fract(atan(z.x,z.y)/6.2831853-uTime*.4);l+=pow(sw,9.)*.20;l+=LN(max(abs(z.x)*1.6,abs(z.y+.02))-.05,.012);
          for(int i=0;i<3;i++)if(uBlip[i].z>.5){vec2 k=uBlip[i].xy;float bl=1.-smoothstep(.055,.055+px*2.,max(abs(z.x-k.x),abs(z.y-k.y)));if(uBlip[i].w>.5)al2=max(al2,bl*step(.35,fract(uTime*5.)));else l=max(l,bl);} }
        else if(id<7.5){ /* attitude: horizon and pitch ladder */
          float c=cos(uAtt.x),q=sin(uAtt.x);vec2 k=vec2(c*z.x+q*z.y,-q*z.x+c*z.y);k.y-=uAtt.y*1.6;l+=(1.-smoothstep(-px,px,k.y))*(.10+.10*step(.5,fract((k.x+k.y)*9.)))*step(R,.94)+LN(k.y,.012);for(int i=1;i<4;i++){float y=float(i)*.24;l+=(LN(k.y-y,.006)+LN(k.y+y,.006))*step(abs(k.x),.12+.07*float(i))*.7;}
          l=max(l,LN(z.y,.018)*step(.18,abs(z.x))*step(abs(z.x),.46)+LN(length(z)-.05,.012));float a=atan(z.x,z.y);l+=step(.84,R)*step(R,.94)*LN(mod(a+.2618,.5236)-.2618,.012)*step(abs(a),1.6); }
        else{ /* dial with a needle that follows a real value */
          float v=id<8.5?uVal.x:id<9.5?uVal.y:id<10.5?uVal.z:uVal.w,a=atan(z.x,z.y),A=-2.3+4.6*clamp(v,0.,1.),da=abs(fract((a+2.3)/.46+.5)-.5)*.46;l+=step(abs(a),2.36)*step(.72,R)*step(R,.90)*(1.-smoothstep(.02,.02+px*2.,da*R));vec2 n2=vec2(sin(A),cos(A));l=max(l,(1.-smoothstep(.045,.045+px*2.,abs(z.x*n2.y-z.y*n2.x)+.03*dot(z,n2)))*step(0.,dot(z,n2)+.08)*step(R,.78));l=max(l,1.-smoothstep(.12,.12+px*2.,R)); } }
      l=min(l,1.)*(.90+.10*step(.03,abs(fract(uv.y*2.+uTime*.21)-.5)));vec3 hue=mix(al,vec3(1.,.045,.015),step(.02,al2)*al2/max(al2+l*.3,.001));em=hue*(max(l,al2*1.25)*2.9+.018);em+=vec3(1.,.9,.8)*al.r*max(l-.8,0.)*.5;al=vec3(.010);rough=.07+fine*.10*blot;coat=1.;}
    else if(c0<.5||abs(c0-6.)<.5||abs(c0-7.)<.5){ /* paint over metal */
      float chip=sat(vM.z*(vM.z>0.?1.:0.)*smoothstep(.44,.60,fn2*.65+blot*.45)*.25+vM.z*smoothstep(.44,.60,fn2*.65+blot*.45)+scr1*.85*smoothstep(.34,.56,blot)+smoothstep(.70,.75,fn2)*.62*smoothstep(.48,.62,a1.g))*(c0>6.5?.55:1.);float prim=smoothstep(0.,.35,chip)*(1.-smoothstep(.35,.7,chip));chip=smoothstep(.35,.62,chip);
      al*=mix(.80,1.13,blot)*mix(.93,1.06,a2.g)*(.94+.12*fn2);al=mix(al,al*vec3(.45,.40,.34),smoothstep(.52,.70,a1.g)*.45);al=mix(al,vec3(.12,.05,.028),prim*.35);al=mix(al,vec3(.36,.345,.32),chip);metal=chip*.9;rough=mix(.50+.22*fine,.30,chip);bump=(fine-chip*.9)*.7;if(c0>6.5){rough=mix(.24+.25*smoothstep(.45,.7,blot),.4,chip);coat=.6;}}
    else if(c0<1.5){al*=.8+.5*fine;rough=.52+.28*blot;al=mix(al,vec3(.10,.095,.088),scr1*.4);bump=a2.r*.45;}
    else if(c0<2.5){metal=.92;rough=.26+.34*fine;al*=mix(.62,1.08,blot);al=mix(al,vec3(.07,.055,.04),smoothstep(.56,.72,a1.g)*.6);bump=fine*.5;}
    else if(c0<3.5){vec2 w=q*2400.;float mip=smoothstep(1.8,.6,length(fwidth(q))*2400.);float th=(sin(w.x)*sin(w.y))*mip;al*=(.80+.22*th)*mix(.68,1.18,blot)*(.8+.4*a2.g);rough=.92;sheen=.35;bump=th*.18+a2.r*.7+(texture2D(uNoise,vec2(q.x*2.3+q.y*.8,q.y*6.+q.x)).r+texture2D(uNoise,vec2(q.x*5.,q.y*1.9-q.x*2.)).g)*4.2;al*=.72+.5*smoothstep(.35,.62,texture2D(uNoise,vec2(q.x*2.3+q.y*.8,q.y*6.+q.x)).r);}
    else if(abs(c0-8.)<.5){al=vec3(.010,.011,.012);rough=.045+.10*smoothstep(.55,.75,fine)*blot;coat=1.;metal=0.;}
    if(bump!=0.){float e=.0011,fade=smoothstep(.0035,.0006,length(fwidth(q)))*(sheen>0.?1.6:1.);vec2 g=vec2(dot(texture2D(uNoise,(q+vec2(e,0.))*7.3+.31).rg,vec2(.5)),dot(texture2D(uNoise,(q+vec2(0.,e))*7.3+.31).rg,vec2(.5)))-fine;n=normalize(n-mat3(modelMatrix)*(tx*g.x+ty*g.y)*2.6*fade*(gl_FrontFacing?1.:-1.));}
    {vec3 a=dFdx(vN),b=dFdy(vN);rough=sqrt(min(1.,rough*rough+min(.30,(dot(a,a)+dot(b,b))*.9)));}
    float up=sat(vLN.y);al=mix(al,vec3(.16,.14,.115),up*.16*smoothstep(.35,.7,a1.g)*step(c0,7.5)*(1.-coat));rough=clamp(rough+(1.-open)*.12,.04,1.);al*=mix(.55,1.,smoothstep(0.,.35,open));
    vec3 F0=mix(vec3(coat>.5?.07:.04),al,metal),df=al*(1.-metal);float nl=sat(dot(n,uSun)),nv=max(dot(n,v),.03),sun=uVis*mix(.12,1.,cloudSun(vP));
    if(nl>0.&&sun>.02)sun*=uIx<0.?smoothstep(.1,.8,dot(bent,uSun))*smoothstep(.05,.5,open):shade();
    vec3 h=normalize(v+uSun);float nh=sat(dot(n,h)),A=rough*rough;A*=A;float D=A/(3.1416*pow(nh*nh*(A-1.)+1.,2.)),k=(rough+1.)*(rough+1.)*.125,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
    vec3 F=F0+(1.-F0)*pow(1.-sat(dot(h,v)),5.),c=(df*.95+min(D*G,10.)*F)*SUNC*1.15*nl*sun;
    /* soft light through whatever part of the glass this spot can see, plus what bounces around inside */
    vec3 rf=reflect(-v,n),Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);float see=smoothstep(-.35,.75,dot(rf,bent)+open*1.1-.55);
    vec3 in0=mix(vec3(.030,.029,.028),vec3(.055,.046,.035),sat(-n.y*.5+.5))*(.6+1.1*uVis);
    c+=df*(envP(bent,1.)*open*1.25+in0*(.35+open))+sheen*al*pow(1.-nv,4.)*envP(bent,1.)*open;
    c+=mix(in0*(.4+.6*open),envP(rf,rough),see*mix(sqrt(open),1.,coat*.6))*Fr*1.2;
    /* the displays light their surroundings */
    for(int i=0;i<3;i++){vec3 L=vec3((float(i)-1.)*.46,-.34,i==1?-.70:-.62)-vL;float d2=dot(L,L);vec3 l=normalize(mat3(modelMatrix)*L);c+=(df*sat(dot(n,l)*.7+.3)+F0*pow(sat(dot(rf,l)),mix(60.,4.,rough))*1.5)*uGl*.020/(d2+.012);}
    c+=(df+F0*.4)*localLight(vP,n)*(open*.36+.05);
    gl_FragColor=vec4(min(c,vec3(3.5))+em,0.); }`,Object.assign({uSM:{value:new THREE.Matrix4()},uIx:{value:-1},uAt:{value:pitAtlas()},uStick:{value:new THREE.Vector3()},uHead:{value:new THREE.Vector3()},uTwin:{value:0},uPil:{value:0},uGl:{value:new THREE.Vector3()},uLive:{value:null},uMap:{value:null},uBlip:{value:[0,1,2].map(()=>new THREE.Vector4())},uVal:{value:new THREE.Vector4()},uAtt:{value:new THREE.Vector3()},uSh:shipU.uSh,uVis:shipU.uVis},un),{side:THREE.DoubleSide,extensions:{derivatives:true}});

/* ---------- Bunkers: black stone and iron, half swallowed by the forest ---------- */
const block=(w,h,d,x,y,z,tw=1,td=1,ry=0)=>{const R=[[0,1,1],[1,tw,td]].map(([k,a,b])=>[[w/2*a,y+h*k,d/2*b],[-w/2*a,y+h*k,d/2*b],[-w/2*a,y+h*k,-d/2*b],[w/2*a,y+h*k,-d/2*b]]);const g=skin(R,false);if(ry)g.rotateY(ry);return g.translate(x,0,z)};
let bunkG=null;
function bunkers(){ if(bunkG)return bunkG;const S='#17181a',S2='#101113',I='#232527',L='#ffb45a',out=[],rib=(p,n,w,x0,x1,y,h,z,d,c)=>{for(let i=0;i<n;i++)p.push([block(w,h,d,lerp(x0,x1,n>1?i/(n-1):.5),y,z,.8,.7),c])};
  { const p=[],r=rng(12); // blockhouse with one long firing slit
    p.push([block(44,30,30,0,-24,0,.94,.9),S],[block(36,7,23,0,6,-.5,.86,.80),S],[block(37,2.2,25,0,14.6,-1,.97,.96),S2],[block(29,1.7,19,0,13,-.5),K0],[block(26,1.0,.5,0,13.3,9.15),L,1],[block(18,5,13,2,16.8,-2,.78,.74),S],[block(8,3.5,7,5,21.6,-3,.8,.8),I]);
    rib(p,8,1.6,-17,17,5.5,8,11.6,3.4,S2);rib(p,6,1.1,-12,12,16.8,4.2,3.6,2,I);for(const x of[-13,13])p.push([block(6,9,6,x,6,12.5,.7,.6),S],[block(1.1,2.4,.3,x,8,15.35),L,1]);
    p.push([block(7,8,2.5,0,-1,15.2,.9,1),S2],[block(3.6,5.2,.4,0,0,16.5),K0],[block(3.8,.25,.3,0,5.4,16.7),L,1],[cyl0(.16,.10,17,9,29,-4),I],[cyl0(.09,.09,11,10.2,26,-4.4),I],[block(3,.12,.12,9,33,-4),I],[block(2,.12,.12,9,35,-4),I],[new THREE.SphereGeometry(.34,10,8).translate(9,37.7,-4),'#ff3018',1]);
    for(let i=0;i<26;i++)p.push([block(.6+r()*2.4,.4+r()*1.4,.6+r()*2.2,lerp(-16,16,r()),14.7+(r()<.5?2:0),lerp(-9,6,r())),r()<.5?I:S2]);out.push(p) }
  { const p=[],r=rng(5); // leaning watch-tower with fins
    p.push([block(26,30,26,0,-24,0,.92,.92),S],[block(17,26,15,0,5.5,0,.62,.66),S],[block(15,5.4,13.5,0,29.5,1,1.1,1.16),S2],[block(14.5,1.3,.5,0,31.6,8.4),L,1],[block(.5,1.3,9,7.9,31.6,1),L,1],[block(.5,1.3,9,-7.9,31.6,1),L,1],[block(12,2.4,11,0,34.9,.6,.8,.8),S],[block(5,2,5,-1,37.3,0,.7,.7),I]);
    for(const [x,z,q] of [[9,0,0],[-9,0,0],[0,8.5,1],[0,-8.5,1]])p.push([block(q?1.8:6,25,q?6:1.8,x,4,z,q?.8:.28,q?.28:.8),S2]);for(let i=0;i<7;i++)p.push([block(.35,.5,.3,3.1-(i%2)*.2,9+i*2.7,6.6-i*.32),L,1]);
    p.push([cyl0(.14,.08,14,3,46,-1),I],[new THREE.SphereGeometry(.32,10,8).translate(3,53.1,-1),'#ff3018',1],[block(20,7,14,-14,-3,-3,.9,.86),S],[block(15,.8,.5,-14,1.6,3.55),L,1]);for(let i=0;i<14;i++)p.push([block(.8+r()*2,.6+r()*1.6,.8+r()*2,-14+(r()-.5)*14,3.8,-3+(r()-.5)*9),I]);out.push(p) }
  { const p=[],r=rng(19); // buried battery: three drums under a ribbed roof
    p.push([block(52,26,28,0,-22,0,.95,.88),S],[block(47,2,24,0,4,0,.98,.95),S2]);for(const x of[-15,0,15]){p.push([new THREE.CylinderGeometry(5.4,6.8,8,HI?28:16).translate(x,9.6,0),S],[new THREE.CylinderGeometry(4.2,5.6,2.2,HI?28:16).translate(x,14.6,0),I],[new THREE.CylinderGeometry(5.75,5.75,.55,28).translate(x,11.4,0),L,1],[new THREE.CylinderGeometry(6.2,6.2,.9,28).translate(x,12.2,0),S2],[new THREE.CylinderGeometry(1.1,1.4,3,14).translate(x+1.2,16.8,-.6),I]);for(let i=0;i<10;i++){const g=block(1.1,9,2.6,0,5,6.4,.8,.35);g.rotateY(i/10*TAU);p.push([g.translate(x,0,0),S2])}}
    rib(p,12,1.7,-23,23,-3,8.5,13.4,3,S2);p.push([block(9,7,3,-7.5,-3,14.6,.9,.9),S],[block(5,4.6,.4,-7.5,-2.4,16.2),K0],[block(5,.25,.3,-7.5,2.5,16.3),L,1]);for(let i=0;i<20;i++)p.push([block(.8+r()*2.6,.5+r()*1.5,.8+r()*2.4,(r()-.5)*44,5.9,(r()<.5?-1:1)*(8+r()*3)),r()<.5?I:S2]);out.push(p) }
  return bunkG=out.map(p=>merge(p,5)) }
const K0='#050506',cyl0=(a,b,l,x,y,z)=>new THREE.CylinderGeometry(b,a,l,10).translate(x,y,z);
const BUNK=[[26,17,24],[19,15,40],[29,17,18]]; // half-length, half-depth, height
// Every few hundred metres of forest, one stands in a clearing. Same place every time you pass.
function site(k){ if(h2(k,4711)>.24||h2(k-1,4711)<=.24)return null;const s=h2(k,99)<.5?-1:1,z=-(k+.5)*TUNE.chunk,u=s*(72+h2(k,17)*48),x=centre(z)+u;return{k,s,u,x,z,v:Math.floor(h2(k,23)*3),r:-s*Math.PI/2+(h2(k,31)-.5)*.7,y:ground(x,z)} }

/* ---------- Sky: clouds ray-marched once into a texture ---------- */
const QUAD_V=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
let skyCache=null;
function bakeSky(R,w,h){ const rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false});rt.texture.wrapS=THREE.RepeatWrapping;rt.texture.generateMipmaps=true;rt.texture.minFilter=THREE.LinearMipmapLinearFilter;
  const m=mat(QUAD_V,`varying vec2 vUv;
  float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 uv=(p.xy+vec2(37.,17.)*p.z)+f.xy;vec2 g=texture2D(uNoise,(uv+.5)/256.,-10.).ba;return mix(g.x,g.y,f.z);}
  float dens(vec3 p,int o){vec3 q=p*.00115;float f=n3(q)*.5+n3(q*2.1+3.)*.26;if(o>2)f+=n3(q*4.3+7.)*.14+n3(q*9.1+1.)*.075;if(o>4)f+=n3(q*19.)*.04;else f+=.02;
    float y=(p.y-850.)/1500.,big=n3(p*.00031+9.);return sat((f-.60+(big-.42)*.42-abs(y-.3)*.2)*4.2)*smoothstep(0.,.1,y)*smoothstep(1.,.55,y);}
  void main(){ float az=vUv.x*6.2831853,el=vUv.y*vUv.y*1.5708;vec3 d=vec3(cos(el)*sin(az),sin(el),-cos(el)*cos(az));float s=dot(d,uSun);
    vec3 sky=mix(vec3(.42,.49,.58),vec3(.12,.22,.40),smoothstep(0.,.75,d.y));sky+=vec3(.8,.62,.4)*pow(sat(s),7.)*.5;
    float y=max(d.y,.012),t0=850./y,t1=min(2350./y,t0+5200.),T=1.,st=(t1-t0)/84.;vec3 C=vec3(0.);
    float ph=.75+.9*pow(sat(s*.5+.5),5.);
    for(int i=0;i<84;i++){vec3 p=d*(t0+st*(float(i)+n3(d*900.)));p.y=850.+(p.y-850.)*1.;float a=dens(p,6);if(a>.004){float l=0.;for(int k=1;k<5;k++)l+=dens(p+uSun*float(k*k)*42.,3)*float(2*k-1);
        float lit=exp(-l*.55),g=sat((p.y-850.)/1100.);vec3 c=mix(vec3(.24,.26,.31),vec3(.42,.45,.50),g)+vec3(1.1,1.02,.89)*lit*ph;float e=1.-exp(-a*st*.0105);C+=T*e*c;T*=1.-e;if(T<.02)break;}}
    vec3 c=C+sky*T;float hz=exp(-d.y*7.);c=mix(c,mix(vec3(.50,.51,.54),vec3(.98,.88,.76),pow(sat(s*.5+.5),4.)),hz*.8);gl_FragColor=vec4(c,1.);}`);
  const s=new THREE.Scene(),q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m),c=new THREE.Camera();q.frustumCulled=false;s.add(q);
  R.setRenderTarget(rt);R.render(s,c);R.setRenderTarget(null);m.dispose();return rt.texture; }

/* ---------- Scene ---------- */
function create(R,opt={}){
  const q0=Object.assign({mb:1,rb:1,bloom:1,flare:1,streak:1,dof:1,ca:1,grain:1,shake:1,bars:1,aa:1,taa:1,sharp:.35},QUALITY[opt.phone?'medium':'high'],opt.q),phone=!q0.fx,CH_N=q0.view,NT=q0.trees,NN=q0.nn;TUNE.behind=q0.view<18?6:8;
  assets(R);
  U.uZ.value.set((CH_N-TUNE.behind-1.35)*TUNE.chunk,(TUNE.behind-1)*TUNE.chunk);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(TUNE.fov,2,.4,9500);scene.add(cam);
  const add=(m,o=0)=>{m.frustumCulled=false;m.renderOrder=o;scene.add(m);return m};
  // sky dome
  const skyT=skyCache=skyCache||bakeSky(R,opt.phone?1280:2048,opt.phone?384:640);U.uSky.value=skyT;
  const sky=add(new THREE.Mesh(new THREE.SphereGeometry(9000,32,20),mat(`varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    `uniform sampler2D uSky;varying vec3 vD;void main(){vec3 d=normalize(vD);float az=atan(d.x,-d.z)/6.2831853,v=sqrt(max(asin(max(d.y,0.))/1.5708,.0));vec3 c=textureLod(uSky,vec2(az,clamp(v,.004,.996)),0.).rgb;float s=sat(dot(d,uSun));c+=vec3(1.,.86,.66)*(pow(s,2600.)*26.+pow(s,220.)*1.1+pow(s,24.)*.1);gl_FragColor=vec4(c,1.);}`,{},{side:THREE.BackSide,depthWrite:false})),4.9);
  // far ranges: two ridges that drift slowly with you
  const peaks=[[6200,900,3,.99],[4300,560,8,.97]].map(([d,hh,sd,par],k)=>{ const p=[],N=[],n=220,m=14,at=(i,j)=>{const a=i/n*TAU,q=j/m,x=Math.sin(a)*d,z=-Math.cos(a)*d,h=hh*(.35+.9*(1-Math.abs(2*fbm(x/1500+sd*9,z/1500,4)-1))),b=(fbm(x/420+q*2,z/420+sd,3)-.5)*460*(1-q*.5);return[x*(1-(1-q)*.16)+b*.4,-200+(h+200)*q*(.95+.05*noise(i*.7,j)),z*(1-(1-q)*.16)+b*.4]};
    const g=new THREE.BufferGeometry(),ix=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)p.push(...at(i%n,j));for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;ix.push(a,b,a+1,a+1,b,b+1)}
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    const o=add(new THREE.Mesh(g,mat(`varying vec3 vP,vN,vL;void main(){vL=position;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      `uniform sampler2D uRock;varying vec3 vP,vN,vL;void main(){vec3 n=normalize(vN);if(dot(n,cameraPosition-vP)<0.)n=-n;vec4 a=texture2D(uRock,vec2(vL.x+vL.z,vL.y*.7)*.0011),b=texture2D(uRock,vec2(vL.x-vL.z,vL.y*.6)*.0043);
      n=normalize(n+vec3(a.r-.5,(a.g-.5)*.6,b.r-.5)*1.5);vec3 al=mix(vec3(.10,.095,.09),vec3(.34,.29,.25),a.b*.6+b.b*.4);
      vec3 c=al*(SUNC*sat(dot(n,uSun))*mix(.35,1.,cloudSun(vP*1.3))+ambient(n));gl_FragColor=vec4(airFar(c,mix(cameraPosition,vP,${k?'.62':'.62'})),1.);}`,{uRock:tex.rock},{side:THREE.DoubleSide})),4.8);o.par=par;return o });
  // terrain tiles
  const idx=[];for(let j=0;j<NZ;j++)for(let i=0;i<NC-1;i++){const a=j*NC+i,b=a+NC;idx.push(a,a+1,b,b,a+1,b+1)}
  const DF={defines:{FARLOD:1,WQ:q0.wave}},DN={defines:{WQ:q0.wave}},terrM=mat(TERR_V,TERR_F,{uRock:tex.rock,uGround:tex.ground},{...DN,extensions:{derivatives:true}}),terrF=mat(TERR_V,TERR_F,{uRock:tex.rock,uGround:tex.ground},{...DF,extensions:{derivatives:true}}),imU={uAtlas:tex.atlas,uNear:{value:q0.near}},impM=mat(IMP_V,IMP_F,imU,{side:THREE.DoubleSide,extensions:{derivatives:true}}),impF=mat(IMP_V,IMP_F,imU,{...DF,side:THREE.DoubleSide,extensions:{derivatives:true}}),fadeO={defines:{FARLOD:1,WQ:q0.wave,FADE:1},extensions:{derivatives:true},transparent:true,depthWrite:true,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor},terrX=mat(TERR_V,TERR_F,{uRock:tex.rock,uGround:tex.ground},fadeO),impX=mat(IMP_V,IMP_F,imU,{...fadeO,side:THREE.DoubleSide}),terrZ=mat(TERR_V,TERR_F,{uRock:tex.rock,uGround:tex.ground},{...fadeO,defines:{...fadeO.defines,ZP:1},colorWrite:false}),impZ=mat(IMP_V,IMP_F,imU,{...fadeO,colorWrite:false,side:THREE.DoubleSide});   // Z: depth only, so just the nearest fading surface is blended
  const quad=new Float32Array([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0]);
  const mistM=mat(`attribute vec4 iP;attribute vec2 iV;varying vec2 vUv;varying vec3 vP;varying float vS;void main(){vec3 v=normalize(cameraPosition-iP.xyz),r=normalize(vec3(v.z,0.,-v.x));vec3 p=iP.xyz+r*position.x*iP.w*2.6+vec3(0.,1.,0.)*(position.y-.5)*iP.w;vUv=vec2(position.x+.5,position.y);vS=iV.x;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    `varying vec2 vUv;varying vec3 vP;varying float vS;void main(){vec2 q=vUv*2.-1.;float n=texture2D(uNoise,vUv*vec2(.42,.2)+vS+uTime*.002).r*.65+texture2D(uNoise,vUv*vec2(1.3,.6)+vS*3.).g*.35;float a=smoothstep(.36,.72,n*(1.25-dot(q,q)*.95))*sat(1.-dot(q,q));float L=distance(vP,cameraPosition);a*=smoothstep(120.,420.,L)*.72*smoothstep(uZ.x,uZ.x-900.,cameraPosition.z-vP.z)*smoothstep(uZ.y,uZ.y-350.,vP.z-cameraPosition.z);
     vec3 c=mix(vec3(.42,.44,.49),vec3(.98,.92,.84),sat(vUv.y*.9+n*.4-.2)*mix(.45,1.,cloudSun(vP)));gl_FragColor=vec4(air(c,vP),a);}`,{},{transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  const tiles=Array.from({length:CH_N},()=>{ const n=NC*(NZ+1),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('aD',new THREE.BufferAttribute(new Float32Array(n*4),4));g.setIndex(idx);
    const q=instAttrs(new THREE.InstancedBufferGeometry(),NT);q.setAttribute('position',new THREE.BufferAttribute(quad,3));q.setIndex([0,1,2,2,1,3]);
    const f=instAttrs(new THREE.InstancedBufferGeometry(),5);f.setAttribute('position',new THREE.BufferAttribute(quad,3));f.setIndex([0,1,2,2,1,3]);f.instanceCount=5;
    return {k:null,todo:0,land:add(new THREE.Mesh(g,terrM),1),wood:add(new THREE.Mesh(q,impM),0),mist:add(new THREE.Mesh(f,mistM),5)} });
  const rockG=(()=>{const g=new THREE.IcosahedronGeometry(1,2),v=g.attributes.position;for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),n=.72+.5*fbm(x*1.3+7+z,y*1.3+z*.8+3,3)+.14*Math.abs(Math.sin(x*3.1+z*2.3));v.setXYZ(i,x*n,y*n*.72,z*n)}g.computeVertexNormals();const N=g.attributes.normal,m=new Map(),ky=i=>`${Math.round(v.getX(i)*500)},${Math.round(v.getY(i)*500)},${Math.round(v.getZ(i)*500)}`;for(let i=0;i<v.count;i++){const k=ky(i),e=m.get(k)||[0,0,0];e[0]+=N.getX(i);e[1]+=N.getY(i);e[2]+=N.getZ(i);m.set(k,e)}for(let i=0;i<v.count;i++){const e=m.get(ky(i)),l=Math.hypot(...e)||1;N.setXYZ(i,e[0]/l,e[1]/l,e[2]/l)}return g})();
  const stoneF=`uniform sampler2D uRock;varying vec3 vP,vN;varying vec4 vC;varying float vA;
    vec4 tri(vec3 p,vec3 w,float s){return texture2D(uRock,p.zy*s)*w.x+texture2D(uRock,p.xz*s)*w.y+texture2D(uRock,p.xy*s)*w.z;}`;
  const boulM=mat(RISE+`varying vec3 vP,vN;varying vec4 vC;varying float vA;void main(){vec4 w=instanceMatrix*vec4(position,1.);vA=position.y;w.y=rise(w.y,w.z);vP=w.xyz;vN=mat3(instanceMatrix)*(normal/vec3(1.));vC=vec4(0.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    stoneF+`void main(){farFade(vP);vec3 n=normalize(vN),w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;vec4 a=tri(vP,w,.16),b=tri(vP,w,.6);n=normalize(n+vec3(a.r+b.r-1.,0.,a.g+b.g-1.)*.9);float wet=1.-smoothstep(-.25,.15,vA+(a.b-.5)*.3);vec3 al=mix(vec3(.05,.048,.046),vec3(.17,.16,.148),a.b*.6+b.b*.4);al=mix(al,vec3(.10,.10,.03),smoothstep(.55,.9,n.y)*smoothstep(.45,.65,texture2D(uNoise,vP.xz*.21).r)*.7);al*=mix(1.,.36,wet);
      vec3 v=normalize(cameraPosition-vP),h=normalize(v+uSun);float s=cloudSun(vP);vec3 c=al*(SUNC*sat(dot(n,uSun))*s+ambient(n)*mix(.55,1.,sat(vA+.6))+localLight(vP,n))+SUNC*pow(sat(dot(n,h)),90.)*wet*.5*s;gl_FragColor=vec4(air(c,vP),1.);}`,{uRock:tex.rock});
  const bunkM=mat(RISE+`attribute vec4 aC;attribute float aAO;varying vec3 vP,vN;varying vec4 vC;varying float vA;void main(){vec4 w=modelMatrix*vec4(position,1.);w.y=rise(w.y,modelMatrix[3].z);vP=w.xyz;vN=mat3(modelMatrix)*normal;vC=aC;vA=aAO;gl_Position=projectionMatrix*viewMatrix*w;}`,
    stoneF+`uniform sampler2D uPanel;void main(){farFade(vP);vec3 n=normalize(vN),v=normalize(cameraPosition-vP);if(vC.a>.5){float fl=.85+.15*sin(uTime*2.+vP.x);if(vC.g<.1)fl=smoothstep(.75,.95,sin(uTime*2.6+vP.z*.01))*3.;gl_FragColor=vec4(air(vC.rgb*2.1*fl,vP),1.);return;}
      vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;vec4 a=tri(vP,w,.045),b=tri(vP,w,.23);vec2 q=w.y>.5?vP.xz:(w.x>w.z?vP.zy:vP.xy);vec3 pt=texture2D(uPanel,q*.031).rgb;float metal=smoothstep(.030,.036,vC.g),line=1.-smoothstep(.16,.42,pt.r);
      n=normalize(n+vec3(a.r-.5,a.g-.5,b.r-.5)*mix(.75,.25,metal));float run=texture2D(uNoise,vec2((vP.x+vP.z)*.11,vP.y*.012)).r,dampc=smoothstep(.45,.62,run);
      vec3 al=vC.rgb*mix(1.1,5.6,a.b*.45+b.b*.35+pt.r*.3)*(1.-line*.75);al=mix(al,al*vec3(.45,.47,.5),dampc*.7);al=mix(al,vec3(.085,.036,.014),metal*smoothstep(.56,.72,texture2D(uNoise,q*.13).g)*.6);
      float moss=smoothstep(.45,.85,n.y+(b.b-.5)*.5)*smoothstep(.40,.62,texture2D(uNoise,vP.xz*.06).r);al=mix(al,mix(vec3(.030,.036,.012),vec3(.17,.10,.025),b.b),moss*.8);
      float ao=vA*vA*.85+.12,s=cloudSun(vP),nl=sat(dot(n,uSun)),rg=mix(mix(.55,.30,dampc),.36,metal)+moss*.4;vec3 h=normalize(v+uSun);float pw=2./max(rg*rg*rg*rg,.002);vec3 c=al*(SUNC*nl*s+ambient(n)*ao+localLight(vP,n)*1.4)+SUNC*pow(sat(dot(n,h)),pw)*nl*s*(pw+8.)*.0032*(1.-moss);
      vec3 rf=reflect(-v,n);c+=mix(vec3(.03,.028,.02),vec3(.50,.54,.60),smoothstep(-.05,.6,rf.y))*(.035+.5*pow(1.-sat(dot(n,v)),5.))*ao*(1.-moss)*(1.2-rg);gl_FragColor=vec4(air(c,vP),1.);}`,{uRock:tex.rock,uPanel:shipU.uPanel});
  const NR=phone?26:60,bG=bunkers();for(const t of tiles){t.rocks=add(new THREE.InstancedMesh(rockG,boulM,NR),.9);t.bunk=add(new THREE.Mesh(bG[0],bunkM),.9);t.rocks.visible=t.bunk.visible=false}
  function fillStone(t){ const r=rng(t.k*613%2147480000+7717),L=TUNE.chunk,z0=-t.k*L,M4=new THREE.Matrix4(),Qt=new THREE.Quaternion(),E=new THREE.Euler(),A=new THREE.Vector3(),B2=new THREE.Vector3();
    for(let i=0;i<NR;i++){const z=z0-r()*L,s=r()<.5?-1:1,in_=r()<.34,d=in_?r()*11:11+Math.pow(r(),1.6)*13,x=centre(z)+s*d,q=(in_?.7:.35)+Math.pow(r(),3)*(in_?2.6:2.2);Qt.setFromEuler(E.set((r()-.5)*.5,r()*6.3,(r()-.5)*.5));t.rocks.setMatrixAt(i,M4.compose(A.set(x,ground(x,z)+q*(in_?.12:.18),z),Qt,B2.set(q*(1+r()*.7),q*(.8+r()*.5),q)))}t.rocks.instanceMatrix.needsUpdate=true;
    const b=t.site;if(b){t.bunk.geometry=bG[b.v];t.bunk.position.set(b.x,b.y,b.z);t.bunk.rotation.y=b.r;t.bunk.updateMatrixWorld()} }
  const siteAt=z=>{const k=Math.floor(-z/TUNE.chunk);return tiles[((k%CH_N)+CH_N)%CH_N].k===k?tiles[((k%CH_N)+CH_N)%CH_N].site:null};
  // Roof height of a bunker under this point, or nothing
  const roof=(x,z)=>{const b=siteAt(z);if(!b)return -1e9;const dx=x-b.x,dz=z-b.z,c=Math.cos(b.r),s=Math.sin(b.r),a=dx*c-dz*s,q=dx*s+dz*c,[w,d,h]=BUNK[b.v];return Math.abs(a)<w&&Math.abs(q)<d?b.y+h*(Math.max(Math.abs(a)/w,Math.abs(q)/d)>.75?.45:.9):-1e9};
  const ext=new Float32Array(NC*(NZ+3)*3);
  function* fillLand(t,k){ t.k=k;t.site=site(k);const L=TUNE.chunk,z0=-k*L,g=t.land.geometry.attributes,p=g.position.array,nn=g.normal.array,ad=g.aD.array;t.prof=[];
    for(let j=-1;j<=NZ+1;j++){ const z=z0-j*L/NZ,c=centre(z),A=profile(z,-1),Bp=profile(z,1);t.prof[j+1]=[A,Bp];
      for(let i=0;i<NC;i++){ const s=i<SIDE?-1:1,P=s<0?A:Bp,d=colD(Math.abs(i-SIDE),P.W),x=c+s*d,o=((j+1)*NC+i)*3;ext[o]=x;ext[o+1]=height(P,d,x,z);ext[o+2]=z;if(i%40===39)yield } }
    for(let j=0;j<=NZ;j++)for(let i=0;i<NC;i++){ const e=((j+1)*NC+i)*3,o=(j*NC+i)*3,q=(j*NC+i)*4,l=e-(i>0?3:0),r=e+(i<NC-1?3:0),f=e+NC*3,b=e-NC*3;
      const ax=ext[r]-ext[l],ay=ext[r+1]-ext[l+1],az=ext[r+2]-ext[l+2],bx=ext[f]-ext[b],by=ext[f+1]-ext[b+1],bz=ext[f+2]-ext[b+2];let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;const m=Math.hypot(x,y,z)||1;if(y<0){x=-x;y=-y;z=-z}
      nn[o]=x/m;nn[o+1]=y/m;nn[o+2]=z/m;p[o]=ext[e];p[o+1]=ext[e+1];p[o+2]=ext[e+2];
      const s=i<SIDE?0:1,P=t.prof[j+1][s],col=Math.abs(i-SIDE),d=colD(col,P.W),aa=d/P.W,zz=ext[e+2];
      ad[q+1]=clamp(sm(.97,1.05,aa)*1.25-(aa>1?sm(.72,.95,y/m)*.35:0),0,1.2);
      ad[q+2]=sm(.58,.74,noise(zz/52+d*.006+s*31,s*9+2.5))*sm(.5,.95,aa)*(aa<=1?1:0);ad[q+3]=(s?1:-1)*d;if(i===NC-1)yield }
    const G=4;for(let j=0;j<=NZ;j+=G)for(let i=0;i<NC;i+=G){const o=(j*NC+i)*3;ad[(j*NC+i)*4]=sunlit(p[o],p[o+1],p[o+2]);if(i%16===0)yield}
    for(let j=0;j<=NZ;j++){const j0=Math.min(NZ-G,j-j%G),fj=(j-j0)/G;for(let i=0;i<NC;i++){if(j%G===0&&i%G===0)continue;const i0=Math.min(NC-1-G,i-i%G),fi=(i-i0)/G,v=(a,b)=>ad[(a*NC+b)*4];
      ad[(j*NC+i)*4+0]=lerp(lerp(V0(ad,j0,i0),V0(ad,j0,i0+G),fi),lerp(V0(ad,j0+G,i0),V0(ad,j0+G,i0+G),fi),fj)}}
    yield;const b=t.site;if(b){const [w,d,h]=BUNK[b.v];for(let v=0;v<NC*(NZ+1);v++){const x=p[v*3]-b.x,z=p[v*3+2]-b.z,R=Math.hypot(x,z);if(R>95)continue;ad[v*4+2]=Math.max(ad[v*4+2],(1-sm(w*.9,w*1.45,R))*.8);
        const al=-(x*SUN.x+z*SUN.z)/Math.hypot(SUN.x,SUN.z),lt=Math.abs(x*SUN.z-z*SUN.x)/Math.hypot(SUN.x,SUN.z);if(al>-d)ad[v*4]*=1-.85*(1-sm(w*.75,w*1.1,lt))*(1-sm(h*1.2,h*1.75,al))}}
    g.position.needsUpdate=g.normal.needsUpdate=g.aD.needsUpdate=true; }
  const V0=(ad,j,i)=>ad[(j*NC+i)*4];
  const tc=new THREE.Color();
  function* fillWood(t){ const k=t.k,L=TUNE.chunk,z0=-k*L,r=rng(k*7919%2147480000+100003),g=t.wood.geometry.attributes,p=t.land.geometry.attributes.position.array,ad=t.land.geometry.attributes.aD.array,A=g.iP.array,T=g.iT.array,V=g.iV.array;let n=0;
    const put=(ci,rj,h,cell,wf,c,shade,sink)=>{ const i=Math.min(NC-2,Math.floor(ci)),j=Math.min(NZ-1,Math.floor(rj)),fi=ci-i,fj=rj-j,o=j*NC+i,S=(a,s,q)=>lerp(lerp(a[o*s+q],a[(o+1)*s+q],fi),lerp(a[(o+NC)*s+q],a[(o+NC+1)*s+q],fi),fj);
      A.set([S(p,3,0),S(p,3,1)-sink,S(p,3,2),h],n*4);const l=shade*(.72+.56*r());T.set([c.r*l,c.g*l,c.b*l,S(ad,4,0)],n*4);V[n*2]=cell;V[n*2+1]=wf*(r()<.5?-1:1);n++; };
    let guard=0;while(n<NT*.86&&guard++<NT*3){if(!(guard&63))yield; const s=r()<.5?0:1,rj=r()*NZ,W=t.prof[Math.floor(rj)+1][s].W,d=25+Math.pow(r(),.86)*(W*1.0-25),i=F*Math.pow(d/W,1/1.15),ci=SIDE+(s?i:-i),o=(Math.round(rj)*NC+Math.round(ci))*4;
      if(ad[o+2]>r()*.8+.12)continue;if(t.site){const ox=t.land.geometry.attributes.position.array,e=o/4*3;if(Math.hypot(ox[e]-t.site.x,ox[e+2]-t.site.z)<BUNK[t.site.v][0]+3+r()*5)continue} const z=z0-rj*L/NZ,x=d*(s?1:-1),big=fbm(x/150+20,z/150,2),fine=noise(x/38+7,z/38),q=.5+(big-.5)*.62+(fine-.5)*.34+(r()-.5)*.62,a=d/W;
      const spruce=q<.5-(s?.06:0),h=(spruce?17+r()*15:13+r()*12)*(1-.38*a*a)*(d<60?1.1:1);
      if(spruce)put(ci,rj,h,r()<.6?0:r()<.7?1:5,.5,TINT.spruce,1,.8);
      else{ const m=r();tc.copy(q>.78||m<.16?TINT.orange:m<.36?TINT.lime:TINT.gold);if(m>.36&&m<.55)tc.lerp(TINT.lime,.45);put(ci,rj,h,2+Math.floor(r()*3),.47,tc,1,.8); } }
    guard=0;while(n<NT*.9&&guard++<NT){ const s=r()<.5?-1:1,i=F+1+r()*K,rj=r()*NZ,ci=SIDE+s*i,o=(Math.round(rj)*NC+Math.round(ci))*3;if(t.land.geometry.attributes.normal.array[o+1]<.5+r()*.25)continue;put(ci,rj,6+r()*8,r()<.6?0:3,.38,r()<.55?TINT.spruce:TINT.gold,1,1.4); } // ledge trees
    yield;while(n<NT){ if(!(n&63))yield;const s=r()<.5?-1:1,rj=r()*NZ,d=16+Math.pow(r(),1.7)*110,W=t.prof[Math.floor(rj)+1][s<0?0:1].W,m=noise((d*s)/16+90,(z0-rj*L/NZ)/16),q=r();tc.copy(m>.66?TINT.red:q<.5?TINT.gold:q<.72?TINT.orange:q<.86?TINT.lime:TINT.brush);put(SIDE+s*F*Math.pow(d/W,1/1.15),rj,2.2+r()*4.2,6+Math.floor(r()*2),.95,tc,.95,.3); }
    yield;g.iB.array.fill(0);t.count=n;t.wood.geometry.instanceCount=n;for(const a of ['iP','iT','iV','iB'])g[a].needsUpdate=true;index(t);
    const f=t.mist.geometry.attributes;for(let i=0;i<5;i++){const s=r()<.5?-1:1,z=z0-r()*L,P=profile(z,s),x=centre(z)+s*(P.W+CLIFF*(.1+r()*1.1));f.iP.array.set([x,170+P.H*(.35+.6*r()),z,90+r()*150],i*4);f.iV.array[i*2]=r()}f.iP.needsUpdate=f.iV.needsUpdate=true; }
  // Trees are solid: each tile keeps its trees in 14 m buckets, and canopy() gives the foliage height at any point
  const CELL=14,GX=90,GZ=Math.ceil(TUNE.chunk/CELL)+1;
  function index(t){ t.head=t.head||new Int32Array(GX*GZ);t.next=t.next||new Int32Array(NT);t.head.fill(-1);const z0=-t.k*TUNE.chunk;t.cx=centre(z0-TUNE.chunk/2);const A=t.wood.geometry.attributes.iP.array;
    for(let i=0;i<t.count;i++){const c=Math.floor((A[i*4]-t.cx)/CELL)+GX/2,q=Math.floor((z0-A[i*4+2])/CELL);if(c<0||c>=GX||q<0||q>=GZ)continue;const o=q*GX+c;t.next[i]=t.head[o];t.head[o]=i} }
  const tileAt=z=>{const k=Math.floor(-z/TUNE.chunk),t=tiles[((k%CH_N)+CH_N)%CH_N];return t.k===k&&t.woodOK?t:null};
  function eachTree(x,z,fn){ const z1=z+CELL,z2=z-CELL,a=tileAt(z1),b=tileAt(z2);for(const t of a===b?[a]:[a,b]){if(!t)continue;const z0=-t.k*TUNE.chunk,c=Math.floor((x-t.cx)/CELL)+GX/2,q=Math.floor((z0-z)/CELL),A=t.wood.geometry.attributes.iP.array,V=t.wood.geometry.attributes.iV.array;
      for(let j=q-1;j<=q+1;j++){if(j<0||j>=GZ)continue;for(let i=c-1;i<=c+1;i++){if(i<0||i>=GX)continue;for(let n=t.head[j*GX+i];n>=0;n=t.next[n])fn(A[n*4],A[n*4+1],A[n*4+2],A[n*4+3],V[n*2],t,n)}}} }
  function canopy(x,z,R=6){ let m=-1e9;eachTree(x,z,(a,b,c,h,k)=>{const D=Math.hypot(a-x,c-z),Rb=h*(k>5.5?.5:.24);if(D<R+Rb)m=Math.max(m,b+h*(1-Math.max(0,D-R)/Rb))});return m }
  // The flight line: ground ahead averaged over a second or so, so craft glide over the land instead of tracing every bump and treetop
  const over=u=>lerp(TUNE.lowOver,TUNE.treeOver,sm(9,40,Math.abs(u)));
  function line(u,z,speed,vu){ let sum=0,n=0,m=-1e9;const len=Math.hypot(1,bend(z));for(let i=-3;i<13;i++){const t=i/12*TUNE.glide,zz=z-speed*t/len,uu=u+vu*clamp(t,0,.7),x=centre(zz)+uu,b=siteAt(zz),g=Math.max(ground(x,zz),0)+over(uu)+(b?Math.max(0,BUNK[b.v][2]-20)*(1-sm(45,115,Math.hypot(x-b.x,zz-b.z))):0),w=1-Math.abs(i-3)/14;sum+=g*w;n+=w;m=Math.max(m,g-Math.abs(t)*7)}const a=sum/n;return a+Math.max(0,m-a)*.62 }
  const spring=(o,t,dt,w)=>{const a=w*w*(t-o.F)-2*w*o.FV;o.FV+=a*dt;o.F+=o.FV*dt}; // critically damped
  const jobs=[];let job=null;
  const fwd=new THREE.Vector3();
  function tilesFor(z,all){ const b=Math.floor(-z/TUNE.chunk)-TUNE.behind+1;for(let k=b;k<b+CH_N;k++){const t=tiles[((k%CH_N)+CH_N)%CH_N];if(t.want!==k){t.want=k;t.landOK=t.woodOK=false;jobs.push([t,k,0])}}
    if(all)jobs.sort((a,b)=>Math.abs(a[1]*TUNE.chunk+z)-Math.abs(b[1]*TUNE.chunk+z));
    // New ground is built a slice at a time, a millisecond or two per frame, so nothing ever hitches
    const T0=performance.now(),lim=all?1e9:1.1+jobs.length*.45;while(jobs.length){if(!job){const [t,k,s]=jobs.shift();if(t.want!==k)continue;job={t,k,s,g:s?fillWood(t):fillLand(t,k)}}
      if(job.t.want!==job.k){job=null;continue}let done=false;do{done=job.g.next().done}while(!done&&performance.now()-T0<lim);if(!done)break;const {t,k,s}=job;job=null;if(!s){t.landOK=true;jobs.unshift([t,k,1])}else{fillStone(t);t.woodOK=true}if(performance.now()-T0>=lim)break}
    cam.getWorldDirection(fwd);
    for(const t of tiles){ const z0=-t.k*TUNE.chunk,ahead=cam.position.z-z0+TUNE.chunk*.5,see=!(fwd.z<-.35&&ahead<-TUNE.chunk*.9)&&!(fwd.z>.35&&ahead>TUNE.chunk*.9);t.land.visible=see&&!!t.landOK;t.wood.visible=t.mist.visible=see&&!!t.woodOK;t.rocks.visible=t.wood.visible&&Math.abs(ahead)<700;t.bunk.visible=t.wood.visible&&!!t.site;const A=Math.abs(ahead),far=A>TUNE.chunk*(q0.view<16?1.05:q0.view<22?1.6:2.2);t.land.material=far?terrF:terrM;t.wood.material=far?impF:impM;t.wood.renderOrder=1+A*.0002;t.land.renderOrder=1.012+A*.0002;if(ahead>U.uZ.value.x-500-TUNE.chunk*.5||-ahead>U.uZ.value.y-370-TUNE.chunk*.5){t.land.material=terrX;t.wood.material=impX;t.land.renderOrder=4.95-A*1e-5;t.wood.renderOrder=t.land.renderOrder+1e-6;for(const m of [t.land,t.wood]){if(!m.userData.z){const c=new THREE.Mesh(m.geometry,m===t.land?terrZ:impZ);c.frustumCulled=m.frustumCulled;c.renderOrder=4.92;m.add(c);m.userData.z=c}m.userData.z.visible=true}}else for(const m of [t.land,t.wood])if(m.userData.z)m.userData.z.visible=false;
      if(t.woodOK)t.wood.geometry.instanceCount=Math.round(t.count*lerp(1,.42,sm(1000,2900,Math.abs(ahead)))) } }
  // near trees
  const ng=instAttrs(nearTree(),NN),near=add(new THREE.Mesh(ng,mat(NEAR_V,NEAR_F,{uBranch:tex.branch,uNear:{value:q0.near}},{side:THREE.DoubleSide})),-1);
  function gather(){ let n=0;const a=ng.attributes,cx=cam.position.x,cz=cam.position.z,cy=cam.position.y,R2=(q0.near*1.03+4)**2;
    for(const t of tiles){ if(!t.woodOK)continue;const z0=-t.k*TUNE.chunk;if(cz-60>z0||cz+60<z0-TUNE.chunk)continue;const g=t.wood.geometry.attributes,A=g.iP.array;
      for(let i=0;i<t.count&&n<NN;i++){const dx=A[i*4]-cx,dz=A[i*4+2]-cz;if(dx*dx+dz*dz>R2||g.iV.array[i*2]>5.5)continue;const dy=A[i*4+1]-cy;if(dx*dx+dz*dz+dy*dy>R2)continue;
        for(let q=0;q<4;q++){a.iB.array[n*4+q]=g.iB.array[i*4+q];a.iP.array[n*4+q]=A[i*4+q];a.iT.array[n*4+q]=g.iT.array[i*4+q]}a.iV.array[n*2]=g.iV.array[i*2];a.iV.array[n*2+1]=g.iV.array[i*2+1];n++} }
    ng.instanceCount=n;near.visible=n>0;for(const k of ['iP','iT','iV','iB'])a[k].needsUpdate=true; }

  const ship=makeShip();ship.rotation.order='YXZ';ship.traverse(o=>{o.frustumCulled=false});scene.add(ship);
  const foes=[0,1].map(i=>{const f=makeFoe();f.rotation.order='YXZ';f.visible=false;f.traverse(o=>{o.frustumCulled=false});scene.add(f);f.ph=i*2.4;return f});
  // leaves in the air
  const LN=phone?160:320,leaf=Float32Array.from({length:LN*3},(_,i)=>h2(i,3)*90),lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(LN*3),3));
  const leaves=add(new THREE.Points(lg,mat(WIND+`varying vec3 vP;varying float vI;void main(){vP=position+wash(position-vec3(0.,6.,0.),14.,position.y)*3.;vI=fract(float(gl_VertexID)*.618);vec4 m=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(160./-m.z,1.,9.)*(.6+vI*.7);}`,
    `varying vec3 vP;varying float vI;void main(){vec2 q=gl_PointCoord-.5;float a=vI*20.+uTime*4.;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;if(length(q*vec2(1.,2.2))>.5)discard;vec3 c=mix(vec3(.42,.22,.04),vec3(.3,.34,.05),step(.6,vI));gl_FragColor=vec4(air(c*(SUNC*.35*cloudSun(vP)+.35),vP),1.);}`)),2);
  // vapour ribbons, one pair per craft
  const VN=34;
  function makeTrail(tips){ const g=new THREE.BufferGeometry(),a=new Float32Array(VN*2*2*3),f2=new Float32Array(VN*2*2*2),ix=[];
    for(let s=0;s<2;s++)for(let i=0;i<VN;i++)for(let e=0;e<2;e++){const o=(s*VN+i)*2+e;f2[o*2]=1-i/(VN-1);f2[o*2+1]=e*2-1;if(i<VN-1&&!e)ix.push(o,o+1,o+2,o+2,o+1,o+3)}
    g.setAttribute('position',new THREE.BufferAttribute(a,3));g.setAttribute('aF',new THREE.BufferAttribute(f2,2));g.setIndex(ix);
    const m=mat(`attribute vec2 aF;varying vec2 vF;varying vec3 vP;void main(){vF=aF;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,`uniform float uK;varying vec2 vF;varying vec3 vP;void main(){float a=sat(1.-vF.y*vF.y)*sat(vF.x)*uK*.36*smoothstep(8.,40.,distance(vP,cameraPosition));gl_FragColor=vec4(vec3(.5,.5,.52)*a,a);}`,{uK:{value:0}},{...keepA,blendDst:THREE.OneMinusSrcAlphaFactor,side:THREE.DoubleSide});
    const mesh=add(new THREE.Mesh(g,m),6),h=[],p=new THREE.Vector3(),sd=new THREE.Vector3();
    return (obj,dir,k)=>{ mesh.visible=k>.01&&obj.visible!==false;h.unshift(tips.map(q=>p.set(...q).applyMatrix4(obj.matrixWorld).clone()));if(h.length>VN)h.pop();if(!mesh.visible)return;m.uniforms.uK.value=k;sd.copy(cam.position).sub(obj.position).cross(dir).normalize();
      for(let s=0;s<2;s++)for(let i=0;i<VN;i++){const q=h[Math.min(i,h.length-1)][s],w=.03+i*.006;for(let e=0;e<2;e++){const o=((s*VN+i)*2+e)*3,z=(e*2-1)*w;a[o]=q.x+sd.x*z;a[o+1]=q.y+sd.y*z;a[o+2]=q.z+sd.z*z}}g.attributes.position.needsUpdate=true } }
  const shipTrail=makeTrail([[-5.9,0,-2],[5.9,0,-2]]);foes.forEach((q,i)=>{q.trail=makeTrail([[3.7,-2.1,3.4],[-3.7,-2.1,3.4]])});
  // things thrown up by low passes: kind 0 leaves, 1 spray, 2 dust
  const PN=phone?260:620,pp=new Float32Array(PN*3),pq=new Float32Array(PN*4),pv=new Float32Array(PN*3),pl=new Float32Array(PN*2),pg=new THREE.BufferGeometry();let pn=0;
  pg.setAttribute('position',new THREE.BufferAttribute(pp,3));pg.setAttribute('aQ',new THREE.BufferAttribute(pq,4));
  const PV=`attribute vec4 aQ;uniform float uH;varying vec4 vQ;varying vec3 vP;void main(){vQ=aQ;vP=position;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=(KEEP)&&aQ.y>.001?clamp(aQ.x*uH*projectionMatrix[1][1]/-m.z,1.,MAXS):0.;if(gl_PointSize==0.)gl_Position=vec4(2.,2.,2.,1.);}`,uH={value:400};
  const bits=[add(new THREE.Points(pg,mat(PV.replace('KEEP','aQ.z<.5||aQ.z>2.5').replace('MAXS','26.'),`varying vec4 vQ;varying vec3 vP;void main(){vec2 q=gl_PointCoord-.5;float a=vQ.w*30.+uTime*(6.+vQ.w*9.);q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;if(length(q*vec2(1.,1.4+abs(sin(a*1.7))*2.2))>.48)discard;vec3 c=mix(vec3(.26,.155,.042),mix(vec3(.19,.075,.032),vec3(.12,.13,.04),step(.8,vQ.w)),step(.55,vQ.w));if(vQ.z>2.5){gl_FragColor=vec4(vec3(5.,1.5,.22)*vQ.y*(.6+.4*sin(uTime*9.+vQ.w*40.)),1.);return;}gl_FragColor=vec4(air(c*(SUNC*.42*cloudSun(vP)+.4+localLight(vP,uSun)),vP),1.);}`,{uH})),2),
    add(new THREE.Points(pg,mat(PV.replace('KEEP','aQ.z>.5&&aQ.z<2.5').replace('MAXS',phone?'90.':'170.'),`varying vec4 vQ;varying vec3 vP;void main(){vec2 q=gl_PointCoord-.5;float n=texture2D(uNoise,q*.4+vQ.w*7.).r;float a=sat(pow(sat(1.-length(q)*2.),1.4)*(n*2.4-.45))*vQ.y*smoothstep(3.,16.,distance(vP,cameraPosition));vec3 c=mix(vec3(.80,.85,.9),vec3(.33,.28,.21),step(1.5,vQ.z))*(SUNC*.26*cloudSun(vP)+.42)+localLight(vP,uSun)*.4;gl_FragColor=vec4(air(c,vP),a);}`,{uH},{transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor})),6)];
  const toss=(kind,x,y,z,vx,vy,vz,size,life)=>{const i=pn;pn=(pn+1)%PN;pp[i*3]=x;pp[i*3+1]=y;pp[i*3+2]=z;pv[i*3]=vx;pv[i*3+1]=vy;pv[i*3+2]=vz;pl[i*2]=life;pl[i*2+1]=life;pq[i*4]=size;pq[i*4+1]=1;pq[i*4+2]=kind;pq[i*4+3]=Math.random()};
  function stirBits(dt){ const e=Math.exp(-dt*2.1);for(let i=0;i<PN;i++){if(pl[i*2]<=0){pq[i*4+1]=0;continue}pl[i*2]-=dt;const k=pq[i*4+2],a=Math.max(0,pl[i*2]/pl[i*2+1]);for(let q=0;q<3;q++){pv[i*3+q]*=e;pp[i*3+q]+=pv[i*3+q]*dt}if(k<.5){pp[i*3]+=Math.sin(st.t*5+i)*dt*3;pp[i*3+1]-=dt*2.4}else if(k>2.5){pv[i*3]+=(Math.sin(st.t*2.3+i*1.7)*9+2.5)*dt;pv[i*3+1]+=(5+Math.sin(st.t*3.1+i)*7)*dt;pv[i*3+2]+=Math.cos(st.t*2.7+i*2.1)*9*dt}else pq[i*4]+=dt*(k<1.5?5:7);pq[i*4+1]=k<.5?1:k>2.5?a:a*(k<1.5?.22:.26)}pg.attributes.position.needsUpdate=pg.attributes.aQ.needsUpdate=true }
  const acc=[0,0,0],rnd=a=>(Math.random()-.5)*a;
  // A craft low over water lifts spray; low over trees it strips leaves
  function downwash(i,p,dir,speed,dt,power){ const u=p.x-centre(p.z),g=ground(p.x,p.z),c=Math.max(canopy(p.x,p.z,7),g),gap=p.y-c;if(gap>20){acc[i]=0;return}const force=power*Math.min(1.5,1-gap/20);acc[i]+=dt*(phone?20:48)*force;
    while(acc[i]>1){acc[i]--;const a=rnd(16),bk=Math.random()*6,x=p.x-dir.x*bk+dir.z*a,z=p.z-dir.z*bk-dir.x*a,uu=x-centre(z),wet=Math.abs(uu)<9&&c-g<2.5;
      if(wet)toss(1,x,ground(x,z)+2,z,dir.x*speed*.25-dir.z*0+dir.z*a*1.1,5+Math.random()*9,dir.z*speed*.25-dir.x*a*1.1,1.2+Math.random()*1.8,.7+Math.random()*.7);
      else if(Math.abs(uu)<17&&Math.random()<.45)toss(2,x,ground(x,z)+1,z,dir.x*speed*.2+dir.z*a,3+Math.random()*5,dir.z*speed*.2-dir.x*a,1.2,.8);
      else toss(0,x,Math.max(c-Math.random()*5,g+1),z,dir.x*speed*.34+dir.z*a*1.6,6+Math.random()*13,dir.z*speed*.34-dir.x*a*1.6,.26+Math.random()*.3,1.6+Math.random()*1.8)} }
  // bolts and blasts
  const boltG=new THREE.CylinderGeometry(.13,.13,20,6).rotateX(Math.PI/2),haloG=new THREE.PlaneGeometry(3,28).rotateX(-Math.PI/2);
  const bolts=Array.from({length:12},()=>{const g=new THREE.Group();g.add(new THREE.Mesh(boltG,glowMat([3.2,9,2],{body:'float f=smoothstep(8.,60.,distance(vP,cameraPosition));'})),new THREE.Mesh(haloG,glowMat([.18,1.1,.1],{body:'float f=pow(sat(1.-length(vUv-.5)*2.),2.)*smoothstep(12.,70.,distance(vP,cameraPosition));'})),new THREE.Mesh(haloG.clone().rotateZ(Math.PI/2),glowMat([.18,1.1,.1],{body:'float f=pow(sat(1.-length(vUv-.5)*2.),2.)*smoothstep(12.,70.,distance(vP,cameraPosition));'})));g.traverse(o=>{o.frustumCulled=false});g.visible=false;g.v=new THREE.Vector3();scene.add(g);return g});
  const fireM=()=>mat(`uniform float uR;varying vec2 vUv;varying vec3 vP;uniform float uSz;void main(){vUv=uv;vec4 m=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);vP=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec2 q=uv-.5;q=mat2(cos(uR),sin(uR),-sin(uR),cos(uR))*q;m.xy+=q*uSz;gl_Position=projectionMatrix*m;}`,
    `uniform float uA,uQ,uK,uR;uniform sampler2D dz;uniform vec2 uPx;varying vec2 vUv;varying vec3 vP;
    float f(vec2 q){return texture2D(uNoise,q*.5+uQ+vec2(0.,-uA*.10)).r*.55+texture2D(uNoise,q*1.3+uQ*3.-uA*.16).g*.3+texture2D(uNoise,q*3.1-uQ+uA*.1).r*.15;}
    void main(){float soft=smoothstep(0.,7.,.4*9500./(9500.-textureLod(dz,gl_FragCoord.xy*uPx,0.).r*9499.6)-1./gl_FragCoord.w);if(soft<.004)discard;vec2 q=vUv-.5;float r=length(q)*2.;float n=f(q);
    if(uK<.5){float d=sat((n*1.55-r*.95-uA*.42)*3.4),h=sat(d*(1.35-uA*1.5)+(n-.5)*.6);float e=n-f(q+vec2(.03,.04));vec3 smoke=vec3(.045,.038,.034)*(1.+e*9.)*(SUNC*.3*cloudSun(vP)+.7);vec3 c=mix(smoke,mix(vec3(.55,.055,.004),vec3(2.5,.98,.20),h*h),smoothstep(.12,.55,h));float k=sat(1.7-uA*1.7)*soft*smoothstep(10.,48.,distance(vP,cameraPosition));gl_FragColor=vec4(air(c,vP)*d,d)*k;}
    else{float d=sat((n*1.75-r*1.05-.12)*1.5)*sat(uA*4.)*pow(1.-uA,1.4)*.62;vec2 L=vec2(dot(uSun,vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),dot(uSun,vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])));L=mat2(cos(uR),-sin(uR),sin(uR),cos(uR))*L;float e=sat(.5+(n-f(q+L*.07))*5.5);vec3 c=vec3(.075,.068,.064)*(SUNC*.62*e*cloudSun(vP)+vec3(.42,.46,.54))+localLight(vP,vec3(0.,-1.,0.))*.10;gl_FragColor=vec4(air(c,vP)*d,d)*soft*smoothstep(8.,45.,distance(vP,cameraPosition));}}`,
    {uSz:{value:1},uA:{value:0},uQ:{value:0},uK:{value:0},uR:{value:0},...fxU},{transparent:true,depthWrite:false,depthTest:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor});
  // Fireballs and smoke are soft, so they are marched in a smaller picture of their own, cut against the scene's depth, and laid in afterwards
  const fxS=new THREE.Scene(),fxD=phone?3:2,fxU={dz:{value:null},uPx:{value:new THREE.Vector2()}},addX=(m,o)=>{m.frustumCulled=false;m.renderOrder=o;fxS.add(m);return m};let warm=1;
  const blasts=Array.from({length:phone?16:30},()=>{const m=addX(new THREE.Mesh(new THREE.PlaneGeometry(1,1),fireM()),7);m.visible=false;m.t=9;m.live=false;m.v=new THREE.Vector3();return m});
  // Fireballs are volumes: a boiling cloud of hot gas, marched through step by step, that cools into its own smoke
  const VOLF=`uniform sampler2D dz;uniform vec2 uPx;uniform vec3 uCt;uniform float uR,uAg,uSd,uLf;varying vec3 vP;varying vec2 vE;
    float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 u=(p.xy+vec2(37.,17.)*p.z)+f.xy;vec2 g=textureLod(uNoise,(u+.5)/256.,0.).ba;return mix(g.x,g.y,f.z);}
    // rounded billows: folded noise, stirred so the lobes roll outwards and up
    float boil(vec3 p,int o){vec3 q=p*2.35+uSd*9.;q.y-=uAg*.55;if(o>4)q+=(vec3(n3(q*.9+3.),n3(q*.9+11.),n3(q*.9+23.))-.5)*.9;float a=0.,w=.56;for(int i=0;i<5;i++){if(i>=o)break;a+=w*(1.-abs(n3(q)*2.-1.));q=q*2.17+vec3(3.1,1.7-uAg*.22,5.3);w*=.52;}return a;}
    float lobes(vec3 p){vec3 q=p*1.15+uSd*17.;q.y-=uAg*.20;return n3(q)*.65+n3(q*2.1+4.)*.35;}
    float field(vec3 p,int o,out float b){float rise=smoothstep(.25,2.8,uAg);p.y-=rise*.30;p.xz*=mix(1.,1.12-.30*smoothstep(-.5,.7,p.y),rise);float R=length(p*vec3(1.,mix(1.12,.92,rise),1.));b=clamp((boil(p,o)*(o>4?1.:o>3?1.03:o>2?1.09:1.24)-.42)*1.75,0.,1.);float lb=(lobes(p)-.5)*1.35;
      float d=(.30+b*.46+lb-R)*7.5;d-=smoothstep(uLf*.30,uLf,uAg)*(2.2+(1.-b)*6.5);return clamp(d,0.,1.)*smoothstep(-.78,-.45,p.y);}
    vec3 glowOf(float T){T=max(T,0.);return vec3(1.,.30,.045)*smoothstep(.08,.75,T)*T*1.7+vec3(.9,.62,.16)*pow(smoothstep(.55,1.5,T),1.5)*2.3+vec3(.7,.75,.75)*pow(smoothstep(1.35,2.5,T),2.)*3.2;}
    void main(){vec3 ro=cameraPosition,rd=normalize(vP-ro),oc=ro-uCt;float B=uR*1.42,b=dot(oc,rd),h=b*b-dot(oc,oc)+B*B;if(h<0.)discard;h=sqrt(h);float t0=max(-b-h,0.),t1=-b+h;t1=min(t1,.4*9500./(9500.-textureLod(dz,gl_FragCoord.xy*uPx,0.).r*9499.6)/max(-dot(rd,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])),.05));if(t1<=t0)discard;
      const int N=${q0.fire};float st=(t1-t0)/float(N),t=t0+st*fract(ign(gl_FragCoord.xy)+uTime*7.13),A=1.;vec3 C=vec3(0.);float heat=2.35*exp(-uAg*1.02)+1.1*exp(-uAg*13.),sun=cloudSun(uCt),warm=exp(-uAg*1.15);
      for(int i=0;i<N;i++){vec3 p=(ro+rd*t-uCt)/uR;if(dot(p,p)>1.72){t+=st;continue;}float bl,d=field(p,${phone?3:5},bl);if(d>.004){float R=length(p);
          float T=heat*(.80-R*.42+(.60-bl)*1.75)-uAg*.13;vec3 e=glowOf(T);
          float x1,x2,sh=field(p+uSun*.07,${phone?2:4},x1)*.9+field(p+uSun*.20,3,x2)*1.1+field(p+uSun*.46,2,x2)*1.3;float lit=exp(-sh*1.5);
          vec3 al=mix(vec3(.018,.015,.014),vec3(.052,.048,.046),smoothstep(.4,3.6,uAg));vec3 c=al*(SUNC*1.9*lit*sun+vec3(.50,.55,.64)*(.35+.65*sat(p.y+.5))*mix(.10,1.15,smoothstep(.15,.85,bl)))+vec3(1.,.27,.045)*warm*exp(-R*1.5)*.20*(1.15-bl);
          float dn=d*mix(4.6,1.5,smoothstep(.5,4.,uAg))*mix(1.,.6,smoothstep(.5,1.4,T)),k=1.-exp(-dn*st/uR*4.6);C+=A*k*(c+e);A*=1.-k;if(A<.02)break;}t+=st;}
      float al=1.-A;if(al<.003)discard;float near=smoothstep(uR*.5,uR*1.9,length(oc));near*=mix(1.,smoothstep(1.,.30,length(vE)),smoothstep(uR*3.,uR*1.7,length(oc)));vec3 F=air(C/al,uCt)*al;gl_FragColor=vec4(F,al)*near;}`;
  const preA={transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
  const preX={...preA,depthTest:false,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor},vols=Array.from({length:q0.vols},()=>{const m=addX(new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat(`uniform vec3 uCt;uniform float uR;varying vec3 vP;varying vec2 vE;void main(){vE=position.xy;vec3 f=cameraPosition-uCt;float D=length(f);f/=D;vec3 r=normalize(cross(vec3(0.,1.,0.),f)),u=cross(f,r);float pull=min(uR*.75,D*.5);vP=uCt+f*pull+(r*position.x+u*position.y)*uR*1.5*(D-pull)/D*1.12;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,VOLF,
    {uCt:{value:new THREE.Vector3()},uR:{value:1},uAg:{value:0},uSd:{value:0},uLf:{value:5},...fxU},preX)),8);m.visible=false;m.t=99;m.life=1;return m});
  const burst=(x,y,z,R,delay,life)=>{const v=vols.reduce((a,b)=>a.t/a.life>b.t/b.life?a:b);v.t=-delay;v.life=life;v.R=R;v.p=[x,y,z];v.material.uniforms.uSd.value=Math.random();v.material.uniforms.uLf.value=life};
  // Standing flames: licking tongues on stumps and scorched trunks
  const NFM=phone?26:84,flG=new THREE.InstancedBufferGeometry(),flA=new THREE.InstancedBufferAttribute(new Float32Array(NFM*4),4),flB=new THREE.InstancedBufferAttribute(new Float32Array(NFM*4),4);flG.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,0,0,1,0,0,-1,1,0,1,1,0]),3));flG.setIndex([0,1,2,2,1,3]);flG.setAttribute('iA',flA);flG.setAttribute('iC',flB);flG.instanceCount=NFM;
  const flames=add(new THREE.Mesh(flG,mat(`attribute vec4 iA,iC;varying vec2 vU;varying vec4 vC;varying vec3 vP;void main(){vU=position.xy;vC=iC;vec3 v=cameraPosition-iA.xyz;vec3 r=normalize(vec3(v.z,0.,-v.x));vP=iA.xyz+normalize(v)*.8+r*position.x*iA.w*.40+vec3(uWind.x,1.,uWind.y)*position.y*iA.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`.replace('void main','const vec2 uWind=vec2(.22,.10);void main'),
    `varying vec2 vU;varying vec4 vC;varying vec3 vP;void main(){float t=uTime*1.25+vC.x*31.,y=vU.y,x=vU.x;
      // three speeds of rising noise tear one sheet into tongues; the higher it climbs the more it breaks up
      float a=texture2D(uNoise,vec2(x*.13+vC.x*3.,y*.20-t*.20)).r-.5,b=texture2D(uNoise,vec2(x*.31+vC.x*7.,y*.42-t*.46)).g-.5,c=texture2D(uNoise,vec2(x*.80-vC.x,y*1.0-t*.95)).r-.5,e2=texture2D(uNoise,vec2(x*1.9+vC.x,y*2.1-t*1.7)).g-.5;
      float sx=x+(a*1.1+b*.6)*(.25+y*1.3),env=(.80-.42*y)*smoothstep(-.10,.14,y)-abs(sx);
      float f=env*1.5+(b*1.9+c*1.7+e2*.9)*(.45+y*.8)+a*.8-y*y*1.15+.06;f*=smoothstep(0.,.10,y)*smoothstep(1.,.80,y);
      float d=smoothstep(.04,.50,f)*vC.y;if(d<.004)discard;float T=f*1.25;vec3 e=vec3(1.,.21,.02)*smoothstep(0.,.45,T)*.62+vec3(1.,.44,.07)*pow(smoothstep(.28,1.05,T),1.6)*1.05+vec3(1.,.8,.4)*pow(smoothstep(.95,1.7,T),2.)*.8;
      e*=smoothstep(4.,14.,distance(vP,cameraPosition));gl_FragColor=vec4(air(e,vP)*d,d*.35);}`,{},preA)),7);
  const flame=Array.from({length:NFM},()=>({t:9,life:1}));let fln=0;flA.array.fill(-9e3);
  const light=(x,y,z,h,life,delay=0)=>{const q=flame[fln];q.i=fln;fln=(fln+1)%NFM;q.t=-delay;q.life=life;q.h=h;q.p=[x,y,z];flB.setXYZW(q.i,Math.random(),0,0,0)};
  // Sparks: hot streaks drawn along their own motion
  const SN=phone?110:320,skG=new THREE.InstancedBufferGeometry(),skP=new THREE.InstancedBufferAttribute(new Float32Array(SN*4),4),skV=new THREE.InstancedBufferAttribute(new Float32Array(SN*3),3);skG.setAttribute('position',flG.attributes.position);skG.setIndex([0,1,2,2,1,3]);skG.setAttribute('iA',skP);skG.setAttribute('iV',skV);skG.instanceCount=SN;
  const sparks=add(new THREE.Mesh(skG,mat(`attribute vec4 iA;attribute vec3 iV;varying vec2 vU;varying float vH;void main(){vU=position.xy;vH=iA.w;vec3 v=iV,c=cameraPosition-iA.xyz;/**/float S=length(v)+.01,D=length(c);vec3 r=normalize(cross(v/S,c/D)+1e-4);vec3 p=iA.xyz-v*.034*(1.-position.y)+r*position.x*max(.05,D*.0017)*step(.001,iA.w);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    `varying vec2 vU;varying float vH;void main(){if(vH<.002)discard;float f=sat(1.-vU.x*vU.x)*vU.y*vU.y*smoothstep(0.,.25,vH);gl_FragColor=vec4(mix(vec3(3.,.42,.03),vec3(16.,7.5,2.2),vH*vH)*f,0.);}`,{},preA)),9);
  const spk=Array.from({length:SN},()=>({t:9,life:1,p:new THREE.Vector3(),v:new THREE.Vector3()}));let sn=0;
  const spark=(x,y,z,vx,vy,vz,life)=>{const q=spk[sn];sn=(sn+1)%SN;q.t=0;q.life=life;q.p.set(x,y,z);q.v.set(vx,vy,vz)};
  const fires=[];
  function stirFire(dt){ let any=false;for(const v of vols){v.t+=dt;const on=v.t>0&&v.t<v.life;v.visible=on;if(!on||!v.p)continue;const u=v.material.uniforms,a=v.t;u.uAg.value=a;u.uR.value=v.R*(.30+.70*(1-Math.exp(-a*7)))*(1+a*.10);u.uCt.value.set(v.p[0]+a*1.5,v.p[1]+(1-Math.exp(-a*1.1))*(v.R*.95)+a*2.4,v.p[2]+a*.7)}
    flame.forEach((q,i)=>{if(!q.p)return;q.t+=dt;const a=q.t/q.life;if(a<0||a>=1){flA.setXYZW(i,0,-9e3,0,0);if(a>=1)q.p=null;any=true;return}any=true;const g=sm(0,.12,a)*(1-sm(.55,1,a))*(.86+.14*Math.sin(st.t*11+i*3));flA.setXYZW(i,q.p[0],q.p[1],q.p[2],q.h*(.45+.55*g));flB.array[i*4+1]=g;if(Math.random()<dt*2.6*g)toss(3,q.p[0]+rnd(1),q.p[1]+q.h*.8,q.p[2]+rnd(1),rnd(5)+2,4+Math.random()*6,rnd(5),.05+Math.random()*.06,1.6+Math.random()*2)});flames.visible=any;flA.needsUpdate=flB.needsUpdate=any;
    let s2=false;spk.forEach((q,i)=>{if(q.t>=q.life){if(skP.array[i*4+3]!==0)skP.array[i*4+3]=0;return}s2=true;q.t+=dt;q.v.y-=30*dt;q.v.multiplyScalar(Math.exp(-dt*.9));q.p.addScaledVector(q.v,dt);const g=ground(q.p.x,q.p.z);if(q.p.y<g){q.p.y=g;q.v.y*=-.4;q.v.x*=.6;q.v.z*=.6}const h=Math.max(0,1-q.t/q.life);skP.setXYZW(i,q.p.x,q.p.y,q.p.z,h);skV.setXYZ(i,q.v.x,q.v.y,q.v.z)});sparks.visible=s2;skP.needsUpdate=skV.needsUpdate=s2;
    for(let i=fires.length-1;i>=0;i--){const q=fires[i];q.t+=dt;if(q.t>q.life){fires.splice(i,1);continue}if((q.s-=dt)<0){q.s=.42+Math.random()*.3;puff(1,q.x+rnd(9),q.y+5+Math.random()*4,q.z+rnd(9),9+Math.random()*6,0,4.2+Math.random()*2,6+Math.random()*3,1.9)}} }
  const puff=(k,x,y,z,s,delay,life,vy,grow)=>{const b=blasts.find(b=>!b.live)||blasts.reduce((a,b)=>a.t/a.life>b.t/b.life?a:b);b.live=true;b.t=-delay;b.life=life;b.s=s;b.grow=grow;b.v.set(rnd(3),vy,rnd(3));b.position.set(x,y,z);const u=b.material.uniforms;u.uK.value=k;u.uQ.value=Math.random();u.uR.value=Math.random()*6.28;return b};
  // Shattered wood: trunk lengths and splinters that tumble, bounce and settle
  const ND=phone?80:190,deb=new THREE.InstancedMesh((()=>{const g=new THREE.CylinderGeometry(.46,.58,1,9,5),v=g.attributes.position;for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),a=Math.atan2(z,x),e=Math.abs(y)>.45?1:0,k=.78+.4*h2(Math.round(a*3)+9,Math.round(y*9)+40);v.setXYZ(i,x*k*(e?.72:1),y+(e?Math.sign(y)*(h2(Math.round(a*3)+3,Math.sign(y)+5)-.62)*.55*(Math.hypot(x,z)>.1?1:0):0),z*k*(e?.72:1))}g.computeVertexNormals();return g})(),mat(`attribute vec3 aK;varying vec3 vP,vN,vL;varying vec3 vK;void main(){vK=aK;vL=position;vec4 w=instanceMatrix*vec4(position,1.);vN=mat3(instanceMatrix)*normal;vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    `varying vec3 vP,vN,vL,vK;void main(){vec3 n=normalize(vN);float cap=smoothstep(.40,.52,abs(vL.y)),b=texture2D(uNoise,vec2(atan(vL.x,vL.z)*.4,vL.y*.35+vK.x)).r;vec3 al=mix(mix(vec3(.028,.022,.017),vec3(.15,.115,.085),b),vec3(.22,.135,.062)*(.5+b*.8),max(cap,vK.z));al*=mix(1.,.16,vK.y);vec3 c=al*(SUNC*sat(dot(n,uSun))*cloudSun(vP)+ambient(n))+al*localLight(vP,n)*2.;c+=vec3(2.6,.50,.04)*pow(sat(b*1.8-.55),4.)*vK.y*exp(-vK.x*.55)*(.7+.3*sin(uTime*7.+vK.x));gl_FragColor=vec4(air(c,vP),1.);}`),ND);
  deb.geometry.setAttribute('aK',new THREE.InstancedBufferAttribute(new Float32Array(ND*3),3));add(deb,1);let dn=0;const dM=new THREE.Matrix4(),dS=new THREE.Vector3();
  const chunk=Array.from({length:ND},(_,i)=>{deb.setMatrixAt(i,dM.makeScale(0,0,0));return{on:false,p:new THREE.Vector3(),v:new THREE.Vector3(),w:new THREE.Vector3(),q:new THREE.Quaternion(),s:[1,1],t:0,c:0,r:0}});
  const throwWood=(x,y,z,vx,vy,vz,len,rad,char,raw)=>{const c=chunk[dn];dn=(dn+1)%ND;c.on=true;c.p.set(x,y,z);c.v.set(vx,vy,vz);c.w.set(rnd(16),rnd(16),rnd(16));c.q.setFromEuler(new THREE.Euler(rnd(1),rnd(6),rnd(1)));c.s=[rad,len];c.t=0;c.c=char;c.r=raw};
  // Whole crowns blown clear, tumbling
  const NF=phone?10:22,fg=instAttrs(nearTree(),NF),flyM=mat(NEAR_V,NEAR_F,{uBranch:tex.branch,uNear:{value:1e6}},{side:THREE.DoubleSide}),flyMesh=add(new THREE.Mesh(fg,flyM),0);flyMesh.visible=false;let fn_=0;
  const crowns=Array.from({length:NF},()=>({on:false,p:new THREE.Vector3(),v:new THREE.Vector3()}));
  const topples=[],dirty=new Set(),shocks=U.uS.value;let shn=0;
  function boom(x,y,z,s,hard){ const gy=ground(x,z);y=Math.max(y,gy+s*.45);burst(x,y+s*.32,z,s*1.28,0,6.2);if(!phone||Math.random()<.5)burst(x+rnd(s*1.1),y+s*(.1+Math.random()*.5),z+rnd(s*1.1),s*(.62+Math.random()*.25),.08+Math.random()*.10,4.8);if(!phone)burst(x+rnd(s*1.5),gy+s*.6,z+rnd(s*1.5),s*(.52+Math.random()*.25),.20+Math.random()*.18,4.4);
    fires.push({x,y:gy+4,z,t:0,s:1.3,life:hard?3:9});if(fires.length>5)fires.shift();const sc=U.uSc.value;sc[scn=(scn+1)%5].set(x,z,s*.95,st.t);
    const q=shocks[shn=(shn+1)%3];q.set(x,z,0,.8);st.flash=1;const D=cam.position.distanceTo(tip.set(x,y,z));if(D<150){st.shake=Math.max(st.shake,1.1*(1-D/150));st.bang={p:[x,y,z],t:0}}if(st.cine&&D<150&&st.slow<=0&&st.t>st.slowNext){st.slow=1.5;st.slowNext=st.t+9}
    const A=st.speed*.16;for(let i=0;i<(phone?34:95);i++){const a=Math.random()*TAU,e=Math.pow(Math.random(),.6)*1.35,V=26+Math.pow(Math.random(),2)*78;spark(x,y,z,Math.cos(a)*Math.cos(e)*V,Math.sin(e)*V*.95,Math.sin(a)*Math.cos(e)*V-A,.5+Math.random()*1.5)}
    for(let i=0;i<(phone?8:22);i++)toss(3,x+rnd(s),y+rnd(s*.6),z+rnd(s),rnd(16),8+Math.random()*18,rnd(16)-A*.4,.05+Math.random()*.08,2+Math.random()*3);
    for(let i=0;i<(phone?4:10);i++){const a=Math.random()*TAU;toss(2,x+Math.cos(a)*4,gy+1.5,z+Math.sin(a)*4,Math.cos(a)*42,3+Math.random()*4,Math.sin(a)*42,2.4,1.5)}
    if(hard)return;for(let i=0;i<(phone?5:15);i++){const a=Math.random()*TAU,d=s*(.25+Math.random()*.75),X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d;if(Math.abs(X-centre(Z))>16)light(X,ground(X,Z)-.2,Z,1.3+Math.random()*2.4,2.5+Math.random()*4,.2+d/s*1.9)}
    let killed=0,lit=0;eachTree(x,z,(a,b,c,h,k,t,n)=>{ if(h<1)return;const dx=a-x,dz=c-z,R=Math.hypot(dx,dz)+.01,g=t.wood.geometry.attributes,ex=dx/R,ez=dz/R,tr=g.iT.array;
      if(R<8.5&&killed<(phone?7:12)){ killed++;g.iP.array[n*4+3]=.01;dirty.add(t);if(k>5.5){for(let i=0;i<3;i++)toss(0,a,b+2,c,ex*18+rnd(14),10+Math.random()*16,ez*18+rnd(14),.2,2);return}
          const rad=h*.018,st0=1.2+Math.random()*3.4;throwWood(a,b+st0*.5,c,0,0,0,st0,rad*1.5,1,.6);const L=chunk[(dn+ND-1)%ND];L.w.set(0,0,0);L.v.set(0,0,0);L.q.setFromEuler(new THREE.Euler(rnd(.25),rnd(6),rnd(.25)));L.stump=true;if(killed%2)light(a,b,c,6+Math.random()*6,6+Math.random()*5,.35+Math.random()*.4);
          let y0=b+st0;const parts=phone?1:2;for(let i=0;i<parts;i++){const len=h*(.16+Math.random()*.2);throwWood(a+rnd(1),y0+len*.5,c+rnd(1),ex*(9+Math.random()*20)+rnd(8),12+Math.random()*20,ez*(9+Math.random()*20)+rnd(8)-A,len,rad*(1.1-i*.25),.9,.1);y0+=len}
          for(let i=0;i<(phone?3:9);i++)throwWood(a+rnd(2),b+3+Math.random()*h*.4,c+rnd(2),ex*20+rnd(46),12+Math.random()*36,ez*20+rnd(46)-A,.25+Math.random()*1.3,.025+Math.random()*.055,Math.random()<.5?.8:.2,1);
          for(let i=0;i<(phone?2:5);i++)toss(0,a+rnd(4),b+h*(.4+Math.random()*.5),c+rnd(4),ex*14+rnd(40),6+Math.random()*24,ez*14+rnd(40),.12+Math.random()*.16,2+Math.random()*2);
          if(killed%2)flyCrown(a,b+h*.45,c,h*(.36+Math.random()*.2),ex*(9+Math.random()*16)+rnd(8),18+Math.random()*18,ez*(9+Math.random()*16)+rnd(8)-A,[ex,ez],tr,n*4,g.iV.array[n*2+1],Math.random()*.5+.5,1.8+Math.random()*2.6) }
      else if(R<20&&k<5.5&&Math.hypot(g.iB.array[n*4],g.iB.array[n*4+1])<.02){ g.iB.array[n*4+2]=clamp(1.3-(R-8.5)/9,.05,1);g.iB.array[n*4+3]=st.t+(R-8.5)*.09;dirty.add(t);if(topples.length<30&&Math.random()<.85-R/24)topples.push({t,k:t.k,n,a:.03,w:.25+Math.random()*.4,d:[ex,ez],h,x:a,y:b,z:c,wait:R*.012});
          else if(R<16&&lit<(phone?4:11)){lit++;light(a,b+h*.05,c,h*(.85+Math.random()*.4),6+Math.random()*6,.2+(R-8.5)*.10);if(!phone)light(a+rnd(1.5),b+h*.02,c+rnd(1.5),h*(.45+Math.random()*.3),7+Math.random()*6,.6+(R-8.5)*.12);} } }) }
  let scn=0;
  // A trunk too tall to bow clear of the hull loses its top as the craft arrives
  const lead=new THREE.Vector3();
  function clip(p,dir,speed,room,wide){ for(const a of [16,9,2]){lead.copy(p).addScaledVector(dir,a);eachTree(lead.x,lead.z,(x,y,z,h,k,t,n)=>{ if(k>5.5||h<4)return;const dx=x-p.x,dz=z-p.z,s=dx*dir.x+dz*dir.z,L=Math.hypot(dx-dir.x*s,dz-dir.z*s),gap=p.y-room-y;if(s<-6||s>26||L>wide+h*.16||h*.97<gap)return;
      const g=t.wood.geometry.attributes,nh=Math.max(1.5,gap/.985),tr=g.iT.array;if(nh>=h)return;st.snaps=(st.snaps||0)+1;g.iP.array[n*4+3]=nh;dirty.add(t);if(st.t-(st.snapT||0)<1.1)return;st.snapT=st.t;if(Math.random()<.5)flyCrown(x,y+nh*.8,z,h*.42,dir.x*speed*.32+rnd(16),9+Math.random()*13,dir.z*speed*.32+rnd(16),[dir.x,dir.z],tr,n*4,g.iV.array[n*2+1],0,4+Math.random()*4);
      for(let i=0;i<(phone?2:4);i++)toss(0,x+rnd(3),y+nh,z+rnd(3),dir.x*speed*.35+rnd(22),6+Math.random()*16,dir.z*speed*.35+rnd(22),.2+Math.random()*.25,1.8);
      for(let i=0;i<1;i++)throwWood(x,y+nh,z,dir.x*speed*.4+rnd(20),6+Math.random()*16,dir.z*speed*.4+rnd(20),.5+Math.random()*1.4,.05+Math.random()*.08,0,1) })} }
  function flyCrown(x,y,z,h,vx,vy,vz,d,tr,ti,wf,char,wa){ const o=crowns[fn_],i=fn_,A=fg.attributes;fn_=(fn_+1)%NF;Object.assign(o,{on:true,hit:false,t:0,h,d,a:.05,wa,char,t0:st.t});o.p.set(x,y,z);o.v.set(vx,vy,vz);for(let q=0;q<4;q++)A.iT.array[i*4+q]=tr[ti+q];A.iV.array[i*2]=0;A.iV.array[i*2+1]=wf }
  const eu=new THREE.Euler(),qd=new THREE.Quaternion();
  function stirDebris(dt){ const K=deb.geometry.attributes.aK;let any=false;
    chunk.forEach((c,i)=>{ if(!c.on)return;any=true;c.t+=dt;if(!c.stump){c.v.y-=26*dt;c.p.addScaledVector(c.v,dt);qd.setFromEuler(eu.set(c.w.x*dt,c.w.y*dt,c.w.z*dt));c.q.premultiply(qd);const g=ground(c.p.x,c.p.z)+c.s[0];if(c.p.y<g){c.p.y=g;if(c.v.y<-9)toss(2,c.p.x,g,c.p.z,rnd(6),4,rnd(6),1,.8);c.v.y*=-.32;c.v.x*=.55;c.v.z*=.55;c.w.multiplyScalar(.5)}}
      const life=c.stump?16:8,f=1-sm(life-1.5,life,c.t);if(f<=0||c.p.z>cam.position.z+500){c.on=false;c.stump=false;deb.setMatrixAt(i,dM.makeScale(0,0,0));return}deb.setMatrixAt(i,dM.compose(c.p,c.q,dS.set(c.s[0]*2*f,c.s[1]*f,c.s[0]*2*f)));K.setXYZ(i,c.t,c.c,c.r);if(!c.stump&&c.c>.75&&c.s[1]>1.6&&c.t<2.4&&Math.random()<dt*9){toss(2,c.p.x,c.p.y,c.p.z,rnd(1),1,rnd(1),.5,1.1);if(Math.random()<.5)toss(3,c.p.x,c.p.y,c.p.z,rnd(4),2,rnd(4),.06,1.2)} });
    deb.visible=any;if(any){deb.instanceMatrix.needsUpdate=true;K.needsUpdate=true}
    let m=0;crowns.forEach((o,i)=>{const P=fg.attributes.iP.array,B=fg.attributes.iB.array;if(!o.on){P[i*4+3]=.001;P[i*4+1]=-900;return}m++;o.t+=dt;o.v.y-=24*dt;o.p.addScaledVector(o.v,dt);o.a+=o.wa*dt;const g=ground(o.p.x,o.p.z)+1;if(o.p.y<g){o.p.y=g;o.v.multiplyScalar(.2);o.wa*=.1;if(!o.hit){o.hit=true;for(let q=0;q<9;q++)toss(q%3?0:2,o.p.x+rnd(5),g+1,o.p.z+rnd(5),rnd(18),5+Math.random()*9,rnd(18),q%3?.35:1.6,1.6)}}
      const f=1-sm(7,9,o.t);if(f<=0){o.on=o.hit=false}P[i*4]=o.p.x;P[i*4+1]=o.p.y;P[i*4+2]=o.p.z;P[i*4+3]=Math.max(.001,o.h*f);B[i*4]=o.d[0]*o.a;B[i*4+1]=o.d[1]*o.a;B[i*4+2]=o.char;B[i*4+3]=o.t0});flyMesh.visible=m>0;if(m)for(const k of ['iP','iT','iV','iB'])fg.attributes[k].needsUpdate=true;
    for(let i=topples.length-1;i>=0;i--){const q=topples[i];if(q.t.k!==q.k){topples.splice(i,1);continue}if((q.wait-=dt)>0)continue;q.w+=Math.sin(q.a)*1.9*dt+.12*dt;q.a=Math.min(1.5,q.a+q.w*dt);const B=q.t.wood.geometry.attributes.iB.array;B[q.n*4]=q.d[0]*q.a;B[q.n*4+1]=q.d[1]*q.a;dirty.add(q.t);if(q.a>=1.5){for(let e=0;e<8;e++){const l=q.h*Math.random();toss(e%2?0:2,q.x+q.d[0]*l,q.y+2,q.z+q.d[1]*l,rnd(16),4+Math.random()*7,rnd(16),e%2?.35:2,1.5)}topples.splice(i,1)}}
    for(const t of dirty){t.wood.geometry.attributes.iB.needsUpdate=t.wood.geometry.attributes.iP.needsUpdate=true}dirty.clear();for(const q of shocks)if(q.w>0){q.z+=dt;if(q.z>3.5)q.w=0} }
  const puffSmoke=p=>toss(2,p.x,p.y,p.z,rnd(2),1,rnd(2),.7,1);
  // Both cockpits. Drawn at PS times life size around the eye, so nothing falls inside the lens' near limit; from the eye it looks the same
  const PS=2.4,pit=new THREE.Group(),pitQ=new THREE.Quaternion(),pitE=new THREE.Euler(0,0,0,'YXZ'),stick=new THREE.Vector3(),head=new THREE.Vector3(),pitU={},pitSM=new THREE.Matrix4();pit.visible=false;pit.scale.setScalar(PS);scene.add(pit);let pits=null;const hudS=new THREE.Scene();
  const inPit=v=>v==='nose'||v==='side'||v==='pilot'||v==='foepit';
  // Live displays: one small canvas for figures, one small render for the terrain grid. Everything shown is the real state of the flight
  const live=(()=>{const [c,g]=canvas(768,640),t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;return{c,g,t,at:-1}})(),mapT=new THREE.WebGLRenderTarget(448,288,{samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const blip=[0,1,2].map(()=>new THREE.Vector4()),vals=new THREE.Vector4(),att=new THREE.Vector3(),fired=[9,9];let red=0;
  const MX=31,MZ=46,DX=24,DZ=30,mapS=new THREE.Scene(),mapC=new THREE.PerspectiveCamera(40,448/288,5,2600),mp=new Float32Array(MX*MZ*4),mg=new THREE.BufferGeometry(),ml=new THREE.BufferGeometry(),ma=new THREE.BufferAttribute(mp,4),rowsC=new Map();let mapK=1e9;
  {const L=[],T=[];for(let z=0;z<MZ;z++)for(let x=0;x<MX;x++){const i=z*MX+x;if(x<MX-1)L.push(i,i+1);if(z<MZ-1)L.push(i,i+MX);if(x<MX-1&&z<MZ-1)T.push(i,i+MX,i+1,i+1,i+MX,i+MX+1)}mg.setAttribute('position',ma);ml.setAttribute('position',ma);mg.setIndex(T);ml.setIndex(L)}
  const mapU={uO:{value:new THREE.Vector3()}},mapV=`attribute vec4 position;uniform mat4 projectionMatrix,modelViewMatrix;varying float vK,vD;varying vec3 vW;void main(){vW=position.xyz;vec4 v=modelViewMatrix*vec4(position.xyz,1.);vD=-v.z;vK=position.w;gl_Position=projectionMatrix*v;}`,raw=(f,o={})=>new THREE.RawShaderMaterial({uniforms:mapU,vertexShader:'precision highp float;'+mapV,fragmentShader:'precision highp float;uniform vec3 uO;varying float vK,vD;varying vec3 vW;'+f,...o});
  const mFill=new THREE.Mesh(mg,raw('void main(){float r=length(vW.xz-uO.xz);gl_FragColor=vec4(.035*step(.5,vK),0.,0.,1.);}',{side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:3})),mLine=new THREE.LineSegments(ml,raw('void main(){float f=smoothstep(1350.,350.,vD),h=clamp((vW.y-10.)/260.,0.,1.);gl_FragColor=vec4((mix(.40,.85,h)+vK*.5)*(.16+.84*f),0.,0.,1.);}'));
  const symP=new Float32Array(480*4),symA=new THREE.BufferAttribute(symP,4),symG=new THREE.BufferGeometry();symG.setAttribute('position',symA);const mSym=new THREE.LineSegments(symG,raw('void main(){gl_FragColor=vK>1.5?vec4(.15,1.,0.,1.):vec4(1.,0.,0.,1.);}',{depthTest:false}));for(const m of [mFill,mLine,mSym]){m.frustumCulled=false;mapS.add(m)}mSym.renderOrder=3;
  const rowOf=k=>{let q=rowsC.get(k);if(!q){q=new Float32Array(MX*4);const z=-k*DZ,cx=centre(z);for(let x=0;x<MX;x++){const u=(x-(MX-1)/2)*DX;q[x*4]=cx+u;q[x*4+1]=Math.min(ground(cx+u,z),420);q[x*4+2]=z;q[x*4+3]=Math.abs(u)<DX*.6?1:0}rowsC.set(k,q)}return q};
  const self=()=>st.view==='foepit'?{p:foes[0].position,d:foes[0].dir,sp:st.speed+foes[0].va}:{p:pos,d:f,sp:st.speed};
  function drawMap(){ const me=self(),k0=Math.floor(-me.p.z/DZ)-5;if(k0!==mapK){mapK=k0;for(let z=0;z<MZ;z++)mp.set(rowOf(k0+z),z*MX*4);ma.needsUpdate=true;for(const k of rowsC.keys())if(k<k0-2||k>k0+MZ+4)rowsC.delete(k)}
    let n=0;const ln=(a,b,c,d,e,g2,w)=>{if(n>470)return;symP.set([a,b,c,w,d,e,g2,w],n*4);n+=2},craft=(p,d,w,s)=>{const rx=-d.z,rz=d.x,q=(a,b)=>[p.x+d.x*a+rx*b,p.y,p.z+d.z*a+rz*b],A=q(s*1.5,0),B=q(-s,-s),C=q(-s*.4,0),D=q(-s,s);for(const [a,b] of [[A,B],[B,C],[C,D],[D,A]])ln(...a,...b,w);ln(p.x,p.y,p.z,p.x,ground(p.x,p.z),p.z,w)};
    const inB=st.view==='foepit';craft(pos,f,inB?2:1,13);if(st.fire)foes.forEach((q,i)=>craft(q.position,q.dir,inB?1:2,inB&&!i?13:10));
    for(let c=Math.floor(-me.p.z/TUNE.chunk)-1,e=0;e<Math.ceil(1500/TUNE.chunk)+2;e++){const b=site(c+e);if(!b)continue;const y=ground(b.x,b.z)+3,r=11;for(const [a,d,g2,h] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]){ln(b.x+a*r,y,b.z+d*r,b.x+g2*r,y,b.z+h*r,1);ln(b.x+a*r,y,b.z+d*r,b.x+a*r,y+14,b.z+d*r,1);ln(b.x+a*r,y+14,b.z+d*r,b.x+g2*r,y+14,b.z+h*r,1)}}
    symG.setDrawRange(0,n);symA.needsUpdate=true;mapU.uO.value.copy(me.p);const fy=ground(me.p.x,me.p.z);mapC.position.set(me.p.x-me.d.x*150,Math.max(me.p.y+80,fy+118),me.p.z-me.d.z*150);mapC.lookAt(me.p.x+me.d.x*260,fy+30,me.p.z+me.d.z*260);const o=R.getRenderTarget();R.setRenderTarget(mapT);R.setClearColor(0,1);R.clear();R.render(mapS,mapC);R.setRenderTarget(o) }
  function drawLive(){ const {g,t}=live,me=self(),B=st.view==='foepit',Fm='ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace',ink=(v,a)=>{g.fillStyle=g.strokeStyle=a?`rgb(40,${v},0)`:`rgb(${v},0,0)`},T=(s,x,y,h,al='left',v=255,a=0)=>{ink(v,a);g.font=`700 ${h}px ${Fm}`;g.textAlign=al;g.textBaseline='middle';g.fillText(s,x,y)},bar=(x,y,w,h,k,a)=>{const n=16;for(let i=0;i<n;i++){ink(i/n<k?255:42,a&&i/n<k);g.fillRect(x+i*w/n,y,w/n*.68,h)}},box=(x,y,w,h,v=110)=>{ink(v);g.lineWidth=2;g.strokeRect(x,y,w,h)};
    g.fillStyle='#000';g.fillRect(0,0,768,640);const kmh=me.sp*3.6,alt=Math.max(0,me.p.y-ground(me.p.x,me.p.z)),thr=clamp(.55+(me.sp-TUNE.cruise)/(TUNE.boost-TUNE.cruise)*.45,0,1),hot=Math.min(fired[0],fired[1])<.9&&!B,tgt=B?pos:foes[0].position,rng_=me.p.distanceTo(tgt);
    const roll=B?clamp(-foes[0].vu*.02,-1,1):-ship.rotation.z*.72,G_=1+Math.abs(B?foes[0].vu*.05:st.vx*4.2),climb=B?foes[0].vy||0:st.FV+st.vy*TUNE.strafeY;
    // systems
    T('SYSTEMS',14,22,29);T(B?'UNIT 1':'ALL OK',370,22,25,'right',170);ink(120);g.fillRect(14,38,356,2);[['SPEED',kmh/(TUNE.boost*3.9),`${Math.round(kmh)}`],['THRUST',thr,`${Math.round(thr*100)}%`],['ALT',alt/160,`${Math.round(alt)} M`],['ENG L',.45+thr*.42,`${Math.round(410+thr*470+Math.sin(st.t*3)*4)}\u00b0`],['ENG R',.45+thr*.41,`${Math.round(405+thr*468+Math.sin(st.t*2.3)*4)}\u00b0`],['LOAD',G_/7,`${G_.toFixed(1)} G`]].forEach(([n,k,v],i)=>{const y=62+i*33;T(n,14,y,27);bar(122,y-11,128,22,k);T(v,370,y,27,'right')});
    // tactical: valley walls, river and contacts from above
    {const X=384,sc=.20,cx=X+150,cy=214,rx=-me.d.z,rz=me.d.x,P=(x,z)=>{const a=x-me.p.x,b=z-me.p.z;return[cx+(a*rx+b*rz)*sc,cy-(a*me.d.x+b*me.d.z)*sc]};g.save();g.beginPath();g.rect(X+8,40,284,208);g.clip();ink(66);g.lineWidth=2;for(const e of [250,500,750]){g.beginPath();g.arc(cx,cy,e*sc,0,TAU);g.stroke()}
      for(const [s,w,v] of [[-1,1,220],[1,1,220],[-1,2,110],[1,2,110],[0,0,130]]){ink(v);g.lineWidth=v>200?4:2;g.beginPath();for(let i=0;i<18;i++){const z=me.p.z+180-i*66,u=s?s*(profile(z,s).W+(w>1?CLIFF*.8:0)):0,q=P(centre(z)+u,z);i?g.lineTo(...q):g.moveTo(...q)}g.stroke()}
      ink(255);g.lineWidth=4;g.beginPath();g.moveTo(cx,cy-13);g.lineTo(cx+9,cy+9);g.lineTo(cx,cy+4);g.lineTo(cx-9,cy+9);g.closePath();g.stroke();const C=B?[[pos,1]]:st.fire?foes.map((q,i)=>[q.position,fired[i]<.9]):[];for(const [p,h] of C){const q=P(p.x,p.z);ink(255,h);g.fillRect(q[0]-7,q[1]-7,14,14)}g.restore();
      T('TACTICAL',X+14,22,29);if(hot){if(st.t*5%1<.6)T('INCOMING',X+370,22,29,'right',255,1)}else T(`${C.length} CONTACT${C.length===1?'':'S'}`,X+370,22,25,'right',170);C.forEach(([p,h],i)=>{T(`C${i+1}`,X+302,66+i*66,27,'left',255,h);T(`${Math.round(me.p.distanceTo(p))} M`,X+302,92+i*66,25,'left',200,h)});T('1 KM',X+302,232,23,'left',120)}
    // target data, for the pursuer
    {const y=256,rel=st.speed-me.sp,lock=rng_<150;T('TARGET',14,y+22,29);T(fired[0]<.45?'FIRING':lock?'LOCKED':'TRACKING',370,y+22,27,'right',255,fired[0]<.45);ink(120);g.fillRect(14,y+38,356,2);T('RANGE',14,y+68,27);T(`${Math.round(rng_)} M`,370,y+68,30,'right');T('CLOSURE',14,y+108,27);T(`${rel>0?'-':'+'}${Math.abs(Math.round(rel*3.6))} KM/H`,370,y+108,29,'right');T('HEIGHT',14,y+148,27);T(`${Math.round(tgt.y-me.p.y)} M`,370,y+148,29,'right');T('GUN HEAT',14,y+194,27);bar(150,y+180,220,26,clamp(1-fired[0]*.55,.08,1),fired[0]<.45)}
    // caption over the terrain grid
    {const X=384,y=256;T('TERRAIN',X+14,y+22,27);T('1.2 KM',X+370,y+22,23,'right',190);const hd=((Math.atan2(me.d.x,-me.d.z)*180/Math.PI)+360)%360;T(`HDG ${String(Math.round(hd)%360).padStart(3,'0')}`,X+14,y+238,23,'left',200);T(`AGL ${Math.round(alt)} M`,X+370,y+238,23,'right',200)}
    T(`${Math.round(kmh)}`,190,560,74,'right');T('KM/H',204,576,30);T(thr>.8?'BOOST':'CRUISE',374,560,30,'right',200);
    if(B)T(fired[0]<.45?'FIRING':`${rng_<150?'LOCK':'TRACK'}  ${Math.round(rng_)} M`,576,606,40,'center',255);t.needsUpdate=true;
    vals.set(kmh/(TUNE.boost*3.9),alt/160,thr,G_/7);att.set(roll,clamp(climb*.006,-.3,.3),0) }
  function instruments(dt){ fired[0]+=dt;fired[1]+=dt;if(snap)live.at=-1;const on=fired[0]<.42?1:0;red+=(on-red)*(1-Math.exp(-dt*(on?30:9)));if(!pits||!inPit(st.view)||st.free)return;const me=self(),B=st.view==='foepit',rx=-me.d.z,rz=me.d.x,set=(i,p,h)=>{const a=p.x-me.p.x,b=p.z-me.p.z,x=(a*rx+b*rz)/190,y=(a*me.d.x+b*me.d.z)/190,l=Math.max(1,Math.hypot(x,y)/.86);blip[i].set(x/l,y/l,1,h?1:0)};set(0,B?pos:foes[0].position,!B&&fired[0]<.9);set(1,foes[1].position,!B&&fired[1]<.9);blip[2].z=0;if(!st.fire&&!B)blip[0].z=blip[1].z=0;
    pits.s.material.uniforms.uFire.value=red;if(st.t-live.at>.12||st.t<live.at){live.at=st.t;drawLive()} }
  function loadPits(){ if(pits||!window.PITS)return !!pits;const mk1=(k,o)=>{const u={uSM:{value:pitSM},uStick:{value:stick},uHead:{value:head},uGl:{value:new THREE.Vector3(...o.gl)},uTwin:{value:o.twin||0},uPil:{value:o.pil||0},uLive:{value:live.t},uMap:{value:mapT.texture},uBlip:{value:blip},uVal:{value:vals},uAtt:{value:att}},m=new THREE.Mesh(pitGeo(k),pitMat(u));m.frustumCulled=false;m.renderOrder=-1;pit.add(m);return m};
    const gA=[1.0,.20,.055],gB=[.50,.72,.09];pits={a:mk1('a',{gl:gA}),p:mk1('p',{gl:gA,pil:1}),b:mk1('b',{gl:gB,twin:1})};
    // the glass: smears that catch the sun, and faint reflections of the displays
    const pane=(...q)=>{const [a,b,c,d]=q;return[...a,...b,...c,...a,...c,...d]},gl=(tri,col)=>{const g=soup(tri.flat()),m=new THREE.Mesh(g,mat(`varying vec3 vL,vP;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,`uniform sampler2D uLive;uniform vec3 uGl;uniform float uVis;varying vec3 vL,vP;void main(){vec3 v=normalize(vP-cameraPosition);vec2 q=vL.xy*vec2(1.,1.3)+vL.z*.7;float sm=smoothstep(.50,.80,texture2D(uNoise,q*1.1).r)*.6+smoothstep(.62,.80,texture2D(uNoise,q*vec2(9.,1.6)).g)*.5+smoothstep(.70,.82,texture2D(uNoise,q*5.).r)*.35;float m=max(dot(v,uSun),0.);vec3 c=SUNC*uVis*cloudSun(vP)*sm*(.010+.10*pow(m,6.)+.35*pow(m,60.));
        vec2 g=vec2(abs(vL.x)*2.3-.42+vL.z*.25,(vL.y+.05)*2.6);if(g.x>.02&&g.x<.98&&g.y>.02&&g.y<.98&&abs(vL.x)>.2){vec2 k=vec2(.5+(1.-g.x)*.5,(1.-g.y)*.25);float e=(1.-smoothstep(.2,.95,g.y))*smoothstep(.02,.2,g.y);c+=uGl*(textureLod(uLive,vec2(fract(k.x*2.)*.5,.6+k.y*1.6),1.).r+textureLod(uLive,vec2(fract(k.x*2.)*.5+.012,.604+k.y*1.6),1.).r*.4)*.085*e;}
        gl_FragColor=vec4(c,0.);}`,{uLive:{value:live.t},uGl:{value:new THREE.Vector3(...col)},uVis:shipU.uVis},{...keepA,side:THREE.DoubleSide}));m.frustumCulled=false;m.renderOrder=12;pit.add(m);return m};
    const W=[];for(const s of [-1,1])W.push(pane([s*.50,-.25,-1.10],[s*.76,-.2,.02],[s*.74,-.2,.02],[s*.565,.55,-.50]));W.push(pane([-.50,-.25,-1.10],[.50,-.25,-1.10],[.545,.34,-.67],[-.545,.34,-.67]));pits.ga=gl(W,gA);
    pits.gb=gl([pane([-.34,-.23,-1.13],[.34,-.23,-1.13],[.70,.06,-1.13],[-.70,.06,-1.13]),pane([-.70,.06,-1.13],[.70,.06,-1.13],[.34,.40,-1.13],[-.34,.40,-1.13])],gB);
    // the pursuer's gunsight: drawn as if far away, so it sits on you, not on the glass
    const sight=new THREE.Mesh(soup(pane([-.123,-.118,-.80],[.123,-.118,-.80],[.123,.03,-.80],[-.123,.03,-.80])),mat(`varying vec3 vL;void main(){vL=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`uniform vec3 uT;uniform float uFire,uHs;uniform sampler2D uLive;varying vec3 vL;float li(float d,float w){return smoothstep(w,w*.35,abs(d));}void main(){vec2 p=vL.xy/-vL.z,q=p-uT.xy;q*=1.+uFire*.35;float r=length(q),a=atan(q.y,q.x),w=.00105+uFire*.0006,f=li(r-.036,w)*step(.35,abs(sin(a*2.)))+li(r-.052,w)*step(.93,abs(cos(a*6.)))*.8+li(r-.0035,.0018);
        vec2 c=p-vec2(0.,-.056);f+=li(c.x,w)*step(abs(c.y),.012)+li(c.y,w)*step(abs(c.x),.012);for(int i=-2;i<3;i++)f+=li(p.y-float(i)*.030+.056,w*.8)*step(.095,abs(p.x))*step(abs(p.x),i==0?.140:.122);f+=li(abs(q.x)-.030,w)*step(abs(abs(q.y)-.026),.006)*uT.z+li(abs(q.y)-.030,w)*step(abs(abs(q.x)-.026),.006)*uT.z;
        vec2 e=smoothstep(vec2(.153,.0),vec2(.146,.0),vec2(abs(p.x),0.));f+=uFire*(1.-smoothstep(.0,.006,abs(max(abs(q.x),abs(q.y))-.074)))*step(.040,min(abs(q.x),abs(q.y)))*1.2;vec2 tq=(p-vec2(-.138,-.146))/vec2(.276,.046);if(tq.x>0.&&tq.x<1.&&tq.y>0.&&tq.y<1.)f+=texture2D(uLive,vec2(.5+tq.x*.5,tq.y*.1)).r;f*=smoothstep(.153,.140,abs(p.x));vec3 hc=mix(vec3(.62,1.,.10),vec3(1.,.035,.012),uFire);f=min(f,1.);vec2 gq=abs(q);f+=exp(-abs(r-.040)*190.)*(.10+.16*uFire)+.018+.03*uFire;f*=smoothstep(.153,.146,abs(p.x));gl_FragColor=vec4(mix(vec3(.60,.98,.16),vec3(1.,.10,.05),uFire)*f*uHs,1.);}`,{uFire:{value:0},uHs:{value:1},uLive:{value:live.t},uT:{value:new THREE.Vector3()}},{...keepA,side:THREE.DoubleSide}));sight.frustumCulled=false;sight.renderOrder=13;sight.matrixAutoUpdate=false;hudS.add(sight);pits.s=sight;warm=1;return true }

  /* ---------- Film finish: motion blur, bloom, grade ---------- */
  const VP=new THREE.Matrix4(),pVP=new THREE.Matrix4(),VPn=new THREE.Matrix4(),VQ=new THREE.Matrix4(),JM=new THREE.Matrix4(),tmpM=new THREE.Matrix4(),jit=new THREE.Vector2(),crM=[0,1,2,3].map(()=>({now:new THREE.Matrix4(),was:new THREE.Matrix4()})),crP=[0,1,2,3].map(()=>new THREE.Vector4());let jn=0,tk=0;const szO=new THREE.Vector2();let kb=0,zoomK=0,expo=1.02,flareVis=0,focus=30,aperture=0,bars=0;
  const mk=(s={})=>new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,...s});
  const main=mk({samples:q0.msaa});main.depthTexture=new THREE.DepthTexture(4,4,THREE.UnsignedIntType);const b1=mk({depthBuffer:false}),b2=mk({depthBuffer:false}),b3=mk({depthBuffer:false}),b4=mk({depthBuffer:false}),b5=mk({depthBuffer:false}),b6=mk({depthBuffer:false}),b7=mk({depthBuffer:false});
  const fs=new THREE.Scene(),fc=new THREE.Camera(),fq=new THREE.Mesh(new THREE.PlaneGeometry(2,2));fq.frustumCulled=false;fs.add(fq);
  const post=(f,u)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:HP+QUAD_V,fragmentShader:HP+f,depthTest:false,depthWrite:false});
  const brightM=post(`uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=(vec2(mod(float(i),2.),floor(float(i)/2.))-.5)*2.;c+=min(texture2D(t,vUv+o*px).rgb,vec3(8.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.7,l),1.);}`,{t:{value:null},px:{value:new THREE.Vector2()}});
  const blurM=post(`uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`,{t:{value:null},d:{value:new THREE.Vector2()}});
  const comp=mk({depthBuffer:false}),cA=mk({depthBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),cB=mk({depthBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),csT=mk({depthBuffer:false}),fxT=mk({depthBuffer:false});csT.setSize(q0.cs,q0.cs);U.uCS.value=csT.texture;const CSZ=9000;
  const CLOUD=`#define CB ${TUNE.cloudBase.toFixed(1)}
#define CT ${TUNE.cloudDepth.toFixed(1)}
  float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 u=(p.xy+vec2(37.,17.)*p.z)+f.xy;vec2 g=textureLod(uNoise,(u+.5)/256.,0.).ba;return mix(g.x,g.y,f.z);}
  float cover(vec2 p){p+=uTime*vec2(11.,6.);return textureLod(uNoise,p*.000135,0.).r*.66+textureLod(uNoise,p*.00041+.37,0.).g*.34;}
  float dens(vec3 p,int o){float h=(p.y-CB)/CT;if(h<0.||h>1.)return 0.;float c=cover(p.xz),b=sat((c-.492)*6.);if(b<=0.)return 0.;float top=mix(.35,1.,b);b*=smoothstep(0.,.10,h)*smoothstep(top,top*.45,h);
    vec3 q=p+uTime*vec3(11.,2.,6.);float e=n3(q*.0036)*.56+n3(q*.0083+5.)*.28;if(o>0)e+=n3(q*.0190+9.)*.12+n3(q*.047)*.055;else e+=.085;return sat((b-(1.-e)*.80)*3.4);}`;
  // what the clouds let through, seen from the sun: the same clouds you see overhead darken the ground
  const csM=mat(QUAD_V,CLOUD+`varying vec2 vUv;void main(){vec2 g=uCM.xy+(vUv-.5)/uCM.z;float s=0.;for(int i=0;i<9;i++){float y=CB+CT*(float(i)+.5)/9.*.8;s+=dens(vec3(g.x+uSun.x/uSun.y*y,y,g.y+uSun.z/uSun.y*y),0);}gl_FragColor=vec4(vec3(mix(.20,1.,exp(-s*1.3))),1.);}`,{},{depthTest:false,depthWrite:false});
  const NS=Math.max(2,q0.cloud),NL=q0.cloudL;
  // Where each craft has been: one entry per 8 m of valley, holding x, height and time. The fog reads it to know what flew through, and when
  const PN2=160,pathA=new Float32Array(PN2*3*4).fill(-9e5),pathT=new THREE.DataTexture(pathA,PN2,3,THREE.RGBAFormat,THREE.FloatType);pathT.needsUpdate=true;const pathP=[null,null,null];
  function trace(i,x,y,z){ const p=pathP[i],b1_=Math.floor(-z/8);if(p&&b1_-Math.floor(-p[2]/8)<20&&b1_>=Math.floor(-p[2]/8))for(let b=Math.floor(-p[2]/8)+1;b<=b1_;b++){const k=clamp((-b*8-p[2])/((z-p[2])||1),0,1),o=(i*PN2+((b%PN2)+PN2)%PN2)*4;pathA[o]=lerp(p[0],x,k);pathA[o+1]=lerp(p[1],y,k);pathA[o+2]=st.t;pathA[o+3]=b;pathT.needsUpdate=true}pathP[i]=[x,y,z] }
  const LIN=`float L(float z){return .4*9500./(9500.-z*9499.6);}
  // Three kinds of surface never share samples: far things, near things, and craft
  float kind(float z,float m){return m<.5?2.:L(z)<900.?1.:0.;}
  vec4 take(sampler2D s,ivec2 i,ivec2 n,out float k){vec4 v=texelFetch(s,clamp(i,ivec2(0),n-1),0);k=floor(v.a*.5+.001);v.a-=2.*k;return v;}
  `;
  const cloudM=mat(QUAD_V,CLOUD+LIN+`uniform sampler2D dz,pv,mk,uPT;uniform mat4 iVP,pVP;uniform float fr,keep;uniform vec3 cp;uniform vec2 hs;varying vec2 vUv;
  float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796;}
  float cloud1(vec3 p){return textureLod(uCS,(p.xz-uSun.xz/uSun.y*p.y-uCM.xy)*uCM.z+.5,0.).r;}
  // Fog banks lying along the valley floor. A passing craft bores a tunnel, rolls the edges into two vortices, and the hole slowly heals
  float fogAt(vec3 p,out float h){ float x=p.x-(215.*sin(p.z*.00165)+48.*sin(p.z*.0049+1.)),u=abs(x);h=0.;if(u>170.)return 0.;h=p.y+1.8-(u>20.?122.*pow(u/300.,1.45):0.);if(h>54.||h<-14.)return 0.;
    float a=textureLod(uNoise,vec2(p.x*.0010,p.z*.0017)+uTime*.0011,0.).r*.62+textureLod(uNoise,vec2(p.z*.00063,p.x*.0004+.4),0.).g*.38,bank=smoothstep(.535,.64,a)*smoothstep(150.,45.,u);if(bank<=0.)return 0.;
    vec3 q=p;float cut=1.,rim=0.;
    for(int i=0;i<3;i++){ if(uW[i].w<.5)continue;vec3 bw=(p-uW[i].xyz)/vec3(14.,p.y<uW[i].y?26.:13.,46.);cut*=1.-.97*exp(-dot(bw,bw));float zi=-p.z/8.,b=floor(zi);vec4 A=texelFetch(uPT,ivec2(int(mod(b+.5,${PN2}.)),i),0),B=texelFetch(uPT,ivec2(int(mod(b+1.5,${PN2}.)),i),0);if(abs(A.w-b)>.5||abs(B.w-b-1.)>.5)continue;
      vec3 s=mix(A.xyz,B.xyz,zi-b);float t=uTime-s.z;if(t<0.||t>8.)continue;vec2 l=p.xy-s.xy;l.y*=l.y<0.?.5:1.;float r=length(l);if(r>38.)continue;
      float fd=exp(-t*.40)*smoothstep(8.,5.,t),R=11.+13.*(1.-exp(-t*1.2));cut*=1.-.98*smoothstep(R,R*.35,r)*fd;rim+=exp(-pow((r-R*1.12)/4.2,2.))*fd*smoothstep(.25,1.3,t);
      float an=(l.x<0.?-1.:1.)*4.6*exp(-r*.085)*(1.-exp(-t*1.6))*fd,cs=cos(an),sn=sin(an);q.xy+=vec2(cs*l.x-sn*l.y,sn*l.x+cs*l.y)-l; }
    for(int i=0;i<3;i++)if(uS[i].w>0.){float r=distance(p.xz,uS[i].xy)/(9.+30.*(1.-exp(-uS[i].z)));cut*=1.-exp(-r*r)*exp(-uS[i].z*.5)*.95;}
    float n=n3(q*vec3(.034,.050,.034)+vec3(uTime*.30,-uTime*.05,uTime*.16))*.58+n3(q*.083+vec3(-uTime*.2,uTime*.1,4.))*.29+n3(q*.21+7.)*.13,top=mix(7.,31.,bank)*(.55+.9*textureLod(uNoise,p.xz*.0043,0.).r);
    float base=bank*smoothstep(top,top*.12,h)*smoothstep(-14.,-2.,h);return sat(base*2.1-(1.-n)*1.6+rim*bank*smoothstep(54.,34.,h)*smoothstep(-8.,0.,h)*sat(n*3.4-1.05)*1.25)*cut; }
  void main(){ vec2 at=vUv;float z=textureLod(dz,at,0.).r,m=textureLod(mk,at,0.).a,kd=kind(z,m);
    { vec2 a2=vUv+(fract(vec2(fr*.7549,fr*.5698)+ign(gl_FragCoord.yx+7.))-.5)/hs;float z2=textureLod(dz,a2,0.).r;if(kd<1.5&&kind(z2,textureLod(mk,a2,0.).a)==kd){at=a2;z=z2;} }   // look at a different spot of the texel each frame, so treetops average out instead of leaving dots
    vec4 w=iVP*vec4(at*2.-1.,z*2.-1.,1.);w/=w.w;vec4 f=iVP*vec4(at*2.-1.,.5,1.);vec3 d=normalize(f.xyz/f.w-cp);float D=z>.99999?1e6:distance(w.xyz,cp),mu=dot(d,uSun);
    if(z<.99999){float fk=farK(w.xyz);fk=smoothstep(0.,.42,fk);D/=max(fk*fk,.0005);}   // what is fading out lets the clouds behind it show
    float j=fract(ign(gl_FragCoord.xy)+fr*.618);vec3 C=vec3(0.);float T=1.,tm=0.,tw=1e-4;
    ${q0.vf?`{ float Lf=min(D,1500.),pt=0.,rt=smoothstep(-110.,150.,0.);for(int i=0;i<${q0.vf};i++){float x=(float(i)+j)/${q0.vf}.,t=Lf*pow(x,1.8),st=Lf*1.8*pow(x,.8)/${q0.vf}.;vec3 p=cp+d*t;float h,a=fogAt(p,h)*smoothstep(3.,34.,t);if(a>.004){
        float side=smoothstep(-150.,120.,p.x-(215.*sin(p.z*.00165)+48.*sin(p.z*.0049+1.)));vec3 c=mix(vec3(.17,.195,.235),vec3(.36,.395,.44),sat(h/34.))+SUNC*cloud1(p)*side*(.055+min(hg(mu,.55)*1.5,.42))*(.45+.55*sat(h/26.))+localLight(p,vec3(0.,1.,0.))*.32;
        float e=exp(-a*st*.034),k=T*(1.-e);C+=k*air(c,p);tm+=t*k;tw+=k;T*=e;if(T<.02)break;}} }`:''}
    // valley air catching the sun between cloud shadows
    float Lm=min(D,2800.),sc=0.;for(int i=0;i<${q0.fog};i++){float t=(float(i)+j)/${q0.fog}.;t=t*t*Lm;vec3 p=cp+d*t;sc+=cloud1(p)*smoothstep(30.,330.,p.y)*exp(-t*.0004)*2.*sqrt(t/Lm+.001);}
    C+=T*vec3(1.,.80,.56)*sc/${q0.fog}.*Lm*.000075*(.35+min(hg(mu,.62)*9.,2.6));
    ${q0.cloud?`if(T>.02&&(d.y>.004||cp.y>CB)){ float t0=(CB-cp.y)/d.y,t1=min((CB+CT-cp.y)/d.y,t0+6500.);t1=min(min(t1,D),15000.);
      if(t1>t0){ float ph=mix(hg(mu,-.18),hg(mu,.72),.62)*7.5+.55,Ls=t1-t0;
        for(int i=0;i<${NS};i++){ float x=(float(i)+j)/${NS}.,t=t0+Ls*pow(x,1.35),st=Ls*1.35*pow(x,.35)/${NS}.;vec3 p=cp+d*t;float a=dens(p,1);if(a>.003){float l=0.;for(int k=1;k<=${NL};k++){float q=float(k);l+=dens(p+uSun*q*q*${[0,'150.','70.','50.','38.'][NL]},0)*(2.*q-1.);}l*=${[0,'2.4','1.5','1.2','1.'][NL]};
            float h=sat((p.y-CB)/CT),lit=max(exp(-l*.62),exp(-l*.16)*.28)*(1.-exp(-a*5.)*.45);vec3 c=mix(vec3(.10,.12,.165),vec3(.36,.42,.54),h)+SUNC*.62*lit*ph;
            float hz=1.-exp(-t*.00011);c=mix(c,vec3(.43,.45,.49)+vec3(.5,.36,.2)*pow(sat(mu),5.),hz);float e=exp(-a*st*.0085),k=T*(1.-e);C+=k*c;tm+=t*k;tw+=k;T*=e;if(T<.015){T=0.;break;}}}
        } }`:''}
    vec4 o=vec4(C,T);
    // Carry the last frames over, but only from the same kind of surface, and at the depth where the cloud really is
    if(keep>.5){ float dd=tw>.02?tm/tw:min(D,2400.);vec4 q=pVP*vec4(cp+d*min(dd,D),1.);if(q.w>0.){vec2 u=q.xy/q.w*.5+.5-at+vUv;if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec2 g=u*hs-.5,b=floor(g),ff=g-b;vec4 s=vec4(0.);float n=0.;for(int i=0;i<4;i++){ivec2 e=ivec2(i%2,i/2);float k;vec4 v=take(pv,ivec2(b)+e,ivec2(hs),k);float ww=mix(1.-ff.x,ff.x,float(e.x))*mix(1.-ff.y,ff.y,float(e.y))*step(abs(k-kd),.5);s+=v*ww;n+=ww;}
        if(n>.25){s/=n;float hold=${opt.phone?'.80':'.82'};hold*=1.-.35*smoothstep(.3,.8,abs(s.a-o.a));o=mix(o,s,hold*(kd>1.5?.6:1.));}}}}
    gl_FragColor=vec4(o.rgb,sat(o.a)+2.*kd); }`,{dz:{value:null},pv:{value:null},mk:{value:main.texture},uPT:{value:pathT},hs:{value:new THREE.Vector2()},iVP:{value:new THREE.Matrix4()},pVP:{value:new THREE.Matrix4()},fr:{value:0},keep:{value:0},cp:{value:new THREE.Vector3()}},{depthTest:false,depthWrite:false});
  // lay clouds over the scene, picking low-resolution samples that belong to the same surface so ridges stay crisp
  const compM=mat(QUAD_V,WATER+`uniform sampler2D t,dz,cl,fx;uniform float fOn;uniform vec2 cs;uniform mat4 iVP,fVP;uniform vec3 cp;varying vec2 vUv;`+LIN+`void main(){vec4 c=texture2D(t,vUv);float d=L(texture2D(dz,vUv).r);vec2 g=vUv*cs-.5,b=floor(g),f=g-b;vec4 s=vec4(0.);float n=0.,kd=kind(texture2D(dz,vUv).r,c.a);ivec2 N=ivec2(cs);
    for(int i=0;i<4;i++){ivec2 o=ivec2(i%2,i/2);float k;vec4 v=take(cl,ivec2(b)+o,N,k);float e=L(textureLod(dz,(b+vec2(o)+.5)/cs,0.).r),w=mix(1.-f.x,f.x,float(o.x))*mix(1.-f.y,f.y,float(o.y))*(1./(.02+min(d,900.)*.0005+abs(d-e)/max(d,1.)))*step(abs(k-kd),.5);s+=v*w;n+=w;}
    // nothing of the same kind right here: look a little further before giving up
    if(n<.02)for(int i=0;i<8;i++){float a=float(i)*.785;ivec2 o=ivec2(floor(g+.5+vec2(cos(a),sin(a))*2.2));float k;vec4 v=take(cl,o,N,k);float w=step(abs(k-kd),.5)*.1;s+=v*w;n+=w;}
    s=n>.001?s/n:vec4(0.,0.,0.,1.);
    float w=clamp(c.a-1.,0.,1.);if(w>.02){ vec4 P=iVP*vec4(vUv*2.-1.,texture2D(dz,vUv).r*2.-1.,1.);P/=P.w;vec3 v=normalize(P.xyz-cp);float D=distance(P.xyz,cp),h0,wk,rp;vec3 n=waterN(P.xyz,D,h0,wk,rp),r=reflect(v,n);r.y=max(r.y,.02);r=normalize(r);float fr=.03+.97*pow(1.-max(dot(-v,n),0.),5.);
      vec3 sky=skyAt(r),bank=mix(vec3(.020,.022,.016),vec3(.085,.066,.032),texture2D(uNoise,P.xz*.006+r.xz*.4).r);vec3 rc=mix(bank,sky,smoothstep(.16,.62,r.y));
      // follow the reflected ray across the picture: cliffs, trees, ships and fireballs all show up
      float st=1.2+D*.012,tt=st*(.5+ign(gl_FragCoord.xy)),pt=0.;for(int i=0;i<${q0.refl};i++){vec3 q=P.xyz+r*tt;vec4 k=fVP*vec4(q,1.);if(k.w<=0.)break;vec2 u=k.xy/k.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float sd=L(textureLod(dz,u,0.).r),df=k.w-sd;
        if(df>0.&&textureLod(t,u,0.).a<1.25){ if(df<st*2.2+k.w*.03){float a=pt,b=tt;for(int j=0;j<4;j++){float m=(a+b)*.5;k=fVP*vec4(P.xyz+r*m,1.);u=k.xy/k.w*.5+.5;if(k.w>L(textureLod(dz,u,0.).r))b=m;else a=m;}vec2 e=smoothstep(0.,.09,u)*smoothstep(1.,.91,u);vec4 fk=fOn>.5?textureLod(fx,u,0.):vec4(0.);rc=mix(rc,min(textureLod(t,u,0.).rgb*(1.-fk.a)+fk.rgb,vec3(6.)),e.x*e.y);}break;}
        pt=tt;st*=${q0.refl<12?'1.5':q0.refl<20?'1.3':'1.2'};tt+=st;}
      vec3 g=c.rgb;float hz=exp(-max(D-60.,0.)*uHaze),sp=pow(max(dot(r,uSun),0.),420.)*7.+pow(max(dot(r,uSun),0.),40.)*.35;c.rgb=mix(g,mix(g,rc+SUNC*sp*textureLod(uCS,(P.xz-uSun.xz/uSun.y*P.y-uCM.xy)*uCM.z+.5,0.).r,fr*w),hz);}
    if(fOn>.5){vec2 fz=vec2(textureSize(fx,0)),g2=vUv*fz,b2=floor(g2),f2=g2-b2-.5;vec4 F=vec4(0.);float m=0.;for(int i=0;i<9;i++){vec2 o=vec2(i%3,i/3)-1.,h=max(1.5-abs(o-f2),0.);h=mix(h*h*.5,.75-(o-f2)*(o-f2),step(abs(o-f2),vec2(.5)));float e=L(textureLod(dz,(b2+o+.5)/fz,0.).r),w=(h.x*h.y+.0005)/(.03+min(d,600.)*.0006+abs(d-e)/max(d,1.));F+=texelFetch(fx,clamp(ivec2(b2+o),ivec2(0),ivec2(fz)-1),0)*w;m+=w;}F/=m;c.rgb=c.rgb*(1.-F.a)+F.rgb;}
    gl_FragColor=vec4(c.rgb*s.a+s.rgb,min(c.a,1.));}`,{t:{value:main.texture},fx:{value:fxT.texture},fOn:{value:0},dz:{value:main.depthTexture},cl:{value:null},cs:{value:new THREE.Vector2()},iVP:{value:new THREE.Matrix4()},fVP:{value:new THREE.Matrix4()},cp:{value:new THREE.Vector3()}},{defines:{WQ:q0.wave},depthTest:false,depthWrite:false});
  let cf=0,keep=0,hist=cA,next=cB;
  // each craft's own shadow, one square per craft
  const SR=Math.max(4,q0.hull),shT=new THREE.WebGLRenderTarget(SR*3,SR,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});shT.depthTexture=new THREE.DepthTexture(SR*3,SR,THREE.UnsignedIntType);shipU.uSh.value=shT.depthTexture;
  const shS=new THREE.Scene(),shC=new THREE.OrthographicCamera(-8.5,8.5,8.5,-8.5,1,41),shM=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),shP=new THREE.Mesh(new THREE.BufferGeometry(),shM);shP.frustumCulled=false;shP.matrixAutoUpdate=false;shS.add(shP);
  [ship,...foes].forEach((q,i)=>{q.hull.material.uniforms.uIx.value=q0.hull?i:-1});
  function hullShadows(){ if(!q0.hull)return;shT.scissorTest=true;R.setRenderTarget(shT);if(pit.visible){const i=pits.b.visible?1:0,m=i?pits.b:pits.a,E=1.32*PS;shT.viewport.set(i*SR,0,SR,SR);shT.scissor.set(i*SR,0,SR,SR);R.setRenderTarget(shT);R.clear();shC.left=shC.bottom=-E;shC.right=shC.top=E;shC.updateProjectionMatrix();tip.set(0,-.1,-.3).multiplyScalar(PS).applyQuaternion(pitQ).add(pit.position);shC.position.copy(tip).addScaledVector(SUN,21);shC.lookAt(tip);shC.updateMatrixWorld();shP.geometry=m.geometry;shP.matrix.copy(m.matrixWorld);shP.matrixWorldNeedsUpdate=true;R.render(shS,shC);pitSM.multiplyMatrices(shC.projectionMatrix,shC.matrixWorldInverse);for(const o of [pits.a,pits.b,pits.p])o.material.uniforms.uIx.value=i;shC.left=shC.bottom=-8.5;shC.right=shC.top=8.5;shC.updateProjectionMatrix()}[ship,...foes].forEach((q,i)=>{ if(!q.visible||(cf+i)%Math.min(3,q0.lazy)&&keep)return;if(i){const far=q.position.distanceTo(cam.position)>70;q.hull.material.uniforms.uIx.value=far?-1:i;if(far)return}shT.viewport.set(i*SR,0,SR,SR);shT.scissor.set(i*SR,0,SR,SR);R.setRenderTarget(shT);R.clear();shC.position.copy(q.position).addScaledVector(SUN,21);shC.lookAt(q.position);shC.updateMatrixWorld();shP.geometry=q.hull.geometry;shP.matrix.copy(q.hull.matrixWorld);shP.matrixWorldNeedsUpdate=true;R.render(shS,shC);q.hull.material.uniforms.uSM.value.multiplyMatrices(shC.projectionMatrix,shC.matrixWorldInverse).multiply(q.hull.matrixWorld) }) }
  // light shafts: smear the bright sky away from the sun, so cliffs and trees cut beams into it
  const raysM=post(`uniform sampler2D t,dz;uniform vec2 sp;uniform float asp;varying vec2 vUv;void main(){vec2 d=(sp-vUv)*.86/${Math.max(4,q0.rays)}.;vec2 q=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 c=vec3(0.);float w=1.;for(int i=0;i<${Math.max(4,q0.rays)};i++){vec2 e=clamp(q,.002,.998);float sky=step(.99999,texture2D(dz,e).r);vec2 r=(q-sp)*vec2(asp,1.);c+=min(texture2D(t,e).rgb,vec3(3.))*sky*w*exp(-dot(r,r)*2.6);w*=.955;q+=d;}gl_FragColor=vec4(c/${Math.max(4,q0.rays)}.,1.);}`,{t:{value:comp.texture},dz:{value:main.depthTexture},sp:{value:new THREE.Vector2()},asp:{value:2}});
  const streakM=post(`uniform sampler2D t;uniform float d;varying vec2 vUv;void main(){vec3 c=vec3(0.);float n=0.;for(int i=-7;i<8;i++){float w=exp(-float(i*i)*.045);c+=texture2D(t,vUv+vec2(float(i)*d,0.)).rgb*w;n+=w;}gl_FragColor=vec4(c/n,1.);}`,{t:{value:null},d:{value:0}});
  const TAPS=q0.taps;
  const FIN_V=`uniform sampler2D dz,cl;uniform vec2 sp;uniform vec2 sf;varying vec2 vUv;varying float vF;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);
    // sf.x: how squarely the lens faces the sun. sf.y: is the sun clear of the cliffs, used while it is just outside the frame
    float a=0.,n=0.;for(int i=0;i<16;i++){float f=float(i);vec2 q=sp+vec2(cos(f*2.4),sin(f*2.4))*sqrt(f)*.0045;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){a+=step(.99999,textureLod(dz,q,0.).r);n+=1.;}}vF=(n>.5?a/n*smoothstep(.0,.55,min(mod(textureLod(cl,clamp(sp,0.,1.),0.).a,2.),1.)+.12):sf.y)*sf.x;}`;
  const finM=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:HP+FIN_V,fragmentShader:HP+`uniform sampler2D t,dz,g1,g2,ry,sk,nz;uniform mat4 iVP,pVP;uniform vec2 sp;uniform vec3 noz[2];uniform vec4 ring;uniform vec3 foc;uniform vec4 kF;uniform float vg;uniform float pk,bar,flash,kb,seed,asp,zoom,ex,tm,hit;varying vec2 vUv;varying float vF;
  float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float hex(vec2 p,float r,float s){p=abs(p);return 1.-smoothstep(r*(1.-s),r,max(p.x*.866+p.y*.5,p.y));}
  void main(){ vec2 A=vec2(asp,1.),uv=vUv,ct=vUv-.5;float rr=dot(ct*A,ct*A)/(asp*asp*.25+.25);
    // hot air behind the nozzles, and the pressure ring when the boost lights
    for(int i=0;i<2;i++){float k=noz[i].z>0.?1.-smoothstep(0.,noz[i].z,length((vUv-noz[i].xy)*A)):0.;uv+=(texture2D(nz,vUv*vec2(3.2,2.2)*A-vec2(0.,tm*.9)).rg-.5)*k*.03;}
    if(ring.w>0.){vec2 q=(vUv-ring.xy)*A;float l=length(q);uv-=q/max(l,.001)/A*exp(-pow((l-ring.z)*16.,2.))*ring.w*.05*smoothstep(.04,.20,ring.z);}
    vec4 c0=texture2D(t,uv);if(c0.a<.5)uv=vUv,c0=texture2D(t,uv);vec3 c=c0.rgb;float z=texture2D(dz,uv).r,ca=(.0012+zoom*.006+hit*.012)*rr*kF.w;
    if(c0.a>.5){ // camera motion blur, plus radial blur growing towards the edges with speed. Craft stay sharp
      vec4 w=iVP*vec4(uv*2.-1.,z*2.-1.,1.);w/=w.w;vec4 p=pVP*w;vec2 v=(uv-(p.xy/p.w*.5+.5))*kb;float l=length(v*A);v*=min(1.,.13/max(l,1e-5));
      v+=ct*zoom*.17*smoothstep(.05,.9,rr);float dist=.4*9500./(9500.-z*9499.6),coc=clamp(abs(1.-foc.x/dist)*foc.y*(dist<foc.x?1.5:.55),0.,.016);float j=hash(gl_FragCoord.xy+seed*61.)-.5;vec3 n=vec3(1.);if(length(v*A)+coc+ca*2.>.0011)
      for(int i=0;i<${TAPS};i++){float f=(float(i)+.5+j)/${TAPS}.-.5;vec2 q=uv+v*f+vec2(cos(float(i)*2.4+j*6.3),sin(float(i)*2.4+j*6.3))*sqrt((float(i)+.5)/${TAPS}.)*coc/A;float sp1=fract(float(i)*.618+.31)*2.-1.;vec2 o=ct*ca*sp1*2.;vec3 h=vec3(1.)-abs(vec3(-.75,0.,.75)-sp1*.8)*.7;vec4 s=texture2D(t,clamp(q+o,.001,.999));h=max(h,.05)*step(.5,s.a);c+=min(s.rgb,vec3(7.))*h;n+=h;}c/=n;}
    vec3 bl=(texture2D(g1,uv).rgb*.32+texture2D(g2,uv).rgb*.44)*kF.x;float dirt=smoothstep(.45,.75,texture2D(nz,vUv*A*.9+.17).r)*.35+smoothstep(.6,.75,texture2D(nz,vUv*A*2.7).g)*.22;
    c+=bl*(1.+dirt*1.1)+texture2D(g2,uv).rgb*vec3(.34,.07,.015)*kF.x+texture2D(sk,uv).rgb*vec3(.55,.75,1.15)*.34*kF.z;
    c+=vg*texture2D(ry,uv).rgb*vec3(1.,.86,.66)*.85*mix(.45,1.,smoothstep(.45,1.5,asp));
    // lens flare: glare, star, streak, ring and a chain of ghosts through the centre
    if(vF*kF.y>.003){vec2 q=(vUv-sp)*A,ax=(sp-.5);float l=length(q),an=atan(q.y,q.x);vec3 f=vec3(1.,.82,.58)*(.10/(l*5.+.25)*.45+exp(-l*l*3.)*.07);
      f+=vec3(1.,.9,.75)*pow(.5+.5*cos(an*8.+.4),18.)*exp(-l*7.)*.5;f+=vec3(.45,.65,1.)*exp(-abs(q.y)*85.)*exp(-abs(q.x)*1.7)*.42;
      f+=vec3(1.1,.75,.5)*exp(-pow((l-.52)*15.,2.))*.045+vec3(.4,.7,1.1)*exp(-pow((l-.56)*15.,2.))*.05;
      #define GH(k,r,col,s) f+=col*hex((vUv-(.5+ax*k))*A,r,s)
      GH(.55,.035,vec3(.06,.10,.07),.3);GH(.25,.018,vec3(.22,.13,.05),.4);GH(-.22,.055,vec3(.05,.10,.14),.18);GH(-.45,.026,vec3(.16,.11,.05),.3);GH(-.75,.10,vec3(.022,.024,.032),.35);GH(-1.15,.16,vec3(.05,.035,.02),.1);
      c+=f*vF*(1.+dirt*.8)*mix(.4,1.,smoothstep(.45,1.5,asp));}
    c*=ex*(1.+flash*.22);c+=vec3(1.,.55,.22)*flash*.035;float mx=max(max(c.r,max(c.g,c.b)),.62)-.62,hd=pk>1.01?(.62+(pk-.62)*(1.-exp(-mx/(pk-.62))))/(.62+.38*(1.-exp(-mx/.38))):1.;/* hd: how much brighter an HDR screen may show this spot */c=mix(c,.62+.38*(1.-exp(-(max(c,.62)-.62)/.38)),step(.62,c));
    float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.02);c=mix(c*vec3(.84,.985,1.12)+vec3(.0,.0012,.003),c*vec3(1.07,1.,.90),smoothstep(.015,.42,l));
    c=pow(max(c,0.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.42);
    c*=1.-dot(ct,ct)*(.62+zoom*.5);c=mix(c,c*vec3(1.2,.75,.65),hit*.6*rr);gl_FragColor=vec4(c*pow(hd,.4545),1.);}`,
    uniforms:{t:{value:comp.texture},pk:{value:1},cl:{value:null},foc:{value:new THREE.Vector3(30,0,0)},kF:{value:new THREE.Vector4(1,1,1,1)},vg:{value:1},bar:{value:0},flash:{value:0},dz:{value:main.depthTexture},g1:{value:b1.texture},g2:{value:b3.texture},ry:{value:b5.texture},sk:{value:b6.texture},nz:{value:U.uNoise.value},iVP:{value:new THREE.Matrix4()},pVP:{value:new THREE.Matrix4()},sp:{value:new THREE.Vector2(-9,-9)},sf:{value:new THREE.Vector2()},noz:{value:[new THREE.Vector3(),new THREE.Vector3()]},ring:{value:new THREE.Vector4()},kb:{value:0},seed:{value:0},asp:{value:2},zoom:{value:0},ex:{value:1.02},tm:{value:0},hit:{value:0}}});
  const finT=new THREE.WebGLRenderTarget(4,4,{depthBuffer:false});
  const upM=post(`uniform sampler2D t;uniform vec2 px;uniform float aa,sharp,grain,seed,bar,hs;varying vec2 vUv;float Y(vec3 c){return dot(c,vec3(.299,.587,.114));}
    void main(){vec3 m=texture2D(t,vUv).rgb,n=texture2D(t,vUv+vec2(0.,px.y)).rgb,s=texture2D(t,vUv-vec2(0.,px.y)).rgb,e=texture2D(t,vUv+vec2(px.x,0.)).rgb,w=texture2D(t,vUv-vec2(px.x,0.)).rgb;float ln=Y(n),ls=Y(s),le=Y(e),lw=Y(w),lm=Y(m),lo=min(lm,min(min(ln,ls),min(le,lw))),hi=max(lm,max(max(ln,ls),max(le,lw)));vec3 c=m;
      if(aa>.5&&hi-lo>max(.035,hi*.09)){float a=Y(texture2D(t,vUv+vec2(-px.x,px.y)).rgb),b=Y(texture2D(t,vUv+px).rgb),g=Y(texture2D(t,vUv-px).rgb),h=Y(texture2D(t,vUv+vec2(px.x,-px.y)).rgb);vec2 d=vec2(-((a+b)-(g+h)),(a+g)-(b+h));float k=1./(min(abs(d.x),abs(d.y))+max((a+b+g+h)*.03,.008));d=clamp(d*k,-6.,6.)*px;
        vec3 A=.5*(texture2D(t,vUv+d*(1./3.-.5)).rgb+texture2D(t,vUv+d*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,vUv-d*.5).rgb+texture2D(t,vUv+d*.5).rgb);float lb=Y(B);c=lb<min(lo,min(min(a,b),min(g,h)))||lb>max(hi,max(max(a,b),max(g,h)))?A:B;}
      vec3 mn=min(m,min(min(n,s),min(e,w))),mx=max(m,max(max(n,s),max(e,w)));c=clamp(c+(c-(n+s+e+w)*.25)*sharp,mn-.02,mx+.02);
      c+=(fract(sin(dot(gl_FragCoord.xy+seed*317.,vec2(12.9898,78.233)))*43758.5453)-.5)*.026*grain;c*=smoothstep(bar-.0015,bar+.0015,min(vUv.y,1.-vUv.y));if(hs<.999)c=c*hs+(fract(sin(dot(gl_FragCoord.xy+seed*91.,vec2(39.346,11.135)))*24634.63)-.5)/255.;gl_FragColor=vec4(c,1.);}`,{t:{value:finT.texture},hs:{value:1},px:{value:new THREE.Vector2()},aa:{value:1},sharp:{value:.3},grain:{value:1},seed:{value:0},bar:{value:0}});
  // Resolve: gathers this frame's samples around each output pixel, follows the surface back to where it was, and blends with what is already there
  let taA=mk({depthBuffer:false}),taB=mk({depthBuffer:false});
  const taM=post(`uniform sampler2D t,dz,mk,hi;uniform vec2 is,os,jit;uniform mat4 iVP,VQ,mS[4];uniform vec4 pS[4];uniform float keep;varying vec2 vUv;
    vec3 hist(vec2 u){vec2 p=u*os,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,a=(c-1.)/os,b=(c+w2/w12)/os,d=(c+2.)/os;
      vec4 r=vec4(textureLod(hi,vec2(b.x,a.y),0.).rgb,1.)*(w12.x*w0.y)+vec4(textureLod(hi,vec2(a.x,b.y),0.).rgb,1.)*(w0.x*w12.y)+vec4(textureLod(hi,b,0.).rgb,1.)*(w12.x*w12.y)+vec4(textureLod(hi,vec2(d.x,b.y),0.).rgb,1.)*(w3.x*w12.y)+vec4(textureLod(hi,vec2(b.x,d.y),0.).rgb,1.)*(w12.x*w3.y);return max(r.rgb/r.a,0.);}
    void main(){vec2 p=(vUv+jit*.5)*is;ivec2 k=ivec2(floor(p)),N=ivec2(is)-1,near=k;float zn=1.,wS=0.,best=0.,up=os.x/is.x;vec3 c=vec3(0.),m=vec3(0.),q=vec3(0.),lo=vec3(1e3),hiC=vec3(0.);
      for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 e=clamp(k+ivec2(x,y),ivec2(0),N);vec3 s=texelFetch(t,e,0).rgb;float z=texelFetch(dz,e,0).r;if(z<zn){zn=z;near=e;}vec2 d=(vec2(k)+vec2(x,y)+.5-p);float r=dot(d,d),w=exp(-r*(1.5+.8*(up*up-1.)*smoothstep(1.,9.,keep)))+1e-4;c+=s*w;wS+=w;best=max(best,exp(-r*1.5*up*up));m+=s;q+=s*s;lo=min(lo,s);hiC=max(hiC,s);}
      c/=wS;m/=9.;vec3 sd=sqrt(max(q/9.-m*m,0.));vec2 un=(vec2(near)+.5)/is;vec4 W=iVP*vec4(un*2.-1.,zn*2.-1.,1.);W/=W.w;vec4 P=VQ*W;
      if(texelFetch(mk,near,0).a<.5){float bd=1e9;for(int i=0;i<4;i++){float d=distance(W.xyz,pS[i].xyz);if(d<pS[i].w&&d<bd){bd=d;P=mS[i]*W;}}}
      vec2 mv=(un-jit*.5)-(P.xy/P.w*.5+.5),u=vUv-mv;float sp=length(mv*os),a=mix(.03,.17,best)+.10*smoothstep(4.,40.,sp);a=max(a,mix(1.,best,smoothstep(0.,6.,keep))/(keep+1.));
      if(keep<.5||P.w<=0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.){gl_FragColor=vec4(c,1.);return;}
      vec3 h=hist(u),gm=vec3(mix(2.3,1.25,smoothstep(.5,4.,sp))),A=max(m-sd*gm,lo-.02),B=min(m+sd*gm,hiC+.02);h=clamp(h,min(A,c),max(B,c));gl_FragColor=vec4(mix(h,c,a),1.);}`,{t:{value:finT.texture},dz:{value:main.depthTexture},mk:{value:main.texture},hi:{value:null},is:{value:new THREE.Vector2()},os:{value:new THREE.Vector2()},jit:{value:jit},iVP:{value:new THREE.Matrix4()},VQ:{value:VQ},mS:{value:crM.map(m=>m.now)},pS:{value:crP},keep:{value:0}});
  const pass=(m,to)=>{fq.material=m;R.setRenderTarget(to);R.render(fs,fc)};
  function draw(){ if(pit.visible&&(!phone||cf%2===0||!keep))drawMap();R.setClearColor(0,1);
    const tx=CSZ/csT.width,cx=Math.round((cam.position.x-900)/tx)*tx,cz=Math.round((cam.position.z-1700*(fwd.z<.3?1:-1))/tx)*tx;if(cf%q0.lazy===0||!keep){U.uCM.value.set(cx,cz,1/CSZ,0);pass(csM,csT)}hullShadows();
    R.setRenderTarget(main);R.setClearColor(0,1);R.clear();{ // Before anything is shown, draw every effect that is still waiting once into a hidden frame, so nothing has to compile mid-flight
      const fxDraw=()=>{fxU.dz.value=main.depthTexture;fxU.uPx.value.set(1/fxT.width,1/fxT.height);R.setRenderTarget(fxT);R.setClearColor(0,0);R.clear();R.render(fxS,cam);R.setClearColor(0,1)};
      if(warm>0){warm=0;const held=[],pv=pit.visible;for(const S of [scene,fxS])S.traverse(o=>{if(o.isMesh&&!o.visible&&(S===fxS||o===flames||o===sparks||o===flyMesh||o.parent===pit)){o.visible=true;held.push(o)}});if(pits)pit.visible=true;R.render(scene,cam);fxDraw();for(const o of held)o.visible=false;pit.visible=pv;R.setRenderTarget(main);R.clear()}
      R.render(scene,cam);const on=fxS.children.some(o=>o.visible);compM.uniforms.fOn.value=on?1:0;if(on)fxDraw() }
    {const u=cloudM.uniforms;u.dz.value=main.depthTexture;u.pv.value=hist.texture;u.iVP.value.copy(VP).invert();u.pVP.value.copy(pVP);u.fr.value=cf++%64;u.keep.value=keep;u.cp.value.copy(cam.position);u.hs.value.set(hist.width,hist.height);if(q0.cloud||q0.vf){fc.position.copy(cam.position);pass(cloudM,next);[hist,next]=[next,hist]}else if(!keep){R.setRenderTarget(hist);R.setClearColor(0,1);R.clear()}keep=1;compM.uniforms.cl.value=hist.texture;compM.uniforms.iVP.value.copy(VP).invert();compM.uniforms.fVP.value.copy(VP);compM.uniforms.cp.value.copy(cam.position);compM.uniforms.cs.value.set(hist.width,hist.height);pass(compM,comp)}
    const bl=(a,b,n)=>{for(let i=0;i<n;i++){blurM.uniforms.t.value=a.texture;blurM.uniforms.d.value.set((i+1)/a.width,0);pass(blurM,b);blurM.uniforms.t.value=b.texture;blurM.uniforms.d.value.set(0,(i+1)/a.height);pass(blurM,a)}};
    brightM.uniforms.t.value=comp.texture;brightM.uniforms.px.value.set(1/main.width,1/main.height);pass(brightM,b1);bl(b1,b2,1);blurM.uniforms.t.value=b1.texture;blurM.uniforms.d.value.set(1/b1.width,1/b1.height);pass(blurM,b3);bl(b3,b4,2);
    if(q0.streak){streakM.uniforms.t.value=b1.texture;streakM.uniforms.d.value=1.6/b1.width;pass(streakM,b7);streakM.uniforms.t.value=b7.texture;streakM.uniforms.d.value=7/b1.width;pass(streakM,b6)}
    const u=finM.uniforms;
    // where the sun sits on screen, and how strongly the lens catches it
    tip.copy(SUN).transformDirection(cam.matrixWorldInverse);const facing=-tip.z;tip.applyMatrix4(cam.projectionMatrix);const sx=tip.x*.5+.5,sy=tip.y*.5+.5,off=Math.max(0,-sx,sx-1,-sy,sy-1);
    const on=facing>.05?1-sm(0,.55,off):0;u.sp.value.set(on?sx:-9,on?sy:-9);u.sf.value.set(on,flareVis);
    raysM.uniforms.sp.value.set(sx,sy);raysM.uniforms.asp.value=cam.aspect;if(on>0&&q0.rays){pass(raysM,b7);blurM.uniforms.t.value=b7.texture;blurM.uniforms.d.value.set(1/b7.width,1/b7.height);pass(blurM,b5)}else{R.setRenderTarget(b5);R.setClearColor(0,1);R.clear()}
    u.cl.value=hist.texture;u.foc.value.set(focus,aperture*q0.dof,0);u.bar.value=bars*q0.bars;u.flash.value=st.flash;u.tm.value=st.t%64;u.zoom.value=zoomK*q0.rb;u.kF.value.set(q0.bloom,q0.flare,q0.streak,q0.ca);u.vg.value=q0.rays?1:0;u.ex.value=expo;u.hit.value=st.shake;
    ship.glow.forEach((q,i)=>{const n=u.noz.value[i];q.getWorldPosition(tip);const D=tip.distanceTo(cam.position);tip.addScaledVector(f,-3).project(cam);n.set(tip.x*.5+.5,tip.y*.5+.5,ship.visible&&tip.z<1?2.3/D*cam.projectionMatrix.elements[5]*.5:0)});
    tip.copy(ship.position).project(cam);u.ring.value.set(tip.x*.5+.5,tip.y*.5+.5,st.ring*1.7,st.ring<1&&ship.visible&&tip.z<1?1-st.ring:0);if(st.bang){const b=st.bang;tip.set(...b.p).project(cam);if(tip.z<1)u.ring.value.set(tip.x*.5+.5,tip.y*.5+.5,b.t*95/cam.position.distanceTo(aim.set(...b.p))*1.1,(1-b.t/.7)*.55)}u.iVP.value.copy(VP).invert();u.pVP.value.copy(pVP);u.kb.value=kb;u.seed.value=(st.t*13.7)%1;u.asp.value=cam.aspect;pass(finM,finT);const v=upM.uniforms;let src=finT;
    if(q0.taa){R.getDrawingBufferSize(szO);const k=Math.min(1,2.5*finT.width/szO.x),W=Math.max(finT.width,Math.round(szO.x*k)),H=Math.max(finT.height,Math.round(szO.y*k));if(taA.width!==W||taA.height!==H){taA.setSize(W,H);taB.setSize(W,H);tk=0}const w=taM.uniforms;w.hi.value=taA.texture;w.is.value.set(finT.width,finT.height);w.os.value.set(W,H);w.iVP.value.copy(VP).invert();w.keep.value=tk;pass(taM,taB);[taA,taB]=[taB,taA];tk=Math.min(tk+1,40);src=taA}
    v.t.value=src.texture;v.px.value.set(1/src.width,1/src.height);v.aa.value=q0.taa?0:q0.aa;v.sharp.value=q0.sharp*(q0.taa?2.2:1);v.grain.value=q0.grain;v.seed.value=u.seed.value;v.bar.value=u.bar.value;pass(upM,null);if(pits&&pit.visible&&pits.b.visible){const m=pits.s;m.matrix.copy(pit.matrixWorld);m.matrixWorldNeedsUpdate=true;m.material.uniforms.uHs.value=upM.uniforms.hs.value;R.setRenderTarget(null);R.autoClear=false;R.render(hudS,cam);R.autoClear=true} }

  /* ---------- Flight ---------- */
  const st={z:0,u:6,y:0,vx:0,vy:0,sx:0,sy:0,speed:TUNE.cruise,boost:false,auto:true,view:'chase',cine:false,cut:0,shotN:0,fire:true,t:0,camZ:null,scrape:0,head:0,vis:1,F:0,FV:0,alt:4,ring:9,shake:0,flash:0,slow:0,slowNext:6,fresh:true};st.y=ground(centre(0)+6,0)+24;
  const f=new THREE.Vector3(0,0,-1),rt=new THREE.Vector3(),pos=new THREE.Vector3(),want=new THREE.Vector3(),aim=new THREE.Vector3(),tip=new THREE.Vector3(),fd=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0),Q0=new THREE.Vector3(0,0,-1);let snap=true,fr=0,was=false;
  foes.forEach((q,i)=>Object.assign(q,{a:-70-i*30,u:i?-26:26,y:null,va:0,vu:0,vy:0,shot:1+i,dir:new THREE.Vector3(0,0,-1),scale0:1}));
  // Where each pursuer wants to be: metres ahead of you, and to the side
  function slot(i,o){ const t=st.t,s=i?-1:1;if(st.view==='pilot'){o[0]=(i?-66:-44)+Math.sin(t*.7+i*2)*9;o[1]=(i?-15:11)+Math.sin(t*.9+i)*6;o[2]=10+i*4}
    else if(st.view==='foepit'){o[0]=i?-14+Math.sin(t*.6)*8:-46+Math.sin(t*.5)*6;o[1]=i?-25:4+Math.sin(t*.8)*6;o[2]=i?9:6}
    else if(st.view==='rear'){o[0]=(i?-52:-34)+Math.sin(t*.7+i*2)*9;o[1]=s*(13+Math.sin(t*.9+i)*7);o[2]=7+i*4}
    else if(st.view==='hunter'){o[0]=i?-22+Math.sin(t*.6)*8:-58;o[1]=i?-24:7+Math.sin(t*.8)*6;o[2]=i?9:5}
    else{o[0]=i?6+34*Math.sin(t*.42+1.9):-22+66*Math.sin(t*.5);o[1]=s*(21+8*Math.sin(t*.77+i*2));o[2]=6+5*Math.sin(t*.63+i)} }
  const so=[0,0,0],wd=U.uD.value,wp=U.uW.value;
  function step(dt){ dt=Math.max(dt,1e-4);if(st.slow>0){st.slow-=dt;dt*=lerp(1,.3,sm(0,.25,st.slow)*sm(1.5,1.3,st.slow))}st.t+=dt;st.flash*=Math.exp(-dt*7);U.uTime.value=st.t;let ix=st.sx,iy=st.sy;
    if(st.auto){ const w=Math.sin(st.t*.26-.5),gu=Math.sign(w)*Math.pow(Math.abs(w),1.6)*76+Math.sin(st.t*.61)*7;ix=clamp((gu-st.u)/34,-.85,.85);iy=clamp((2.5+Math.sin(st.t*.33)*2.5-st.alt)/12,-1,1);if(!st.hold)st.boost=Math.sin(st.t*.29+1)>.72 }
    if(st.boost&&!was)st.ring=0;was=st.boost;st.ring+=dt*1.5;
    const e=1-Math.exp(-dt*4.2);st.vx+=(ix-st.vx)*e;st.vy+=(iy-st.vy)*e;st.speed+=((st.boost?TUNE.boost:TUNE.cruise)-st.speed)*(1-Math.exp(-dt*1.8));
    const b=bend(st.z-20),len=Math.hypot(1,b),turn=(bend(st.z-60)-bend(st.z))*-3.2;st.z-=st.speed*dt/len;st.u+=st.vx*TUNE.strafeX*dt;
    const P=profile(st.z,st.u<0?-1:1).W-14;if(Math.abs(st.u)>P){st.u+=(Math.sign(st.u)*P-st.u)*Math.min(1,dt*8);st.scrape=.25}
    // Height is a smooth flight line plus your own climb above it. The trees make room, so there is nothing to hop over
    const tgt=line(st.u,st.z,st.speed,st.vx*TUNE.strafeX);if(st.fresh||Math.abs(tgt-st.F)>140){st.F=tgt;st.FV=0;st.fresh=false}const f0=st.FV;spring(st,tgt,dt,2.6);
    st.alt=clamp(st.alt+st.vy*TUNE.strafeY*dt,0,TUNE.ceiling);if(st.alt<=0&&st.vy<0)st.vy*=Math.exp(-dt*9);if(st.alt>=TUNE.ceiling&&st.vy>0)st.vy*=Math.exp(-dt*9);
    const gy=ground(centre(st.z)+st.u,st.z)+7;if(st.F<gy){st.F+=(gy-st.F)*Math.min(1,dt*10);st.scrape=.2}st.y=st.F+st.alt+Math.sin(st.t*1.1)*.35;st.scrape=Math.max(0,st.scrape-dt);st.shake*=Math.exp(-dt*3.2);
    f.set(-b/len,0,-1/len);rt.set(1/len,0,-b/len);pos.set(centre(st.z)+st.u,st.y,st.z);st.head=Math.atan2(-f.x,-f.z);
    const wob=Math.sin(st.t*2.3)*.03+Math.sin(st.t*5.1)*.012;
    ship.position.copy(pos);ship.rotation.set(clamp(st.vy*TUNE.pitch+st.FV/st.speed*.9,-.45,.5)+wob*.4,st.head-st.vx*.3,-(st.vx+clamp(turn,-.6,.6))*TUNE.bank+wob);ship.updateMatrixWorld();
    const k=clamp((st.speed-TUNE.cruise)/(TUNE.boost-TUNE.cruise),0,1);ship.glow.forEach(q=>{const n=.85+Math.random()*.25;q.jet.scale.z=(.7+k*1.9)*n;q.halo.material.uniforms.uK.value=(.75+k*.9)*n});
    if(fr%8===0)st.visT=sunlit(pos.x,pos.y,pos.z);st.vis+=((st.visT??1)-st.vis)*Math.min(1,dt*4);shipU.uVis.value=.12+.88*st.vis;
    wp[0].set(pos.x,pos.y,pos.z,1);U.uB.value[0].x=3.6+6*Math.abs(Math.sin(ship.rotation.z));wd[0].set(f.x,f.z,TUNE.wash*(.8+k*.7),st.speed);trace(0,pos.x,pos.y,pos.z);downwash(0,pos,f,st.speed,dt,1+k);clip(pos,f,st.speed,U.uB.value[0].x,6.5);shipTrail(ship,f,clamp(Math.abs(st.vx)*1.5+k*.8+.12,0,1)*(inPit(st.view)&&st.view!=='foepit'?0:1));
    // Pursuers: steer for their slot, dodge you, clear the trees, and shoot when they have the angle
    foes.forEach((q,i)=>{ q.visible=st.fire;const w=wp[i+1];if(!st.fire){w.w=0;wd[i+1].z=0;q.trail(q,f,0);q.y=null;q.a=-160;q.F=undefined;return}
      slot(i,so);if(q.y===null||snap&&(st.view==='rear'||st.view==='hunter'||st.view==='pilot'||st.view==='foepit')){q.a=q.y===null?-140:so[0];q.u=st.u+so[1];q.y=st.y+so[2]+10;q.va=q.vu=0}
      q.va+=clamp((so[0]-q.a)*2.2-q.va*2.4,-60,60)*dt;q.a+=q.va*dt;let tu=st.u+so[1];if(Math.abs(q.a)<17&&Math.abs(tu-st.u)<17)tu=st.u+(i?-17:17);tu=clamp(tu,-170,170);
      q.vu+=clamp((tu-q.u)*3.4-q.vu*2.9,-85,85)*dt;q.u+=q.vu*dt;const zz=st.z-q.a*-f.z,sp=st.speed+q.va,b2=bend(zz);const ln=line(q.u,zz,sp,q.vu);if(q.F===undefined||Math.abs(ln-q.F)>140){q.F=ln;q.FV=0}spring(q,ln,dt,2.6);
      const hi=st.y+so[2],lo=q.F+5.5,ty=lo+Math.log1p(Math.exp(clamp((hi-lo)/4,-30,30)))*4,oy=q.y;q.vy+=(clamp((ty-q.y)*2.4,-30,40)-q.vy)*(1-Math.exp(-dt*5));q.y=Math.max(q.y+q.vy*dt,ground(centre(zz)+q.u,zz)+8);{const dx=q.u-st.u,dy=q.y-st.y,da=q.a,D=Math.hypot(dx,dy,da);if(D<15){q.y+=(15-D)*(D<9?1:Math.min(1,dt*12));q.vu+=Math.sign(dx||1)*60*dt}}
      const L2=Math.hypot(1,b2);q.dir.set(-b2/L2,0,-1/L2);q.position.set(centre(zz)+q.u,q.y,zz);q.rotation.set(clamp(q.vy*.007,-.35,.5),Math.atan2(b2,1)-q.vu*.006,clamp(-q.vu*.034,-1.25,1.25));q.updateMatrixWorld();
      const n=.85+Math.random()*.3;q.jet.scale.z=n*(1+Math.max(0,q.va)*.02);q.halo.material.uniforms.uK.value=n;
      w.set(q.position.x,q.y,zz,1);U.uB.value[i+1].x=5.2;wd[i+1].set(q.dir.x,q.dir.z,TUNE.wash*.55,sp);trace(i+1,q.position.x,q.y,zz);downwash(i+1,q.position,q.dir,sp,dt,1);clip(q.position,q.dir,sp,5.2,4.5);q.trail(q,q.dir,clamp(Math.abs(q.vu)*.05+.1,0,1));
      if((q.shot-=dt)<0&&q.a<-14&&q.a>-120){ q.burst=(q.burst||0)+1;fired[i]=0;q.shot=q.burst%3?.13:1.6+Math.random()*1.8;const g=bolts.find(g=>!g.visible);if(g){g.visible=true;g.life=0;g.position.copy(q.position).addScaledVector(q.dir,8);
          aim.copy(pos).addScaledVector(rt,rnd(24)+(q.u>st.u?-5:5)).add(tip.set(0,rnd(13)+5,0));g.v.copy(aim).sub(g.position).normalize();g.quaternion.setFromUnitVectors(Q0,g.v);g.v.multiplyScalar(330).addScaledVector(f,st.speed)} } });
    for(const q of bolts)if(q.visible){q.life+=dt;q.position.addScaledVector(q.v,dt);const D=q.position.distanceTo(pos);if(D<9&&!q.near){q.near=true;st.shake=Math.max(st.shake,.35)}
        const rf=roof(q.position.x,q.position.z),h=Math.max(ground(q.position.x,q.position.z),canopy(q.position.x,q.position.z,.5),rf);if(q.position.y<h+1){if(rf===h)for(let i=0;i<9;i++)throwWood(q.position.x,h+1,q.position.z,rnd(40),10+Math.random()*22,rnd(40),.3+Math.random()*.7,.15+Math.random()*.3,.35,0);boom(q.position.x,h-1,q.position.z,13+Math.random()*6,rf===h);q.visible=q.near=false}else if(q.life>2.6)q.visible=q.near=false}
    for(const q of blasts)if(q.live){q.t+=dt;const a=q.t/q.life,u=q.material.uniforms;q.visible=a>=0&&a<1;if(a>=1){q.live=false;continue}if(a<0)continue;u.uA.value=a;u.uSz.value=q.s*(.5+Math.sqrt(a)*q.grow);q.position.addScaledVector(q.v,dt);q.v.multiplyScalar(Math.exp(-dt*.7))}
    stirDebris(dt);stirFire(dt);if(st.bang){st.bang.t+=dt;if(st.bang.t>.7)st.bang=null}
    // Light thrown on the forest by exhaust, the nearest bolts and the newest blast
    const L=U.uL.value,LC=U.uLC.value,nb=bolts.filter(q=>q.visible).sort((a,b)=>a.position.distanceToSquared(cam.position)-b.position.distanceToSquared(cam.position)),bb=fires[fires.length-1];
    L[0].set(pos.x-f.x*8,pos.y,pos.z-f.z*8,.7+k*1.5);LC[0].set(1.5,.55,.16);for(let i=0;i<2;i++){const q=nb[i];if(q){L[i+1].set(q.position.x,q.position.y,q.position.z,1);LC[i+1].set(.35,2.6,.25)}else L[i+1].w=0}
    if(bb){const a=bb.t;L[3].set(bb.x,bb.y+9,bb.z,Math.exp(-a*3.2)*3.4+(1-sm(bb.life*.5,bb.life,a))*(.42+.16*Math.sin(st.t*13)+.12*Math.sin(st.t*23+1)))}else L[3].w=0;LC[3].set(3.4,1.15,.22);
    stirBits(dt);
    if(st.cine&&st.t>st.cut){ const S=st.fire?(loadPits()?[['chase',8],['nose',5],['rear',6],['foepit',6],['flyby',5],['side',5],['crane',7],['hunter',7],['pilot',5],['wing',5],['treetop',5]]:[['chase',8],['rear',6],['flyby',5],['crane',7],['hunter',7],['wing',5],['treetop',5]]):(pits?[['chase',9],['nose',6],['crane',7],['side',5],['flyby',5],['wing',6],['treetop',5]]:[['chase',9],['crane',7],['flyby',5],['wing',6],['treetop',5]]);const [v,d]=S[st.shotN++%S.length];st.view=v;st.cut=st.t+d;st.camZ=null;snap=true }
    if(!pits&&window.PITS)loadPits();instruments(dt);camera(dt);fr++; }
  function camera(dt){ const k=clamp((st.speed-TUNE.cruise)/(TUNE.boost-TUNE.cruise),0,1),sh=(.05+k*.2+st.scrape*1.6+st.shake*1.7)*q0.shake,jx=(noise(st.t*17,1)-.5)*sh,jy=(noise(st.t*19,9)-.5)*sh;let fov=lerp(TUNE.fov,TUNE.fovBoost,k);
    {const v=st.free?'':st.view,A=v==='nose'||v==='side'||v==='pilot',B=v==='foepit';ship.visible=!A;if(B)foes[0].visible=false;pit.visible=(A||B)&&loadPits();if(pits){pits.a.visible=pits.ga.visible=A;pits.p.visible=A&&v!=='nose';pits.b.visible=pits.gb.visible=B}}let cut=snap;const safe=p=>ground(p.x,p.z)+4;
    const ease=(y,r)=>{if(snap||st.cy==null)st.cy=y;st.cy+=(y-st.cy)*(1-Math.exp(-dt*r));return st.cy};
    if(st.free){const q=st.free;cam.position.set(q[0],q[1],q[2]);cam.lookAt(q[3],q[4],q[5]);fov=q[6]||50;ship.visible=!q[7];zoomK=0;
    }else if(st.view==='treetop'){ const D=st.speed*2.3;if(st.camZ===null||st.z<st.camZ-Math.max(300,st.speed*2.2)){st.camZ=st.z-D;cut=true}const cx=centre(st.camZ)+11,n=Math.max(0,1-Math.abs(st.z-st.camZ)/160),q=n*n*1.9,b=bend(st.camZ);
      cam.position.set(cx,ground(cx,st.camZ)+2.4,st.camZ);cam.lookAt(cx-b*36-9+(noise(st.t*23,2)-.5)*q,cam.position.y+27+(noise(st.t*21,4)-.5)*q,st.camZ-36);fov=70;
    }else if(st.view==='flyby'){ // a long lens parked at crown height, panning as you tear past
      if(st.camZ===null||st.z<st.camZ-st.speed*1.5){st.camZ=st.z-st.speed*2.1;st.side=Math.random()<.5?-1:1;cut=true;const cu=clamp(st.u+st.side*30,-150,150),X=centre(st.camZ)+cu;st.fly=[X,Math.max(line(cu,st.camZ,1,0)+13,canopy(X,st.camZ,5)+3)]}
      cam.position.set(st.fly[0],st.fly[1],st.camZ);aim.copy(pos).addScaledVector(f,5);const D=cam.position.distanceTo(pos),n=Math.max(0,1-D/110);aim.x+=(noise(st.t*21,2)-.5)*n*3;aim.y+=(noise(st.t*24,4)-.5)*n*3;cam.lookAt(aim);fov=clamp(2700/(D+22),17,58);
    }else if(st.view==='crane'){ // high and behind: watch the furrow open
      cam.position.copy(pos).addScaledVector(f,-30).addScaledVector(rt,-st.vx*9+Math.sin(st.t*.4)*7);cam.position.y=ease(pos.y+25,4)+jy;aim.copy(pos).addScaledVector(f,24);cam.lookAt(aim);cam.rotateZ(-st.vx*.12);fov-=2;
    }else if(inPit(st.view)){ const foe=st.view==='foepit',q=foes[0],e=cut?1:1-Math.exp(-dt*5);
      if(foe){tip.copy(pos).addScaledVector(f,2);pit.position.copy(q.position).addScaledVector(q.dir,2);pit.position.y+=1;cam.position.copy(pit.position);cam.lookAt(tip);pitE.setFromQuaternion(cam.quaternion,'YXZ');pitE.x+=.035;pitE.z=clamp(-q.vu*.020,-.55,.55)+Math.sin(st.t*1.7)*.015}
      else{pit.position.copy(pos).addScaledVector(f,2);pit.position.y+=1.2;pitE.copy(ship.rotation);pitE.z*=.72;pitE.x-=.02}
      pitE.x+=jy*.030;pitE.z+=jx*.025;pitQ.setFromEuler(pitE);pit.quaternion.copy(pitQ);
      const vx=foe?clamp(-q.vu*-.03,-1,1):st.vx,vy=foe?0:st.vy;stick.x+=(-vx*(foe?.16:.42)-stick.x)*e;stick.y+=(vy*-.10-(foe?0:k*.05)-stick.y)*e;head.x+=(vx*.34+(noise(st.t*.6,3)-.5)*.35-head.x)*e*.6;head.y+=(-.05+vy*.12+(noise(st.t*.9,6)-.5)*.10-head.y)*e*.6;head.z+=(vx*.10-head.z)*e*.6;
      // the head lags behind the airframe: it leans with the turn, dips with the bumps
      const hx=-vx*.022+jx*.008,hy=-Math.abs(vx)*.006+jy*.012-k*.004,L=st.view;
      if(L==='side'){aim.set(-.475+hx,.085+hy,.27);tip.set(.03,-.155,-.80)}else if(L==='pilot'){aim.set(.13+hx*.3,-.085+hy*.4,-.70);tip.set(-.015,-.045,.08)}else{aim.set(hx,hy,foe?.02:0);tip.set(vx*.16+hx,-.085+vy*.05,-1)}
      cam.position.copy(aim).multiplyScalar(PS).applyQuaternion(pitQ).add(pit.position);tip.multiplyScalar(PS).applyQuaternion(pitQ).add(pit.position);cam.up.set(vx*.10,1,0).applyQuaternion(pitQ);cam.lookAt(tip);cam.up.set(0,1,0);
      fov=L==='side'?50:L==='pilot'?47:foe?64:66+k*5;aim.copy(foe?pos:pit.position).addScaledVector(f,foe?0:60);
      if(pits){tip.copy(pos).sub(pit.position).applyQuaternion(pitQ.clone().invert());pits.s.material.uniforms.uT.value.set(tip.x/-tip.z,tip.y/-tip.z,Math.sin(st.t*14)>-.2?1:0)}pit.updateMatrixWorld();
    }else if(st.view==='rear'){ cam.position.copy(pos).addScaledVector(f,17).addScaledVector(rt,-4+jx);cam.position.y=ease(Math.max(pos.y+2.6,safe(cam.position)),9)+jy;aim.copy(pos).addScaledVector(f,-26);aim.y+=3.2;cam.lookAt(aim);cam.rotateZ(st.vx*.16);fov-=4;
    }else if(st.view==='wing'){ cam.position.copy(pos).addScaledVector(rt,9.5+jx).addScaledVector(f,-9);cam.position.y=ease(Math.max(pos.y+2.6,safe(cam.position)),9)+jy;aim.copy(pos).addScaledVector(f,40).addScaledVector(rt,-7);aim.y+=2;cam.lookAt(aim);cam.rotateZ(-st.vx*.35);
    }else if(st.view==='hunter'){ const q=foes[0];cam.position.copy(q.position).addScaledVector(q.dir,-15).addScaledVector(rt,2.5+jx);cam.position.y=ease(Math.max(q.position.y+4.2,safe(cam.position)),8)+jy;aim.copy(pos);aim.y+=1.5;cam.lookAt(aim);cam.rotateZ(clamp(-q.vu*.008,-.3,.3));fov-=6;
    }else{ const back=TUNE.chaseBack-k*3;if(snap||!st.cp)st.cp=[st.u-st.vx*8];const e=1-Math.exp(-dt*6);st.cp[0]+=((st.u-st.vx*8)-st.cp[0])*e;
      cam.position.copy(pos).addScaledVector(f,-back).addScaledVector(rt,st.cp[0]-st.u+jx);cam.position.y=ease(Math.max(pos.y+TUNE.chaseUp-st.vy*4,safe(cam.position)),8)+jy;
      aim.copy(pos).addScaledVector(f,48).addScaledVector(rt,st.vx*7);aim.y+=2.2;cam.lookAt(aim);cam.rotateZ(-st.vx*.2); }
    if(cam.aspect<1)fov+=10;cam.fov=fov;cam.updateProjectionMatrix();
    cam.updateMatrixWorld();VQ.copy(VPn);VPn.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);if(cut){VQ.copy(VPn);keep=0;tk=0}
    // every frame looks through a slightly different point of each pixel; the resolve pass adds them up at full size
    {const hal=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r},n=(jn=(jn+1)%32)+1;jit.set(q0.taa?(hal(n,2)-.5)*2/main.width:0,q0.taa?(hal(n,3)-.5)*2/main.height:0);JM.identity();JM.elements[12]=jit.x;JM.elements[13]=jit.y;pVP.multiplyMatrices(JM,VQ);VP.multiplyMatrices(JM,VPn);cam.projectionMatrix.premultiply(JM)}
    // how each craft moved since the last frame, so it can be followed too
    [ship,foes[0],foes[1],pit].forEach((o,i)=>{o.updateMatrixWorld();const m=crM[i];m.now.copy(VQ).multiply(m.was).multiply(tmpM.copy(o.matrixWorld).invert());m.was.copy(o.matrixWorld);crP[i].set(o.position.x,o.position.y,o.position.z,i<3?(o.visible?13:0):pit.visible?15:0)});kb=clamp(TUNE.shutter/dt,0,2.2)*q0.mb;snap=false;
    focus+=(cam.position.distanceTo(st.view==='hunter'?foes[0].position:st.view==='foepit'?pos:inPit(st.view)?(st.view==='nose'?aim:pit.position):pos)-focus)*(cut?1:1-Math.exp(-dt*4));aperture=st.view==='nose'||st.view==='foepit'?0:st.view==='side'||st.view==='pilot'?.011:st.cine?.0042:.002;const land=clamp((1-cam.aspect/2.39)/2,0,cam.aspect<1?.055:.11);bars+=((st.cine?land:0)-bars)*(1-Math.exp(-dt*3));
    zoomK+=((st.view==='treetop'||st.view==='flyby'?0:k)-zoomK)*(cut?1:1-Math.exp(-dt*5));if(fr%6===0||cut)st.fv=sunlit(cam.position.x,cam.position.y,cam.position.z);flareVis+=((st.fv||0)-flareVis)*(cut?1:1-Math.exp(-dt*7));
    expo+=((1.14-.17*(st.fv||0))-expo)*(cut?1:1-Math.exp(-dt*1.3));   // eyes adjust between shade and sun
    for(const p of peaks)p.position.set(cam.position.x,0,cam.position.z);
    tilesFor(cam.position.z,cut);if(cut||fr%4===0||topples.length)gather();
    const w=(v,o)=>((v-o)%90+90)%90-45,p=lg.attributes.position;for(let i=0;i<LN;i++)p.setXYZ(i,cam.position.x+w(leaf[i*3]+Math.sin(st.t+i)*2,cam.position.x),cam.position.y+w(leaf[i*3+1]-st.t*2,cam.position.y),cam.position.z+w(leaf[i*3+2],cam.position.z));p.needsUpdate=true; }
  // w, h in page pixels; res is internal pixels per page pixel. The canvas itself keeps the screen's resolution
  function resize(w,h,res=1){ const W=Math.max(2,Math.round(w*res)),H=Math.max(2,Math.round(h*res));if(main.width!==W||main.height!==H){main.setSize(W,H);comp.setSize(W,H);finT.setSize(W,H);keep=0;for(const [t,d] of [[b1,4],[b2,4],[b3,12],[b4,12],[b5,4],[b6,4],[b7,4],[cA,q0.cloudDiv],[cB,q0.cloudDiv],[fxT,fxD]])t.setSize(Math.ceil(W/d),Math.ceil(H/d))}if(Math.abs(cam.aspect-w/h)>.01)snap=true;cam.aspect=w/h;cam.updateProjectionMatrix();uH.value=H*.5; }
  function dispose(){ scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()});for(const m of [brightM,blurM,raysM,streakM,csM,cloudM,compM,finM,upM])m.dispose();live.t.dispose();mapT.dispose();taA.dispose();taB.dispose();taM.dispose();pathT.dispose();fxS.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.dispose()}});for(const t of [main,comp,finT,fxT,b1,b2,b3,b4,b5,b6,b7,cA,cB,csT,shT]){if(t.depthTexture)t.depthTexture.dispose();t.dispose()} }
    // peak: how many times brighter than white a highlight may get. The canvas then holds the picture divided by the returned scale
  function hdr(peak){const k=peak>1?Math.pow(peak,.4545):1;finT.dispose();finT.texture.type=peak>1?THREE.HalfFloatType:THREE.UnsignedByteType;finM.uniforms.pk.value=peak;upM.uniforms.hs.value=1/k;tk=0;return k}
  return {st,q:q0,dispose,step,draw,resize,hdr,loadPits,cam,scene,ship,foes,main,eachTree,canopy,finM,boom,burst,setView(v){st.cine=v==='cinema';if(st.cine){st.cut=0;st.shotN=0}else st.view=v;st.camZ=null;snap=true}};
}

/* ---------- Assets and studio pictures ---------- */
const tex={ground:{value:null},rock:{value:null},atlas:{value:null},branch:{value:null}};let atlasCanvas=null;
function assets(){ if(U.uNoise.value)return;U.uNoise.value=noiseTex();tex.rock.value=rockTex();tex.ground.value=groundTex();const [t,c]=treeAtlas();tex.atlas.value=t;atlasCanvas=c;tex.branch.value=branchTex();shipU.uPanel.value=panelTex(); }
function studio(R,make,cv,dir,size,up=[0,1,0]){ assets();const obj=make(),s=new THREE.Scene(),w=cv.width,h=cv.height,a=h/w;s.add(obj);
  const c=new THREE.OrthographicCamera(-size/2,size/2,size*a/2,-size*a/2,.1,200);c.up.set(...up);c.position.set(...dir).normalize().multiplyScalar(60);c.lookAt(0,0,0);
  obj.traverse(o=>{if(o.geometry&&(o.geometry.type==='PlaneGeometry'||o.geometry.type==='CylinderGeometry'))o.visible=false});shipU.uAir.value=0;shipU.uVis.value=1;
  const rt=new THREE.WebGLRenderTarget(w,h,{samples:4,type:THREE.UnsignedByteType}),sv=R.outputEncoding;R.setRenderTarget(rt);R.setClearColor(0,0);R.clear();R.render(s,c);
  const px=new Uint8Array(w*h*4);R.readRenderTargetPixels(rt,0,0,w,h,px);R.setRenderTarget(null);rt.dispose();shipU.uAir.value=1;
  const g=cv.getContext('2d'),im=g.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((h-1-y)*w+x)*4,o=(y*w+x)*4;for(let q=0;q<3;q++)im.data[o+q]=255*Math.pow(px[i+q]/255,1/2.2);im.data[o+3]=px[i+3]}
  g.putImageData(im,0,0); }
function treeCard(cv,cell,hex){ assets();const g=cv.getContext('2d'),w=cv.width,h=cv.height,k=Math.min(w/CW,(h-16)/CH),W=CW*k,H=CH*k;g.drawImage(atlasCanvas,(cell%4)*CW,(cell>>2)*CH,CW,CH,(w-W)/2,h-H,W,H);
  const im=g.getImageData(0,0,w,h),d=im.data,c=new THREE.Color(hex);for(let i=0;i<d.length;i+=4){const l=d[i]/255*1.75;d[i]=255*Math.min(1,c.r*l);d[i+1]=255*Math.min(1,c.g*l);d[i+2]=255*Math.min(1,c.b*l)}g.putImageData(im,0,0); }
return {create,studio,treeCard,makeShip,makeFoe,ground,centre,site,profile,CLIFF};
})();

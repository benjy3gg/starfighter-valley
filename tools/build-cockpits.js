// Builds both cockpits offline: geometry, wear mask, traced openness. Eye is the origin, -Z forward, metres.
const THREE=require('three'),fs=require('fs'),ROOT=require('path').join(__dirname,'..');const src=fs.readFileSync(ROOT+'/valley.js','utf8').split('\n');
const HI=true,TAU=Math.PI*2,lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const a0=src.findIndex(l=>l.startsWith('const soup=')),a1=src.findIndex(l=>l.startsWith('// Small mechanical clutter'));
const {skin,hull,foil,lathe,pipe}=new Function('THREE','HI','TAU','lerp','clamp',src.slice(a0,a1).filter(l=>!l.startsWith('const rbox')&&!l.startsWith('const mx')).join('\n')+';return{skin,hull,foil,lathe,pipe}')(THREE,HI,TAU,lerp,clamp);
const V=(x,y,z)=>new THREE.Vector3(x,y,z),V3=q=>new THREE.Vector3(...q);let seed=1;const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647},rr=(a,b)=>lerp(a,b,R()),pickc=a=>a[Math.floor(R()*a.length)];
const lin=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b].map(v=>Math.round(clamp(Math.pow(v,1/2.2)*0+v,0,1)*255))}; // stored as display colour, decoded in the shader
const PAINT=0,BLACK=1,METAL=2,CLOTH=3,LAMP=4,SCREEN=5,OUT=6,SHELL=7,VISOR=8,PRINT=9,BOLT=10;
let T=[]; // triangles {p:[9],c,cls,bone,edge,uv,ex}
const push=(p,o)=>T.push({p,c:o.c,cls:o.cls||0,bone:o.bone||0,edge:o.edge||0,uv:o.uv,sm:o.sm,id:o.id});let gid=0;
const tris=(g,M)=>{g=g.index?g.toNonIndexed():g;if(M)g=g.clone().applyMatrix4(M);return g.attributes.position.array};
const geo=(g,c,cls=0,o={})=>{const a=tris(g,o.M);gid++;for(let i=0;i<a.length;i+=9)push(Array.from(a.slice(i,i+9)),{c,cls,bone:o.bone,sm:1,id:gid,edge:o.edge||0})};
const frame=(o,x,y)=>{const X=V3(x).normalize(),Z=X.clone().cross(V3(y)).normalize(),Y=Z.clone().cross(X);return new THREE.Matrix4().makeBasis(X,Y,Z).setPosition(...o)};
const look=(a,b,up=[0,1,0])=>{const A=V3(a),B=V3(b),z=A.clone().sub(B).normalize(),x=V3(up).cross(z).normalize(),y=z.clone().cross(x);return new THREE.Matrix4().makeBasis(x,y,z).setPosition(A.add(B).multiplyScalar(.5))};
const face=(p,t)=>{const M=look(p,t);M.setPosition(...p);return M};
const mul=(M,x,y,z,rx=0,ry=0,rz=0)=>{const N=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z);return M?M.clone().multiply(N):N};
// Box with chamfered edges; chamfers are marked so paint can wear off them
function box(M,w,h,d,c,cls=0,o={}){ const m=Math.min(w,h,d);const b=m<.0125?0:Math.min(o.b??1,Math.min(.006,m*.2)),X=w/2,Y=h/2,Z=d/2,q=(a,b2,c2,d2,e)=>{const f=v=>{const t=V3(v);if(M)t.applyMatrix4(M);return[t.x,t.y,t.z]};const A=f(a),B=f(b2),C=f(c2);const D=d2&&f(d2);push([...A,...B,...C],{c,cls,bone:o.bone,edge:e});if(D)push([...A,...C,...D],{c,cls,bone:o.bone,edge:e})};
  const x=X-b,y=Y-b,z=Z-b;for(const s of [-1,1]){ const F=(a,b2,c2,d2,e)=>s>0?q(a,b2,c2,d2,e):q(d2,c2,b2,a,e);
    if(!(s<0&&m<.0125))F([-x,-y,s*Z],[x,-y,s*Z],[x,y,s*Z],[-x,y,s*Z],0);F([s*X,-y,z],[s*X,-y,-z],[s*X,y,-z],[s*X,y,z],0);F([-x,s*Y,z],[x,s*Y,z],[x,s*Y,-z],[-x,s*Y,-z],0);
    if(b)for(const t of [-1,1]){const G=(p,q2,r,u)=>s*t>0?F(p,q2,r,u,1):F(u,r,q2,p,1);
      q([-x,t*y,s*Z],[x,t*y,s*Z],[x,t*Y,s*z],[-x,t*Y,s*z],1);q([t*x,-y,s*Z],[t*x,y,s*Z],[t*X,y,s*z],[t*X,-y,s*z],1);q([t*x,s*Y,-z],[t*x,s*Y,z],[t*X,s*y,z],[t*X,s*y,-z],1);
      for(const u of [-1,1])q([t*x,u*y,s*Z],[t*X,u*y,s*z],[t*x,u*Y,s*z],null,1)} } }
const cyl=(M,r0,r1,l,c,cls=0,o={})=>{const n=o.n||10,g=new THREE.CylinderGeometry(r1,r0,l,n,1,true).rotateX(Math.PI/2),cp=new THREE.CircleGeometry(r1,n);cp.rotateZ(-Math.PI/2).translate(0,0,l/2);geo(g,c,cls,{M,bone:o.bone,edge:o.edge});geo(cp,c,cls,{M,bone:o.bone})}; // axis along local z, r1 at +z
const tube=(pts,r,c,cls=1,o={})=>geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),Math.round((o.n||pts.length*5)*.72),r,r>.03?14:r>.0085?7:6,false),c,cls,o);
const quad=(M,w,h,c,cls,uv,o={})=>{const f=(x,y)=>{const t=V(x*w/2,y*h/2,0);if(M)t.applyMatrix4(M);return[t.x,t.y,t.z]},A=f(-1,-1),B=f(1,-1),C=f(1,1),D=f(-1,1),[u,v,s,t]=uv||[0,0,0,0];push([...A,...B,...C],{c,cls,uv:[[u,v],[s,v],[s,t]],bone:o.bone,edge:(o.id||0)/255});push([...A,...C,...D],{c,cls,uv:[[u,v],[s,t],[u,t]],bone:o.bone,edge:(o.id||0)/255})};
const bolt=(M,x,y,z,r=.0045,c='#8d8a82')=>quad(mul(M,x,y,z+.0008),r*2.3,r*2.3,c,BOLT,[0,0,1,1]);
const cell=(i)=>{const x=i%4,y=Math.floor(i/4);return[(x*64+1)/256,(y*64+1)/256,(x*64+63)/256,(y*64+63)/256]}; // 16 cells: 0-9 displays, 10-15 printed placards
const wideCell=(row)=>[1/256,(row*64+1)/256,127/256,(row*64+63)/256];
const FULL=[0,0,1,1],label=i=>[((i%4)*64+1)/256,(192+Math.floor(i/4)*16+1)/256,((i%4)*64+63)/256,(192+Math.floor(i/4)*16+15)/256];
const lampHot=['#ff5a1e','#ff8a2a','#ffd9b0','#ff2d14'];

// A display: deep bezel, lip, soft keys, screws
function display(M,w,h,c1,uv,L,o={}){ const f=.018,D='#1a1b1c';box(mul(M,0,0,.002),w+f*3.4,h+f*3.4,.016,c1);box(mul(M,0,h/2+f*.55,.018),w+f*2.2,f,.026,D,BLACK);box(mul(M,0,-h/2-f*.55,.014),w+f*2.2,f,.018,D,BLACK);for(const s of [-1,1])box(mul(M,s*(w/2+f*.55),0,.015),f,h+.002,.020,D,BLACK);
  quad(mul(M,0,0,.0118),w,h,L,SCREEN,uv,{id:o.id});for(const x of [-1,1])for(const y of [-1,1])bolt(M,x*(w/2+f*1.35),y*(h/2+f*1.35),.010,.004);
  if(o.keys!==0)for(let i=0;i<5;i++)for(const s of [-1,1]){box(mul(M,s*(w/2+f*.55),(i-2)*h*.19,.027),f*.62,h*.10,.006,'#4d4f50',BLACK,{b:.001})} }
// Fill a surface with instrument modules
function modules(M,x0,x1,y0,y1,pal,lamps,o={}){ const g=(o.g||.052)*1.12,nx=Math.max(1,Math.round((x1-x0)/g)),ny=Math.max(1,Math.round((y1-y0)/g)),cw=(x1-x0)/nx,ch=(y1-y0)/ny,used={};
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){ if(used[i+','+j])continue;const wide=i<nx-1&&!used[(i+1)+','+j]&&R()<.42;if(wide)used[(i+1)+','+j]=1;const w=cw*(wide?2:1)-.003,h=ch-.003,x=x0+cw*(i+(wide?1:.5)),y=y0+ch*(j+.5),t=rr(.004,.010),q=R();const N=mul(M,x,y,t);
    box(mul(M,x,y,t/2),w,h,t,pickc(pal));for(const a of [-1,1])bolt(N,a*(w/2-.006),h/2-.006,0,.0028),bolt(N,a*(w/2-.006),-h/2+.006,0,.0028);
    if(q<.26){const n=wide?4:2;for(let k=0;k<n;k++){const u=(k-(n-1)/2)*w/n*.86;cyl(mul(N,u,0,.002),.0062,.0055,.005,'#6d6b66',METAL,{n:6});const a=R()<.5?.42:-.42;cyl(mul(N,u,Math.sin(-a)*-.011,.013,a),.0020,.0030,.021,'#b9b4a8',METAL,{n:5});if(R()<.4)box(mul(N,u,h*.36,.001),.012,.0035,.002,pickc(lamps),LAMP,{b:0})}quad(mul(N,0,-h*.33,.0008),Math.min(w*.8,h*.72),Math.min(w*.8,h*.72)/4.2,'#c9c4b4',PRINT,label(Math.floor(R()*16)))}
    else if(q<.46){const n=wide?5:2,m=2;for(let k=0;k<n;k++)for(let l=0;l<m;l++){const on=R()<.42;box(mul(N,(k-(n-1)/2)*w/n*.88,(l-.5)*h*.42,.004),w/n*.62,h*.27,.008,on?pickc(lamps):pickc(['#5c5a55','#3a3b3c','#7a7467']),on?LAMP:BLACK,{b:.0012})}}
    else if(q<.62){const r=Math.min(w,h)*.30;cyl(mul(N,0,.002,.002),r*1.25,r*1.2,.004,'#1d1e1f',BLACK,{n:12});cyl(mul(N,0,.002,.012),r,r*.86,.018,'#2b2c2e',BLACK,{n:14,edge:.35});box(mul(N,r*.0,.002+r*.45,.0218),r*.16,r*.9,.0015,'#d8d2c2',PAINT,{b:0});for(let k=0;k<7;k++){const a=-2.3+k*.767;quad(mul(N,Math.sin(a)*r*1.5,.002+Math.cos(a)*r*1.5,.0006,0,0,-a),.0014,.0045,'#c9c4b4',PRINT,[254/255,254/255,1,1])}}
    else if(q<.74){const r=Math.min(w,h)*.40;cyl(mul(N,0,0,.004),r*1.12,r*1.05,.010,'#24262a',METAL,{n:22,edge:.6});quad(mul(N,0,0,.0095),r*1.72,r*1.72,lamps[0],SCREEN,FULL,{id:8+Math.floor(R()*4)})}
    else if(q<.84){for(let k=0;k<5;k++)box(mul(N,0,(k-2)*h*.17,.0015,.5),w*.80,h*.09,.005,'#17181a',BLACK,{b:0})}
    else if(q<.92&&wide){box(mul(N,0,0,.003),w*.8,h*.62,.007,'#151617',BLACK);quad(mul(N,0,0,.0068),w*.70,h*.46,lamps[0],SCREEN,(k=>[1/256,(k*16+1)/256,127/256,(k*16+15)/256])(Math.floor(R()*4)))}
    else {quad(mul(N,0,h*.12,.0008),Math.min(w*.86,h*1.1),Math.min(w*.86,h*1.1)/4.2,'#c9c4b4',PRINT,label(Math.floor(R()*16)));if(R()<.6){box(mul(N,0,-h*.2,.006),w*.36,h*.24,.012,R()<.5?'#a63a14':'#b08a2a',PAINT,{b:.0015});for(const s of [-1,1])box(mul(N,s*w*.24,-h*.2,.009),.003,h*.34,.018,'#8d8a82',METAL,{b:0})}} } }
// Structural member: beam, inner liner, rubber gaskets, bolts, sometimes a conduit
function beam(a,b,w,d,c,up,o={}){ const M=look(a,b,up),L=V3(a).distanceTo(V3(b));box(M,w,d,L,c);box(mul(M,0,-d*.56,0),w*.56,d*.22,L*.97,o.c2||'#2c2e30');for(const s of [-1,1])box(mul(M,s*w*.53,d*.12,0),w*.10,d*.5,L,'#101112',BLACK,{b:0});
  const n=Math.max(2,Math.round(L/.085));for(let i=0;i<n;i++)for(const s of [-1,1]){const z=(i+.5)/n*L-L/2;quad(mul(M,s*w*.39,-d*.5-.0012,z,Math.PI/2),.0115,.0115,'#86837a',BOLT,[0,0,1,1])}
  for(let i=1;i<n;i+=3)box(mul(M,0,-d*.70,(i+.5)/n*L-L/2),w*.66,d*.10,.022,'#6f6c64',METAL,{b:.001}); }
const cable=(pts,r,c='#131415',o={})=>{tube(pts,r,c,BLACK,{n:o.n||26});const C=new THREE.CatmullRomCurve3(pts.map(V3));for(const t of o.clips||[.2,.5,.8]){const p=C.getPoint(t),d=C.getTangent(t),q=p.clone().add(d);geo(new THREE.CylinderGeometry(r*1.35,r*1.35,.012,10).rotateX(Math.PI/2),'#807c72',METAL,{M:look([p.x,p.y,p.z],[q.x,q.y,q.z],[0,1,.01])})} for(const t of [0,1]){const p=C.getPoint(t),d=C.getTangent(t),q=p.clone().add(d);cyl(look([p.x-d.x*.5,p.y-d.y*.5,p.z-d.z*.5],[p.x+d.x*.5,p.y+d.y*.5,p.z+d.z*.5],[0,1,.01]),r*1.7,r*1.7,.026,'#5d5b55',METAL,{n:8})}};
const grip=(M,s,bone,acc)=>{geo(new THREE.LatheGeometry([[.001,-.075],[.021,-.073],[.022,-.062],[.0165,-.052],[.0185,-.03],[.0170,-.012],[.0190,.006],[.0175,.022],[.0215,.040],[.026,.052],[.024,.066],[.012,.073],[.001,.074]].map(q=>new THREE.Vector2(...q)),18),'#1b1c1d',BLACK,{M,bone});for(let i=0;i<9;i++)geo(new THREE.TorusGeometry(.0186,.0016,3,12).rotateX(Math.PI/2).translate(0,-.045+i*.0095,0),'#101112',BLACK,{M,bone});
  cyl(mul(M,0,.066,.010,-.5),.0085,.0075,.012,acc,PAINT,{n:12,bone});box(mul(M,0,.030,-.024,.25),.010,.030,.010,'#8d8a82',METAL,{bone});box(mul(M,s*.018,.056,.012),.008,.012,.010,'#55575a',BLACK,{bone})};

function cockpitA(){ seed=4711;const P=['#5e6466','#666b6b','#555b5e'],P1=P[0],P2='#43484b',K='#26282a',lamps=lampHot,scr='#ff5426';
  const c=Math.cos(.44),s=Math.sin(.44),fc=frame([0,-.435,-.80],[1,0,0],[0,c,-s]);
  // instrument face, three facets
  box(mul(fc,0,0,-.03),.60,.32,.06,P2);display(mul(fc,0,.035,.002),.225,.145,P1,FULL,scr,{id:1});
  modules(fc,-.295,-.150,-.145,.145,P,lamps);modules(fc,.150,.295,-.145,.145,P,lamps);modules(fc,-.145,.145,-.145,-.062,P,lamps,{g:.046});
  for(const q of [-1,1]){ const y=q*.62,F=frame([q*.445,-.425,-.715],[Math.cos(y),0,q*Math.abs(Math.sin(y))],[-q*Math.sin(Math.abs(y))*s,c,-s*Math.cos(y)]);box(mul(F,0,0,-.03),.34,.32,.06,P2);display(mul(F,-q*.045,.045,.002),.180,.125,P1,FULL,scr,{id:q>0?3:2});
    modules(F,-.165,.165,-.150,-.050,P,lamps,{g:.047});modules(F,q>0?.075:-.165,q>0?.165:-.075,-.045,.145,P,lamps,{g:.045});
    box(mul(null,q*.312,-.44,-.812,-.42,q*-.3,0),.075,.37,.05,'#2a2d2f');box(mul(null,q*.306,-.42,-.775,-.42,q*-.3,0),.010,.30,.012,'#6f6c64',METAL);box(mul(null,q*.62,-.44,-.66,-.3,q*-.8,0),.16,.36,.05,'#33383a');
    // padded glare shield over each facet
    geo(hull([[-.17,.018,.012,.012,0],[-.165,.115,.022,.018,0],[.165,.115,.022,.018,0],[.17,.018,.012,.012,0]],3,18,3),'#1d1c1b',CLOTH,{M:mul(F,0,.172,-.035,0,Math.PI/2,0)}); }
  geo(hull([[-.305,.018,.012,.012,0],[-.30,.125,.026,.018,0],[.30,.125,.026,.018,0],[.305,.018,.012,.012,0]],3,18,3),'#1d1c1b',CLOTH,{M:mul(fc,0,.176,-.045,0,Math.PI/2,0)});
  // deck between the shield and the glass
  box(mul(null,0,-.300,-1.04,-.06),1.02,.03,.24,'#3a3e40');for(let i=0;i<14;i++)box(mul(null,(i-6.5)*.062,-.281,-1.03,-.06),.040,.006,.13,i%4?'#1c1d1f':P2,BLACK);
  for(const q of [-1,1]){box(mul(null,q*.2,-.268,-1.0),.075,.034,.055,P1);cyl(mul(null,q*.2,-.246,-1.0,-Math.PI/2),.014,.012,.012,'#24262a',METAL,{n:14});cable([[q*.22,-.27,-.98],[q*.32,-.235,-1.0],[q*.42,-.26,-.96],[q*.50,-.29,-.90]],.006)}
  // canopy frame
  const F1='#575b5c';for(const q of [-1,1]){ beam([q*.50,-.262,-1.10],[q*.565,.56,-.50],.058,.066,F1,[-q*.8,0,.6]);beam([q*.50,-.262,-1.10],[q*.76,-.215,.55],.075,.06,F1,[0,-1,0]);beam([q*.565,.56,-.50],[q*.74,-.21,.02],.050,.056,F1,[-q,0,.1]);beam([q*.565,.56,-.50],[q*.50,.60,.52],.05,.05,F1,[-q*.4,-1,0]);beam([q*.76,-.215,.50],[q*.50,.60,.52],.055,.055,F1,[-q,0,-.5]);
    // gusset plates at the joints
    for(const [p,r] of [[[q*.508,-.17,-1.03],.05],[[q*.553,.40,-.60],.045],[[q*.70,-.10,.0],.05]]){const M=face(p,[0,p[1]*.4,p[2]*.2]).multiply(new THREE.Matrix4().makeRotationY(Math.PI));cyl(mul(M,0,0,.026),r*.80,r*.74,.022,'#64686a',PAINT,{n:6,edge:.25});cyl(mul(M,0,0,.040),r*.34,r*.30,.010,'#85817a',METAL,{n:12});for(let a=0;a<6;a++)bolt(M,Math.cos(a*TAU/6+.5)*r*.54,Math.sin(a*TAU/6+.5)*r*.54,.0375,.0045)}
    // plumbing
    cable([[q*.525,-.20,-1.0],[q*.535,.02,-.86],[q*.55,.22,-.71],[q*.56,.46,-.52]],.0085,'#141516',{clips:[.15,.35,.55,.75]});cable([[q*.53,.44,-.54],[q*.60,.36,-.42],[q*.665,.12,-.24],[q*.70,-.12,-.08]],.006,'#2a1512',{clips:[.3,.6]});cable([[q*.58,-.25,-.86],[q*.62,-.32,-.62],[q*.655,-.27,-.36],[q*.68,-.30,-.05],[q*.71,-.27,.3]],.010);cable([[q*.60,-.28,-.80],[q*.63,-.36,-.55],[q*.665,-.33,-.25],[q*.69,-.35,.1]],.0065,'#6a5a2c');
    // side wall with ribs
    box(mul(null,q*.755,-.59,-.25,0,q*-.10,0),.03,.56,1.75,'#3b4042');for(let i=0;i<9;i++)box(mul(null,q*(.725+.02*i/8),-.53,-1.0+i*.18,0,0,0),.03,.46,.028,P2);for(let i=0;i<8;i++){box(mul(null,q*(.728+.02*i/8),-.345,-.91+i*.18),.016,.09,.13,P[i%3]);quad(mul(null,q*(.7185+.02*i/8),-.33,-.91+i*.18,0,-q*Math.PI/2,0),.07,.016,'#c9c4b4',PRINT,label(i*3%16))}
    // side console, its top tipped towards the pilot
    const M=frame([q*.585,-.415,-.27],[0,0,q],[q*.94,.34,0]);box(mul(M,0,-.0,-.075),.80,.25,.15,P2);modules(M,-.395,.395,-.118,.118,P,lamps,{g:.055});
    // coaming light on a bent stalk
    tube([[q*.60,-.24,-.78],[q*.585,-.17,-.80],[q*.55,-.145,-.80]],.005,'#6d6b66',METAL,{n:10});cyl(look([q*.565,-.145,-.80],[q*.53,-.158,-.80]),.010,.013,.03,'#26282a',METAL,{n:12});
    // overhead box
    box(mul(null,q*.36,.575,-.30,0,0,q*.12),.22,.05,.30,P1);const O=frame([q*.36,.548,-.30],[1,0,0],[0,.0,1]);modules(O,-.10,.10,-.14,.14,P,lamps,{g:.052}) }
  beam([-.545,.345,-.66],[.545,.345,-.66],.052,.05,F1,[0,-.6,.8]);beam([-.565,.56,-.50],[.565,.56,-.50],.05,.05,F1,[0,-1,.2]);beam([-.50,.60,.52],[.50,.60,.52],.06,.06,F1,[0,-1,-.3]);beam([-.50,-.262,-1.10],[.50,-.262,-1.10],.05,.05,F1,[0,-1,.3]);
  // sensor eye and grab handle on the brow
  box(mul(null,0,.316,-.635,.4),.11,.034,.05,K);for(const x of [-.03,.03])cyl(mul(null,x,.306,-.607,.4),.011,.010,.012,'#0b0c0e',VISOR,{n:16});tube([[-.26,.318,-.64],[-.255,.290,-.625],[-.16,.290,-.625],[-.155,.318,-.64]],.006,'#a8691c',PAINT,{n:18});
  // floor, bulkhead, seat
  box(mul(null,0,-.86,-.2),1.5,.04,1.9,'#1d1f20');box(mul(null,0,-.42,.60),1.5,.78,.05,P2);const B=frame([0,-.17,.572],[-1,0,0],[0,1,0]);modules(B,-.66,-.24,-.18,.14,P,lamps,{g:.07});modules(B,.24,.66,-.18,.14,P,lamps,{g:.07});
  for(const q of [-1,1]){cable([[q*.30,-.02,.55],[q*.33,.10,.52],[q*.45,.25,.50],[q*.50,.45,.50]],.009);box(mul(null,q*.17,-.24,.30,.1),.035,.30,.05,'#4b4f50')}
  geo(hull([[-.30,.17,.03,.05,0],[-.1,.20,.045,.05,0],[.1,.21,.05,.05,0],[.30,.16,.03,.05,0]],3.4,28,5),'#3a332b',CLOTH,{M:mul(null,0,-.42,.27,-Math.PI/2+.1)});geo(hull([[-.09,.09,.03,.03,0],[-.07,.125,.045,.045,0],[.07,.125,.045,.045,0],[.09,.09,.03,.03,0]],3.4,28,4),'#332d27',CLOTH,{M:mul(null,0,.02,.245,-Math.PI/2+.05)});
  for(let i=0;i<4;i++)box(mul(null,0,-.24-i*.09,.215+i*.0),.34,.006,.012,'#1c1815',CLOTH,{b:0});
  // throttle quadrant, left
  box(mul(null,-.50,-.375,-.44,0,0,-.2),.09,.05,.16,K);for(const [x,z] of [[-.518,-.46],[-.482,-.44]]){box(mul(null,x,-.33,z,-.35),.007,.09,.014,'#8d8a82',METAL);cyl(mul(null,x,-.285,z-.016,0,Math.PI/2,0),.013,.013,.028,'#a83c14',PAINT,{n:14})}
  // yoke (bone 1)
  const b={bone:1};cyl(look([0,-.60,-.66],[0,-.43,-.575]),.028,.024,.19,'#33363a',PAINT,{n:18,bone:1});for(let i=0;i<6;i++)cyl(mul(look([0,-.60,-.66],[0,-.43,-.575]),0,0,.05-i*.018),.036-(i%2)*.005,.036-(i%2)*.005,.012,'#121314',BLACK,{n:18,bone:1});
  box(mul(null,0,-.425,-.565,-.35),.150,.062,.050,P1,0,b);box(mul(null,0,-.418,-.538,-.35),.085,.036,.012,K,BLACK,b);quad(mul(null,0,-.4155,-.5312,-.35),.066,.022,lamps[0],SCREEN,FULL,{bone:1,id:5});for(const q of [-1,1]){tube([[q*.06,-.425,-.565],[q*.125,-.428,-.560],[q*.165,-.425,-.553],[q*.172,-.395,-.550]],.013,'#6a6d6e',PAINT,{n:14,bone:1});grip(mul(null,q*.172,-.345,-.548,-.18,0,-q*.10),q,1,'#c23a12')}
  // outside: nose, foreplanes, wings and guns, seen through the glass. Eye sits at (0,.85,-1.9) in the ship
  const E=new THREE.Matrix4().makeTranslation(0,-.95,1.9);const out=(g,c)=>geo(g,c,OUT,{M:E});const cut=hull([[-7.5,.05,.04,.05,-.15],[-7.1,.22,.13,.15,-.14],[-6.2,.42,.27,.28,-.11],[-4.9,.64,.43,.40,-.06],[-3.6,.80,.56,.48,-.02]],2.7,28,5);out(cut,'#b5ac9a');
  for(const q of [-1,1]){const f=(A,B,c)=>{const m=u=>({le:[u.le[0]*q,u.le[1],u.le[2]],te:[u.te[0]*q,u.te[1],u.te[2]],t:u.t});out(foil(m(A),m(B)),c)};f({le:[.8,-.06,-1.0],te:[.95,-.06,2.5],t:.30},{le:[5.75,.06,-3.75],te:[5.95,.06,-1.75],t:.085},'#b5ac9a');f({le:[.62,.05,-5.1],te:[.82,.02,-.8],t:.12},{le:[1.25,0,-2.6],te:[1.4,-.02,-.9],t:.05},'#9c9587');
    out(hull([[-3.1,.10,.10,.10,-.26],[-2.7,.17,.17,.17,-.26],[-1.4,.20,.20,.19,-.26]],2.4,14,3).translate(q*3.42,0,0),'#9c9587');out(new THREE.CylinderGeometry(.055,.055,2.5,12).rotateX(Math.PI/2).translate(q*3.42,-.26,-4.1),'#3b3b3a');out(new THREE.CylinderGeometry(.085,.085,.42,12).rotateX(Math.PI/2).translate(q*3.42,-.26,-5.2),'#7d776c')} }

function pilot(){ seed=99;const S='#c9c2b2';
  // helmet: shell, brow, visor, ear cups, crest, chin and hose
  const sph=(rx,ry,rz,x,y,z,c,cls,o={})=>geo(new THREE.SphereGeometry(1,o.n||36,o.m||24,o.a??0,o.b??TAU,o.t0??0,o.t1??Math.PI).scale(rx,ry,rz).translate(x,y,z),c,cls,{M:o.M,bone:2});
  sph(.128,.150,.158,0,.005,.018,S,SHELL);{ // visor: a slice of a slightly larger shell, wrapped from ear to ear, with a rim
    const A=1.18,at=(a,b,k)=>{const x=Math.sin(a),z=-Math.cos(a),y=b;return[x*.1335*k*Math.sqrt(1-y*y),y*.155*k+.004,z*.164*k*Math.sqrt(1-y*y)+.016]},top=a=>.52-.10*Math.pow(Math.abs(a)/A,3)+.03*Math.cos(a*2),bot=a=>-.50+.34*Math.pow(Math.abs(a)/A,2.2)+.10*Math.exp(-a*a*14),NA=34,NB=14,g=[];
    for(let i=0;i<NA;i++)for(let j=0;j<NB;j++){const f=(u,v)=>{const a=lerp(-A,A,u/NA);return at(a,lerp(bot(a),top(a),v/NB),1.0)};const a=f(i,j),b=f(i+1,j),c=f(i+1,j+1),d=f(i,j+1);g.push(...a,...c,...b,...a,...d,...c)}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(g,3));geo(G,'#0c0f12',VISOR,{bone:2});for(const e of [top,bot])tube(Array.from({length:15},(_,i)=>{const a=lerp(-A,A,i/14);return at(a,e(a),1.004)}),.0052,'#1b1d1f',BLACK,{n:44,bone:2});for(const q of [-1,1])tube([at(q*A,bot(A),1.004),at(q*A,0,1.006),at(q*A,top(A),1.004)],.0052,'#1b1d1f',BLACK,{n:10,bone:2});
    tube(Array.from({length:15},(_,i)=>{const a=lerp(-1.3,1.3,i/14);return at(a,top(Math.min(A,Math.abs(a)))+.09,.985)}),.0105,S,SHELL,{n:44,bone:2}) }
  for(const q of [-1,1]){cyl(mul(null,q*.126,-.012,.028,0,q*Math.PI/2,0),.046,.040,.030,'#3a3d40',PAINT,{n:26,bone:2,edge:.3});cyl(mul(null,q*.142,-.012,.028,0,q*Math.PI/2,0),.028,.024,.012,'#a83c14',PAINT,{n:22,bone:2});box(mul(null,q*.083,-.102,-.092,0,q*.72,0),.092,.048,.030,'#34373a',PAINT,{bone:2})}
  box(mul(null,0,-.108,-.128),.086,.050,.040,'#2b2e31',PAINT,{bone:2,b:.010});for(let i=0;i<4;i++)box(mul(null,0,-.123+i*.011,-.149),.052,.0045,.004,'#0e0f10',BLACK,{b:0,bone:2});
  for(const x of [-.021,.021])tube(Array.from({length:14},(_,i)=>{const a=-.62+i*.17;return[x,.005+.1485*Math.cos(a),.018+.1565*Math.sin(a)]}),.0062,'#a84a22',SHELL,{n:40,bone:2});tube([[.045,-.125,-.12],[.09,-.19,-.10],[.11,-.26,-.02],[.09,-.32,.02]],.012,'#17181a',BLACK,{n:22,bone:2});for(let i=0;i<12;i++){}
  // flight suit
  const C='#4c463a';geo(hull([[-.30,.17,.11,.11,0],[-.16,.205,.125,.115,0],[-.05,.225,.115,.10,0],[.02,.17,.085,.08,.0],[.055,.075,.07,.06,0]],2.5,30,5),C,CLOTH,{M:mul(null,0,-.235,.085,-Math.PI/2),bone:0});geo(new THREE.TorusGeometry(.078,.022,10,28).rotateX(Math.PI/2).translate(0,-.168,.055),'#2f2b25',CLOTH);
  for(const q of [-1,1]){tube([[q*.165,-.235,.08],[q*.235,-.29,.04],[q*.285,-.43,-.10],[q*.275,-.475,-.22]],.058,C,CLOTH,{n:26});tube([[q*.275,-.475,-.20],[q*.25,-.455,-.33],[q*.205,-.40,-.47]],.043,C,CLOTH,{n:18});tube([[q*.222,-.420,-.425],[q*.202,-.395,-.485]],.047,'#1e1c1a',CLOTH,{n:8});
    // glove: back of the hand, four curled fingers and a thumb round the grip
    geo(hull([[-.042,.030,.016,.016,0],[-.01,.038,.020,.018,0],[.03,.034,.018,.018,0],[.048,.026,.014,.014,0]],2.6,18,4),'#23201d',CLOTH,{M:look([q*.196,-.383,-.500],[q*.190,-.352,-.538],[q,.4,.3])});for(let i=0;i<4;i++){const y=-.318-i*.0165,x=q*.172,z=-.548;const ring=[];for(let k=0;k<=5;k++){const a=(q>0?0:Math.PI)+(q>0?-1:1)*(-.3+k*.66)*-1;ring.push([x+Math.cos(a)*.030,y-k*.0012,z-Math.sin(q>0?-.3+k*.66:.3+Math.PI-(k*.66)-0)*.030*(1)])}tube(ring,.0092,'#23201d',CLOTH,{n:16});}
    tube([[q*.190,-.350,-.520],[q*.178,-.322,-.515],[q*.163,-.300,-.522]],.0102,'#23201d',CLOTH,{n:10});
    box(mul(null,q*.10,-.29,-.035,.12,0,q*.1),.034,.22,.006,'#2a2622',CLOTH,{b:0});box(mul(null,q*.105,-.30,-.040,.12),.046,.030,.012,'#8d8a82',METAL)}
  // suit details: zip, pockets with flaps, sleeve bands, shoulder tabs
  box(mul(null,0,-.27,-.0365,.10),.016,.115,.006,'#2d2a24',CLOTH,{b:0});for(let i=0;i<14;i++)box(mul(null,0,-.222-i*.0078,-.0405-i*.0002,.10),.009,.003,.004,'#9a958a',METAL,{b:0});
  for(const q of [-1,1]){const P=mul(null,q*.158,-.365,-.018,.10,q*-.42,0);box(P,.074,.085,.020,'#443e33',CLOTH);box(mul(P,0,.036,-.012),.078,.026,.008,'#3a352c',CLOTH);cyl(mul(P,0,.030,-.017,Math.PI),.006,.005,.004,'#8d8a82',METAL,{n:10});box(mul(P,0,-.052,-.002),.078,.005,.020,'#2d2a24',CLOTH,{b:0});
    box(mul(null,q*.158,-.200,.075,0,0,q*-.42),.080,.010,.050,'#38332a',CLOTH);cyl(mul(null,q*.190,-.206,.075,-Math.PI/2),.007,.006,.005,'#8d8a82',METAL,{n:10});
    tube([[q*.226,-.255,.010],[q*.292,-.285,.012],[q*.300,-.345,.050],[q*.245,-.350,.070]].map(v=>v),.006,'#38332a',CLOTH,{n:16});box(mul(null,q*.285,-.33,-.045,-.6,q*.5,0),.045,.045,.006,'#8a3a1c',CLOTH,{b:0});tube([[q*.232,-.468,-.355],[q*.262,-.500,-.345],[q*.295,-.470,-.330],[q*.270,-.425,-.335],[q*.232,-.440,-.350]],.007,'#2d2a24',CLOTH,{n:18})}
  // helmet: side vents, visor pivots, stencil, stripe
  for(const q of [-1,1]){for(let i=0;i<4;i++)box(mul(null,q*.1165,.062-i*.011,.075,0,q*1.18,0),.034,.0045,.004,'#17181a',BLACK,{b:0,bone:2});cyl(mul(null,q*.129,.040,-.030,0,q*1.42,0),.016,.013,.012,'#6d6b66',METAL,{n:16,bone:2});quad(mul(null,q*.1285,.014,.088,0,q*1.18,0),.050,.0125,'#3a2a20',PRINT,label(1),{bone:2})}
  box(mul(null,0,-.34,-.045,.1),.12,.085,.035,'#33363a',PAINT);for(let i=0;i<3;i++)box(mul(null,-.032+i*.032,-.33,-.065,.1),.018,.012,.008,lampHot[i],LAMP,{b:.001}) }

function cockpitB(){ seed=2024;const P=['#2c3033','#34383b','#262a2d'],P2='#1e2123',K='#111314',lamps=['#c9e83a','#e8f07a','#9dc52a','#f2b43a'],scr='#c4ec2c',F1='#2f3336';
  // six-sided window: every corner runs back as a heavy rib
  const H=[[-.34,-.235],[-.70,.06],[-.34,.40],[.34,.40],[.70,.06],[.34,-.235]],z1=-1.12,z2=-.12,k=1.42,A=H.map(([x,y])=>[x,y,z1]),B=H.map(([x,y])=>[x*k*(Math.abs(x)>.5?.84:1),y*k+(y<0?-.02:0),z2]),C=H.map(([x,y])=>[x*1.35*(Math.abs(x)>.5?.84:1),y*1.35,.62]);
  for(let i=0;i<6;i++){const j=(i+1)%6,m=[H[i][0],H[i][1]-.08,0],n=V3(m).multiplyScalar(-1).normalize().toArray();beam(A[i],B[i],.074,.088,F1,n,{c2:'#17191a'});beam(B[i],C[i],.07,.08,F1,n,{c2:'#17191a'});const e=[-(H[i][0]+H[j][0]),-(H[i][1]+H[j][1])+.16,.5];if(i!==5)beam(A[i],A[j],.060,.070,F1,e,{c2:'#17191a'});if(i!==5)beam(B[i],B[j],.060,.066,F1,e,{c2:'#17191a'});
    const M=face(A[i],[0,0,.3]).multiply(new THREE.Matrix4().makeRotationY(Math.PI));cyl(mul(M,0,0,.045),.074,.062,.05,'#33383b',PAINT,{n:8,edge:.25});cyl(mul(M,0,0,.074),.030,.026,.012,'#6f6d68',METAL,{n:16});for(let a=0;a<8;a++)bolt(M,Math.cos(a*TAU/8+.39)*.047,Math.sin(a*TAU/8+.39)*.047,.0708,.0055);
    if(i<5&&i!==2){const v=t=>[lerp(A[i][0],B[i][0],t)*.93,lerp(A[i][1],B[i][1],t)*.90-.0,lerp(z1,z2,t)];cable([v(.05),v(.35),v(.6),v(.95)],.009,'#0e0f10',{clips:[.12,.3,.5,.7,.88]})}}
  // curved strip of instruments under the window
  const s=.42;for(let i=-2;i<=2;i++){const a=i*.40,x=Math.sin(a)*.80,z=-Math.cos(a)*.80-.03,F=frame([x,-.375,z],[Math.cos(a),0,Math.sin(a)],[Math.sin(a)*s*-1,.9,-Math.cos(a)*-1*s*-1]);box(mul(F,0,-.02,-.04),.325,.30,.08,P2);
    if(i===0){display(mul(F,0,.045,.004),.225,.140,P[0],FULL,scr,{id:1});modules(F,-.155,.155,-.155,-.055,P,lamps,{g:.05})}
    else if(Math.abs(i)===1){cyl(mul(F,0,.045,.010),.088,.082,.022,'#3b4043',METAL,{n:36,edge:.8});cyl(mul(F,0,.045,.020),.076,.074,.010,'#0f1011',BLACK,{n:36});quad(mul(F,0,.045,.0262),.142,.142,scr,SCREEN,FULL,{id:i<0?6:7});for(let q=0;q<8;q++)bolt(F,Math.cos(q*TAU/8)*.083,.045+Math.sin(q*TAU/8)*.083,.021,.004);modules(F,-.155,.155,-.155,-.055,P,lamps,{g:.048})}
    else {display(mul(F,i<0?.02:-.02,.045,.004),.180,.122,P[0],FULL,scr,{id:i<0?4:2});modules(F,-.155,.155,-.155,-.050,P,lamps,{g:.052})}
    geo(hull([[-.170,.018,.01,.01,0],[-.165,.10,.018,.014,0],[.165,.10,.018,.014,0],[.170,.018,.01,.01,0]],3,16,3),'#141414',CLOTH,{M:mul(F,0,.148,-.03,0,Math.PI/2,0)}) }
  box(mul(null,0,-.275,-1.06),.9,.03,.24,'#1a1c1e');for(let i=0;i<9;i++)box(mul(null,(i-4)*.08,-.256,-1.05),.052,.008,.15,i%2?P[1]:K,BLACK);
  // aiming glass on its arm
  for(const q of [-1,1]){tube([[q*.13,-.235,-.80],[q*.135,-.17,-.80],[q*.128,-.11,-.80]],.006,'#4a4e50',METAL,{n:8});box(mul(null,q*.128,-.045,-.80),.010,.15,.014,'#3b4043',METAL)}box(mul(null,0,-.122,-.80),.262,.009,.014,'#3b4043',METAL);
  for(const q of [-1,1]){ box(mul(null,q*.80,-.62,-.2),.04,.62,1.7,'#1b1d1f');for(let i=0;i<8;i++)box(mul(null,q*.765,-.57,-.95+i*.2),.035,.5,.035,P[1]);const M=frame([q*.60,-.42,-.26],[0,0,q],[q*.94,.34,0]);box(mul(M,0,0,-.075),.84,.28,.15,P2);modules(M,-.41,.41,-.13,.13,P,lamps,{g:.058});
    cable([[q*.63,-.22,-.86],[q*.70,-.30,-.6],[q*.73,-.25,-.3],[q*.75,-.29,.1]],.012);cable([[q*.62,-.25,-.84],[q*.68,-.34,-.55],[q*.71,-.31,-.2],[q*.73,-.34,.15]],.008,'#4c5a1c');
    // twin control levers
    tube([[q*.30,-.62,-.58],[q*.295,-.50,-.56],[q*.285,-.42,-.545]],.015,'#4a4e50',METAL,{n:10,bone:1});cyl(mul(null,q*.298,-.52,-.565,Math.PI/2),.030,.026,.03,K,BLACK,{n:18,bone:1});grip(mul(null,q*.283,-.355,-.540,-.12,0,-q*.08),q,1,'#c8d432') }
  box(mul(null,0,-.88,-.2),1.6,.04,1.9,'#0f1011');box(mul(null,0,-.30,.70),1.7,1.0,.05,P2);box(mul(null,0,.585,-.1),.94,.03,1.0,P2);const O=frame([0,.565,-.32],[1,0,0],[0,0,1]);modules(O,-.24,.24,-.2,.2,P,lamps,{g:.065}); }

// ---- Trace openness and pack ----
function pack(name,occl){ const tr=T,S=.011,o=[-1.0,-.95,-1.35],N=[182,164,192],bits=new Uint8Array(N[0]*N[1]*N[2]),ix=(x,y,z)=>{const a=Math.floor((x-o[0])/S),b=Math.floor((y-o[1])/S),c=Math.floor((z-o[2])/S);return a<0||b<0||c<0||a>=N[0]||b>=N[1]||c>=N[2]?-1:(c*N[1]+b)*N[0]+a};
  for(const t of [...tr,...(occl||[])]){if(t.cls===OUT||t.cls===PRINT)continue;const p=t.p,e=Math.ceil(Math.max(Math.hypot(p[3]-p[0],p[4]-p[1],p[5]-p[2]),Math.hypot(p[6]-p[0],p[7]-p[1],p[8]-p[2]))/S*1.4)+1;for(let i=0;i<=e;i++)for(let j=0;j<=e-i;j++){const u=i/e,v=j/e,w=1-u-v,k=ix(p[0]*w+p[3]*u+p[6]*v,p[1]*w+p[4]*u+p[7]*v,p[2]*w+p[5]*u+p[8]*v);if(k>=0)bits[k]=1}}
  const dirs=[];for(let i=0;i<120;i++){const y=1-2*(i+.5)/120,q=Math.sqrt(1-y*y),a=i*2.39996;dirs.push([Math.cos(a)*q,y,Math.sin(a)*q])}
  const verts=[],map=new Map(),idx=[];const nrm=t=>{const p=t.p,a=[p[3]-p[0],p[4]-p[1],p[5]-p[2]],b=[p[6]-p[0],p[7]-p[1],p[8]-p[2]],n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],m=Math.hypot(...n);return m<1e-12?null:[n[0]/m,n[1]/m,n[2]/m,m]};
  const sm=new Map(),kk=(id,p,i)=>id+'|'+Math.round(p[i]*2e4)+','+Math.round(p[i+1]*2e4)+','+Math.round(p[i+2]*2e4);for(const t of tr){t.n=nrm(t);if(t.sm&&t.n)for(let k=0;k<9;k+=3){const q=kk(t.id,t.p,k);sm.has(q)?sm.get(q).push(t.n):sm.set(q,[t.n])}}
  for(const t of tr){ if(!t.n)continue;const c=lin(t.c);for(let k=0;k<3;k++){let n=t.n;if(t.sm){let x=0,y=0,z=0;for(const q of sm.get(kk(t.id,t.p,k*3)))if(q[0]*n[0]+q[1]*n[1]+q[2]*n[2]>.62){x+=q[0]*q[3];y+=q[1]*q[3];z+=q[2]*q[3]}const m=Math.hypot(x,y,z)||1;n=[x/m,y/m,z/m]}
      const P=t.p.slice(k*3,k*3+3).map(v=>Math.round(clamp(v,-8,8)*4000)),q=n.slice(0,3).map(v=>Math.round(v*127)),uv=t.uv?t.uv[k].map(v=>Math.round(v*255)):null,key=[...P,...q,...c,t.cls,t.bone,Math.round(t.edge*255),uv||''].join();let i=map.get(key);if(i===undefined){i=verts.length;map.set(key,i);verts.push({P,q,c,cls:t.cls,bone:t.bone,edge:Math.round(t.edge*255),uv,n,p:t.p.slice(k*3,k*3+3)})}idx.push(i)} }
  let t0=Date.now();for(const v of verts){ if(v.cls===OUT||v.uv){v.b=v.n;v.ao=1;if(!v.uv)continue}let bx=0,by=0,bz=0,o1=0,w=0;for(const d of dirs){const c=d[0]*v.n[0]+d[1]*v.n[1]+d[2]*v.n[2];if(c<.05)continue;w+=c;let l=.024,hit=0;for(let s=0;s<150;s++){const k=ix(v.p[0]+v.n[0]*.016+d[0]*l,v.p[1]+v.n[1]*.016+d[1]*l,v.p[2]+v.n[2]*.016+d[2]*l);if(k<0)break;if(bits[k]){hit=1;break}l+=.0125}
      if(!hit){o1+=c;bx+=d[0]*c;by+=d[1]*c;bz+=d[2]*c}}const m=Math.hypot(bx,by,bz);v.b=m>1e-5?[bx/m,by/m,bz/m]:v.n;v.ao=Math.pow(o1/(w||1),.7)}
  const n=verts.length,buf=Buffer.alloc(8+n*20+idx.length*(n>65535?4:2));buf.writeUInt32LE(n,0);buf.writeUInt32LE(idx.length,4);verts.forEach((v,i)=>{let a=8+i*20;v.P.forEach(q=>{buf.writeInt16LE(q,a);a+=2});buf.writeUInt8(v.cls,a++);buf.writeUInt8(v.bone,a++);v.q.forEach(q=>buf.writeInt8(q,a++));buf.writeUInt8(v.edge,a++);v.c.forEach(q=>buf.writeUInt8(q,a++));buf.writeUInt8(Math.round(v.ao*255),a++);const e=v.uv?[v.uv[0]-128,v.uv[1]-128,0]:v.b.map(q=>Math.round(q*127));e.forEach(q=>buf.writeInt8(q,a++));buf.writeUInt8(0,a++)});
  let a=8+n*20;for(const i of idx){if(n>65535){buf.writeUInt32LE(i,a);a+=4}else{buf.writeUInt16LE(i,a);a+=2}}console.log(name,'tris',idx.length/3,'verts',n,'KB',(buf.length/1024).toFixed(0),'trace s',((Date.now()-t0)/1000).toFixed(0));return buf.toString('base64') }
const out={};cockpitA();const TA=T;T=[];pilot();const TP=T;T=TA;out.a=pack('player');T=TP;out.p=pack('pilot',TA);T=[];cockpitB();out.b=pack('pursuer');
fs.writeFileSync(ROOT+'/pits.js','// Cockpit interiors, built and light-traced offline by the sheet\'s own generator. Original designs\nwindow.PITS='+JSON.stringify(out)+';if(window.onPits)window.onPits();\n');console.log('file KB',(fs.statSync(ROOT+'/pits.js').size/1024).toFixed(0),'gz',(require('zlib').gzipSync(fs.readFileSync(ROOT+'/pits.js')).length/1024).toFixed(0));

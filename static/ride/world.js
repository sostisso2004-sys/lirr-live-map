"use strict";
// The 3D world along one stretch of track, built in the browser from ride/*.json (made by map/tools/ride.py).
// Units are metres from the stretch's origin: x east, y north, z up.
function makeWorld(data,small){
  const scene=new THREE.Scene(),V=THREE.Vector3,FAR=small?750:1150;
  const U={sun:{value:new V(.4,-.6,.7)},sunC:{value:new THREE.Color()},skyC:{value:new THREE.Color()},gndC:{value:new THREE.Color()},
    top:{value:new THREE.Color()},hor:{value:new THREE.Color()},glow:{value:new THREE.Color()},night:{value:0},far:{value:FAR},headP:{value:new V()},headD:{value:new V(1,0,0)},head:{value:0}};
  const SKY=`uniform vec3 sun,sunC,skyC,gndC,top,hor,glow,headP,headD;uniform float night,far,head;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 show(vec3 c){c=max(c,0.);c=c/(1.+c*.18)*1.12;return vec4(pow(c,vec3(.476)),1.);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 haze(vec3 d){float s=max(dot(normalize(vec3(d.xy,max(d.z,0.)+.0001)),sun),0.);return mix(hor,top,pow(clamp(d.z,0.,1.),.55))+glow*(pow(s,5.)*.35+pow(s,40.)*.4);}
vec3 lit(vec3 c,vec3 n,vec3 p){float d=max(dot(n,sun),0.);vec3 l=mix(gndC,skyC,n.z*.5+.5)+sunC*d;
  if(head>0.){vec3 v=p-headP;float m=length(v),k=dot(v/m,headD);l+=vec3(1.,.93,.78)*head*smoothstep(.86,.985,k)*(.35+.65*max(dot(n,-v/m),0.))*1500./(m*m+1500.);}return c*l;}
vec3 fogged(vec3 c,vec3 p){vec3 v=p-cameraPosition;float m=length(v)/far;return mix(c,haze(v/length(v)*vec3(1.,1.,.0)),1.-exp(-m*m*2.9));}`;
  const VERT=`attribute vec3 color;attribute vec4 aux;varying vec3 vP,vN,vC;varying vec4 vA;varying vec2 vS;
void main(){vec4 p=vec4(position,1.);vec3 n=normal;vC=color;
#ifdef USE_INSTANCING
  p=instanceMatrix*p;n=mat3(instanceMatrix)*n;vS=instanceMatrix[3].xy;
#else
  vS=vec2(0.);
#endif
#ifdef USE_INSTANCING_COLOR
  if(aux.w<7.5&&aux.w>6.5||aux.w>8.5&&aux.w<9.5)vC=color*instanceColor;
#endif
  vA=aux;p=modelMatrix*p;vP=p.xyz;vN=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*p;}`;
  // aux: along the wall in metres, up the wall in metres, a random number for the object, surface kind
  const FRAG=SKY+`varying vec3 vP,vN,vC;varying vec4 vA;varying vec2 vS;
float box(vec2 p,vec2 a,vec2 b,vec2 w){vec2 s=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p));return s.x*s.y;}
void main(){vec3 c=vC,n=normalize(vN),e=vec3(0.);float k=vA.w,id=floor(vA.z*211.+.5),m=length(vP-cameraPosition);
  if(k>.5&&k<1.5){ // house wall: siding and windows
    float near=1.-smoothstep(25.,70.,m);c*=1.-near*.07*step(.86,fract(vA.y*5.));
    vec2 g=vec2(vA.x/3.1,vA.y/2.9),f=fract(g),w=fwidth(g)*.7;float r=hash(floor(g)+id*3.7);
    float show=step(.24,r)*(1.-smoothstep(.25,.7,max(w.x,w.y)))*step(.3,vA.y);
    float fr=box(f,vec2(.27,.27),vec2(.73,.86),w)*show,gl=box(f,vec2(.32,.32),vec2(.68,.81),w)*show;gl*=1.-near*(box(f,vec2(.0,.55),vec2(1.,.58),w*.5));
    c=mix(c,vec3(.93),fr*.8);float on=step(.62,hash(floor(g)*3.+id*9.1+5.));vec3 pane=mix(vec3(.16,.21,.25),haze(reflect(normalize(vP-cameraPosition),n))*.55,.45);
    c=mix(c,pane,gl);e+=gl*night*on*vec3(1.,.72,.38)*.95;c*=mix(1.,.0,gl*night*on);
  }else if(k>1.5&&k<2.5){ // larger building: bands of windows
    vec2 g=vec2(vA.x/3.4,vA.y/3.5),f=fract(g),w=fwidth(g)*.7;float fade=1.-smoothstep(.3,.8,max(w.x,w.y)),shop=step(vA.y,3.5);
    float gl=mix(box(f,vec2(.18,.3),vec2(.82,.8),w),box(f,vec2(.06,.12),vec2(.94,.78),w),shop)*fade*step(.12,hash(floor(g)+id*1.9));
    float on=step(mix(.66,.35,shop),hash(floor(g)*3.+id*5.3+7.));vec3 pane=mix(vec3(.13,.18,.22),haze(reflect(normalize(vP-cameraPosition),n))*.7,.5);
    c=mix(c,pane,gl);e+=gl*night*on*mix(vec3(.95,.85,.62),vec3(1.,.8,.5),shop)*.85;c*=mix(1.,.0,gl*night*on);
  }else if(k>2.5&&k<3.5){ // ballast
    float q=noise(vP.xy*9.)*.6+noise(vP.xy*2.3)*.4;c*=mix(1.,.72+.56*q,1.-smoothstep(20.,120.,m));
  }else if(k>3.5&&k<4.5){ // ties
    float w=fwidth(vA.x/.6),f=fract(vA.x/.6),t=smoothstep(.12-w,.12+w,f)*(1.-smoothstep(.54-w,.54+w,f));t=mix(t,.42,smoothstep(.25,.6,w));
    vec3 tie=vec3(.13,.105,.085)*(.8+.4*hash(floor(vec2(vA.x/.6,1.))));if(abs(vA.y)>1.3)t=0.;c=mix(c*(.75+.5*noise(vP.xy*9.)),tie,t);
  }else if(k>4.5&&k<5.5){e=c*mix(.25,1.6,night);c*=.6; // lamps and signs that glow
  }else if(k>5.5&&k<6.5){ // concrete wall with bays
    float w=fwidth(vA.x/8.),f=fract(vA.x/8.),b=smoothstep(.07-w,.07+w,f)*(1.-smoothstep(.93-w,.93+w,f))*smoothstep(.9,1.05,vA.y)*step(.6,vA.z);
    c*=1.-.16*b;c*=.9+.2*noise(vec2(vA.x*.8,vA.y*2.));c*=mix(1.,.72,smoothstep(0.,4.,vA.y)*.4);
  }else if(k>6.5&&k<7.5){ // leaves
    float q=noise(vP.xz*2.6+vP.y*1.7)*.6+noise(vP.yz*6.+vP.x)*.4;c*=mix(1.,.62+.7*q,1.-smoothstep(60.,260.,m));c*=.72+.42*smoothstep(-.6,.8,vN.z);
  }else if(k>7.5&&k<8.5){ // shingles
    c*=mix(1.,.86+.28*noise(vec2(vA.x*1.5,vA.y*7.)),1.-smoothstep(25.,110.,m));
  }else if(k>8.5&&k<9.5){ // train glass: instance colour is not used, lit from inside at night
    vec3 r=haze(reflect(normalize(vP-cameraPosition),n));c=mix(vec3(.05,.07,.09),r,.35);e=vec3(1.,.93,.78)*night*.9*step(.5,vA.z);
  }else if(k>9.5){ // brushed steel
    vec3 r=haze(reflect(normalize(vP-cameraPosition),n));c=mix(c,r*.9+.08,.2);c*=.93+.1*step(.5,fract(vA.y*9.))*(1.-smoothstep(10.,45.,m));}
  gl_FragColor=show(fogged(lit(c,n,vP)+e,vP));}`;
  const mat=new THREE.ShaderMaterial({uniforms:U,vertexShader:VERT,fragmentShader:FRAG,side:THREE.DoubleSide,extensions:{derivatives:true}});
  const groundMat=(t,l)=>new THREE.ShaderMaterial({uniforms:{...U,map:{value:t},lampMap:{value:l}},extensions:{derivatives:true},vertexShader:`varying vec3 vP,vN;varying vec2 q;void main(){q=uv;vN=normal;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:SKY+`uniform sampler2D map,lampMap;varying vec3 vP,vN;varying vec2 q;void main(){vec3 c=texture2D(map,q).rgb;c=c*c;vec3 g=texture2D(lampMap,q).rgb;float m=length(vP-cameraPosition),f=1.-smoothstep(40.,260.,m);
c*=mix(1.,.8+.25*noise(vP.xy*1.7)+.15*noise(vP.xy*.22),.35+.65*f);gl_FragColor=show(fogged(lit(c,normalize(vN),vP)+c*g*g*night*vec3(1.6,1.15,.62),vP));}`});
  // sky
  const sky=new THREE.Mesh(new THREE.SphereGeometry(3000,32,20),new THREE.ShaderMaterial({uniforms:U,side:THREE.BackSide,depthWrite:false,vertexShader:"varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:SKY+`varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=haze(v);float s=dot(v,sun);c+=(1.-night)*vec3(1.,.95,.85)*smoothstep(.9993,.9997,s)*2.;
if(v.z>.02){vec2 p=v.xy/(v.z+.12);float a=0.,w=.5;vec2 r=p*1.1;for(int i=0;i<4;i++){a+=noise(r)*w;r=r*2.1+3.7;w*=.5;}float k=smoothstep(.5,.82,a)*smoothstep(.02,.25,v.z);c=mix(c,mix(hor,vec3(1.),.6)*(1.-night*.9)+night*vec3(.05,.06,.09),k*.7);
vec2 g=floor(p*90.);c+=night*(1.-k)*step(.9965,hash(g))*smoothstep(.45,.1,length(fract(p*90.)-.5))*hash(g+3.)*.9;}
gl_FragColor=show(c);}`}));
  sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);

  // ---------- geometry helpers
  class Mesh{ // collects triangles
    constructor(){this.p=[];this.n=[];this.c=[];this.a=[]}
    v(x,y,z,n,c,u,w,s,k){this.p.push(x,y,z);this.n.push(n[0],n[1],n[2]);this.c.push(c[0],c[1],c[2]);this.a.push(u,w,s,k)}
    quad(A,B,C,D,c,uv,s,k,n){ // A B C D around, uv per corner
      if(!n){const e=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],f=[D[0]-A[0],D[1]-A[1],D[2]-A[2]];n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const m=Math.hypot(...n)||1;n=n.map(v=>v/m)}
      uv=uv||[0,0,1,0,1,1,0,1];const q=[A,B,C,D];for(const i of[0,1,2,0,2,3])this.v(...q[i],n,c,uv[i*2],uv[i*2+1],s,k)}
    tri(A,B,C,c,uv,s,k,n){if(!n){const e=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],f=[C[0]-A[0],C[1]-A[1],C[2]-A[2]];n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const m=Math.hypot(...n)||1;n=n.map(v=>v/m)}
      [A,B,C].forEach((q,i)=>this.v(...q,n,c,uv[i*2],uv[i*2+1],s,k))}
    box(x0,y0,z0,x1,y1,z1,c,s=0,k=0){const P=(x,y,z)=>[x,y,z],L=x1-x0,W=y1-y0,h=z1-z0;
      this.quad(P(x0,y0,z0),P(x1,y0,z0),P(x1,y0,z1),P(x0,y0,z1),c,[0,0,L,0,L,h,0,h],s,k);this.quad(P(x1,y1,z0),P(x0,y1,z0),P(x0,y1,z1),P(x1,y1,z1),c,[0,0,L,0,L,h,0,h],s,k);
      this.quad(P(x1,y0,z0),P(x1,y1,z0),P(x1,y1,z1),P(x1,y0,z1),c,[0,0,W,0,W,h,0,h],s,k);this.quad(P(x0,y1,z0),P(x0,y0,z0),P(x0,y0,z1),P(x0,y1,z1),c,[0,0,W,0,W,h,0,h],s,k);
      this.quad(P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1),c,[0,0,L,0,L,W,0,W],s,k===1||k===2?0:k)}
    geo(){const g=new THREE.BufferGeometry(),A=(k,a,n)=>g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(a),n));A("position",this.p,3);A("normal",this.n,3);A("color",this.c,3);A("aux",this.a,4);return g}
  }
  const rgb=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255].map(v=>v**2.1)};
  const pick=(a,r)=>a[Math.floor(r*a.length)%a.length],rand=(x,y)=>{const s=Math.sin(x*12.9898+y*78.233)*43758.5453;return s-Math.floor(s)};
  const SIDING=["#e9e6df","#f2f0ea","#d9d3c4","#c9d2d6","#b9c4c9","#a7b3ad","#ddd0b4","#a65a48","#8f4a3c","#b98d6b","#f5f3ee","#cfd8cf","#93a3b1"].map(rgb),ROOF=["#4b4a4c","#5a5553","#3f4348","#6b5a4e","#59463d","#6d6a66"].map(rgb),
    BRICK=["#9c5a48","#b98a6a","#cbbfae","#d8d4cb","#a8a49d","#8c4c3f","#c2b7a5"].map(rgb),FLAT=["#a9a7a2","#8f8e8b","#c4c2bc"].map(rgb),CONC=rgb("#b9b6ae"),GRASS=rgb("#8fa06f"),BALL=rgb("#8f887f"),STEEL=rgb("#c9c6c2"),COVER=rgb("#e5dcc2"),DARK=rgb("#3a3d40");
  const path=f=>{const o=[];let x=0,y=0;for(let i=0;i<f.length;i+=2){x+=f[i];y+=f[i+1];o.push([x/10,y/10])}return o};

  // ---------- the line
  const track=p=>{const s=[0];for(let i=1;i<p.length;i++)s.push(s[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return{p,s,len:s[s.length-1]}};
  const eb=track(path(data.eb)),wb=track(path(data.wb));
  const at=(t,d)=>{d=Math.max(0,Math.min(t.len,d));let lo=0,hi=t.s.length-1;while(hi-lo>1){const m=lo+hi>>1;t.s[m]<=d?lo=m:hi=m}const u=(d-t.s[lo])/(t.s[hi]-t.s[lo]||1),a=t.p[lo],b=t.p[hi],m=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return{x:a[0]+(b[0]-a[0])*u,y:a[1]+(b[1]-a[1])*u,dx:(b[0]-a[0])/m,dy:(b[1]-a[1])/m}};
  const nearest=(t,x,y)=>{let bd=1e18,s=0;for(let i=1;i<t.p.length;i++){const a=t.p[i-1],b=t.p[i];if(Math.abs(a[0]-x)>200)continue;const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy||1e-9,u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l)),d=(x-a[0]-u*dx)**2+(y-a[1]-u*dy)**2;if(d<bd){bd=d;s=t.s[i-1]+u*Math.sqrt(l)}}return{d:Math.sqrt(bd),s}};
  const lerp=(a,s)=>{const i=Math.max(0,Math.min(a.length-2,Math.floor(s/data.step))),u=Math.max(0,Math.min(1,s/data.step-i));return a[i]*(1-u)+a[i+1]*u};
  const railZ=s=>lerp(data.top,s)/10,sideZ=s=>lerp(data.side,s)/10,B0=data.bed.map(b=>b[0]),B1=data.bed.map(b=>b[1]);
  const heights=(t)=>t.p.map(q=>railZ(nearest(eb,q[0],q[1]).s));eb.z=eb.s.map(railZ);wb.z=heights(wb);
  const zOn=(t,d)=>{d=Math.max(0,Math.min(t.len,d));let lo=0,hi=t.s.length-1;while(hi-lo>1){const m=lo+hi>>1;t.s[m]<=d?lo=m:hi=m}return t.z[lo]+(t.z[hi]-t.z[lo])*(d-t.s[lo])/(t.s[hi]-t.s[lo]||1)};
  const tiles=new Map(data.tiles.map(t=>[t.i+","+t.j,t]));
  const groundAt=(x,y)=>{const t=tiles.get(Math.floor(x/data.tile)+","+Math.floor(y/data.tile));if(!t)return 5;const u=(x/data.tile-t.i)*16,v=(y/data.tile-t.j)*16,i=Math.min(15,Math.floor(u)),j=Math.min(15,Math.floor(v)),f=u-i,g=v-j,e=(a,b)=>t.e[b*17+a];
    return((e(i,j)*(1-f)+e(i+1,j)*f)*(1-g)+(e(i,j+1)*(1-f)+e(i+1,j+1)*f)*g)/10};

  // Everything that follows the track is cut into pieces along x so the far ones can be hidden
  const PIECE=400,pieces=new Map();const piece=x=>{const k=Math.floor(x/PIECE);if(!pieces.has(k))pieces.set(k,new Mesh());return pieces.get(k)};
  { // embankments, walls and bridges
    const cut=new Set();for(let s=0;s<eb.len;s+=data.step)cut.add(s);for(const[a,b]of data.bridges){cut.add(a);cut.add(b)}
    const S=[...cut].filter(s=>s<=eb.len).sort((a,b)=>a-b);
    const type=s=>{for(const[a,b]of data.bridges)if(s>a&&s<b)return b-a<62?2:1;return data.up[Math.min(data.up.length-1,Math.round(s/data.step))]?0:1};
    const X=s=>{const c=at(eb,s),nx=-c.dy,ny=c.dx,z=railZ(s)-.22,l=lerp(B0,s)/10,r=lerp(B1,s)/10,P=(o,h)=>[c.x+nx*o,c.y+ny*o,h];return{c,z,l,r,P,g:sideZ(s)-1.6}};
    let last=null;
    for(let i=1;i<S.length;i++){
      const a=X(S[i-1]),b=X(S[i]),L=S[i]-S[i-1];if(L<.05)continue;const k=type((S[i]+S[i-1])/2),M=piece(a.c.x),u0=S[i-1],u1=S[i];
      M.quad(a.P(a.l,a.z),b.P(b.l,b.z),b.P(b.r,b.z),a.P(a.r,a.z),BALL,null,0,3,[0,0,1]);
      for(const[e,sg]of[["l",-1],["r",1]]){
        const ao=a[e],bo=b[e],w=.35*sg;
        if(k===0){const ra=(a.z-a.g)*1.5*sg,rb=(b.z-b.g)*1.5*sg;const n=[a.P(ao,0)[0]-a.P(0,0)[0],a.P(ao,0)[1]-a.P(0,0)[1]],m=Math.hypot(...n)||1;
          M.quad(a.P(ao,a.z),b.P(bo,b.z),b.P(bo+rb,b.g),a.P(ao+ra,a.g),GRASS,null,0,3,[n[0]/m*.55,n[1]/m*.55,.83])}
        else{const n=[a.P(sg,0)[0]-a.P(0,0)[0],a.P(sg,0)[1]-a.P(0,0)[1],0],hi=.75;
          const za=k===2?a.z-1.1:a.g,zb=k===2?b.z-1.1:b.g;
          M.quad(a.P(ao+w,za),b.P(bo+w,zb),b.P(bo+w,b.z+hi),a.P(ao+w,a.z+hi),k===2?rgb("#5f6f66"):CONC,[u0,a.z+hi-za,u1,b.z+hi-zb,u1,0,u0,0],1,k===2?0:6,n);
          M.quad(a.P(ao,a.z),b.P(bo,b.z),b.P(bo,b.z+hi),a.P(ao,a.z+hi),CONC,null,0,0,n.map(v=>-v));M.quad(a.P(ao,a.z+hi),b.P(bo,b.z+hi),b.P(bo+w,b.z+hi),a.P(ao+w,a.z+hi),CONC,null,0,0,[0,0,1])}
      }
      if(k===2)M.quad(a.P(a.l-.35,a.z-1.1),b.P(b.l-.35,b.z-1.1),b.P(b.r+.35,b.z-1.1),a.P(a.r+.35,a.z-1.1),DARK,null,0,0,[0,0,-1]);
      if(last!==null&&(k===2)!==(last===2))M.quad(a.P(a.l-.35,a.g),a.P(a.r+.35,a.g),a.P(a.r+.35,a.z),a.P(a.l-.35,a.z),CONC,null,0,6);
      last=k;
    }
  }
  for(const f of data.tracks){ // ties, rails and the third rail with its cover board
    const t=track(path(f));t.z=heights(t);
    for(let i=1;i<t.p.length;i++){
      const a=t.p[i-1],b=t.p[i],m=t.s[i]-t.s[i-1]||1,n0=[-(b[1]-a[1])/m,(b[0]-a[0])/m],pn=t.p[i+1]||b,m1=Math.hypot(pn[0]-a[0],pn[1]-a[1])||1,n1=[-(pn[1]-a[1])/m1,(pn[0]-a[0])/m1],pa=t.p[i-2]||a,m2=Math.hypot(b[0]-pa[0],b[1]-pa[1])||1,n2=[-(b[1]-pa[1])/m2,(b[0]-pa[0])/m2];
      const za=t.z[i-1],zb=t.z[i],A=(o,h)=>[a[0]+n2[0]*o,a[1]+n2[1]*o,za+h],B=(o,h)=>[b[0]+n1[0]*o,b[1]+n1[1]*o,zb+h],M=piece(a[0]),u=t.s[i-1],v=t.s[i];
      M.quad(A(-1.5,-.17),B(-1.5,-.17),B(1.5,-.17),A(1.5,-.17),BALL,[u,-1.5,v,-1.5,v,1.5,u,1.5],0,4,[0,0,1]);
      const bar=(o,w,z0,z1,c,k)=>{M.quad(A(o-w,z1),B(o-w,z1),B(o+w,z1),A(o+w,z1),c,null,0,k,[0,0,1]);for(const s of[-1,1])M.quad(A(o+s*w,z0),B(o+s*w,z0),B(o+s*w,z1),A(o+s*w,z1),c.map(q=>q*.45),null,0,0,[n0[0]*s,n0[1]*s,0])};
      bar(-.7525,.037,-.17,0,STEEL,10);bar(.7525,.037,-.17,0,STEEL,10);
      if(Math.floor(u/330)!==Math.floor((u+14)/330))continue;
      bar(-1.5,.05,-.1,.09,STEEL.map(q=>q*.5),0);bar(-1.5,.13,.2,.24,COVER,0);
    }
  }
  // ---------- stations
  const signs=[],lamps=[];
  const sign=(name)=>{const c=document.createElement("canvas");c.width=512;c.height=80;const g=c.getContext("2d");g.fillStyle="#123a78";g.fillRect(0,0,512,80);g.fillStyle="#fff";g.font="600 50px Archivo,Arial,sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(name,256,43,490);const t=new THREE.CanvasTexture(c);t.anisotropy=8;
    return new THREE.ShaderMaterial({uniforms:{...U,map:{value:t}},side:THREE.DoubleSide,vertexShader:"varying vec2 q;varying vec3 vP;void main(){q=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",fragmentShader:SKY+"uniform sampler2D map;varying vec2 q;varying vec3 vP;void main(){vec3 c=texture2D(map,gl_FrontFacing?q:vec2(1.-q.x,q.y)).rgb;gl_FragColor=show(fogged(c*c*mix(.95,1.1,night),vP));}"})};
  const centers=[],signMat={};
  for(const[name,...f]of data.plats){
    const ring=path(f),sh=new THREE.Shape(ring.map(q=>new THREE.Vector2(q[0],q[1])));let lo=1e9,hi=-1e9;for(const q of ring){const s=nearest(eb,q[0],q[1]).s;lo=Math.min(lo,s);hi=Math.max(hi,s)}
    const mid=(lo+hi)/2,H=s=>railZ(s)+1.17,M=piece(at(eb,mid).x),TOP=rgb("#c7c3ba"),YEL=rgb("#f0c419");
    const cross=s=>{const c=at(eb,s),nx=-c.dy,ny=c.dx,o=[];for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],p=(a[0]-c.x)*c.dx+(a[1]-c.y)*c.dy,q=(b[0]-c.x)*c.dx+(b[1]-c.y)*c.dy;if(p*q<=0&&p!==q){const u=p/(p-q);o.push((a[0]+(b[0]-a[0])*u-c.x)*nx+(a[1]+(b[1]-a[1])*u-c.y)*ny)}}return o.length>1?{c,nx,ny,a:Math.min(...o),b:Math.max(...o),P:(w,z)=>[c.x+nx*w,c.y+ny*w,z]}:null};
    if(nearest(eb,...ring[0]).d<16)centers.push({name,x:at(eb,mid).x,y:at(eb,mid).y,lo,hi});
    let prev=null;const zs=[];for(let s=lo+.3;s<=hi-.2;s+=5)zs.push(s);zs.push(hi-.3);
    for(const s of zs){const q=cross(s);if(!q||q.b-q.a<1){prev=null;continue}q.h=H(s);
      if(prev){const p=prev,up=[0,0,1];
        M.quad(p.P(p.a,p.h),q.P(q.a,q.h),q.P(q.b,q.h),p.P(p.b,p.h),TOP,null,0,3,up);
        for(const[e,sg]of[["a",-1],["b",1]]){M.quad(p.P(p[e],p.h-.35),q.P(q[e],q.h-.35),q.P(q[e],q.h),p.P(p[e],p.h),TOP,null,0,0,[p.nx*sg,p.ny*sg,0]);M.quad(p.P(p[e]-sg*.35,p.h-1.5),q.P(q[e]-sg*.35,q.h-1.5),q.P(q[e]-sg*.35,q.h-.35),p.P(p[e]-sg*.35,p.h-.35),DARK,null,0,0,[p.nx*sg,p.ny*sg,0]);
          M.quad(p.P(p[e]-sg*.08,p.h+.012),q.P(q[e]-sg*.08,q.h+.012),q.P(q[e]-sg*.68,q.h+.012),p.P(p[e]-sg*.68,p.h+.012),YEL,null,0,0,up)}
        const u=(s-lo)/(hi-lo);if(u>.22&&u<.8){const w=q=>Math.min((q.b-q.a)/2-.15,3.4),m=q=>(q.a+q.b)/2,c=rgb("#dfe3e2"),z=3.55; // canopy
          M.quad(p.P(m(p)-w(p),p.h+z+.25),q.P(m(q)-w(q),q.h+z+.25),q.P(m(q)+w(q),q.h+z+.25),p.P(m(p)+w(p),p.h+z+.25),rgb("#7d868a"),null,0,0,up);M.quad(p.P(m(p)-w(p),p.h+z),q.P(m(q)-w(q),q.h+z),q.P(m(q)+w(q),q.h+z),p.P(m(p)+w(p),p.h+z),c,null,0,0,[0,0,-1]);
          for(const sg of[-1,1])M.quad(p.P(m(p)+sg*w(p),p.h+z),q.P(m(q)+sg*w(q),q.h+z),q.P(m(q)+sg*w(q),q.h+z+.25),p.P(m(p)+sg*w(p),p.h+z+.25),rgb("#2d5b8f"),null,0,0,[p.nx*sg,p.ny*sg,0]);
          M.quad(p.P(m(p)-.12,p.h+z-.03),q.P(m(q)-.12,q.h+z-.03),q.P(m(q)+.12,q.h+z-.03),p.P(m(p)+.12,p.h+z-.03),[1,.95,.82],null,0,5,[0,0,-1])}
      }prev=q}
    for(let s=lo+9;s<hi-6;s+=9){const q=cross(s);if(!q||q.b-q.a<1.6)continue;const h=H(s),m=(q.a+q.b)/2,p=q.P(m,h),u=(s-lo)/(hi-lo),i=Math.round((s-lo)/9),cv=u>.22&&u<.8;
      if(cv)M.box(p[0]-.13,p[1]-.13,h,p[0]+.13,p[1]+.13,h+3.6,rgb("#5d6b70"));else if(i%2){M.box(p[0]-.07,p[1]-.07,h,p[0]+.07,p[1]+.07,h+4.6,rgb("#4a5458"));M.box(p[0]-.45,p[1]-.2,h+4.55,p[0]+.45,p[1]+.2,h+4.72,[1,.92,.74],0,5);lamps.push([p[0],p[1],h+4.5])}
      if(i%4===1){const sm=signMat[name]??=sign(name);for(const f of[-1,1]){const x=p[0]+q.nx*f*.17,y=p[1]+q.ny*f*.17,g=new THREE.Mesh(new THREE.PlaneGeometry(3.6,.56),sm);g.position.set(x,y,h+2.75);g.up.set(0,0,1);g.lookAt(x+q.nx*f,y+q.ny*f,h+2.75);signs.push(g);scene.add(g)}}}
  }
  const line=[...pieces].map(([k,m])=>{const g=new THREE.Mesh(m.geo(),mat);g.userData.x=(k+.5)*PIECE;scene.add(g);return g});

  // ---------- trees: one shape near, a simpler one far
  function treeGeo(fine){
    const M=new Mesh(),blob=(x,y,z,r,h,d)=>{const g=new THREE.IcosahedronGeometry(1,d),p=g.attributes.position;for(let i=0;i<p.count;i++){const a=p.getX(i),b=p.getY(i),c=p.getZ(i),j=.84+.3*rand(Math.round(a*9)+x*7,Math.round(b*9)+Math.round(c*9)*3.1);M.v(x+a*r*j,y+b*r*j,z+c*h*j,[a,b,c*.9],[1,1,1],0,0,0,7)}};
    if(fine){blob(0,0,6.1,2.7,2.7,2);blob(1.3,.7,5,1.9,1.8,1);blob(-1.2,-.9,5.2,2,1.9,1)}else blob(0,0,5.7,3,3.2,1);
    M.box(-.16,-.16,-.6,.16,.16,4.4,rgb("#6b5a4a"));return M.geo()}
  const TREE=[treeGeo(true),treeGeo(false)],LEAF=["#6f8f4a","#7d9a52","#5f8348","#86a05a","#577a47","#8fa35c","#4e6f45"].map(rgb);

  // ---------- one ground tile with its houses
  const GR=["#a9b98a","#8fae6d","#b9a68a","#aeb594","#a3a096","#6f93a6","#7f9a62","#848586"],res=small?512:1024;
  // stalls inside a mapped car park, lined up with its longest side
  const PAINT=["#e8e8e6","#d5d7d9","#8b9094","#3c4043","#26292c","#7c2b2a","#2f4f7d","#5c6f63","#b9aa8e"].map(rgb);
  function stalls(f){
    const q=path(f.slice(1)),n=q.length;let L=0,a=0,X0=1e9,Y0=1e9,X1=-1e9,Y1=-1e9;for(let i=0;i<n;i++){const c=q[i],d=q[(i+1)%n],l=Math.hypot(d[0]-c[0],d[1]-c[1]);if(l>L){L=l;a=Math.atan2(d[1]-c[1],d[0]-c[0])}}
    const ca=Math.cos(a),sa=Math.sin(a),w=q.map(c=>[c[0]*ca+c[1]*sa,c[1]*ca-c[0]*sa]);for(const[x,y]of w){X0=Math.min(X0,x);X1=Math.max(X1,x);Y0=Math.min(Y0,y);Y1=Math.max(Y1,y)}
    const inside=(x,y)=>{let k=false;for(let i=0,j=n-1;i<n;j=i++){const[c,d]=w[i],[e,g]=w[j];if((d>y)!==(g>y)&&x<(e-c)*(y-d)/(g-d)+c)k=!k}return k},o=[];
    for(let y=Y0+3,row=0;y<Y1-2&&o.length<220;y+=row++%2?11.2:5.3)for(let x=X0+2;x<X1-2&&o.length<220;x+=2.75)if(inside(x-1.2,y-2.3)&&inside(x+1.2,y+2.3)&&inside(x-1.2,y+2.3)&&inside(x+1.2,y-2.3))o.push([x*ca-y*sa,y*ca+x*sa]);
    return{a,o}}
  function paint(t){
    const c=document.createElement("canvas");c.width=c.height=res;const g=c.getContext("2d"),k=res/data.tile/10;g.setTransform(k,0,0,-k,0,res);g.fillStyle="#a7b68b";g.fillRect(-200,-200,4400,4400);g.lineJoin=g.lineCap="round";
    const trace=(f,i)=>{let x=0,y=0;g.beginPath();for(let n=0;i<f.length;i+=2,n++){x+=f[i];y+=f[i+1];n?g.lineTo(x,y):g.moveTo(x,y)}};
    for(const f of t.g){trace(f,1);g.closePath();g.fillStyle=GR[f[0]];g.fill();if(f[0]===1){g.lineWidth=3;g.strokeStyle="#ffffff66";g.stroke()}}
    const road=(w,col,a,only)=>{for(const f of t.r)if(only(f[1])){trace(f,2);g.lineWidth=w(f[0]);g.strokeStyle=col;g.setLineDash(a);g.stroke()}g.setLineDash([])};
    road(w=>w+44,"#a3ad8a",[],k=>k===1||k===2);road(w=>w+34,"#c5c2b8",[],k=>k===1||k===2);road(w=>w,"#bdb9ae",[],k=>k===3);road(w=>w,"#8e8e8d",[],k=>k===0);road(w=>w,"#777a7d",[],k=>k===1);road(w=>w,"#6b6e72",[],k=>k===2);
    road(()=>1.6,"#d9b93b",[],k=>k===2);road(()=>1.1,"#c9c9c4",[30,40],k=>k===1);
    g.strokeStyle="#dcdcd6";g.lineWidth=1.3;for(const f of t.g)if(f[0]===7){const{a,o}=stalls(f);for(const[x,y]of o){g.save();g.translate(x*10,y*10);g.rotate(a);g.beginPath();g.moveTo(-13.7,-25);g.lineTo(-13.7,25);g.moveTo(13.7,-25);g.lineTo(13.7,25);g.stroke();g.restore()}}
    // soft contact shadows under houses and trees
    g.fillStyle="#20281a55";const shade=(dx,dy,grow)=>{for(const b of t.b){if(b[1]===2){trace(b,2);g.closePath();g.save();g.translate(dx,dy);g.fill();g.restore()}else for(let i=3;i<b.length;i+=4){g.save();g.translate(b[i]+dx,b[i+1]+dy);g.rotate(b[2]/1000);g.fillRect(-b[i+2]/2-grow,-b[i+3]/2-grow,b[i+2]+2*grow,b[i+3]+2*grow);g.restore()}}};
    shade(0,0,9);shade(-22,26,4);g.fillStyle="#20281a44";for(let i=0;i<t.t.length;i+=3){g.beginPath();g.arc(t.t[i]-9,t.t[i+1]+11,2.7*t.t[i+2],0,7);g.fill()}
    g.fillStyle="#58b4cf";for(let i=0;i<t.p.length;i+=3){g.beginPath();g.ellipse(t.p[i],t.p[i+1],t.p[i+2]*1.15,t.p[i+2]*.75,.6,0,7);g.fill();g.lineWidth=5;g.strokeStyle="#dedbd2";g.stroke()}
    const x=new THREE.CanvasTexture(c);x.anisotropy=8;return x;
  }
  function buildTile(t){const t0=performance.now();
    const G=new THREE.Group(),S=data.tile;G.position.set(t.i*S,t.j*S,0);
    const g=new THREE.PlaneGeometry(S,S,16,16);g.translate(S/2,S/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,t.e[Math.round(p.getY(i)/25)*17+Math.round(p.getX(i)/25)]/10);g.computeVertexNormals();
    const lit=[];for(const f of t.r)if(f[1]===1||f[1]===2){let x=0,y=0,run=17;const pts=[];for(let i=2;i<f.length;i+=2){x+=f[i];y+=f[i+1];pts.push([x/10,y/10])}
      for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;while(run<L){const u=run/L,o=f[0]/20+1,x=a[0]+(b[0]-a[0])*u-(b[1]-a[1])/L*o,y=a[1]+(b[1]-a[1])*u+(b[0]-a[0])/L*o;if(x>0&&y>0&&x<S&&y<S)lit.push(x,y,groundAt(x+t.i*S,y+t.j*S)+7.4);run+=52}run-=L}}
    const lc=document.createElement("canvas");lc.width=lc.height=128;const lg=lc.getContext("2d");lg.fillStyle="#000";lg.fillRect(0,0,128,128);lg.globalCompositeOperation="lighter";
    for(let i=0;i<lit.length;i+=3){const x=lit[i]*128/S,y=128-lit[i+1]*128/S,q=lg.createRadialGradient(x,y,0,x,y,7);q.addColorStop(0,"#fff");q.addColorStop(.35,"#999");q.addColorStop(1,"#000");lg.fillStyle=q;lg.fillRect(x-7,y-7,14,14)}
    const tex=paint(t),lamp=new THREE.CanvasTexture(lc);t.lamp=lamp;G.add(new THREE.Mesh(g,groundMat(tex,lamp)));
    const M=new Mesh();
    for(const b of t.b){
      const h=b[0]/10,x0=b[b[1]===2?2:3]/10,y0=b[b[1]===2?3:4]/10,r=rand(x0+t.i*3.1,y0+t.j*7.7),z=groundAt(Math.min(S-.01,Math.max(0,x0))+t.i*S,Math.min(S-.01,Math.max(0,y0))+t.j*S);
      if(b[1]===2){
        const q=path(b.slice(2)),big=h>8||q.length>4,col=pick(big?BRICK:SIDING,r),k=big?2:1;
        for(let i=0;i<q.length;i++){const a=q[i],c=q[(i+1)%q.length],L=Math.hypot(c[0]-a[0],c[1]-a[1]);if(L<.1)continue;M.quad([...a,z-1],[...c,z-1],[...c,z+h],[...a,z+h],col,[0,-1,L,-1,L,h,0,h],r,k)}
        const v=q.map(a=>new THREE.Vector2(a[0],a[1]));for(const f of THREE.ShapeUtils.triangulateShape(v,[]))M.tri([...q[f[0]],z+h-.3],[...q[f[1]],z+h-.3],[...q[f[2]],z+h-.3],pick(FLAT,r*7%1),[0,0,0,0,0,0],r,3,[0,0,1]);
        continue;
      }
      const an=b[2]/1000,ca=Math.cos(an),sa=Math.sin(an),home=b[1]===1,col=pick(home?SIDING:BRICK,r),roof=pick(ROOF,r*13%1);
      for(let i=3,n=0;i<b.length;i+=4,n++){
        let cx=b[i]/10,cy=b[i+1]/10,w=b[i+2]/10,d=b[i+3]/10,ax=ca,ay=sa;if(d>w){[w,d]=[d,w];ax=-sa;ay=ca}
        const area=w*d,pitched=home&&h<11.5&&d<13&&area>16,H=n?Math.max(2.6,h*.72):h,rise=pitched?Math.min(H*.42,d*.36):0,e=Math.max(2.4,H-rise*.75),k=home&&h<11?1:2,o=pitched?.35:0;
        const P=(u,v,q)=>[cx+ax*u-ay*v,cy+ay*u+ax*v,q],X=w/2,Y=d/2,top=e+rise;
        const wall=(a,c,L)=>M.quad([a[0],a[1],z-1],[c[0],c[1],z-1],[c[0],c[1],z+e],[a[0],a[1],z+e],col,[0,-1,L,-1,L,e,0,e],r+n,k);
        wall(P(-X,-Y),P(X,-Y),w);wall(P(X,-Y),P(X,Y),d);wall(P(X,Y),P(-X,Y),w);wall(P(-X,Y),P(-X,-Y),d);
        if(pitched){
          const hip=r*29%1<.3&&w>d*1.15?d*.45:0,zz=z+e-o*rise/Y,R=X-hip+(hip?0:o),sl=Math.hypot(Y,rise);
          M.quad(P(-X-o,-Y-o,zz),P(X+o,-Y-o,zz),P(R,0,z+top),P(-R,0,z+top),roof,[0,0,w,0,w,sl,0,sl],r,8);M.quad(P(X+o,Y+o,zz),P(-X-o,Y+o,zz),P(-R,0,z+top),P(R,0,z+top),roof,[0,0,w,0,w,sl,0,sl],r,8);
          for(const s of[1,-1]){if(hip)M.tri(P(s*(X+o),-s*(Y+o),zz),P(s*(X+o),s*(Y+o),zz),P(s*R,0,z+top),roof,[0,0,d,0,d/2,sl],r,8);
            else M.tri(P(s*X,-s*Y,z+e),P(s*X,s*Y,z+e),P(s*X,0,z+top),col,[0,0,0,0,0,0],r,0)}
          if(!n&&r*41%1<.5){const q=P(X*.35,Y*.3,0);M.box(q[0]-.4,q[1]-.4,z+e,q[0]+.4,q[1]+.4,z+top+.7,rgb("#8a5546"))}
        }else M.quad(P(-X,-Y,z+e),P(X,-Y,z+e),P(X,Y,z+e),P(-X,Y,z+e),pick(FLAT,r*7%1),null,r,3,[0,0,1]);
      }
    }
    for(const f of t.g)if(f[0]===7){const{a,o}=stalls(f),ca=Math.cos(a+Math.PI/2),sa=Math.sin(a+Math.PI/2);
      for(const[x,y]of o){if(x<0||y<0||x>=S||y>=S)continue;const r=rand(x*2.3,y*5.1);if(r>.52)continue;const z=groundAt(x+t.i*S,y+t.j*S),c=pick(PAINT,r*31%1),P=(u,v,h)=>[x+ca*u-sa*v,y+sa*u+ca*v,z+h];
        const slab=(x0,x1,y,h0,h1,in1,col,k)=>{const b=[P(x0,-y,h0),P(x1,-y,h0),P(x1,y,h0),P(x0,y,h0)],e=[P(x0+in1,-y+in1*.3,h1),P(x1-in1,-y+in1*.3,h1),P(x1-in1,y-in1*.3,h1),P(x0+in1,y-in1*.3,h1)];for(let i=0;i<4;i++)M.quad(b[i],b[(i+1)%4],e[(i+1)%4],e[i],col,null,0,k);M.quad(e[0],e[1],e[2],e[3],c,null,0,0,[0,0,1])};
        slab(-2.2,2.2,.9,.25,.85,.05,c,0);slab(-1.5,1.05,.8,.85,1.45,.45,DARK,10)}}
    if(M.p.length)G.add(new THREE.Mesh(M.geo(),mat));
    const n=t.t.length/3;t.trees=[];
    if(n){const m=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new V(0,0,1),col=new THREE.Color(),im=TREE.map(g=>new THREE.InstancedMesh(g,mat,n));
      for(let i=0;i<n;i++){const x=t.t[i*3]/10,y=t.t[i*3+1]/10,s=t.t[i*3+2]/10,r=rand(x*3.3,y*1.7),z=groundAt(Math.min(S-.01,Math.max(0,x))+t.i*S,Math.min(S-.01,Math.max(0,y))+t.j*S);
        q.setFromAxisAngle(up,r*6.28);m.compose(new V(x,y,z),q,new V(s,s,s*(.85+.4*(r*7%1))));const c=pick(LEAF,r*17%1);col.setRGB(...c);for(const j of im){j.setMatrixAt(i,m);j.setColorAt(i,col)}}
      for(const j of im){j.frustumCulled=false;G.add(j)}t.trees=im}
    if(lit.length){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(lit),3));const l=new THREE.Points(g,glowMat);G.add(l)}
    G.traverse(o=>{o.matrixAutoUpdate=false;o.updateMatrix()});
    t.group=G;t.tex=tex;scene.add(G);stats.n++;stats.ms+=performance.now()-t0;stats.max=Math.max(stats.max,performance.now()-t0);
  }
  const glowMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:"varying float m;void main(){vec4 p=modelViewMatrix*vec4(position,1.);m=length(p.xyz);gl_PointSize=clamp(1500./m,3.,90.);gl_Position=projectionMatrix*p;}",
    fragmentShader:"uniform float night,far;varying float m;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.6)*.55+smoothstep(.22,.1,d);if(night<.05)discard;gl_FragColor=vec4(vec3(1.,.78,.48)*a*night*exp(-m*m/far/far*3.),1.);}"});
  if(lamps.length){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(lamps.flat()),3));const p=new THREE.Points(g,glowMat);p.frustumCulled=false;scene.add(p)}
  const stats={n:0,ms:0,max:0};
  function drop(t){t.group.traverse(o=>{if(o.isInstancedMesh)o.dispose();else o.geometry?.dispose();if(o.material&&o.material!==mat&&o.material!==glowMat)o.material.dispose()});t.tex.dispose();t.lamp.dispose();scene.remove(t.group);t.group=null}
  // keeps the tiles around the camera; returns how many are still missing nearby
  function around(x,y,budget){
    const S=data.tile,todo=[];
    for(const t of tiles.values()){const d=Math.max(0,Math.hypot((t.i+.5)*S-x,(t.j+.5)*S-y)-S*.6);
      if(d<FAR){if(!t.group)todo.push([d,t]);else for(const[i,m]of t.trees.entries())m.visible=(d<(small?70:190))===(i===0)}else if(t.group&&d>FAR+250)drop(t)}
    todo.sort((a,b)=>a[0]-b[0]);const end=performance.now()+budget;let n=todo.length;for(const[,t]of todo){buildTile(t);n--;if(performance.now()>end)break}
    for(const g of line)g.visible=Math.abs(g.userData.x-x)<FAR+300;for(const s of signs)s.visible=Math.abs(s.position.x-x)<260;return n;
  }
  function light(night,when){
    const C=(k,h,m=1)=>U[k].value.set(h).convertGammaToLinear(2.1).multiplyScalar(m);U.night.value=night?1:0;
    if(night){C("top","#0c1630");C("hor","#2a3450");C("glow","#4a5a88",.25);C("sunC","#8fa6e0",.16);C("skyC","#5a6c9c",.42);C("gndC","#3a3a44",.4);U.sun.value.set(-.45,-.5,.62).normalize()}
    else{C("top","#4f8fd0");C("hor","#bcd6e8");C("glow","#ffd9a0",.6);C("sunC","#ffecc8",1.5);C("skyC","#a9c8ea",.72);C("gndC","#a08f78",.42);U.sun.value.copy(when||new V(-.55,-.62,.56)).normalize()}
  }
  light(false);
  return{scene,stats,U,mat,sky,eb,wb,at,zOn,nearest,around,light,centers,Mesh,rgb,tiles,FAR};
}

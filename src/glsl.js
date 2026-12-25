export const NOISE = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*vn(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float ridged(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*(1.-abs(2.*vn(p)-1.));p=p*2.07+7.3;a*=.5;}return s;}`;

// Real ray tests against real geometry: spheres (planets, moons) and the ring plane.
export const TRACE = /* glsl */`
uniform float uSplit,uResW;
float rtOn(){return step(uSplit,gl_FragCoord.x/uResW);}
float sphereShadow(vec3 p,vec3 l,vec4 o){
  if(o.w<=0.)return 1.;
  vec3 d=o.xyz-p;float t=dot(d,l);if(t<=0.)return 1.;
  float m=length(d-l*t),pen=t*.022+.004;               // penumbra widens with distance
  return smoothstep(o.w-pen,o.w+pen,m);
}`;

export const surfaceVert = /* glsl */`
varying vec3 vW,vN,vP;varying vec2 vUv;
void main(){vUv=uv;vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;

export const surfaceFrag = /* glsl */`
${TRACE}
${NOISE}
varying vec3 vW,vN,vP;varying vec2 vUv;
uniform sampler2D tMap,tNight,tTopo,tWater,tCloud,tRing;
uniform vec3 uAxis,uCenter,uTint,uLimb;uniform vec4 uOcc[4];uniform vec4 uRing; // inner, outer, strength
uniform float uBump,uKind,uCloudShift,uFlow,uTime,uHover,uBolt,uCirrus,uStorm;uniform vec3 uRim,uShine;uniform vec4 uAurora; // uKind: 0 airless, 1 rock with air, 2 gas, 3 Earth
const vec2 TX=vec2(1./4096.,1./2048.);
float hgt(vec2 u){return dot(texture2D(tMap,u).rgb,vec3(.3,.59,.11));}
float rise(vec2 u,float lod){return dot(textureLod(tMap,u,lod).rgb-textureLod(tMap,u,6.).rgb,vec3(.3,.59,.11));} // height, without the broad light and dark areas
float cover(vec2 u){return clamp(texture2D(tCloud,u).r*1.3-.05,0.,1.);}
// Grain finer than the photograph. Each octave fades out before it gets smaller than a pixel.
float grain(vec3 p,float px){float s=0.,a=.5,f=210.;for(int i=0;i<5;i++){float w=1.-smoothstep(.2,.5,f*px);if(w<=0.)break;s+=a*w*(vn(p*f)-.5);f*=2.1;a*=.62;}return s;}
void main(){
  float on=rtOn();bool earth=uKind>2.5,gas=uKind>1.5&&!earth;
  vec3 N=normalize(vN),L=normalize(-vW),V=normalize(cameraPosition-vW);
  vec3 E=normalize(cross(uAxis,N)+1e-5),Nn=cross(N,E);
  float cl=max(.15,sqrt(max(0.,1.-dot(N,uAxis)*dot(N,uAxis))));
  float px=length(fwidth(vP));
  vec2 u=vUv;float streak=0.;
  if(gas&&uFlow>0.){                                    // slow turbulence folded into the cloud bands
    vec3 q=vP*vec3(15.,42.,15.);q.x+=uTime*.012;
    float a=fbm(q,4)-.5,b=fbm(q*1.8+5.+a*2.4,4)-.5;
    u+=vec2(a*.0045/cl,b*.0026)*uFlow;
    streak=(fbm(vP*vec3(60.,190.,60.)+a*7.+b*4.,4)-.5)*uFlow*(1.-smoothstep(.004,.012,px));
  }
  if(on<.5)streak=0.;
  vec3 raw=texture2D(tMap,u,(1.-on)*3.2).rgb,alb=raw*uTint;
  vec3 n=N;float gr=0.;
  if(earth){vec2 t=texture2D(tTopo,u).xy*2.-1.;n=normalize(N+(E*t.x+Nn*t.y)*uBump*9.);}
  else if(uBump>0.){
    float hx=hgt(u+vec2(TX.x,0.))-hgt(u-vec2(TX.x,0.)),hy=hgt(u+vec2(0.,TX.y))-hgt(u-vec2(0.,TX.y));
    n=normalize(N-uBump*mix(.35,3.2,on)*(E*hx/cl+Nn*hy));
  }
  if(!gas){
    // tilt the normal by the slope of the grain, measured along the same east and north as the map relief
    vec3 P=normalize(vP),Eo=normalize(cross(vec3(0.,1.,0.),P)+1e-5),No=cross(P,Eo);
    float land=earth?1.-texture2D(tWater,u).r:1.,e=max(px,.0004);
    gr=grain(P,px)*land;
    n=normalize(n-(E*(grain(P+Eo*e,px)*land-gr)+Nn*(grain(P+No*e,px)*land-gr))/e*(earth?.0004:.0017));
    if(on<.5)n=normalize(mix(N,n,.25));
    alb*=1.+gr*(earth?.3:.38)*on;
  }
  alb*=1.+streak*.5;
  if(uCirrus>0.&&on>.5){                                        // Neptune's bright, high clouds, with the shadows they cast below
    vec3 q=vP*vec3(5.,34.,5.);q.x+=uTime*.02;float a=fbm(q+vec3(0.,streak*3.,0.),6),b=fbm(q*1.03+vec3(.05,.22,.05),5),where=smoothstep(.46,.6,fbm(vP*vec3(2.2,5.,2.2)+4.,4));
    float w=smoothstep(.55,.78,a)*where;alb*=1.-.35*smoothstep(.55,.78,b)*where*(1.-w);alb=mix(alb,vec3(.62,.72,.82),w*.8*uCirrus);
  }
  float g=dot(N,L),nl=max(dot(n,L),0.),nv=max(dot(N,V),0.);
  float lit=nl;
  if(gas)lit=mix(max(g,0.),smoothstep(-.12,1.,g)*1.02,on);
  else if(uKind<.5)lit=mix(nl,1.45*nl/(nl+nv+.12),.75); // dusty airless ground stays bright to the edge, like a full Moon
  lit*=smoothstep(-.06,.05,g);
  // traced shadows: moons, neighbours, rings
  float sh=1.;
  for(int i=0;i<4;i++)sh*=sphereShadow(vW,L,uOcc[i]);
  if(uRing.z>0.){
    float dn=dot(L,uAxis),t=dot(uCenter-vW,uAxis)/(abs(dn)<1e-4?1e-4:dn);
    if(t>0.){float rr=length(vW+L*t-uCenter),k=(rr-uRing.x)/(uRing.y-uRing.x);
      if(k>0.&&k<1.)sh*=1.-texture2D(tRing,vec2(k,.5)).a*.86*uRing.z;}
  }
  if(on>.5&&uKind<1.5&&uBump>0.&&g>-.03&&g<.62){
    float lod=max(0.,log2(px*760.)),run=length(vec2(dot(L,E),dot(L,Nn))),climb=max(g,0.)/max(run,.1),h0=rise(u,lod),o=0.;
    vec2 dir=vec2(dot(L,E)/cl/6.2831853,dot(L,Nn)/3.1415927)/max(run,.05);
    for(int i=1;i<15;i++){float s=.0011*float(i)*(1.+.17*float(i));o=max(o,((rise(u+dir*s,lod)-h0)*.034*uBump-s*climb)/(.0009+s*.055));}
    sh*=1.-.9*clamp(o,0.,1.)*smoothstep(.62,.3,g);
  }
  sh=mix(1.,sh,on);
  vec3 sun=vec3(2.35,2.26,2.12),col;
  if(earth){
    float w=texture2D(tWater,u).r;
    alb=mix(alb*.98,alb*vec3(.44,.64,.74)+vec3(0.,.003,.01),w);
    vec2 cu=vUv+vec2(uCloudShift,0.);
    float c=cover(cu),wisp=fbm(vP*170.,4)*(1.-smoothstep(.003,.01,px))+.5*smoothstep(.003,.01,px);
    c=clamp(c+(wisp-.5)*1.1*c*(1.-c)*smoothstep(.12,.6,c),0.,1.);
    vec2 off=vec2(dot(L,E)/cl,dot(L,Nn))*.0016;
    float cs=cover(cu+off)*on;
    vec3 warm=mix(vec3(1.,.42,.16),vec3(1.),smoothstep(-.02,.32,g));
    col=alb*sun*mix(max(g,0.),lit,1.-w)*(1.-.6*cs)*warm*sh;
    vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),a=mix(.1,.17,vn(vP*26.)),a2=a*a,dd=nh*nh*(a2-1.)+1.;
    float F=.02+.98*pow(1.-max(dot(V,H),0.),5.);
    col+=mix(.35,1.,on)*w*(1.-c)*a2/(3.14159*dd*dd)*F*.62*sun*max(g,0.)*warm*sh*smoothstep(0.,.15,g);
    float night=1.-smoothstep(-.16,.06,g);
    vec3 nt=texture2D(tNight,u).rgb;float city=max(nt.r-nt.b*.75-.004,0.); // lights are warm, moonlit land is not
    col+=night*(pow(city,.85)*vec3(5.6,3.3,1.35)+nt*.05)*(1.-.75*c);
    float cd=cover(cu+vec2(.0006,0.))-cover(cu-vec2(.0006,0.)),ce=cover(cu+vec2(0.,.0012))-cover(cu-vec2(0.,.0012));
    float relief=clamp(-(cd*dot(L,E)+ce*dot(L,Nn))*1.5,-.4,.35);
    col=mix(col,vec3(.93,.95,.98)*sun*.6*max(g,0.)*(1.+relief)*warm*sh+vec3(.0015,.002,.0035),c);
  }else{
    col=alb*sun*lit*sh;
    col*=mix(vec3(1.),uLimb,pow(1.-nv,2.2));
    // sunlight bounced off the rings onto the night side
    if(uRing.z>.5)col+=on*alb*vec3(.055,.048,.036)*smoothstep(.25,-.3,g)*pow(1.-abs(dot(N,uAxis)),1.5);
  }
  col+=alb*mix(.012,.0025,on);
  if(uShine.x>0.){                                      // one bounce of light: a moon is lit softly by its sunlit planet
    vec3 d=uOcc[0].xyz-vW;float dd=length(d);d/=dd;float full=.5-.5*dot(d,L);
    col+=on*alb*uShine*max(dot(n,d),0.)*pow(uOcc[0].w/dd,2.)*full*.55;
  }
  if(uBolt>0.&&on>.5){                                         // lightning flickering inside storm clouds on the night side
    vec3 P=normalize(vP);float dark=1.-smoothstep(-.2,.02,g);
    for(int k=0;k<2;k++){float f=11.+7.*float(k),t=uTime*(.9+.4*float(k));vec3 q=P*f,i=floor(q),h=h33(i+floor(t)*3.7+float(k)*50.);
      float l=length(fract(q)-.3-h*.4),on=step(.965,h13(i+floor(t)*1.9)),beat=exp(-fract(t)*7.)*(.5+.5*step(.4,fract(sin(floor(uTime*18.))*437.)));
      col+=vec3(.62,.74,1.)*uBolt*on*beat*dark*(exp(-l*l*60.)*1.6+exp(-l*l*14.)*.22);}
  }
  if(uAurora.x>0.&&on>.5){                                     // auroras: shifting curtains around both magnetic poles, seen in the dark
    vec3 P=normalize(vP);float la=acos(min(abs(P.y),1.));vec2 q=P.xz/max(length(P.xz),1e-3);
    float mid=(earth?.40:.26)+.17*uStorm,x=la-mid-(fbm(vec3(q*2.2,uTime*.05),3)-.5)*.12,oval=exp(-pow(x/(.011+.022*uStorm),2.))+.3*exp(-pow(x/(.034+.05*uStorm),2.));
    float rays=fbm(vec3(q*24.,uTime*.22+la*9.),3)*vn(vec3(q*60.,uTime*.6+la*30.)),dark=1.-smoothstep(-.12,.16,g);
    col+=mix(uAurora.yzw,vec3(1.,.15,.4),uStorm*.55*smoothstep(0.,.05,x))*uAurora.x*(1.+1.5*uStorm)*oval*(.1+1.9*rays)*dark*mix(.25,.5,on);
  }
  col+=(1.-on)*uRim*pow(1.-nv,2.6)*smoothstep(-.15,.6,g)*.45;   // without ray tracing: a painted-on rim of air
  col+=uHover*vec3(1.,.86,.62)*pow(1.-nv,4.)*.3*smoothstep(-.25,.35,g);
  gl_FragColor=vec4(col,1.);
}`;

// Single-scattering atmosphere, ray-marched through a thin shell.
export const atmoFrag = /* glsl */`
${TRACE}
varying vec3 vW,vN,vP;varying vec2 vUv;
uniform vec3 uCenter,uBeta;uniform float uR,uTop,uH,uGain;uniform vec4 uOcc[4];
vec2 rsi(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;if(q<0.)return vec2(1e5,-1e5);q=sqrt(q);return vec2(-b-q,-b+q);}
void main(){
  if(rtOn()<.5)discard;
  vec3 ro=(cameraPosition-uCenter)/uR,rd=normalize(vW-cameraPosition),l=normalize(-uCenter);
  vec2 a=rsi(ro,rd,uTop),b=rsi(ro,rd,1.);
  if(a.x>a.y)discard;
  float t0=max(a.x,0.),t1=(b.x>0.&&b.x<b.y)?min(a.y,b.x):a.y;
  float dt=(t1-t0)/10.,od=0.;vec3 sum=vec3(0.);
  float j=.38+.24*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<10;i++){
    vec3 p=ro+rd*(t0+(float(i)+j)*dt);float h=max(length(p)-1.,0.),d=exp(-h/uH)*dt;od+=d;
    float pl=dot(p,l),m=length(p-l*pl),vis=pl>0.?1.:smoothstep(.978,1.002,m);
    if(vis>0.){
      float te=rsi(p,l,uTop).y,ds=te/4.,lo=0.;
      for(int k=0;k<4;k++)lo+=exp(-max(length(p+l*(float(k)+.5)*ds)-1.,0.)/uH)*ds;
      sum+=d*vis*exp(-uBeta*(od+lo));
    }
  }
  float mu=dot(rd,l),ph=.75*(1.+mu*mu)+.9*pow(max(mu,0.),12.);
  float sh=1.;for(int i=0;i<4;i++)sh*=sphereShadow(vW,normalize(-vW),uOcc[i]);
  gl_FragColor=vec4(sum*uBeta*ph*uGain*3.*mix(.35,1.,sh),1.);
}`;

export const ringFrag = /* glsl */`
${TRACE}
varying vec3 vW,vN,vP;varying vec2 vUv;
uniform sampler2D tRing;uniform vec3 uAxis,uCenter;uniform vec4 uRing,uOcc[4];uniform float uR;
void main(){
  float on=rtOn(),k=(length(vW-uCenter)-uRing.x)/(uRing.y-uRing.x);
  if(k<0.||k>1.)discard;
  vec4 t=texture2D(tRing,vec2(k,.5));t.rgb*=mix(1.,1.45,step(.5,uRing.z));
  vec3 L=normalize(-vW),V=normalize(cameraPosition-vW);
  float sl=dot(L,uAxis),sv=dot(V,uAxis),same=step(0.,sl*sv);
  float refl=.55+.45*sqrt(abs(sl)),trans=(1.-t.a)*.85+.08;
  float fw=pow(max(dot(-V,L),0.),8.);
  float b=mix(trans,refl,same)+fw*1.4*(1.-t.a*.6);
  float sh=sphereShadow(vW,L,vec4(uCenter,uR));
  for(int i=0;i<4;i++)sh*=sphereShadow(vW,L,uOcc[i]);
  vec3 c=t.rgb*(b*mix(1.,sh,on)*mix(3.8,4.4,on)+.006);
  gl_FragColor=vec4(c,t.a*uRing.z);
}`;

export const copyFrag = 'uniform sampler2D tScene;varying vec2 vUv;void main(){gl_FragColor=vec4(min(texture2D(tScene,vUv).rgb,vec3(60.)),1.);}';

export const finalFrag = /* glsl */`
uniform sampler2D tScene;uniform float uTime,uFade,uSplit;uniform vec3 uSun;uniform vec2 uRes;varying vec2 vUv;
vec3 aces(vec3 v){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  v=a*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(b*v,0.,1.);}
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
vec3 s(vec2 u){return min(texture2D(tScene,u).rgb,vec3(60.));}
vec3 flare(vec2 u){
  if(uSun.z<.004)return vec3(0.);
  float asp=uRes.x/uRes.y;vec2 a=vec2(asp,1.),s=(uSun.xy-.5)*a,p=(u-.5)*a,d=p-s;float r=length(d),t=atan(d.y,d.x);
  vec3 c=vec3(1.,.72,.42)*(exp(-abs(d.y)*150.)*exp(-abs(d.x)*2.6)*.42+exp(-abs(d.y)*36.)*exp(-abs(d.x)*4.4)*.09);
  c+=vec3(1.,.8,.55)*(.05/(.12+r*r*30.))*(.75+.25*sin(t*14.)*sin(t*9.+1.));
  c+=vec3(.9,.5,.28)*exp(-pow((r-.34)/.02,2.))*.035;
  for(int i=0;i<6;i++){float k=float(i),q=-.35-.32*k+.55*step(3.,k)*(k-2.);vec2 g=p-s*q*.9;float R=.025+.022*mod(k*2.3,3.),l=length(g);
    c+=mix(vec3(.25,.55,1.),vec3(1.,.5,.2),fract(k*.37))*(smoothstep(R,R*.86,l)*.018+exp(-pow((l-R)/.004,2.))*.018);}
  return c*uSun.z;}
void main(){
  vec2 u=vUv,px=1./uRes;
  if(u.x<uSplit){vec3 p=s(u)*.85;gl_FragColor=vec4(srgb(clamp(p/(1.+p*.35),0.,1.))*uFade,1.);return;}   // ray tracing off: no film response, sharpening, flare or grain
  vec3 fl=flare(u),c=aces((s(u)+fl)*1.12);
  // contrast-adaptive sharpening after the adaptive-resolution upscale
  vec3 n=aces((s(u+vec2(0.,px.y))+fl)*1.12),e=aces((s(u+vec2(px.x,0.))+fl)*1.12),so=aces((s(u-vec2(0.,px.y))+fl)*1.12),w=aces((s(u-vec2(px.x,0.))+fl)*1.12);
  vec3 mn=min(c,min(min(n,e),min(so,w))),mx=max(c,max(max(n,e),max(so,w)));
  vec3 k=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.))*-.15;
  c=clamp((c+(n+e+so+w)*k)/(1.+4.*k),0.,1.);
  vec2 q=u-.5;c*=1.-dot(q,q)*.55;
  c=srgb(c);
  float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.7,vec2(12.9898,78.233)))*43758.5453);
  c+=(g-.5)*.016;
  gl_FragColor=vec4(c*uFade,1.);
}`;

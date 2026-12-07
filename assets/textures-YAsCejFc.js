import{$t as e,A as t,Dt as n,G as r,Hr as i,Qr as a,Tt as o,Vt as s,Xr as c,Zr as l,an as u,bn as d,cn as f,cr as p,f as m,gr as h,lt as g,p as _,ti as v,ut as y,v as b,vr as x,yr as S}from"./BufferGeometryUtils-Bp30tmEM.js";import{t as C}from"./three.module-5DUynIsJ.js";import{Ft as w,a as T,dt as E,s as D}from"./MarchingCubes-JSrdGpbl.js";var O=class{data;length=0;constructor(e){this.data=new Float32Array(e)}ensure(e){if(this.length+e<=this.data.length)return;let t=this.data.length*2;for(;t<this.length+e;)t*=2;let n=new Float32Array(t);n.set(this.data.subarray(0,this.length)),this.data=n}trimmed(){return this.data.slice(0,this.length)}},ee=class{pos=new O(49152);nrm=new O(49152);uv=new O(32768);col=new O(49152);fld=new O(65536);idx=[];bakeSource=[];bakeScale=[];sky=[];edges={data:new Uint8Array};detail=new Uint8Array;vertexCount=0;addVertex(e,t,n,r,i,a,o,s,c,l,u,d=0,f=0,p=0,m=0){let h=this.vertexCount++;this.pos.ensure(3),this.nrm.ensure(3),this.uv.ensure(2),this.col.ensure(3),this.fld.ensure(4);let g=this.pos,_=this.nrm,v=this.uv,y=this.col,b=this.fld;return g.data[g.length++]=e,g.data[g.length++]=t,g.data[g.length++]=n,_.data[_.length++]=r,_.data[_.length++]=i,_.data[_.length++]=a,v.data[v.length++]=o,v.data[v.length++]=s,y.data[y.length++]=c,y.data[y.length++]=l,y.data[y.length++]=u,b.data[b.length++]=d,b.data[b.length++]=f,b.data[b.length++]=p,b.data[b.length++]=m,h}setBakeSource(e,t,n){this.bakeSource[e]=t,this.bakeScale[e]=n}setOpen(e,t){this.sky[e]=t}openAt(e){return this.sky[e]??1}bakePlan(){let e=new Int32Array(this.vertexCount),t=new Float32Array(this.vertexCount);for(let n=0;n<this.vertexCount;n++){let r=this.bakeSource[n];e[n]=r===void 0?n:r,t[n]=r===void 0?1:this.bakeScale[n]}return{source:e,scale:t}}setOpenBy(e,t=0){for(let n=t;n<this.vertexCount;n++)this.setOpen(n,e(this.pos.data[n*3],this.pos.data[n*3+1],this.pos.data[n*3+2]))}movePoints(e,t=0){let n=[0,0,0],r=this.pos.data;for(let i=t;i<this.vertexCount;i++)n[0]=r[i*3],n[1]=r[i*3+1],n[2]=r[i*3+2],e(n),r[i*3]=n[0],r[i*3+1]=n[1],r[i*3+2]=n[2]}own=null;setLightBy(e){this.own=new Float32Array(this.vertexCount*13);let t=[0,0,0],n=[0,0,0],r=new Float32Array(13);for(let i=0;i<this.vertexCount;i++){for(let e=0;e<3;e++)t[e]=this.pos.data[i*3+e],n[e]=this.nrm.data[i*3+e];r.fill(0),e(t,n,r),this.own.set(r,i*13)}}eachTriangle(e){let t=this.pos.data,n=this.nrm.data;for(let r=0;r<this.idx.length;r+=3){let i=this.idx[r],a=this.idx[r+1],o=this.idx[r+2];e(i,a,o,(t[i*3]+t[a*3]+t[o*3])/3,(t[i*3+1]+t[a*3+1]+t[o*3+1])/3,(t[i*3+2]+t[a*3+2]+t[o*3+2])/3,n[i*3],n[i*3+1],n[i*3+2])}}setField(e,t){for(let n=0;n<this.vertexCount;n++){let r=t(this.pos.data[n*3],this.pos.data[n*3+1],this.pos.data[n*3+2]);r!==void 0&&(this.fld.data[n*4+e]=r)}}append(e,t,n){let r=this.vertexCount,i={p:[0,0,0],n:[0,0,0],colour:[0,0,0],field:[0,0,0,0],open:1},a=n?new Uint8Array(e.idx.length/3):null,o=n?new Uint8Array(e.vertexCount):null;if(a&&o)for(let t=0;t<a.length;t++)n(t)&&(a[t]=1,o[e.idx[t*3]]=o[e.idx[t*3+1]]=o[e.idx[t*3+2]]=1);let s=n?new Int32Array(e.vertexCount).fill(-1):null;for(let n=0;n<e.vertexCount;n++){if(o&&!o[n])continue;for(let t=0;t<3;t++)i.p[t]=e.pos.data[n*3+t],i.n[t]=e.nrm.data[n*3+t],i.colour[t]=e.col.data[n*3+t];for(let t=0;t<4;t++)i.field[t]=e.fld.data[n*4+t];i.open=e.openAt(n),t(i,n);let r=this.addVertex(i.p[0],i.p[1],i.p[2],i.n[0],i.n[1],i.n[2],e.uv.data[n*2],e.uv.data[n*2+1],i.colour[0],i.colour[1],i.colour[2],i.field[0],i.field[1],i.field[2],i.field[3]);this.setOpen(r,i.open),s&&(s[n]=r);let a=e.detailAt(n);a&&this.markDetail(r,a/100)}let c=e=>s?s[e]:r+e,l=e.edges.data;if(l.length){let t=Math.min(e.vertexCount,l.length>>2);for(let e=0;e<t;e++)l[e*4+2]&&c(e)>=0&&this.markCopied(c(e),l[e*4],l[e*4+1],l[e*4+2])}for(let t=0;t<e.idx.length;t+=3)(!a||a[t/3])&&this.addTriangle(c(e.idx[t]),c(e.idx[t+1]),c(e.idx[t+2]))}markDetail(e,t){let n=this.vertexCount;if(!(n<=e)){if(this.detail.length<n){let e=Math.max(1024,this.detail.length);for(;e<n;)e*=2;let t=new Uint8Array(e);t.set(this.detail),this.detail=t}this.detail.fill(Math.min(254,Math.max(1,Math.round(t*100))),e,n)}}detailAt(e){return e<this.detail.length?this.detail[e]:0}markFace(e){if(e.length!==3&&e.length!==4)return;let t=this.edges,n=(Math.max(...e)+1)*4;if(t.data.length<n){let e=Math.max(1024,t.data.length);for(;e<n;)e*=2;let r=new Uint8Array(e);r.set(t.data),t.data=r}let r=e.length===4?[[0,0],[255,0],[255,255],[0,255]]:[[0,0],[255,0],[0,255]],i=e.length===4?128:255;e.forEach((e,n)=>{t.data[e*4]=r[n][0],t.data[e*4+1]=r[n][1],t.data[e*4+2]=i})}addTriangle(e,t,n){this.idx.push(e,t,n)}markCopied(e,t,n,r){let i=this.edges,a=(e+1)*4;if(i.data.length<a){let e=Math.max(1024,i.data.length);for(;e<a;)e*=2;let t=new Uint8Array(e);t.set(i.data),i.data=t}i.data[e*4]=t,i.data[e*4+1]=n,i.data[e*4+2]=r}get triangleCount(){return this.idx.length/3}build(){let e=new _;e.setAttribute(`position`,new m(this.pos.trimmed(),3)),e.setAttribute(`normal`,new m(this.nrm.trimmed(),3)),e.setAttribute(`uv`,new m(this.uv.trimmed(),2)),e.setAttribute(`color`,new m(this.col.trimmed(),3)),e.setAttribute(`aField`,new m(this.fld.trimmed(),4));let t=this.vertexCount,n=new g(new Float32Array(t*14),14);e.setAttribute(`aSHr`,new y(n,4,0)),e.setAttribute(`aSHg`,new y(n,4,4)),e.setAttribute(`aSHb`,new y(n,4,8)),e.setAttribute(`aBake`,new y(n,2,12));let r=new Uint8Array(t*4);return r.set(this.edges.data.subarray(0,Math.min(this.edges.data.length,t*4))),e.setAttribute(`aEdge`,new m(r,4,!0)),e.setIndex(new m(new Uint32Array(this.idx),1)),e.computeBoundingBox(),e.computeBoundingSphere(),e}},{Break:k,Fn:A,If:te,Loop:ne,abs:j,attribute:M,cameraPosition:re,clamp:ie,cos:ae,cross:oe,dFdx:se,dFdy:ce,dot:N,exp:le,float:P,floor:F,fract:I,fwidth:ue,ivec2:de,length:L,materialRoughness:fe,max:R,min:pe,mix:z,normalMap:me,normalView:he,normalViewGeometry:ge,normalWorld:_e,normalWorldGeometry:ve,normalize:B,positionView:ye,positionWorld:be,pow:xe,select:V,sin:Se,smoothstep:H,step:U,texture:W,transformNormalToView:Ce,time:we,uniform:G,uv:K,vec2:q,vec3:J,vec4:Te,vertexColor:Ee}=w,De={uNearRect:G(new a(0,0,0,0)),uNearBand:G(0)};function Oe(e){let t=De.uNearRect,n=De.uNearBand,r=be.xz,i=pe(pe(r.x.sub(t.x),t.z.sub(r.x)),pe(r.y.sub(t.y),t.w.sub(r.y))),a=pe(R(i.div(R(n,.001)),0),1),o=$(r.div(2.4)).mul(.65).add($(r.div(.85).add(7.3)).mul(.35)),s=V(a.greaterThanEqual(.999),P(2),a.mul(.7).add(.15)),c=n.greaterThan(0),l=V(c.and(i.greaterThanEqual(0)).and(o.greaterThanEqual(s)),P(0),P(1)),u=V(c.and(i.greaterThanEqual(0)).and(o.lessThan(s.sub(.06))),P(0),P(1));return{opacity:e===`near`?l:u,test:P(.5)}}var ke=A(([e,t])=>{let n=q(0,0).toVar(),r=Y(H(.015,.05,L(ue(e)))),i=t.mul(r).toVar();return te(i.greaterThan(.01),()=>{for(let[t,r,a]of[[.55,1.3,1.7],[.33,1.7,8.9]]){let o=F(e.div(t)).toVar();for(let s=-1;s<=1;s++)for(let c=-1;c<=1;c++){let l=o.add(q(c,s)).toVar(),u=we.mul(r).add(Q(l.add(q(a,a*1.3)))).toVar(),d=I(u),f=F(u).mul(.731).toVar(),p=l.add(q(Q(l.add(q(f,a+3.1))),Q(l.add(q(a+5.3,f)))).mul(.8).add(.1)).mul(t),m=U(Q(l.add(q(f.add(a+7.7),f))),i.mul(1.4)),h=e.sub(p),g=R(L(h),.001),_=g.sub(d.mul(t*1.1)).div(t*.11),v=Se(_.mul(2.4)).mul(le(_.mul(_).negate())).mul(Y(d).mul(Y(d)));n.addAssign(h.div(g).mul(v).mul(m).mul(.42))}}}),n}),Ae=(e,t)=>Te(B(e).mul(ie(t,0,1)).mul(.5).add(.5),1),je={uNearEye:G(new a(0,0,0,0))};function Me(e){let t=je.uNearEye,n=be.xz,r=ie(t.z.sub(L(n.sub(t.xy))).div(R(t.w,.001)),0,1),i=$(n.div(23)).mul(.65).add($(n.div(8.5).add(7.3)).mul(.35)),a=V(r.greaterThanEqual(.999),P(2),V(r.lessThanEqual(.001),P(-1),r.mul(.7).add(.15))),o=t.w.greaterThan(0),s=V(o.and(i.greaterThanEqual(a)),P(0),P(1)),c=V(o.and(i.lessThan(a.sub(.06))),P(0),P(1));return{opacity:e===`near`?s:c,test:P(.5)}}function Ne(e,t,n=`rect`){let r=n===`eye`?Me(t):Oe(t);return e.opacityNode=r.opacity,e.alphaTestNode=r.test,e}var Pe={uBake:G(0),uFallback:G(new l(.35,.4,.5))},Fe=Pe.uBake,Ie=Pe.uFallback,Le={uWet:G(0)},Re=Le.uWet,ze=e=>Re.mul(z(1,H(.12,.45,e.x),Fe)),Be=()=>[M(`aSHr`,`vec4`),M(`aSHg`,`vec4`),M(`aSHb`,`vec4`)],Ve=()=>M(`aField`,`vec4`),He=()=>M(`aBake`,`vec2`),Y=e=>P(1).sub(e),Ue=(e,t,n)=>e>t?Y(H(t,e,n)):H(e,t,n),We=.6,Ge={uChips:G(We)},Ke={uEdges:G(1)},qe=(e,t=!1,n=Ge.uChips)=>{let r=M(`aEdge`,`vec4`),i=ye,a=se(i),o=ce(i),s=B(ge),c=oe(o,s),l=oe(s,a),u=N(a,c),d=u.add(V(u.greaterThanEqual(0),P(1e-14),P(-1e-14))),f=e=>c.mul(se(e)).add(l.mul(ce(e))).div(d),p=f(r.x).toVar(),m=f(r.y).toVar(),h=p.add(m).toVar(),g=R(L(p),1e-4),_=R(L(m),1e-4),v=R(L(h),1e-4),y=U(.25,r.z).mul(U(r.z,.75)),b=U(.75,r.z),x=be,S=ie(n.sub(1).div(3),0,1),C=t?H(P(.6).sub(S.mul(.14)),P(.78).sub(S.mul(.1)),$(q(x.x.mul(6.1).add(x.z.mul(4.7)),x.y.mul(6.3).add(x.x.mul(1.9)))).mul(.6).add($(q(x.z.mul(5.3).sub(x.y.mul(2.9)),x.x.mul(5.9).add(x.y.mul(4.1)))).mul(.4))).mul(pe(n,1)).toVar():P(0),w=P(e).mul(C.mul(2).add(1)).toVar(),T=R(L(ue(i)),1e-5),E=R(w,T),D=H(.15,.6,w.div(T)).mul(Ke.uEdges),O=e=>z(xe(ie(P(1).sub(e.div(E)),0,1),2),H(E,E.mul(.82),e).mul(.62),C),ee=O(r.x.div(g)).mul(y.add(b)),k=O(P(1).sub(r.x).div(g)).mul(y),A=O(r.y.div(_)).mul(y.add(b)),te=O(P(1).sub(r.y).div(_)).mul(y),ne=O(P(1).sub(r.x).sub(r.y).div(v)).mul(b),j=p.div(g).mul(k.sub(ee)).add(m.div(_).mul(te.sub(A))).add(h.div(v).mul(ne)).mul(D).toVar(),re=R(R(R(ee,k),R(A,te)),ne).mul(D),ae=B(ye.negate());return{bend:e=>{let t=B(e.add(j)).toVar();return B(t.add(ae.mul(R(P(.2).sub(N(t,ae)),0))))},wear:re,chip:C.mul(U(.001,re)).mul(D)}},Je=e=>{let[t,n,r]=Be(),i=Te(1,e);return R(J(N(t,i),N(n,i),N(r,i)),0)},Ye=e=>Y(H(.004,.06,e.x)).mul(U(.55,e.y)),Xe=(e,t)=>z(Ie.mul(P(.55).add(e.y.mul(.45))),Je(e),R(Fe,Ye(t))),Ze=class extends D{o;constructor(e){super(),this.o=e}direct(e,t){this.o.sun&&e.lightNode?.light?.isDirectionalLight&&(e={...e,lightColor:e.lightColor.mul(this.o.sun)}),super.direct(e,t)}indirect(e){let t=e.context;t.irradiance.assign(lt?this.o.irradiance.add(ft(be,_e).mul(H(.06,.12,He().x))):this.o.irradiance),t.iblIrradiance.assign(J(0)),this.o.sky&&t.radiance.mulAssign(this.o.sky),super.indirect(e),this.o.gleam&&(t.reflectedLight.directSpecular.mulAssign(this.o.gleam),t.reflectedLight.indirectSpecular.mulAssign(this.o.gleam))}},Qe=(e,t)=>{e.setupLightingModel=()=>new Ze(t)};function $e(e,t,n={}){if(n.deep)return et(e,t,{...n,deep:n.deep});let r=n.unrepeat,i=n.wear??Ge.uChips,a=pe(i,1).toVar(),o=ie(i.sub(1).div(3),0,1).toVar(),s=new T({normalMap:r?null:e.normalMap,normalScale:new c(n.normalScale??1,n.normalScale??1),aoMap:r?null:e.ormMap,roughnessMap:r?null:e.ormMap,roughness:n.roughness??1,metalness:0,color:new b(1,1,1)}),l=Ve(),u=He(),d=r?Lt(e,r.span,r.courses):null,f=d?d.map:W(e.map,K()),p=W(t.map,K().mul(n.mossScale??1.7)),m=()=>d?d.normal:W(e.normalMap,K());d&&(s.normalNode=me(d.normal,q(n.normalScale??1,n.normalScale??1)),s.aoNode=d.orm.r);let h=d?P(n.roughness??1).mul(d.orm.g):fe,g=R(l.y,ze(u).mul(.8)),_=z(.4,H(.03,.3,u.x).mul(Y(H(.2,.8,u.y).mul(.92))),Fe),v=H(0,.22,l.x.mul(_).mul(1.5).add(Y(f.a).mul(.4)).add(p.a.mul(.45)).sub(1)),y=f.rgb.mul(n.paint?J(...n.paint):Ee().rgb).mul(z(1,.5,g));if(d){let e=K(),t=$(e.div(2.4).add(q(4.4,2.6))).mul(.6).add($(e.div(.9).add(q(9.1,1.4))).mul(.28)).add($(e.div(.3).add(q(2.7,6.3))).mul(.12)).toVar();y=y.mul(z(.66,1.06,H(.22,.78,t))),y=y.mul(z(J(.93,.97,1.03),J(1.06,1,.9),H(.3,.7,$(e.div(3.3).add(q(1.7,8.8))))))}y=z(y,p.rgb,v),y=z(y,J(.012),l.z.mul(.9));let x=U(500,j(l.w)),S=be.y.sub(j(l.w).sub(1e3)).toVar(),C=be.x.add(be.z),w=null,E=null,D=be,O=B(ve),ee=B(q(O.z.negate(),O.x).add(q(1e-4,0))),k=(d?K().mul(2):q(N(D.xz,ee),D.y)).toVar(),A=H(.35,.8,$(D.xz.div(17).add(5.3))).toVar();if(n.render){let e=pe(A.mul(.09).add(.012).add(Y(H(.25,1.4,S)).mul(.12)).mul(i),.9).mul(x).toVar(),t=Y(H(.004,.012,L(ue(k)))).toVar(),n=$(X(k.mul(1.7)).add(11.3)).mul(.62).add($(X(k.mul(-5.9)).add(3.7)).mul(.27)).add($(X(k.mul(23)).add(1.9)).sub(.5).mul(.11).mul(t)).add(.055).toVar(),r=P(.77).sub(e.mul(.75)).add(Y(a).mul(.16)).toVar(),s=n.sub(r).toVar(),c=R(ue(n).mul(.8),.006).toVar(),l=H(c.negate(),c,s).mul(U(.004,e)).toVar(),u=H(.065,.1,s.add($(X(k.mul(9.1))).sub(.5).mul(.05))).mul(l).toVar(),d=yt(k.y.div(.076),P(3.1),.02),p=yt(k.x.div(.25).add(d.k.mul(.5)),d.k.add(7.7),.08),m=Y(H(.004,.007,pe(pe(p.at,Y(p.at)).mul(.25),pe(d.at,Y(d.at)).mul(.076)))).toVar(),h=Q(q(p.k,d.k.add(2.2))),_=z(J(.5,.25,.16),J(.62,.36,.22),h).mul(z(.85,1.1,f.a)).mul(z(1,.7,Q(q(d.k,p.k.add(9.3))).mul(.6))),v=z(z(J(.41,.35,.26),J(.53,.46,.35),H(.3,.7,$(X(k.mul(31))))).mul(z(.85,1.12,f.a)),z(_,J(.5,.48,.42),m),u),b=H(c.negate(),c,s).mul(Y(H(.006,.016,s))).mul(U(.004,e)).mul(t);y=y.mul(z(1,.92,H(-.05,0,s).mul(Y(l)).mul(U(.004,e)))),y=z(y,v.mul(z(1,.6,g)),l),y=z(y,J(.82,.8,.75).mul(z(1,.6,g)),b.mul(.75));let C=$(X(k.mul(2.6)).add(17.7)).add($(X(k.mul(-11)).add(4.4)).mul(.22)).add($(X(k.mul(41)).add(8.1)).mul(.07)).toVar(),T=R(ue(C).mul(.9),1e-4),E=Y(H(T.mul(.6),T.mul(1.6),j(C.sub(.5)))).mul(H(.6,.72,$(X(k.mul(3.3)).add(9.9)).mul(.6).add($(X(k.mul(.7)).add(2.3)).mul(.4)).add(A.mul(.1)))).mul(Y(H(4,11,L(ye)))).mul(Y(l)).mul(x).mul(a.add(o.mul(1.5)));y=y.mul(Y(E.mul(.2)));let D=l.mul(-.015).sub(u.mul(.004)).sub(m.mul(u).mul(.004)).mul(Y(H(5,12,L(ye)))).toVar(),O=ye,ee=se(O),te=ce(O),ne=B(ge),M=oe(te,ne),re=oe(ne,ee),ie=N(ee,M),ae=M.mul(se(D)).add(re.mul(ce(D))).mul(V(ie.greaterThanEqual(0),P(1),P(-1))),le=ae.mul(pe(1,j(ie).div(R(L(ae),1e-12))));w=e=>B(e.mul(R(j(ie),1e-12)).sub(le).div(R(j(ie),1e-12)))}if(n.bond){let e=K(),t,r,s,c,l;if(n.bond===`wendish`){t=F(e.y.mul(20)),l=I(e.y.mul(20));let n=e.x.mul(15).add(t.mul(3).mod(5)),i=n.mod(5),a=V(i.lessThan(2),P(0),V(i.lessThan(4),P(2),P(4))),o=V(i.lessThan(4),P(2),P(1));r=F(n.div(5)).mul(5).add(a),c=i.sub(a).div(o)}else{t=F(e.y.mul(26)),l=I(e.y.mul(26));let n=e.x.mul(9).add(t.mod(2).mul(.5));r=F(n),c=I(n)}s=q(r,t);let u=x.mul(i).toVar(),d=x.mul(a).toVar(),p=H(.38,.5,f.a).toVar(),m=Y(p),h=U(Q(s.add(q(3.3,7.1))),A.mul(.07).add(.03).add(Y(H(.3,1.6,S)).mul(.1))).mul(u),g=$(q(c.mul(3.1),l.mul(1.3)).add(Q(s).mul(17))).toVar(),_=H(.4,.46,g).mul(h).mul(p).toVar(),v=H(.38,.4,g).mul(Y(H(.4,.43,g))).mul(h).mul(p);y=z(y,y.mul(J(1.5,1.2,.92)).mul(z(.8,1.1,$(e.mul(220)))),_.mul(.9)).mul(Y(v.mul(.5)));let b=H(P(.58).sub(o.mul(.3)),P(.74).sub(o.mul(.25)),$(X(k.mul(2.3)).add(6.1)).add(A.mul(.12)).add(Y(H(.2,1.2,S)).mul(.2))).mul(d).toVar();y=y.mul(Y(m.mul(b).mul(.62)));let C=Y(H(.2,.85,S.add($(X(k.mul(4.1))).sub(.5).mul(.35)))).mul(H(.55,.75,$(X(k.mul(3.3)).add(2.2)))).mul(H(.3,.7,$(X(k.mul(27)).add(5.5)))).mul(d);y=z(y,J(.74,.72,.68).mul(z(.85,1,f.a)),C.mul(z(.12,.5,m)))}let te=null;if(n.timber){let e=K(),t=x.mul(a).toVar(),n=x.mul(i).toVar(),r=U(l.w,-500).toVar(),s=Y(r),c=e=>N(e,J(.3,.55,.15)),u=z(f.rgb,J(c(f.rgb)),.78).mul(J(.92,.92,.9)).toVar(),d=H(-.3,.9,O.y).toVar(),p=H(.35,.7,$(q(e.x.mul(.9),e.y.mul(7)).add(2.1))).toVar(),m=J(c(y)).mul(J(1.06,1.02,.96)).mul(2.1).add(J(.03,.028,.025));y=z(y,m,t.mul(s).mul(z(.12,.6,d)).mul(A.mul(.5).add(.5)).mul(p.mul(.6).add(.4)));let h=e.y.mul(17).add($(q(e.x.mul(1.1),4.4)).mul(.6)).toVar(),_=R(ue(h).mul(.8),.02),v=Y(H(_,_.mul(2),j(I(h).sub(.5)))).mul(U(.66,$(q(e.x.mul(1.7),F(h).mul(3.7))))).mul(Y(H(4,12,L(ye))));y=y.mul(Y(v.mul(t).mul(.55)));let b=Y(H(.1,P(.45).add(o.mul(.9)),S.add($(q(e.x.mul(7),e.y.mul(3))).sub(.5).mul(.15)))).mul(t);y=z(y,J(.045,.045,.03).mul(z(.8,1.2,f.a)),b.mul(.6)),y=z(y,y.mul(1.12).add(J(c(y)).mul(.25)).add(.012),t.mul(r).mul(z(.25,.6,d)).mul(A.mul(.6).add(.4)));let C=pe(A.mul(.07).add(.015).add(Y(H(.2,1.1,S)).mul(.14)).add(d.mul(.05)).mul(n),.75).mul(r).toVar(),w=$(q(e.x.mul(6.3),e.y.mul(29)).add(8.8)).mul(.65).add($(q(e.x.mul(19),e.y.mul(83)).add(1.3)).mul(.35)).toVar(),T=P(.8).sub(C).toVar(),D=R(ue(w).mul(.8),.004),ee=H(T.sub(D),T.add(D),w).mul(U(.002,C)).toVar(),k=H(T.sub(.03),T.sub(.005),w).mul(Y(ee)).mul(U(.002,C));y=z(y,u.mul(z(1,.6,g)),ee),y=y.mul(z(1,1.18,k)),te=e=>e.mul(t).mul(r).mul(p.mul(.5).add(.5)),E=u}let ne=P(0);if(n.roof){let e=y,t=K(),n=F(t.y.mul(8)),r=q(F(t.x.mul(6).add(I(n.mul(.5)))),n).toVar(),s=Q(r.add(q(1.7,3.1))),c=Q(r.add(q(5.3,9.7))),l=Q(r.add(q(8.1,2.9))),u=Q(r.add(q(4.6,7.4))),d=Y(H(.35,.9,L(ue(t.mul(q(6,8)))))).toVar(),m=H(.2,-.6,O.z).toVar(),h=H(.25,.5,O.y).toVar(),_=$(D.xz.div(4.3).add(7.7)).toVar(),v=A.mul(.6).add($(D.xz.div(9.1).add(1.9)).mul(.4)).add(o.mul(.7)).toVar(),b=U(.64,_).mul(U(.4,c)).toVar(),x=Y(b);y=y.mul(z(1,z(.78,1.14,s),d)).mul(z(J(1),J(.9,.84,.78),U(.72,l).mul(d))),y=z(y,y.mul(J(1.2,1.07,.9)),b.mul(d).mul(.85)),y=y.mul(z(1,.8,v.mul(x).mul(h)));let S=Y(H(.2,.55,f.a)),C=H(.4,.8,$(D.xz.div(1.4).add(3.9)).mul(.6).add(m.mul(.5)).add(v.mul(.3)).sub(.12)).mul(h).mul(x).toVar(),w=$(X(t.mul(17)).add(6.2)).mul(.65).add($(X(t.mul(-52)).add(2.4)).mul(.35)),T=H(.42,.62,S.mul(C).mul(.9).add(C.mul(w).mul(m.mul(.5).add(.25)))).toVar();y=z(y,p.rgb.mul(J(.8,.95,.6)).mul(z(.75,1.15,w)).mul(z(1,.6,g)),T.mul(.92));let E=$(X(t.mul(21)).add(3.3)).mul(.7).add($(X(t.mul(-67)).add(1.1)).mul(.3)).toVar(),ee=P(.84).sub(v.mul(.12).add(Y(m).mul(.04)).mul(h).mul(x)).toVar(),k=H(ee,ee.add(.03),E).mul(H(.2,.4,f.a)).mul(h).mul(x).mul(d.mul(.6).add(.4)).toVar(),te=H(.55,.62,$(X(t.mul(3.1)).add(5.5)).add(Y(m).mul(.08)));y=z(y,z(J(.4,.4,.34),J(.52,.36,.1),te).mul(z(.85,1.1,E)).mul(z(1,.6,g)),k.mul(.6));let j=H(.55,.82,$(q(N(D.xz,q(O.z,O.x.negate())).mul(2.1),D.y.mul(.35)).add(2.2))).mul(m.mul(.7).add(.3)).mul(v).mul(h).mul(x);y=y.mul(Y(j.mul(.38)));let M=U(P(.9985).add(Y(v).mul(.002)).sub(o.mul(.04)),u).mul(H(.15,.3,f.a)).mul(h).mul(d);y=z(y,J(.03,.024,.02),M),y=z(e,y,pe(i,1)),ne=R(T,k.mul(.7)).mul(a)}if(n.weather){let e=H(.52,.8,$(q(k.x.mul(2.4),k.y.mul(.16)).add(1.3)).mul(.75).add($(q(k.x.mul(9.1),k.y.mul(.5)).add(4.4)).mul(.25)));y=y.mul(Y(e.mul(A.mul(d?.2:.14).add(d?.2:.12)).mul(x).mul(a.add(o.mul(1.2)))));let t=H(.25,.75,$(q(k.x.mul(.45),k.y.mul(.3)).add(7.3))).mul(.6).add(.4).mul(o).mul(x).toVar();y=z(y,J(N(y,J(.3,.55,.15))).mul(J(.95,.93,.88)),t.mul(.45)).mul(Y(t.mul(.32)));let n=Y(H(.15,o.mul(1.6).add(.5),S)),r=H(.72,.84,$(X(k.mul(.9)).add(3.3)).mul(.65).add($(X(k.mul(3.7)).add(8.8)).mul(.35)).add(n.mul(.42)).sub(f.a.sub(.5).mul(.2))).mul(o).mul(x).toVar();y=z(y,p.rgb.mul(J(.62,.78,.45)).mul(z(1,.6,g)),r.mul(z(.75,.45,f.a)))}let M=$(q(C.mul(.9),3.1)).mul(.6).add($(q(C.mul(4.3),be.y.mul(.7))).mul(.2)).add(.42).toVar(),re=S.sub(M).add(f.a.sub(.5).mul(.22)).toVar(),ae=Y(H(-.12,.06,re)).mul(x).toVar(),le=Y(H(0,.07,j(re.add(.03)))).mul(x),de=Y(H(.04,.38,S.add($(q(C.mul(11),be.y.mul(11))).sub(.5).mul(.14)))).mul(x);y=y.mul(z(J(1,1,1),J(.74,.77,.72),ae)).mul(Y(le.mul(.1))),y=z(y,y.mul(J(.5,.46,.4)),de.mul(.55));let he=rt(be,B(ve).y.add(Y(f.a).mul(.1))).mul(H(.3,.55,u.x)).mul(Fe).toVar();if(y=z(y,J(...it),he),n.bevel){let e=qe(n.bevel,!!n.chips,i);y=y.mul(e.wear.mul(.12).add(1)).mul(e.chip.mul(.16).add(1)),te&&(y=z(y,E,ie(te(R(e.wear.mul(.75),e.chip)),0,1))),s.normalNode=e.bend(me(m(),q(n.normalScale??1,n.normalScale??1)))}return w&&(s.normalNode=w(me(m(),q(n.normalScale??1,n.normalScale??1)))),s.colorNode=Te(y,1),s.roughnessNode=z(z(h.mul(z(1,.42,g.mul(Y(v)))),.97,R(R(v,l.z),ne)),.66,he),Qe(s,{irradiance:Xe(ve,u),sun:Y(Ye(u)),sky:z(.3,H(0,.5,u.x),Fe),gleam:n.matt?P(.12):void 0}),n.fades?Ne(s,n.fades):s}function et(e,t,n){let r=new T({roughness:n.roughness??1,metalness:0,color:new b(1,1,1)}),i=Ve(),a=He(),o=se(ye),s=ce(ye),c=se(K()),l=ce(K()),u=B(ge).toVar(),d=s.cross(u),f=u.cross(o),p=B(d.mul(c.x).add(f.mul(l.x))),m=B(d.mul(c.y).add(f.mul(l.y))),h=B(ye.negate()),g=Y(H(5,13,L(ye))),_=A(()=>{let t=q(K()).toVar();return te(g.greaterThan(0),()=>{let r=q(N(h,p),N(h,m)).div(R(N(h,u),.32)).mul(n.deep).mul(g).toVar(),i=P(0).toVar();ne(10,()=>{let t=W(e.map,K().sub(r.mul(i))).level(0).a;te(Y(t).lessThanEqual(i),()=>{k()}),i.addAssign(1/10)}),t.subAssign(r.mul(i))}),t})().toVar(),v=W(e.map,_).toVar(),y=W(e.ormMap,_).toVar(),x=W(t.map,K().mul(n.mossScale??1.7)),S=R(i.y,ze(a).mul(.8)),C=z(.4,H(.03,.3,a.x).mul(Y(H(.2,.8,a.y).mul(.92))),Fe),w=H(0,.22,i.x.mul(C).mul(1.5).add(Y(v.a).mul(.4)).add(x.a.mul(.45)).sub(1)),E=z(1-.5*(n.hollow??1),1,H(.05,.45,v.a)),D=v.rgb.mul(Ee().rgb).mul(z(1,.5,S)).mul(E);D=z(D,x.rgb,w),D=z(D,J(.012),i.z.mul(.9)),r.colorNode=Te(D,1),r.roughnessNode=z(P(n.roughness??1).mul(y.g).mul(z(1,.42,S.mul(Y(w)))),.97,R(w,i.z)),r.aoNode=y.r;let O=W(e.normalMap,_).xyz.mul(2).sub(1);return r.normalNode=me(J(O.xy.mul(n.normalScale??1),O.z).mul(.5).add(.5)),Qe(r,{irradiance:Xe(ve,a).mul(z(1-.4*(n.hollow??1),1,H(.05,.5,v.a))),sun:Y(Ye(a)),sky:z(.3,H(0,.5,a.x),Fe),gleam:n.matt?P(.12):void 0}),r}var tt={uSnow:G(0),uSnowLine:G(new c(0,0)),uSnowWinter:G(new c(1e6,60))},nt=e=>R(tt.uSnow,H(tt.uSnowWinter.x,tt.uSnowWinter.x.add(tt.uSnowWinter.y),e.y)),rt=(e,t)=>{let n=nt(e).toVar(),r=tt.uSnowLine,i=Rt(e.xz.mul(.045).add(3.7)),a=$(e.xz.mul(.85)),o=H(r.x,r.x.add(35),e.y).mul(r.y),s=z(1,H(r.x.sub(10),r.x.add(8),e.y),U(.001,r.y));return H(0,.12,z(-1.15,.75,n).add(o).add(t.sub(.8).mul(2.4)).add(i.sub(.5).mul(1.5)).add(a.sub(.5).mul(.35))).mul(U(.001,n)).mul(s)},it=[.79,.83,.9],at={uGrassRange:G(80),uSward:G(new l(.225,.3,.066)),uBare:G(new a(1,1,1,0))},ot=new t(new Float32Array(4),1,1,d,r);ot.magFilter=ot.minFilter=e,ot.generateMipmaps=!1,ot.needsUpdate=!0;var st=W(ot),ct={uLamps:G(new a(0,0,1/8,0)),uLampSize:G(new c(1,1))},lt=!1,ut=8;function dt(e,t,n=!0){if(lt=!!e?.length&&n&&t>0,!lt||!e){ct.uLamps.value.w=0;return}let r=Math.min(...e.map(e=>e[0]))-16,i=Math.min(...e.map(e=>e[2]))-16,a=Math.ceil((Math.max(...e.map(e=>e[0]))-r)/ut)+3,o=Math.ceil((Math.max(...e.map(e=>e[2]))-i)/ut)+3,s=new Float32Array(a*o*4);for(let[t,n,o]of e){let e=(Math.floor((o-i)/ut)*a+Math.floor((t-r)/ut))*4;s[e+3]===0&&s.set([t,n,o,1],e)}ot.dispose(),ot.image={data:s,width:a,height:o},ot.needsUpdate=!0,ct.uLamps.value.set(r,i,1/ut,t),ct.uLampSize.value.set(a,o)}var ft=(e,t)=>{let n=ct.uLamps,r=ct.uLampSize,i=F(e.xz.sub(n.xy).mul(n.z)).toVar(),a=P(0);for(let n=-1;n<=1;n++)for(let o=-1;o<=1;o++){let s=st.load(de(ie(i.add(q(o,n)),q(0,0),r.sub(1)))).toVar(),c=s.xyz.sub(e),l=R(N(c,c),.01),u=ie(Y(l.div(64)),0,1),d=z(1,.06,H(-.2,1.6,e.y.sub(s.y)));a=a.add(s.w.mul(u.mul(u)).mul(d).div(l.mul(.6).add(1)).mul(R(N(t,c.mul(l.inverseSqrt())),0).mul(.85).add(.15)))}return J(1,.6,.28).mul(a).mul(n.w)},pt=new t(new Float32Array(4),1,1,d,r);pt.magFilter=pt.minFilter=e,pt.generateMipmaps=!1,pt.needsUpdate=!0;var mt=W(pt),ht={uPave:G(new a(0,0,1,0)),uPaveSize:G(new c(1,1)),uSun:G(new l(.5,.6,.6)),uPaveTurn:G(new a(0,0,0,0)),uPaveRot:G(new c(1,0))};function gt(e,t=!0,n){_t=!!e&&t,ht.uPaveTurn.value.set(n?.u??0,n?.v??0,n?.hx??0,n?.hz??0),ht.uPaveRot.value.set(Math.cos(n?.turn??0),Math.sin(n?.turn??0)),!e||!t?ht.uPave.value.set(0,0,1,0):(pt.dispose(),pt.image={data:e.data,width:e.nx,height:e.nz},pt.needsUpdate=!0,ht.uPave.value.set(e.x0,e.z0,1/e.cell,1),ht.uPaveSize.value.set(e.nx,e.nz))}var _t=!1,vt=e=>{if(!_t)return{c:e.x.negate(),a:e.y,d:q(0,1),e:q(-1,0),id:P(0)};let t=ht.uPave,n=ht.uPaveSize,r=ht.uPaveTurn,i=ht.uPaveRot,a=e.sub(r.xy),o=q(r.z.add(i.x.mul(a.x)).add(i.y.mul(a.y)),r.w.sub(i.y.mul(a.x)).add(i.x.mul(a.y))).toVar(),s=e=>q(i.x.mul(e.x).sub(i.y.mul(e.y)),i.y.mul(e.x).add(i.x.mul(e.y))),c=o.sub(t.xy).mul(t.z).toVar(),l=F(c).toVar(),u=c.sub(l).toVar(),d=e=>mt.load(de(ie(e,q(0,0),n.sub(1)))),f=d(F(c.add(.5))).w.toVar(),p=q(0,0),m=q(0,0),h=P(0);for(let[e,n]of[[0,0],[1,0],[0,1],[1,1]]){let r=l.add(q(e,n)),i=d(r).toVar(),a=o.sub(r.div(t.z).add(t.xy)),s=q(ae(i.z),Se(i.z)),c=q(s.y.negate(),s.x),g=(e?u.x:Y(u.x)).mul(n?u.y:Y(u.y)).mul(U(j(i.w.sub(f)),.5));p=p.add(q(i.y.add(N(a,c)),i.x.add(N(a,s))).mul(g)),m=m.add(s.mul(g)),h=h.add(g)}let g=U(.5,f).mul(t.w).toVar(),_=p.div(R(h,1e-6)).toVar(),v=B(m.add(q(1e-6,0))).toVar();return{c:z(e.x.negate(),_.x,g),a:z(e.y,_.y,g),d:z(q(0,1),s(v),g),e:z(q(-1,0),s(q(v.y.negate(),v.x)),g),id:f.mul(g)}},X=e=>q(e.x.mul(.8).sub(e.y.mul(.6)),e.x.mul(.6).add(e.y.mul(.8))),yt=(e,t,n)=>{let r=F(e).toVar(),i=e=>e.add(Q(q(e,t)).sub(.5).mul(P(n).mul(2))),a=i(r).toVar(),o=i(r.add(1)).toVar(),s=e.lessThan(a),c=e.greaterThanEqual(o),l=V(s,i(r.sub(1)),V(c,o,a)).toVar(),u=V(s,a,V(c,i(r.add(2)),o)).toVar();return{k:V(s,r.sub(1),V(c,r.add(1),r)),at:e.sub(l).div(u.sub(l)),size:u.sub(l)}},bt=(e,t,n,r)=>{let i=z(.14,.55,n),a=z(.17,.9,n),o=I(e.div(2.2).add(.5)).sub(.5),s=yt(t.sub(r.mul(1).mul(P(.25).sub(o.mul(o)))).div(i),P(17.31),z(.2,.3,n)),c=yt(e.div(a).add(Q(q(s.k,5.17)).mul(9.7)),s.k.add(31.7),z(.32,.36,n)),l=c.at.toVar(),u=s.at.toVar();return{id:q(c.k,s.k),ex:pe(l,Y(l)).mul(c.size).mul(a),ez:pe(u,Y(u)).mul(s.size).mul(i),lx:l,lz:u}},xt=(e,t,n,r,i)=>{let a=bt(e.x,e.y,t,n),o=Q(a.id.add(q(r.mul(13.1),.5))).toVar(),s=z(.028,z(.035,.09,o),t),c=a.ex.lessThan(s).and(a.ez.lessThan(s)),l=$(X(e.mul(z(41,17,t))).add(o.mul(17))).sub(.5).mul(z(.014,.012,t)).mul(i);return{sto:a,edge:V(c,s.sub(L(q(s.sub(a.ex),s.sub(a.ez)))),pe(a.ex,a.ez)).add(l).toVar(),inCorner:c,rc:s,tone:o}},St=(e,t,n)=>{let r=H(n.mul(.5),n.add(z(.026,.03,t)),e.edge);return z(.18,z(.8,1,Y(e.sto.lx.sub(.5).mul(e.sto.lx.sub(.5)).add(e.sto.lz.sub(.5).mul(e.sto.lz.sub(.5))).mul(2))).mul(z(1,z(.72,1,e.tone),t)),r)},Ct=(e,t,n,r,i,a)=>{let o=e.div(t),s=F(o),c=I(o),l=q(Q(s.add(a+1.7)),Q(s.add(a+3.1))).mul(.5).add(.25),u=z(r/t,i/t,Q(s.add(a+5.3)));return Y(H(.75,1,L(c.sub(l)).div(u).add($(X(e.mul(90).add(a))).sub(.5).mul(.35)))).mul(U(Q(s.add(a)),n))};function wt(e,t,n,r,i,a,o=2.3,s=`rect`){let c=new T({roughness:.96,metalness:0,color:new b(1,1,1)}),l=Ve(),u=He(),d=be.xz,f=L(ye),p=H(70,260,f).mul(5),m=t=>W(e.map,t),h=m(d.div(41).add(.37)).a,g=m(d.div(9.7).add(.11)).a,_=m(d.div(5.3).add(.61)).a.sub(.5),v=j(l.x.sub(100).add(_.mul(.34))).add(g.sub(.5).mul(.3)),y=Y(H(3,8,ue(l.x).div(L(ue(d)).add(1e-4)))).toVar(),x=U(150,l.x).mul(y),S=U(50,l.x).mul(U(l.x,150)).mul(y),C=U(l.w,-.5),w=U(l.w,-1.5),E=l.x.negate().sub(300).toVar(),D=H(-.04,.04,E).mul(U(l.x,-250)).toVar(),O=J(0,0,0).toVar(),ee=J(0,0,1).toVar(),M=P(.9).toVar(),oe=P(1).toVar(),le=P(0).toVar(),de=L(ue(d)).mul(1.2).add(.002).toVar(),fe=Y(H(.3,1.6,E)).toVar(),ge=A(()=>(O.assign(J(0,0,0)),ee.assign(J(0,0,1)),M.assign(.9),oe.assign(1),le.assign(0),te(D.greaterThan(0),()=>{let e=vt(d),t=U(.5,e.id).mul(U(e.id,1e3)),n=t.mul(U(.5,Q(q(e.id,2.71)))).mul(Y(C)),r=Y(H(z(16,36,C),z(55,130,C),f)).toVar(),i=z(.0105,.006,C),a=Y(H(7,13,f)).mul(U(.01,D)).mul(Y(w)).toVar(),o=z(.024,.012,C),s=t=>St(xt(t,C,n,e.id,P(1)),C,i),c=A(()=>{let t=q(e.c,e.a),n=q(t).toVar();return te(a.greaterThan(0),()=>{let r=B(re.sub(be)),i=r.xz.div(R(r.y,.22)),c=q(N(i,e.e),N(i,e.d)).mul(o).mul(a).toVar(),l=P(0).toVar(),u=P(0).toVar();ne(8,()=>{te(Y(s(t.sub(c.mul(l)))).lessThanEqual(l),()=>{k()}),u.assign(l),l.addAssign(1/8)});let d=u.add(l).mul(.5);l.assign(V(Y(s(t.sub(c.mul(d)))).lessThanEqual(d),d,l)),n.assign(t.sub(c.mul(l)));let f=ht.uSun;te(f.y.greaterThan(.05),()=>{let t=f.xz.div(R(f.y,.12)),r=q(N(t,e.e),N(t,e.d)).mul(o).toVar(),i=s(n).add(.03).toVar();for(let e of[.2,.45,.75,1]){let t=R(Y(i),.05).mul(e);oe.assign(pe(oe,H(-.04,.06,i.add(t).sub(s(n.add(r.mul(t)))))))}oe.assign(z(1,oe,a))})}),n})().toVar(),l=xt(c,C,n,e.id,r),u=l.sto,p=l.edge,m=l.inCorner,_=l.rc,v=l.tone,y=Q(u.id.add(q(7.3,e.id.mul(3.7)))).toVar(),b=Q(u.id.add(q(1.7,e.id.add(9.1)))).toVar(),x=Y(H(i,i.add(de),p)).mul(r).add(Y(r).mul(.1)).toVar(),S=H(1.2,2.8,E).mul(t).toVar();O.assign(A(()=>{let e=z(V(b.lessThan(.3),J(.96,.97,1.02),V(b.lessThan(.5),J(1.12,.97,.9),V(b.lessThan(.65),J(1,.8,.72),V(b.lessThan(.82),J(.74,.79,.86),J(1.2,1.17,1.1))))),V(b.lessThan(.35),J(.93,.96,1.02),V(b.lessThan(.7),J(1.07,1,.9),V(b.lessThan(.88),J(.8,.8,.82),J(1.12,1.08,1)))).mul(z(J(.97,.99,1.02),J(1.03,1,.97),y)),C),t=q(v.mul(37.1),y.mul(53.7)),n=c,a=Y(H(3,9,f)),o=H(.25,.75,$(X(n.mul(71)).add(t.yx))).mul(.6).add(H(.3,.7,$(X(n.mul(-43)).add(t))).mul(.4)),s=H(.25,.75,$(X(n.mul(z(11,4.5,C))).add(t))),l=H(.2,.8,$(X(n.mul(z(3.1,1.3,C))).add(t.mul(1.3)))),d=z(.8,1,H(.01,z(.05,.14,C),p)),m=z(1,z(.82,1.16,o),a.mul(.8).add(.2)).mul(z(.84,1.1,s)).mul(z(.8,1.08,l)).mul(d),_=z(1,1.07,S.mul(H(.02,.05,p))),w=Y(S.mul(.8)).mul(C),T=Ct(n,.13,w.mul(z(.18,.4,fe)),.016,.048,11).mul(a.mul(.6).add(.4)),E=Ct(n,.09,w.mul(.07),.005,.014,27),D=y.mul(3.1416),O=Y(H(.003,.009,j(N(q(u.lx.sub(.5),u.lz.sub(.5)),q(ae(D),Se(D))).sub(v.sub(.5).mul(.5)).add($(X(n.mul(19))).sub(.5).mul(.06))))).mul(U(Q(u.id.add(q(5.5,1.3))),.09)).mul(C).mul(r).mul(.7),ee=Ee().rgb.mul(z(J(1,1,1),e.mul(z(z(.82,1.14,v),z(.76,1.18,v),C)).mul(m).mul(_),r)).mul(z(.9,1.08,h)).mul(z(J(1,1,1),J(1.12,1.15,.98),T.mul(.7))).mul(Y(E.mul(.35))).mul(Y(O.mul(.6))),k=z(J(.2,.18,.15),J(.4,.35,.28),$(X(n.mul(23)))).mul(z(.6,.85,S)).mul(z(.55,1,H(0,i,p))),A=H(.45,.75,g.add(h.sub(.5).mul(.8)).add(fe.mul(.35)).sub(S.mul(.4)));return z(ee,z(z(k,ee.mul(J(.32,.3,.27)),C),J(.05,.075,.03),A.mul(.75)),x)})()),ee.assign(A(()=>{let t=z(.026,.03,C),n=z(.013,.005,C),a=ie(p.sub(i).div(t),0,1),o=a.mul(Y(a)).mul(6).div(t).mul(n).mul(U(i,p)).mul(r).toVar(),s=V(u.lx.lessThan(.5),P(-1),P(1)),c=V(u.lz.lessThan(.5),P(-1),P(1)),l=V(m,B(q(s.mul(_.sub(u.ex)),c.mul(_.sub(u.ez))).add(1e-5)),V(u.ex.lessThan(u.ez),q(s,0),q(0,c))),d=q(u.lx.sub(.5),u.lz.sub(.5)).mul(z(.16,.035,C)),f=q(Q(u.id.add(q(41.3,2.9))),Q(u.id.add(q(3.1,61.7)))).sub(.5).mul(z(.12,.07,C)),h=l.mul(o).add(d.add(f).mul(r).mul(Y(x)));return J(e.e.mul(h.x).add(e.d.mul(h.y)),1)})()),M.assign(z(z(z(.66,.5,S),.95,x),z(.82,.6,S),C));let T=H(.29,.23,$(X(c.div(3.7)).add(8.3)).mul(.75).add($(X(c.mul(.9)).add(4.1)).mul(.25)).sub(S.mul(.04)));le.assign(R(x.mul(z(.35,.2,C)),T))}),O))().toVar(),_e=j(l.x.sub(200)).add(_.mul(.22)).toVar(),xe=Y(H(.22,.5,_e.add(g.sub(.5).mul(.25)))).mul(x).toVar(),Ce=Y(H(0,.34,j(v.sub(.58)).sub(.2).sub(_.mul(.14)))).toVar(),we=Y(H(0,.16,j(v.sub(.58)).sub(.08).sub(_.mul(.08)))).mul(S).toVar(),G=Se(d.y.mul(.9).add(Se(d.y.mul(.31)).mul(2.2))),K=R(V(S.greaterThan(.5),R(l.z,R(Ce,Ue(-.15,-.35,G).mul(Y(H(.25,.5,v))))),l.z),xe.mul(.85)).toVar(),De=R(l.y,ze(u).mul(.7)),Oe=l.w,je=R(H(.2,.55,De.add(g.sub(.5).mul(.3))),at.uBare.w.mul(H(.25,.6,g.add(h.sub(.5).mul(.6))).mul(.6).add(.4))).toVar(),Me=Y(H(6,14,f)),Pe=se(d),Ie=ce(d),Le=se(v),Be=ce(v),We=Pe.x.mul(Ie.y).sub(Pe.y.mul(Ie.x)),Ge=We.add(V(We.greaterThanEqual(0),P(1e-12),P(-1e-12))),Ke=q(Le.mul(Ie.y).sub(Be.mul(Pe.y)),Pe.x.mul(Be).sub(Ie.x.mul(Le))).div(Ge),qe=Ke.mul(pe(1,P(1.2).div(R(L(Ke),1e-4)))).toVar(),Je=.07,Ze=e=>Y(H(.06,.3,j(e.sub(.58)).sub(_.mul(.1)))).mul(S).mul(Je),$e=A(()=>{let e=q(d).toVar();return te(Me.greaterThan(0).and(K.greaterThan(.04)),()=>{let r=B(re.sub(be)),i=z(.022,.05,je).mul(H(.04,.4,K)).toVar(),a=i.add(S.mul(Je)).toVar(),o=r.xz.div(R(r.y,.3)).mul(a).mul(Me).toVar(),s=P(0).toVar();ne(8,()=>{let e=d.sub(o.mul(s));te(Y(z(W(t.map,e.mul(1.5)).level(0).a,W(n.map,e.mul(.62)).level(0).a,je)).mul(i).add(Ze(v.add(N(qe,e.sub(d))))).div(R(a,1e-4)).lessThanEqual(s),()=>{k()}),s.addAssign(1/8)}),e.subAssign(o.mul(s))}),e})().toVar(),et=v.add(N(qe,$e.sub(d))).toVar(),tt=qe.mul(Ze(et.add(.02)).sub(Ze(et.sub(.02))).div(.04)).mul(Y(H(30,80,f))).toVar(),ot=$e.mul(o),st=z(W(e.map,ot).bias(p),W(e.map,$e.yx.mul(.83).add(.29)).bias(p),.45).toVar(),ct=W(t.map,$e.mul(1.5)).bias(p),lt=W(n.map,$e.mul(.62)).bias(p),ut=W(r.map,$e.mul(1.7)).bias(p),dt=z(ct.a,lt.a,je),ft=H(.4,.6,K.mul(1.12).add(g.sub(.5).mul(.55)).add(dt.sub(st.a).mul(.35))).toVar(),pt=H(.4,.62,Oe.add(h.sub(.5).mul(.5)).add(ut.a.sub(st.a).mul(.3))).mul(Y(ft)).toVar(),mt=Ee().rgb.mul(st.rgb).mul(z(.74,1.3,h)),gt=z(mt,J(N(mt,J(.3,.55,.15))),.22),_t=m(d.div(23).add(.71)).a,yt=t=>W(e.map,t.div(6.1).add(.19)).a.add(g.sub(.5).mul(.4)),bt=m($e.div(3.7).add(.83)).a,wt=z(gt,gt.mul(J(1.5,1.22,.7)),H(.55,.8,g).mul(.34));wt=z(wt,wt.mul(J(.62,.8,.86)),H(.5,.72,bt).mul(.5)),wt=z(wt,ct.rgb.mul(J(.5,.46,.4)),Ue(.4,.2,st.a.add(bt.sub(.5).mul(.4))).mul(.55)).toVar();let Tt=H(.35,.7,_t.add(yt(d)).mul(.6)),Et=z(ct.rgb.mul(J(.6,.57,.52)),lt.rgb.mul(.62),je).mul(z(.84,1.14,h)).mul(z(1,.68,Tt)).mul(at.uBare.xyz),Dt=W(i.map,$e.mul(1.15)).bias(p).toVar(),Ot=S.mul(Y(H(1.1,2.4,v))).mul(.14).add(x.mul(Y(H(.4,1.6,_e))).mul(.3)),kt=H(.5,.72,_t.mul(.7).add(g.mul(.45)).add(bt.sub(.5).mul(.35)).add(Ot).sub(De.mul(.7)).sub(.08).add(Dt.a.sub(.4).mul(.3))).mul(Y(pt)).toVar();wt=z(wt,Dt.rgb.mul(Ee().rgb.mul(1.2).add(.24)).mul(z(.8,1.1,h)),kt.mul(.85));let At=H(at.uGrassRange.mul(.55),at.uGrassRange.mul(2.2),f).toVar(),jt=Ee().rgb.mul(at.uSward).mul(1.68).mul(z(.9,1.1,g)).mul(z(.86,1.12,h));wt=z(wt,jt,At.mul(.85)).toVar();{let e=B(ve),t=$(d.mul(.045).add(3.3)).toVar(),n=H(.15,.75,e.z.mul(.5).add(.25).add(t.sub(.5).mul(.7)).sub(De.mul(.5))).toVar(),r=H(.5,.85,$(d.mul(.021).add(7.9)).add(De.mul(.4))).toVar(),i=H(.6,.7,$(d.mul(.017).add(11.1)).mul(.7).add(t.mul(.3))).mul(n).mul(H(.02,.12,Y(e.y))).toVar(),a=wt.mul(t.mul(.24).add(.88));a=z(a,a.mul(J(.74,.88,.72)),r.mul(.6)),a=z(a,a.mul(J(1.2,1.08,.78)).add(J(.016,.01,0)),n.mul(.5)),a=z(a,J(.16,.14,.06).mul(z(.85,1.1,h)),i.mul(.65)),wt=z(wt,a,At).toVar()}let Mt=W(a.map,$e.mul(.9)).bias(p),Nt=H(.55,.78,W(e.map,d.div(7.3).add(.53)).a.add(De.mul(.45)).add(Oe.mul(.25)).sub(kt.mul(.4))).mul(Y(pt)).toVar();wt=z(wt,Mt.rgb.mul(J(.62,.72,.5)),Nt.mul(.7));let Z=z(wt,ut.rgb.mul(z(.6,.85,g)),pt);Z=z(Z,wt.mul(1.25),ft.mul(Y(ft)).mul(1.4)),Z=z(Z,Et,ft);let Pt=R(Re,H(.2,.6,l.y)).toVar(),Ft=W(n.map,$e.mul(3.6).add(.53)).bias(p).toVar(),It=z(z(Et.mul(1.45),J(N(Et,J(.3,.55,.15))).mul(1.5),.3).add(J(.022,.02,.016)),Ft.rgb.mul(J(1.05,1,.94)).mul(at.uBare.xyz),H(.55,.78,Ft.a).mul(.65));Z=z(Z,z(It,Z.mul(J(.58,.54,.5)),Pt),we.mul(ft)),Z=z(Z,Z.mul(1.18),S.mul(ft).mul(Y(Pt)).mul(Y(we))),yt(d);let Lt=Re.mul(.09),Rt=W(e.map,d.div(6.1).add(.19)).bias(2.5).a.add(g.sub(.5).mul(.4)).toVar(),zt=H(P(.535).sub(Lt),P(.6).sub(Lt),Rt).mul(R(we.mul(z(.25,1,R(Re,H(.2,.6,l.y)))),ft.mul(Re).mul(.7))).mul(Y(je)).toVar(),Bt=H(.44,.555,Rt).mul(we).toVar();Z=z(Z,Z.mul(.6),Bt.mul(z(.2,.6,Pt))),Z=z(Z,J(.055,.045,.032),zt.mul(.85));let Vt=x.mul(Y(H(.38,.62,_e.add(g.sub(.5).mul(.12))))).mul(at.uBare.w).toVar();Z=z(Z,Z.mul(J(.66,.64,.62)).add(ct.rgb.mul(.1)),Vt.mul(.85)),Z=z(Z,Z.mul(1.22),Vt.mul(Y(H(.05,.2,_e))).mul(.5));let Ht=R(R(S.mul(Y(H(.8,2.2,v))),xe),D.mul(H(.5,1.8,E)).mul(.9)).toVar(),Ut=rt(be,B(ve).y).mul(Y(Ht.mul(z(1,.25,H(.4,.9,nt(be)))))).toVar(),Wt=d.mul(4.3).add(.37),Gt=z(W(n.map,Wt).bias(p).rgb,J(.5,.47,.41),.35).mul(J(1.3,1.24,1.1)).mul(z(.9,1.06,h)).mul(z(.82,1,H(0,.4,E))).toVar(),Kt=le.mul(H(.1,.45,De)).mul(D).mul(Y(w)).toVar();Z=z(Z,z(ge.mul(z(1,.7,Kt)),Gt,w),D),Z=z(Z.mul(z(1,.52,De)),z(J(...it).mul(z(.94,1.04,h)),J(.5,.49,.47),Ht.mul(.55)),Ut),c.colorNode=Te(Z,1),c.roughnessNode=z(z(P(.96),.94,ft).mul(z(1,.4,De.mul(ft))).mul(z(1,.82,we.mul(ft))).mul(z(1,.7,Bt)),.09,zt);{let r=W(e.normalMap,ot).bias(p).xyz.mul(2).sub(1),a=W(t.normalMap,$e.mul(z(1.5,.31,je))).bias(p).xyz.mul(2).sub(1),o=Y(pt.mul(.6)),s=W(i.normalMap,$e.mul(1.15)).bias(p).xyz.mul(2).sub(1),l=z(z(r.mul(J(o,o,1)),s,kt.mul(.8)),a,ft).add(J(tt.mul(ft),0)),u=z(1,je.mul(1.2).add(1.15),ft).mul(Y(zt)),m=(e,t)=>{let n=q(d.x.mul(.8).add(d.y.mul(.35)),d.y.mul(2.6).sub(d.x.mul(.5))).mul(e);return q($(n.add(q(t,0))).sub($(n.sub(q(t,0)))),$(n.add(q(0,t))).sub($(n.sub(q(0,t))))).div(t*2)},h=m(.9,.08).mul(.16).add(m(.16,.05).mul(.35)).add(m(2.7,.03).mul(.05).mul(Y(H(6,18,f)))).mul(Y(H(20,90,f))).toVar(),g=.003,_=W(n.map,Wt).bias(p).a,v=J(_.sub(W(n.map,Wt.add(q(g,0))).bias(p).a).mul(4),_.sub(W(n.map,Wt.add(q(0,g))).bias(p).a).mul(4),1),y=z(J(l.xy.mul(u),l.z),z(z(ee,J(0,0,1),Kt),v,w),D),b=J(y.xy.add(ke(be.xz,Re.mul(R(zt,Kt)))),y.z);c.normalNode=me(J(b.xy.mul(Y(Ut.mul(.85))).add(h.mul(Ut)),b.z).mul(.5).add(.5))}let qt=U(.992,I(Se(N(F(be.mul(26)),J(12.9898,78.233,37.719))).mul(43758.5453))).mul(Y(H(4,14,f))).toVar();return c.roughnessNode=z(z(c.roughnessNode,z(z(M.mul(z(1,.6,De)),.07,Kt),.95,w),D),z(.66,.08,qt),Ut),c.userData.mirror=Ae(he,R(R(R(zt,Kt),De.mul(D).mul(Y(w)).mul(.75)),De.mul(ft).mul(.2)).mul(Y(Ut))),Qe(c,{irradiance:Xe(ve,u),sun:Y(Ye(u)).mul(z(1,oe,D)),sky:z(.3,H(0,.5,u.x),Fe),gleam:z(R(R(z(.12,.7,De.mul(ft)),R(zt.mul(1.15),Kt.mul(.85))),De.mul(D).mul(Y(w)).mul(.65)),.55,Ut)}),Ne(c,`near`,s)}function Tt(e,t){let n=new T({roughness:.7,metalness:0,color:new b(1,1,1)}),r=Ve(),i=He(),a=be,o=a.xz,s=L(ye),c=H(70,260,s).mul(5),l=B(ve).y,u=W(e.map,o.div(41).add(.37)).a,d=W(e.map,o.div(9.7).add(.11)).a,f=q(a.x.mul(.8).sub(a.z.mul(.6)),a.x.mul(.6).add(a.z.mul(.8))),p=$(f.mul(.85)).mul(.6).add($(f.yx.mul(2.3).add(5.3)).mul(.4)),m=u.mul(.65).add(d.mul(.35)),h=H(0,.12,z(-1.15,.75,tt.uSnow).add(l.sub(.8).mul(2.4)).add(m.sub(.5).mul(1.5)).add(p.sub(.5).mul(.35))).mul(U(.001,tt.uSnow)).toVar(),g=a.y.add(u.mul(34)).add(o.x.mul(.06)).div(7).toVar(),_=z(Q(q(F(g),3)),.5,H(.25,.8,ue(g))),v=z(W(t.map,o.mul(.62)).bias(c).rgb,W(t.map,o.mul(.13).add(.31)).bias(c).rgb,.5),y=Ee().rgb.mul(J(.62,.6,.58)).mul(_.mul(.5).add(.62)).mul(N(v,J(.3,.5,.2)).mul(.9).add(.45)).mul(d.mul(.3).add(.85)).toVar(),x=ie(r.x,0,1).toVar(),S=q(r.y,r.z),C=q(S.y.negate(),S.x),w=Q(q(F(N(o,C).div(4.8)),7)).toVar(),E=N(o,C).div(.06),D=Y(H(.08,.22,ue(E))).toVar(),O=Se(I(E).mul(Math.PI*2)).mul(D).toVar();n.colorNode=Te(z(y,J(...it).mul(z(.94,1.04,u)).mul(z(1,w.mul(.05).add(.975).add(O.mul(.015)),x)),h),1);{let e=e=>It(q(o.x.mul(.8).add(o.y.mul(.35)),o.y.mul(2.6).sub(o.x.mul(.5))).mul(e));n.normalNode=me(J(z(A(()=>{let t=q(0,0).toVar();return te(s.lessThan(90),()=>{t.assign(e(.9).mul(.16).add(e(.16).mul(.35)).add(e(2.7).mul(.05).mul(Y(H(6,18,s)))).mul(Y(H(20,90,s))))}),t})().toVar(),C.mul(ae(I(E).mul(Math.PI*2)).mul(.12).mul(D)),x).mul(h).add(q(d.sub(.5).mul(.15)).mul(Y(h))),1).mul(.5).add(.5))}let ee=U(z(.992,.997,x),I(Se(N(F(a.mul(26)),J(12.9898,78.233,37.719))).mul(43758.5453))).mul(Y(H(4,14,s))).toVar();return n.roughnessNode=z(P(.95),z(z(.66,.58,x),.08,ee),h),Qe(n,{irradiance:Xe(ve,i),sun:Y(Ye(i)),sky:z(.3,H(0,.5,i.x),Fe),gleam:z(.12,.55,h)}),n}function Et(){let e=new T({roughness:.95,metalness:0,vertexColors:!0,color:new b(1,1,1)}),t=B(E);return Qe(e,{irradiance:Ie.mul(P(.8).add(t.y.mul(.2))).mul(1.9)}),e}var Dt={uGlow:G(1)};function Ot(){let e=new T({roughness:.25,metalness:0,vertexColors:!0,color:new b(1,1,1)});return e.colorNode=Ee().mul(.12),e.emissiveNode=Ee().mul(Dt.uGlow),e}var kt={uLit:G(1)};function At(){let e=new T({roughness:.2,metalness:0,vertexColors:!0,color:new b(1,1,1)}),t=Ee();e.colorNode=t.mul(.05);let n=Se(we.mul(5.3).add(t.x.mul(91))).mul(Se(we.mul(2.3).add(t.y.mul(57)))).mul(.07).add(1);return e.emissiveNode=t.mul(kt.uLit).mul(n),e}function jt(e=!1){let t=new T({roughness:.05,metalness:0,color:new b(.55,.62,.64),vertexColors:e,transparent:!0,opacity:e?.32:.16,depthWrite:!1}),n=H(Mt.uSolidNear,Mt.uSolidFar,L(ye)).toVar();if(t.opacityNode=z(P(e?.32:.16),P(1),n),e){let e=Ee();t.colorNode=z(e.mul(.05).add(.25),e.mul(.05),n),t.emissiveNode=e.mul(kt.uLit).mul(z(.6,.9,n))}else t.colorNode=z(J(.55,.62,.64),J(.06,.06,.06),n);return t}var Mt={uSolidNear:G(30),uSolidFar:G(45)};function Nt(e){let t=new T({color:e.color,roughness:e.roughness,metalness:e.metalness,emissive:e.emissive??new b(0,0,0),emissiveIntensity:e.emissiveIntensity??1});return Qe(t,{irradiance:J(.05,.045,.04),sky:P(0)}),t}var Z={uRockBroad:G(.8),uRockFacet:G(0),uRockWorn:G(0),uShaftTop:G(new a),uShaftUp:G(new l(0,1,0)),uShaftSun:G(new l)};function Pt(e,t,n={}){let r=new T({roughness:1,metalness:0,color:new b(1,1,1)}),i=Ve(),a=He(),o=be,s=B(ve),c=n.scale??.3,l=n.normalScale??1.4,u=n.dip??[.05,.03],d=Z.uRockFacet,f=Z.uRockWorn,p=Z.uRockBroad,m=Z.uShaftTop,h=Z.uShaftUp,g=Z.uShaftSun,_=xe(j(s),J(5)),v=_.div(_.x.add(_.y).add(_.z)).toVar(),y=o.zy.mul(c),x=o.xz.mul(c),S=o.xy.mul(c),C=H(110,320,L(ye)).mul(6),w=(e,t,n=C)=>W(e,t).bias(n),E=w(e.map,y).mul(v.x).add(w(e.map,x).mul(v.y)).add(w(e.map,S).mul(v.z)).toVar(),D=w(e.map,q(o.x.add(o.z.mul(.71)),o.y.mul(.9).add(o.z.mul(.37))).mul(c*.11),C.mul(.6)).toVar(),O=B(se(o).cross(ce(o))),ee=V(N(O,s).lessThan(0),O.negate(),O),k=Y(H(45,120,L(ye))),A=d.mul(k),te=Y(N(ee,s)).mul(A),ne=Y(H(.4,.75,j(s.y))),M=E.rgb.mul(z(J(.8,.79,.8),J(1.2,1.17,1.1),H(.25,.75,D.a))),re=W(e.map,q(o.x.add(o.z.mul(.71)),o.y.mul(.9).add(o.z.mul(.37))).mul(c*.11)).bias(R(C,4.5)).toVar(),ie=o.y.add(N(o.xz,q(u[0],u[1]))).add(re.r.sub(.5).mul(1.5)).toVar(),ae=i.w.mul(ne).mul(z(1,H(.3,.6,D.a),f.mul(.75))).toVar(),oe=o.x.add(o.z.mul(.6)),le=(e,t)=>{let n=ie.div(e).add(t*3.7).toVar(),r=n.add(Se(n.mul(1.9).add(re.g.mul(5))).mul(.3)).add(Se(n.mul(.83).add(1.3)).mul(.26)).toVar(),i=Y(H(.2,.55,ue(r))).toVar(),a=I(r).toVar(),o=z(.72,1.14,I(Se(F(r).mul(91.7)).mul(43758.5))),s=F(r.add(.5)).toVar(),c=I(Se(s.mul(57.3)).mul(24634.6)).toVar(),l=H(.4,.8,c).mul(H(.42,.6,$(q(oe.mul(.09/e),s.mul(7.13))))).toVar(),u=I(c.mul(7.31)).toVar(),d=pe(a,Y(a)).div(z(.1,.3,u).mul(Math.sqrt(.3/e))).toVar();return{large:i,tone:o,line:z(1,H(0,1,d),l).toVar(),dark:z(.62,z(.86,.5,u),f),lip:d.mul(Y(d)).mul(4).mul(U(d,1)).mul(V(a.lessThan(.5),1,-1)).mul(l)}},de=le(.3,0),fe=le(1.4,1),me=le(6.5,2),he=ae.mul(de.large).toVar(),ge=ae.mul(fe.large).toVar(),_e=ae.mul(me.large).toVar(),we=z(1,fe.line,Y(de.large.mul(.8))).toVar(),G=z(1,me.line,Y(fe.large.mul(.8))).toVar();M=M.mul(z(1,de.tone.mul(z(de.dark,1,de.line)),he)).mul(z(1,z(1,fe.tone,.6).mul(z(fe.dark,1,we)),ge)).mul(z(1,z(1,me.tone,.45).mul(z(me.dark,1,G)),_e));let K=de.lip.mul(he).add(fe.lip.mul(ge).mul(Y(de.large.mul(.8)))).add(me.lip.mul(_e).mul(Y(fe.large.mul(.8))).mul(1.3)).mul(z(.35,1,f)).toVar(),De=z(.45,1,H(.08,.5,E.a)).mul(z(1,z(z(.65,.5,f),1,de.line),he)).mul(z(1,z(.6,1,we),ge)).mul(z(1,z(.6,1,G),_e)).toVar(),Oe=W(e.map,q(o.z.mul(.37),o.y.mul(.03))).a.mul(v.x).add(W(e.map,q(o.x.mul(.37),o.y.mul(.03).add(.5))).a.mul(v.z)),ke=z(W(e.map,q(o.z.mul(.043),o.y.mul(.007).add(.31))).a.mul(v.x).add(W(e.map,q(o.x.mul(.043),o.y.mul(.007).add(.77))).a.mul(v.z)),Oe,Y(H(30,100,L(ye)))).toVar(),Ae=H(.5,.72,ke).mul(ne).mul(i.w.mul(.65).add(.35)).toVar(),je=H(.62,.8,D.r.add(D.a).mul(.5).add(ke.sub(.5).mul(.5))).mul(ne).mul(f).toVar();M=M.mul(z(J(1),z(J(.56,.53,.5),J(.7,.7,.72),f),Ae.mul(z(.75,.6,f)))),M=M.mul(z(J(1),J(1.1,.83,.6),je.mul(.45))),M=M.mul(z(1,1.2,H(.5,.28,ke).mul(ne).mul(f)));let Me=Y(H(25,80,L(ye))).mul(ne).mul(f).toVar(),Pe=(t,n)=>W(e.map,q(t.mul(.55),o.y.mul(.045).add(n))).a,Ie=Pe(o.z.add(.05),0).sub(Pe(o.z.sub(.05),0)).mul(v.x).toVar(),Le=Pe(o.x.add(.05),.5).sub(Pe(o.x.sub(.05),.5)).mul(v.z).toVar(),Re=Pe(o.z,0).mul(v.x).add(Pe(o.x,.5).mul(v.z));M=M.mul(z(1,z(.86,1.06,H(.3,.7,Re)),Me.mul(v.x.add(v.z))));let Be=R(R(i.y,Ae.mul(.25)),ze(a).mul(.9)).toVar(),Ue=V(v.x.greaterThan(v.z),y,S).mul(5.5),We=z(W(t.map,Ue),W(t.map,x.mul(5.5)),v.y),Ge=z(.4,H(.03,.3,a.x).mul(Y(H(.2,.8,a.y).mul(.92))),Fe),Ke=H(0,.22,i.x.mul(Ge).mul(1.5).add(Y(E.a).mul(.4)).add(We.a.mul(.45)).sub(1)).toVar();M=M.mul(te.mul(.7).add(1));let Je=R(rt(o,s.y.add(Y(E.a).mul(.12))).mul(Y(R(i.z,0))),H(-.3,-.8,i.z).mul(U(.5,nt(o)))).toVar();r.colorNode=Te(z(z(Ee().rgb.mul(M).mul(z(1,.5,Be)),We.rgb,Ke),J(...it).mul(z(.9,1.02,E.a)),Je),1),r.roughnessNode=z(z(H(.55,.9,E.a).mul(-.14).add(.93).clamp(.5,1).mul(z(1,.45,Be.mul(Y(Ke)))),.97,Ke),.66,Je);let Ze=Y(Ke.mul(.6)).mul(l),$e=Y(H(3,13,L(ye))).mul(.8).toVar(),et=H(30,130,L(ye)).mul(1.5).toVar(),tt=(t,n)=>{let r=w(e.normalMap,t).xyz.mul(2).sub(1),i=W(e.normalMap,t.mul(.23).add(.37)).xy.mul(2).sub(1).mul(n),a=W(e.normalMap,t.mul(3.7).add(.19)).xy.mul(2).sub(1).mul($e),o=W(e.normalMap,t.mul(.052).add(.71)).xy.mul(2).sub(1).mul(et);return J(r.xy.add(i).add(a).add(o),r.z)},at=tt(y,p),ot=tt(x,p.mul(.5)),st=tt(S,p),ct=J(at.xy.mul(Ze).add(s.zy),j(at.z).mul(s.x)),lt=J(ot.xy.mul(Ze).add(s.xz),j(ot.z).mul(s.y)),ut=J(st.xy.mul(Ze).add(s.xy),j(st.z).mul(s.z)),dt=B(ct.zyx.mul(v.x).add(lt.xzy.mul(v.y)).add(ut.xyz.mul(v.z))),ft=J(0,1,0).sub(s.mul(s.y)).mul(K.mul(1.1)).add(J(Le,0,Ie).mul(Me).mul(1.6)),pt=B(z(B(z(dt,ee,A.mul(.2)).sub(ft)),s,Je.mul(.75))).toVar(),mt=P(1);if(n.relief){let e=R(L(se(o.xz)),L(ce(o.xz))).toVar(),t=zt(o,s,pt,e,ne.mul(Y(Je.mul(.6))),8,.42);pt=t.normal,mt=t.cavity,r.colorNode=Te(r.colorNode.xyz.mul(z(1,mt,Y(Je))),1)}let ht=qe(.03);r.normalNode=ht.bend(Ce(pt)),r.colorNode=Te(r.colorNode.xyz.mul(ht.wear.mul(.1).add(1)),1);let gt=H(.62,.95,a.y).mul(U(a.x,.004)).mul(U(.001,m.w)),_t=o.sub(m.xyz),vt=L(_t.sub(h.mul(N(_t,h)))),X=g.mul(R(N(pt,h),0)).mul(gt).mul(Y(H(m.w.sub(.3),m.w.add(.05),vt)));return Qe(r,{irradiance:Xe(B(z(s,pt,.85)),a).add(X).mul(De).mul(z(1,mt,.8)),sun:Y(Ye(a)),sky:z(.3,H(0,.5,a.x),Fe).mul(De),gleam:z(z(.3,1,Be),.55,Je)}),n.relief||n.by===`eye`?Ne(r,`near`,n.by):r}var Ft={uFarWood:G(new l(.07,.15,.06)),uFarGrass:G(new l(.16,.2,.08)),uFarSnow:G(0),uFarRing:G(new l(0,0,0))},Q=A(([e])=>{let t=I(J(e.xyx).mul(.1031)).toVar();return t.addAssign(N(t,t.yzx.add(33.33))),I(t.x.add(t.y).mul(t.z))}),$=A(([e])=>{let t=F(e).toVar(),n=I(e),r=n.mul(n).mul(n.mul(-2).add(3)).toVar();return z(z(Q(t),Q(t.add(q(1,0))),r.x),z(Q(t.add(q(0,1))),Q(t.add(q(1,1))),r.x),r.y)}),It=A(([e])=>{let t=F(e).toVar(),n=I(e).toVar(),r=n.mul(n).mul(n.mul(-2).add(3)).toVar(),i=n.mul(Y(n)).mul(6),a=Q(t).toVar(),o=Q(t.add(q(1,0))).toVar(),s=Q(t.add(q(0,1))).toVar(),c=Q(t.add(q(1,1))),l=a.sub(o).sub(s).add(c).toVar();return q(i.x.mul(o.sub(a).add(l.mul(r.y))),i.y.mul(s.sub(a).add(l.mul(r.x))))});function Lt(e,t,n){let r=K().toVar(),i=r.div(t).toVar(),a=se(i),o=ce(i),s=$(r.div(1.6).add(q(3.7,1.1))).mul(2.4).add($(r.div(.55).add(q(8.2,5.9))).mul(.55)).add(r.x.mul(.1)).add(r.y.mul(.06)).toVar(),c=F(s).toVar(),l=I(s).toVar(),u=e=>q(Q(q(e,1.3)),F(Q(q(e.add(.5),7.9)).mul(n)).div(n)),d=i.add(u(c)).toVar(),f=i.add(u(c.add(1))).toVar(),p=(e,t)=>W(e,t).grad(a,o),m=p(e.map,d).toVar(),h=p(e.map,f).toVar(),g=m.a.add(Y(l)),_=h.a.add(l),v=R(g,_).sub(.05),y=R(g.sub(v),0),b=R(_.sub(v),0),x=b.div(y.add(b).add(1e-5)).toVar();return{map:z(m,h,x),normal:z(p(e.normalMap,d).xyz,p(e.normalMap,f).xyz,x),orm:z(p(e.ormMap,d),p(e.ormMap,f),x)}}var Rt=A(([e])=>{let t=q(e).toVar(),n=P(0).toVar(),r=P(.5).toVar();return ne(4,()=>{n.addAssign(r.mul($(t))),t.assign(t.mul(2.03).add(17.1)),r.mulAssign(.5)}),n}),zt=(e,t,n,r,i,a=3.4,o=.55)=>{let s=t.x.mul(t.x).toVar(),c=t.z.mul(t.z).toVar(),l=R(c.add(s),1e-4).toVar(),u=Y(H(2.2,4.5,r)).toVar(),d=Y(H(.9,1.8,r)).toVar(),f=Y(H(.35,.7,r)).toVar(),p=e=>{let t=Y(j($(e).mul(2).sub(1)));return t.mul(t)},m=(e,t)=>{let n=$(q(e.div(37),t.div(61)).add(5.3)),r=p(q(e.div(19).add(n.mul(1.6)),t.div(48)).add(1.7)).mul(u),i=p(q(e.div(7.3).add(n.mul(2.4)),t.div(17)).add(8.2)).mul(.5).mul(d),a=t.add(e.mul(.09)).add($(q(e.div(70),t.div(90)).add(2.1)).mul(16)).toVar(),o=F(a.div(11)),s=I(a.div(11)).toVar(),c=$(q(o.mul(.73),7.7)),l=H(.55,.9,s).mul(Y(H(.9,1,s))).mul(.45).mul(d).mul(H(.42,.72,$(q(e.div(17),o.mul(1.31)).add(4.4)))).mul(U(.35,c)),m=$(q(e.div(2.6),t.div(3.1)).add(3.3)).mul(.25).mul(f);return r.add(i).add(l).add(m)},h=m(e.x,e.y).toVar(),g=m(e.z,e.y).toVar(),_=m(e.x.add(1.2),e.y).sub(h).div(1.2),v=m(e.z.add(1.2),e.y).sub(g).div(1.2),y=m(e.x,e.y.add(1.2)).sub(h).div(1.2),b=m(e.z,e.y.add(1.2)).sub(g).div(1.2),x=h.mul(c).add(g.mul(s)).div(l).toVar(),S=y.mul(c).add(b.mul(s)).div(l),C=B(J(0,1,0).sub(t.mul(t.y)).add(J(0,1e-4,0))).toVar(),w=J(_.mul(c),0,v.mul(s)).div(l);return{normal:B(n.sub(w.add(C.mul(S.mul(C.y))).mul(a).mul(i))).toVar(),cavity:z(1,z(o,1.18,H(.05,1.1,x)),i.mul(.9)).toVar()}},Bt=A(([e])=>{let t=F(e).toVar(),n=I(e).toVar(),r=P(9).toVar(),i=P(0).toVar(),a=q(0).toVar();for(let e=-1;e<=1;e++)for(let o=-1;o<=1;o++){let s=q(o,e),c=Q(t.add(s)).toVar(),l=s.add(.1).add(q(c,I(c.mul(57.31))).mul(.8)).sub(n).toVar(),u=N(l,l).div(I(c.mul(13.7)).mul(.22).add(.3)).toVar();te(u.lessThan(r),()=>{r.assign(u),a.assign(l),i.assign(c)})}let o=R(0,Y(r)).toVar();return Te(o,a.mul(U(.001,o)).mul(2.4),i)});function Vt(e={}){let t=new T({roughness:1,metalness:0,color:new b(1,1,1)}),n=Ve(),r=P(+!!e.cover),i=Ft.uFarWood,a=Ft.uFarGrass,o=be,s=o.xz,c=B(ve),l=n.w,u=n.z,d=R(L(se(s)),L(ce(s))).toVar(),f=Rt(s.mul(.03)).toVar(),p=$(s.mul(.21)).toVar(),m=c.xz.div(R(L(c.xz),.04)).toVar(),h=P(0);for(let e=-2;e<=2;e++)h=h.add($(s.add(m.mul(e*10)).mul(.075))).add($(s.add(m.mul(e*4)).mul(.19).add(9)).mul(.5));h=h.div(7.5).sub(.5).toVar();let g=H(.015,.16,Y(c.y)).mul(Y(H(3,9,d))).toVar(),_=Y(H(.52,.74,c.y)).toVar(),v=f.sub(.5).add(p.sub(.5).mul(.2)).add(h.mul(.9).mul(g)).toVar(),y=o.y.add(f.mul(34)).add(s.x.mul(.06)).div(7).toVar(),x=z(Q(q(F(y),3)),.5,H(.25,.8,ue(y))),S=Ee().rgb.mul(x.mul(.5).add(.62).add(f.sub(.5).mul(.3))).mul(Y(_.mul(.28))).mul(Y(R(u,0).mul(.28))),C=h.mul(1.5).mul(g).add(1);S=z(S,J(.33,.32,.31).mul(p.mul(.3).add(.85)),H(.3,.5,l.add(v.mul(.2))).mul(Y(_)).mul(Ue(.93,.83,c.y)).mul(.65));let w=ie(R(u,0).mul(1.4).sub(h.mul(1.6).mul(g)),0,1).toVar(),E=$(s.mul(.045).add(3.3)).toVar(),D=H(.15,.75,c.z.mul(.5).add(.25).add(w.negate().mul(.5)).add(E.sub(.5).mul(.7)).add(R(u.negate(),0).mul(.6))).toVar(),O=a.mul(f.mul(.45).add(.8)).mul(E.mul(.24).add(.88));O=z(O,O.mul(J(.74,.88,.72)),w.mul(.7)),O=z(O,O.mul(J(1.22,1.1,.78)).add(J(.018,.012,0)),D.mul(.55));let ee=H(.6,.7,$(s.mul(.017).add(11.1)).mul(.7).add(E.mul(.3))).mul(D).mul(g.mul(.6).add(.4)).toVar();O=z(O,J(.16,.14,.06).mul(p.mul(.3).add(.85)),ee.mul(.7));let k=P(e.cover?.46:.62),A=H(k,k.add(.1),$(s.mul(.013).add(23.7)).mul(.7).add(p.mul(.3))).mul(H(.32,.5,l)).toVar();O=z(O,J(.115,.075,.08).mul(p.mul(.3).add(.85)),A.mul(.6));let te=H(0,.07,P(.62).sub(l).add(v.mul(.3))).mul(Y(_)).mul(.9).toVar();S=z(S,O,te);let ne=(e.cover?n.y.sub(.5).mul(.6).add(v.mul(.25)):P(.37).sub(l).add(u.mul(.13)).add(v.mul(.42))).toVar(),j=Ft.uFarRing,M=V(j.z.greaterThan(0),H(j.z,j.z.add(180),L(s.sub(j.xy))),P(1)).toVar(),re=H(0,.05,ne).mul(Y(_.mul(.85))).mul(M.mul(M)).toVar(),ae=H(-.14,.02,ne).mul(Y(_.mul(.85))).mul(M.mul(.8).add(.2)).toVar(),oe=H(.42,.58,$(s.mul(.011).add(5)).add(l.sub(.2).mul(.5))).toVar(),N=z(3.7,2.6,oe),le=Bt(s.div(N)).toVar(),de=Y(H(.25,.7,d.div(N))).mul(H(.55,.8,c.y)).toVar(),fe=i.mul(z(J(1),J(.62,.74,.82),oe)).mul(p.mul(.2).add(.9));S=z(S,fe.mul(.45),re.mul(.9));let pe=U(I(le.w.mul(91.3)),R(re.mul(1.05),ae.mul(.22))).mul(H(0,.3,le.x)).toVar(),me=le.x.mul(.36).add(.74).mul(le.w.mul(.4).add(.8)),he=R(U(1e-4,re),U(1e-4,ae).mul(de)).toVar();S=z(S,fe.mul(z(.84,me,de)).mul(z(.6,1,H(.3,.7,c.y))),z(R(re,Y(H(.3,.6,c.y)).mul(U(l,.5)).mul(.9)),pe,de).mul(he));let ge=B(c.sub(J(le.y,0,le.z).mul(.3).mul(de).mul(pe).mul(he))).toVar(),_e=Ue(.86,.6,c.y).mul(Y(re)).mul(H(.3,.55,l)).toVar(),ye=e.light?{normal:ge,cavity:P(1)}:zt(o,c,ge,d,_e),xe=ye.normal,Se=ye.cavity;S=S.mul(Se);let W=R(u,0).mul(.5).add(R(h.negate(),0).mul(3).mul(g).mul(H(.32,.62,f.add(p.sub(.5).mul(.3))))).add(U(.7,x).mul(H(.42,.56,p.add(f.sub(.5).mul(.8)))).mul(.42).mul(_)).toVar(),we=Ft.uFarSnow.mul(H(.5,.78,xe.y)).mul(Y(re.mul(.85))).mul(H(.25,.55,f.add(p.sub(.5).mul(.4)).add(R(u,0).mul(.5)).add(.15))),G=R(H(0,.08,l.sub(.6).add(u.mul(.12)).add(v.mul(.35))).mul(H(W.mul(-.4).add(.5),W.mul(-.4).add(.72),xe.y)),we).toVar();S=z(S,J(1.3,1.34,1.42),G);let K=H(.5,.9,n.x).toVar();t.colorNode=Te(z(S.mul(z(C,1,G.mul(.7))),Ie.mul(J(.16,.24,.3)).add(J(.012,.02,.028)),K),1),t.roughnessNode=z(P(1),.16,K),t.normalNode=Ce(B(z(xe,J(0,1,0),K))),Qe(t,{irradiance:z(Ie.mul(P(.55).add(xe.y.mul(.45))),Je(xe),Fe).mul(z(1,Se,.8)),sun:z(Y(n.y),P(1),r),gleam:z(z(.08,.5,G),1.6,K)}),Ne(t,`far`,e.by);let De=ie(L(s.sub(j.xy)).sub(j.z).div(30),0,1),Oe=$(s.div(2.4)).mul(.65).add($(s.div(.85).add(7.3)).mul(.35));return t.opacityNode=t.opacityNode.mul(V(j.z.greaterThan(0).and(Oe.greaterThan(De.mul(.7).add(.15))),P(0),P(1))),t}var Ht=`
uniform float uSeed;
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + uSeed * .0137);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash21(vec2 p) { return hash22(p).x; }
// Gradient noise, periodic over 'per' lattice cells. Roughly -0.7..0.7.
float gnoise(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 ga = hash22(mod(i, per)) * 2. - 1.;
  vec2 gb = hash22(mod(i + vec2(1, 0), per)) * 2. - 1.;
  vec2 gc = hash22(mod(i + vec2(0, 1), per)) * 2. - 1.;
  vec2 gd = hash22(mod(i + vec2(1, 1), per)) * 2. - 1.;
  float a = dot(ga, f), b = dot(gb, f - vec2(1, 0)), c = dot(gc, f - vec2(0, 1)), d = dot(gd, f - vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 uv, vec2 freq, int octaves, float gain) {
  float sum = 0., amp = .5;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    sum += amp * gnoise(uv * freq + float(i) * 3.7, freq);
    freq *= 2.; amp *= gain;
  }
  return sum;
}
// Cellular noise: distance to nearest and second-nearest feature point.
vec2 worley(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  float d1 = 9., d2 = 9.;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(yy));
    vec2 o = hash22(mod(i + g, per));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(d1, d2);
}
// The same, with a number belonging to the nearest cell: for giving each piece its own height or shade.
vec3 worleyId(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  float d1 = 9., d2 = 9., id = 0.;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(yy));
    vec2 c = mod(i + g, per);
    vec2 o = hash22(c);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = hash21(c + 17.3); } else if (d < d2) { d2 = d; }
  }
  return vec3(d1, d2, id);
}
// Flat faces meeting in creases, as rock breaks: each cell holds a tilted plane, and the height
// is the highest of the planes nearby. About -0.3 to 0.8.
float facets(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  float best = -9.;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(yy));
    vec2 c = mod(i + g, per);
    vec2 d = f - g - hash22(c);
    vec2 n = hash22(c + 31.7) * 2. - 1.;
    best = max(best, hash21(c + 5.1) * .5 - dot(d, n) * .9 - dot(d, d) * .35);
  }
  return best;
}
`;function Ut(e){let t=e=>e.toFixed(3),n=e=>`vec2(${t(e[0])}, ${t(e[1])})`,r=e=>`vec3(${t(e[0])}, ${t(e[1])}, ${t(e[2])})`;return{normalStrength:e.normal,height:`
float heightFn(vec2 uv) {
  float warp = fbm(uv, vec2(3., 2.), 3, .5);
  float sway = fbm(uv + 4.1, vec2(4., 2.), 3, .5);
  vec3 pl = worleyId(uv * ${n(e.plate)} + vec2(warp * 1.5, sway * .6), ${n(e.plate)});
  float furrow = mix(${t(1-e.deep)}, 1., smoothstep(.0, ${t(e.furrow)} * (1. + fbm(uv + 7.3, vec2(6., 3.), 2, .5)), pl.y - pl.x));
  float plate = .42 + ${t(e.rise)} * (pl.z - .2);
  vec3 fl = worleyId(uv * ${n(e.flake)} + vec2(warp * 2.5 + 3., sway), ${n(e.flake)});
  float flake = ((fl.z - .5) + (.45 - fl.x) * .45 - (1. - smoothstep(.0, .1, fl.y - fl.x)) * .35) * ${t(e.flakes)};
  vec3 sc = worleyId(uv * ${n(e.scale)} + vec2(1.7, warp), ${n(e.scale)});
  float scale = ((sc.z - .5) * smoothstep(.0, .1, sc.y - sc.x) - (1. - smoothstep(.0, .07, sc.y - sc.x)) * .3) * ${t(e.scales)};
  float fibre = gnoise(vec2(uv.x * 64., uv.y * 6.), vec2(64., 6.)) * .5 + gnoise(vec2(uv.x * 150., uv.y * 14.), vec2(150., 14.)) * .3;
  float body = plate + flake + scale + fibre * ${t(e.fibre)} + fbm(uv + 3., vec2(5.), 3, .5) * .12;
  return clamp(.04 + furrow * body, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float t = fbm(uv + 5.5, vec2(4., 3.), 4, .5);
  vec3 base = mix(${r(e.dark)}, ${r(e.light)}, smoothstep(.12, .85, h + t * .3));
  // Where a flake has come away the bark under it is fresher.
  base = mix(base, ${r(e.fresh)}, smoothstep(.5, .3, h) * smoothstep(.12, .28, h) * .55);
  float warm = fbm(uv + 2.1, vec2(2., 2.), 3, .5);
  base *= mix(vec3(1.08, .96, .84), vec3(.9, .98, 1.08), smoothstep(.3, .7, warm));
  // Grey-green crust on the high parts, round pale lichens in colonies, and now and then a small yellow-orange one.
  float lichen = ${t(e.lichen)};
  base = mix(base, vec3(.4, .45, .34), smoothstep(.1, .4, fbm(uv + 8., vec2(5., 4.), 3, .5)) * smoothstep(.5, .8, h) * .5 * min(lichen, 1.));
  vec2 w = worley(uv * vec2(9., 7.) + 4., vec2(9., 7.));
  float colony = smoothstep(.45, .72, fbm(uv + 11., vec2(3., 3.), 3, .5));
  float disc = (1. - smoothstep(.1, .3, w.x)) * colony * smoothstep(.4, .75, h) * min(lichen, 1.5);
  base = mix(base, vec3(.62, .66, .5), min(disc * .6, 1.));
  vec2 w2 = worley(uv * vec2(17., 13.) + 9., vec2(17., 13.));
  float fleck = (1. - smoothstep(.05, .16, w2.x)) * smoothstep(.62, .8, fbm(uv + 21., vec2(4., 4.), 3, .5)) * smoothstep(.5, .8, h) * min(lichen, 1.);
  base = mix(base, vec3(.62, .45, .14), fleck * .7);
  albedo = base * (1. - cavity * ${t(.3+.4*e.deep)});
  rough = clamp(.9 + cavity * .08 - disc * .1, .6, 1.);
}`}}function Wt(e){let t=e=>`vec3(${e.map(e=>e.toFixed(3)).join(`, `)})`;return{normalStrength:5.5,height:`
vec4 brickCell(vec2 uv) {
  // (Fifteen units across, where a header is one and a stretcher two; twenty courses up.)
  // (Rows and periods are counted round, so that the picture meets itself at its edges.)
  float row = mod(floor(uv.y * 20.), 20.), fy = fract(uv.y * 20.);
  float x = uv.x * 15. + mod(row * 3., 5.);
  float period = mod(floor(x / 5.), 3.), p = mod(x, 5.);
  float start = p < 2. ? 0. : p < 4. ? 2. : 4., len = p < 4. ? 2. : 1.;
  float fx = (p - start) / len;
  float id = hash21(vec2(period * 5. + start, row) + 7.);
  return vec4(fx, fy, id, len);
}
float heightFn(vec2 uv) {
  vec4 c = brickCell(uv);
  // Joints: the bed joint about a centimetre and a half, the cross joints a little narrower.
  float jx = .045 / c.w, jy = .075;
  float ex = min(c.x, 1. - c.x) / jx, ey = min(c.y, 1. - c.y) / jy;
  float face = smoothstep(.55, 1.35, min(ex, ey * 1.0));
  float dent = fbm(uv + c.z * 3.1, vec2(60.), 3, .55) * .12 + (c.z - .5) * .06;
  float pit = smoothstep(.62, .78, fbm(uv + 2.3, vec2(110.), 2, .5)) * .1;
  float mortar = .22 + fbm(uv + 9.1, vec2(140.), 2, .5) * .08;
  return clamp(mix(mortar, .74 + dent - pit, face), 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  vec4 c = brickCell(uv);
  float id = c.z, k = fract(id * 13.7), m = fract(id * 7.31);
  vec3 clay = mix(${t(e.low)}, ${t(e.high)}, k);
  // Fired hardest nearest the fire, and darkest. A few came out of the kiln pale.
  clay = mix(clay, ${t(e.hard)}, step(.86, m) * .85);
  clay = mix(clay, ${t(e.soft)}, step(m, .07) * .7);
  // Within a brick the colour wanders, darker in fire-flashes along one end.
  clay *= .86 + .22 * fbm(uv + id * 5., vec2(30.), 3, .5) + .14;
  clay *= mix(1., .78, smoothstep(.55, 1., abs(c.x - .5) * 2.) * step(.5, fract(id * 3.3)) * .6);
  vec3 lime = vec3(.44, .42, .38) * (.85 + .2 * fbm(uv + 1.7, vec2(70.), 2, .5));
  float face = smoothstep(.36, .5, h);
  // Weather has washed some of the lime over the brick, and dirt down it.
  float bloom = smoothstep(.25, .65, fbm(uv + 6.6, vec2(4., 7.), 4, .55)) * .22;
  albedo = mix(lime, clay, face);
  albedo = mix(albedo, lime * .9, bloom * face * .5);
  albedo *= (1. - cavity * .45) * (.95 + .1 * hash21(floor(uv * 512.)));
  rough = mix(.94, .82, face);
}`}}var Gt={ashlar:{normalStrength:4.5,height:`
vec4 ashlarCell(vec2 uv) {
  float row = mod(floor(uv.y * 6.), 6.), fy = fract(uv.y * 6.);
  float n = 3. + step(.5, hash21(vec2(row, 3.)));
  float x = fract(uv.x + hash21(vec2(row, 7.))) * n, b = floor(x);
  // (The joint before block b stands a little off its even place, and so does the one after.)
  float j0 = (hash21(vec2(row * 11. + mod(b, n), 5.)) - .5) * .5, j1 = (hash21(vec2(row * 11. + mod(b + 1., n), 5.)) - .5) * .5;
  float s = b + j0, e = b + 1. + j1;
  if (x < s) { e = s; b -= 1.; s = b + (hash21(vec2(row * 11. + mod(b, n), 5.)) - .5) * .5; }
  else if (x > e) { s = e; b += 1.; e = b + 1. + (hash21(vec2(row * 11. + mod(b + 1., n), 5.)) - .5) * .5; }
  float len = (e - s) / n * 2.4;
  return vec4((x - s) / (e - s), fy, hash21(vec2(mod(b, n) + row * 13., 9.)), len);
}
// How far a point is in from the nearest joint, in metres.
float ashlarEdge(vec2 uv, vec4 c) { return min(min(c.x, 1. - c.x) * c.w, min(c.y, 1. - c.y) * .4); }
float heightFn(vec2 uv) {
  vec4 c = ashlarCell(uv);
  float d = ashlarEdge(uv, c) + fbm(uv + c.z * 4.1, vec2(96.), 2, .5) * .006;
  // The arris worn round over a couple of centimetres, and here and there a chip out of it.
  float face = smoothstep(.004, .026, d);
  float chip = smoothstep(.6, .8, fbm(uv + 3.3, vec2(48.), 3, .5)) * (1. - smoothstep(.02, .07, d));
  float tool = gnoise(vec2(uv.x * 20., uv.y * 140.) + c.z * 30., vec2(20., 140.)) * .5;
  float dent = fbm(uv + c.z * 2.7, vec2(24.), 3, .55) * .14 + (c.z - .5) * .05;
  float mortar = .2 + fbm(uv + 9.1, vec2(160.), 2, .5) * .06;
  return clamp(mix(mortar, .72 + dent + tool * .05 - chip * .25, face), 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  vec4 c = ashlarCell(uv);
  float id = c.z, k = fract(id * 13.7), m = fract(id * 7.31);
  // Each block from its own part of the bed: paler, darker, warmer or cooler; now and then one with iron in it.
  vec3 stone = mix(vec3(.62, .6, .56), vec3(.76, .74, .7), k);
  stone *= vec3(1. + (m - .5) * .08, 1., 1. - (m - .5) * .08);
  stone = mix(stone, vec3(.66, .54, .4), step(.9, fract(id * 3.9)) * .4);
  stone *= .9 + .2 * fbm(uv + id * 5., vec2(16.), 4, .5);
  vec3 lime = vec3(.7, .67, .6) * (.85 + .15 * fbm(uv + 1.7, vec2(80.), 2, .5));
  float face = smoothstep(.34, .5, h);
  albedo = mix(lime, stone, face) * (1. - cavity * .4) * (.96 + .08 * hash21(floor(uv * 512.)));
  rough = mix(.95, .86, face);
}`},stone:{normalStrength:5.5,height:`
float heightFn(vec2 uv) {
  float broad = fbm(uv, vec2(3.), 5, .55);
  float mid = fbm(uv + 7.3, vec2(12.), 4, .5);
  vec2 w = worley(uv * 22., vec2(22.));
  float pitMask = smoothstep(.12, .32, fbm(uv + 2.1, vec2(4.), 3, .5) + .1);
  float pitSize = .08 + .22 * hash21(floor(uv * 22.) + 3.);
  float pits = smoothstep(pitSize, .0, w.x) * pitMask * step(.55, hash21(floor(uv * 22.) + 11.));
  float tool = gnoise(vec2(uv.x * 14., uv.y * 96.), vec2(14., 96.)) * .5
             + gnoise(vec2(uv.x * 30., uv.y * 180.), vec2(30., 180.)) * .3;
  float grain = fbm(uv + 1.7, vec2(72.), 3, .6);
  float h = .58 + broad * .6 + mid * .26 + tool * .09 + grain * .12 - pits * .3;
  return clamp(h, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float blot = fbm(uv + 9.1, vec2(4.), 4, .5);
  float speck = hash21(floor(uv * 512.));
  vec3 base = mix(vec3(.60, .58, .55), vec3(.74, .72, .68), smoothstep(-.25, .3, blot));
  // Iron staining and a little warm/cool drift.
  float stain = smoothstep(.12, .4, fbm(uv + 13.7, vec2(6.), 4, .55));
  base = mix(base, vec3(.62, .50, .36), stain * .35);
  base *= mix(.86, 1.06, smoothstep(.2, .8, h));
  base *= 1. - cavity * .45;
  base *= .96 + speck * .08;
  albedo = base;
  rough = clamp(.86 + cavity * .1 - smoothstep(.6, .9, h) * .12 + (speck - .5) * .06, .5, 1.);
}`},wood:{normalStrength:4,height:`
float heightFn(vec2 uv) {
  float warp = fbm(uv, vec2(2., 6.), 3, .5) * .12;
  float g1 = gnoise(vec2(uv.x * 4., (uv.y + warp) * 46.), vec2(4., 46.));
  float g2 = gnoise(vec2(uv.x * 9., (uv.y + warp) * 130.), vec2(9., 130.));
  float g3 = gnoise(vec2(uv.x * 20., (uv.y + warp) * 300.), vec2(20., 300.));
  vec2 w = worley(vec2(uv.x * 3., uv.y * 8.), vec2(3., 8.));
  float knot = smoothstep(.16, .0, w.x) * step(.72, hash21(floor(vec2(uv.x * 3., uv.y * 8.)) + .5));
  float checks = smoothstep(.42, .62, g1) * smoothstep(.1, .5, fbm(uv + 5., vec2(3., 3.), 3, .5) + .2);
  float h = .55 + g1 * .34 + g2 * .2 + g3 * .1 - checks * .3 + knot * .15;
  return clamp(h, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float tone = fbm(uv + 3.3, vec2(2., 10.), 4, .5);
  vec3 base = mix(vec3(.20, .13, .08), vec3(.42, .30, .19), smoothstep(.25, .8, h + tone * .5));
  base = mix(base, vec3(.33, .31, .28), smoothstep(.1, .5, fbm(uv + 8., vec2(3., 5.), 3, .5)) * .45);
  base *= 1. - cavity * .55;
  albedo = base;
  rough = clamp(.78 + cavity * .15 - h * .1, .45, 1.);
}`},bark:Ut({plate:[10,2],furrow:.12,deep:1,rise:.26,flake:[16,6],flakes:.24,scale:[41,11],scales:.12,fibre:.13,dark:[.05,.04,.035],light:[.5,.45,.39],fresh:[.46,.35,.27],lichen:1,normal:9}),barkAsh:Ut({plate:[9,3],furrow:.06,deep:.3,rise:.07,flake:[21,5],flakes:.05,scale:[47,13],scales:.04,fibre:.1,dark:[.17,.16,.15],light:[.55,.54,.5],fresh:[.5,.48,.44],lichen:1.5,normal:6}),barkPine:Ut({plate:[5,2],furrow:.1,deep:.6,rise:.2,flake:[13,7],flakes:.3,scale:[29,17],scales:.1,fibre:.05,dark:[.2,.12,.085],light:[.6,.5,.42],fresh:[.6,.38,.27],lichen:.15,normal:8}),barkFir:Ut({plate:[13,8],furrow:.1,deep:.4,rise:.3,flake:[27,15],flakes:.14,scale:[53,23],scales:.08,fibre:.06,dark:[.1,.085,.08],light:[.46,.42,.4],fresh:[.42,.33,.3],lichen:.8,normal:8}),moss:{normalStrength:3,height:`
float heightFn(vec2 uv) {
  vec2 w = worley(uv * 14., vec2(14.));
  vec2 w2 = worley(uv * 40. + 3., vec2(40.));
  float clumps = 1. - smoothstep(.0, .75, w.x);
  float tufts = 1. - smoothstep(.0, .8, w2.x);
  float h = clumps * .6 + tufts * .25 + fbm(uv, vec2(6.), 4, .55) * .5 + .12;
  return clamp(h, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float t = fbm(uv + 5.5, vec2(5.), 4, .55);
  vec3 dark = vec3(.035, .065, .018), mid = vec3(.10, .17, .035), dry = vec3(.22, .22, .07);
  vec3 base = mix(dark, mid, smoothstep(.2, .75, h));
  base = mix(base, dry, smoothstep(.1, .45, t) * .55);
  albedo = base * (1. - cavity * .3);
  rough = .96;
}`},rock:{normalStrength:6,height:`
float heightFn(vec2 uv) {
  vec2 warp = vec2(fbm(uv + 1.3, vec2(3.), 4, .55), fbm(uv + 8.9, vec2(3.), 4, .55));
  // A broken face: flat planes at three sizes, the lesser on the greater, meeting in sharp
  // edges. The hollows between them are where the cracks are; none is drawn.
  float broken = (facets(uv * 3. + warp * .6, vec2(3.)) - .3) * .5
               + (facets(uv * 7. + warp * 1.2 + 4.3, vec2(7.)) - .3) * .24
               + (facets(uv * 17. + 9.1, vec2(17.)) - .3) * .1;
  // A few hairline cracks that wander and stop.
  float c1 = abs(fbm(uv + 2.7, vec2(3.), 5, .5));
  float crack = (1. - smoothstep(.0, .009, c1)) * smoothstep(.0, .2, fbm(uv + 11.3, vec2(3.), 3, .5)) * .2;
  float roll = fbm(uv + 3.1, vec2(4.), 4, .55);
  vec2 wp = worley(uv * 30. + 2., vec2(30.));
  float pits = smoothstep(.22, .0, wp.x) * step(.6, hash21(floor(uv * 30. + 2.) + 7.)) * smoothstep(.0, .2, fbm(uv + 2.2, vec2(5.), 3, .5) + .05);
  float grain = fbm(uv + 1.7, vec2(56.), 4, .6);
  return clamp(.5 + broken + roll * .22 + grain * .13 - crack - pits * .2, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float blot = fbm(uv + 9.1, vec2(4.), 4, .5);
  float speck = hash21(floor(uv * 512.));
  vec3 base = mix(vec3(.52, .52, .53), vec3(.72, .70, .67), smoothstep(-.3, .35, blot));
  // Iron in the stone, weathering out warm.
  base = mix(base, vec3(.66, .52, .38), smoothstep(.1, .4, fbm(uv + 13.7, vec2(5.), 4, .55)) * .3);
  // Lichen: pale grey-green and ochre crusts on the high, dry parts.
  vec3 w = worleyId(uv * 11. + 5., vec2(11.));
  float crust = smoothstep(.2, .36, fbm(uv + 21.4, vec2(9.), 4, .6)) * smoothstep(.4, .7, h) * smoothstep(.5, .3, w.x);
  base = mix(base, mix(vec3(.66, .69, .55), vec3(.72, .6, .34), step(.6, w.z)), crust * .6);
  base *= mix(.74, 1.08, smoothstep(.15, .8, h));
  base *= 1. - cavity * .65;
  base *= .95 + speck * .1;
  albedo = base;
  rough = clamp(.9 + cavity * .08 - smoothstep(.6, .9, h) * .1, .55, 1.);
}`},scree:{normalStrength:7,height:`
float lumps(vec2 uv, float n, float share, out float id) {
  vec3 w = worleyId(uv * n + vec2(fbm(uv + n, vec2(4.), 3, .5), fbm(uv + n + 5.3, vec2(4.), 3, .5)) * 1.2, vec2(n));
  id = w.z;
  // Not every cell holds a stone, and those that do hold stones of different sizes.
  float size = mix(.35, .62, fract(w.z * 7.3));
  return step(1. - share, w.z) * smoothstep(size, size * .25, w.x) * smoothstep(.0, .12, w.y - w.x);
}
float heightFn(vec2 uv) {
  float ia, ib, ic;
  float big = lumps(uv, 5., .4, ia) * (.55 + .4 * ia);
  float mid = lumps(uv + 3.7, 11., .7, ib) * (.36 + .25 * ib);
  float small = lumps(uv + 8.1, 26., .9, ic) * (.2 + .12 * ic);
  float grain = fbm(uv + 1.7, vec2(64.), 3, .6);
  return clamp(max(big, max(mid, small)) + .1 + grain * .09 + fbm(uv, vec2(3.), 3, .5) * .1, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float ia, ib, ic;
  float big = lumps(uv, 5., .4, ia), mid = lumps(uv + 3.7, 11., .7, ib), small = lumps(uv + 8.1, 26., .9, ic);
  float tone = big > .05 ? ia : mid > .05 ? ib : ic;
  vec3 stone = mix(vec3(.44, .43, .43), vec3(.74, .72, .68), fract(tone * 3.7));
  stone = mix(stone, vec3(.6, .5, .38), step(.8, fract(tone * 11.3)) * .5);
  vec3 earth = vec3(.17, .14, .1);
  albedo = mix(earth, stone, smoothstep(.14, .26, h)) * (1. - cavity * .6);
  albedo *= .95 + hash21(floor(uv * 512.)) * .1;
  rough = clamp(.93 + cavity * .05, .6, 1.);
}`},talus:{normalStrength:8,height:`
float shard(vec2 uv, float n, float share, out float id) {
  vec2 x = uv * n + vec2(fbm(uv + n, vec2(4.), 2, .5), fbm(uv + n + 5.3, vec2(4.), 2, .5)) * .45;
  vec2 i = floor(x), f = fract(x), to = vec2(0.);
  float d1 = 9., d2 = 9.;
  id = 0.;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(yy));
    vec2 c = mod(i + g, vec2(n));
    vec2 r = g + hash22(c) - f;
    float d = length(r);
    if (d < d1) { d2 = d1; d1 = d; to = r; id = hash21(c + 17.3); } else if (d < d2) { d2 = d; }
  }
  // Its top is a plane through its own middle, tilted its own way; its edge is where the next piece begins, and is sharp.
  vec2 tilt = (hash22(vec2(id * 91.7, id * 33.1)) - .5) * 1.5;
  float top = .66 + .3 * fract(id * 5.3) - dot(tilt, to);
  return step(1. - share, id) * smoothstep(.0, .06, d2 - d1) * clamp(top, .12, 1.);
}
float heightFn(vec2 uv) {
  float ia, ib, ic;
  float big = shard(uv, 4., .45, ia) * (.62 + .36 * ia);
  float mid = shard(uv + 3.7, 9., .7, ib) * (.4 + .2 * ib);
  float small = shard(uv + 8.1, 22., .92, ic) * (.2 + .1 * ic);
  float grit = fbm(uv + 1.7, vec2(70.), 3, .6);
  return clamp(max(big, max(mid, small)) + .08 + grit * .07 + fbm(uv, vec2(3.), 3, .5) * .08, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float ia, ib, ic;
  float big = shard(uv, 4., .45, ia), mid = shard(uv + 3.7, 9., .7, ib), small = shard(uv + 8.1, 22., .92, ic);
  float tone = big > .05 ? ia : mid > .05 ? ib : ic;
  // (Grey, without a cast of its own: whoever lays it tints it to the rock it broke from.)
  vec3 stone = vec3(mix(.46, .76, fract(tone * 3.7)));
  // Weathered faces are darker than fresh breaks; a few carry a crust of lichen.
  stone *= mix(.82, 1.06, smoothstep(-.2, .3, fbm(uv + 4.4, vec2(13.), 3, .5)));
  stone = mix(stone, vec3(.5, .52, .36), step(.86, fract(tone * 11.3)) * smoothstep(.1, .3, fbm(uv + 9.9, vec2(31.), 2, .5) + .15) * .55);
  vec3 grit = vec3(.36, .35, .33) * (.85 + .3 * hash21(floor(uv * 256.)));
  albedo = mix(grit, stone, smoothstep(.13, .22, h)) * (1. - cavity * .62);
  albedo *= .95 + hash21(floor(uv * 512.)) * .1;
  rough = clamp(.92 + cavity * .06, .6, 1.);
}`},soil:{normalStrength:5,height:`
float pebbles(vec2 uv, float n, float share, out float id) {
  vec3 w = worleyId(uv * n + vec2(fbm(uv + n, vec2(4.), 3, .5), fbm(uv + n + 5.3, vec2(4.), 3, .5)) * 1.1, vec2(n));
  id = w.z;
  float size = mix(.3, .55, fract(w.z * 7.3));
  return step(1. - share, w.z) * smoothstep(size, size * .3, w.x) * smoothstep(.0, .1, w.y - w.x);
}
float heightFn(vec2 uv) {
  float ia, ib, ic;
  float stones = max(pebbles(uv + 1.1, 9., .2, ia) * (.42 + .25 * ia), max(pebbles(uv + 6.4, 19., .34, ib) * (.26 + .16 * ib), pebbles(uv + 2.9, 41., .5, ic) * (.14 + .08 * ic)));
  // Trodden ground: broad shallow hollows where feet fall, and the grain of dried mud.
  float lie = fbm(uv + 2.3, vec2(4.), 4, .55) * .2 + fbm(uv + 7.1, vec2(17.), 3, .5) * .08;
  float crack = smoothstep(.05, .0, worley(uv * 7. + fbm(uv, vec2(5.), 2, .5) * .6, vec2(7.)).y - worley(uv * 7. + fbm(uv, vec2(5.), 2, .5) * .6, vec2(7.)).x) * .08;
  return clamp(.36 + lie + fbm(uv, vec2(70.), 3, .6) * .06 - crack + stones, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float ia, ib, ic;
  float a = pebbles(uv + 1.1, 9., .2, ia), b = pebbles(uv + 6.4, 19., .34, ib), c = pebbles(uv + 2.9, 41., .5, ic);
  float tone = a > .05 ? ia : b > .05 ? ib : ic;
  vec3 stone = mix(vec3(.36, .34, .31), vec3(.62, .59, .52), fract(tone * 3.7));
  stone = mix(stone, vec3(.5, .41, .3), step(.75, fract(tone * 11.3)) * .6);
  float damp = fbm(uv + 5.5, vec2(3.), 4, .55), dry = fbm(uv + 9.1, vec2(11.), 3, .5);
  // (Pale: dry trodden earth is the colour of sand, not of chocolate.)
  vec3 earth = mix(vec3(.17, .135, .092), vec3(.33, .27, .19), smoothstep(-.35, .35, damp));
  earth = mix(earth, vec3(.39, .33, .245), smoothstep(.05, .5, dry) * .5);
  albedo = mix(earth, stone, smoothstep(.04, .14, max(a, max(b, c)))) * (1. - cavity * .5);
  albedo *= .93 + hash21(floor(uv * 512.)) * .14;
  rough = .95;
}`},sand:{normalStrength:3,height:`
float bits(vec2 uv, float n, float share, out float id) {
  vec3 w = worleyId(uv * n, vec2(n));
  id = w.z;
  return step(1. - share, w.z) * smoothstep(.32, .12, w.x);
}
float heightFn(vec2 uv) {
  vec2 q = uv + vec2(fbm(uv + 3.3, vec2(3.), 3, .5), fbm(uv + 8.8, vec2(3.), 3, .5)) * .35;
  float ripple = sin((q.x * 2. + q.y) * 6.2832 * 6. + fbm(uv, vec2(6.), 3, .5) * 4.);
  ripple = ripple * .5 + .5;
  ripple = pow(ripple, 1.6) * smoothstep(-.25, .25, fbm(uv + 1.9, vec2(4.), 3, .5));
  float ia, ib;
  float shells = bits(uv + 2.2, 23., .12, ia) * .25 + bits(uv + 7.7, 47., .1, ib) * .15;
  return clamp(.4 + ripple * .16 + fbm(uv, vec2(96.), 2, .6) * .08 + fbm(uv + 4., vec2(8.), 3, .5) * .12 + shells, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float ia, ib;
  float a = bits(uv + 2.2, 23., .12, ia), b = bits(uv + 7.7, 47., .1, ib);
  float drift = fbm(uv + 6.1, vec2(5.), 4, .55);
  vec3 sand = mix(vec3(.74, .67, .52), vec3(.86, .8, .66), smoothstep(-.3, .3, drift));
  // Darker grains gather in the troughs of the ripples, as the heavier ones do.
  sand = mix(sand, vec3(.52, .47, .38), cavity * .7 + smoothstep(.2, .5, fbm(uv + 2.7, vec2(40.), 2, .5)) * .15);
  vec3 shell = mix(vec3(.92, .88, .82), vec3(.45, .43, .44), step(.7, fract(ia * 5.3)));
  albedo = mix(sand, shell, max(a, b));
  albedo *= .9 + hash21(floor(uv * 512.)) * .2;
  rough = .92;
}`},litter:{normalStrength:4.5,height:`
float heightFn(vec2 uv) {
  vec2 warp = vec2(fbm(uv + 3.1, vec2(5.), 3, .5), fbm(uv + 7.7, vec2(5.), 3, .5));
  vec3 a = worleyId(uv * 12. + warp * 1.4, vec2(12.)), b = worleyId(uv * 21. + warp * 2. + 4.4, vec2(21.));
  float plateA = (.42 + .4 * a.z - a.x * .32) * smoothstep(.0, .08, a.y - a.x);
  float plateB = (.3 + .32 * b.z - b.x * .3) * smoothstep(.0, .09, b.y - b.x) * step(.25, b.z);
  float twig = smoothstep(.035, .0, abs(gnoise(vec2(uv.x * 3., uv.y * 11.) + 1.3, vec2(3., 11.)))) * step(.12, fbm(uv + 2., vec2(4.), 2, .5)) * .62;
  return clamp(max(max(plateA, plateB), twig) * .85 + fbm(uv, vec2(60.), 3, .6) * .07 + .07, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  vec2 warp = vec2(fbm(uv + 3.1, vec2(5.), 3, .5), fbm(uv + 7.7, vec2(5.), 3, .5));
  vec3 a = worleyId(uv * 12. + warp * 1.4, vec2(12.)), b = worleyId(uv * 21. + warp * 2. + 4.4, vec2(21.));
  float plateA = (.42 + .4 * a.z - a.x * .32) * smoothstep(.0, .08, a.y - a.x);
  float plateB = (.3 + .32 * b.z - b.x * .3) * smoothstep(.0, .09, b.y - b.x) * step(.25, b.z);
  float id = plateA >= plateB ? a.z : b.z;
  vec3 leaf = mix(vec3(.13, .085, .045), vec3(.3, .2, .09), fract(id * 5.3));
  leaf = mix(leaf, vec3(.27, .12, .05), step(.72, fract(id * 9.7)) * .7);
  leaf = mix(leaf, vec3(.31, .27, .14), step(.86, fract(id * 3.1)) * .6);
  float twig = smoothstep(.035, .0, abs(gnoise(vec2(uv.x * 3., uv.y * 11.) + 1.3, vec2(3., 11.)))) * step(.12, fbm(uv + 2., vec2(4.), 2, .5));
  vec3 mould = vec3(.045, .036, .026);
  albedo = mix(mould, leaf, smoothstep(.12, .24, max(plateA, plateB)));
  albedo = mix(albedo, vec3(.2, .16, .12), twig * .9) * (1. - cavity * .55);
  albedo *= .92 + hash21(floor(uv * 512.)) * .16;
  rough = .9;
}`},thatch:{normalStrength:5.5,height:`
// Blades lying every which way: each cell of a scattered grid holds one, at its own angle and
// length, centred somewhere in the cell. (Neighbours two cells off are looked at too, since a
// blade may be longer than a cell. The grid wraps, so that the picture tiles.)
float blades(vec2 uv, float n, float seed) {
  vec2 p = uv * n, i = floor(p);
  float m = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = i + vec2(float(x), float(y)), cw = mod(c, n);
    float h = hash21(cw + seed), k = hash21(cw + seed + 17.3);
    vec2 d = p - (c + vec2(h, k));
    float a = h * 18.85, len = mix(.7, 1.8, fract(k * 7.3));
    vec2 dir = vec2(cos(a), sin(a));
    float along = dot(d, dir), across = dot(d, vec2(-dir.y, dir.x));
    // A blade is widest at its middle and tapers to its ends, and is a little bent.
    across += along * along * (fract(h * 5.7) - .5) * .12;
    float width = .11 * (1. - along * along / (len * len));
    m = max(m, smoothstep(width, width * .3, abs(across)) * step(abs(along), len) * (.45 + .55 * fract(k * 3.1)));
  }
  return m;
}
float heightFn(vec2 uv) {
  float m = max(blades(uv, 22., 1.), max(blades(uv, 34., 7.) * .85, blades(uv, 52., 13.) * .7));
  return clamp(.16 + m * .72 + fbm(uv, vec2(9.), 3, .5) * .12, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float t = fbm(uv + 7.7, vec2(5.), 4, .55), g = fbm(uv + 2.2, vec2(13.), 3, .5);
  vec3 straw = mix(vec3(.36, .3, .17), vec3(.55, .48, .3), smoothstep(.25, .7, h + (t - .5) * .4));
  // Some of it still green, and some gone grey.
  straw = mix(straw, vec3(.2, .26, .1), smoothstep(.1, .5, g) * .45);
  straw = mix(straw, vec3(.42, .41, .36), smoothstep(.2, .55, -g) * .3);
  vec3 gap = vec3(.07, .06, .035);
  albedo = mix(gap, straw, smoothstep(.22, .4, h)) * (1. - cavity * .4) * (.92 + hash21(floor(uv * 512.)) * .16);
  rough = .93;
}`},plaster:{normalStrength:2.2,height:`
float heightFn(vec2 uv) {
  float trowel = fbm(uv + 1.7, vec2(6.), 4, .55);
  float grit = fbm(uv + 5.1, vec2(90.), 2, .5);
  vec3 c = worleyId(uv * 5. + fbm(uv, vec2(4.), 2, .5) * .6, vec2(5.));
  float crack = (1. - smoothstep(.0, .006, c.y - c.x)) * step(.86, c.z);
  return clamp(.55 + (trowel - .5) * .3 + (grit - .5) * .1 - crack * .1, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float stain = fbm(uv + 9.3, vec2(3.), 4, .55), speck = hash21(floor(uv * 512.));
  albedo = vec3(.9, .89, .86) * (.88 + .14 * stain) * (1. - cavity * .4) * (.97 + .06 * speck);
  rough = .88;
}`},brick:{normalStrength:4.5,height:`
vec4 brickAt(vec2 uv) {
  float rows = 26., cols = 9.;
  float row = floor(uv.y * rows), fy = fract(uv.y * rows);
  float x = uv.x * cols + mod(row, 2.) * .5, col = mod(floor(x), cols), fx = fract(x);
  // (How far in from the brick's edge, in metres: a course is 2/26 of a metre high, a brick 2/9 long.)
  float d = min(min(fy, 1. - fy) * (2. / rows), min(fx, 1. - fx) * (2. / cols));
  return vec4(col, row, d, hash21(vec2(col, row) + 1.7));
}
float heightFn(vec2 uv) {
  vec4 b = brickAt(uv);
  float wear = fbm(uv + b.w * 9.1, vec2(30., 80.), 3, .5) * .0018;
  float face = smoothstep(.0045, .0085, b.z + wear);
  float own = (b.w - .5) * .08 + fbm(uv + 3.3, vec2(36., 104.), 3, .5) * .06;
  float mortar = .3 + fbm(uv + 7.7, vec2(72., 208.), 2, .5) * .05;
  return clamp(mix(mortar, .72 + own, face), 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  vec4 b = brickAt(uv);
  float r2 = hash21(vec2(b.x, b.y) + 8.4), r3 = hash21(vec2(b.x, b.y) + 13.1);
  vec3 brick = mix(vec3(.27, .15, .095), vec3(.43, .25, .15), b.w);
  brick = mix(brick, vec3(.17, .1, .075), step(.86, r2) * .85);
  brick = mix(brick, vec3(.5, .34, .22), step(.93, r3) * .65);
  brick *= .88 + .24 * smoothstep(-.3, .3, fbm(uv + b.w * 5.3, vec2(18., 52.), 3, .5));
  vec3 mortar = vec3(.55, .52, .47) * (.9 + .16 * smoothstep(-.3, .3, fbm(uv + 2.2, vec2(40., 116.), 2, .5)));
  float isBrick = smoothstep(.0045, .0075, b.z);
  vec3 c = mix(mortar, brick, isBrick);
  // (Rain runs down a wall in long streaks, darkening it.)
  c *= .82 + .18 * smoothstep(-.35, .25, fbm(vec2(uv.x, uv.y * .15) + 4.4, vec2(14., 1.), 3, .5));
  albedo = c * (1. - cavity * .35) * (.95 + .1 * hash21(floor(uv * 512.)));
  rough = mix(.94, .86, isBrick);
}`},castle:{normalStrength:1.9,height:`
vec4 blockAt(vec2 uv) {
  // Coursed rubble: each stone the cell of a lattice of points, eight along and twelve up to the picture's four metres, each point
  // moved about in its cell (more along the course than across it, so the courses hold), and some stones grown larger than their
  // neighbours (a cell's distance is less its own weight), so that stones are of many sizes and their joints are anything but
  // straight. (A grid of rectangles, however uneven, read as brick.) (The picture is four metres, not two, and is laid in patches
  // from different places in it, so that a wall does not repeat: see laidUnrepeated in siteMaterial.ts.)
  vec2 cells = vec2(8., 12.), g = uv * cells, ip = floor(g), fp = fract(g);
  float d1 = 9., d2 = 9.; vec2 best = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)), cell = mod(ip + o, cells), h = hash22(cell + 3.1);
    vec2 pt = (o + vec2(.5 + (h.x - .5) * .75, .5 + (h.y - .5) * .3) - fp) * (vec2(4.) / cells);
    float d = length(pt) - hash21(cell + 6.7) * .09;
    if (d < d1) { d2 = d1; d1 = d; best = cell; } else if (d < d2) d2 = d;
  }
  // (Half the gap between the two nearest is about how far in from the stone's edge, in metres.)
  return vec4(best.x, best.y, (d2 - d1) * .5, hash21(best + 1.7));
}
float heightFn(vec2 uv) {
  vec4 b = blockAt(uv);
  // (The joint wavers: hammer-dressed stone has no straight edge.)
  float wear = (fbm(uv + b.w * 9.1, vec2(28., 68.), 3, .5) - .5) * .05 + fbm(uv * 3. + b.w, vec2(120.), 2, .5) * .012;
  float face = smoothstep(.006, .034, b.z + wear);
  // (Faces split and dressed flat, with only a little rounding to their edges: domed more, each stone was a cushion.)
  float dome = smoothstep(0., .1, b.z + wear * .5) * .07;
  float rough = fbm(uv + b.w * 3.7, vec2(44.), 4, .55) * .2 + gnoise(vec2(uv.x * 92., uv.y * 192.), vec2(92., 192.)) * .05;
  // (A stone in a few stands proud of the course, and one in a few sits back.)
  float own = (b.w - .5) * .12 + (step(.86, hash21(vec2(b.x, b.y) + 21.3)) - step(.9, hash21(vec2(b.x, b.y) + 33.1))) * .1;
  float mortar = .16 + fbm(uv + 7.7, vec2(128.), 3, .5) * .1;
  return clamp(mix(mortar, .52 + dome + rough + own, face), 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  vec4 b = blockAt(uv);
  float r2 = hash21(vec2(b.x, b.y) + 8.4), r3 = hash21(vec2(b.x, b.y) + 15.9), r4 = hash21(vec2(b.x, b.y) + 27.2);
  // Each stone its own: warmer or cooler, lighter or darker; a few much darker, a few stained ochre with iron.
  vec3 warm = vec3(.76, .7, .62), cool = vec3(.64, .66, .67);
  vec3 stone = mix(cool, warm, r3) * (.8 + .32 * b.w);
  stone = mix(stone, vec3(.46, .44, .42), step(.84, r2) * .75);
  stone = mix(stone, vec3(.72, .58, .4), step(.9, r4) * .55);
  // (Within a stone: mottled.) (The noise is asked at whole multiples of the texture's breadth only, so that it tiles.)
  stone *= .86 + .22 * smoothstep(-.3, .3, fbm(uv + b.w * 5.3, vec2(58., 136.), 4, .55));
  float stain = smoothstep(.1, .5, fbm(uv + 13.7, vec2(8.), 4, .55));
  stone = mix(stone, vec3(.55, .48, .38), stain * .3);
  // Specks of lichen, pale grey-green and yellow, on some stones.
  float lichen = smoothstep(.72, .8, fbm(uv + b.w * 2.1, vec2(96., 192.), 3, .55)) * step(.55, r4);
  stone = mix(stone, mix(vec3(.75, .76, .62), vec3(.72, .64, .32), step(.5, r2)), lichen * .55);
  vec3 mortar = vec3(.62, .59, .54) * (.8 + .2 * smoothstep(-.3, .3, fbm(uv + 2.2, vec2(60.), 3, .5)));
  float isStone = smoothstep(.006, .03, b.z);
  vec3 c = mix(mortar, stone, isStone);
  // (Rain runs down a wall in long streaks, darkening it.) (One cell of the noise from the picture's foot to its head, so that the
  // streaks are long and the picture still meets itself above and below: squeezed upright by a fraction, it did not.)
  c *= .8 + .2 * smoothstep(-.35, .25, fbm(uv + 4.4, vec2(20., 1.), 3, .5));
  albedo = c * (1. - cavity * .4) * (.94 + .12 * hash21(floor(uv * 1024.)));
  rough = mix(.96, .88, isStone);
}`},tile:{normalStrength:6.5,height:`
float heightFn(vec2 uv) {
  float row = floor(uv.y * 8.), fy = fract(uv.y * 8.);
  float x = uv.x * 6. + mod(row, 2.) * .5, fx = fract(x) - .5;
  // The lower end of each tile is round, and shows the tile under it at its corners.
  float body = smoothstep(.0, .07, fy - (.5 - sqrt(max(.25 - fx * fx, 0.))) * .5) * smoothstep(.0, .05, .5 - abs(fx));
  float id = hash21(vec2(floor(x), row) + 3.);
  return clamp((.3 + .5 * (1. - fy) + (id - .5) * .08) * body + .08 + fbm(uv, vec2(48.), 2, .5) * .06, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float row = floor(uv.y * 8.);
  float x = uv.x * 6. + mod(row, 2.) * .5;
  float id = hash21(vec2(floor(x), row) + 3.), worn = fbm(uv + 4.2, vec2(5.), 4, .55);
  vec3 clay = mix(vec3(.5, .2, .12), vec3(.74, .37, .22), id);
  clay = mix(clay, vec3(.3, .2, .16), step(.82, fract(id * 7.3)) * .7);
  clay = mix(clay, vec3(.36, .34, .26), smoothstep(.55, .8, worn) * .45);
  albedo = clay * (1. - cavity * .6) * (.94 + .1 * hash21(floor(uv * 512.)));
  rough = .82;
}`},redBrick:Wt({low:[.27,.075,.045],high:[.42,.15,.085],hard:[.13,.05,.04],soft:[.5,.24,.12]}),buffBrick:Wt({low:[.46,.33,.17],high:[.62,.48,.28],hard:[.3,.2,.12],soft:[.68,.6,.44]}),ground:{normalStrength:3.5,height:`
float heightFn(vec2 uv) {
  float clump = fbm(uv + 4.2, vec2(7.), 4, .55);
  float thatch = gnoise(vec2(uv.x * 40., uv.y * 110.), vec2(40., 110.)) * .5 + gnoise(vec2(uv.x * 120., uv.y * 46.), vec2(120., 46.)) * .5;
  float fine = fbm(uv, vec2(90.), 3, .6);
  return clamp(.5 + clump * .55 + thatch * .22 + fine * .16, 0., 1.);
}`,surface:`
void surfaceFn(vec2 uv, float h, float cavity, out vec3 albedo, out float rough) {
  float t = fbm(uv + 5.5, vec2(5.), 4, .55);
  vec3 grass = mix(vec3(.05, .095, .022), vec3(.10, .17, .035), smoothstep(.3, .75, h));
  grass = mix(grass, vec3(.19, .2, .06), smoothstep(.1, .45, t) * .45);
  vec3 earth = vec3(.11, .085, .05);
  albedo = mix(grass, earth, smoothstep(.42, .26, h) * .8) * (1. - cavity * .35);
  rough = .96;
}`}};function Kt(e){return`
precision highp float;
varying vec2 vUv;
uniform int uMode;
uniform float uTexel;
${Ht}
${e.height}
${e.surface}
void main() {
  float h = heightFn(vUv);
  float e = uTexel;
  float hl = heightFn(vUv - vec2(e, 0.)), hr = heightFn(vUv + vec2(e, 0.));
  float hd = heightFn(vUv - vec2(0., e)), hu = heightFn(vUv + vec2(0., e));
  // Cavity: how far this point sits below its wider surroundings.
  float e2 = e * 6.;
  float around = .25 * (heightFn(vUv - vec2(e2, 0.)) + heightFn(vUv + vec2(e2, 0.))
                      + heightFn(vUv - vec2(0., e2)) + heightFn(vUv + vec2(0., e2)));
  float cavity = clamp((around - h) * 5., 0., 1.);
  if (uMode == 0) {
    vec3 albedo; float rough;
    surfaceFn(vUv, h, cavity, albedo, rough);
    gl_FragColor = vec4(albedo, h);
  } else if (uMode == 1) {
    vec3 n = normalize(vec3((hl - hr) * ${e.normalStrength.toFixed(2)}, (hd - hu) * ${e.normalStrength.toFixed(2)}, 2. * e * 512.));
    gl_FragColor = vec4(n * .5 + .5, 1.);
  } else {
    vec3 albedo; float rough;
    surfaceFn(vUv, h, cavity, albedo, rough);
    gl_FragColor = vec4(1. - cavity * .7, rough, 0., 1.);
  }
}`}var qt=null;function Jt(){qt?.dispose(),qt?.forceContextLoss(),qt=null}function Yt(e,r,a){let c=qt??=new C({canvas:document.createElement(`canvas`),antialias:!1}),l=Gt[e],m=new S({uniforms:{uMode:{value:0},uTexel:{value:1/r},uSeed:{value:a}},vertexShader:`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,fragmentShader:Kt(l),depthTest:!1,depthWrite:!1}),g=new x,_=new s(new f(2,2),m);_.frustumCulled=!1,g.add(_);let y=new u(-1,1,1,-1,0,1),b=[],w=(e,a)=>{let s=new v(r,r,{format:d,type:i,depthBuffer:!1,generateMipmaps:!1,colorSpace:a?h:``});m.uniforms.uMode.value=e,c.setRenderTarget(s),c.render(g,y);let l=new Uint8Array(r*r*4);c.readRenderTargetPixels(s,0,0,r,r,l),c.setRenderTarget(null),s.dispose(),b.push(l);let u=new t(l,r,r,d,i);return u.wrapS=u.wrapT=p,u.minFilter=n,u.magFilter=o,u.generateMipmaps=!0,u.anisotropy=8,u.colorSpace=a?h:``,u.needsUpdate=!0,u};c.toneMapping=0;let T={map:w(0,!0),normalMap:w(1,!1),ormMap:w(2,!1),pixels:b,size:r};return m.dispose(),_.geometry.dispose(),T}export{tt as A,ht as C,dt as D,Z as E,kt as M,ee as N,gt as O,Mt as S,Ge as T,Ot as _,Ft as a,je as b,ct as c,wt as d,jt as f,Tt as g,$e as h,Ke as i,Le as j,Pe as k,Et as l,Pt as m,Yt as n,Dt as o,Nt as p,We as r,at as s,Jt as t,Vt as u,At as v,ke as w,De as x,Ae as y};
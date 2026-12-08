"use strict";
const cvs=document.getElementById("water"), c=cvs.getContext("2d",{alpha:false});
let width=1,height=1,dpr=1,cached="",back,grass;
const images={};
for(const [id,path] of Object.entries({wide:"assets/bg/pond_summer.webp",tall:"assets/base/pond.webp",pike:"assets/fish-hd/pike.webp",perch:"assets/fish-hd/perch.webp",reel:"assets/equipment/reel_spinning_gold.png",minnow:"assets/equipment/wobbler.png"})){
  const im=new Image();im.onload=()=>{cached="";};im.src=path;images[id]=im;
}
function resize(){
  width=cvs.clientWidth;height=cvs.clientHeight;dpr=Math.min(window.devicePixelRatio||1,1.8);
  cvs.width=Math.round(width*dpr);cvs.height=Math.round(height*dpr);c.setTransform(dpr,0,0,dpr,0,0);cached="";
}
function perspective(y){return 1/(1+.049*Math.max(0,y));}
function project(x,y){
  const k=perspective(y);
  return {x:width*(.48+(x-bankX()*.72)*k/18.5),y:height*(.92-.555*(1-k)/(1-perspective(24)))};
}
function unproject(x,y){
  const k=clamp(1-(.92-y/height)*(1-perspective(24))/.555,perspective(24),1);
  return {x:clamp((x/width-.48)*18.5/k+bankX()*.72,-12,12),y:clamp((1/k-1)/.049,1.4,24)};
}
function layer(){
  const o=document.createElement("canvas");o.width=Math.ceil(width*dpr);o.height=Math.ceil(height*dpr);
  const a=o.getContext("2d");a.scale(dpr,dpr);return [o,a];
}
function buildScene(){
  const portrait=width<height*.9,img=pond.bank?images.tall:images.wide;
  let a;[back,a]=layer();
  a.fillStyle="#729284";a.fillRect(0,0,width,height);
  if(img.naturalWidth){
    const sw=img.width*(portrait?(pond.bank?.79:.54):.95),sx=(img.width-sw)*(pond.bank?.25:.63);
    const sy=img.height*(pond.bank?.42:.37),shore=height*.345;
    a.drawImage(img,sx,0,sw,sy,0,0,width,shore+.5);
    a.drawImage(img,sx,sy,sw,img.height-sy,0,shore,width,height-shore);
  }
  const tone=a.createLinearGradient(0,0,0,height);
  tone.addColorStop(0,pond.evening?"#e59b6657":"#fbce7922");tone.addColorStop(.4,pond.evening?"#a8854f48":"#e4be6c17");tone.addColorStop(1,"#122a2950");
  a.fillStyle=tone;a.fillRect(0,0,width,height);
  const channel=a.createLinearGradient(0,0,width,0);
  channel.addColorStop(0,"#102d3919");channel.addColorStop(.4,"#15354125");channel.addColorStop(.63,"#b8a05a09");channel.addColorStop(.86,"#d9b5601f");channel.addColorStop(1,"#d9b56008");
  a.fillStyle=channel;a.fillRect(0,height*.35,width,height*.65);
  [grass,a]=layer();
  const r=U.rng(710391);const tufts=[];
  for(let i=0;i<140;i++){
    const y=r.range(.4,22.3),x=reedEdge(y)+r.range(.75,3.8);
    if(Math.sin(y*.62)+r.range(-.7,.7)<-.82)continue;
    tufts.push({x,y});
  }
  tufts.sort((p,q)=>q.y-p.y);
  for(const tuft of tufts){
    const p=project(tuft.x,tuft.y),k=perspective(tuft.y),s=Math.min(width*.085,height*.14)*k*(.49+r()*.72);
    a.lineCap="round";
    for(let i=0;i<13;i++){
      const dx=(r()-.5)*s*.47,lean=(r()-.41)*s*.60,h=s*(.38+r()*.74),x=p.x+dx,y=p.y+r()*3*k;
      a.strokeStyle="rgba(54,58,32,.20)";a.lineWidth=Math.max(.6,k*1.6);a.beginPath();a.moveTo(x,y);a.quadraticCurveTo(x+lean*.2,y+h*.32,x+lean*.8,y+h*.55);a.stroke();
      a.fillStyle=r.pick(["#627243","#627437","#889047","#475b36","#a1a158"]);a.beginPath();a.moveTo(x-.62*k,y);a.quadraticCurveTo(x+lean*.12-1.2*k,y-h*.55,x+lean,y-h);a.quadraticCurveTo(x+lean*.23+.65*k,y-h*.56,x+1*k,y);a.fill();
      if(i%5===0){a.strokeStyle="#765438";a.lineWidth=2.2*k;a.beginPath();a.moveTo(x+lean*.94,y-h*.98);a.lineTo(x+lean*.83,y-h*.85);a.stroke();}
    }
  }
  cached=[width,height,pond.bank,pond.evening].join("-");
}
function ellipse(x,y,rx,ry,col,lw=1){
  if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.strokeStyle=col;c.lineWidth=lw;c.stroke();
}
function renderEffect(e){
  const u=e.age/e.life;if(u>=1)return;
  const p=project(e.x,e.y),k=perspective(e.y),unit=Math.max(26,Math.min(width,height)*.093)*k;
  c.save();c.globalAlpha=(1-u)*.94;
  if(e.type==="fry"||e.type==="feed"){
    const r=U.rng(e.seed);
    for(let i=0;i<(e.type==="fry"?9:4);i++){
      const dx=r.range(-1.6,1.6)*unit,dy=r.range(-.46,.46)*unit;
      const t=clamp((u-i*.021)*2.1,0,1),x=p.x+dx*t,y=p.y+dy*t;
      if(u<i*.021)continue;
      ellipse(x,y,unit*(.07+.50*u),unit*(.018+.12*u),"rgba(244,239,197,.92)",1.15);
      if(t<1){c.strokeStyle="#f5f0c9";c.lineWidth=1.7;c.beginPath();c.moveTo(x-2,y);c.quadraticCurveTo(x,y-Math.sin(t*Math.PI)*unit*.21,x+dx*.13,y-1);c.stroke();}
    }
  }else if(e.type==="wake"){
    // Two diverging crests trail the moving fish, even with no camera below water.
    const length=.32+u*1.35, spread=.14+u*.44,dx=Math.cos(e.dir),dy=Math.sin(e.dir);
    for(const side of [-1,1]){
      const tail=project(e.x-dx*length-dy*spread*side,e.y-dy*length+dx*spread*side);
      const mid=project(e.x-dx*length*.4-dy*spread*.8*side,e.y-dy*length*.4+dx*spread*.8*side);
      for(const [color,off,w] of [["#263c37aa",1.3,2.7],["#fff3cddc",0,1.15]]){
        c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(p.x,p.y+off);c.quadraticCurveTo(mid.x,mid.y+off,tail.x,tail.y+off);c.stroke();
      }
    }
  }else if(e.type==="turn"){
    const spread=unit*(.15+u*.88);
    c.strokeStyle="#34463bea";c.lineWidth=2;c.beginPath();c.ellipse(p.x,p.y,spread,spread*.27,0,.03,2.95);c.stroke();
    c.strokeStyle="#f8f2d5";c.lineWidth=1.4;c.beginPath();c.ellipse(p.x,p.y-1,spread,spread*.28,0,.05,2.95);c.stroke();
  }else{
    const splash=e.type==="splash",size=unit*(splash?1.12:.30);
    for(let i=0;i<(splash?3:1);i++){
      let t=u-i*.11;if(t<=0)continue;
      ellipse(p.x,p.y,size*(.12+t),size*(.04+t*.29),"rgba(31,53,47,.87)",2);
      ellipse(p.x,p.y-1,size*(.12+t),size*(.04+t*.29),"rgba(248,246,211,.96)",1);
    }
    if(splash && u<.48){
      const r=U.rng(e.seed);c.fillStyle="#fffbe0";
      for(let i=0;i<24;i++){let dx=r.range(-1.1,1.1),h=r.range(.1,1.55),v=u/.48;c.beginPath();c.ellipse(p.x+dx*size*v,p.y-Math.sin(v*Math.PI)*size*.6*h,1.3,1.8,0,0,7);c.fill();}
    }
  }c.restore();
}
function drawFish(f,jump,atNet){
  const p=project(f.x,f.y),k=perspective(f.y);
  const size=Math.min(width,height)*(atNet?.28:f.kind==="pike"?.19:.13)*k;
  const leap=jump>0?Math.sin(Math.PI*(1-jump/.85)):0;
  const lift=leap*size*.85, dir=Math.cos(f.dir)>0?-1:1,angle=atNet?-.12:leap*.78+.11*Math.sin(simTime*8);
  c.save();c.translate(p.x,p.y);c.fillStyle="#102e2a55";c.beginPath();c.ellipse(0,2,size*.42,size*.06,0,0,7);c.fill();c.restore();
  const im=images[f.kind],h=size*im.height/(im.width||3);
  c.save();c.translate(p.x,p.y-lift);c.scale(dir,1);c.rotate(angle);
  c.globalAlpha=atNet||leap>.04?.98:.42+.11*Math.sin(simTime*5);
  if(im.naturalWidth)c.drawImage(im,-size*.5,-h*.5,size,h);
  c.restore();
  return {x:p.x+dir*(-size*.47)*Math.cos(angle),y:p.y-lift-size*.47*Math.sin(angle)};
}
function net(p){
  const w=Math.min(width,height)*.13,h=w*.43;
  c.save();c.translate(p.x,p.y);c.rotate(-.16);
  c.strokeStyle="#715a3e";c.lineWidth=5;c.beginPath();c.moveTo(w*.9,h*.2);c.lineTo(w*2.7,h*3.5);c.stroke();
  c.save();c.beginPath();c.ellipse(0,0,w,h,0,0,7);c.clip();c.fillStyle="#263f383b";c.fillRect(-w,-h,w*2,h*2);c.strokeStyle="#dfd5ad99";c.lineWidth=1;
  for(let i=-w*2;i<w*2;i+=7){c.beginPath();c.moveTo(i,-h);c.lineTo(i+h*1.6,h);c.moveTo(i,h);c.lineTo(i+h*1.6,-h);c.stroke();}
  c.restore();ellipse(0,0,w,h,"#333d32",4);ellipse(0,-1,w,h,"#c5b88a",2);c.restore();
}
function tackle(){
  const shore=project(bankX(),0),f=rig.fish;
  const base={x:width*.88,y:height*1.04};
  const flex=rig.bend, pulse=rig.mode==="bite"?Math.sin(simTime*29)*.025:0;
  const fishSide=f?clamp((f.x-bankX())*.010,-.10,.10):0;
  const tip={x:width*(.54+rig.tip*.12+fishSide+flex*.035),y:height*(.56+flex*.088+pulse+(rig.mode==="cast"?-.15*Math.sin(rig.air/.72*Math.PI):0))};
  const ctl={x:width*(.70+rig.tip*.07),y:height*(.77-flex*.13)};
  function rodAt(t){let v=1-t;return {x:v*v*base.x+2*v*t*ctl.x+t*t*tip.x,y:v*v*base.y+2*v*t*ctl.y+t*t*tip.y};}
  let end=null;
  if(f && ["fight","bite","net"].includes(rig.mode)){
    if(rig.mode==="net")net(project(f.x,f.y));
    end=drawFish(f,rig.jump||0,rig.mode==="net");
  }else if(rig.lure){
    end=project(rig.lure.x,rig.lure.y);
    if(rig.mode==="cast"){
      const u=clamp(rig.air/.72,0,1);end={x:U.lerp(tip.x,end.x,u),y:U.lerp(tip.y,end.y,u)-Math.sin(u*Math.PI)*height*.33};
    }
    const s=Math.max(9,Math.min(width,height)*.035)*perspective(rig.lure.y);
    c.save();c.translate(end.x,end.y);c.rotate(-.5+Math.sin(simTime*25)*.09*rig.lure.speed);
    if(images.minnow.naturalWidth)c.drawImage(images.minnow,-s/2,-s*.3,s,s*.62);
    c.restore();
  }
  if(end){
    const slack=rig.mode==="fight"?(1-clamp(rig.tension,0,1))*.058:rig.hold?.011:.031;
    const drawLine=(color,w,off)=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(tip.x,tip.y+off);c.quadraticCurveTo((tip.x+end.x)/2,(tip.y+end.y)/2+height*slack+off,end.x,end.y+off);c.stroke();};
    drawLine("#1d3d3d99",1.9,.7);drawLine(rig.tension>.88&&rig.mode==="fight"?"#ffe09f":"#e4edd3d9",1,0);
  }
  const scale=Math.min(width,height)/510;
  for(let i=0;i<44;i++){
    let q=i/44,r=(i+1)/44,p=rodAt(q),v=rodAt(r);
    c.strokeStyle=q<.20?(i%4?"#956d46":"#74543a"):i%11===0?"#c2af77":"#243635";
    c.lineWidth=Math.max(1,(q<.20?10:5.7*(1-q)+1)*scale);c.lineCap="round";c.beginPath();c.moveTo(p.x,p.y);c.lineTo(v.x,v.y);c.stroke();
    c.strokeStyle="#ddd4ad90";c.lineWidth=.85;c.beginPath();c.moveTo(p.x+1,p.y);c.lineTo(v.x+1,v.y);c.stroke();
  }
  for(const t of [.29,.50,.70,.85,.98]){
    const p=rodAt(t);ellipse(p.x-1,p.y+2,Math.max(1,3.8*(1-t)*scale),Math.max(1,4.6*(1-t)*scale),"#b9baaa",1.2);
  }
  const hub=rodAt(.39),sz=clamp(Math.min(width,height)*.123,35,86);
  if(images.reel.naturalWidth){c.save();c.translate(hub.x-2,hub.y+sz*.22);c.rotate(.26);c.drawImage(images.reel,-sz*.46,-sz*.46,sz,sz);c.restore();}
}
function draw(){
  if(cached!==[width,height,pond.bank,pond.evening].join("-"))buildScene();
  c.drawImage(back,0,0,width,height);
  // Displace narrow reflection bands below the far bank, preserving the shoreline.
  for(let i=0;i<42;i++){
    const y=height*(.355+i*.0145),h=1+1.9*i/42;
    const dx=Math.sin(simTime*1.15+i*.74)*(.55+i*.04);
    c.drawImage(back,2*dpr,y*dpr,(width-4)*dpr,h*dpr,2+dx,y,width-4,h);
  }
  c.drawImage(grass,0,0,width,height);
  fx.forEach(renderEffect);tackle();
  if(aim){
    const p=project(aim.x,aim.y);ellipse(p.x,p.y,18,6,"#fff4c4",1.6);
    c.fillStyle="#1d382b";c.fillRect(p.x-20,p.y-27,40,17);c.fillStyle="#fff6d8";c.font="11px Rubik";c.textAlign="center";c.fillText(Math.round(aim.y)+" м",p.x,p.y-15);
  }
}

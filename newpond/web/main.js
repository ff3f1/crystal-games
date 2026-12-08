"use strict";
const $=id=>document.getElementById(id);
let aim=null,waterId=null,reelId=null,startX=0,startY=0,reelY=0,displayKey="";
const panel=$("panel"),shade=$("shade"),reel=$("reel");
function textNode(tag,text){const el=document.createElement(tag);el.textContent=text;panel.appendChild(el);return el;}
function button(text,fn,primary){const el=textNode("button",text);if(primary)el.className="primary";el.onclick=fn;return el;}
function openPanel(){blocked=true;rig.hold=false;rig.tip=0;aim=null;waterId=null;reelId=null;shade.hidden=false;panel.textContent="";}
function closePanel(){shade.hidden=true;blocked=false;displayKey="";}
function showCatch(){
  const f=pond.fish.find(v=>v.id===pond.landed);if(!f){pond.landed=null;idleRig();closePanel();save();return;}
  openPanel();textNode("small","В ПОДСАКЕ");textNode("h2",species(f)+" · "+U.kg(f.kg));
  const image=document.createElement("img");image.src=images[f.kind].src;image.alt=species(f);panel.appendChild(image);
  textNode("p","Камышовый плёс · Минноу 90");
  button("Забрать в садок",()=>decideCatch(true),true);button("Отпустить",()=>decideCatch(false));
}
function menu(){
  if(rig.mode==="land"){showCatch();return;}
  openPanel();textNode("small","КАМЫШОВЫЙ ПЛЁС");textNode("h2","На берегу");
  textNode("p","В садке "+pond.creel.length+" · "+U.kg(pond.creel.reduce((n,f)=>n+f.kg,0)));
  if(pond.creel.length)textNode("p",pond.creel.map(f=>species(f)+" "+U.kg(f.kg)).join(" · "));
  button("Продолжить ловлю",closePanel,true);
  if(rig.mode==="ready"){
    button(pond.bank?"Вернуться к камышу":"Перейти к берёзе",()=>{pond.bank=1-pond.bank;save();closePanel();hint("Тот же пруд. Новый угол заброса",2.5);});
    if(!pond.evening)button("Дождаться вечера",evening);
  }else if(rig.mode==="retrieve"){button("Вымотать снасть",()=>{finishCast();closePanel();});}
  button("Звук "+(pond.sound?"включён":"выключен"),()=>{pond.sound=!pond.sound;save();menu();});
}
$("options").onclick=()=>{sound.start();menu();};
function ui(){
  let stage="С БЕРЕГА",title="Куда бросим?",help="Коснись воды чуть дальше всплеска.",action="Катушка";
  switch(rig.mode){
  case "cast":stage="ЗАБРОС";title="Воблер в полёте";help="Дождись приводнения.";break;
  case "retrieve":
    stage=Math.round(distance(rig.lure,{x:bankX(),y:0}))+" М  /  МИННОУ";
    title=rig.hold?(rig.pace>.84?"Быстрая проводка":rig.pace<.27?"Медленная проводка":"Ровная проводка"):"Пауза";
    help=rig.hold?"Палец вверх — быстрее. Вторым веди удилище.":"Зажми катушку для проводки, отпусти у буруна.";
    action="Мотать";break;
  case "bite":stage="ПОКЛЁВКА";title="Удар в руку";help="Нажми подсечку, пока рыба держит воблер.";action="Подсечь";break;
  case "fight":stage=Math.round(distance(rig.fish,{x:bankX(),y:0}))+" М  /  НАТЯЖЕНИЕ";
    title=rig.surge>0?"Рывок в сторону":rig.tension<.23?"Слабина":"Рыба на леске";help=rig.surge>0?"Отпусти катушку.":"Выбирай леску. Тяни удилище от камыша.";action="Мотать";break;
  case "net":stage="У БЕРЕГА";title="Заводи в подсак";help="Подними обод, пока рыба перед тобой.";action="Поднять";break;
  case "land":stage="УЛОВ";title="Рыба в подсаке";help="";action="Садок";break;
  }
  const bank=(pond.bank?"У берёзы":"У камыша")+"  ·  "+(pond.evening?"19:40":"07:15");
  const sign=msgUntil>simTime?msg:"",key=[stage,title,help,action,bank,sign,rig.hold].join("|");
  if(key!==displayKey){displayKey=key;$("phase").textContent=stage;$("headline").textContent=title;$("help").textContent=help;$("act").textContent=action;$("bank").textContent=bank;$("sign").textContent=sign;reel.classList.toggle("held",rig.hold);$("gauge").hidden=rig.mode!=="fight";}
  if(rig.mode==="fight")$("gauge").firstElementChild.style.left=clamp(rig.tension*94,0,98)+"%";
  if(rig.hold)reel.firstElementChild.style.transform="rotate("+Math.round(simTime*(130+rig.pace*240))+"deg)";
}
cvs.addEventListener("pointerdown",e=>{
  if(blocked||waterId!==null)return;sound.start();waterId=e.pointerId;cvs.setPointerCapture(waterId);
  startX=e.clientX;startY=e.clientY;
  if(rig.mode==="ready" && e.clientY>=height*.358)aim=unproject(startX,startY);
  else if(rig.mode==="ready")hint("Целься в воду перед дальним берегом");
});
cvs.addEventListener("pointermove",e=>{
  if(e.pointerId!==waterId)return;
  if(aim)aim=unproject(e.clientX,e.clientY);
  else if(["fight","retrieve"].includes(rig.mode))rig.tip=clamp((e.clientX-startX)/(width*.25),-1,1);
});
function endWater(e){
  if(e.pointerId!==waterId)return;
  if(e.type==="pointerup" && aim && !blocked)cast(aim.x,aim.y);
  aim=null;waterId=null;rig.tip=0;
}
for(const ev of ["pointerup","pointercancel","lostpointercapture"])cvs.addEventListener(ev,endWater);
reel.addEventListener("pointerdown",e=>{
  if(reelId!==null||blocked)return;e.preventDefault();reelId=e.pointerId;reelY=e.clientY;reel.setPointerCapture(reelId);press();
});
reel.addEventListener("pointermove",e=>{if(e.pointerId===reelId && rig.mode==="retrieve")rig.pace=clamp(.56+(reelY-e.clientY)/Math.min(height*.14,80),0,1);});
function endReel(e){if(e.pointerId===reelId){rig.hold=false;reelId=null;}}
for(const ev of ["pointerup","pointercancel","lostpointercapture"])reel.addEventListener(ev,endReel);
window.pondPause=()=>{rig.hold=false;rig.tip=0;waterId=null;reelId=null;aim=null;save();};
document.addEventListener("visibilitychange",()=>{if(document.hidden)window.pondPause();});
window.addEventListener("pagehide",window.pondPause);window.addEventListener("resize",resize);
window.addEventListener("contextmenu",e=>e.preventDefault());
resize();save();if(rig.mode==="land")showCatch();
let previous=performance.now();
function frame(now){
  const elapsed=Math.min(.18,Math.max(0,(now-previous)/1000));previous=now;
  if(!document.hidden){for(let left=elapsed;left>.00001;left-=1/45)tick(Math.min(1/45,left));draw();ui();}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

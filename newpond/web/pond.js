/* Coordinates in metres, origin on the near bank. Fish and lure integrate separately. */
"use strict";
const U = FZ.U;
const KEY = "newpond.outing.v1";
const clamp = U.clamp;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const reedEdge = y => 1.55 + .31*y + .50*Math.sin(y*.34);
const bed = (x,y) => .45 + .035*y + 1.8/(1+Math.exp((x+1)*1.25));
const species = f => f.kind === "pike" ? "Щука" : "Окунь";
function newOuting() {
  const seed = Math.floor(Math.random()*2147483647), r=U.rng(seed);
  const fish = [[4.8,13.4,"pike"],[-6,18,"pike"],[-1.5,10,"perch"],[-4.8,13.6,"perch"],[3.0,7,"perch"]].map(([x,y,kind],id)=>{
    x+=r.range(-.5,.5); y+=r.range(-.7,.7);
    return {id,kind,x,y,hx:x,hy:y,z:kind==="pike"?.65:1.05,dir:r.range(0,6.28),offset:r.range(0,6.28),kg:kind==="pike"?r.range(1.6,3.8):r.range(.23,.59),fear:0};
  });
  return {seed,fish,creel:[],time:0,evening:false,bank:0,sound:true,landed:null};
}
function loadOuting(){
  try {const s=JSON.parse(localStorage.getItem(KEY)); if(s && Array.isArray(s.fish) && Array.isArray(s.creel)) return s;} catch(e){}
  return newOuting();
}
const pond=loadOuting();
const rig={mode:pond.landed!=null?"land":"ready",tip:0,hold:false,pace:.55,tension:.45,fish:null,bend:0};
let blocked=false, saveClock=0, msg="",msgUntil=0, simTime=0;
const fx=[];
const bankX=()=>pond.bank? -3.7:0;
function save(){try{localStorage.setItem(KEY,JSON.stringify(pond));}catch(e){hint("На устройстве не удалось сохранить вылазку",5);}}
function hint(s,t=2){msg=s;msgUntil=simTime+t;}
function effect(type,x,y,life=1,dir=0){fx.push({type,x,y,age:0,life,dir,seed:(Math.random()*1e6)|0});if(fx.length>70)fx.shift();}
function anchor(f){
  const shift=pond.evening?(f.kind==="pike"?-1.6:1.4):0;
  return {x:f.hx+shift+Math.sin(pond.time*.14+f.offset)*.65,y:f.hy+shift*1.3+Math.cos(pond.time*.13+f.offset)*.8};
}
function move(f,goal,speed,dt,turn=3){
  const dx=goal.x-f.x,dy=goal.y-f.y,d=Math.hypot(dx,dy); if(d<.05)return;
  const ang=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(ang-f.dir),Math.cos(ang-f.dir));
  f.dir+=clamp(delta,-turn*dt,turn*dt);
  const step=Math.min(d,speed*dt);
  f.x=clamp(f.x+Math.cos(f.dir)*step,-12.5,12.5); f.y=clamp(f.y+Math.sin(f.dir)*step,.7,24);
}
function idleRig(){Object.assign(rig,{mode:"ready",lure:null,fish:null,hold:false,tip:0,bend:0});}
function scare(f,t){f.fear=t;f.interest=0;f.follow=false;f.dir+=1.9;}
function cast(x,y){
  if(rig.mode!=="ready")return;
  Object.assign(rig,{mode:"cast",air:0,tip:0,fish:null,hold:false,lure:{x,y,z:0,speed:0,pause:0,drawn:0},bend:0});
  sound.play("cast");hint("");
}
function finishCast(){
  if(rig.mode!=="retrieve")return;
  const follower=pond.fish.find(f=>f.follow);
  if(follower)scare(follower,3);
  idleRig();hint(follower?"Развернулась у берега. Попробуй паузу у травы":"Воблер у берега. Выбери новую точку");
}
function strike(f){
  rig.mode="bite";rig.fish=f;rig.window=1.85;rig.hold=false;rig.bend=.8;
  effect("splash",f.x,f.y,1.3);sound.play("hit");hint("Удар! Нажми подсечку",1.9);
}
function press(){
  if(blocked)return;
  sound.start();
  if(rig.mode==="bite"){
    rig.mode="fight";rig.fightTime=0;rig.energy=1;rig.tension=.44;rig.danger=0;rig.loose=0;
    rig.surge=0;rig.nextRun=1.5;rig.runs=0;rig.jump=0;rig.hold=true;rig.bend=.6;
    sound.play("hook");hint("Есть! На рывке отпусти катушку",2.4);
  } else if(rig.mode==="retrieve"||rig.mode==="fight"){rig.hold=true;rig.pace=.56;}
  else if(rig.mode==="net"){
    rig.hold=false;pond.landed=rig.fish.id;rig.mode="land";save();showCatch();
  } else if(rig.mode==="ready"){hint("Коснись всплеска или воды чуть дальше него");}
}
function endFight(reason){
  if(rig.fish){effect("wake",rig.fish.x,rig.fish.y);scare(rig.fish,6);}
  idleRig();sound.play("loss");hint(reason,4);save();
}
function decideCatch(keep){
  const f=pond.fish.find(v=>v.id===pond.landed);
  if(f){
    if(keep){pond.creel.push({id:f.id,kind:f.kind,kg:f.kg});pond.fish=pond.fish.filter(v=>v.id!==f.id);}
    else {scare(f,8);f.y=Math.max(2,f.y);}
  }
  pond.landed=null;idleRig();save();closePanel();hint(keep?"Улов в садке. Пруд запомнил эту рыбу":"Хвост мелькнул у берега. Рыба отпущена",3);
}
function retrieve(dt){
  const l=rig.lure, tx=bankX()+rig.tip*3.6;
  l.speed=U.damp(l.speed,rig.hold?1.65+rig.pace*3.45:0,7,dt);
  const dx=tx-l.x,dy=-1.7-l.y,d=Math.hypot(dx,dy);
  l.x+=dx/d*l.speed*dt;l.y+=dy/d*l.speed*dt;l.drawn+=l.speed*dt;
  l.z=U.damp(l.z,rig.hold?Math.min(bed(l.x,l.y)-.12,.33+l.speed*.17):.48,2,dt);
  l.pause=l.speed<.75?l.pause+dt:0;
  if(l.y<.85){finishCast();return;}
  if(l.speed>.25 && Math.floor(simTime*8)!==Math.floor((simTime-dt)*8))effect("lure",l.x,l.y,.8);
}
function simFish(f,dt){
  if(f===rig.fish && ["bite","fight","net","land"].includes(rig.mode) || f.id===pond.landed)return;
  const h=anchor(f), l=rig.mode==="retrieve"?rig.lure:null;
  f.fear=Math.max(0,f.fear-dt);
  const d=l?distance(f,l):99, dz=l?Math.abs(f.z-l.z):9;
  const pike=f.kind==="pike", vision=(pike?3.7:2.9)+(pond.evening?.65:0);
  if(l && !f.fear && d<(f.follow?vision+1.6:vision) && dz<1.6 && (f.follow||l.speed>.35||l.drawn>.35)){
    if(!f.follow){f.follow=true;f.interest=0;f.watch=0;f.cue=0;}
    f.watch+=dt;
    const pace=l.speed, inCover=Math.abs(l.x-reedEdge(l.y))<2.2;
    const attractive=pace<4.2 && pace>.35;
    f.interest=clamp(f.interest+dt*(attractive?(inCover?.96:.63):pace>4.65?-.9:.26),0,3);
    move(f,l,(pike?3.35:3.85)+(pond.evening?.4:0),dt,5.4);
    f.z=U.damp(f.z,Math.max(.18,l.z-.12),1.7,dt);
    f.cue-=dt;if(f.cue<=0){effect("wake",f.x,f.y,1.1,f.dir);f.cue=.32;}
    if(f.watch>.32 && f.watch-dt<=.32)hint("За приманкой тянется второй ус",2.3);
    if(d<1.0 && f.interest>(pond.evening?.43:.62) && (pike?l.pause>.16: (l.pause>.12 || f.interest>1.5 && pace<3.2))){
      strike(f);return;
    }
    if(f.watch>1.0 && (pace>4.65 || (f.watch>3.1 && !l.pause && d<2.6))){
      scare(f,3.2);effect("turn",f.x,f.y,1.6);hint("Бурун ушёл в сторону. Сбавь ход у кромки",3);
    }
  } else {
    if(f.follow){f.follow=false;f.interest=0;if(l){effect("turn",f.x,f.y,1.4);hint("След отстал от воблера",2);}}
    const goal=f.fear>1?{x:h.x+1.1,y:h.y+1.6}:h;
    move(f,goal,f.fear?1.35:pond.evening?.86:.5,dt);
    f.z=U.damp(f.z,Math.min(bed(f.x,f.y)-.12,pike?.71:1.12),1.0,dt);
    f.cue=(f.cue==null?(pike?.6:2.3)+f.id*.45:f.cue)-dt;
    if(f.cue<=0){effect(pike?"fry":"feed",f.x,f.y,1.9);f.cue=pike?4.6+f.id*.7:6.7+f.id*.5;}
  }
}
function fight(dt){
  const f=rig.fish;rig.fightTime+=dt;rig.nextRun-=dt;rig.jump=Math.max(0,rig.jump-dt);
  if(rig.nextRun<=0){
    rig.runs++;rig.surge=(f.kind==="pike"?1.5:1.15)*(.66+rig.energy*.38);
    rig.nextRun=rig.surge+2.55+(1-rig.energy)*1.1;
    const cover=reedEdge(f.y)+.8;
    rig.runGoal={x:rig.runs%2?cover:clamp(f.x-4,-10,8),y:Math.min(23,f.y+2.5)};
    if(f.kind==="pike" && rig.runs%2===0){rig.jump=.85;sound.play("splash");}
    hint(rig.jump?"Свечка! Удержи контакт":"Рывок! Дай фрикциону стравить",1.5);
  }
  rig.surge=Math.max(0,rig.surge-dt);
  const running=rig.surge>0, shore={x:bankX()+rig.tip*2.6,y:-1.3};
  let target=running?rig.runGoal:shore;
  if(running){target={x:target.x+rig.tip*2.1,y:target.y};}
  move(f,target,running?1.75+rig.energy:rig.hold?3.45+(1-rig.energy)*1.5:.48,dt,running?4:5);
  rig.energy=Math.max(.12,rig.energy-dt*(rig.hold && !running?.104:.027));
  const cover=f.x>reedEdge(f.y)+.4;
  const pull=running?(rig.hold?1.24+(cover?.13:0):.62):rig.hold?.53:0;
  rig.tension=clamp(U.damp(rig.tension,pull,running?2.45:1.8,dt),0,1.25);
  rig.danger=rig.tension>.95?rig.danger+dt:Math.max(0,rig.danger-dt*2);
  rig.loose=rig.tension<.13?rig.loose+dt:Math.max(0,rig.loose-dt*2);
  rig.bend=rig.tension;
  if(rig.danger>.56){endFight("Обрыв на рывке. Отпусти подмотку, когда затрещит фрикцион");return;}
  if(rig.loose>1.45){endFight("Сход на слабине. После рывка выбирай леску");return;}
  if(running)sound.drag(simTime);
  if(Math.floor(simTime*6)!==Math.floor((simTime-dt)*6))effect("wake",f.x,f.y,1.0,f.dir);
  if(distance(f,{x:bankX(),y:0})<3.1 && !running){
    rig.mode="net";rig.hold=false;hint("Рыба у ног. Заводи в подсак",4);sound.play("splash");
  }
}
function tick(dt){
  if(blocked)return;
  simTime+=dt;pond.time+=dt;
  fx.forEach(e=>e.age+=dt);while(fx.length && fx[0].age>fx[0].life)fx.shift();
  if(rig.mode==="cast"){rig.air+=dt;if(rig.air>=.72){
    rig.mode="retrieve";effect("splash",rig.lure.x,rig.lure.y,1.35);sound.play("splash");
    for(const f of pond.fish)if(distance(f,rig.lure)<.85)scare(f,3);
  }}else if(rig.mode==="retrieve")retrieve(dt);
  else if(rig.mode==="bite"){rig.window-=dt;if(rig.window<=0)endFight("Воблер выплюнут. Подсекай сразу после удара");}
  else if(rig.mode==="fight")fight(dt);
  for(const f of pond.fish)simFish(f,dt);
  if((saveClock+=dt)>1.3){saveClock=0;save();}
}
function evening(){
  if(!pond.evening){
    pond.evening=true;pond.time+=180;
    // Simulate the skipped patrol, with the original individuals and their catch history.
    for(let i=0;i<180;i++)for(const f of pond.fish){f.fear=Math.max(0,f.fear-.25);move(f,anchor(f),.85,.25);}
  }
  save();closePanel();hint("Вечер. Ищи бой малька на мелководье",3);
}

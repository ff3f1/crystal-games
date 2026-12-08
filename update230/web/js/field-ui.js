(function(FZ) {
  "use strict";
  const {Game:G, UI, Field:F, U}=FZ, $=U.$, ic=UI.ic;
  const metres=n=>Number.isFinite(n)?n.toFixed(1).replace(".",",")+" м":"—";
  UI.fieldMetres=metres;
  const clock=h=>String(Math.floor(h)).padStart(2,"0")+":"+String(Math.floor((h%1)*60)).padStart(2,"0");
  const idle=r=>r.state==="idle"||r.state==="nohole";
  const mark='<svg class="float-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="14.6" stroke="currentColor"/><g transform="rotate(32 16 16)"><path d="M16 4v7m0 9v8" stroke="currentColor" stroke-width="1.6"/><path d="M13 14a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z" fill="currentColor"/><path d="M13 16h6" stroke="#1b302c" stroke-width="1.5"/></g></svg>';
  const arrow='<svg class="field-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12h17m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const chapters=[
    ["mMap","map","Водоёмы",()=>UI.showMap()],["mShop","bag","Снасти",()=>UI.showShop()],
    ["mJournal","book","Дневник",()=>UI.showJournal()],["mAtlas","fish","Атлас рыб",()=>UI.showAtlas()],
    ["mJourney","map","Экспедиции",()=>UI.showJourney()],["mDuel","cup","Три заброса",()=>UI.showDuel()],
    ["mRival","cup","Пари с другом",()=>FZ.Rival.open()],["mQuests","list","Задания",()=>UI.showQuests()],
    ["mTour","star","Турнир дня",()=>UI.showTour()],["mForecast","wave","Гид по клёву",()=>UI.showGuide()],
    ["mSet","gear","Настройки",()=>UI.showSettings()],["mHelp","book","Как играть",()=>UI.showHelp()]
  ];
  const chapter=([id,icon,label])=>'<button type="button" id="'+id+'">'+ic(icon)+'<span>'+label+'</span></button>';
  function marks(s) { return G.state().fieldAtlas?.[s.loc.id]?.[F.layer(s)]?.marks || {}; }
  function chartHTML(s) {
    const sites=F.chart(s.loc).sites, known=marks(s),projection=F.chartProjection(F.chart(s.loc));
    const buttons=sites.map(site=>{
      const p=projection.point(site.X,site.Z),done=known[site.id];
      return '<button type="button" class="field-pin" data-site="'+site.id+'" style="left:'+p.x*100+'%;top:'+p.y*100+'%" aria-label="'+site.name+(done?', улов отмечен':'')+'" aria-pressed="false"><span>'+(site.index+1)+'</span>'+(done?'<i>✓</i>':'')+'</button>';
    }).join("");
    return '<div class="field-chart" role="group" aria-label="Выбор точки ловли"><canvas aria-hidden="true"></canvas>'+buttons+'<span class="chart-shore">Берег</span></div>';
  }
  function panelHTML(s) {
    const count=Object.keys(marks(s)).length;
    return '<div class="plan-heading"><h2>Карта глубин</h2><button class="field-progress" type="button" aria-label="Маршрут, отмечено '+count+' из 3">'+ic("map")+' '+count+' / 3</button></div>'+
      chartHTML(s)+'<div class="site-detail" aria-live="polite"><div class="site-line"><strong></strong><span></span></div><p></p></div>';
  }
  let chartObserver;
  function detachChart() { chartObserver?.disconnect(); chartObserver=null; }
  function attachChart(root,s,onChoose) {
    detachChart();
    const canvas=root.querySelector("canvas");
    function paint(){if(canvas.isConnected)F.drawChart(canvas,s.loc);}
    if(window.ResizeObserver){ chartObserver=new ResizeObserver(paint);chartObserver.observe(canvas); }
    paint();
    document.fonts?.ready.then(paint);
    const sites=F.chart(s.loc).sites;
    const select=site=>{
      root.querySelectorAll("[data-site]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.site===site.id)));
      const info=root.querySelector(".site-detail");
      info.querySelector("strong").textContent=site.name;
      info.querySelector(".site-line span").textContent=metres(F.depth(s.loc,site.X,site.Z))+" глуб.";
      const known=marks(s)[site.id], fish=G.biteTable(site).sort((a,b)=>b[1]-a[1]).slice(0,2).map(row=>row[0].n.toLowerCase());
      info.querySelector("p").textContent=known?"Рекорд точки · "+FZ.SP[known.sid].n+" · "+U.kg(known.best):
        fish.length?"На эту снасть · "+fish.join(", "):"Для этой точки попробуй другую наживку";
      onChoose(site);
    };
    for(const button of root.querySelectorAll("[data-site]"))button.onclick=()=>{FZ.Sound.click();select(sites.find(site=>site.id===button.dataset.site));};
    select(F.selected(s));
  }
  function route(s,back) {
    const records=marks(s), done=Object.keys(records).length;
    const html=F.chart(s.loc).sites.map(site=>{
      const entry=records[site.id];
      return '<li><span class="route-number">'+(entry?'✓':site.index+1)+'</span><div><b>'+site.name+'</b><small>'+metres(F.depth(s.loc,site.X,site.Z))+'</small></div><strong>'+(entry?FZ.SP[entry.sid].n+'<small>'+U.kg(entry.best)+'</small>':'Улова пока нет')+'</strong></li>';
    }).join('');
    UI.sheet('<div class="eyebrow">'+(s.ice?'ЛЕДОВЫЙ':'БЕРЕГОВОЙ')+' МАРШРУТ</div><h2>'+s.loc.n+'</h2><div class="scroll"><p class="route-intro">'+(done===3?'Все три точки отмечены в дневнике.':'Поймай по одной рыбе в каждой отмеченной точке. За полный маршрут — '+F.bonusXP+' опыта.')+'</p><ol class="route-list">'+html+'</ol></div>',back);
  }

  function rangeOK(s,site) { return s.ice || site.Z<=G.maxCast(); }
  function showFieldMap() {
    const s=G.sess(),r=G.rig();
    if(!s||s.duel)return;
    const change=idle(r)||r.state==="wait";
    let pick;
    const sh=UI.sheet('<div class="field-sheet"><div class="eyebrow">'+s.loc.n+'</div>'+panelHTML(s)+'<button id="fieldApply" class="field-primary"></button></div>',detachChart);
    const apply=sh.querySelector("#fieldApply");
    attachChart(sh,s,site=>{
      pick=site;
      apply.disabled=!change||!rangeOK(s,site);
      const action=!change?"Сначала закончи вываживание":!rangeOK(s,site)?"Слишком далеко для этой удочки":
        s.ice?"Пробурить здесь":r.state==="wait"?"Смотать и забросить сюда":"Забросить сюда";
      apply.innerHTML='<span>'+action+'</span>'+arrow;
    });
    sh.querySelector(".field-progress").onclick=()=>{detachChart();route(s,showFieldMap);};
    apply.onclick=()=>{
      if(apply.disabled||G.rig()!==r)return;
      if(!s.ice&&r.state==="wait")G.retrieve();
      F.choose(s,pick); UI.closeSheet();
      if(s.ice)G.drill();else G.cast(pick.X,pick.Z);
    };
  }
  UI.showMenu=function() {
    FZ.Input?.actionUp();
    const s=G.sess(), st=G.state(),r=G.rig();
    if(s.duel){UI.pauseDuel();return;}
    const ov=$("ovMenu"), resume=!idle(r);
    const photo=s.loc.id==="pond"?(s.ice?"assets/field/pond-ice.webp":"assets/field/pond-open.webp"):FZ.Cinematic.urlFor(s.loc.id,s.season);
    ov.style.backgroundImage="none";
    ov.innerHTML='<main class="field-home">'+
      '<section class="field-hero"><div class="hero-photo"></div><header class="field-brand"><div>'+mark+'<b>Клюёт!</b></div><button id="cabinExtras" aria-label="Все разделы" aria-controls="cabinDrawer" aria-expanded="false">'+ic("menu")+'</button></header>'+
      '<div class="hero-title"><div class="region-line">'+s.loc.reg+'<i></i>'+FZ.SEASONS[s.season]+'</div><h1>'+s.loc.n+'</h1><div class="hero-weather">'+ic(s.ice?"ice":"wave")+'<span>'+clock(s.hour)+'</span><i></i><span>'+s.wx.temp+'°</span><i></i><span>Ветер '+s.wx.wind+' м/с</span></div></div></section>'+
      '<section class="field-plan">'+panelHTML(s)+'<button class="field-primary" id="mGo" type="button"></button>'+
      '<nav class="field-tabs" aria-label="Разделы">'+chapters.slice(0,3).map(chapter).join("")+'</nav></section>'+
      '<aside id="cabinDrawer" class="field-drawer" hidden><div class="drawer-header"><h2>Рыбацкий лагерь</h2><button id="cabinClose" aria-label="Закрыть">'+ic("x")+'</button></div>'+
      '<div class="drawer-profile">'+FZ.titleOf(st.lvl)+' · ур. '+st.lvl+'<b>'+U.money(st.money)+'</b></div><nav>'+chapters.slice(3).map(chapter).join("")+'</nav></aside></main>';
    ov.querySelector(".hero-photo").style.backgroundImage='url("'+photo+'")';
    ov.classList.add("on");$("hud").classList.add("hide");UI.menuOpen=true;
    const drawer=$("cabinDrawer");
    function drawerOpen(open){drawer.hidden=!open;$("cabinExtras").setAttribute("aria-expanded",String(open));(open?$("cabinClose"):$("cabinExtras")).focus();}
    $("cabinExtras").onclick=()=>drawerOpen(true);$("cabinClose").onclick=()=>drawerOpen(false);
    for(const [id,,,action] of chapters)$(id).onclick=()=>{FZ.Sound.unlock();FZ.Sound.click();action();};
    UI.closeMenu=()=>{detachChart();ov.classList.remove("on");$("hud").classList.remove("hide");UI.menuOpen=false;};
    const go=$("mGo"); let pick;
    attachChart(ov.querySelector(".field-plan"),s,site=>{
      pick=site;go.disabled=!resume&&!rangeOK(s,site);
      const label=resume?"Продолжить ловлю":go.disabled?"Нужна более дальнобойная удочка":s.ice?"Выйти на лёд":"Выйти на точку";
      go.innerHTML='<span>'+label+'</span>'+arrow;
    });
    ov.querySelector(".field-progress").onclick=()=>route(s,()=>UI.showMenu());
    go.onclick=()=>{
      if(go.disabled)return;
      FZ.Sound.unlock();FZ.Sound.click();
      if(!resume)F.choose(s,pick);
      UI.closeMenu();UI.ambience();
    };
  };
  const buildHUD=UI.buildHud;
  UI.buildHud=function(){
    buildHUD();
    const hud=$("hud");
    if($("bField"))return;
    const b=document.createElement("button");b.id="bField";b.className="pill field-map-button";b.type="button";
    b.innerHTML=ic("map")+"<span>Карта</span>";b.setAttribute("aria-label","Карта глубин");b.onclick=showFieldMap;
    hud.appendChild(b);
    const site=document.createElement("div");site.id="fieldWater";hud.appendChild(site);
  };
  UI.fieldHud=function(s,r){
    const hud=$("hud"),at=$("fieldWater"),b=$("bField");
    if(!b||!at)return;
    if(hud.dataset.stage!==r.state)hud.dataset.stage=r.state;
    const canMap=!s.duel&&(idle(r)||r.state==="wait");
    if(b.hidden!==!canMap)b.hidden=!canMap;
    let site;
    if(s.duel)site=null;
    else if(r.state==="idle"&&r.aimSelected&&s.lastAim)site=F.siteAt(s.loc,s.lastAim.X,s.lastAim.Z);
    else if(r.state==="nohole")site=F.selected(s);
    else site=F.chart(s.loc).sites.find(item=>item.id===r.fieldSite);
    const text=site?site.name:"";
    if(at.textContent!==text)at.textContent=text;
  };
})(window.FZ);

"""Exercise the actual packaged WebView assets on a touch-enabled mobile browser."""
import argparse
import functools
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def advance(page, condition, seconds=100):
    """Advance the normal simulation at 60 Hz until the specified visible stage."""
    expr = """(seconds) => {
        const g=FZ.Game,r=g.rig(),s=g.sess();
        for(let i=0;i<60*seconds;i++) {
          if (PREDICATE) return;
          g.update(1/60,s.t+1/60);
        }
        throw Error('Stage timeout: '+JSON.stringify([r.state,r.bite?.phase,r.fish?.s?.n,r.lost?.why]));
    }"""
    page.evaluate(expr.replace("PREDICATE", condition), seconds)
    page.evaluate("()=>new Promise(requestAnimationFrame)")


def touch_fight(page):
    cdp = page.context.new_cdp_session(page)
    page.locator('#hud[data-stage="fight"] #bAct').wait_for()
    page.evaluate("()=>new Promise(requestAnimationFrame)")
    rect = page.locator("#bAct").bounding_box()
    button = {"x": rect["x"]+rect["width"]/2, "y": rect["y"]+rect["height"]/2, "id": 1}
    water = {"x": 44, "y": 245, "id": 2}
    def send(kind, points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})
    send("touchStart", [button])
    send("touchStart", [button, water])
    state = page.evaluate("()=>[FZ.Game.rig().reeling,FZ.Game.rig().tilt,document.elementFromPoint(44,245)?.id]")
    assert state[0] and state[1]<-.5,(state,button)
    send("touchEnd", [button])
    assert page.evaluate("!FZ.Game.rig().reeling && FZ.Game.rig().tilt < -.5")
    send("touchEnd", [])
    assert page.evaluate("FZ.Game.rig().tilt === 0")
    send("touchStart", [water])
    send("touchStart", [water, button])
    send("touchEnd", [water])
    assert page.evaluate("FZ.Game.rig().reeling && FZ.Game.rig().tilt===0")
    send("touchEnd", [])
    assert not page.evaluate("FZ.Game.rig().reeling")
    cdp.detach()


def finish_fight(page, out, *, first=False, ice=False):
    page.wait_for_function("FZ.Game.rig().state==='fight'")
    if first:
        touch_fight(page)
    page.keyboard.down("Space")
    page.evaluate("""()=>{
      const g=FZ.Game,r=g.rig(),s=g.sess();
      for(let i=0;i<60*110 && r.state==='fight';i++){
        const f=r.fish;
        r.reeling=!(f.warning || f.jump || f.phase==='run');
        r.tilt=Math.abs(f.X)>.40*FZ.Scene.maxLat(Math.max(f.Z,5))?-Math.sign(f.X):
          f.phase==='run'?-Math.sign(f.runSpeed||0):0;
        g.update(1/60,s.t+1/60);
      }
    }""")
    page.keyboard.up("Space")
    assert page.evaluate("FZ.Game.rig().state")== "landing",page.evaluate("FZ.Game.rig().lost?.why")
    page.locator("#bAct").tap()
    assert not page.evaluate("FZ.Game.rig().landing.secured")
    advance(page, "r.landing.cooldown===0 && FZ.Field.ready(r.landing) && Math.abs(FZ.Field.offset(r.landing))<.20")
    if first:
        page.screenshot(path=out/"03-podsak.jpg", quality=86)
    for attempt in range(3):
        advance(page, "r.landing.cooldown===0 && FZ.Field.ready(r.landing) && Math.abs(FZ.Field.offset(r.landing))<.20")
        page.locator("#bAct").tap()
        if page.evaluate("FZ.Game.rig().landing.secured"):
            break
    assert page.evaluate("FZ.Game.rig().landing.secured")
    advance(page, "r.state==='result'")
    page.locator("#cRel").wait_for()
    if first or ice:
        page.wait_for_timeout(790)
        page.screenshot(path=out/("06-ice-catch.jpg" if ice else "04-catch.jpg"), quality=86)


def fish_point(page, out, site, *, first=False, ice=False):
    page.locator("#bField").tap()
    page.locator("#ovSheet [data-site="+site+"]").tap()
    page.locator("#fieldApply").tap()
    page.wait_for_function("['fly','settle','drill','wait'].includes(FZ.Game.rig().state)")
    advance(page, "r.state==='wait' && r.hunt?.fish")
    assert page.evaluate("FZ.Game.rig().fieldSite")==site
    if first:
        page.wait_for_timeout(400)
        page.screenshot(path=out/"02-shore.jpg", quality=86)
        page.wait_for_function("FZ.Game.rig().bite?.phase==='take'",timeout=55000)
    else:
        advance(page, "r.bite?.phase==='take'")
    page.locator("#bAct").tap()
    finish_fight(page, out, first=first, ice=ice)
    result=page.evaluate("""()=>{const r=FZ.Game.rig().result;return [r.fieldSite,r.fieldLayer,r.fieldDepth,r.xp]}""")
    assert result[:2]==[site,"ice" if ice else "open"] and result[2]>0
    return result


def season(page, value):
    if not page.evaluate("FZ.UI.menuOpen"):
        page.locator("#bMenu").tap()
    page.locator("#mMap").tap()
    page.locator("[data-season="+value+"]").tap()
    page.locator("[data-travel=pond]").tap()
    page.wait_for_function("v=>FZ.Game.sess().season===v && !FZ.UI.anyOpen()",arg=value,timeout=14000)


def migrate(page, origin, out):
    page.goto(origin+"/old/")
    page.locator("#mGo").wait_for()
    # Produce a real 2.2.2 save, including its legacy journal and an unresolved reward.
    page.evaluate("""()=>{
      const g=FZ.Game,s=g.state();
      s.money=1874;s.seasonPick='summer';s.settings.underwaterView=true;s.tut=4;s.rateAsked=2;
      s.inv.worm=29;s.journal=[{sid:'roach',w:.12,len:15,loc:'pond',season:'summer',mode:'float',kept:false,date:'2026-11-26T06:00:00Z'}];
      s.pendingCatch={sid:'roach',w:.16,len:17,record:true,newSpecies:true,price:13,xp:20,loc:'pond',pct:53,mode:'float',period:'day',date:'2026-11-27',doubled:true};
      g.save(true)
    }""")
    page.goto(origin+"/game/")
    page.locator("#cRel").wait_for()
    assert page.evaluate("FZ.Game.state().money===1874 && FZ.Game.state().inv.worm===29 && FZ.UI.underwaterView()")
    page.locator("#cKeep").tap()
    page.wait_for_function("!FZ.Game.state().pendingCatch")
    assert page.evaluate("FZ.Game.state().money===1900 && FZ.Game.state().journal.length===2 && !FZ.Game.state().fieldAtlas")
    page.locator("#bMenu").tap()
    page.locator("#mJournal").tap()
    assert page.locator(".journal-entry").count()==2
    print("PASS 2.2.2 saved inventory, camera, journal and pending doubled catch",flush=True)


def run(assets, out, legacy):
    out.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        (root/"game").symlink_to(assets.resolve(),target_is_directory=True)
        if legacy:
            with ZipFile(legacy) as apk:
                for name in apk.namelist():
                    if name.startswith("assets/"): apk.extract(name,root/"previous")
            (root/"old").symlink_to(root/"previous/assets",target_is_directory=True)
        http=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(QuietHandler,directory=root))
        threading.Thread(target=http.serve_forever,daemon=True).start()
        origin="http://127.0.0.1:"+str(http.server_port)
        browser=pw.chromium.launch(executable_path=os.environ.get("FISH_BROWSER"),args=["--no-sandbox"])
        errors=[]
        try:
            def mobile():
                page=browser.new_page(viewport={"width":393,"height":852},device_scale_factor=1,locale="ru-RU",is_mobile=True,has_touch=True)
                page.on("pageerror",lambda e: errors.append(str(e)))
                page.on("response",lambda response: errors.append(str(response.status)+" "+response.url) if response.status>=400 else None)
                return page
            if legacy:
                previous=mobile();migrate(previous,origin,out);previous.context.close()
            page=mobile();page.goto(origin+"/game/");page.locator("#mGo").wait_for()
            page.evaluate("FZ.U.rand=FZ.U.rng('field-e2e-pond'); FZ.Game.state().rateAsked=2")
            season(page,"summer")
            page.evaluate("FZ.Game.setBait('bread');FZ.UI.refreshTools()")
            page.locator("#bMenu").tap()
            page.locator("#cabinExtras").tap()
            assert page.locator("#mAtlas").is_visible()
            assert page.evaluate("window.__handleBack()") and not page.locator("#cabinDrawer").is_visible()
            page.wait_for_timeout(300)
            page.screenshot(path=out/"01-field-atlas.jpg",quality=87)
            for size in [(360,640),(852,393),(393,852)]:
                page.set_viewport_size({"width":size[0],"height":size[1]})
                bounds=page.locator("#mGo").bounding_box()
                assert bounds["x"]>=0 and bounds["x"]+bounds["width"]<=size[0]+1
                chart=page.locator(".field-chart canvas")
                assert chart.evaluate("e=>e.width>100 && e.height>60")
                assert page.locator("#mGo").inner_text().strip()
            page.locator("#mGo").tap()
            for i,site in enumerate(["shelf","break","basin"]):
                result=fish_point(page,out,site,first=i==0)
                if i==1:
                    page.reload();page.locator("#cRel").wait_for()
                    assert page.evaluate("FZ.Game.rig().result.fieldSite")==site
                # Both ordinary rewards and doubled rewards must commit once.
                if i==1:
                    page.locator("#cDbl").tap()
                    page.wait_for_function("FZ.Game.state().pendingCatch?.doubled")
                lifetime="(()=>{const s=FZ.Game.state();let n=s.xp;for(let i=1;i<s.lvl;i++)n+=FZ.xpNeed(i);return n})()"
                before_xp=page.evaluate(lifetime)
                reward=page.evaluate("(()=>{const r=FZ.Game.rig().result;return Math.round(r.xp*(r.mustRelease?2:1.5)*(r.doubled?2:1))})()")
                page.locator("#cRel").tap()
                page.wait_for_function("!FZ.Game.state().pendingCatch")
                assert page.evaluate("FZ.Game.state().fieldAtlas.pond.open.marks["+repr(site)+"].count")==1
                assert page.evaluate("FZ.Game.state().journal[0].fieldSite")==site
                assert page.evaluate(lifetime)-before_xp==reward+(120 if i==2 else 0)
                if i==2:
                    assert page.evaluate("FZ.Game.state().fieldAtlas.pond.open.complete")
                    assert page.evaluate("FZ.Game.state().journal.length")==3
                    # Repeat a resolved action without paying the route again.
                    snapshot=page.evaluate("JSON.stringify([FZ.Game.state().stats,FZ.Game.state().fieldAtlas,FZ.Game.state().money,FZ.Game.state().xp])")
                    assert page.evaluate("FZ.Game.resolveCatch(false,false)")==None
                    assert page.evaluate("JSON.stringify([FZ.Game.state().stats,FZ.Game.state().fieldAtlas,FZ.Game.state().money,FZ.Game.state().xp])")==snapshot
            page.locator("#bField").tap();page.locator("#ovSheet .field-progress").tap()
            assert page.locator(".route-number").all_text_contents()==["✓","✓","✓"]
            page.locator("#ovSheet .x").tap();page.locator("#ovSheet .x").tap()
            print("PASS three cast/strike/fight/landing sequences, multi-touch, map, once-only route, persisted reward",flush=True)
            season(page,"winter")
            page.locator("#bMenu").tap();page.wait_for_timeout(250)
            page.screenshot(path=out/"05-ice-atlas.jpg",quality=87)
            page.locator("#mGo").tap()
            fish_point(page,out,"basin",ice=True)
            assert page.evaluate("Math.abs(FZ.Game.sess().hole.depth-FZ.Game.rig().result.fieldDepth)<.001")
            page.locator("#cRel").tap()
            assert page.evaluate("FZ.Game.state().fieldAtlas.pond.ice.marks.basin.count===1 && !FZ.Game.state().fieldAtlas.pond.ice.complete")
            page.locator("#bField").tap();page.locator("#ovSheet [data-site=shelf]").tap();page.locator("#fieldApply").tap()
            advance(page,"r.state==='wait' && !!r.hunt")
            assert page.evaluate("FZ.Game.sess().hole.depth < FZ.Game.state().journal[0].fieldDepth")
            page.locator("#bView").tap();assert page.evaluate("FZ.UI.underwaterView()")
            page.locator("#bAct").tap();assert page.evaluate("FZ.Game.rig().hunt.liftSpeed<0")
            print("PASS ice-hole depth, active ice landing, independent ice records and underwater view",flush=True)
            page.locator("#bMenu").tap();page.locator("#cabinExtras").tap();page.locator("#mDuel").tap()
            page.locator("#duelStart").tap()
            page.wait_for_function("!!FZ.Game.sess().duel")
            page.locator("#bField").wait_for(state="hidden")
            page.locator("#bAct").tap();advance(page,"r.bite?.phase==='take'")
            page.locator("#bAct").tap()
            assert page.evaluate("FZ.Game.rig().state==='fight'")
            page.locator("#bMenu").tap();page.locator("#duelLeave").tap()
            assert page.evaluate("!FZ.Game.sess().duel && FZ.Game.sess().ice")
            season(page,"summer")
            page.evaluate("const g=FZ.Game;g.state().lvl=5;g.state().money=5000;g.buy('rod','s1');g.setActive('spin');FZ.UI.refreshTools()")
            page.locator("#bAct").tap();advance(page,"r.state==='wait'&&r.hunt.age>.15")
            before=page.evaluate("[FZ.Game.rig().Z,FZ.Game.rig().hunt.lx]")
            page.keyboard.down("Space");page.wait_for_timeout(800);page.keyboard.up("Space")
            after=page.evaluate("[FZ.Game.rig().Z,FZ.Game.rig().hunt.lx,FZ.Game.rig().hunt.depth]")
            assert after[0]<before[0] and after[1]>before[1]
            page.wait_for_timeout(410)
            assert page.evaluate("FZ.Game.rig().hunt.depth")>after[2]
            print("PASS daily duel and spinning retrieve towards the shore",flush=True)
            assert not errors,errors
        finally:
            browser.close();http.shutdown()


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("assets",type=Path);cli.add_argument("screens",type=Path);cli.add_argument("--legacy-apk",type=Path)
    opt=cli.parse_args()
    run(opt.assets,opt.screens,opt.legacy_apk)

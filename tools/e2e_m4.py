#!/usr/bin/env python3
"""M4 browser checks (headless Chromium, software WebGL2): furnished house renders without errors, lights/bulbs/switches,
furniture collisions, drawers via keyboard + touch, ghost types in the live loop, render budget. Not a phone."""
import subprocess, sys, time, os, io, math, json
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SHOTS = os.path.join(ROOT, 'docs', 'screenshots'); os.makedirs(SHOTS, exist_ok=True); PORT = 8770; results = []
def check(name, ok, info=''):
    results.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if info else ''), flush=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', os.path.join(ROOT, 'web')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
px = lambda png: np.asarray(Image.open(io.BytesIO(png)).convert('RGB'), dtype=float)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = b.new_context(viewport={'width': 844, 'height': 390}, has_touch=True); pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:{PORT}/index.html?test=1&ghost=off&nosound&q=high&scale=0.8'); pg.wait_for_function('window.__game && window.__game.renderer.frames > 5', timeout=90000)
        ev = lambda js: pg.evaluate(js); G = lambda js: pg.evaluate('(()=>{const g=window.__game;const p=g.sim.players.get(1);return ' + js + '})()')
        def wait_ticks(n): t0 = G('g.sim.tick'); pg.wait_for_function(f'window.__game.sim.tick >= {t0 + n}', timeout=120000)
        def stand(x, z, yaw, pitch=0.0, light=False):
            ev(f'(()=>{{const p=__game.sim.players.get(1);p.x={x};p.z={z};p.yaw={yaw};p.pitch={pitch};p.vx=p.vz=0;p.crouchT=0;p.flashlightOn={str(light).lower()}}})()'); wait_ticks(2); time.sleep(0.5)
        def look(x, z, tx, ty, tz, light=False):
            dx, dz = tx - x, tz - z; stand(x, z, math.atan2(-dx, -dz), math.atan2(ty - 1.62, math.hypot(dx, dz)), light)
        shot = lambda n=None: pg.screenshot(path=os.path.join(SHOTS, n)) if n else pg.screenshot()
        ip = lambda oid: pg.evaluate(f"(async()=>{{const m=await import('/src/sim/objects.js');return m.interactionPoint(__game.sim,'{oid}')}})()")

        rep = ev('__game.renderer.report'); check('all textures and models load (no fallback texture, no unknown material)', not rep['fallbackTextures'] and not rep['fallbackMaterials'], json.dumps(rep['fallbackTextures']))
        check('identical objects share GPU geometry (shapes < drawables)', ev('__game.renderer.shapeCount') < ev('__game.renderer.dyn.size') * 0.7, f"{ev('__game.renderer.shapeCount')} shapes for {ev('__game.renderer.dyn.size')} drawables")

        # ---- room tour (screenshots for the docs) + budgets ----
        ev("(()=>{for(const [id,s] of __game.sim.state) if(id.startsWith('sw.')) s.on=true; for(const d of ['door.kitchen','door.living','door.bath','door.bedroom','door.storage']){const s=__game.sim.state.get(d);s.locked=false;s.t=1;s.target=1}})()")
        tour = {'hall': (.25, 3.8, 0, 0), 'living': (-2.0, .2, 1.9, -.1), 'kitchen': (-2.4, -3.0, 1.2, -.15), 'bedroom': (2.4, .6, -1.2, -.1), 'bathroom': (3.4, -2.8, .1, -.12), 'storage': (6.7, -2.6, 0, -.12)}
        worst = [0, 0]; flat = []
        for name, v in tour.items():
            stand(*v); im = px(shot(f'm4_room_{name}.png')); st = ev('__game.renderer.stats'); worst = [max(worst[0], st['draws']), max(worst[1], st['tris'])]
            if im.mean() < 12 or im.std() < 10: flat.append((name, round(im.mean(), 1), round(im.std(), 1)))
        check('six rooms render lit and detailed (not black / flat)', not flat, str(flat)); check('render budget in furnished rooms: draws <= 110, triangles <= 20000', worst[0] <= 110 and worst[1] <= 20000, f'draws={worst[0]} tris={worst[1]:.0f}')
        cpu = ev('__game.renderer.cpuMs'); print(f'INFO software-renderer CPU submit time: {cpu:.1f} ms/frame', flush=True)

        # ---- lights: bulbs glow only when on; fixtures hang from the ceiling ----
        def patch(): return px(shot())[40:140, 280:560].mean()
        look(0.25, 3.6, 0.25, 2.25, 0.0); ev("__game.sim.state.get('sw.hall').on=true"); time.sleep(0.6); on = patch(); shot('m4_pendant_on.png')
        ev("__game.sim.state.get('sw.hall').on=false"); time.sleep(0.6); off = patch(); shot('m4_pendant_off.png'); ev("__game.sim.state.get('sw.hall').on=true")
        check('ceiling pendant: shade/bulb glow when switched on and go dark when off', on > off + 8, f'on={on:.1f} off={off:.1f}')
        look(-4.5, -.6, -4.5, 2.25, 1.5); time.sleep(.6); shot('m4_chandelier.png')
        look(.35, 3.6, -.9, 1.3, 3.6); time.sleep(.5); shot('m4_switch_closeup.png')

        # ---- furniture collisions in the browser (real keyboard walking) ----
        for label, (x, z, yaw, tx, tz, sl) in {'kitchen table': (-4.7, -2.6, 0, -4.7, -3.9, 'z'), 'living sofa': (-5.0, 1.75, math.pi / 2, -7.0, 1.75, 'x'), 'bed': (4.8, 2.0, -math.pi / 2, 6.0, 2.0, 'x')}.items():
            stand(x, z, yaw); pg.keyboard.down('w'); wait_ticks(150); pg.keyboard.up('w'); px_, pz_ = G('p.x'), G('p.z')
            hit = {'z': abs(pz_ - tz) >= 0.29 and abs(pz_ - tz) < 1.2, 'x': abs(px_ - tx) >= 0.29 and abs(px_ - tx) < 2.2}[sl]
            check(f'cannot walk through the {label}', hit, f'stopped at ({px_:.2f},{pz_:.2f})')

        # ---- drawers / lamps through real input: keyboard E and touch Use button ----
        ev("(()=>{__game.sim.state.get('sw.floorlamp').on=false;__game.sim.state.get('sw.bedlamp').on=false})()")      # the tour switched everything on
        look(3.7, -.4, *ip('cont.dresser')); wait = lambda sel: pg.wait_for_function(sel, timeout=60000)
        wait("document.getElementById('prompt').textContent.includes('Ящик комода')"); check('prompt names the new dresser drawer', 'Открыть' in pg.inner_text('#prompt'))
        pg.keyboard.press('e'); wait("__game.sim.state.get('cont.dresser').t===1"); shot('m4_dresser_open.png'); check('dresser drawer opens with E and animates out', True)
        look(-6.2, -.4, *ip('sw.floorlamp'))
        try: wait("document.getElementById('prompt').textContent.includes('Торшер')")
        except Exception: print('DIAG', ev("JSON.stringify({f:__game.sim.focusFor(1),p:document.getElementById('prompt').textContent,pos:[__game.sim.players.get(1).x,__game.sim.players.get(1).z,__game.sim.players.get(1).yaw,__game.sim.players.get(1).pitch],ip:null})"), ip('sw.floorlamp')); raise
        ux, uy = ev("(()=>{const r=document.getElementById('btn-interact').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"); pg.touchscreen.tap(ux, uy); wait("__game.sim.state.get('sw.floorlamp').on===true")
        check('floor-lamp switch works from the touch Use button and lights the lamp', ev("__game.sim.activeLights().some(l=>l.id==='light.floorlamp')")); time.sleep(.6); shot('m4_floorlamp.png')
        look(6.5, .5, *ip('sw.bedlamp')); pg.keyboard.press('e'); wait("__game.sim.state.get('sw.bedlamp').on===true"); check('bedside lamp switch (E key)', True)

        # ---- flashlight + lights off atmosphere ----
        ev("(()=>{for(const [id,s] of __game.sim.state) if(id.startsWith('sw.')) s.on=false})()"); stand(-2.0, .2, 1.9, -.1, True); time.sleep(.8); dark = px(shot('m4_flashlight_living.png')); check('lights off + flashlight: living room still readable with shadows', dark.mean() > 5 and dark.std() > 8, f'mean={dark.mean():.1f}')
        check('no JavaScript errors in the furnished house', not errs, '; '.join(errs)[:200]); ctx.close()

        # ---- ghost types in the live loop ----
        pg = b.new_context(viewport={'width': 844, 'height': 390}).new_page(); errs2 = []
        pg.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs2.append(str(e)))
        pg.goto(f'http://localhost:{PORT}/index.html?test=1&nosound&scale=0.4&q=low'); pg.wait_for_function('window.__game && window.__game.renderer.frames > 3', timeout=90000)
        G = lambda js: pg.evaluate('(()=>{const g=window.__game;const p=g.sim.players.get(1);return ' + js + '})()')
        seen = set()
        for t in ['spirit', 'poltergeist', 'wraith', 'banshee', 'demon']:
            ev(f"(()=>{{const g=__game.sim.ghost;g.type='{t}';g.age=30;g.eventTimer=1e9;g.huntTimer=0;g.x=-5;g.z=-4.5;g.room='kitchen';g.path=[];g.planned=false;const p=__game.sim.players.get(1);p.x=.25;p.z=3.2;p.vx=p.vz=0}})()")
            pg.wait_for_function("__game.sim.ghost.state==='hunting'", timeout=60000); seen.add(t)
            pg.wait_for_function("__game.sim.ghost.state==='cooldown'", timeout=240000)
        check('all five ghost types hunt in the live loop without errors', len(seen) == 5 and not errs2, '; '.join(errs2)[:160])
        b.close()
finally:
    srv.terminate()
failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)}/{len(results)} passed'); sys.exit(1 if failed else 0)

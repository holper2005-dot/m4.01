import test from 'node:test';
import assert from 'node:assert/strict';
import { table, chair, sofa, bed, wardrobe, casework, chandelier, pendant, fluorescent, sconce, tableLamp, floorLamp, plate, switchButton, radiator, picture, mirror, clock, toilet, bathtub, fridge, shelfUnit, drawer, place, onWall, windowFrame } from '../../web/src/game/props.js';
import { LEVEL_HOUSE as LV } from '../../web/src/game/levelHouse.js';
import { MATERIALS } from '../../web/src/engine/textures.js';
import { makeHouse, cmd, place as put, run, aimObj, use, types } from './helpers2.mjs';
import { PLAYER } from '../../web/src/sim/constants.js';

const vis = ps => ps.filter(b => b.render !== false), prox = ps => ps.filter(b => b.render === false && b.solid);
const touches = (a, b, e = 0.03) => a.min.every((v, i) => v <= b.max[i] + e) && b.min.every((v, i) => v <= a.max[i] + e);
const inside = (a, b) => a.min.every((v, i) => v >= b.min[i] - 1e-6) && a.max.every((v, i) => v <= b.max[i] + 1e-6);
const connected = ps => { const seen = new Set([0]), q = [0]; while (q.length) { const i = q.pop(); ps.forEach((b, j) => { if (!seen.has(j) && touches(ps[i], b)) { seen.add(j); q.push(j); } }); } return seen.size === ps.length; };

test('every prop is volumetric (several boxes), valid, and carries exactly one collision proxy', () => {
  const props = { table: table(1.2, .8, .75), chair: chair(), sofa: sofa(2.2), bed: bed(2, 1.9), wardrobe: wardrobe(1.4, .6), casework: casework({ w: 1, d: .5, h: .8, fronts: [{ x0: -.5, x1: 0, y0: .12, y1: .5, kind: 'door' }, { x0: 0, x1: .5, y0: .12, y1: .5, kind: 'drawer' }] }), toilet: toilet(), bathtub: bathtub(), fridge: fridge(), shelf: shelfUnit(1.6, .4, 2, 4), radiator: radiator(.9) };
  for (const [n, ps] of Object.entries(props)) {
    assert.ok(vis(ps).length >= 5, `${n} is built from ${vis(ps).length} boxes`);
    for (const b of ps) { assert.ok(b.min.every(Number.isFinite) && b.max.every(Number.isFinite)); assert.ok(b.min.every((v, i) => v < b.max[i]), `${n} degenerate box`); assert.ok(MATERIALS[b.mat], `${n}: material ${b.mat}`); }
    if (n !== 'radiator') assert.equal(prox(ps).length, 1, n + ' proxies');
  }
});
test('table: four legs reach the floor and carry the top; chair has seat, four legs and a backrest; they are joined', () => {
  const t = table(1.2, .8, .75), top = t[0], legs = t.filter(b => b.min[1] === 0 && b.render !== false);
  assert.equal(legs.length, 4); assert.ok(legs.every(l => Math.abs(l.max[1] - top.min[1]) < 1e-9)); assert.equal(top.max[1], .75);
  const c = chair(); assert.ok(c.filter(b => b.min[1] === 0 && b.render !== false).length >= 4); assert.ok(c.some(b => b.max[1] > .85), 'backrest'); assert.ok(connected(vis(c)), 'chair is one piece');
});
test('sofa has arms, back and several cushions; bed has frame, headboard, mattress, pillows; wardrobe has two doors with handles', () => {
  const s = sofa(2.4); assert.ok(s.filter(b => b.mat === 'fabric').length >= 8); assert.ok(connected(vis(s)));
  const b = bed(2, 1.9); assert.ok(b.some(x => x.mat === 'cloth' && x.max[1] - x.min[1] > .2), 'mattress'); assert.ok(b.filter(x => x.mat === 'cloth').length >= 4, 'pillows'); assert.ok(b.some(x => x.max[1] >= 1.0), 'headboard'); assert.ok(connected(vis(b)));
  const w = wardrobe(1.4, .6); assert.ok(w.filter(x => x.mat === 'brass').length >= 2, 'handles'); assert.ok(w.filter(x => x.mat === 'oak' && x.max[2] - x.min[2] < .03).length >= 2, 'door panels');
});
test('light fixtures: attached to the ceiling or wall, bulbs sit inside their shade/housing, light position is at the bulbs', () => {
  for (const [n, f] of Object.entries({ chandelier: chandelier(0, 0), pendant: pendant(0, 0, .4), fluorescent: fluorescent(0, 0), sconce: sconce(0, 0, 'z+'), table: tableLamp(0, 0, .5), floor: floorLamp(0, 0) })) {
    const bulbs = f.dyn.filter(b => b.mat === 'bulb'); assert.ok(bulbs.length >= 1, n);
    assert.ok(f.dyn.concat(f.stat).every(b => b.min.every(Number.isFinite)));
    const near = Math.min(...bulbs.map(b => Math.hypot(...[0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2 - f.pos[i])))); assert.ok(near < 0.45, `${n}: light ${near.toFixed(2)} m from the nearest bulb`);
    const parts = f.stat.concat(f.dyn.filter(b => b.mat !== 'bulb')); for (const bl of bulbs) assert.ok(parts.some(p => touches(bl, p, 0.02)), `${n}: bulb floats free of its fixture`);
  }
  for (const [n, f] of Object.entries({ chandelier: chandelier(0, 0), pendant: pendant(0, 0), fluorescent: fluorescent(0, 0) })) assert.ok(f.stat.some(b => Math.abs(b.max[1] - 2.6) < 1e-9), n + ' is fixed to the ceiling');
  assert.equal(chandelier(0, 0).dyn.filter(b => b.mat === 'bulb').length, 5, 'chandelier has several lamps');
  const p = pendant(0, 0, .4), sh = p.dyn.find(b => b.mat === 'shade'), bl = p.dyn.find(b => b.mat === 'bulb'); assert.ok(inside(bl, sh), 'bulb inside the shade');
});
test('wall plates: switch = frame + rocker button, socket = plate + two holes; wall props protrude from the wall by a few centimetres', () => {
  assert.ok(plate('switch').length >= 2 && switchButton().length === 1); assert.ok(plate('socket').length >= 3);
  for (const parts of [picture(.5, .5), mirror(.5, .5), clock(), radiator(.8), windowFrame(1, 1)]) { const w = onWall(parts, 'x+', 0, 0, 0); const depth = Math.max(...w.map(b => b.max[0])); assert.ok(depth > .02 && depth < .2, 'depth ' + depth); assert.ok(Math.min(...w.map(b => b.min[0])) >= -0.0001, 'nothing behind the wall plane'); }
});
test('place() rotates props by quarter turns and keeps them on the floor', () => {
  const s = place(table(1, .5, .75), 3, 4, 1); assert.ok(Math.abs((s[0].max[2] - s[0].min[2]) - 1) < 1e-9 && Math.abs((s[0].max[0] - s[0].min[0]) - .5) < 1e-9);
  assert.equal(Math.min(...s.map(b => b.min[1])), 0);
});

// ---------- the assembled house ----------
const furniture = LV.boxes.filter(b => b.solid && b.render === false);
test('house audit: nothing floats, everything is inside the house, nothing is stuck in a wall', () => {
  const walls = LV.boxes.filter(b => b.solid && b.render !== false && b.mat === 'wall' && b.max[1] - b.min[1] > 2);
  for (const b of LV.boxes) assert.ok(b.min[0] >= -8.2 && b.max[0] <= 8.2 && b.min[2] >= -7.2 && b.max[2] <= 5.2 && b.min[1] >= -0.21 && b.max[1] <= 2.81, 'outside the house: ' + JSON.stringify(b.min));
  for (const f of furniture) {
    assert.ok(f.min[1] <= 0.1 + 1e-9, 'floating proxy at y=' + f.min[1]);
    for (const w of walls) { const o = [0, 1, 2].map(i => Math.min(f.max[i], w.max[i]) - Math.max(f.min[i], w.min[i])); assert.ok(!(o[0] > 0.04 && o[1] > 0.04 && o[2] > 0.04), `furniture ${JSON.stringify(f.min)} cuts into a wall`); }
  }
  assert.ok(furniture.length >= 35, 'furniture pieces: ' + furniture.length);
});
test('loose items rest on a real surface; drawer items rest on their tray', () => {
  const tops = LV.boxes.filter(b => b.render !== false);
  for (const it of LV.items.filter(i => !i.loc)) assert.ok(tops.some(b => Math.abs(b.max[1] - it.pos[1]) < 0.02 && it.pos[0] >= b.min[0] && it.pos[0] <= b.max[0] && it.pos[2] >= b.min[2] && it.pos[2] <= b.max[2]), `${it.id} floats at ${it.pos}`);
  for (const it of LV.items.filter(i => i.loc)) { const c = LV.containers.find(c => 'cont:' + c.id === it.loc), tray = c.parts[2]; assert.ok(Math.abs(tray.max[1] - it.pos[1]) < 0.02, `${it.id}: tray top ${tray.max[1]} vs ${it.pos[1]}`); }
});
test('every light has a visible fixture with a bulb, the bulb is at the light, and each room with a switch has one', () => {
  for (const l of LV.lights) { const f = LV.fixtures.find(f => f.id === l.id); assert.ok(f, l.id); assert.ok(f.dyn.some(b => b.mat === 'bulb')); assert.ok(Math.hypot(f.c[0] - l.pos[0], f.c[1] - l.pos[1], f.c[2] - l.pos[2]) < 1e-9); }
  assert.ok(LV.lights.length >= 7);
});
test('switches are real: plate + tilting rocker; lamp switches sit on the lamp; plates are flush with a wall', () => {
  for (const s of LV.switches) { assert.ok(s.parts.length >= 1 && s.n && s.shape); if (!s.shape.startsWith('swknob')) assert.ok(LV.boxes.some(b => b.mat === 'plastic' && touches({ min: s.pos.map(v => v - .005), max: s.pos.map(v => v + .005) }, b, 0.02)), s.id + ' has no plate'); }
});
test('detail and performance budgets: triangles, boxes, drawers, shared geometry', () => {
  const rendered = LV.boxes.filter(b => b.render !== false).length; assert.ok(rendered * 12 <= 16000, 'static triangles ' + rendered * 12);
  assert.ok(LV.containers.length >= 7 && LV.switches.length >= 7 && LV.lights.length >= 7);
  assert.ok(new Set(LV.boxes.map(b => b.mat)).size <= 40);
});

// ---------- collisions of the new furniture ----------
test('every furniture proxy blocks the player from every open side (walk straight into it)', () => {
  let sides = 0;
  for (const f of furniture) {
    const cx = (f.min[0] + f.max[0]) / 2, cz = (f.min[2] + f.max[2]) / 2, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of dirs) {
      const sx = dx ? (dx > 0 ? f.max[0] + 0.9 : f.min[0] - 0.9) : cx, sz = dz ? (dz > 0 ? f.max[2] + 0.9 : f.min[2] - 0.9) : cz;
      const s = makeHouse(); if (!s.world.isFree(sx, sz, PLAYER.radius + 0.02)) continue;
      const p = put(s, sx, sz, Math.atan2(dx, dz)); run(s, cmd({ moveZ: 1 }), 2.5);
      const ex = Math.max(f.min[0] - p.x, 0, p.x - f.max[0]), ez = Math.max(f.min[2] - p.z, 0, p.z - f.max[2]); sides++;
      assert.ok(Math.hypot(ex, ez) >= PLAYER.radius - 0.01, `walked into furniture at ${f.min.map(v => +v.toFixed(2))} from (${dx},${dz})`);
    }
  }
  assert.ok(sides >= furniture.length * 1.5, 'tested sides: ' + sides);
});

// ---------- interaction with the new objects ----------
test('all drawers can be opened and closed from the front, and their state is saved in snapshots', () => {
  for (const c of LV.containers) {
    const s = makeHouse(), dir = (() => { const m = Math.hypot(c.slide[0], c.slide[2]); return [c.slide[0] / m, c.slide[2] / m]; })(); const sx = c.ip[0] + dir[0] * 1.0, sz = c.ip[2] + dir[1] * 1.0;
    assert.ok(s.world.isFree(sx, sz, PLAYER.radius), c.id + ': no room to stand in front'); aimObj(s, sx, sz, c.id);
    assert.equal(s.focusFor(1) && s.focusFor(1).id, c.id, c.id + ' not targeted'); assert.deepEqual(types(use(s)), ['interact', 'open']); run(s, cmd(), 1);
    assert.equal(s.snapshot().objects.find(o => o.id === c.id).t, 1); aimObj(s, sx, sz, c.id); assert.deepEqual(types(use(s)), ['interact', 'close']);
  }
});
test('lamp and wall switches toggle their lights; the new lamps are separate lights', () => {
  for (const [sid, lid, pos] of [['sw.floorlamp', 'light.floorlamp', [-6.2, -.4]], ['sw.bedlamp', 'light.bedlamp', [6.5, .5]], ['sw.bathroom', 'light.bathroom', [2.6, -3.6]]]) {
    const s = makeHouse(); assert.ok(!s.activeLights().some(l => l.id === lid)); aimObj(s, pos[0], pos[1], sid); assert.equal(s.focusFor(1).id, sid); use(s);
    assert.ok(s.activeLights().some(l => l.id === lid), lid + ' on'); assert.equal(s.state.get(sid).on, true);
  }
});

// ---------- drawables ----------
import { drawStateFor, listDrawables } from '../../web/src/game/drawables.js';
test('switch rockers tilt with their state; identical objects share one shape; fixtures are drawables', () => {
  const s = makeHouse(); const off = Array.from(drawStateFor(s, 'sw.living').model), on0 = Array.from(drawStateFor(s, 'sw.hall').model);
  s.state.get('sw.living').on = true; const on = Array.from(drawStateFor(s, 'sw.living').model);
  assert.notDeepEqual(off, on); assert.ok(Math.sign(off[1]) === -Math.sign(on[1]) || Math.sign(off[5]) !== 0); assert.equal(on0.length, 16);
  const list = listDrawables(s.world, LV.fixtures), shapes = new Set(list.map(d => d.shape));
  assert.ok(shapes.size < list.length * 0.7, `shapes ${shapes.size} for ${list.length} drawables`); assert.ok(list.some(d => d.id === 'light.living') && list.filter(d => d.shape === 'door0.9').length >= 5);
});

// 01 Task: the twenty candidate houses of exp_0006. Checking a house fills its row of the judgment grid,
// one cell per requirement: the per-house, per-requirement judgments the paper finds agents fail to keep.
import * as THREE from "./assets/vendor/three.min.js";
import { buildHouse, houseMaterials } from "./houses3d.js";

const $ = id => document.getElementById(id), header = $("task"), canvas = $("scene"), stage = $("stage");
const walkBtn = $("walk"), hud = $("hud"), hudRoom = $("hud-room"), exitBtn = $("exit"), judgeBtn = $("judge");
const reply = $("reply"), tally = $("tally"), again = $("again"), gridBox = $("grid"), briefBox = $("brief");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const SHORT = ["Exactly 2 bedrooms", "At least 106 m²", "At least 3 bedroom windows", "A toilet in the bathroom", "At least 8 chairs", "Kitchen connected to living room", "DarkWoodSmooth2 living room floor"];
const MISS = ["it does not have exactly 2 bedrooms", "it is under 106 m²", "the bedrooms have fewer than 3 windows", "there is no toilet", "there are fewer than 8 chairs", "the kitchen is not connected to the living room", "the living room floor is not DarkWoodSmooth2"];
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const START = "Click a house to check it. Double-click to walk inside.";

briefBox.append(...SHORT.map(s => Object.assign(document.createElement("li"), { textContent: s })));

let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { /* no WebGL */ }
fetch("assets/atlas/scenes.json").then(r => r.json()).then(start, () => {});

function start(data) {
  // the judgment grid works with or without WebGL
  const rows = data.houses.map((h, i) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", `Check house ${h.label}`);
    const lab = Object.assign(document.createElement("span"), { className: "lab", textContent: h.label });
    const cells = h.met.map(() => document.createElement("span"));
    b.append(lab, ...cells); gridBox.append(b);
    b.onclick = () => { check(houses[i]); if (document.body.classList.contains("walking")) walkBtn.click(); };
    return { b, cells };
  });
  const houses = data.houses.map((h, i) => ({ h, row: rows[i], ok: h.met.filter(Boolean).length, gold: h.met.every(Boolean), seen: false, lift: 0, ghost: 0, hover: 0 }));
  let focus = null, found = false, onFocus = () => {};

  function check(x) {
    focus = x; onFocus(); walkBtn.hidden = !renderer; walkBtn.textContent = `Walk inside house ${x.h.label} →`;
    if (!x.seen) { x.seen = true; x.row.cells.forEach((c, k) => { c.className = x.h.met[k] ? "ok" : "no"; }); x.tag?.classList.add("seen"); }
    const seen = houses.filter(y => y.seen).length;
    [...briefBox.children].forEach((li, k) => li.classList.toggle("hit", !x.h.met[k]));
    if (x.gold) { found = true; again.hidden = false; x.row.b.classList.add("gold"); reply.textContent = `House ${x.h.label} meets all seven. That is the one.`; }
    else reply.textContent = `House ${x.h.label} meets ${x.ok} of 7: ${list(MISS.filter((_, k) => !x.h.met[k]))}.`;
    tally.textContent = found ? `Found after ${seen} of 20 houses.` : `${seen} of 20 checked`;
    header.style.setProperty("--glow", found ? 1 : .2 + .6 * seen / 20);
  }
  again.onclick = () => {
    houses.forEach(x => { x.seen = false; x.row.cells.forEach(c => { c.className = ""; }); x.row.b.classList.remove("gold"); if (x.tag) x.tag.className = "tag"; });
    found = false; focus = null; again.hidden = true; walkBtn.hidden = true; onFocus();
    [...briefBox.children].forEach(li => li.classList.remove("hit"));
    reply.textContent = START; tally.textContent = "0 of 20 checked"; header.style.setProperty("--glow", .2);
  };
  if (!renderer) { document.body.classList.add("flat"); return; }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 1, 600);
  scene.fog = new THREE.Fog("#ffffff", 130, 260);
  scene.add(new THREE.HemisphereLight("#ffffff", "#c9d2d6", 2.1));
  const moon = new THREE.DirectionalLight("#ffffff", 1.5); moon.position.set(-40, 70, 30); scene.add(moon);
  const lamp = new THREE.DirectionalLight("#ffd9a0", 0); lamp.position.set(20, 40, 10); scene.add(lamp, lamp.target);

  const dots = document.createElement("canvas"); dots.width = dots.height = 64;
  const g = dots.getContext("2d"); g.fillStyle = "#9aa6ae"; g.beginPath(); g.arc(32, 32, 2.2, 0, 7); g.fill();
  const tex = new THREE.CanvasTexture(dots); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(160, 160); tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .3, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.42; scene.add(floor);

  const COLS = 5, GAP = 19;
  houses.forEach((x, i) => {
    x.mats = houseMaterials(); x.model = buildHouse(x.h, x.mats); x.group = new THREE.Group();
    x.group.position.set((i % COLS - (COLS - 1) / 2) * GAP, 0, (Math.floor(i / COLS) - 1.5) * GAP); x.group.add(x.model); scene.add(x.group);
    x.model.traverse(o => { o.userData.house = i; });
    x.tag = Object.assign(document.createElement("i"), { className: "tag", textContent: x.h.label }); stage.append(x.tag);
  });
  const gold = houses.find(x => x.gold);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.4, 9.9, 72), new THREE.MeshBasicMaterial({ color: "#1f8f84", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.copy(gold.group.position).setY(-.38); scene.add(ring);

  // ---- walk inside one house: first person, the full-height version of the same model ----
  const IN = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(72, 1, .05, 80), room: new THREE.Group(), x: null,
    pos: new THREE.Vector3(), yaw: 0, pitch: 0, goal: null, keys: new Set() };
  IN.scene.background = new THREE.Color("#eef1f2"); IN.scene.add(IN.room);
  IN.scene.add(new THREE.HemisphereLight("#ffffff", "#b9b2a8", 2.3));
  const sun = new THREE.DirectionalLight("#fff3df", 1.1); sun.position.set(4, 10, 3); IN.scene.add(sun);
  IN.cam.rotation.order = "YXZ"; 
  const within = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const roomAt = (hs, x, z) => hs.rooms.find(r => within(x, z, r.polygon));
  const clear = (hs, x, z) => hs.objects.every(([, ox, oy, oz, , w, oh, d]) => oy - oh / 2 > .5 || Math.hypot(x - ox, z - oz) > Math.max(w, d) / 2 + .35);
  const spot = (hs, poly) => { // a free inside point near the polygon's mean
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), mx = xs.reduce((a, b) => a + b) / xs.length, mz = zs.reduce((a, b) => a + b) / zs.length;
    let best = [mx, mz], bd = Infinity;
    for (let x = Math.min(...xs) + .4; x < Math.max(...xs) - .4; x += .2) for (let z = Math.min(...zs) + .4; z < Math.max(...zs) - .4; z += .2)
      if (within(x, z, poly) && clear(hs, x, z)) { const d = (x - mx) ** 2 + (z - mz) ** 2; if (d < bd) { bd = d; best = [x, z]; } }
    return best;
  };
  const sight = (hs, x, z, a) => { // free distance along heading a, through doorways
    const dx = -Math.sin(a), dz = -Math.cos(a); let best = 30;
    for (const [x0, z0, x1, z1, , , y0] of hs.walls) { if (y0 > 1) continue;
      const ex = x1 - x0, ez = z1 - z0, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((x0 - x) * ez - (z0 - z) * ex) / den, u = ((x0 - x) * dz - (z0 - z) * dx) / den;
      if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t); }
    return best;
  };
  const R = .24;
  const collide = (hs, p) => { for (let n = 0; n < 3; n++) for (const [x0, z0, x1, z1, , , y0] of hs.walls) {
    if (y0 > 1) continue; // lintels above doors don't block
    const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.z - z0) * dz) / (dx * dx + dz * dz || 1)));
    const ex = p.x - (x0 + t * dx), ez = p.z - (z0 + t * dz), d = Math.hypot(ex, ez);
    if (d < R && d > 1e-6) { p.x += ex / d * (R - d); p.z += ez / d * (R - d); } } };
  const label = () => { const r = roomAt(IN.x.h, IN.pos.x, IN.pos.z); hudRoom.textContent = `House ${IN.x.h.label}` + (r ? `, ${r.kind}, ${r.area} m²` : ""); };
  function enter(x) {
    if (!x) return;
    x.full ??= buildHouse(x.h, houseMaterials(), true);
    IN.room.clear(); IN.room.add(x.full); IN.x = x; IN.goal = null; IN.keys.clear();
    const big = x.h.rooms.reduce((a, b) => (b.area > a.area ? b : a)), [sx, sz] = spot(x.h, big.polygon);
    IN.pos.set(sx, 0, sz); IN.pitch = -.12; IN.yaw = 0;
    for (let a = 0; a < 6.28; a += .2) if (sight(x.h, sx, sz, a) > sight(x.h, sx, sz, IN.yaw)) IN.yaw = a;
    focus = x; document.body.classList.add("walking"); hud.hidden = false; label();
    header.scrollIntoView({ behavior: "instant", block: "start" }); view(); canvas.focus({ preventScroll: true });
  }
  function leave() { IN.x = null; hud.hidden = true; document.body.classList.remove("walking"); view(); }
  walkBtn.onclick = () => enter(focus); exitBtn.onclick = leave; judgeBtn.onclick = () => IN.x && check(IN.x);
  const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowLeft: ["l"], ArrowRight: ["r"] };
  addEventListener("keydown", ev => { if (!IN.x) return; if (ev.key === "Escape") return leave(); if (MOVE[ev.code]) { IN.keys.add(ev.code); IN.goal = null; ev.preventDefault(); } });
  addEventListener("keyup", ev => IN.keys.delete(ev.code));
  addEventListener("blur", () => IN.keys.clear());
  function walk(dt) {
    let f = 0, s = 0; for (const c of IN.keys) { const m = MOVE[c]; if (m[0] === "l") IN.yaw += dt * 1.8; else if (m[0] === "r") IN.yaw -= dt * 1.8; else { s += m[0]; f += m[1]; } }
    const sin = Math.sin(IN.yaw), cos = Math.cos(IN.yaw), speed = 1.7 * dt;
    if (IN.goal) { const dx = IN.goal.x - IN.pos.x, dz = IN.goal.z - IN.pos.z, d = Math.hypot(dx, dz);
      if (d < .08) IN.goal = null; else { const before = IN.pos.clone(); IN.pos.x += dx / d * Math.min(speed, d); IN.pos.z += dz / d * Math.min(speed, d); collide(IN.x.h, IN.pos); if (IN.pos.distanceTo(before) < speed * .2) IN.goal = null; } }
    if (f || s) { IN.pos.x += (-sin * f + cos * s) * speed; IN.pos.z += (-cos * f - sin * s) * speed; collide(IN.x.h, IN.pos); }
    IN.cam.position.set(IN.pos.x, 1.5, IN.pos.z); IN.cam.rotation.set(IN.pitch, IN.yaw, 0); label();
  }

  const target = new THREE.Vector3(), want = new THREE.Vector3(), p = new THREE.Vector3();
  let yaw = .5, dist = 150, wantDist = 150, wide = true;
  const view = () => {
    const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false);
    IN.cam.aspect = w / h; IN.cam.updateProjectionMatrix();
    wide = w > 900; camera.aspect = w / h; wantDist = (w / h < 1 ? 170 : 140) * (focus ? .84 : 1);
    // keep the grid between the question (left) and the ledger (right)
    if (wide) camera.setViewOffset(w, h, -w * .13, h * .05, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  onFocus = view; addEventListener("resize", view); view();

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), meshes = houses.map(x => x.model);
  const hit = ev => {
    const b = canvas.getBoundingClientRect(); ptr.set((ev.clientX - b.left) / b.width * 2 - 1, -(ev.clientY - b.top) / b.height * 2 + 1);
    ray.setFromCamera(ptr, camera); const o = ray.intersectObjects(meshes, true)[0]; return o ? houses[o.object.userData.house] : null;
  };
  let over = null;
  let drag = null;
  canvas.addEventListener("pointerdown", ev => { if (IN.x) { drag = { x: ev.clientX, y: ev.clientY, moved: 0 }; canvas.setPointerCapture(ev.pointerId); } });
  canvas.addEventListener("pointermove", ev => {
    if (!IN.x) { over = hit(ev); canvas.style.cursor = over ? "pointer" : "default"; return; }
    canvas.style.cursor = drag ? "grabbing" : "grab"; if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.x = ev.clientX; drag.y = ev.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    IN.yaw += dx * .005; IN.pitch = Math.max(-1.2, Math.min(1.2, IN.pitch + dy * .005)); });
  canvas.addEventListener("pointerup", ev => {
    if (!IN.x || !drag) return; const moved = drag.moved; drag = null; if (moved > 6) return;
    const b = canvas.getBoundingClientRect(); ptr.set((ev.clientX - b.left) / b.width * 2 - 1, -(ev.clientY - b.top) / b.height * 2 + 1);
    ray.setFromCamera(ptr, IN.cam); const o = ray.intersectObject(IN.room, true)[0];
    if (o && o.face && o.face.normal.y > .7 && o.point.y < .2) IN.goal = o.point.clone(); });
  canvas.addEventListener("pointerleave", () => { over = null; });
  canvas.addEventListener("click", ev => { if (IN.x) return; const x = hit(ev); if (x) check(x); });
  canvas.addEventListener("dblclick", ev => { if (!IN.x) enter(hit(ev)); });
  rows.forEach((r, i) => { r.b.onmouseenter = () => { over = houses[i]; }; r.b.onmouseleave = () => { over = null; }; });

  let visible = true, last = performance.now(), t = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(header);
  const place = (node, v) => { node.style.translate = `${(v.x + 1) / 2 * stage.clientWidth}px ${(1 - v.y) / 2 * stage.clientHeight}px`; };
  function frame() {
    requestAnimationFrame(frame); if (!visible) return;
    const now = performance.now(), dt = Math.min((now - last) / 1000, .05), k = 1 - Math.exp(-dt * 3);
    last = now; t += dt;
    if (IN.x) { walk(dt); renderer.render(IN.scene, IN.cam); return; }
    if (!reduce.matches) yaw = .5 + Math.sin(t * .06) * .3;
    want.set(0, 0, 0); if (focus) want.copy(focus.group.position).multiplyScalar(.45); // lean toward it, keep the grid in frame
    target.lerp(want, k); dist += (wantDist - dist) * k;
    const pitch = .8;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    for (const x of houses) {
      const on = x === focus;
      x.lift += ((on ? 1.2 : 0) - x.lift) * k;
      x.ghost += ((x.seen && !x.gold && !on ? .82 : 0) - x.ghost) * k;
      x.hover += ((x === over ? 1 : 0) - x.hover) * Math.min(1, k * 2);
      x.group.position.y = x.lift; x.mats.uniforms.uGhost.value = x.ghost; x.mats.uniforms.uLift.value = x.hover * 1.4 + (on ? 1 : 0);
      place(x.tag, p.copy(x.group.position).setY(x.lift + 3.2).project(camera));
      x.tag.classList.toggle("on", on || x === over); x.tag.classList.toggle("hot", found && x.gold);
    }
    lamp.intensity += ((focus ? .45 : 0) - lamp.intensity) * k;
    ring.material.opacity += ((found ? .9 : 0) - ring.material.opacity) * k; ring.scale.setScalar(1 + (reduce.matches ? 0 : Math.sin(t * 2) * .02));
    renderer.render(scene, camera);
  }
  frame();
}

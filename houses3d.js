// Turns one recorded ProcTHOR house (assets/atlas/scenes.json) into merged, low-draw-call meshes.
import * as THREE from "./assets/vendor/three.min.js";

const CUT = 1.4;          // dollhouse walls are cut at this height
const WALL = .07;

// ---- geometry accumulator -------------------------------------------------------------------
const templates = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(.5, .5, 1, 14).toNonIndexed(),
  cone: new THREE.CylinderGeometry(.28, .5, 1, 14).toNonIndexed(),
  ball: new THREE.SphereGeometry(.5, 12, 8).toNonIndexed(),
};
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const v = new THREE.Vector3(), s = new THREE.Vector3(), p3 = new THREE.Vector3();

class Builder {
  constructor() { this.position = []; this.normal = []; this.color = []; this.uv = []; }
  add(shape, color, x, y, z, w, h, d, parent, rot = [0, 0, 0]) {
    q.setFromEuler(e.set(...rot));
    m4.compose(p3.set(x, y, z), q, s.set(w, h, d));
    if (parent) m4.premultiply(parent);
    const t = templates[shape], pos = t.attributes.position, nor = t.attributes.normal;
    const c = tint(color);
    const n3 = new THREE.Matrix4().copy(m4).invert().transpose();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m4); this.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).transformDirection(n3); this.normal.push(v.x, v.y, v.z);
      this.color.push(c.r, c.g, c.b); this.uv.push(0, 0);
    }
  }
  polygon(points, y, color, up = 1) {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).toNonIndexed();
    const c = tint(color), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 3) for (const k of up > 0 ? [0, 1, 2] : [0, 2, 1]) {
      const x = pos.getX(i + k), z = -pos.getY(i + k);
      this.position.push(x, y, z); this.normal.push(0, up, 0); this.color.push(c.r, c.g, c.b); this.uv.push(x, z);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]])
      g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    return g;
  }
}
const tints = new Map();
function tint(hex) { if (!tints.has(hex)) tints.set(hex, new THREE.Color(hex)); return tints.get(hex); }
const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
const pick = (list, seed) => list[Math.abs(Math.floor(seed * 7919)) % list.length];

// ---- furniture: schematic forms scaled to each asset's real bounding box. Front faces -z. -----
const FABRIC = ["#5f7f9c", "#b0796a", "#7e9a83", "#8b7fa3", "#c3a06b", "#6f7f88"];
const TIMBER = ["#a5764c", "#c49a6c", "#7c5a40", "#d6b68c", "#8d6b52"];
const BRIGHT = ["#e0725c", "#3f9c95", "#e8b44d", "#5b83c4", "#b0699e"];
const DECOR = new Set(["Painting"]);

function furnish(b, kind, seed, w, h, d, m) {
  const box = (c, x, y, z, ww, hh, dd, r) => b.add("box", c, x, y, z, ww, hh, dd, m, r);
  const cyl = (c, x, y, z, ww, hh, dd, r) => b.add("cyl", c, x, y, z, ww, hh, dd, m, r);
  const ball = (c, x, y, z, ww, hh, dd) => b.add("ball", c, x, y, z, ww, hh, dd, m);
  const legs = (c, top, t = .05, ix = w / 2 - t, iz = d / 2 - t) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(c, sx * ix, top / 2, sz * iz, t, top, t);
  };
  const wood = pick(TIMBER, seed), cloth = pick(FABRIC, seed);
  switch (kind) {
    case "Bed": {
      const top = Math.min(.5, h * .5);
      box(wood, 0, top * .35, 0, w, top * .5, d);
      box("#f4f1ea", 0, top * .78, 0, w * .94, top * .44, d * .96);
      box(cloth, 0, top * .86, -d * .14, w * .97, top * .4, d * .62);
      box(wood, 0, h / 2, d / 2 - .04, w, h, .07);
      const n = w > 1.2 ? [-1, 1] : [0];
      for (const i of n) box("#ffffff", i * w * .23, top * 1.1, d * .32, n.length > 1 ? w * .38 : w * .6, .13, .34, [.15, 0, 0]);
      break;
    }
    case "Sofa": case "ArmChair": {
      const arm = Math.min(.2, w * .16), seat = Math.min(.45, h * .5);
      box(cloth, 0, seat * .55, 0, w - arm, seat * .7, d * .92);
      box(shade(cloth, .88), 0, h * .55, d / 2 - .11, w * .96, h * .86, .2);
      for (const i of [-1, 1]) box(shade(cloth, .88), i * (w / 2 - arm / 2), h * .36, 0, arm, h * .58, d * .94);
      const n = w > 1.5 ? 2 : 1, cw = (w - arm * 2) / n;
      for (let i = 0; i < n; i++) box(shade(cloth, 1.1), (i - (n - 1) / 2) * cw, seat, -d * .06, cw * .95, .13, d * .7);
      break;
    }
    case "Chair": case "Stool": {
      const back = kind === "Chair" && h > .6, seat = back ? Math.min(.47, h * .55) : h;
      const c = pick([...TIMBER, "#33363c", "#e8e4dc", ...BRIGHT.slice(0, 2)], seed);
      legs(c, seat, .045, w * .36, d * .36);
      box(c, 0, seat, 0, w * .82, .06, d * .82);
      if (back) box(c, 0, (seat + h) / 2 + .06, d * .38, w * .78, (h - seat) * .78, .05, [.08, 0, 0]);
      break;
    }
    case "DiningTable": case "Desk": case "SideTable":
      legs(shade(wood, .8), h - .04, Math.min(.07, w * .08));
      box(wood, 0, h - .03, 0, w, .06, d);
      if (kind === "Desk") box(shade(wood, .9), w * .3, h * .55, 0, w * .3, h * .5, d * .85);
      break;
    case "Dresser": case "Safe": case "ShelvingUnit": {
      if (kind === "ShelvingUnit") {
        for (const i of [-1, 1]) box(wood, i * (w / 2 - .02), h / 2, 0, .04, h, d);
        const n = Math.max(3, Math.round(h / .4));
        for (let i = 0; i <= n; i++) box(wood, 0, .02 + (h - .04) * i / n, 0, w, .035, d);
        for (let i = 0; i < n; i++) box(pick(BRIGHT, seed + i * .3), (i % 2 ? .18 : -.2) * w, .02 + (h - .04) * (i + .38) / n, 0, w * .4, h / n * .6, d * .7);
        break;
      }
      const c = kind === "Safe" ? "#5a6067" : pick([...TIMBER, "#e9e4da", "#f3f0ea"], seed);
      box(c, 0, h / 2, 0, w, h, d);
      const n = Math.max(1, Math.round(h / .3)), cols = w > .9 ? 2 : 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < cols; j++) {
        const x = (j - (cols - 1) / 2) * w / cols;
        box(shade(c, .92), x, h * (i + .5) / n, -d / 2 - .004, w / cols * .9, h / n * .82, .02);
        box("#5b5147", x, h * (i + .5) / n, -d / 2 - .02, .1, .025, .03);
      }
      break;
    }
    case "TVStand": box(shade(wood, .7), 0, h * .5, 0, w, h * .9, d); box(shade(wood, .5), 0, h * .5, -d / 2, w * .9, h * .55, .02); break;
    case "Television":
      box("#15181c", 0, h * .56, 0, w, h * .82, .06); box("#31486b", 0, h * .56, -.035, w * .94, h * .72, .01);
      box("#15181c", 0, .02, 0, w * .35, .04, d * .9); box("#15181c", 0, h * .1, 0, .08, h * .2, .06); break;
    case "Laptop": box("#8d949c", 0, .015, 0, w, .03, d * .8); box("#20262c", 0, h * .5, d * .34, w, h * .95, .025, [.18, 0, 0]); break;
    case "Fridge": {
      const c = pick(["#e8ecee", "#c9ced2", "#2c3036"], seed);
      box(c, 0, h / 2, 0, w, h, d * .92); box(shade(c, .8), 0, h * .64, -d * .46, w * .98, .02, .02);
      box("#7d858b", w * .38, h * .78, -d / 2, .04, h * .22, .05); box("#7d858b", w * .38, h * .42, -d / 2, .04, h * .3, .05); break;
    }
    case "CounterTop": box("#e8e2d6", 0, h * .46, 0, w, h * .92, d * .94); box("#6d6a67", 0, h - .025, 0, w, .05, d); {
      const n = Math.max(1, Math.round(w / .55));
      for (let i = 0; i < n; i++) box("#d4ccbd", (i - (n - 1) / 2) * w / n, h * .48, -d * .475, w / n * .88, h * .7, .02);
    } break;
    case "Sink": box("#f7f8f8", 0, h * .42, 0, w * .86, h * .84, d * .86); box("#ffffff", 0, h * .88, 0, w, .12, d); box("#b9d3d8", 0, h * .945, -d * .05, w * .7, .02, d * .6); break;
    case "Toilet": box("#ffffff", 0, h * .62, d * .36, w * .86, h * .6, d * .24); cyl("#ffffff", 0, h * .2, -d * .1, w * .55, h * .4, d * .5); cyl("#f1f4f4", 0, h * .42, -d * .14, w * .8, .07, d * .68); break;
    case "WashingMachine": box("#f1f3f4", 0, h / 2, 0, w, h, d); cyl("#49545c", 0, h * .5, -d / 2, w * .6, .04, w * .6, [Math.PI / 2, 0, 0]); break;
    case "FloorLamp": case "DeskLamp": cyl("#4a4d50", 0, .015, 0, w * .6, .03, d * .6); cyl("#4a4d50", 0, h * .45, 0, .035, h * .9, .035); b.add("cone", "#fff3d2", 0, h * .87, 0, w * .8, h * .26, d * .8, m); break;
    case "HousePlant": b.add("cone", pick(["#b5694b", "#e5dfd2", "#6d7c86"], seed), 0, h * .16, 0, w * .4, h * .32, w * .4, m, [Math.PI, 0, 0]);
      ball("#4f8f5b", 0, h * .62, 0, w * .8, h * .62, d * .8); ball("#6aab6d", w * .18, h * .78, -d * .1, w * .5, h * .4, d * .5); break;
    case "GarbageCan": case "LaundryHamper": b.add("cone", pick(["#8b959b", "#c9b48f", "#59646b"], seed), 0, h / 2, 0, w * .9, h, d * .9, m, [Math.PI, 0, 0]); break;
    case "Painting": box("#3b3531", 0, h / 2, 0, w, h, .2); box(pick([...BRIGHT, ...FABRIC], seed), 0, h / 2, 0, w * .86, h * .84, .215); break;
    case "Pillow": box(pick(BRIGHT, seed), 0, h * .5, 0, w, h * .7, d * .7); break;
    case "Box": box("#c69c6d", 0, h / 2, 0, w, h, d); break;
    case "DogBed": cyl(cloth, 0, h * .3, 0, w, h * .6, d); cyl(shade(cloth, 1.2), 0, h * .5, 0, w * .7, h * .3, d * .7); break;
    case "BasketBall": ball("#d9763a", 0, h / 2, 0, w, h, d); break;
    case "TeddyBear": ball("#a97b52", 0, h * .35, 0, w * .7, h * .7, d * .9); ball("#b98a60", 0, h * .8, 0, w * .5, h * .4, d * .6); break;
    case "GarbageBag": ball("#4c5257", 0, h * .45, 0, w, h * .9, d); break;
    case "Vase": case "Bottle": case "WineBottle": case "SoapBottle": case "SprayBottle": case "Candle": case "Mug": case "Cup": case "Pot": case "Kettle": case "Bowl": case "Statue":
      cyl(pick([...BRIGHT, "#efe7d8"], seed), 0, h / 2, 0, w * .8, h, d * .8); break;
    case "Plunger": case "BaseballBat": cyl("#a0603f", 0, h / 2, 0, .05, h, .05); break;
    case "Cart": legs("#8b9094", h); for (const y of [.2, .6, .95]) box("#b7bdc1", 0, h * y, 0, w, .04, d); break;
    default: box(pick([...TIMBER, ...FABRIC], seed), 0, h / 2, 0, w, h, d);
  }
}

// ---- floor textures: neutral grain multiplied by each finish's colour --------------------------
let floorMaps;
function textures() {
  if (floorMaps) return floorMaps;
  const make = draw => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256); draw(g);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };
  let r = 7; const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const wood = make(g => {
    for (let i = 0; i < 8; i++) {
      let x = -rand() * 120;
      while (x < 256) {
        const len = 90 + rand() * 90, k = 222 + rand() * 33 | 0;
        g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, i * 32, len, 32);
        g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x, i * 32, 1.4, 32);
        for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(0,0,0,${.02 + rand() * .035})`; g.fillRect(x, i * 32 + rand() * 30, len, 1.2); }
        x += len;
      }
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(0, i * 32, 256, 1.4);
    }
  });
  wood.repeat.set(.9, .9);
  const tile = make(g => { g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.strokeRect(i * 64, j * 64, 64, 64); });
  tile.repeat.set(.5, .5);
  return floorMaps = { wood, tile };
}
const isTile = name => /GreyFloor|RobinEgg|tile/i.test(name);

// ---- materials: "ghost" turns an eliminated house into pale clay -----------------------------
export function houseMaterials() {
  const uniforms = { uGhost: { value: 0 }, uLift: { value: 0 } };
  const make = options => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uGhost;\nuniform float uLift;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .88, .9), uGhost);
          diffuseColor.rgb += uLift * .06;`);
    };
    return material;
  };
  const { wood, tile } = textures();
  return { uniforms, solid: make({}), wood: make({ map: wood }), tile: make({ map: tile }) };
}

// full = eye-level version with complete walls, ceilings and wall art; otherwise an open dollhouse.
export function buildHouse(house, materials, full = false) {
  const solid = new Builder(), wood = new Builder(), tile = new Builder();
  for (const room of house.rooms) {
    (isTile(room.material) ? tile : wood).polygon(room.polygon, 0, room.color);
    if (full) solid.polygon(room.polygon, Math.max(...house.walls.map(w => w[7])), "#f6f4ef", -1);
  }
  const limit = full ? 99 : CUT;
  for (const [x0, z0, x1, z1, nx, nz, y0, top, color, outside] of house.walls) {
    const y1 = Math.min(top, limit);
    if (y1 - y0 < .02) continue;
    const dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz), angle = -Math.atan2(dz, dx);
    const cx = (x0 + x1) / 2 + nx * WALL / 2, cz = (z0 + z1) / 2 + nz * WALL / 2;
    solid.add("box", color, cx, (y0 + y1) / 2, cz, length + (outside ? WALL * 2 : 0), y1 - y0, WALL, null, [0, angle, 0]);
    if (!full && y1 === CUT) solid.add("box", "#49545a", cx, y1 + .012, cz, length + (outside ? WALL * 2 : 0), .024, WALL, null, [0, angle, 0]);
    if (!full && outside) solid.add("box", "#e9edec", cx, -.2, cz, length + WALL * 2, .4, WALL, null, [0, angle, 0]);
  }
  // Foundation under door gaps as well.
  for (const [kind, x0, z0, x1, z1, y0, top] of house.openings) {
    const y1 = Math.min(top, limit), dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz), angle = -Math.atan2(dz, dx);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (kind === "window") {
      solid.add("box", "#bfe4f3", cx, (y0 + y1) / 2, cz, length, y1 - y0, .02, null, [0, angle, 0]);
      solid.add("box", "#ffffff", cx, y0, cz, length, .05, WALL * 2.4, null, [0, angle, 0]);
      if (full) { solid.add("box", "#ffffff", cx, y1, cz, length, .05, WALL * 2.4, null, [0, angle, 0]); solid.add("box", "#ffffff", cx, (y0 + y1) / 2, cz, .04, y1 - y0, .05, null, [0, angle, 0]); }
    } else {
      for (const k of [0, 1]) solid.add("box", "#8a6a50", k ? x1 : x0, y1 / 2, k ? z1 : z0, .06, y1, WALL * 2.6, null, [0, angle, 0]);
      solid.add("box", "#d8cbb8", cx, .004, cz, length, .01, WALL * 2, null, [0, angle, 0]);
    }
  }
  const parent = new THREE.Matrix4(), turn = new THREE.Matrix4();
  house.objects.forEach(([kind, x, y, z, rot, w, h, d], i) => {
    if (!full && (DECOR.has(kind) || y - h / 2 > CUT || (kind === "Television" && y + h / 2 > CUT + .45))) return;
    parent.makeTranslation(x, y - h / 2, z).multiply(turn.makeRotationY(-rot * Math.PI / 180));
    furnish(solid, kind, ((i * 37 + w * 113 + h * 71) % 97) / 97, w, h, d, parent);
  });
  const group = new THREE.Group();
  for (const [name, builder] of [["solid", solid], ["wood", wood], ["tile", tile]]) {
    if (!builder.position.length) continue;
    const mesh = new THREE.Mesh(builder.geometry(), materials[name]);
    mesh.castShadow = name === "solid"; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// ---- the agent --------------------------------------------------------------------------------
export function buildAgent() {
  const b = new Builder(), m = null;
  b.add("cyl", "#1f2a2e", 0, .1, 0, .5, .16, .5, m);
  b.add("cone", "#ffffff", 0, .55, 0, .56, .8, .56, m);
  b.add("cyl", "#2f6bff", 0, .96, 0, .33, .05, .33, m);
  b.add("ball", "#ffffff", 0, 1.22, 0, .54, .48, .5, m);
  b.add("box", "#10191c", 0, 1.24, -.19, .4, .2, .16, m);
  for (const i of [-1, 1]) b.add("ball", "#5fe3ff", i * .09, 1.25, -.265, .07, .09, .05, m);
  b.add("cyl", "#1f2a2e", 0, 1.52, 0, .03, .16, .03, m);
  b.add("ball", "#ff6a4d", 0, 1.62, 0, .1, .1, .1, m);
  const mesh = new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  const cone = new THREE.Shape(); cone.moveTo(0, 0); cone.absarc(0, 0, 1.9, Math.PI / 2 - .75, Math.PI / 2 + .75); cone.lineTo(0, 0);
  const view = new THREE.Mesh(new THREE.ShapeGeometry(cone), new THREE.MeshBasicMaterial({ color: "#2f6bff", transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }));
  view.rotation.x = -Math.PI / 2; view.position.y = .08;
  const group = new THREE.Group(); group.add(mesh, view);
  return group;
}

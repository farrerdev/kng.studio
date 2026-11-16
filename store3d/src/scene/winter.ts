import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Circle, COUNTER, DOOR, FRONT_WINDOWS, ROOM, STREET, WINDOW } from "../config/layout";
import { palette } from "../config/palette";
import { mesh, slab, softBox } from "./build";
import { HOUSES, MOUNTAIN, PALMS, RIVER, STREET_LAMPS, STREET_TREES, TREE_BLOBS } from "./surroundings";

// Winter look of the shop, switched on and off as a whole (HUD snowflake button):
// outside, snow falls over the street and lies on the pavement, roofs, trees, lamps and the awning,
// and a snowman stands by the door; inside it stays warm: a small pine with fairy lights and gifts
// in the front window, light strings over the windows, paper snowflakes under the ceiling and
// wreaths on the glass doors. Everything here is extra geometry laid over the normal scene, so
// turning it off leaves the shop exactly as it was.

const W = ROOM.halfWidth;
const D = ROOM.halfDepth;
const T = ROOM.wall;
const H = ROOM.height;
const quiet = { castShadow: false, receiveShadow: false } as const;

const SNOW = "#F4F7FB";
const PINE = "#6F8568";
const PINE_DEEP = "#5F765B";
const WOOL = "#C7766A";

/** The pine in the right front window, beside the door. */
const TREE = { x: 1.55, z: 3.9 } as const;
/** The snowman on the pavement, right of the door. */
const SNOWMAN = { x: 2.3, z: D + 1.35 } as const;

/** Where the snow falls: over the street in front of the shop, out to the river. */
const FLAKES = { x0: -24, x1: 24, z0: D + T + 0.4, z1: STREET.far + 14, height: 12 } as const;

/** Paper snowflakes under the ceiling: x, z, height, size. */
const PAPER_FLAKES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-3.2, 1.6, 3.5, 0.3],
  [-1.6, 2.6, 3.25, 0.24],
  [0.9, 1.9, 3.6, 0.34],
  [2.4, 0.6, 3.3, 0.26],
  [-2.4, -0.6, 3.7, 0.32],
  [0.6, -1.2, 3.4, 0.24],
  [-0.9, -2.6, 3.2, 0.3],
  [2.2, -1.6, 3.7, 0.28],
  [3.9, 0.4, 3.45, 0.3],
  [-4.0, -1.8, 3.5, 0.26],
  [1.4, 3.4, 3.75, 0.24],
  [-3.0, 3.0, 3.8, 0.28],
  [4.6, 1.6, 3.6, 0.24],
  [-0.2, 0.9, 3.85, 0.3],
];

export class Winter {
  /** Decor in world coordinates: add to the scene. */
  readonly root = new Group();
  /** Snow on the shop's flat roof: add to the roof (shown only while the guest is outside). */
  readonly roofSnow = new Group();
  /** Snow on the awning and the sign: add to the awning (fades with the front wall). */
  readonly awningSnow = new Group();
  /** Light strings over the front windows: add to the front wall and fade `materials` with it. */
  readonly frontDecor: { group: Group; materials: Material[] };
  /** One wreath per door leaf: add to the leaf; `materials` fade with the front wall. */
  readonly wreaths: { groups: Group[]; materials: Material[] };
  /** What the guest walks around while winter is on. */
  readonly obstacles: readonly Circle[] = [
    { x: TREE.x, z: TREE.z, r: 0.45 },
    { x: SNOWMAN.x, z: SNOWMAN.z, r: 0.36 },
  ];

  private readonly flakes: Points<BufferGeometry, ShaderMaterial>;
  private readonly spinners: Mesh[] = [];
  private flakeOpacity = 1;
  private on = false;

  constructor() {
    this.root.name = "winter";
    const snow = new MeshStandardMaterial({ color: SNOW, roughness: 1 });
    this.flakes = buildFlakes();
    this.root.add(
      buildGroundSnow(snow),
      buildStreetSnow(snow),
      buildRooftopSnow(snow),
      buildTreeSnow(snow),
      buildSnowman(snow),
      buildPine(),
      buildCounterPine(),
      this.buildPaperFlakes(),
      this.flakes,
    );
    buildRoofSnow(snow, this.roofSnow);
    buildAwningSnow(this.awningSnow);
    this.frontDecor = buildWindowLights();
    this.wreaths = buildWreaths();
    this.setEnabled(false);
  }

  get enabled(): boolean {
    return this.on;
  }

  setEnabled(on: boolean): void {
    this.on = on;
    for (const group of [this.root, this.roofSnow, this.awningSnow, this.frontDecor.group, ...this.wreaths.groups]) group.visible = on;
  }

  /** Flake size on screen follows the canvas height (in device pixels) and the lens. */
  setViewport(heightPx: number, fovDegrees: number): void {
    this.flakes.material.uniforms.uScale!.value = heightPx / (2 * Math.tan(MathUtils.degToRad(fovDegrees) / 2));
  }

  /**
   * `evening` 0…1 dims the flakes to moonlit blue. `showFlakes` is false while the camera looks into
   * the shop from the street side: the snow falls outside, so it must not drift across the shelves.
   */
  update(dt: number, evening: number, showFlakes: boolean): void {
    if (!this.on) return;
    const uniforms = this.flakes.material.uniforms;
    uniforms.uTime!.value += dt;
    this.flakeOpacity = MathUtils.damp(this.flakeOpacity, showFlakes ? 1 : 0, 6, dt);
    uniforms.uOpacity!.value = this.flakeOpacity * MathUtils.lerp(0.95, 0.8, evening);
    (uniforms.uColor!.value as Color).copy(FLAKE_DAY).lerp(FLAKE_NIGHT, evening);
    this.flakes.visible = this.flakeOpacity > 0.01;
    for (const flake of this.spinners) flake.rotation.y += (flake.userData.turn as number) * dt;
  }

  private buildPaperFlakes(): Group {
    const group = new Group();
    group.name = "paper-snowflakes";
    const paper = new MeshStandardMaterial({ map: paperFlakeTexture(), color: "#FFFFFF", roughness: 1, side: DoubleSide, alphaTest: 0.5 });
    const thread = new MeshStandardMaterial({ color: palette.oat, roughness: 1 });
    const threads = new Group();
    group.add(threads);
    PAPER_FLAKES.forEach(([x, z, y, size], index) => {
      const top = y + size / 2;
      mesh(new CylinderGeometry(0.003, 0.003, H - top, 4), thread, [x, (H + top) / 2, z], threads, quiet);
      const flake = mesh(new PlaneGeometry(size, size), paper, [x, y, z], group, quiet);
      flake.rotation.y = index * 1.3;
      // Each turns slowly on its thread, some one way and some the other.
      flake.userData.animated = true;
      flake.userData.turn = (index % 2 ? -1 : 1) * (0.18 + (index % 3) * 0.07);
      this.spinners.push(flake);
    });
    bake(threads);
    return group;
  }
}

// ---------- Falling snow ----------

const FLAKE_DAY = new Color("#FFFFFF");
const FLAKE_NIGHT = new Color("#D4DCF2");

/**
 * Snowflakes as points animated on the GPU: each falls at its own speed, wraps at the ground and
 * sways a little. Costs one draw call and no per-frame CPU work.
 */
function buildFlakes(): Points<BufferGeometry, ShaderMaterial> {
  const count = window.matchMedia("(pointer: coarse)").matches ? 1200 : 2200;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  // Fixed pseudo-random sequence: the snowfall looks the same on every visit.
  let state = 20241;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = MathUtils.lerp(FLAKES.x0, FLAKES.x1, random());
    positions[i * 3 + 1] = random() * FLAKES.height;
    positions[i * 3 + 2] = MathUtils.lerp(FLAKES.z0, FLAKES.z1, random());
    seeds[i * 4] = 0.55 + random() * 0.75; // fall speed, m/s
    seeds[i * 4 + 1] = random() * Math.PI * 2; // sway phase
    seeds[i * 4 + 2] = 0.05 + random() * 0.07; // diameter, m
    seeds[i * 4 + 3] = 0.12 + random() * 0.22; // sway reach, m
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 800 },
      uHeight: { value: FLAKES.height },
      uOpacity: { value: 1 },
      uColor: { value: new Color("#FFFFFF") },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScale;
      uniform float uHeight;
      attribute vec4 aSeed;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(position.y - uTime * aSeed.x, uHeight);
        p.x += sin(uTime * 0.5 + aSeed.y) * aSeed.w;
        p.z += cos(uTime * 0.37 + aSeed.y * 1.7) * aSeed.w * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = -mv.z;
        gl_PointSize = clamp(aSeed.z * uScale / max(depth, 0.1), 1.5, 26.0);
        // Fade in from the camera (no huge flakes in the lens), out with distance and at the ground.
        vAlpha = smoothstep(0.5, 2.2, depth) * (1.0 - smoothstep(50.0, 90.0, depth)) * smoothstep(0.0, 0.35, p.y);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = smoothstep(0.5, 0.18, d) * vAlpha * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.name = "snowfall";
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}

// ---------- Snow on the ground ----------

/** Fresh snow over the pavements, the riverside walk and the alleys; wheel tracks on the road. */
function buildGroundSnow(snow: MeshStandardMaterial): Group {
  const group = new Group();
  group.name = "ground-snow";
  // Drawn just above the paving; the offset keeps it from flickering against it far away.
  const cover = new MeshStandardMaterial({ map: snowTexture(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const sheet = (x0: number, x1: number, z0: number, z1: number, y = 0.003) => {
    const plane = mesh(new PlaneGeometry(x1 - x0, z1 - z0), cover, [(x0 + x1) / 2, y, (z0 + z1) / 2], group, quiet);
    plane.rotation.x = -Math.PI / 2;
    // The texture is 4 m of snow: tile it by the sheet's size.
    const uv = plane.geometry.attributes.uv!;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 4, (uv.getY(i) * (z1 - z0)) / 4);
  };
  sheet(-40, 40, D + 0.2, STREET.kerb - 0.18); // pavement in front of the shop
  sheet(-60, 60, STREET.far + 0.18, RIVER.near - 0.1); // riverside walk
  // Alleys beside and behind the shop (seen when the camera swings round).
  sheet(-6.8, -W - T, -7.6, D + 0.2);
  sheet(W + T, 6.8, -7.6, D + 0.2);
  sheet(-W - T, W + T, -7.6, -D - T);

  // Road: packed snow with darker wheel tracks in both lanes.
  const tracks = new MeshStandardMaterial({ map: roadSnowTexture(), roughness: 1, transparent: true, depthWrite: false });
  const road = mesh(new PlaneGeometry(80, STREET.far - STREET.kerb), tracks, [0, 0.003, (STREET.kerb + STREET.far) / 2], group, quiet);
  road.rotation.x = -Math.PI / 2;

  // Kerbs and the riverside railing carry a soft ridge.
  slab(snow, -40, 40, 0.06, 0.1, STREET.kerb - 0.2, STREET.kerb + 0.02, group, quiet);
  slab(snow, -40, 40, 0.06, 0.1, STREET.far - 0.02, STREET.far + 0.2, group, quiet);
  slab(snow, -60, 60, 1.0, 1.045, RIVER.near - 0.1, RIVER.near, group, quiet);
  bake(group);
  return group;
}

/** Soft white with faint blue hollows, tiling. */
function snowTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = SNOW;
  ctx.fillRect(0, 0, size, size);
  let state = 77;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 26; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const r = 18 + random() * 34;
    const tone = i % 3 === 0 ? "255,255,255" : "196,210,228";
    // Drawn at the wrapped positions too, so the tile has no seams.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const gradient = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gradient.addColorStop(0, `rgba(${tone},0.3)`);
        gradient.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Across the road (v): snow at the kerbs and between the lanes, two wheel tracks per lane showing the asphalt. */
function roadSnowTexture(): CanvasTexture {
  const width = 256;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "rgba(244,247,251,0.86)";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = "round";
  for (const v of [0.14, 0.36, 0.64, 0.86]) {
    // A wide soft band and a clearer core, wobbling a little along the road (tiles after one period).
    for (const [line, alpha] of [[26, 0.35], [13, 0.5]] as const) {
      ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
      ctx.lineWidth = line;
      ctx.beginPath();
      for (let x = -8; x <= width + 8; x += 8) {
        const y = v * height + Math.sin((x / width) * Math.PI * 2 + v * 20) * 3;
        if (x === -8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(8, 1);
  return texture;
}

// ---------- Snow on things along the street ----------

/** Lamp caps, the bench, the window planters and the far mountain. */
function buildStreetSnow(snow: MeshStandardMaterial): Group {
  const group = new Group();
  group.name = "street-snow";
  for (const x of STREET_LAMPS.xs) {
    mesh(new SphereGeometry(0.22, 12, 8), snow, [x, 3.7, STREET_LAMPS.z], group, quiet).scale.set(1, 0.42, 1);
  }
  // Bench seat and the top of its backrest.
  softBox(snow, [1.36, 0.07, 0.36], [-3.4, 0.51, STREET.kerb - 0.9], group, 0.03, quiet);
  softBox(snow, [1.4, 0.05, 0.09], [-3.4, 0.885, STREET.kerb - 1.1], group, 0.02, quiet);
  // Window planters: a lumpy blanket over the flowers.
  for (const window of FRONT_WINDOWS) {
    const x0 = window.x0 + 0.15;
    const x1 = window.x1 - 0.15;
    const z = D + T + 0.18;
    softBox(snow, [x1 - x0 + 0.04, 0.1, 0.34], [(x0 + x1) / 2, 0.6, z], group, 0.045, quiet);
    const lumps = Math.floor((x1 - x0) / 0.42);
    for (let i = 0; i < lumps; i += 1) {
      const x = x0 + 0.25 + i * 0.42;
      mesh(new SphereGeometry(0.16, 10, 6), snow, [x, 0.63 + (i % 3) * 0.012, z + ((i % 2) - 0.5) * 0.05], group, quiet).scale.set(1.25, 0.45, 0.95);
    }
  }
  // Sơn Trà's summit under snow.
  const [mx, my, mz] = MOUNTAIN.at;
  const cap = mesh(new SphereGeometry(MOUNTAIN.radius * 1.004, 24, 6, 0, Math.PI * 2, 0, 0.62), snow, [mx, my, mz], group, quiet);
  cap.scale.set(...MOUNTAIN.scale);
  bake(group);
  return group;
}

/** Snow on the neighbours' roofs; each fades with its house (same occluder box). */
function buildRooftopSnow(snow: MeshStandardMaterial): Group {
  const group = new Group();
  group.name = "rooftop-snow";
  for (const house of HOUSES) {
    const top = new Group();
    top.userData.occluder = { box: { x0: house.x0, x1: house.x1, z0: house.z0, z1: house.z1 }, height: house.height };
    group.add(top);
    const y = house.height + 0.18;
    slab(snow, house.x0 - 0.14, house.x1 + 0.14, y, y + 0.2, house.z0 - 0.14, house.z1 + 0.14, top, quiet);
  }
  return group;
}

/** Snow on the street trees and the riverside palms; fades with them. */
function buildTreeSnow(snow: MeshStandardMaterial): Group {
  const group = new Group();
  group.name = "tree-snow";
  const s = STREET_TREES.scale;
  for (const x of STREET_TREES.xs) {
    const top = new Group();
    top.userData.occluder = { x, z: STREET_TREES.z, radius: 1.0 * s, height: 2.4 * s };
    group.add(top);
    for (const [dx, dy, dz, r] of TREE_BLOBS) {
      // A cap over the top of each leaf blob.
      mesh(new SphereGeometry(r * s * 1.03, 12, 5, 0, Math.PI * 2, 0, 0.95), snow, [x + dx * s, dy * s + 0.03, STREET_TREES.z + dz * s], top, quiet);
    }
    bake(top);
  }
  for (const x of PALMS.xs) {
    const top = new Group();
    top.userData.occluder = { x, z: PALMS.z, radius: 1.0, height: 3.5 };
    group.add(top);
    mesh(new SphereGeometry(0.55, 12, 6), snow, [x + 0.12, PALMS.height - 0.02, PALMS.z], top, quiet).scale.set(1, 0.3, 1);
  }
  return group;
}

function buildRoofSnow(snow: MeshStandardMaterial, group: Group): void {
  const cover = mesh(new PlaneGeometry(2 * W, 2 * D), snow, [0, H + 0.06, 0], group, quiet);
  cover.rotation.x = -Math.PI / 2;
  // Ridges along the parapet.
  slab(snow, -W - T - 0.02, W + T + 0.02, H + 0.35, H + 0.42, D - 0.02, D + T + 0.02, group, quiet);
  slab(snow, -W - T - 0.02, W + T + 0.02, H + 0.35, H + 0.42, -D - T - 0.02, -D + 0.02, group, quiet);
  slab(snow, -W - T - 0.02, -W + 0.02, H + 0.35, H + 0.42, -D, D, group, quiet);
  slab(snow, W - 0.02, W + T + 0.02, H + 0.35, H + 0.42, -D, D, group, quiet);
  bake(group);
}

/** Snow lying on the upper part of the awning (ragged lower edge) and along the top of the sign. */
function buildAwningSnow(group: Group): void {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 512, 64);
  ctx.fillStyle = SNOW;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 0);
  // The wall edge is the top of the canvas; the snow thins out in scallops towards the street.
  for (let x = 512; x >= 0; x -= 8) ctx.lineTo(x, 40 + Math.sin(x * 0.085) * 7 + Math.sin(x * 0.031 + 1) * 6);
  ctx.closePath();
  ctx.fill();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const tilt = -Math.PI / 2 + 0.55; // same slope as the awning (see surroundings.buildShopFront)
  const lift = 0.02;
  const cover = mesh(
    new PlaneGeometry(W * 2 + 0.2, 1.1),
    new MeshStandardMaterial({ map: texture, roughness: 1, transparent: true }),
    [0, 2.95 + Math.cos(0.55) * lift, D + T + 0.5 + Math.sin(0.55) * lift],
    group,
    quiet,
  );
  cover.rotation.x = tilt;
  const ridge = new MeshStandardMaterial({ color: SNOW, roughness: 1, transparent: true });
  // Sign board: top edge at 3.85 + 1.05 / 2 + 0.08.
  softBox(ridge, [4.84, 0.1, 0.16], [0, 4.5, D + T + 0.07], group, 0.045, quiet);
}

// ---------- Snowman ----------

function buildSnowman(snow: MeshStandardMaterial): Group {
  const group = new Group();
  group.name = "snowman";
  group.position.set(SNOWMAN.x, 0, SNOWMAN.z);
  // Fades like the plants when he stands between the camera and the guest.
  group.userData.occluder = { radius: 0.4, height: 1.35 };
  const coal = new MeshStandardMaterial({ color: palette.ink, roughness: 0.8 });
  const wool = new MeshStandardMaterial({ color: WOOL, roughness: 1 });
  const knit = new MeshStandardMaterial({ color: palette.oliveDeep, roughness: 1 });
  const twig = new MeshStandardMaterial({ color: "#8B6E55", roughness: 0.9 });
  const carrot = new MeshStandardMaterial({ color: "#E39A5B", roughness: 0.8 });

  mesh(new SphereGeometry(0.34, 20, 14), snow, [0, 0.29, 0], group, quiet).scale.set(1, 0.9, 1);
  mesh(new SphereGeometry(0.25, 18, 12), snow, [0, 0.76, 0], group, quiet).scale.set(1, 0.92, 1);
  mesh(new SphereGeometry(0.18, 18, 12), snow, [0, 1.13, 0], group, quiet);
  for (const side of [-1, 1]) {
    mesh(new SphereGeometry(0.02, 8, 6), coal, [side * 0.065, 1.17, 0.162], group, quiet);
    const arm = mesh(new CylinderGeometry(0.01, 0.014, 0.42, 5), twig, [side * 0.38, 0.9, 0], group, quiet);
    arm.rotation.z = -side * 1.05;
  }
  for (const [y, z] of [[0.86, 0.225], [0.74, 0.245], [0.62, 0.225]] as const) mesh(new SphereGeometry(0.022, 8, 6), coal, [0, y, z], group, quiet);
  const nose = mesh(new ConeGeometry(0.03, 0.17, 8), carrot, [0, 1.12, 0.25], group, quiet);
  nose.rotation.x = Math.PI / 2;
  // Scarf and beanie in the shop's muted tones.
  const scarf = mesh(new TorusGeometry(0.15, 0.045, 10, 22), wool, [0, 0.98, 0], group, quiet);
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(1, 1, 0.8);
  softBox(wool, [0.085, 0.24, 0.035], [0.1, 0.86, 0.2], group, 0.015, quiet).rotation.z = -0.12;
  mesh(new SphereGeometry(0.188, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), knit, [0, 1.17, -0.01], group, quiet);
  mesh(new TorusGeometry(0.182, 0.028, 8, 22), knit, [0, 1.185, -0.01], group, quiet).rotation.x = Math.PI / 2;
  mesh(new SphereGeometry(0.05, 10, 8), snow, [0, 1.38, -0.01], group, quiet);
  bake(group);
  return group;
}

// ---------- Indoors ----------

/** Warm fairy-light bulbs: glow by day, brighter in the evening (StoreApp lerps `userData.glow`). */
function bulbMaterial(transparent = false): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: "#FFF3D8",
    emissive: "#FFD48A",
    emissiveIntensity: 1.5,
    roughness: 0.4,
    toneMapped: false,
    transparent,
    userData: { glow: { day: 1.5, night: 3.4 } },
  });
}

/** A pine in a linen pot with fairy lights, baubles, a brass star and wrapped gifts at its foot. */
function buildPine(): Group {
  const group = new Group();
  group.name = "winter-pine";
  group.position.set(TREE.x, 0, TREE.z);
  group.userData.occluder = { radius: 0.5, height: 1.9 };
  const needles = [new MeshStandardMaterial({ color: PINE, roughness: 1 }), new MeshStandardMaterial({ color: PINE_DEEP, roughness: 1 })];
  const pot = new MeshStandardMaterial({ color: palette.linen, roughness: 0.45 });
  const trunk = new MeshStandardMaterial({ color: palette.oakDeep, roughness: 1 });
  const brass = new MeshStandardMaterial({ color: "#C9A86A", roughness: 0.35, metalness: 0.6, emissive: "#8A6A2A", emissiveIntensity: 0.25 });
  const bulbs = bulbMaterial();
  const baubles = [new MeshStandardMaterial({ color: "#D9A39A", roughness: 0.35 }), new MeshStandardMaterial({ color: palette.linen, roughness: 0.3 }), brass];

  mesh(new CylinderGeometry(0.19, 0.15, 0.3, 20), pot, [0, 0.15, 0], group);
  mesh(new CylinderGeometry(0.035, 0.045, 0.3, 8), trunk, [0, 0.43, 0], group);
  // Four tiers, widest at the bottom: [radius, height, centre y].
  const tiers = [
    [0.4, 0.58, 0.77],
    [0.33, 0.52, 1.08],
    [0.25, 0.46, 1.37],
    [0.17, 0.4, 1.64],
  ] as const;
  tiers.forEach(([radius, height, y], index) => {
    mesh(new ConeGeometry(radius, height, 14), needles[index % 2]!, [0, y, 0], group);
  });
  /** Radius of the tree's outline at height y (a cone from the lowest tier's rim to the tip). */
  const outline = (y: number) => MathUtils.clamp(0.4 * (1 - (y - 0.48) / 1.36), 0.03, 0.4) * 0.88;
  // Fairy lights spiralling up, baubles in between.
  for (let i = 0; i < 30; i += 1) {
    const y = 0.56 + (i / 29) * 1.18;
    const angle = i * 2.4;
    const r = outline(y) + 0.015;
    mesh(new SphereGeometry(0.02, 8, 6), bulbs, [Math.cos(angle) * r, y, Math.sin(angle) * r], group, quiet);
  }
  for (let i = 0; i < 11; i += 1) {
    const y = 0.62 + (i / 10) * 0.95;
    const angle = i * 1.9 + 0.8;
    const r = outline(y) + 0.01;
    mesh(new SphereGeometry(0.038, 12, 8), baubles[i % baubles.length]!, [Math.cos(angle) * r, y - 0.03, Math.sin(angle) * r], group);
  }
  const star = mesh(new OctahedronGeometry(0.075), brass, [0, 1.9, 0], group, quiet);
  star.scale.set(1, 1.35, 0.45);

  // Gifts to either side (the door and Min's path stay clear).
  const ribbon = new MeshStandardMaterial({ color: palette.linen, roughness: 0.8 });
  const gift = (color: string, size: [number, number, number], x: number, z: number, turn: number) => {
    const box = new Group();
    box.position.set(x, 0, z);
    box.rotation.y = turn;
    group.add(box);
    softBox(new MeshStandardMaterial({ color, roughness: 0.9 }), size, [0, size[1] / 2, 0], box, 0.012);
    softBox(ribbon, [size[0] + 0.006, size[1] + 0.006, 0.03], [0, size[1] / 2, 0], box, 0.004, quiet);
    softBox(ribbon, [0.03, size[1] + 0.006, size[2] + 0.006], [0, size[1] / 2, 0], box, 0.004, quiet);
    mesh(new SphereGeometry(0.026, 8, 6), ribbon, [0, size[1] + 0.012, 0], box, quiet).scale.set(1.5, 0.6, 1);
  };
  gift(palette.rose, [0.24, 0.2, 0.22], 0.4, 0.02, 0.3);
  gift(palette.sage, [0.28, 0.15, 0.2], -0.4, -0.06, -0.2);
  gift(palette.butter, [0.17, 0.13, 0.17], -0.33, 0.22, 0.5);
  bake(group);
  return group;
}

/** A tiny pine on the cashier counter. */
function buildCounterPine(): Group {
  const group = new Group();
  group.name = "counter-pine";
  group.position.set(COUNTER.main.x0 + 0.72, COUNTER.height, COUNTER.main.z0 + 0.26);
  mesh(new CylinderGeometry(0.05, 0.04, 0.07, 14), new MeshStandardMaterial({ color: palette.linen, roughness: 0.45 }), [0, 0.035, 0], group);
  const needles = new MeshStandardMaterial({ color: PINE, roughness: 1 });
  mesh(new ConeGeometry(0.095, 0.17, 12), needles, [0, 0.15, 0], group);
  mesh(new ConeGeometry(0.07, 0.15, 12), needles, [0, 0.24, 0], group);
  mesh(new ConeGeometry(0.045, 0.12, 12), needles, [0, 0.32, 0], group);
  const bulbs = bulbMaterial();
  for (let i = 0; i < 9; i += 1) {
    const y = 0.09 + i * 0.027;
    const r = 0.095 * (1 - (y - 0.065) / 0.32) + 0.004;
    mesh(new SphereGeometry(0.009, 6, 5), bulbs, [Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r], group, quiet);
  }
  bake(group);
  return group;
}

/** Light strings draped across the top of both front windows, on the room side of the glass. */
function buildWindowLights(): { group: Group; materials: Material[] } {
  const group = new Group();
  group.name = "window-lights";
  const bulbs = bulbMaterial(true);
  const wire = new MeshStandardMaterial({ color: palette.ink, roughness: 0.7, transparent: true });
  const z = D - 0.06;
  const top = WINDOW.top - 0.07;
  const swags = 3;
  const perSwag = 6;
  for (const window of FRONT_WINDOWS) {
    const x0 = window.x0 + 0.08;
    const x1 = window.x1 - 0.08;
    const span = (x1 - x0) / swags;
    const points: Vector3[] = [];
    for (let s = 0; s < swags; s += 1) {
      for (let i = 0; i < perSwag; i += 1) {
        const u = i / perSwag;
        const point = new Vector3(x0 + (s + u) * span, top - 0.17 * 4 * u * (1 - u), z);
        points.push(point);
        // Bulbs hang just under the wire, none on the hooks themselves.
        if (i > 0) mesh(new SphereGeometry(0.026, 8, 6), bulbs, [point.x, point.y - 0.028, z], group, quiet);
      }
    }
    points.push(new Vector3(x1, top, z));
    mesh(new TubeGeometry(new CatmullRomCurve3(points), 72, 0.004, 4, false), wire, [0, 0, 0], group, quiet);
  }
  bake(group);
  return { group, materials: [bulbs, wire] };
}

/** Pine wreaths with berries and a linen bow, one on the street side of each glass door leaf. */
function buildWreaths(): { groups: Group[]; materials: Material[] } {
  const needles = new MeshStandardMaterial({ color: PINE, roughness: 1, transparent: true });
  const berries = new MeshStandardMaterial({ color: WOOL, roughness: 0.6, transparent: true });
  const bow = new MeshStandardMaterial({ color: palette.linen, roughness: 0.9, transparent: true });
  const leafWidth = (DOOR.x1 - DOOR.x0) / 2;
  // Leaf order and local frame as in room.frontWall: hinge at the frame, the leaf towards the middle.
  const groups = ([-1, 1] as const).map((side) => {
    const group = new Group();
    group.name = "door-wreath";
    group.position.set(-side * (leafWidth / 2), 1.62, 0.035);
    mesh(new TorusGeometry(0.17, 0.045, 8, 24), needles, [0, 0, 0], group, quiet);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const tuft = mesh(new SphereGeometry(0.05, 8, 6), needles, [Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0.012], group, quiet);
      tuft.scale.set(1.25, 0.8, 0.7);
      tuft.rotation.z = angle + Math.PI / 2;
      if (i % 3 === 1) mesh(new SphereGeometry(0.018, 8, 6), berries, [Math.cos(angle + 0.2) * 0.165, Math.sin(angle + 0.2) * 0.165, 0.055], group, quiet);
    }
    for (const lean of [-1, 1]) {
      const loop = mesh(new SphereGeometry(0.05, 10, 8), bow, [lean * 0.05, -0.17, 0.05], group, quiet);
      loop.scale.set(1.1, 0.7, 0.4);
      loop.rotation.z = lean * 0.4;
      const tail = softBox(bow, [0.035, 0.13, 0.012], [lean * 0.035, -0.26, 0.05], group, 0.004, quiet);
      tail.rotation.z = lean * 0.3;
    }
    mesh(new SphereGeometry(0.022, 8, 6), bow, [0, -0.17, 0.06], group, quiet);
    bake(group);
    return group;
  });
  return { groups, materials: [needles, berries, bow] };
}

/** Six-armed paper snowflake, white on transparent (cut out with alphaTest). */
function paperFlakeTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = "#FDFBF7";
  ctx.fillStyle = "#FDFBF7";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let arm = 0; arm < 6; arm += 1) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -112);
    ctx.stroke();
    ctx.lineWidth = 12;
    for (const [at, reach] of [[-46, 30], [-80, 22]] as const) {
      ctx.beginPath();
      ctx.moveTo(-reach, at - reach * 0.75);
      ctx.lineTo(0, at);
      ctx.lineTo(reach, at - reach * 0.75);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// ---------- Baking ----------

/**
 * Merges the group's static meshes into one mesh per material, in the group's own coordinates, so
 * each piece of decor costs a draw call or two. (StoreApp's own baking skips transparent materials,
 * which most of this fades with.) Meshes flagged `userData.animated` are left alone.
 */
function bake(group: Object3D): void {
  group.updateMatrixWorld(true);
  const toGroup = new Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<string, Mesh[]>();
  group.traverse((object) => {
    const part = object as Mesh;
    if (!part.isMesh || part.userData.animated || Array.isArray(part.material)) return;
    const key = `${(part.material as Material).uuid}|${part.castShadow ? 1 : 0}${part.receiveShadow ? 1 : 0}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(part);
    else buckets.set(key, [part]);
  });
  const matrix = new Matrix4();
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const geometries = parts.map((part) => {
      // Rounded boxes are non-indexed, the rest indexed: merge them all as plain triangles.
      const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      geometry.applyMatrix4(matrix.multiplyMatrices(toGroup, part.matrixWorld));
      geometry.clearGroups();
      return geometry;
    });
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    const first = parts[0]!;
    const batch = new Mesh(merged, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.name = "winter-batch";
    for (const part of parts) {
      part.removeFromParent();
      part.geometry.dispose();
    }
    group.add(batch);
  }
}

import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { gsap } from "../lib/motion";
import { loadGeo, type Geo } from "./geo";
import {
  CAGE_FRAG,
  COMMON,
  DIGIT_FRAG,
  DIGIT_VERT,
  GRADE_SHADER,
  IGLOO_FRAG,
  IGLOO_VERT,
  LINE_VERT,
  OUTLINE_FRAG,
  SKY_FRAG,
  SKY_VERT,
  SNOW_FRAG,
  SNOW_VERT,
  TERRAIN_FRAG,
  TERRAIN_VERT,
} from "./shaders";

THREE.ColorManagement.enabled = false;

export interface IglooController {
  play(): void;
  setScroll(p: number): void;
  burst(): void;
  dispose(): void;
}

interface Options {
  onProgress?: (p: number) => void;
  onIntroUI?: () => void;
}

/* ------------------------------------------------------------- helpers */
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const fit = (x: number, a: number, b: number, c: number, d: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return c + (d - c) * t;
};
const lerpFPS = (a: number, b: number, t: number, dt: number) => a + (b - a) * (1 - Math.pow(1 - t, dt * 60));

function terrainGeometry(d: { position: Float32Array; uv: Float32Array; index: Uint16Array }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.position, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(d.uv, 2));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  const ng = g.toNonIndexed();
  ng.computeVertexNormals(); // non-indexed => flat, faceted normals
  const faces = ng.attributes.position.count / 3;
  const fr = new Float32Array(faces * 3);
  for (let f = 0; f < faces; f++) {
    const s = Math.sin(f * 12.9898) * 43758.5453;
    const r = s - Math.floor(s);
    fr[f * 3] = fr[f * 3 + 1] = fr[f * 3 + 2] = r;
  }
  ng.setAttribute("faceRand", new THREE.BufferAttribute(fr, 1));
  g.dispose();
  return ng;
}

function digitAtlas() {
  const cell = 64;
  const rows = 32;
  const c = document.createElement("canvas");
  c.width = cell;
  c.height = cell * rows;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '500 46px "IBM Plex Mono", ui-monospace, monospace';
  const chars = "0123456789ABCDEF+/=*<>#%&$";
  for (let i = 0; i < rows; i++) {
    const ch = i >= 28 ? "+" : chars[(i * 7 + 3) % chars.length];
    ctx.fillText(ch, cell / 2, i * cell + cell / 2 + 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

/* --------------------------------------------------------------- scene */
export async function createIglooScene(canvas: HTMLCanvasElement, opts: Options = {}): Promise<IglooController> {
  const geo: Geo = await loadGeo((p) => opts.onProgress?.(p * 0.7));

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0xa0a5b1, 1);
  const DPR = Math.min(window.devicePixelRatio || 1, 1.6);
  renderer.setPixelRatio(DPR);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

  /* --- state driven by the intro timeline (mirrors the reference timeline) --- */
  const S = {
    outlineIntro: 0,
    outlineAlpha: 1,
    cageProg: 0,
    cageAlpha: 0,
    iglooMat: 0,
    introDisp: 0,
    groundAlpha: 0,
    terrainProg: 0,
    terrainProg2: 0,
    mountainAlpha: 0,
    digitsProg: 0,
    digitsAlpha: 1,
    snowAlpha: 0,
    skyProg: 0,
    bloom: 1.5,
    grade: 0,
    introW: 0,
  };

  /* ------------------------------------------------------------- sky */
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uRes: { value: new THREE.Vector2(1, 1) },
      uColor1: { value: new THREE.Color("#d1d6e3") },
      uColor2: { value: new THREE.Color("#afb6c7") },
      uIntroColor: { value: new THREE.Color("#b3bac9") },
      uProgress: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);

  /* ------------------------------------------------------- terrain */
  const fog = new THREE.Color("#bcc3d3");
  const mkTerrain = (kind: "GROUND" | "MOUNTAIN", data: Geo["ground"]) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      defines: { [kind]: "" },
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uProgress2: { value: 0 },
        uAlpha: { value: 0 },
        uMouse: { value: new THREE.Vector3() },
        uColor1: { value: new THREE.Color("#d1d6e3") },
        uColor2: { value: new THREE.Color("#afb6c7") },
        uFog: { value: fog },
        uGlow: { value: 1 },
      },
    });
    const mesh = new THREE.Mesh(terrainGeometry(data), mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const ground = mkTerrain("GROUND", geo.ground);
  const mountain = mkTerrain("MOUNTAIN", geo.mountain);
  const groundMat = ground.material as THREE.ShaderMaterial;
  const mountainMat = mountain.material as THREE.ShaderMaterial;

  /* --------------------------------------------------------- igloo */
  const N = geo.igloo.pieces;
  const iglooGeo = new THREE.BufferGeometry();
  iglooGeo.setAttribute("position", new THREE.BufferAttribute(geo.igloo.position, 3));
  iglooGeo.setAttribute("normal", new THREE.BufferAttribute(geo.igloo.normal, 3));
  iglooGeo.setAttribute("uv", new THREE.BufferAttribute(geo.igloo.uv, 2));
  iglooGeo.setAttribute("centr", new THREE.BufferAttribute(geo.igloo.centr, 3));
  iglooGeo.setAttribute("rand", new THREE.BufferAttribute(geo.igloo.rand, 3));
  iglooGeo.setAttribute("emission", new THREE.BufferAttribute(geo.igloo.emission, 1));
  iglooGeo.setAttribute("batchId", new THREE.BufferAttribute(geo.igloo.batchId, 1));
  iglooGeo.setIndex(new THREE.BufferAttribute(geo.igloo.index, 1));

  const pieceData = new Float32Array(3 * N * 4);
  const pieceTex = new THREE.DataTexture(pieceData, 3, N, THREE.RGBAFormat, THREE.FloatType);
  pieceTex.minFilter = pieceTex.magFilter = THREE.NearestFilter;
  pieceTex.generateMipmaps = false;
  pieceTex.needsUpdate = true;

  const iglooMat = new THREE.ShaderMaterial({
    vertexShader: IGLOO_VERT,
    fragmentShader: IGLOO_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      tPieces: { value: pieceTex },
      uTime: { value: 0 },
      uIntroMaterialize: { value: 0 },
      uBurst: { value: 0 },
    },
  });
  // the DoubleSide back faces should shade as their flipped normal
  iglooMat.fragmentShader = iglooMat.fragmentShader.replace(
    "vec3 n = normalize(vNormal);",
    "vec3 n = normalize(vNormal); if (!gl_FrontFacing) n = -n;"
  );
  const igloo = new THREE.Mesh(iglooGeo, iglooMat);
  igloo.frustumCulled = false;
  igloo.visible = false;
  scene.add(igloo);

  interface Piece {
    c: THREE.Vector3;
    r: THREE.Vector3;
    tb2: number;
    bounce: number;
    td2: number;
    disp: number;
    sd1: number;
    sd2: number;
  }
  const pieces: Piece[] = [];
  for (let i = 0; i < N; i++) {
    pieces.push({
      c: new THREE.Vector3().fromArray(geo.igloo.centroids, i * 3),
      r: new THREE.Vector3().fromArray(geo.igloo.randoms, i * 3),
      tb2: 0,
      bounce: 0,
      td2: 0,
      disp: 0,
      sd1: 0,
      sd2: 0,
    });
  }

  /* ------------------------------------------------ outline + cage */
  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute("position", new THREE.BufferAttribute(geo.outline, 3));
  const outlineMat = new THREE.ShaderMaterial({
    vertexShader: LINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color("#a7b2d6") },
      uAlpha: { value: 1 },
      uIntro: { value: 0 },
      uGhost: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const outline = new THREE.LineSegments(outlineGeo, outlineMat);
  outline.frustumCulled = false;
  outline.renderOrder = 999;
  scene.add(outline);

  const cagePts: number[] = [];
  const xs: number[] = [];
  for (let v = -15; v <= 15; v += 2) xs.push(v);
  const ys = [-3, -1, 1, 3, 5];
  for (const y of ys) for (const z of xs) cagePts.push(-15, y, z, 15, y, z);
  for (const y of ys) for (const x of xs) cagePts.push(x, y, -15, x, y, 15);
  for (const x of xs) for (const z of xs) cagePts.push(x, -3, z, x, 5, z);
  const cageGeo = new THREE.BufferGeometry();
  cageGeo.setAttribute("position", new THREE.Float32BufferAttribute(cagePts, 3));
  const cageMat = new THREE.ShaderMaterial({
    vertexShader: LINE_VERT,
    fragmentShader: CAGE_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uProgress: { value: 0 }, uAlpha: { value: 0 } },
  });
  const cage = new THREE.LineSegments(cageGeo, cageMat);
  cage.frustumCulled = false;
  cage.renderOrder = 998;
  scene.add(cage);

  /* ------------------------------------------- intro digit particles */
  const digitGeo = new THREE.BufferGeometry();
  digitGeo.setAttribute("position", new THREE.BufferAttribute(geo.particles, 3));
  const atlas = digitAtlas();
  const digitMat = new THREE.ShaderMaterial({
    vertexShader: DIGIT_VERT,
    fragmentShader: DIGIT_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      tNumbers: { value: atlas },
      uProgress: { value: 0 },
      uAlpha: { value: 1 },
      uSize: { value: 10 },
    },
  });
  const digits = new THREE.Points(digitGeo, digitMat);
  digits.frustumCulled = false;
  digits.renderOrder = 1000;
  scene.add(digits);

  /* ------------------------------------------------------------ snow */
  const SNOW = 2600;
  const sp = new Float32Array(SNOW * 3);
  const ss = new Float32Array(SNOW * 4);
  for (let i = 0; i < SNOW; i++) {
    sp[i * 3] = (Math.random() - 0.5) * 36;
    sp[i * 3 + 1] = Math.random() * 15;
    sp[i * 3 + 2] = (Math.random() - 0.5) * 36;
    for (let k = 0; k < 4; k++) ss[i * 4 + k] = Math.random();
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  snowGeo.setAttribute("aSeed", new THREE.BufferAttribute(ss, 4));
  const snowMat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSize: { value: 8 }, uAlpha: { value: 0 } },
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  /* ----------------------------------------------------- post pipeline */
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(DPR);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 0.95);
  composer.addPass(bloom);
  const gradePass = new ShaderPass({
    uniforms: THREE.UniformsUtils.clone(GRADE_SHADER.uniforms as any),
    vertexShader: GRADE_SHADER.vertexShader,
    fragmentShader: GRADE_SHADER.fragmentShader,
  } as any);
  composer.addPass(gradePass);
  const gu = (gradePass.material as THREE.ShaderMaterial).uniforms;

  /* ------------------------------------------------------ camera rig */
  const camPos = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-14, 4, 14),
      new THREE.Vector3(-12, 6, 16),
      new THREE.Vector3(-6, 12, 15),
      new THREE.Vector3(-2, 16, 8),
      new THREE.Vector3(-9, 7, 15),
      new THREE.Vector3(-14, 3.6, 13.5),
    ],
    false,
    "centripetal"
  );
  const camTgt = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1.8, 0),
      new THREE.Vector3(0, 1.2, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1.2, 0),
      new THREE.Vector3(0, 1.3, 0),
    ],
    false,
    "centripetal"
  );
  const introPos = new THREE.Vector3(-14, 21, 14);
  const introTgt = new THREE.Vector3(0, 0.5, 0);
  const basePos = new THREE.Vector3();
  const baseTgt = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  /* --------------------------------------------------------- inputs */
  const mouseNdc = new THREE.Vector2(0, 0);
  const mouseSmooth = new THREE.Vector2(0, 0);
  const onMove = (e: PointerEvent) => {
    mouseNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  const plane = new THREE.Plane();
  const raycaster = new THREE.Raycaster();
  const mouseWorld = new THREE.Vector3();
  const mouseTarget = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const quat = new THREE.Quaternion();
  const AX = new THREE.Vector3(1, 0, 0);
  const AY = new THREE.Vector3(0, 1, 0);
  const AZ = new THREE.Vector3(0, 0, 1);

  let scrollTarget = 0;
  let scrollP = 0;
  let burst = 0;
  let flash = 0;
  let aspect = 1;
  let viewW = 1;
  let viewH = 1;
  let elapsed = 0;

  /* --------------------------------------------------------- resize */
  const resize = () => {
    viewW = Math.max(1, canvas.clientWidth);
    viewH = Math.max(1, canvas.clientHeight);
    aspect = viewW / viewH;
    renderer.setSize(viewW, viewH, false);
    composer.setSize(viewW, viewH);
    camera.aspect = aspect;
    camera.zoom = clamp(aspect / 1.35, 0.52, 1);
    camera.updateProjectionMatrix();
    skyMat.uniforms.uRes.value.set(viewW * DPR, viewH * DPR);
    digitMat.uniforms.uSize.value = (viewH * DPR) / 100;
    snowMat.uniforms.uSize.value = 5 * DPR;
    bloom.resolution.set(viewW, viewH);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  /* ------------------------------------------------- intro timeline */
  const tl = gsap.timeline({ paused: true, defaults: { overwrite: false } });
  tl.fromTo(S, { outlineIntro: 0 }, { outlineIntro: 1, duration: 2.5, ease: "power3.inOut" }, 0)
    .fromTo(S, { outlineAlpha: 1 }, { outlineAlpha: 0, duration: 3, ease: "inOut4" }, 2)
    .fromTo(S, { cageProg: 0 }, { cageProg: 1, duration: 4, ease: "sine.inOut" }, 0)
    .fromTo(S, { cageAlpha: 0 }, { cageAlpha: 0.4, duration: 0.1, ease: "power2.inOut" }, 0)
    .fromTo(S, { cageAlpha: 0.4 }, { cageAlpha: 0, duration: 3, ease: "power2.inOut" }, 2.1)
    .fromTo(S, { iglooMat: 0 }, { iglooMat: 1, duration: 2.25, ease: "igloo_ease_1" }, 1.1)
    .call(() => (igloo.visible = true), undefined, 1.1)
    .fromTo(S, { introDisp: 0 }, { introDisp: 1, duration: 2, ease: "none" }, 2)
    .set(S, { groundAlpha: 1 }, 2.1)
    .fromTo(S, { mountainAlpha: 0 }, { mountainAlpha: 1, duration: 3 }, 0.7)
    .fromTo(S, { terrainProg: 0 }, { terrainProg: 1, duration: 7.5, ease: "inOut1" }, 0.7)
    .fromTo(S, { terrainProg2: 0 }, { terrainProg2: 1, duration: 7.5, ease: "inOut3" }, 0.7)
    .fromTo(S, { digitsProg: 0 }, { digitsProg: 1, duration: 4, ease: "sine.out" }, 0.5)
    .fromTo(S, { digitsAlpha: 1 }, { digitsAlpha: 0, duration: 2, ease: "none" }, 1.75)
    .fromTo(S, { snowAlpha: 0 }, { snowAlpha: 1, duration: 4, ease: "power2.inOut" }, 2)
    .fromTo(S, { skyProg: 0 }, { skyProg: 1, duration: 3, ease: "power2.inOut" }, 1.5)
    .fromTo(S, { bloom: 1.5 }, { bloom: 1, duration: 2, ease: "sine.inOut" }, 2.5)
    .fromTo(S, { grade: 0 }, { grade: 1, duration: 4, ease: "sine.inOut" }, 1)
    .fromTo(S, { introW: 0 }, { introW: 1, duration: 5.5, ease: "inOut1" }, 2)
    .call(() => opts.onIntroUI?.(), undefined, 3.4);

  /* ------------------------------------------------------- frame loop */
  const update = (dt: number) => {
    elapsed += dt;
    const time = elapsed;

    scrollP = lerpFPS(scrollP, scrollTarget, 0.07, dt);
    const p = scrollP;

    // how exploded the igloo is: bursts apart on first scroll, reassembles for the footer
    const ex = smoothstep(0.015, 0.26, p) * (1 - smoothstep(0.84, 0.985, p));

    /* camera */
    camPos.getPoint(clamp(p, 0, 1), tmpA);
    camTgt.getPoint(clamp(p, 0, 1), tmpB);
    basePos.lerpVectors(introPos, tmpA, S.introW);
    baseTgt.lerpVectors(introTgt, tmpB, S.introW);

    mouseSmooth.lerp(mouseNdc, 1 - Math.pow(1 - 0.045, dt * 60));
    camera.position.copy(basePos);
    camera.lookAt(baseTgt);
    camera.updateMatrixWorld();
    const right = tmpA.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = tmpB.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position
      .addScaledVector(right, mouseSmooth.x * 0.9 + Math.sin(time * 0.5) * 0.05)
      .addScaledVector(up, mouseSmooth.y * 0.4 + Math.cos(time * 0.43) * 0.04);
    camera.lookAt(baseTgt);
    camera.updateMatrixWorld();

    // igloo sits right of the headline on wide screens, above it on portrait
    const wide = aspect > 1.15;
    const shiftX = wide ? 0.17 * (1 - smoothstep(0.02, 0.22, p)) + 0.04 * smoothstep(0.84, 0.98, p) : 0;
    const shiftY = wide ? 0 : 0.14 * (1 - smoothstep(0.02, 0.2, p));
    camera.setViewOffset(viewW, viewH, -shiftX * viewW, shiftY * viewH, viewW, viewH);

    /* cursor on a plane 19.25 units in front of the camera */
    camera.getWorldDirection(camDir);
    plane.setFromNormalAndCoplanarPoint(camDir.clone().negate(), tmpA.copy(camera.position).addScaledVector(camDir, 19.25));
    raycaster.setFromCamera(mouseNdc, camera);
    if (raycaster.ray.intersectPlane(plane, mouseTarget)) {
      mouseWorld.lerp(mouseTarget, 1 - Math.pow(1 - 0.05, dt * 60));
    }

    /* igloo pieces */
    const act = fit(p, 0, 0.5, 1, 0.35);
    burst *= Math.pow(0.12, dt);
    for (let i = 0; i < N; i++) {
      const a = pieces[i];
      const { c, r } = a;
      let l = 0.4;
      l *= Math.sin(-time * 2 + c.x) * 0.5 + 0.5;
      l *= Math.cos(-time) * 0.5 + 0.5;
      l *= mix(0.5, 2, r.z);
      l *= 0.5;
      l *= S.introDisp;
      const cc = Math.sin(time + r.x * 12.342) * r.y;
      const dist = Math.hypot(c.x - mouseWorld.x, c.y - mouseWorld.y, c.z - mouseWorld.z);
      const h = fit(smoothstep(1, 3, dist), 0, 1, 0.5 + 0.3 * cc, 0);
      l = Math.max(l, h * act * S.introDisp);
      l = Math.max(l, burst * (0.35 + 0.55 * r.z));
      a.tb2 = lerpFPS(a.tb2, l, 0.05, dt);
      a.bounce = lerpFPS(a.bounce, a.tb2, 0.05, dt);
      l *= smoothstep(0.45, 0.7, c.y);
      l = Math.max(0, l);
      a.td2 = lerpFPS(a.td2, l, 0.06, dt);
      a.disp = lerpFPS(a.disp, a.td2, 0.06, dt);

      const u = smoothstep(-0.3, 1.0, c.y);
      const f = 0.55 + r.x * 1.65;
      a.sd1 = lerpFPS(a.sd1, ex * u * f * 1.15, 0.075, dt);
      a.sd2 = lerpFPS(a.sd2, a.sd1, 0.075, dt);
      const sd = a.sd2;

      const k = i * 12;
      const mul = a.disp + sd;
      const drift = 0.2 * sd;
      pieceData[k] = c.x + c.x * mul + Math.sin(time * 0.5 + r.z * 20) * drift;
      pieceData[k + 1] = c.y + c.y * mul + sd * (0.4 + r.y) * 1.7 + Math.sin(time * 0.7 + r.x * 20) * drift * 0.7;
      pieceData[k + 2] = c.z + c.z * mul + Math.cos(time * 0.4 + r.y * 20) * drift;
      pieceData[k + 3] = a.bounce;

      const A = sd * r.x * -1.5;
      const B = sd * r.y * -1.5;
      const C = sd * r.z * -1.5;
      quat.identity();
      quat.multiply(tmpQ.setFromAxisAngle(AY, Math.cos(a.disp * 2 + r.z * 30) * a.disp * 0.5 + A + sd * time * 0.08 * (r.z - 0.5)));
      quat.multiply(tmpQ.setFromAxisAngle(AZ, Math.cos(a.disp * 2 + r.x * 30) * a.disp * 0.5 + B));
      quat.multiply(tmpQ.setFromAxisAngle(AX, Math.cos(a.disp * 2 + r.y * 30) * a.disp * 0.5 + C));
      pieceData[k + 4] = quat.x;
      pieceData[k + 5] = quat.y;
      pieceData[k + 6] = quat.z;
      pieceData[k + 7] = quat.w;

      pieceData[k + 8] = a.disp;
      pieceData[k + 9] = sd;
    }
    pieceTex.needsUpdate = true;

    /* uniforms */
    iglooMat.uniforms.uTime.value = time;
    iglooMat.uniforms.uIntroMaterialize.value = S.iglooMat;
    iglooMat.uniforms.uBurst.value = burst * 0.8;

    for (const m of [groundMat, mountainMat]) {
      m.uniforms.uTime.value = time;
      m.uniforms.uMouse.value.copy(mouseWorld);
      m.uniforms.uProgress2.value = S.terrainProg2;
    }
    groundMat.uniforms.uProgress.value = S.terrainProg;
    groundMat.uniforms.uAlpha.value = S.groundAlpha;
    groundMat.uniforms.uGlow.value = 1 + burst * 2;
    mountainMat.uniforms.uProgress.value = S.terrainProg;
    mountainMat.uniforms.uAlpha.value = S.mountainAlpha;

    skyMat.uniforms.uProgress.value = S.skyProg;
    skyMat.uniforms.uTime.value = time;

    outlineMat.uniforms.uAlpha.value = S.outlineAlpha;
    outlineMat.uniforms.uIntro.value = S.outlineIntro;
    outlineMat.uniforms.uGhost.value = ex * smoothstep(0.5, 1, S.introW);
    outlineMat.uniforms.uTime.value = time;
    outline.visible = S.outlineAlpha > 0.001 || ex > 0.02;

    cageMat.uniforms.uProgress.value = S.cageProg;
    cageMat.uniforms.uAlpha.value = S.cageAlpha;
    cage.visible = S.cageAlpha > 0.002;

    digitMat.uniforms.uProgress.value = S.digitsProg;
    digitMat.uniforms.uAlpha.value = S.digitsAlpha;
    digits.visible = S.digitsAlpha > 0.002 && S.digitsProg < 1;

    snowMat.uniforms.uTime.value = time;
    snowMat.uniforms.uAlpha.value = S.snowAlpha;

    flash *= Math.pow(0.02, dt);
    bloom.strength = 0.3 * S.bloom + burst * 0.3;
    gu.uTime.value = time;
    gu.uGrade.value = S.grade;
    gu.uFlash.value = flash * 0.06;
  };

  let raf = 0;
  let last = performance.now();
  let running = true;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!running) return;
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    composer.render(dt);
  };

  // warm up shaders so the intro never hitches
  igloo.visible = true;
  update(0.016);
  opts.onProgress?.(0.85);
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    /* compile happens lazily on first render */
  }
  igloo.visible = false;
  update(0);
  composer.render(0);
  opts.onProgress?.(1);

  const onVis = () => {
    running = !document.hidden;
    last = performance.now();
  };
  document.addEventListener("visibilitychange", onVis);
  raf = requestAnimationFrame(frame);

  void COMMON;

  return {
    play() {
      tl.play(0);
    },
    setScroll(p: number) {
      scrollTarget = clamp(p, 0, 1);
    },
    burst() {
      burst = 1;
      flash = 1;
    },
    dispose() {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      ro.disconnect();
      tl.kill();
      composer.dispose();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    },
  };
}

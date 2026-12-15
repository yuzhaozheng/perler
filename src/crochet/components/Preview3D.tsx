import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildPartGeometry, stitchId, type GeoPoint } from '../engine/geometry3d';
import { computePlacements, type Attach } from '../engine/attach';
import { useCrochet, VIEW_PRESETS, getPartAnalysis } from '../store/crochet';
import type { ParsedPart } from '../engine/parser';

interface Props {
  /** 当前部件解析结果（随文本实时变化） */
  parsed: ParsedPart;
  partIndex: number;
  practice: boolean;
  onPickStitch?: (round: number, index: number) => void;
  zoomSignal?: number;
  /** 每当需要重新取景时 +1（切换部件、加载新作品、图文变化） */
  frameSignal?: number;
}

interface SceneHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  assembly: THREE.Group;
  pickables: THREE.Mesh[];
  highlightGroup: THREE.Group;
  center: THREE.Vector3;
  radius: number;
  /** 当前部件是片钩平面作品（默认视角要俯视一点才看得清图案） */
  flat: boolean;
}

function makeTubeGeometry(points: GeoPoint[], radius: number): THREE.TubeGeometry | null {
  if (points.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
    false,
    'catmullrom',
    0.35,
  );
  try {
    return new THREE.TubeGeometry(curve, 10, radius, 6, false);
  } catch {
    return null;
  }
}

function disposeAssembly(group: THREE.Group) {
  const mats = new Set<THREE.Material>();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      mats.add(o.material as THREE.Material);
    }
  });
  mats.forEach((m) => m.dispose());
  group.clear();
}

interface PartInput {
  id: string;
  name?: string;
  parsed: ParsedPart;
}

/** 所有部件按 attach 自动缝合摆位，逐个生成 3D 物体 */
function buildAssembly(parts: PartInput[], attaches: Attach[] | undefined, activeIndex: number) {
  const group = new THREE.Group();
  const pickables: THREE.Mesh[] = [];
  const placements = computePlacements(parts, attaches);
  // 非当前部件不透明（避免帽子/外套透出里面的脑袋），只稍微提亮一点点做区分
  const dim = (hex: string, k = 0.14) => new THREE.Color(hex).lerp(new THREE.Color('#fff8ee'), k);
  parts.forEach((p, pi) => {
    const placement = placements.get(p.id);
    const offset = placement?.offset ?? { x: 0, y: 0, z: 0 };
    const isActive = pi === activeIndex;
    const geo = buildPartGeometry(p.parsed, { offset, scale: 1 });

    // 内芯圆柱（逐圈）
    const coreMats = new Map<string, THREE.MeshStandardMaterial>();
    for (const ring of geo.core) {
      const cylGeo = new THREE.CylinderGeometry(ring.rTop, ring.rBottom, ring.h, 28, 1, true);
      let mat = coreMats.get(ring.color);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: (isActive ? new THREE.Color(ring.color) : dim(ring.color, 0.1)).multiplyScalar(0.84),
          roughness: 0.94,
          metalness: 0,
        });
        coreMats.set(ring.color, mat);
      }
      const mesh = new THREE.Mesh(cylGeo, mat);
      mesh.position.set(offset.x, ring.y, offset.z);
      group.add(mesh);
    }
    // 顶部/底部封口圆帽
    for (const cap of geo.caps) {
      const sphereGeo = new THREE.SphereGeometry(cap.r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color: (isActive ? new THREE.Color(cap.color) : dim(cap.color, 0.1)).multiplyScalar(0.9),
        roughness: 0.9,
        metalness: 0,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.scale.y = cap.squash * (cap.up ? 1 : -1);
      mesh.position.set(offset.x, cap.y, offset.z);
      group.add(mesh);
    }
    // 片钩底板（同色段拼色）
    const slabMats = new Map<string, THREE.MeshStandardMaterial>();
    for (const slab of geo.slabs) {
      const boxGeo = new THREE.BoxGeometry(slab.w, slab.h, slab.d);
      let mat = slabMats.get(slab.color);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: (isActive ? new THREE.Color(slab.color) : dim(slab.color, 0.1)).multiplyScalar(0.86),
          roughness: 0.94,
          metalness: 0,
        });
        slabMats.set(slab.color, mat);
      }
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.position.set(slab.x, slab.y, slab.z);
      group.add(mesh);
    }
    // 线圈
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    for (const tube of geo.tubes) {
      const g = makeTubeGeometry(tube.points, tube.radius);
      if (!g) continue;
      let mat = matCache.get(tube.color);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: isActive ? new THREE.Color(tube.color) : dim(tube.color, 0.16),
          roughness: 0.6,
          metalness: 0.03,
        });
        matCache.set(tube.color, mat);
      }
      const mesh = new THREE.Mesh(g, mat);
      mesh.userData = {
        partIndex: pi,
        round: tube.round,
        index: tube.index,
        id: stitchId(tube.round, tube.index),
        key: tube.key,
        baseMaterial: mat,
      };
      group.add(mesh);
      if (isActive) pickables.push(mesh);
    }
  });
  return { group, pickables, placements };
}

export default function Preview3D({ parsed, partIndex, practice, onPickStitch, zoomSignal = 0, frameSignal = 0 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const parsedRef = useRef(parsed);
  parsedRef.current = parsed;
  const onPickRef = useRef(onPickStitch);
  onPickRef.current = onPickStitch;
  const presetRef = useRef(useCrochet.getState().viewPreset);
  const frameSignalRef = useRef(frameSignal);
  frameSignalRef.current = frameSignal;
  const frameKeyRef = useRef('');
  const lastAutoFrame = useRef(0);

  // 初始化场景（只执行一次）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f3eee3');

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 500);
    camera.position.set(0, 2.5, 12);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 400, container.clientHeight || 400);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    // 灯光：暖主光 + 冷补光 + 环境，毛线哑光质感
    scene.add(new THREE.HemisphereLight('#fff8ec', '#bca88a', 1.15));
    const key = new THREE.DirectionalLight('#fff4e0', 1.7);
    key.position.set(5, 8, 7);
    scene.add(key);
    const fill = new THREE.DirectionalLight('#d9e6ff', 0.55);
    fill.position.set(-7, 2, -6);
    scene.add(fill);
    const rim = new THREE.DirectionalLight('#ffe0b0', 0.5);
    rim.position.set(0, -5, 6);
    scene.add(rim);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 160;

    const assembly = new THREE.Group();
    scene.add(assembly);
    const highlightGroup = new THREE.Group();
    scene.add(highlightGroup);

    const handle: SceneHandle = {
      renderer,
      scene,
      camera,
      controls,
      assembly,
      pickables: [],
      highlightGroup,
      center: new THREE.Vector3(),
      radius: 3,
      flat: false,
    };
    handleRef.current = handle;

    let raf = 0;
    const tick = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 400;
      const h = container.clientHeight || 400;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(container);

    // 点击拾取
    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(handleRef.current?.pickables ?? [], false);
      if (hits.length) {
        const ud = hits[0].object.userData as { round?: number; index?: number };
        if (typeof ud.round === 'number' && typeof ud.index === 'number') onPickRef.current?.(ud.round, ud.index);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      disposeAssembly(assembly);
      disposeAssembly(highlightGroup);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) container.removeChild(renderer.domElement);
      handleRef.current = null;
    };
  }, []);

  const rebuild = () => {
    const h = handleRef.current;
    if (!h) return;
    const state = useCrochet.getState();
    const parts: PartInput[] = state.doc.parts.map((p, i) => ({
      id: p.id,
      name: p.name,
      parsed: i === state.partIndex ? parsedRef.current : getPartAnalysis(state.doc, i).parsed,
    }));
    disposeAssembly(h.assembly);
    const built = buildAssembly(parts, state.doc.attaches, state.partIndex);
    h.assembly.add(built.group);
    h.pickables = built.pickables;
    const activeRounds = parsedRef.current.rounds;
    h.flat = activeRounds.length > 0 && activeRounds.filter((r) => r.flat).length >= activeRounds.length / 2;

    // 取景：以所有部件包围盒为准
    const box = new THREE.Box3().setFromObject(h.assembly);
    if (!box.isEmpty()) {
      box.getCenter(h.center);
      const size = box.getSize(new THREE.Vector3());
      h.radius = Math.max(1, Math.max(size.x, size.y, size.z) / 2);
    } else {
      h.center.set(0, 0, 0);
      h.radius = 3;
    }
    const key = `${state.doc.title}|${state.doc.parts.length}|${frameSignalRef.current}`;
    if (frameKeyRef.current !== key) {
      frameKeyRef.current = key;
      frameView(h, presetRef.current);
    }
    rebuildHighlight(h, parsedRef.current, state.round, state.selected, state.partIndex);
  };
  const rebuildRef = useRef(rebuild);
  rebuildRef.current = rebuild;
  const highlightTick = useCrochet((s) => s.highlightTick);
  const attaches = useCrochet((s) => s.doc.attaches);
  useEffect(() => {
    const t = window.setTimeout(() => {
      rebuildRef.current();
      const now = Date.now();
      if (now - lastAutoFrame.current > 1200) {
        lastAutoFrame.current = now;
        const h = handleRef.current;
        if (h) frameView(h, presetRef.current);
      }
    }, 180);
    return () => window.clearTimeout(t);
  }, [parsed, partIndex, frameSignal, highlightTick, attaches]);

  // 视角预设切换
  const viewTick = useCrochet((s) => s.viewTick);
  const viewPreset = useCrochet((s) => s.viewPreset);
  useEffect(() => {
    presetRef.current = viewPreset;
    const h = handleRef.current;
    if (!h) return;
    frameView(h, viewPreset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewTick]);

  // 缩放信号
  useEffect(() => {
    const h = handleRef.current;
    if (!h || !zoomSignal) return;
    const dir = h.camera.position.clone().sub(h.controls.target);
    dir.multiplyScalar(zoomSignal > 0 ? 0.82 : 1.22);
    h.camera.position.copy(h.controls.target).add(dir);
    h.controls.update();
  }, [zoomSignal]);

  // 选中针高亮
  const selected = useCrochet((s) => s.selected);
  const round = useCrochet((s) => s.round);
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;
    rebuildHighlight(h, parsedRef.current, round, selected, partIndex);
  }, [selected, round, practice, parsed, partIndex]);

  return <div ref={containerRef} className="cr-3d-canvas" aria-label="钩织品 3D 预览" />;
}

function rebuildHighlight(h: SceneHandle, parsed: ParsedPart, round: number, selected: number | null, partIndex: number) {
  disposeAssembly(h.highlightGroup);
  for (const m of h.pickables) {
    const base = (m.userData as { baseMaterial?: THREE.Material }).baseMaterial;
    if (base) {
      if (m.material !== base) {
        (m.material as THREE.Material).dispose();
        m.material = base;
      }
    }
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.emissive.set('#000000');
    mat.emissiveIntensity = 0;
  }
  if (selected === null) return;
  const id = stitchId(round, selected);
  for (const m of h.pickables) {
    if ((m.userData as { id: string }).id === id) {
      // 材质按颜色共享：给选中的针单独克隆一份并改成高亮橙，确保一眼能看到
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.color.set('#ff7a1a');
      mat.emissive.set('#c2410c');
      mat.emissiveIntensity = 0.55;
      mat.roughness = 0.5;
      m.material = mat;
    }
  }
  // 入针孔（绿）与落点（橙）标记
  const state = useCrochet.getState();
  const parts: PartInput[] = state.doc.parts.map((p, i) => ({
    id: p.id,
    parsed: i === state.partIndex ? parsed : getPartAnalysis(state.doc, i).parsed,
  }));
  const placements = computePlacements(parts, state.doc.attaches);
  const offset = placements.get(parts[partIndex]?.id)?.offset ?? { x: 0, y: 0, z: 0 };
  const geo = buildPartGeometry(parsed, { offset, scale: 1 });
  const hole = geo.holes.get(id);
  const top = geo.tops.get(id);
  if (hole) {
    const sph = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#2fa36b', emissive: '#2fa36b', emissiveIntensity: 0.7, roughness: 0.4 }),
    );
    sph.position.set(hole.x, hole.y, hole.z);
    h.highlightGroup.add(sph);
    if (top) {
      const pts = [new THREE.Vector3(hole.x, hole.y, hole.z), new THREE.Vector3(top.x, top.y, top.z)];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#e0632f' }));
      h.highlightGroup.add(line);
    }
  }
  if (top) {
    const sph = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#e0632f', emissive: '#e0632f', emissiveIntensity: 0.7, roughness: 0.4 }),
    );
    sph.position.set(top.x, top.y, top.z);
    h.highlightGroup.add(sph);
  }
}

function frameView(h: SceneHandle, presetId: string) {
  const preset = VIEW_PRESETS.find((p) => p.id === presetId) ?? VIEW_PRESETS[1];
  const az = (preset.az * Math.PI) / 180;
  // 平面片钩作品：侧面/正面预设也抬高到俯视角度，不然图案只剩一条细线
  const elDeg = h.flat && preset.el > -30 && preset.el < 55 ? 62 : preset.el;
  const el = (elDeg * Math.PI) / 180;
  const vfov = (h.camera.fov * Math.PI) / 180;
  const aspect = Math.max(0.5, h.camera.aspect || 1);
  const dist = (h.radius / Math.tan(vfov / 2)) * (aspect < 1 ? 1 / aspect : 1) * 1.15 + 0.8;
  h.camera.position.set(
    h.center.x + dist * Math.cos(el) * Math.sin(az),
    h.center.y + dist * Math.sin(el),
    h.center.z + dist * Math.cos(el) * Math.cos(az),
  );
  h.controls.target.copy(h.center);
  h.controls.update();
}

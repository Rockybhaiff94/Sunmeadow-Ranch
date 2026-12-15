import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { WORLD_CATALOG, WORLD_CATALOG_IDS } from '../game/catalog';
import { buildItemMesh, ITEMS } from '../game/items';
import { createMaterialLibrary } from '../game/materials';
import type { ModelQuality } from '../game/settings';

interface ModelViewerModalProps {
  open: boolean;
  modelQuality: ModelQuality;
  onChangeModelQuality: (q: ModelQuality) => void;
  onClose: () => void;
}

interface ViewerItemEntry {
  id: string;
  name: string;
  category: string;
  kind: 'catalog' | 'tool';
}

const TOOL_VIEWER_IDS = ['shovel', 'axe', 'steel_axe', 'chainsaw', 'pickaxe', 'hoe', 'watering_can', 'shears'] as const;

export function ModelViewerModal({
  open,
  modelQuality,
  onChangeModelQuality,
  onClose,
}: ModelViewerModalProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>('small_tractor');
  const [autoSpin, setAutoSpin] = useState(true);
  const [stats, setStats] = useState({ meshes: 0, triangles: 0 });

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const orbitRef = useRef({ yaw: 0.65, pitch: 0.34, dist: 7, dragging: false, lastX: 0, lastY: 0 });
  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;

  const entries = useMemo<ViewerItemEntry[]>(() => {
    const list: ViewerItemEntry[] = [];
    for (const tid of TOOL_VIEWER_IDS) {
      const def = ITEMS[tid];
      if (def) {
        list.push({ id: `tool:${tid}`, name: def.name, category: 'tool', kind: 'tool' });
      }
    }
    for (const id of WORLD_CATALOG_IDS) {
      const entry = WORLD_CATALOG[id];
      if (entry) {
        list.push({ id, name: entry.displayName, category: entry.category, kind: 'catalog' });
      }
    }
    return list;
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['all']);
    for (const e of entries) set.add(e.category);
    return Array.from(set);
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, categoryFilter, search]);

  useEffect(() => {
    if (!open || !canvasHostRef.current) return;
    const host = canvasHostRef.current;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || 640, host.clientHeight || 420);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xebe2cc);

    const camera = new THREE.PerspectiveCamera(
      42,
      (host.clientWidth || 640) / Math.max(1, host.clientHeight || 420),
      0.1,
      200
    );

    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x8d897a, 1.15);
    const key = new THREE.DirectionalLight(0xfff1d6, 1.35);
    key.position.set(7, 11, 8);
    const rim = new THREE.DirectionalLight(0xa9c8f0, 0.55);
    rim.position.set(-8, 6, -6);
    scene.add(hemi, key, rim);

    // Subtle circular turntable plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.5, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: 0xd6c7a7, roughness: 0.9 })
    );
    plinth.position.y = -0.12;
    scene.add(plinth);

    const mats = createMaterialLibrary(4);
    const pivot = new THREE.Group();
    scene.add(pivot);

    // Build selected model
    let model: THREE.Group;
    if (selectedId.startsWith('tool:')) {
      const itemId = selectedId.slice(5) as keyof typeof ITEMS;
      model = buildItemMesh(itemId, mats);
      model.scale.setScalar(2.6);
    } else {
      const cat = WORLD_CATALOG[selectedId];
      model = cat ? cat.build(mats) : new THREE.Group();
    }
    pivot.add(model);

    // Auto-frame bounding box nicely onto plinth
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;

    const maxDim = Math.max(0.8, size.x, size.y, size.z);
    const targetY = size.y * 0.48;
    orbitRef.current.dist = Math.max(2.6, Math.min(24, maxDim * 2.15));
    plinth.scale.setScalar(Math.max(0.55, Math.min(2.6, maxDim * 0.34)));

    // Compute live mesh & triangle counts
    let meshCount = 0;
    let triCount = 0;
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.userData?.isStorybookOutline) return;
        meshCount++;
        const geo = m.geometry;
        if (geo.index) {
          triCount += Math.round(geo.index.count / 3);
        } else if (geo.attributes.position) {
          triCount += Math.round(geo.attributes.position.count / 3);
        }
      }
    });
    setStats({ meshes: meshCount, triangles: triCount });

    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.yaw -= dx * 0.0085;
      orbitRef.current.pitch = Math.max(0.08, Math.min(1.28, orbitRef.current.pitch + dy * 0.0065));
    };
    const onPointerUp = () => {
      orbitRef.current.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbitRef.current.dist = Math.max(1.8, Math.min(34, orbitRef.current.dist * (1 + Math.sign(e.deltaY) * 0.1)));
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    let lastTs = performance.now();
    const renderLoop = (ts: number) => {
      rafId = requestAnimationFrame(renderLoop);
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      if (autoSpinRef.current && !orbitRef.current.dragging) {
        orbitRef.current.yaw += dt * 0.55;
      }

      const o = orbitRef.current;
      const horiz = Math.cos(o.pitch) * o.dist;
      camera.position.set(
        Math.sin(o.yaw) * horiz,
        targetY + Math.sin(o.pitch) * o.dist,
        Math.cos(o.yaw) * horiz
      );
      camera.lookAt(0, targetY, 0);

      const w = host.clientWidth || 640;
      const h = host.clientHeight || 420;
      if (dom.width !== Math.round(w * renderer.getPixelRatio()) || dom.height !== Math.round(h * renderer.getPixelRatio())) {
        renderer.setSize(w, h);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      for (const d of mats.disposables) d.dispose();
      mats.geo.dispose();
      renderer.dispose();
    };
  }, [open, selectedId, modelQuality]);

  if (!open) return null;

  const activeEntry = entries.find((e) => e.id === selectedId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="storybook-panel flex h-[86vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-[#8c6438] bg-[#f8f0dc] text-[#3c2a19] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d4be94] bg-[#efe1be] px-5 py-3.5">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#3f2915]">Ranch 3D Model Viewer</h2>
            <p className="text-xs font-semibold text-[#6e5134]">
              Drag to orbit 360° &nbsp;•&nbsp; Scroll to zoom &nbsp;•&nbsp; Inspect every building, vehicle, animal, tree, and tool
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#6e5134]">Model Quality:</span>
            {(['low', 'medium', 'high'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeModelQuality(q)}
                className={`rounded-md border px-2.5 py-1 text-xs font-extrabold capitalize ${
                  modelQuality === q
                    ? 'border-[#5a3b18] bg-[#6e4b23] text-white'
                    : 'border-[#b89b6e] bg-[#fdf6e7] text-[#4e3418] hover:bg-[#f2e2be]'
                }`}
              >
                {q}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="ml-2 rounded-lg border border-[#8c6438] bg-[#fdf6e7] px-3 py-1.5 text-xs font-extrabold text-[#4a3118] hover:bg-[#f2e2be]"
            >
              Close (F6)
            </button>
          </div>
        </div>

        {/* Main split */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[290px_1fr]">
          {/* Catalog List */}
          <div className="flex min-h-0 flex-col border-r border-[#d4be94] bg-[#f4e8cd] p-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search models..."
              className="mb-2 w-full rounded-lg border border-[#c5a87a] bg-[#fdf8eb] px-3 py-1.5 text-xs font-semibold text-[#3c2a19] outline-none focus:border-[#7c5328]"
            />
            <div className="mb-2 flex flex-wrap gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold capitalize ${
                    categoryFilter === cat
                      ? 'bg-[#6e4b23] text-white'
                      : 'bg-[#e7d6b1] text-[#53381b] hover:bg-[#ddc697]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-bold transition ${
                    selectedId === item.id
                      ? 'bg-[#6e4b23] text-white shadow'
                      : 'bg-[#fbf4e3] text-[#452e17] hover:bg-[#f0e0bc]'
                  }`}
                >
                  <span className="truncate">{item.name}</span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase ${
                      selectedId === item.id ? 'bg-white/20 text-white' : 'bg-[#e7d8b6] text-[#6d4f2b]'
                    }`}
                  >
                    {item.category}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 3D Interactive Stage */}
          <div className="relative flex min-h-0 flex-col bg-[#ebe2cc]">
            <div ref={canvasHostRef} className="min-h-0 flex-1 cursor-grab active:cursor-grabbing" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d4be94] bg-[#efe1be] px-5 py-2.5 text-xs font-bold text-[#4a3118]">
              <div>
                <span className="font-serif text-base font-bold text-[#3a2410]">
                  {activeEntry?.name ?? selectedId}
                </span>
                <span className="ml-2 uppercase text-[#7b5832]">({activeEntry?.category ?? 'model'})</span>
              </div>
              <div className="flex items-center gap-4">
                <span>Meshes: {stats.meshes}</span>
                <span>Triangles: {stats.triangles.toLocaleString()}</span>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoSpin}
                    onChange={(e) => setAutoSpin(e.target.checked)}
                    className="accent-[#6e4b23]"
                  />
                  Auto-Spin
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

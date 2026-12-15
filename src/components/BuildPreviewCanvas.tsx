import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { BUILD_CATALOG } from '../game/buildCatalog';
import { createMaterialLibrary } from '../game/materials';

interface BuildPreviewCanvasProps {
  buildId: string;
}

function isSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Dedicated second Three.js <canvas> displaying a slowly rotating 3D model
 * preview of the currently selected building in the Build Menu.
 */
export const BuildPreviewCanvas: React.FC<BuildPreviewCanvasProps> = ({ buildId }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const def = BUILD_CATALOG[buildId];
    if (!def) return;

    const software = isSoftwareWebGL();
    const width = host.clientWidth || 180;
    const height = host.clientHeight || 130;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !software,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(software || inActivity() ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.dataset.testid = 'build-preview-canvas';

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);

    const hemi = new THREE.HemisphereLight(0xcceeff, 0x6f8c54, 0.95);
    const key = new THREE.DirectionalLight(0xfff4d8, 1.35);
    key.position.set(8, 13, 9);
    const rim = new THREE.DirectionalLight(0x9bd4ff, 0.45);
    rim.position.set(-7, 6, -8);
    scene.add(hemi, key, rim);

    const mats = createMaterialLibrary(1);

    // Pedestal disc under model
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.08, 0.12, 24),
      mats.getFlatMaterial(0x5f8c46, 0.92)
    );
    pedestal.position.y = -0.06;
    scene.add(pedestal);

    const turntable = new THREE.Group();
    const model = def.build(mats);
    turntable.add(model);
    scene.add(turntable);

    // Auto-frame camera cleanly around the model's exact bounding box
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const radius = Math.max(1.15, Math.hypot(size.x, size.y, size.z) * 0.56);
    pedestal.scale.set(radius * 0.92, 1, radius * 0.92);
    pedestal.position.y = box.min.y - 0.06;

    const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.46));
    camera.position.set(center.x + dist * 0.68, center.y + dist * 0.55, center.z + dist * 0.78);
    camera.lookAt(center.x, center.y + size.y * 0.04, center.z);

    let disposed = false;
    let frameHandle = 0;
    let lastMs = performance.now();

    const renderOnce = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.004, (now - lastMs) / 1000));
      lastMs = now;
      turntable.rotation.y += dt * 0.55;
      renderer.render(scene, camera);

      if (software) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              frameHandle = window.setTimeout(poll, 8);
            } else {
              if (sync) gl.deleteSync(sync);
              frameHandle = window.setTimeout(renderOnce, 85);
            }
          };
          frameHandle = window.setTimeout(poll, 8);
        } else {
          frameHandle = window.setTimeout(renderOnce, 85);
        }
      } else {
        frameHandle = inActivity() ? window.setTimeout(renderOnce, 40) : requestAnimationFrame(renderOnce);
      }
    };

    const resize = new ResizeObserver(() => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight, false);
    });
    resize.observe(host);
    renderOnce();

    return () => {
      disposed = true;
      resize.disconnect();
      cancelAnimationFrame(frameHandle);
      clearTimeout(frameHandle);
      pedestal.geometry.dispose();
      mats.geo.dispose();
      for (const d of mats.disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [buildId]);

  return (
    <div
      ref={mountRef}
      className="w-full h-[112px] rounded-xl border border-[#e6c484]/35 bg-[radial-gradient(circle_at_50%_35%,#4a3522_0%,#25180f_100%)] overflow-hidden shrink-0"
    />
  );
};
import {inActivity} from '../activity';

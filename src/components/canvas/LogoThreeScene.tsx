/**
 * LogoThreeScene — Organic Varying-Thickness Vertical Line Engraving ASCII Logo.
 * 
 * Features:
 *  - Thicker vertical lines with organic, non-uniform thickness variation across the logo
 *  - Zero idle animation — static, crisp, elegant in normal state
 *  - Interactive Hover Reaction: Nearby vertical lines shift dynamically UP and DOWN in opposing directions
 *  - Warm gold (#d5b27e), bronze (#a88d5e), and champagne (#f0eee9) theme
 *  - 100% transparent WebGL canvas with auto-fit camera
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ASCII_POINTS, AsciiPoint } from '../../data/asciiLogoData';

// ── Configuration Constants ───────────────────────────────────────────────────
const HOVER_RADIUS = 12.0;   // Mouse influence radius
const HOVER_Y_SHIFT = 3.2;   // Max vertical up/down displacement distance on hover

/** Canvas texture generator for organic vertical lines */
function createOrganicLineTexture(glowColor: string, lineColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 64, 256);

  // Soft ambient radial glow
  const grad = ctx.createRadialGradient(32, 128, 0, 32, 128, 75);
  grad.addColorStop(0, glowColor);
  grad.addColorStop(0.55, 'rgba(213, 178, 126, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  // Draw solid vertical line capsule with thicker width (lineWidth = 26px)
  ctx.fillStyle = lineColor;
  ctx.shadowColor = '#d5b27e';
  ctx.shadowBlur = 3;

  const lineWidth = 26;
  const lineX = (64 - lineWidth) / 2;
  const lineY = 12;
  const lineH = 232;
  const radius = lineWidth / 2;

  ctx.beginPath();
  ctx.moveTo(lineX + radius, lineY);
  ctx.lineTo(lineX + lineWidth - radius, lineY);
  ctx.quadraticCurveTo(lineX + lineWidth, lineY, lineX + lineWidth, lineY + radius);
  ctx.lineTo(lineX + lineWidth, lineY + lineH - radius);
  ctx.quadraticCurveTo(lineX + lineWidth, lineY + lineH, lineX + lineWidth - radius, lineY + lineH);
  ctx.lineTo(lineX + radius, lineY + lineH);
  ctx.quadraticCurveTo(lineX, lineY + lineH, lineX, lineY + lineH - radius);
  ctx.lineTo(lineX, lineY + radius);
  ctx.quadraticCurveTo(lineX, lineY, lineX + radius, lineY);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

export function LogoThreeScene() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let destroyed = false;
    let cleanupFn: (() => void) | null = null;

    const timer = window.requestAnimationFrame(() => {
      if (destroyed || !container) return;

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // ── 1. Setup Scene & Renderer ─────────────────────────────────────────────
      const scene = new THREE.Scene();

    let w = container.clientWidth || 600;
    let h = container.clientHeight || 500;

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 1000);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: 'low-power',
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.setClearColor(0x000000, 0); // 100% transparent canvas
    container.appendChild(renderer.domElement);

    // ── 2. All 816 Points & Bounding Box Calculation ─────────────────────────
    const points: AsciiPoint[] = ASCII_POINTS;

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    points.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    });

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const logoW = maxX - minX; // ~33.6 units
    const logoH = maxY - minY; // ~44.0 units

    const updateCameraFit = () => {
      const aspect = w / h;
      camera.aspect = aspect;

      const fovRad = (camera.fov * Math.PI) / 180;
      // Add tight headroom for hover displacement (+1.4 units) so logo stays large and bold
      const fitZHeight = ((logoH + 2.8) / 2) / Math.tan(fovRad / 2);
      const fitZWidth  = ((logoW + 2.0) / 2) / Math.tan(fovRad / 2) / aspect;

      // Fit camera Z with balanced multiplier to maximize size without clipping top/bottom tips
      const targetZ = Math.max(fitZHeight, fitZWidth) * 1.02;
      camera.position.set(0, 0, Math.max(63, targetZ));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };

    updateCameraFit();

    // ── 3. Thicker & Organic Line Palette ────────────────────────────────────
    const lineGroupMap: Record<number, { glow: string; color: string; scaleY: number; scaleX: number }> = {
      0: { glow: 'rgba(213, 178, 126, 0.10)', color: '#666054', scaleY: 0.70, scaleX: 0.65 }, // Muted edges
      1: { glow: 'rgba(232, 193, 140, 0.25)', color: '#a6967d', scaleY: 1.15, scaleX: 0.85 }, // Midtones
      2: { glow: 'rgba(213, 178, 126, 0.50)', color: '#d5b27e', scaleY: 1.75, scaleX: 1.05 }, // Signature gold
      3: { glow: 'rgba(255, 245, 230, 0.80)', color: '#f0eee9', scaleY: 2.25, scaleX: 1.25 }, // Highlights
    };

    const groupTextures: Record<number, THREE.CanvasTexture> = {
      0: createOrganicLineTexture(lineGroupMap[0].glow, lineGroupMap[0].color),
      1: createOrganicLineTexture(lineGroupMap[1].glow, lineGroupMap[1].color),
      2: createOrganicLineTexture(lineGroupMap[2].glow, lineGroupMap[2].color),
      3: createOrganicLineTexture(lineGroupMap[3].glow, lineGroupMap[3].color),
    };

    // ── 4. Group & Instanced Line Meshes with Organic Thickness ──────────────
    const logoGroup = new THREE.Group();
    scene.add(logoGroup);

    // Quad geometry with thicker width (0.54)
    const lineQuadGeo = new THREE.PlaneGeometry(0.54, 1.45);

    const groupedPoints: Record<number, { point: AsciiPoint; idx: number }[]> = {
      0: [], 1: [], 2: [], 3: [],
    };

    points.forEach((p, idx) => {
      const g = p.group in groupedPoints ? p.group : 2;
      groupedPoints[g].push({ point: p, idx });
    });

    const instancedMeshes: {
      mesh: THREE.InstancedMesh;
      items: {
        point: AsciiPoint;
        origX: number;
        origY: number;
        baseScaleX: number;
        baseScaleY: number;
        introDelay: number;
        startShiftY: number;
        currentShiftY: number;
        currentScaleX: number;
        currentScaleY: number;
        upDownDirection: number; // 1 for UP, -1 for DOWN
      }[];
    }[] = [];

    const dummy = new THREE.Object3D();

    [0, 1, 2, 3].forEach((gKey) => {
      const items = groupedPoints[gKey];
      if (!items || items.length === 0) return;

      const groupConfig = lineGroupMap[gKey];

      const mat = new THREE.MeshBasicMaterial({
        map: groupTextures[gKey],
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
      });

      const mesh = new THREE.InstancedMesh(lineQuadGeo, mat, items.length);

      const meshItems = items.map(({ point }, i) => {
        const ox = point.x - centerX;
        const oy = point.y - centerY;

        dummy.position.set(ox, oy, 0);
        dummy.rotation.set(0, 0, 0);

        // Organic non-uniform thickness variation per line column
        const noise = Math.sin(point.x * 14.2 + point.y * 8.7);
        const organicWidthMult = 0.80 + (noise * 0.5 + 0.5) * 0.45; // 0.80x to 1.25x thickness variation

        const sx = groupConfig.scaleX * organicWidthMult;
        const sy = groupConfig.scaleY * (0.85 + (point.z / 3) * 0.35);

        // Harmonic acoustic-to-architectural sweep across the monogram
        const nx = logoW > 0 ? (ox / (logoW / 2)) * 0.5 + 0.5 : 0.5;
        const ny = logoH > 0 ? (oy / (logoH / 2)) * 0.5 + 0.5 : 0.5;
        const grain = ((Math.sin(point.x * 19.7 + point.y * 31.3) * 0.5) + 0.5) * 0.08;
        const introDelay = Math.max(0, Math.min(0.34, nx * 0.22 + (1 - ny) * 0.05 + grain));

        // Direction for up/down shift on hover & entrance lock-in
        const upDownDirection = (i % 2 === 0 ? 1 : -1) * (0.8 + ((i * 7) % 5) * 0.2);
        const startShiftY = prefersReducedMotion
          ? 0
          : Math.sin(nx * Math.PI * 1.6) * 2.4 + upDownDirection * 1.9;
        const startScaleX = prefersReducedMotion ? sx : sx * 0.65;
        const startScaleY = prefersReducedMotion ? sy : sy * 0.24;

        dummy.position.set(ox, oy + startShiftY, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(startScaleX, startScaleY, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        return {
          point,
          origX: ox,
          origY: oy,
          baseScaleX: sx,
          baseScaleY: sy,
          introDelay,
          startShiftY,
          currentShiftY: startShiftY,
          currentScaleX: startScaleX,
          currentScaleY: startScaleY,
          upDownDirection,
        };
      });

      mesh.instanceMatrix.needsUpdate = true;
      logoGroup.add(mesh);
      instancedMeshes.push({ mesh, items: meshItems });
    });

    // ── 5. Mouse Interaction ──────────────────────────────────────────────────
    const mouse2D = new THREE.Vector3(9999, 9999, 0);
    const raycaster = new THREE.Raycaster();
    const mouseNdc = new THREE.Vector2(9999, 9999);
    const planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const intersect = new THREE.Vector3();
    let pointerDirty = false;
    let pointerActive = false;
    let animId = 0;
    let introStartMs: number | null = null;
    let introComplete = prefersReducedMotion;
    const INTRO_BAR_DURATION = 0.48;
    const INTRO_TOTAL_DURATION = 0.84;

    const startAnimation = () => {
      if (!animId && !document.hidden) {
        animId = requestAnimationFrame(animate);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      mouseNdc.x = (x / rect.width) * 2 - 1;
      mouseNdc.y = -(y / rect.height) * 2 + 1;
      pointerActive = true;
      pointerDirty = true;
      startAnimation();
    };

    const handleMouseLeave = () => {
      pointerActive = false;
      pointerDirty = false;
      mouse2D.set(9999, 9999, 0);
      startAnimation();
    };

    const handleTouchPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') handleMouseMove(event);
    };

    container.addEventListener('pointerdown', handleTouchPointerDown);

    const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (hoverQuery.matches) {
      container.addEventListener('mousemove', handleMouseMove, { passive: true });
      container.addEventListener('mouseleave', handleMouseLeave);
    }

    // ── 6. Resize & Visibility Listeners ─────────────────────────────────────
    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth;
      const nextH = container.clientHeight;
      if (!nextW || !nextH) return;
      w = nextW;
      h = nextH;
      renderer.setSize(w, h);
      updateCameraFit();
      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      if (document.hidden && animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      } else if (!document.hidden && !introComplete) {
        startAnimation();
      }
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(handleResize)
      : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // ── 7. Render Loop: Engraving Intro Assembly + Up/Down Displacement Hover ─
    function animate(now: number) {
      animId = 0;
      if (document.hidden) return;

      if (introStartMs === null) introStartMs = now;
      const introElapsed = prefersReducedMotion ? INTRO_TOTAL_DURATION : (now - introStartMs) / 1000;
      if (!introComplete && introElapsed >= INTRO_TOTAL_DURATION) {
        introComplete = true;
      }

      if (pointerDirty && pointerActive) {
        pointerDirty = false;
        raycaster.setFromCamera(mouseNdc, camera);
        if (raycaster.ray.intersectPlane(planeZ0, intersect)) {
          mouse2D.copy(intersect);
        }
      }

      let anyMoving = !introComplete;
      let anyMatrixChanged = false;

      instancedMeshes.forEach(({ mesh, items }) => {
        let needsUpdate = false;

        items.forEach((item, i) => {
          let targetShiftY = 0;
          let targetScaleX = item.baseScaleX;
          let targetScaleY = item.baseScaleY;

          if (!introComplete) {
            const raw = Math.max(0, Math.min(1, (introElapsed - item.introDelay) / INTRO_BAR_DURATION));
            const eased = 1 - Math.pow(1 - raw, 4);
            if (raw < 1) {
              targetShiftY = (1 - eased) * item.startShiftY;
              targetScaleX = item.baseScaleX * (0.65 + 0.35 * eased);
              targetScaleY = item.baseScaleY * (0.24 + 0.76 * eased);

              item.currentShiftY = targetShiftY;
              item.currentScaleX = targetScaleX;
              item.currentScaleY = targetScaleY;

              dummy.position.set(item.origX, item.origY + item.currentShiftY, 0);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(item.currentScaleX, item.currentScaleY, 1);
              dummy.updateMatrix();
              mesh.setMatrixAt(i, dummy.matrix);
              needsUpdate = true;
              anyMatrixChanged = true;
              anyMoving = true;
              return;
            }
          }

          const dx = item.origX - mouse2D.x;
          const dy = item.origY - mouse2D.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < HOVER_RADIUS) {
            const factor = Math.pow(1 - dist / HOVER_RADIUS, 2);

            // Natural edge dampening: if a line is already near the extreme top, dampen upward shift, and vice-versa
            const halfH = logoH / 2;
            let dir = item.upDownDirection;
            if (item.origY > halfH * 0.72 && dir > 0) {
              dir *= Math.max(0, 1 - (item.origY - halfH * 0.72) / (halfH * 0.28));
            } else if (item.origY < -halfH * 0.72 && dir < 0) {
              dir *= Math.max(0, 1 - (-item.origY - halfH * 0.72) / (halfH * 0.28));
            }

            // Shift lines physically UP or DOWN depending on direction
            targetShiftY = dir * factor * HOVER_Y_SHIFT;

            // Increase line thickness & height on hover for bold reaction
            const scaleYBoost = (Math.abs(item.origY) > halfH * 0.8) ? 0.15 : 0.45;
            targetScaleX = item.baseScaleX + factor * 0.35;
            targetScaleY = item.baseScaleY + factor * scaleYBoost;
          }

          const dShift = targetShiftY - item.currentShiftY;
          const dScaleX = targetScaleX - item.currentScaleX;
          const dScaleY = targetScaleY - item.currentScaleY;
          if (Math.abs(dShift) <= 0.0015 && Math.abs(dScaleX) <= 0.0015 && Math.abs(dScaleY) <= 0.0015) {
            if (item.currentShiftY === targetShiftY && item.currentScaleX === targetScaleX && item.currentScaleY === targetScaleY) {
              return;
            }
            item.currentShiftY = targetShiftY;
            item.currentScaleX = targetScaleX;
            item.currentScaleY = targetScaleY;
          } else {
            // Smooth spring lerp for vertical up/down movement
            item.currentShiftY += dShift * 0.14;
            item.currentScaleX += dScaleX * 0.14;
            item.currentScaleY += dScaleY * 0.14;
            anyMoving = true;
          }

          dummy.position.set(item.origX, item.origY + item.currentShiftY, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(item.currentScaleX, item.currentScaleY, 1);
          dummy.updateMatrix();

          mesh.setMatrixAt(i, dummy.matrix);
          needsUpdate = true;
          anyMatrixChanged = true;
        });

        if (needsUpdate) {
          mesh.instanceMatrix.needsUpdate = true;
        }
      });

      if (anyMatrixChanged) {
        renderer.render(scene, camera);
      }
      if (anyMoving || pointerDirty) {
        animId = requestAnimationFrame(animate);
      }
    }

    renderer.render(scene, camera);
    if (!prefersReducedMotion) {
      startAnimation();
    }

      cleanupFn = () => {
        if (animId) cancelAnimationFrame(animId);
        if (hoverQuery.matches) {
          container.removeEventListener('mousemove', handleMouseMove);
          container.removeEventListener('mouseleave', handleMouseLeave);
        }
        container.removeEventListener('pointerdown', handleTouchPointerDown);
        resizeObserver?.disconnect();
        window.removeEventListener('resize', handleResize);
        document.removeEventListener('visibilitychange', handleVisibilityChange);

        lineQuadGeo.dispose();
        Object.values(groupTextures).forEach((t) => t.dispose());
        instancedMeshes.forEach(({ mesh }) => {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        });
        renderer.dispose();
        renderer.forceContextLoss();

        if (renderer.domElement && container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    });

    return () => {
      destroyed = true;
      window.cancelAnimationFrame(timer);
      cleanupFn?.();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative cursor-crosshair overflow-hidden"
      style={{
        background: 'transparent',
        touchAction: 'none',
      }}
    />
  );
}

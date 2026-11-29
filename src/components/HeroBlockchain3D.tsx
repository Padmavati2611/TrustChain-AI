import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const HeroBlockchain3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL cleanly from GPU renderer string
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.045);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.6, 8.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // Mandatory Studio Reflection Map via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 3-point lighting rig (warm key + cool hemisphere + violet rim)
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfef3c7, 2.1);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 1.5);
    rimLight.position.set(-6, -3, -4);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Composite Central Security Shield Core (multi-part group)
    const shieldGroup = new THREE.Group();
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 1.45);
    shieldShape.lineTo(1.05, 1.05);
    shieldShape.quadraticCurveTo(1.05, -0.35, 0, -1.4);
    shieldShape.quadraticCurveTo(-1.05, -0.35, -1.05, 1.05);
    shieldShape.closePath();

    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    shieldGeo.center();

    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f2544,
      metalness: 0.88,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldGroup.add(shieldMesh);

    const innerPrismGeo = new THREE.OctahedronGeometry(0.55, 0);
    const innerPrismMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.55,
      metalness: 0.4,
      roughness: 0.2,
    });
    const innerPrism = new THREE.Mesh(innerPrismGeo, innerPrismMat);
    innerPrism.position.z = 0.24;
    shieldGroup.add(innerPrism);

    const ringGeo = new THREE.TorusGeometry(1.75, 0.025, 16, 80);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      metalness: 0.9,
      roughness: 0.2,
    });
    const outerRing = new THREE.Mesh(ringGeo, ringMat);
    outerRing.rotation.x = Math.PI * 0.18;
    shieldGroup.add(outerRing);

    const secondRingGeo = new THREE.TorusGeometry(2.25, 0.018, 16, 96);
    const secondRingMat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      metalness: 0.85,
      roughness: 0.28,
    });
    const secondRing = new THREE.Mesh(secondRingGeo, secondRingMat);
    secondRing.rotation.y = Math.PI * 0.28;
    shieldGroup.add(secondRing);

    rootGroup.add(shieldGroup);

    // 2. Blockchain Network Lattice Nodes (InstancedMesh) & Glowing Connections
    const nodePositions: THREE.Vector3[] = [];
    const nodeCount = 26;
    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const radius = 3.05 + (i % 3) * 0.38;
      nodePositions.push(
        new THREE.Vector3(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi) * 0.78,
          radius * Math.sin(phi) * Math.sin(theta)
        )
      );
    }

    const nodeGeo = new THREE.IcosahedronGeometry(0.11, 1);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.25,
    });
    const nodesInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const nodeColor = new THREE.Color();
    for (let i = 0; i < nodeCount; i++) {
      dummy.position.copy(nodePositions[i]);
      const s = 0.85 + (i % 3) * 0.22;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      nodesInstanced.setMatrixAt(i, dummy.matrix);
      nodeColor.setHex(i % 4 === 0 ? 0xa78bfa : 0x22d3ee);
      nodesInstanced.setColorAt(i, nodeColor);
    }
    nodesInstanced.instanceMatrix.needsUpdate = true;
    if (nodesInstanced.instanceColor) nodesInstanced.instanceColor.needsUpdate = true;
    nodesInstanced.computeBoundingSphere();

    const networkGroup = new THREE.Group();
    networkGroup.add(nodesInstanced);

    // Edges between nearby blockchain nodes
    const lineVerts: number[] = [];
    for (let i = 0; i < nodeCount; i++) {
      for (let j = i + 1; j < nodeCount; j++) {
        if (nodePositions[i].distanceTo(nodePositions[j]) < 2.65) {
          lineVerts.push(
            nodePositions[i].x,
            nodePositions[i].y,
            nodePositions[i].z,
            nodePositions[j].x,
            nodePositions[j].y,
            nodePositions[j].z
          );
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
    });
    const connections = new THREE.LineSegments(lineGeo, lineMat);
    networkGroup.add(connections);

    // 3. Floating Credential Block Cards orbiting the network
    const cardGroup = new THREE.Group();
    const cardGeo = new THREE.BoxGeometry(0.68, 0.44, 0.04);
    const cardMat = new THREE.MeshPhysicalMaterial({
      color: 0x16243e,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.8,
    });
    const cardStripGeo = new THREE.BoxGeometry(0.46, 0.05, 0.05);
    const cardStripMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.6,
    });

    const floatingCards: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) {
      const card = new THREE.Group();
      const base = new THREE.Mesh(cardGeo, cardMat);
      const strip = new THREE.Mesh(cardStripGeo, cardStripMat);
      strip.position.set(-0.05, 0.1, 0.01);
      card.add(base, strip);

      const angle = (i / 4) * Math.PI * 2;
      card.position.set(Math.cos(angle) * 2.75, Math.sin(angle * 2) * 0.65, Math.sin(angle) * 2.75);
      card.lookAt(0, 0, 0);
      cardGroup.add(card);
      floatingCards.push(card);
    }
    networkGroup.add(cardGroup);
    rootGroup.add(networkGroup);

    // Pointer parallax (subtle, zero jitter)
    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.45;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.3;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        networkGroup.rotation.y += delta * 0.22;
        outerRing.rotation.z += delta * 0.35;
        secondRing.rotation.x += delta * 0.25;
        innerPrism.rotation.y -= delta * 0.5;
        shieldGroup.position.y = Math.sin(elapsed * 1.4) * 0.1;

        rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, pointerX, 4, delta);
        rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, pointerY, 4, delta);

        for (let i = 0; i < floatingCards.length; i++) {
          floatingCards[i].position.y = Math.sin(elapsed * 1.2 + i * 1.5) * 0.55;
        }
      }

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);

      shieldGeo.dispose();
      shieldMat.dispose();
      innerPrismGeo.dispose();
      innerPrismMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      secondRingGeo.dispose();
      secondRingMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      cardGeo.dispose();
      cardMat.dispose();
      cardStripGeo.dispose();
      cardStripMat.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive 3D TrustChain AI blockchain network and cryptographic verification shield"
      className="relative w-full h-[360px] sm:h-[420px] lg:h-[460px] rounded-2xl overflow-hidden border border-slate-800/80 bg-[#070B14]"
    />
  );
};

import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import type { Planet } from '../../types/portfolio';
import { Universe2DFallback } from './Universe2DFallback';

export interface CosmicSceneController {
  plungeToProjects: (planet: Planet, onHorizonReached?: () => void) => void;
}

interface CosmicUniverseCanvasProps {
  planets: Planet[];
  ownerName: string;
  activePlanetId: string | null;
  controllerRef?: React.MutableRefObject<CosmicSceneController | null>;
  onSelectPlanet: (planet: Planet, fromCanvas?: boolean) => void;
}

const DEFAULT_EQUIRECT_TEXTURES = [
  '/src/assets/images/planet_equirect_solis_1796041057729.jpg',
  '/src/assets/images/planet_equirect_vespera_1796041058972.jpg',
  '/src/assets/images/planet_equirect_kaelis_1796041059389.jpg',
  '/src/assets/images/planet_equirect_nereus_1796041058962.jpg',
  '/src/assets/images/planet_equirect_lyra_1796041059566.jpg',
];

const DEFAULT_PLANET_COLORS = [
  '#e8a468', // Warm Solar Amber
  '#7eb6eb', // Celestial Sapphire Ice
  '#d47d64', // Martian Oxide Terracotta
  '#82c7b8', // Mineral Seafoam Jade
  '#a996e8', // Deep Amethyst Dusk
];

const LEGACY_MONOCHROME_HEXES = new Set([
  '',
  '#ffffff',
  '#e4e4e7',
  '#d4d4d8',
  '#f4f4f5',
  '#a1a1aa',
]);

function resolvePlanetColor(rawColor: string | undefined, index: number): string {
  const normalized = (rawColor || '').trim().toLowerCase();
  if (LEGACY_MONOCHROME_HEXES.has(normalized)) {
    return DEFAULT_PLANET_COLORS[index % DEFAULT_PLANET_COLORS.length];
  }
  return rawColor!.trim();
}

const BLACK_HOLE_TEXTURE_URL = '/src/assets/images/black_hole_gargantua_1796144456119.jpg';

// Pre-allocated math helpers outside render loop (zero GC)
const _projVec = new THREE.Vector3();
const _planetWorldPos = new THREE.Vector3();
const _scrollCamTargetPos = new THREE.Vector3();
const _scrollLookTarget = new THREE.Vector3();
const _heroCamPos = new THREE.Vector3(0, 22, 58);
const _accretionRimPos = new THREE.Vector3(0, 2.2, 11.5);
const _singularityCorePos = new THREE.Vector3(0, 0.04, 0.15);
const _singularityExitPos = new THREE.Vector3(4, 1.5, -24);
const _singularityExitLook = new THREE.Vector3(14, -7, -110);
const _deepCoreLook = new THREE.Vector3(0, 0, -6);
const _lookTmp = new THREE.Vector3();
const _stage1EndLook = new THREE.Vector3();
const _zeroVec = new THREE.Vector3(0, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function hasWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function createCircularStarSprite(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.24, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.25, 'rgba(220,220,220,0.45)');
  grad.addColorStop(0.6, 'rgba(140,140,140,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDiffractionStarSprite(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cx = 64;
  const cy = 64;

  // Soft outer halo
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 56);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.12, 'rgba(230,242,255,0.82)');
  halo.addColorStop(0.32, 'rgba(180,210,255,0.22)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp 4-point astrophotography diffraction spikes
  const drawSpike = (angle: number, length: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-length, 0, length, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.38, `rgba(215,232,255,${alpha * 0.45})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.62, `rgba(215,232,255,${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.lineTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawSpike(0, 60, 2.1, 0.92);
  drawSpike(Math.PI / 2, 60, 2.1, 0.92);
  drawSpike(Math.PI / 4, 24, 1.1, 0.35);
  drawSpike(-Math.PI / 4, 24, 1.1, 0.35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const RING_VERTEX_SHADER = `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT_SHADER = `
  uniform float uInner;
  uniform float uOuter;
  uniform vec3 uColor;
  varying vec3 vLocalPos;

  void main() {
    float r = length(vLocalPos.xy);
    float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
    float edge = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.84, 1.0, t));
    float divTerm = (t - 0.56) * 28.0;
    float division = 1.0 - 0.72 * exp(-(divTerm * divTerm));
    float fineRings = 0.65 + 0.35 * sin(t * 110.0) * cos(t * 34.0);
    vec3 col = mix(uColor * 0.65, mix(uColor, vec3(1.0), 0.48), fineRings);
    float alpha = edge * division * fineRings * 0.68;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * ErrorBoundary per planet so a malformed or unreachable custom Firestore textureUrl
 * falls back seamlessly to the local high-res equirectangular map.
 */
interface TextureBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
  resetKey: string;
}

interface TextureBoundaryState {
  hasError: boolean;
}

class PlanetTextureErrorBoundary extends Component<TextureBoundaryProps, TextureBoundaryState> {
  state: TextureBoundaryState = { hasError: false };

  static getDerivedStateFromError(): TextureBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: TextureBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Photorealistic equirectangular PBR planetary sphere driven by R3F's TextureLoader.
 */
function EquirectangularPlanetSphere({
  textureUrl,
  size,
  planetColor,
  onMeshReady,
  onMaterialReady,
}: {
  textureUrl: string;
  size: number;
  planetColor: string;
  onMeshReady: (mesh: THREE.Mesh | null) => void;
  onMaterialReady: (mat: THREE.MeshStandardMaterial | null) => void;
}) {
  const { gl } = useThree();
  const rawTexture = useLoader(THREE.TextureLoader, textureUrl);

  const configuredTexture = useMemo(() => {
    const tex = rawTexture.clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }, [rawTexture, gl]);

  useEffect(() => {
    return () => {
      configuredTexture.dispose();
    };
  }, [configuredTexture]);

  return (
    <mesh ref={onMeshReady} rotation={[0, 0, 0.16]}>
      <sphereGeometry args={[size, 128, 128]} />
      <meshStandardMaterial
        ref={onMaterialReady}
        map={configuredTexture}
        color={planetColor}
        emissive={planetColor}
        emissiveIntensity={0.08}
        bumpMap={configuredTexture}
        bumpScale={0.04}
        roughness={0.72}
        metalness={0.08}
        envMapIntensity={0.55}
      />
    </mesh>
  );
}

interface PlanetHitTarget {
  planet: Planet;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  planetSize: number;
}

const SYSTEM_ANGULAR_VELOCITY = 0.042;

interface OrbitLayout {
  radius: number;
  size: number;
  boundingRadius: number;
  initialAngle: number;
  angularSpeed: number;
}

/**
 * Closed-form mathematical solver preventing any two planets (now or added in the future)
 * from colliding, crowding, or overtaking one another:
 *   r_0 = R_disk + M_core + b_0
 *   r_i = r_{i-1} + b_{i-1} + b_i + G_min
 *   θ_i(t) = θ_0 + 2π * i / N + ω_sys * t   (uniform angular velocity ω_sys keeps Δθ_ij invariant)
 */
function computeSystemOrbitLayouts(planets: Planet[], isCompactMobile = false): OrbitLayout[] {
  const total = planets.length;
  if (total === 0) return [];

  const diskOuterRadius = isCompactMobile ? 7.2 : 9.8;
  const coreSafetyGap = isCompactMobile ? 1.0 : 1.55;
  const orbitAirGap = isCompactMobile ? 0.9 : 1.55;
  const baseScale = isCompactMobile ? 1.42 : 1.48;
  const minSize = isCompactMobile ? 1.85 : 1.8;
  const maxSize = isCompactMobile ? 2.6 : 2.85;

  const scaleFactor =
    total <= 5 ? 1.0 : Math.max(0.62, 1 / (1 + (total - 5) * 0.085));

  const layouts: OrbitLayout[] = [];

  for (let i = 0; i < total; i++) {
    const p = planets[i];
    const rawSize = typeof p.size === 'number' && p.size > 0 ? p.size : 1.45;
    const size = Math.min(maxSize, Math.max(minSize, rawSize * baseScale * scaleFactor));
    const boundingRadius = size * (p.hasRings ? 1.48 : 1.15);

    const radius =
      i === 0
        ? diskOuterRadius + coreSafetyGap + boundingRadius
        : layouts[i - 1].radius +
          layouts[i - 1].boundingRadius +
          boundingRadius +
          orbitAirGap;

    const initialAngle = 0.42 + (i * Math.PI * 2) / total;

    layouts.push({
      radius,
      size,
      boundingRadius,
      initialAngle,
      angularSpeed: SYSTEM_ANGULAR_VELOCITY,
    });
  }

  return layouts;
}

interface PlanetOrbitNodeProps {
  planet: Planet;
  index: number;
  layout: OrbitLayout;
  isActive: boolean;
  isPullingRef: React.MutableRefObject<boolean>;
  heroVisibilityRef: React.MutableRefObject<number>;
  systemClockRef: React.MutableRefObject<number>;
  hoveredPlanetIdRef: React.MutableRefObject<string | null>;
  planetRegistryRef: React.MutableRefObject<Map<string, PlanetHitTarget>>;
  labelElRef: React.MutableRefObject<(HTMLButtonElement | null)[]>;
}

function PlanetOrbitNode({
  planet,
  index,
  layout,
  isActive,
  isPullingRef,
  heroVisibilityRef,
  systemClockRef,
  hoveredPlanetIdRef,
  planetRegistryRef,
  labelElRef,
}: PlanetOrbitNodeProps) {
  const { camera, size: viewport } = useThree();
  const planetGroupRef = useRef<THREE.Group | null>(null);
  const sphereMeshRef = useRef<THREE.Mesh | null>(null);
  const sphereMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const hitMeshRef = useRef<THREE.Mesh | null>(null);
  const hoverRingRef = useRef<THREE.Mesh | null>(null);
  const hoverMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const orbitLineMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const hoverAmountRef = useRef(0);

  const { radius, size: planetSize, initialAngle, angularSpeed } = layout;

  const angleRef = useRef(initialAngle + systemClockRef.current * angularSpeed);

  useEffect(() => {
    angleRef.current = initialAngle + systemClockRef.current * angularSpeed;
  }, [initialAngle, angularSpeed, systemClockRef]);

  const planetColor = resolvePlanetColor(planet.color, index);
  const fallbackUrl = DEFAULT_EQUIRECT_TEXTURES[index % DEFAULT_EQUIRECT_TEXTURES.length];
  const rawUrl = planet.textureUrl?.trim() || '';
  const primaryUrl =
    !rawUrl || rawUrl.includes('/planet_surface_') ? fallbackUrl : rawUrl;

  // Register planet target for native canvas Raycaster & screen-space hit detection
  useEffect(() => {
    const group = planetGroupRef.current;
    const hitMesh = hitMeshRef.current;
    if (!group || !hitMesh) return;

    const registry = planetRegistryRef.current;
    hitMesh.userData.planetId = planet.id;
    registry.set(planet.id, {
      planet,
      group,
      hitMesh,
      planetSize,
    });

    return () => {
      registry.delete(planet.id);
    };
  }, [planet, planetSize, planetRegistryRef]);

  // Orbit ring LineLoop object
  const orbitLine = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 220;
    for (let s = 0; s < segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(planetColor),
      transparent: true,
      opacity: 0.22,
    });
    orbitLineMatRef.current = mat;
    return new THREE.LineLoop(geo, mat);
  }, [radius, planetColor]);

  useEffect(() => {
    return () => {
      orbitLine.geometry.dispose();
      (orbitLine.material as THREE.Material).dispose();
    };
  }, [orbitLine]);

  // Colored Fresnel atmosphere material
  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uBoost: { value: 0 },
          uColor: { value: new THREE.Color(planetColor) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uBoost;
          uniform vec3 uColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float fresnel = pow(max(0.0001, 1.0 - max(0.0, dot(vNormal, vViewDir))), 3.0);
            float alpha = clamp(fresnel * (0.58 + uBoost * 0.55), 0.0, 0.9);
            vec3 glowCol = mix(uColor, vec3(1.0), 0.25);
            gl_FragColor = vec4(glowCol, alpha);
          }
        `,
        transparent: true,
        side: THREE.FrontSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [planetColor]
  );

  // Optional planetary rings tinted to planet color
  const ringMat = useMemo(() => {
    const innerR = planetSize * 1.38;
    const outerR = planetSize * 2.24;
    return new THREE.ShaderMaterial({
      uniforms: {
        uInner: { value: innerR },
        uOuter: { value: outerR },
        uColor: { value: new THREE.Color(planetColor) },
      },
      vertexShader: RING_VERTEX_SHADER,
      fragmentShader: RING_FRAGMENT_SHADER,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }, [planetSize, planetColor]);

  useEffect(() => {
    return () => {
      atmoMat.dispose();
      ringMat.dispose();
    };
  }, [atmoMat, ringMat]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    const elapsed = state.clock.getElapsedTime();
    const isHovered = hoveredPlanetIdRef.current === planet.id;
    const isHighlighted = isHovered || isActive;

    if (!isHovered && !isPullingRef.current) {
      const targetAngle = initialAngle + systemClockRef.current * angularSpeed;
      const diff = Math.atan2(
        Math.sin(targetAngle - angleRef.current),
        Math.cos(targetAngle - angleRef.current)
      );
      angleRef.current += diff * (1 - Math.exp(-3.5 * delta));
    }

    const group = planetGroupRef.current;
    if (group) {
      group.position.set(
        Math.cos(angleRef.current) * radius,
        Math.sin(elapsed * 0.55 + index) * 0.16,
        Math.sin(angleRef.current) * radius
      );

      const targetHover = isHighlighted ? 1 : 0;
      hoverAmountRef.current = THREE.MathUtils.damp(hoverAmountRef.current, targetHover, 9, delta);
      group.scale.setScalar(1 + hoverAmountRef.current * 0.14);

      if (sphereMeshRef.current) {
        sphereMeshRef.current.rotation.y += delta * 0.14;
      }
      if (sphereMatRef.current) {
        sphereMatRef.current.emissiveIntensity = 0.08 + hoverAmountRef.current * 0.2;
      }

      atmoMat.uniforms.uBoost.value = hoverAmountRef.current;

      if (hoverMatRef.current) {
        hoverMatRef.current.opacity = hoverAmountRef.current * 0.88;
      }
      if (hoverRingRef.current) {
        hoverRingRef.current.quaternion.copy(camera.quaternion);
      }
      if (orbitLineMatRef.current) {
        orbitLineMatRef.current.opacity = 0.2 + hoverAmountRef.current * 0.45;
      }

      const labelEl = labelElRef.current[index];
      if (labelEl) {
        group.getWorldPosition(_planetWorldPos);
        _planetWorldPos.y += planetSize * 1.28;
        _projVec.copy(_planetWorldPos).project(camera);

        const inFront = _projVec.z < 1 && _projVec.z > -1;
        const rawSx = ((_projVec.x + 1) / 2) * viewport.width;
        const edgePad = viewport.width < 640 ? 64 : 76;
        const sx = THREE.MathUtils.clamp(
          rawSx,
          edgePad,
          Math.max(edgePad, viewport.width - edgePad)
        );
        const sy = THREE.MathUtils.clamp(
          ((-_projVec.y + 1) / 2) * viewport.height,
          84,
          Math.max(84, viewport.height - 84)
        );
        const heroVis = heroVisibilityRef.current;

        if (inFront && heroVis > 0.04) {
          labelEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          labelEl.style.opacity = '1';
        } else {
          labelEl.style.opacity = '0';
        }
      }
    }
  });

  const fallbackSphere = (
    <EquirectangularPlanetSphere
      textureUrl={fallbackUrl}
      size={planetSize}
      planetColor={planetColor}
      onMeshReady={(mesh) => {
        sphereMeshRef.current = mesh;
      }}
      onMaterialReady={(mat) => {
        sphereMatRef.current = mat;
      }}
    />
  );

  return (
    <>
      <primitive object={orbitLine} />
      <group
        ref={planetGroupRef}
        position={[Math.cos(angleRef.current) * radius, 0, Math.sin(angleRef.current) * radius]}
      >
        <PlanetTextureErrorBoundary fallback={fallbackSphere} resetKey={primaryUrl}>
          <Suspense fallback={null}>
            <EquirectangularPlanetSphere
              textureUrl={primaryUrl}
              size={planetSize}
              planetColor={planetColor}
              onMeshReady={(mesh) => {
                sphereMeshRef.current = mesh;
              }}
              onMaterialReady={(mat) => {
                sphereMatRef.current = mat;
              }}
            />
          </Suspense>
        </PlanetTextureErrorBoundary>

        {/* Tinted Fresnel Atmosphere */}
        <mesh material={atmoMat}>
          <sphereGeometry args={[planetSize * 1.13, 64, 64]} />
        </mesh>

        {/* Optional Planetary Rings */}
        {planet.hasRings && (
          <mesh rotation={[Math.PI * 0.44, 0.24, 0]} material={ringMat}>
            <ringGeometry args={[planetSize * 1.38, planetSize * 2.24, 140, 2]} />
          </mesh>
        )}

        {/* Hover/Active Halo Ring */}
        <mesh ref={hoverRingRef}>
          <torusGeometry args={[planetSize * 1.46, 0.026, 12, 96]} />
          <meshBasicMaterial ref={hoverMatRef} color={planetColor} transparent opacity={0} />
        </mesh>

        {/* Invisible Hit Sphere for Deterministic Native Raycasting */}
        <mesh ref={hitMeshRef}>
          <sphereGeometry args={[planetSize * 1.85, 16, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}

/**
 * Lightweight 360-degree GPU Deep-Space Skybox inspired by deep-field astrophotography:
 * serene ink-black negative space, silky cobalt-blue & amethyst-violet Milky Way nebulae,
 * warm golden-copper galactic core, and soft dark interstellar dust rifts (zero pixel grain).
 */
function CosmicDeepFieldDome({ isLowCost }: { isLowCost: boolean }) {
  const shaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOctaves: { value: isLowCost ? 3 : 4 },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOctaves;
          varying vec3 vDir;

          vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
          vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
          vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
          vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

          float snoise(vec3 v) {
            const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
            const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
            vec3 i = floor(v + dot(v, C.yyy));
            vec3 x0 = v - i + dot(i, C.xxx);
            vec3 g = step(x0.yzx, x0.xyz);
            vec3 l = 1.0 - g;
            vec3 i1 = min(g.xyz, l.zxy);
            vec3 i2 = max(g.xyz, l.zxy);
            vec3 x1 = x0 - i1 + C.xxx;
            vec3 x2 = x0 - i2 + C.yyy;
            vec3 x3 = x0 - D.yyy;
            i = mod289(i);
            vec4 p = permute(permute(permute(
                      i.z + vec4(0.0, i1.z, i2.z, 1.0))
                    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
            float n_ = 0.142857142857;
            vec3 ns = n_ * D.wyz - D.xzx;
            vec4 j = p - 49.0 * floor(p * ns.z);
            vec4 x_ = floor(j * ns.z);
            vec4 y_ = floor(j - 7.0 * x_);
            vec4 x = x_ * ns.x + ns.yyyy;
            vec4 y = y_ * ns.x + ns.yyyy;
            vec4 h = 1.0 - abs(x) - abs(y);
            vec4 b0 = vec4(x.xy, y.xy);
            vec4 b1 = vec4(x.zw, y.zw);
            vec4 s0 = floor(b0) * 2.0 + 1.0;
            vec4 s1 = floor(b1) * 2.0 + 1.0;
            vec4 sh = -step(h, vec4(0.0));
            vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
            vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
            vec3 p0 = vec3(a0.xy, h.x);
            vec3 p1 = vec3(a0.zw, h.y);
            vec3 p2 = vec3(a1.xy, h.z);
            vec3 p3 = vec3(a1.zw, h.w);
            vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
            p0 *= norm.x;
            p1 *= norm.y;
            p2 *= norm.z;
            p3 *= norm.w;
            vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
            m = m * m;
            return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
          }

          float fbm(vec3 p) {
            float val = 0.0;
            float amp = 0.5;
            float freq = 1.0;
            for (int i = 0; i < 4; i++) {
              if (float(i) >= uOctaves) break;
              val += amp * snoise(p * freq);
              freq *= 2.02;
              amp *= 0.5;
            }
            return val;
          }

          void main() {
            vec3 d = normalize(vDir);

            // Tilted diagonal galactic equator wrapping seamlessly 360 degrees
            float bandLat = d.y * 0.76 + d.x * 0.52 - d.z * 0.34;
            float coreCoord = bandLat * 2.9;
            float nebulaCoord = bandLat * 1.65;
            float coreBand = exp(-(coreCoord * coreCoord));
            float nebulaBand = exp(-(nebulaCoord * nebulaCoord));

            // Smooth longitudinal variation so rotating 360° moves from sapphire/violet nebulae to golden core
            float blueVioletMix = 0.5 + 0.5 * sin(d.x * 2.4 - d.z * 1.8 + 0.6);
            float warmSector = pow(max(0.0001, dot(d, normalize(vec3(0.45, -0.22, -0.86)))), 2.8);

            float t = uTime * 0.005;
            vec3 warp = vec3(
              fbm(d * 1.55 + vec3(t, -t * 0.4, 0.0)),
              fbm(d * 1.55 + vec3(0.0, t * 0.5, -t * 0.3) + 3.1),
              fbm(d * 1.55 + vec3(-t * 0.3, 0.0, t * 0.4) + 6.7)
            );

            float cloudBase = fbm(d * 2.15 + warp * 0.78) * 0.5 + 0.5;
            float cloudDetail = fbm(d * 3.85 - warp * 0.55 + 2.4) * 0.5 + 0.5;
            float dustLane = smoothstep(0.28, 0.68, fbm(d * 4.4 + warp * 0.45 + 9.2) * 0.5 + 0.5);

            // Calm, high-contrast astrophotography palette (keeps ~75% sky deep velvety black)
            vec3 voidCol = vec3(0.003, 0.004, 0.012);
            vec3 deepIndigo = vec3(0.020, 0.036, 0.110);
            vec3 cobaltMist = vec3(0.055, 0.165, 0.420);
            vec3 cyanWisp = vec3(0.110, 0.300, 0.560);
            vec3 royalViolet = vec3(0.180, 0.065, 0.320);
            vec3 roseViolet = vec3(0.320, 0.120, 0.380);
            vec3 amberCore = vec3(0.460, 0.220, 0.115);

            float veilMask = smoothstep(0.34, 0.86, cloudBase) * nebulaBand;
            float wispMask = smoothstep(0.42, 0.90, cloudDetail) * nebulaBand;

            vec3 col = mix(voidCol, deepIndigo, veilMask * 0.85);
            col += cobaltMist * veilMask * (0.35 + 0.65 * blueVioletMix) * 0.72;
            col += cyanWisp * pow(max(0.0001, veilMask * wispMask), 1.2) * blueVioletMix * 0.55;

            // Amethyst & soft magenta-violet nebula plumes
            float violetStrength = veilMask * (0.35 + 0.65 * (1.0 - blueVioletMix));
            col += royalViolet * violetStrength * 0.78;
            col += roseViolet * pow(max(0.0001, wispMask), 1.5) * (1.0 - blueVioletMix * 0.4) * 0.48;

            // Subtle warm copper-amber galactic core along the Milky Way centerline
            float coreGlow = coreBand * smoothstep(0.38, 0.88, cloudBase) * (0.28 + 0.72 * warmSector);
            col += amberCore * coreGlow * 0.75;

            // Soft interstellar dark dust rifts for photographic depth
            float dustOcclusion = 1.0 - 0.68 * coreBand * (1.0 - dustLane) * smoothstep(0.25, 0.75, cloudBase);
            col *= dustOcclusion;

            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [isLowCost]
  );

  useEffect(() => {
    return () => {
      shaderMat.dispose();
    };
  }, [shaderMat]);

  useFrame((state) => {
    shaderMat.uniforms.uTime.value = state.clock.getElapsedTime();
  });

  return (
    <mesh material={shaderMat}>
      <sphereGeometry args={[320, 48, 32]} />
    </mesh>
  );
}

/**
 * High-resolution Gargantua-style Black Hole Texture Plane
 * blended seamlessly over a 3D event horizon occluder & orbiting accretion dust.
 */
function BlackHoleGargantuaLayer({
  flareRef,
}: {
  flareRef: React.MutableRefObject<number>;
}) {
  const { gl, camera } = useThree();
  const billboardRef = useRef<THREE.Mesh | null>(null);
  const rawTex = useLoader(THREE.TextureLoader, BLACK_HOLE_TEXTURE_URL);

  const shaderMat = useMemo(() => {
    const tex = rawTex.clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;

    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uTime: { value: 0 },
        uFlare: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uFlare;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p);
          float angle = atan(p.y, p.x);

          // Subtle relativistic shimmer along the accretion filaments
          float shimmer = 0.94 + 0.06 * sin(angle * 4.0 - uTime * 1.45 + r * 18.0);
          vec3 rgb = texture2D(uMap, vUv).rgb;
          float luma = dot(rgb, vec3(0.299, 0.587, 0.114));

          // Clean pure-black keying + smooth outer radial fade so there is zero quad edge
          float edgeFade = 1.0 - smoothstep(0.36, 0.495, r);
          float cleanLuma = smoothstep(0.025, 0.98, luma);
          float intensity = pow(max(0.0001, cleanLuma), 0.92) * shimmer * (1.12 + uFlare * 0.95);
          vec3 warmFilament = mix(vec3(0.95, 0.72, 0.48), vec3(1.0, 0.97, 0.94), smoothstep(0.22, 0.84, cleanLuma));
          float alpha = clamp(cleanLuma * edgeFade * (0.98 + uFlare * 0.35), 0.0, 1.0);

          gl_FragColor = vec4(warmFilament * intensity * edgeFade, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, [rawTex, gl]);

  useEffect(() => {
    return () => {
      (shaderMat.uniforms.uMap.value as THREE.Texture)?.dispose();
      shaderMat.dispose();
    };
  }, [shaderMat]);

  useFrame((state) => {
    shaderMat.uniforms.uTime.value = state.clock.getElapsedTime();
    shaderMat.uniforms.uFlare.value = flareRef.current;
    if (billboardRef.current) {
      billboardRef.current.quaternion.copy(camera.quaternion);
    }
  });

  return (
    <mesh ref={billboardRef} material={shaderMat} renderOrder={2}>
      <planeGeometry args={[21.5, 21.5]} />
    </mesh>
  );
}

function CentralBlackHole({
  isMobileViewport,
  starSprite,
  flareRef,
}: {
  isMobileViewport: boolean;
  starSprite: THREE.CanvasTexture;
  flareRef: React.MutableRefObject<number>;
}) {
  const dustRef = useRef<THREE.Points | null>(null);
  const bhScale = isMobileViewport ? 0.72 : 1.0;

  const dustGeo = useMemo(() => {
    const dustCount = isMobileViewport ? 220 : 420;
    const positions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const radius = 3.6 + Math.random() * 6.4;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.28;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [isMobileViewport]);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
    };
  }, [dustGeo]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    if (dustRef.current) {
      dustRef.current.rotation.y += delta * 0.16;
    }
  });

  return (
    <group scale={bhScale}>
      {/* True 3D Pitch-Black Event Horizon Occluder Sphere */}
      <mesh renderOrder={1}>
        <sphereGeometry args={[2.72, 64, 64]} />
        <meshBasicMaterial color={0x000000} />
      </mesh>

      {/* High-Resolution Gargantua Black Hole Layer */}
      <Suspense fallback={null}>
        <BlackHoleGargantuaLayer flareRef={flareRef} />
      </Suspense>

      {/* Subtle 3D Equatorial Accretion Dust for Orbital Parallax */}
      <points ref={dustRef} geometry={dustGeo} rotation={[0, 0, 0.14]}>
        <pointsMaterial
          color={0xffffff}
          map={starSprite}
          size={0.14}
          transparent
          opacity={0.44}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

interface UniverseSceneProps {
  planets: Planet[];
  activePlanetId: string | null;
  isSoftwareGl: boolean;
  isMobileViewport: boolean;
  labelRefs: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  labelsContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  warpVeilRef: React.MutableRefObject<HTMLDivElement | null>;
  controllerRef?: React.MutableRefObject<CosmicSceneController | null>;
  triggerSingularityPullRef: React.MutableRefObject<
    ((planet: Planet, onHorizonReached?: () => void) => void) | null
  >;
  onSelectPlanet: (planet: Planet, fromCanvas?: boolean) => void;
}

function UniverseScene({
  planets,
  activePlanetId,
  isSoftwareGl,
  isMobileViewport,
  labelRefs,
  labelsContainerRef,
  warpVeilRef,
  controllerRef,
  triggerSingularityPullRef,
  onSelectPlanet,
}: UniverseSceneProps) {
  const { gl, scene, camera, size: viewport } = useThree();

  const cosmosBackdropRef = useRef<THREE.Group | null>(null);
  const starFieldRef = useRef<THREE.Points | null>(null);
  const secondGalaxyRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const pointerParallaxRef = useRef({ x: 0, y: 0 });
  const flareRef = useRef(0);
  const isPullingRef = useRef(false);
  const returningToHeroRef = useRef(false);
  const heroVisibilityRef = useRef(1);
  const smoothedScrollRef = useRef(0);
  const systemClockRef = useRef(0);
  const hoveredPlanetIdRef = useRef<string | null>(null);
  const planetRegistryRef = useRef<Map<string, PlanetHitTarget>>(new Map());
  const lastTriggerTimeRef = useRef(0);

  const onSelectRef = useRef(onSelectPlanet);
  onSelectRef.current = onSelectPlanet;

  const isCompactViewport = viewport.width < 768;

  const orbitLayouts = useMemo(
    () => computeSystemOrbitLayouts(planets, isCompactViewport),
    [planets, isCompactViewport]
  );

  const maxOrbitExtent = useMemo(() => {
    if (orbitLayouts.length === 0) return 24;
    const outer = orbitLayouts[orbitLayouts.length - 1];
    return outer.radius + outer.boundingRadius;
  }, [orbitLayouts]);

  // Responsive hero camera framing derived mathematically from maxOrbitExtent & viewport aspect
  const heroCamPos = useMemo(() => {
    const aspect = viewport.width / Math.max(1, viewport.height);
    const isPortrait = aspect < 0.9;
    const fovRad = THREE.MathUtils.degToRad(45);
    const tanHalfFov = Math.tan(fovRad * 0.5);
    const effectiveSpan = Math.min(Math.max(aspect, 0.36), 1.65);
    const fillRatio = isPortrait ? 0.91 : 0.88;
    const requiredDist = Math.max(
      48,
      (maxOrbitExtent + 1.8) / (tanHalfFov * effectiveSpan * fillRatio)
    );
    const yFactor = isPortrait ? 0.48 : 0.34;
    return new THREE.Vector3(0, requiredDist * yFactor, requiredDist * 0.94);
  }, [viewport.width, viewport.height, maxOrbitExtent]);

  // RoomEnvironment IBL + Fog setup
  useEffect(() => {
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.0012);

    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  // OrbitControls (zoom disabled so page scroll stays responsive; full 360 horizontal + wide vertical tilt)
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minDistance = Math.max(24, heroCamPos.length() * 0.45);
    controls.maxDistance = Math.max(150, heroCamPos.length() * 1.65);
    controls.maxPolarAngle = Math.PI * 0.84;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Initial hero placement
    if (window.scrollY < 10 && !isPullingRef.current) {
      camera.position.copy(heroCamPos);
      controls.update();
    }

    const onControlStart = () => {
      if (window.scrollY < 10 && !isPullingRef.current) {
        returningToHeroRef.current = false;
      }
    };
    controls.addEventListener('start', onControlStart);

    return () => {
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl, isSoftwareGl, heroCamPos]);

  // Native gl.domElement Raycaster + 2D Screen-Space Planet Hit Detection
  // Bypasses OrbitControls pointer-capture interference with R3F synthetic clicks
  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const screenProj = new THREE.Vector3();
    const worldCenter = new THREE.Vector3();

    let pointerDownState: { x: number; y: number; planet: Planet | null } | null = null;
    let lastMoveCheck = 0;

    const findPlanetAtClientPos = (clientX: number, clientY: number): Planet | null => {
      if (heroVisibilityRef.current <= 0.12) return null;
      const targets = Array.from(planetRegistryRef.current.values());
      if (targets.length === 0) return null;

      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      ndc.x = (localX / rect.width) * 2 - 1;
      ndc.y = -(localY / rect.height) * 2 + 1;

      camera.updateMatrixWorld();
      for (const target of targets) {
        target.group.updateWorldMatrix(true, true);
      }

      // 1) Exact 3D Raycaster against generous planet hit spheres
      raycaster.setFromCamera(ndc, camera);
      const hitMeshes = targets.map((t) => t.hitMesh);
      const intersects = raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const hitId = intersects[0].object.userData.planetId as string | undefined;
        if (hitId) {
          const matched = planetRegistryRef.current.get(hitId);
          if (matched) return matched.planet;
        }
      }

      // 2) Fallback: 2D screen-space circle proximity check
      const fovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 45);
      const tanHalfFov = Math.tan(fovRad * 0.5);
      let bestPlanet: Planet | null = null;
      let bestDist = Infinity;

      for (const target of targets) {
        target.group.getWorldPosition(worldCenter);
        screenProj.copy(worldCenter).project(camera);
        if (screenProj.z <= -1 || screenProj.z >= 1) continue;

        const sx = ((screenProj.x + 1) / 2) * rect.width;
        const sy = ((-screenProj.y + 1) / 2) * rect.height;
        const distToCam = Math.max(0.1, camera.position.distanceTo(worldCenter));
        const pxPerUnit = rect.height / (2 * distToCam * tanHalfFov);
        const hitRadiusPx = Math.max(target.planetSize * 1.65 * pxPerUnit, 40);

        const dist2D = Math.hypot(localX - sx, localY - sy);
        if (dist2D <= hitRadiusPx && dist2D < bestDist) {
          bestDist = dist2D;
          bestPlanet = target.planet;
        }
      }

      return bestPlanet;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerParallaxRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerParallaxRef.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      }

      const now = performance.now();
      if (now - lastMoveCheck < 24) return;
      lastMoveCheck = now;

      const hit = findPlanetAtClientPos(e.clientX, e.clientY);
      hoveredPlanetIdRef.current = hit ? hit.id : null;
      dom.style.cursor = hit ? 'pointer' : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      const hit = findPlanetAtClientPos(e.clientX, e.clientY);
      pointerDownState = {
        x: e.clientX,
        y: e.clientY,
        planet: hit,
      };
      if (hit) {
        hoveredPlanetIdRef.current = hit.id;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const down = pointerDownState;
      pointerDownState = null;
      if (!down) return;

      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved > 20) return;

      const hit = findPlanetAtClientPos(e.clientX, e.clientY) || down.planet;
      if (hit) {
        hoveredPlanetIdRef.current = null;
        const now = performance.now();
        if (now - lastTriggerTimeRef.current < 350) return;
        lastTriggerTimeRef.current = now;

        onSelectRef.current(hit, true);
      }
    };

    const onPointerLeave = () => {
      hoveredPlanetIdRef.current = null;
      pointerDownState = null;
      dom.style.cursor = 'auto';
    };

    dom.addEventListener('pointermove', onPointerMove, { passive: true });
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerLeave);
    dom.addEventListener('pointerleave', onPointerLeave);

    return () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerLeave);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.style.cursor = 'auto';
    };
  }, [camera, gl, triggerSingularityPullRef]);

  // Pre-generated procedural textures & multi-temperature star geometries
  const { starSprite, diffractionStarSprite, radialGlowTex, microStarGeo, starGeo, mwGeo, sgGeo, heroStars } = useMemo(() => {
    const sprite = createCircularStarSprite();
    const diffSprite = createDiffractionStarSprite();
    const glow = createRadialGlowTexture();

    const pickStarTempColor = (seed: number, brightness: number): [number, number, number] => {
      if (seed < 0.34) {
        // Sapphire / Ice Blue
        return [brightness * 0.68, brightness * 0.84, brightness];
      }
      if (seed < 0.68) {
        // Pure Crisp White
        return [brightness, brightness, brightness];
      }
      if (seed < 0.84) {
        // Soft Amethyst / Lavender White
        return [brightness * 0.88, brightness * 0.74, brightness];
      }
      // Warm Amber / Rose Gold
      return [brightness, brightness * 0.82, brightness * 0.6];
    };

    // Distant razor-sharp micro-stars (strictly far behind planets at r=190..290)
    const microCount = isMobileViewport ? 900 : 1800;
    const microPos = new Float32Array(microCount * 3);
    const microCol = new Float32Array(microCount * 3);
    for (let i = 0; i < microCount; i++) {
      const r = 190 + Math.random() * 100;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      microPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      microPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      microPos[i * 3 + 2] = r * Math.cos(phi);

      const brightness = 0.45 + Math.random() * 0.55;
      const [cr, cg, cb] = pickStarTempColor(Math.random(), brightness);
      microCol[i * 3] = cr;
      microCol[i * 3 + 1] = cg;
      microCol[i * 3 + 2] = cb;
    }
    const mStarGeo = new THREE.BufferGeometry();
    mStarGeo.setAttribute('position', new THREE.BufferAttribute(microPos, 3));
    mStarGeo.setAttribute('color', new THREE.BufferAttribute(microCol, 3));

    // Brighter medium deep-cosmos stars (far field r=175..275 for clean scale hierarchy)
    const starCount = isMobileViewport ? 220 : 420;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 175 + Math.random() * 100;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const brightness = 0.72 + Math.random() * 0.28;
      const [cr, cg, cb] = pickStarTempColor(Math.random(), brightness);
      starColors[i * 3] = cr;
      starColors[i * 3 + 1] = cg;
      starColors[i * 3 + 2] = cb;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    // Volumetric 360-degree 3D Milky Way star dust river aligned along the tilted nebula belt
    const mwStarCount = isMobileViewport ? 650 : 1250;
    const mwPositions = new Float32Array(mwStarCount * 3);
    const mwColors = new Float32Array(mwStarCount * 3);
    for (let i = 0; i < mwStarCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const ringRadius = 185 + Math.random() * 75;
      const bandThickness = (Math.random() - 0.5) * (32 + Math.random() * 34);
      mwPositions[i * 3] = Math.cos(theta) * ringRadius;
      mwPositions[i * 3 + 1] = Math.sin(theta + 0.55) * 48 + bandThickness;
      mwPositions[i * 3 + 2] = Math.sin(theta) * ringRadius;

      const b = 0.42 + Math.random() * 0.54;
      const [cr, cg, cb] = pickStarTempColor(Math.random(), b);
      mwColors[i * 3] = cr;
      mwColors[i * 3 + 1] = cg;
      mwColors[i * 3 + 2] = cb;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mwPositions, 3));
    mGeo.setAttribute('color', new THREE.BufferAttribute(mwColors, 3));

    // True-3D spiral galaxy geometry (warm gold/ivory core -> cobalt & violet outer arms)
    const sgCount = isMobileViewport ? 850 : 1700;
    const sgPositions = new Float32Array(sgCount * 3);
    const sgColors = new Float32Array(sgCount * 3);
    const arms = 2;
    const galaxyRadius = 32;
    for (let i = 0; i < sgCount; i++) {
      const r = Math.pow(Math.random(), 1.38) * galaxyRadius;
      const armIndex = i % arms;
      const spinAngle = r * 0.25;
      const branchAngle = (armIndex / arms) * Math.PI * 2;
      const scatter = (Math.random() - 0.5) * (0.45 + r * 0.13);
      const scatterY = (Math.random() - 0.5) * (2.4 * Math.exp(-r * 0.08) + 0.45);

      sgPositions[i * 3] = Math.cos(branchAngle + spinAngle) * r + scatter;
      sgPositions[i * 3 + 1] = scatterY;
      sgPositions[i * 3 + 2] = Math.sin(branchAngle + spinAngle) * r + (Math.random() - 0.5) * 2.0;

      const tNorm = Math.min(1, r / galaxyRadius);
      const intensity = Math.max(0.28, 1.0 - r / (galaxyRadius * 1.15));
      sgColors[i * 3] = intensity * (1.0 - tNorm * 0.34);
      sgColors[i * 3 + 1] = intensity * (0.86 - tNorm * 0.16);
      sgColors[i * 3 + 2] = intensity * (0.72 + tNorm * 0.28);
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(sgPositions, 3));
    gGeo.setAttribute('color', new THREE.BufferAttribute(sgColors, 3));

    // Deterministic 360-degree 4-point diffraction hero stars (like Pin 1 & Pin 4)
    const heroPalette = ['#ffffff', '#9dc7ff', '#e4b8ff', '#ffd3a3'];
    const hStars = Array.from({ length: isMobileViewport ? 10 : 16 }, (_, idx) => {
      const totalHero = isMobileViewport ? 10 : 16;
      const theta = (idx / totalHero) * Math.PI * 2 + (idx % 3) * 0.24;
      const phi = Math.PI * (0.28 + 0.44 * ((idx * 0.6180339887) % 1));
      const rad = 228 + (idx % 4) * 18;
      return {
        position: [
          rad * Math.sin(phi) * Math.cos(theta),
          rad * Math.cos(phi),
          rad * Math.sin(phi) * Math.sin(theta),
        ] as [number, number, number],
        scale: 4.0 + (idx % 4) * 1.5,
        color: heroPalette[idx % heroPalette.length],
        opacity: 0.72 + (idx % 3) * 0.08,
      };
    });

    return {
      starSprite: sprite,
      diffractionStarSprite: diffSprite,
      radialGlowTex: glow,
      microStarGeo: mStarGeo,
      starGeo: sGeo,
      mwGeo: mGeo,
      sgGeo: gGeo,
      heroStars: hStars,
    };
  }, [isMobileViewport]);

  useEffect(() => {
    return () => {
      starSprite.dispose();
      diffractionStarSprite.dispose();
      radialGlowTex.dispose();
      microStarGeo.dispose();
      starGeo.dispose();
      mwGeo.dispose();
      sgGeo.dispose();
    };
  }, [starSprite, diffractionStarSprite, radialGlowTex, microStarGeo, starGeo, mwGeo, sgGeo]);

  // Deep 3-Stage GSAP Gravitational Singularity Plunge Transition
  useEffect(() => {
    let activeTimeline: gsap.core.Timeline | null = null;

    const triggerPull = (targetPlanet: Planet, onHorizonReached?: () => void) => {
      if (activeTimeline) {
        activeTimeline.kill();
        activeTimeline = null;
      }

      isPullingRef.current = true;
      returningToHeroRef.current = true;
      if (controlsRef.current) {
        controlsRef.current.enabled = false;
      }

      const perspectiveCam = camera as THREE.PerspectiveCamera;
      const startPos = perspectiveCam.position.clone();
      const startTarget = controlsRef.current
        ? controlsRef.current.target.clone()
        : _zeroVec.clone();

      const targetLayoutIndex = planets.findIndex((p) => p.id === targetPlanet.id);
      const planetTarget = planetRegistryRef.current.get(targetPlanet.id);
      const focusPoint = new THREE.Vector3(0, 0, 0);
      if (planetTarget) {
        planetTarget.group.getWorldPosition(focusPoint);
      } else if (targetLayoutIndex >= 0 && orbitLayouts[targetLayoutIndex]) {
        const l = orbitLayouts[targetLayoutIndex];
        const a = l.initialAngle + systemClockRef.current * l.angularSpeed;
        focusPoint.set(Math.cos(a) * l.radius, 0, Math.sin(a) * l.radius);
      }
      _stage1EndLook.copy(focusPoint).multiplyScalar(0.18);

      const pullState = {
        approachProgress: 0,
        plungeProgress: 0,
        exitProgress: 0,
        flare: 0,
        fov: perspectiveCam.fov || 45,
        veil: 0,
      };

      const tl = gsap.timeline({
        onComplete: () => {
          activeTimeline = null;
          isPullingRef.current = false;
          returningToHeroRef.current = true;
          if (warpVeilRef.current) {
            warpVeilRef.current.style.opacity = '0';
          }
          perspectiveCam.fov = 45;
          perspectiveCam.updateProjectionMatrix();
          flareRef.current = 0;
        },
      });
      activeTimeline = tl;

      // Stage 1: Swing toward the planet's gravity corridor and skim the accretion rim
      tl.to(
        pullState,
        {
          approachProgress: 1,
          flare: 0.85,
          fov: 58,
          duration: 0.32,
          ease: 'power2.inOut',
          onUpdate: () => {
            perspectiveCam.position.lerpVectors(
              startPos,
              _accretionRimPos,
              pullState.approachProgress
            );
            _lookTmp.lerpVectors(startTarget, _stage1EndLook, pullState.approachProgress);
            perspectiveCam.lookAt(_lookTmp);
            perspectiveCam.fov = pullState.fov;
            perspectiveCam.updateProjectionMatrix();
            flareRef.current = pullState.flare;
          },
        },
        0
      );

      // Stage 2: Deep gravitational freefall straight through the accretion disk into the Event Horizon core
      tl.to(
        pullState,
        {
          plungeProgress: 1,
          flare: 2.8,
          fov: 118,
          veil: 0.94,
          duration: 0.72,
          ease: 'power3.in',
          onUpdate: () => {
            perspectiveCam.position.lerpVectors(
              _accretionRimPos,
              _singularityCorePos,
              pullState.plungeProgress
            );
            _lookTmp.lerpVectors(_stage1EndLook, _deepCoreLook, pullState.plungeProgress);
            perspectiveCam.lookAt(_lookTmp);
            perspectiveCam.fov = pullState.fov;
            perspectiveCam.updateProjectionMatrix();
            flareRef.current = pullState.flare;
            if (warpVeilRef.current) {
              const veilVal = Math.max(0, (pullState.plungeProgress - 0.35) / 0.65) * 0.94;
              warpVeilRef.current.style.opacity = veilVal.toFixed(3);
            }
          },
        },
        0.32
      );

      // Horizon crossing: trigger smooth scroll transition to #projects at peak singularity
      tl.call(
        () => {
          perspectiveCam.position.copy(_singularityExitPos);
          perspectiveCam.lookAt(_singularityExitLook);
          if (controlsRef.current) {
            controlsRef.current.target.copy(_singularityExitLook);
          }
          if (onHorizonReached) {
            onHorizonReached();
          } else {
            onSelectRef.current(targetPlanet, false);
          }
        },
        undefined,
        1.0
      );

      // Stage 3: Emerge on the far side of the black hole facing the Milky Way & Second Spiral Galaxy
      tl.to(
        pullState,
        {
          exitProgress: 1,
          flare: 0,
          fov: 45,
          veil: 0,
          duration: 0.62,
          ease: 'power2.out',
          onUpdate: () => {
            perspectiveCam.fov = pullState.fov;
            perspectiveCam.updateProjectionMatrix();
            flareRef.current = pullState.flare;
            if (warpVeilRef.current) {
              warpVeilRef.current.style.opacity = pullState.veil.toFixed(3);
            }
            const maxScroll = Math.max(
              1,
              document.documentElement.scrollHeight - window.innerHeight
            );
            smoothedScrollRef.current = Math.min(1, Math.max(0, window.scrollY / maxScroll));
          },
        },
        1.04
      );
    };

    triggerSingularityPullRef.current = triggerPull;
    if (controllerRef) {
      controllerRef.current = {
        plungeToProjects: triggerPull,
      };
    }

    return () => {
      if (activeTimeline) {
        activeTimeline.kill();
      }
      triggerSingularityPullRef.current = null;
      if (controllerRef) {
        controllerRef.current = null;
      }
    };
  }, [camera, controllerRef, orbitLayouts, planets, triggerSingularityPullRef, warpVeilRef]);

  // Multi-galaxy scroll-driven flight + rock-solid return to hero framing when scrolling back up
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    if (!isPullingRef.current) {
      systemClockRef.current += delta;
    }

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const rawScrollRatio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    smoothedScrollRef.current = THREE.MathUtils.damp(
      smoothedScrollRef.current,
      rawScrollRatio,
      5.2,
      delta
    );

    const heroVisibility = Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.56));
    heroVisibilityRef.current = heroVisibility;

    if (labelsContainerRef.current) {
      labelsContainerRef.current.style.opacity = heroVisibility.toFixed(3);
      labelsContainerRef.current.style.pointerEvents = heroVisibility > 0.25 ? 'auto' : 'none';
    }

    const controls = controlsRef.current;

    if (!isPullingRef.current) {
      if (rawScrollRatio > 0.004 || smoothedScrollRef.current > 0.008) {
        returningToHeroRef.current = true;
        const s = smoothedScrollRef.current;
        _scrollCamTargetPos.set(
          s * 14,
          heroCamPos.y - s * (heroCamPos.y - 1.0),
          heroCamPos.z - s * 135
        );
        _scrollLookTarget.set(s * 16, -s * 8.5, -s * 110);
        camera.position.lerp(_scrollCamTargetPos, 1 - Math.exp(-5.8 * delta));
        if (controls) {
          controls.target.lerp(_scrollLookTarget, 1 - Math.exp(-5.8 * delta));
          controls.enabled = false;
          camera.lookAt(controls.target);
        } else {
          camera.lookAt(_scrollLookTarget);
        }
      } else if (returningToHeroRef.current) {
        camera.position.lerp(heroCamPos, 1 - Math.exp(-7.2 * delta));
        if (controls) {
          controls.target.lerp(_zeroVec, 1 - Math.exp(-7.2 * delta));
          controls.enabled = false;
          camera.lookAt(controls.target);
        } else {
          camera.lookAt(_zeroVec);
        }
        const distPos = camera.position.distanceTo(heroCamPos);
        const distTarget = controls ? controls.target.length() : 0;
        if (distPos < 0.08 && distTarget < 0.05) {
          camera.position.copy(heroCamPos);
          camera.lookAt(_zeroVec);
          if (controls) {
            controls.target.copy(_zeroVec);
            controls.enabled = true;
            controls.update();
          }
          returningToHeroRef.current = false;
        }
      } else if (controls) {
        controls.enabled = true;
        controls.update();
      }
    }

    if (cosmosBackdropRef.current && !isPullingRef.current) {
      // Smooth 360-degree galactic rotation + subtle pointer parallax depth
      cosmosBackdropRef.current.rotation.y += delta * 0.022;
      cosmosBackdropRef.current.rotation.x = THREE.MathUtils.damp(
        cosmosBackdropRef.current.rotation.x,
        pointerParallaxRef.current.y * 0.045,
        3.2,
        delta
      );
      cosmosBackdropRef.current.rotation.z = THREE.MathUtils.damp(
        cosmosBackdropRef.current.rotation.z,
        -pointerParallaxRef.current.x * 0.035,
        3.2,
        delta
      );
    }
    if (secondGalaxyRef.current) {
      secondGalaxyRef.current.rotation.y += delta * 0.045;
    }
    if (starFieldRef.current) {
      starFieldRef.current.rotation.y += delta * 0.006;
    }
  });

  return (
    <>
      {/* Pure Monochrome & Planetary Lighting Rig */}
      <pointLight position={[0, 1.5, 0]} color={0xffffff} intensity={30} distance={150} decay={0.8} />
      <hemisphereLight args={[0xe4e4e7, 0x121216, 0.85]} />
      <directionalLight position={[-24, 18, -30]} color={0xffffff} intensity={1.15} />

      {/* Interactive 360-Degree Minimalist Deep-Space Skybox & True-3D Distant Galaxies */}
      <group ref={cosmosBackdropRef}>
        {/* Zero-Byte Infinite-Resolution 360 GPU Nebula & Dark Dust SkyDome */}
        <CosmicDeepFieldDome isLowCost={isSoftwareGl || isMobileViewport} />

        {/* Distant Razor-Sharp Pinpoint Micro-Stars */}
        <points geometry={microStarGeo}>
          <pointsMaterial
            size={0.34}
            map={starSprite}
            vertexColors
            transparent
            opacity={0.76}
            sizeAttenuation
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>

        {/* Deep Cosmos Multi-Temperature Luminous Stars */}
        <points ref={starFieldRef} geometry={starGeo}>
          <pointsMaterial
            size={0.62}
            map={starSprite}
            vertexColors
            transparent
            opacity={0.92}
            sizeAttenuation
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>

        {/* 4-Point Astrophotography Diffraction Hero Stars Distributed Around 360° */}
        {heroStars.map((star, idx) => (
          <sprite key={idx} position={star.position} scale={[star.scale, star.scale, 1]}>
            <spriteMaterial
              map={diffractionStarSprite}
              color={star.color}
              transparent
              opacity={star.opacity}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        ))}

        {/* 360 Volumetric Star River */}
        <points geometry={mwGeo} rotation={[0.24, 0, -0.34]}>
          <pointsMaterial
            size={0.32}
            map={starSprite}
            vertexColors
            transparent
            opacity={0.62}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>

        {/* True-3D Distant Spiral Galaxies Distributed Around All 360 Degrees */}
        {/* 1. Primary Distant Spiral Galaxy (revealed prominently during scroll flight) */}
        <group ref={secondGalaxyRef} position={[16, -9, -112]} rotation={[0.92, 0, -0.35]}>
          <points geometry={sgGeo}>
            <pointsMaterial
              size={0.44}
              map={starSprite}
              vertexColors
              transparent
              opacity={0.9}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
          <sprite scale={[22, 22, 1]}>
            <spriteMaterial
              map={radialGlowTex}
              color="#ffdcb8"
              transparent
              opacity={0.58}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>

        {/* 2. Right-Flank Tilted Sapphire-Violet 3D Spiral */}
        <group position={[126, 22, -74]} rotation={[1.18, 0.42, -0.58]} scale={[0.88, 0.88, 0.88]}>
          <points geometry={sgGeo}>
            <pointsMaterial
              size={0.4}
              map={starSprite}
              color="#9bc4ff"
              vertexColors
              transparent
              opacity={0.68}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
          <sprite scale={[18, 18, 1]}>
            <spriteMaterial
              map={radialGlowTex}
              color="#a8b8ff"
              transparent
              opacity={0.46}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>

        {/* 3. Rear-Left Edge-On Warm Amber-Copper 3D Disk */}
        <group position={[-132, -16, 82]} rotation={[1.46, -0.25, 0.32]} scale={[0.95, 0.42, 0.95]}>
          <points geometry={sgGeo}>
            <pointsMaterial
              size={0.38}
              map={starSprite}
              color="#f2c49b"
              vertexColors
              transparent
              opacity={0.65}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
          <sprite scale={[20, 12, 1]}>
            <spriteMaterial
              map={radialGlowTex}
              color="#f5c093"
              transparent
              opacity={0.48}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>

        {/* 4. Rear-Right High-Elevation Amethyst-Blue 3D Spiral */}
        <group position={[38, 42, 146]} rotation={[0.68, -0.8, 0.24]} scale={[0.82, 0.82, 0.82]}>
          <points geometry={sgGeo}>
            <pointsMaterial
              size={0.4}
              map={starSprite}
              color="#d1a8ff"
              vertexColors
              transparent
              opacity={0.64}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
          <sprite scale={[17, 17, 1]}>
            <spriteMaterial
              map={radialGlowTex}
              color="#c89eff"
              transparent
              opacity={0.44}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>
      </group>

      {/* Central Monochrome Black Hole */}
      <CentralBlackHole
        isMobileViewport={isMobileViewport}
        starSprite={starSprite}
        flareRef={flareRef}
      />

      {/* Dynamic Colored Photorealistic Equirectangular PBR Planets (Mathematically Non-Overlapping) */}
      <group>
        {planets.map((planet, idx) => (
          <PlanetOrbitNode
            key={planet.id}
            planet={planet}
            index={idx}
            layout={orbitLayouts[idx]}
            isActive={activePlanetId === planet.id}
            isPullingRef={isPullingRef}
            heroVisibilityRef={heroVisibilityRef}
            systemClockRef={systemClockRef}
            hoveredPlanetIdRef={hoveredPlanetIdRef}
            planetRegistryRef={planetRegistryRef}
            labelElRef={labelRefs}
          />
        ))}
      </group>
    </>
  );
}

export function CosmicUniverseCanvas({
  planets,
  ownerName,
  activePlanetId,
  controllerRef,
  onSelectPlanet,
}: CosmicUniverseCanvasProps) {
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const warpVeilRef = useRef<HTMLDivElement | null>(null);
  const triggerSingularityPullRef = useRef<
    ((planet: Planet, onHorizonReached?: () => void) => void) | null
  >(null);

  const [webglFailed, setWebglFailed] = useState(false);

  const { isSoftwareGl, isMobileViewport } = useMemo(() => {
    if (typeof window === 'undefined') {
      return { isSoftwareGl: false, isMobileViewport: false };
    }
    return {
      isSoftwareGl: detectSoftwareWebGL(),
      isMobileViewport: window.innerWidth < 768,
    };
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !hasWebGLSupport()) {
      setWebglFailed(true);
    }
  }, []);

  const handleLabelClick = (planet: Planet) => {
    onSelectPlanet(planet, true);
  };

  if (webglFailed) {
    return (
      <Universe2DFallback
        planets={planets}
        ownerName={ownerName}
        onSelectPlanet={(planet) => onSelectPlanet(planet, false)}
      />
    );
  }

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-black">
      <Canvas
        camera={{ fov: 45, near: 0.1, far: 720, position: [0, 22, 58] }}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
        }}
        className="w-full h-full"
      >
        <UniverseScene
          planets={planets}
          activePlanetId={activePlanetId}
          isSoftwareGl={isSoftwareGl}
          isMobileViewport={isMobileViewport}
          labelRefs={labelRefs}
          labelsContainerRef={labelsContainerRef}
          warpVeilRef={warpVeilRef}
          controllerRef={controllerRef}
          triggerSingularityPullRef={triggerSingularityPullRef}
          onSelectPlanet={onSelectPlanet}
        />
      </Canvas>

      {/* Monochrome Gravitational Singularity Transition Veil */}
      <div
        ref={warpVeilRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 opacity-0 transition-opacity duration-200"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.22) 32%, rgba(0,0,0,0.88) 72%)',
        }}
      />

      {/* Always-visible Job Titles directly above each orbiting planet (no planet names or dots) */}
      <div
        ref={labelsContainerRef}
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-300"
      >
        {planets.map((planet, index) => {
          const isActive = activePlanetId === planet.id;
          const lineColor = resolvePlanetColor(planet.color, index);
          return (
            <button
              key={planet.id}
              ref={(el) => {
                labelRefs.current[index] = el;
              }}
              type="button"
              onClick={() => handleLabelClick(planet)}
              className="pointer-events-auto group fixed top-0 left-0 flex flex-col items-center text-center focus-visible:outline-none opacity-0"
              style={{ willChange: 'transform, opacity' }}
            >
              <span
                className={`font-display text-xs sm:text-base md:text-lg font-medium leading-tight max-w-[132px] sm:max-w-none sm:whitespace-nowrap tracking-wide transition-colors drop-shadow-[0_2px_10px_rgba(0,0,0,0.98)] ${
                  isActive
                    ? 'text-white underline underline-offset-4'
                    : 'text-zinc-100 group-hover:text-white'
                }`}
              >
                {planet.jobTitle}
              </span>
              <span
                className="mt-1 sm:mt-1.5 h-3 sm:h-4 w-[1px] transition-opacity opacity-65 group-hover:opacity-100"
                style={{
                  background: `linear-gradient(to bottom, ${lineColor}, transparent)`,
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

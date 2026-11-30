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

const MILKY_WAY_TEXTURE_URL = '/src/assets/images/milky_way_monochrome_1796040719436.jpg';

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
    float division = 1.0 - 0.72 * exp(-pow((t - 0.56) * 28.0, 2.0));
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

const BLACK_HOLE_DISK_OUTER_RADIUS = 9.2;
const CORE_SAFETY_GAP = 1.25;
const ORBIT_AIR_GAP = 1.15;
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
function computeSystemOrbitLayouts(planets: Planet[]): OrbitLayout[] {
  const total = planets.length;
  if (total === 0) return [];

  const scaleFactor =
    total <= 5 ? 1.0 : Math.max(0.62, 1 / (1 + (total - 5) * 0.085));

  const layouts: OrbitLayout[] = [];

  for (let i = 0; i < total; i++) {
    const p = planets[i];
    const rawSize = typeof p.size === 'number' && p.size > 0 ? p.size : 1.45;
    const size = Math.min(1.85, Math.max(0.95, rawSize * scaleFactor));
    const boundingRadius = size * (p.hasRings ? 1.55 : 1.15);

    const radius =
      i === 0
        ? BLACK_HOLE_DISK_OUTER_RADIUS + CORE_SAFETY_GAP + boundingRadius
        : layouts[i - 1].radius +
          layouts[i - 1].boundingRadius +
          boundingRadius +
          ORBIT_AIR_GAP;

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
            float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 3.0);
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
        _planetWorldPos.y += planetSize * 1.45;
        _projVec.copy(_planetWorldPos).project(camera);

        const inFront = _projVec.z < 1 && _projVec.z > -1;
        const sx = ((_projVec.x + 1) / 2) * viewport.width;
        const sy = ((-_projVec.y + 1) / 2) * viewport.height;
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
 * High-resolution monochrome Milky Way backdrop loaded via R3F TextureLoader.
 */
function MilkyWayPanorama() {
  const { gl } = useThree();
  const rawTex = useLoader(THREE.TextureLoader, MILKY_WAY_TEXTURE_URL);

  const shaderMat = useMemo(() => {
    const tex = rawTex.clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;

    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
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
        varying vec2 vUv;
        void main() {
          vec3 rgb = texture2D(uMap, vUv).rgb;
          float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
          vec2 centered = (vUv - 0.5) * 2.0;
          float vignette = (1.0 - smoothstep(0.45, 1.0, abs(centered.x))) * (1.0 - smoothstep(0.38, 1.0, abs(centered.y)));
          float alpha = pow(luma, 1.15) * vignette * 0.72;
          gl_FragColor = vec4(vec3(luma), alpha);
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

  return (
    <mesh position={[-14, 14, -120]} rotation={[0, 0, 0.28]} material={shaderMat}>
      <planeGeometry args={[240, 135]} />
    </mesh>
  );
}

/**
 * Central Monochrome Black Hole + Relativistic Accretion Disk + Lensed Back-Arc.
 */
function CentralBlackHole({
  isMobileViewport,
  starSprite,
  flareRef,
}: {
  isMobileViewport: boolean;
  starSprite: THREE.CanvasTexture;
  flareRef: React.MutableRefObject<number>;
}) {
  const { camera } = useThree();
  const lensedArcRef = useRef<THREE.Mesh | null>(null);
  const dustRef = useRef<THREE.Points | null>(null);

  const photonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFlare: { value: 0 },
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
          uniform float uTime;
          uniform float uFlare;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float ndotv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
            float rim = pow(1.0 - ndotv, 4.4);
            float pulse = 0.94 + 0.06 * sin(uTime * 1.2);
            vec3 col = mix(vec3(0.75), vec3(1.0), smoothstep(0.35, 0.95, rim));
            float alpha = clamp(rim * (1.35 + uFlare * 0.9) * pulse, 0.0, 0.98);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const diskMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFlare: { value: 0 },
        },
        vertexShader: `
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFlare;
          varying vec3 vLocalPos;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }

          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          void main() {
            float r = length(vLocalPos.xy);
            float normR = clamp((r - 3.35) / 5.85, 0.0, 1.0);
            float angle = atan(vLocalPos.y, vLocalPos.x);

            float swirl = angle + (4.5 / (normR + 0.35)) - uTime * (1.1 - normR * 0.55);
            float streak1 = noise(vec2(normR * 12.0, swirl * 2.2));
            float streak2 = noise(vec2(normR * 26.0 - uTime * 0.25, swirl * 4.5));
            float bands = smoothstep(0.18, 0.92, streak1 * 0.62 + streak2 * 0.38);
            float filaments = 0.74 + 0.26 * sin(normR * 54.0 - uTime * 1.0 + streak1 * 3.0);

            vec3 coreHot = vec3(1.0);
            vec3 midSilver = vec3(0.76);
            vec3 outerAsh = vec3(0.24);
            vec3 col = mix(coreHot, midSilver, smoothstep(0.0, 0.44, normR));
            col = mix(col, outerAsh, smoothstep(0.44, 0.95, normR));

            float doppler = 0.84 + 0.26 * cos(angle + 0.6);
            float innerFade = smoothstep(0.0, 0.08, normR);
            float outerFade = 1.0 - smoothstep(0.55, 1.0, normR);
            float alpha = innerFade * outerFade * bands * filaments * (0.88 + uFlare * 0.4);

            gl_FragColor = vec4(col * doppler * (1.18 + uFlare * 0.9), alpha);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const lensedArcMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFlare: { value: 0 },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFlare;
          varying vec3 vPos;
          void main() {
            float r = length(vPos.xy);
            float t = clamp((r - 3.32) / 1.68, 0.0, 1.0);
            float angle = atan(vPos.y, vPos.x);
            float wave = 0.80 + 0.20 * sin(angle * 6.0 - uTime * 1.4);
            float radial = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.32, 1.0, t));
            vec3 col = mix(vec3(1.0), vec3(0.65), t);
            gl_FragColor = vec4(col, radial * wave * (0.48 + uFlare * 0.42));
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const dustGeo = useMemo(() => {
    const dustCount = isMobileViewport ? 280 : 540;
    const positions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const radius = 3.8 + Math.random() * 6.2;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.32;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [isMobileViewport]);

  useEffect(() => {
    return () => {
      photonMat.dispose();
      diskMat.dispose();
      lensedArcMat.dispose();
      dustGeo.dispose();
    };
  }, [photonMat, diskMat, lensedArcMat, dustGeo]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.08);
    const elapsed = state.clock.getElapsedTime();
    const flare = flareRef.current;

    photonMat.uniforms.uTime.value = elapsed;
    photonMat.uniforms.uFlare.value = flare;

    diskMat.uniforms.uTime.value = elapsed;
    diskMat.uniforms.uFlare.value = flare;

    lensedArcMat.uniforms.uTime.value = elapsed;
    lensedArcMat.uniforms.uFlare.value = flare;

    if (lensedArcRef.current) {
      lensedArcRef.current.quaternion.copy(camera.quaternion);
    }
    if (dustRef.current) {
      dustRef.current.rotation.y += delta * 0.18;
    }
  });

  return (
    <group>
      {/* Event Horizon Sphere */}
      <mesh>
        <sphereGeometry args={[3.05, 84, 84]} />
        <meshBasicMaterial color={0x000000} />
      </mesh>

      {/* Photon Rim */}
      <mesh material={photonMat}>
        <sphereGeometry args={[3.45, 84, 84]} />
      </mesh>

      {/* Accretion Disk */}
      <mesh rotation={[-Math.PI * 0.44, 0.16, 0]} material={diskMat}>
        <ringGeometry args={[3.35, 9.2, 160, 12]} />
      </mesh>

      {/* Gravitational Lensed Back-Arc */}
      <mesh ref={lensedArcRef} material={lensedArcMat}>
        <ringGeometry args={[3.32, 5.0, 128, 4]} />
      </mesh>

      {/* Accretion Dust */}
      <points ref={dustRef} geometry={dustGeo} rotation={[0, 0, 0.16]}>
        <pointsMaterial
          color={0xffffff}
          map={starSprite}
          size={0.16}
          transparent
          opacity={0.52}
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

  const starFieldRef = useRef<THREE.Points | null>(null);
  const secondGalaxyRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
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

  const orbitLayouts = useMemo(() => computeSystemOrbitLayouts(planets), [planets]);

  const maxOrbitExtent = useMemo(() => {
    if (orbitLayouts.length === 0) return 24;
    const outer = orbitLayouts[orbitLayouts.length - 1];
    return outer.radius + outer.boundingRadius;
  }, [orbitLayouts]);

  // Responsive hero camera framing derived mathematically from maxOrbitExtent & viewport aspect
  const heroCamPos = useMemo(() => {
    const aspect = viewport.width / Math.max(1, viewport.height);
    const fovRad = THREE.MathUtils.degToRad(45);
    const tanHalfFov = Math.tan(fovRad * 0.5);
    const effectiveSpan = Math.min(Math.max(aspect, 0.55), 1.65);
    const requiredDist = Math.max(
      46,
      (maxOrbitExtent + 2.2) / (tanHalfFov * effectiveSpan * 0.88)
    );
    return new THREE.Vector3(0, requiredDist * 0.33, requiredDist * 0.94);
  }, [viewport.width, viewport.height, maxOrbitExtent]);

  // RoomEnvironment IBL + Fog setup
  useEffect(() => {
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.0038);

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

  // OrbitControls (zoom disabled so page scroll stays responsive)
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minDistance = Math.max(24, heroCamPos.length() * 0.45);
    controls.maxDistance = Math.max(120, heroCamPos.length() * 1.6);
    controls.maxPolarAngle = Math.PI * 0.68;
    controls.minPolarAngle = Math.PI * 0.2;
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

  // Pre-generated procedural textures & star geometries
  const { starSprite, radialGlowTex, starGeo, mwGeo, sgGeo } = useMemo(() => {
    const sprite = createCircularStarSprite();
    const glow = createRadialGlowTexture();

    // Global deep cosmos stars
    const starCount = isMobileViewport ? 1200 : 2400;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 65 + Math.random() * 195;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const brightness = 0.6 + Math.random() * 0.4;
      starColors[i * 3] = brightness;
      starColors[i * 3 + 1] = brightness;
      starColors[i * 3 + 2] = brightness;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    // Volumetric 3D Milky Way star river
    const mwStarCount = isMobileViewport ? 1400 : 3000;
    const mwPositions = new Float32Array(mwStarCount * 3);
    const mwColors = new Float32Array(mwStarCount * 3);
    for (let i = 0; i < mwStarCount; i++) {
      const t = (Math.random() - 0.5) * 220;
      const spreadY = (Math.random() - 0.5) * (16 + Math.random() * 20);
      const spreadZ = -40 - Math.random() * 115;
      mwPositions[i * 3] = t;
      mwPositions[i * 3 + 1] = t * 0.28 + spreadY + 8;
      mwPositions[i * 3 + 2] = spreadZ;

      const b = 0.45 + Math.random() * 0.55;
      mwColors[i * 3] = b;
      mwColors[i * 3 + 1] = b;
      mwColors[i * 3 + 2] = b;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mwPositions, 3));
    mGeo.setAttribute('color', new THREE.BufferAttribute(mwColors, 3));

    // Second distant spiral galaxy
    const sgCount = isMobileViewport ? 1300 : 2800;
    const sgPositions = new Float32Array(sgCount * 3);
    const sgColors = new Float32Array(sgCount * 3);
    const arms = 2;
    const galaxyRadius = 34;
    for (let i = 0; i < sgCount; i++) {
      const r = Math.pow(Math.random(), 1.35) * galaxyRadius;
      const armIndex = i % arms;
      const spinAngle = r * 0.24;
      const branchAngle = (armIndex / arms) * Math.PI * 2;
      const scatter = (Math.random() - 0.5) * (0.45 + r * 0.14);
      const scatterY = (Math.random() - 0.5) * (2.6 * Math.exp(-r * 0.08) + 0.5);

      sgPositions[i * 3] = Math.cos(branchAngle + spinAngle) * r + scatter;
      sgPositions[i * 3 + 1] = scatterY;
      sgPositions[i * 3 + 2] = Math.sin(branchAngle + spinAngle) * r + (Math.random() - 0.5) * 2.2;

      const intensity = Math.max(0.28, 1.0 - r / (galaxyRadius * 1.15));
      sgColors[i * 3] = intensity;
      sgColors[i * 3 + 1] = intensity;
      sgColors[i * 3 + 2] = intensity;
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(sgPositions, 3));
    gGeo.setAttribute('color', new THREE.BufferAttribute(sgColors, 3));

    return {
      starSprite: sprite,
      radialGlowTex: glow,
      starGeo: sGeo,
      mwGeo: mGeo,
      sgGeo: gGeo,
    };
  }, [isMobileViewport]);

  useEffect(() => {
    return () => {
      starSprite.dispose();
      radialGlowTex.dispose();
      starGeo.dispose();
      mwGeo.dispose();
      sgGeo.dispose();
    };
  }, [starSprite, radialGlowTex, starGeo, mwGeo, sgGeo]);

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

    if (secondGalaxyRef.current) {
      secondGalaxyRef.current.rotation.y += delta * 0.04;
    }
    if (starFieldRef.current) {
      starFieldRef.current.rotation.y += delta * 0.005;
    }
  });

  return (
    <>
      {/* Pure Monochrome & Planetary Lighting Rig */}
      <pointLight position={[0, 1.5, 0]} color={0xffffff} intensity={30} distance={150} decay={0.8} />
      <hemisphereLight args={[0xe4e4e7, 0x121216, 0.85]} />
      <directionalLight position={[-24, 18, -30]} color={0xffffff} intensity={1.15} />

      {/* Deep Cosmos Starfield */}
      <points ref={starFieldRef} geometry={starGeo}>
        <pointsMaterial
          size={0.44}
          map={starSprite}
          alphaTest={0.02}
          vertexColors
          transparent
          opacity={0.88}
          sizeAttenuation
          depthWrite={false}
        />
      </points>

      {/* Milky Way Galactic Band + 3D Volumetric Star River */}
      <group>
        <Suspense fallback={null}>
          <MilkyWayPanorama />
        </Suspense>
        <points geometry={mwGeo}>
          <pointsMaterial
            size={0.36}
            map={starSprite}
            vertexColors
            transparent
            opacity={0.78}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>

      {/* Second Distant Spiral Galaxy */}
      <group ref={secondGalaxyRef} position={[16, -9, -112]} rotation={[0.92, 0, -0.35]}>
        <points geometry={sgGeo}>
          <pointsMaterial
            size={0.42}
            map={starSprite}
            vertexColors
            transparent
            opacity={0.92}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
        <sprite scale={[22, 22, 1]}>
          <spriteMaterial
            map={radialGlowTex}
            transparent
            opacity={0.72}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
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
        camera={{ fov: 45, near: 0.1, far: 420, position: [0, 22, 58] }}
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

      {/* Always-visible Job Titles directly above each orbiting planet (no planet names) */}
      <div
        ref={labelsContainerRef}
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-300"
      >
        {planets.map((planet, index) => {
          const isActive = activePlanetId === planet.id;
          const dotColor = resolvePlanetColor(planet.color, index);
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
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0 transition-transform group-hover:scale-125"
                  style={{
                    backgroundColor: dotColor,
                    boxShadow: `0 0 10px ${dotColor}`,
                  }}
                />
                <span
                  className={`font-display text-sm sm:text-base md:text-lg font-medium whitespace-nowrap tracking-wide transition-colors drop-shadow-[0_2px_10px_rgba(0,0,0,0.98)] ${
                    isActive
                      ? 'text-white underline underline-offset-4'
                      : 'text-zinc-100 group-hover:text-white'
                  }`}
                >
                  {planet.jobTitle}
                </span>
              </span>
              <span
                className="mt-1.5 h-4 w-[1px] transition-opacity opacity-65 group-hover:opacity-100"
                style={{
                  background: `linear-gradient(to bottom, ${dotColor}, transparent)`,
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

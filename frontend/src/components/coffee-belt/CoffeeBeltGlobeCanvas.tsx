import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, GeoJsonProperties, Geometry, Position } from 'geojson';
import landAtlas from 'world-atlas/land-110m.json';
import {
  ARBITER_SHOP_COORDS,
  COFFEE_BELT_LAT,
  latLngToVector3,
  type GeoCoord,
  type MappedBeanOrigin,
} from '@/lib/coffeeBeltGeo';

export interface CoffeeBeltGlobeCanvasProps {
  origins: MappedBeanOrigin[];
  selectedBeanId: number | null;
  focusTarget: GeoCoord | null;
  focusSeq: number;
  autoRotate: boolean;
  zoom: number;
  onSelectBean: (origin: MappedBeanOrigin) => void;
  onUserInteract?: () => void;
  onUnavailable?: () => void;
}

interface HoveredTooltip {
  x: number;
  y: number;
  name: string;
  location: string;
  elevation: string | null;
  isToday: boolean;
  isShop?: boolean;
}

interface ArcAnimEntry {
  curve: THREE.CubicBezierCurve3;
  bead: THREE.Mesh;
  speed: number;
  offset: number;
}

interface PulseRingEntry {
  mesh: THREE.Mesh;
  baseScale: number;
  phase: number;
}

const GLOBE_RADIUS = 1;
const MIN_PITCH = -0.82;
const MAX_PITCH = 0.82;

function normalizeAngleDelta(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function projectToTexture(lng: number, lat: number, width: number, height: number): [number, number] {
  const x = ((lng + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return [x, y];
}

function drawPolygonRings(
  ctx: CanvasRenderingContext2D,
  rings: Position[][],
  width: number,
  height: number,
) {
  for (const ring of rings) {
    if (ring.length === 0) continue;
    let prevLng = ring[0][0];
    const [sx, sy] = projectToTexture(ring[0][0], ring[0][1], width, height);
    ctx.moveTo(sx, sy);
    for (let i = 1; i < ring.length; i++) {
      const [lng, lat] = ring[i];
      const [px, py] = projectToTexture(lng, lat, width, height);
      // Avoid horizontal streaks across the antimeridian (±180°)
      if (Math.abs(lng - prevLng) > 180) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
      prevLng = lng;
    }
    ctx.closePath();
  }
}

function traceLandFeatures(
  ctx: CanvasRenderingContext2D,
  land: FeatureCollection<Geometry, GeoJsonProperties>,
  width: number,
  height: number,
) {
  ctx.beginPath();
  for (const feat of land.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      drawPolygonRings(ctx, geom.coordinates, width, height);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        drawPolygonRings(ctx, poly, width, height);
      }
    }
  }
}

function buildEarthTexture(): THREE.CanvasTexture {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Deep dark-emerald ocean background
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#040c08');
  oceanGrad.addColorStop(0.32, '#071610');
  oceanGrad.addColorStop(0.5, '#0a2017');
  oceanGrad.addColorStop(0.68, '#071610');
  oceanGrad.addColorStop(1, '#040c08');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Coffee Belt corridor soft highlight
  const [, beltTop] = projectToTexture(0, COFFEE_BELT_LAT, width, height);
  const [, beltBottom] = projectToTexture(0, -COFFEE_BELT_LAT, width, height);
  const beltGrad = ctx.createLinearGradient(0, beltTop, 0, beltBottom);
  beltGrad.addColorStop(0, 'rgba(16, 185, 129, 0.04)');
  beltGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.14)');
  beltGrad.addColorStop(1, 'rgba(16, 185, 129, 0.04)');
  ctx.fillStyle = beltGrad;
  ctx.fillRect(0, beltTop, width, beltBottom - beltTop);

  // Subtle lat/lng graticule lines
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let lng = -180; lng <= 180; lng += 30) {
    const [x] = projectToTexture(lng, 0, width, height);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const [, y] = projectToTexture(0, lat, width, height);
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  const topology = landAtlas as unknown as Topology<{ land: GeometryCollection }>;
  const land = feature(topology, topology.objects.land) as FeatureCollection<Geometry, GeoJsonProperties>;

  // Base continents outside the Coffee Belt
  traceLandFeatures(ctx, land, width, height);
  ctx.fillStyle = '#122c21';
  ctx.fill();
  ctx.strokeStyle = 'rgba(74, 148, 114, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Brighter emerald land styling inside the Coffee Belt (23.5°N – 23.5°S)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, beltTop, width, beltBottom - beltTop);
  ctx.clip();
  traceLandFeatures(ctx, land, width, height);
  const landBeltGrad = ctx.createLinearGradient(0, beltTop, 0, beltBottom);
  landBeltGrad.addColorStop(0, '#185437');
  landBeltGrad.addColorStop(0.5, '#216e47');
  landBeltGrad.addColorStop(1, '#185437');
  ctx.fillStyle = landBeltGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Crisp Tropic of Cancer & Capricorn dashed lines
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, beltTop);
  ctx.lineTo(width, beltTop);
  ctx.moveTo(0, beltBottom);
  ctx.lineTo(width, beltBottom);
  ctx.stroke();

  // Equator subtle line
  const [, eqY] = projectToTexture(0, 0, width, height);
  ctx.setLineDash([5, 9]);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(width, eqY);
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function buildLatitudeRing(latDeg: number, radius: number, color: number, opacity: number): THREE.Line {
  const pts: THREE.Vector3[] = [];
  for (let lng = -180; lng <= 180; lng += 3) {
    const [x, y, z] = latLngToVector3(latDeg, lng, radius);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geo, mat);
}

function orientAlongNormal(obj: THREE.Object3D, normal: THREE.Vector3) {
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
}

function createGreatCircleCurve(fromLat: number, fromLng: number, toLat: number, toLng: number): THREE.CubicBezierCurve3 {
  const p0 = new THREE.Vector3(...latLngToVector3(fromLat, fromLng, GLOBE_RADIUS + 0.008));
  const p3 = new THREE.Vector3(...latLngToVector3(toLat, toLng, GLOBE_RADIUS + 0.008));

  const angle = p0.angleTo(p3);
  const arcHeight = 1 + Math.min(0.46, Math.max(0.12, angle * 0.28));

  const c1 = p0.clone().lerp(p3, 0.33).normalize().multiplyScalar(arcHeight);
  const c2 = p0.clone().lerp(p3, 0.67).normalize().multiplyScalar(arcHeight);

  return new THREE.CubicBezierCurve3(p0, c1, c2, p3);
}

function disposeGroupContents(group: THREE.Group) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) m.dispose();
    }
  });
  group.clear();
}

export default function CoffeeBeltGlobeCanvas({
  origins,
  selectedBeanId,
  focusTarget,
  focusSeq,
  autoRotate,
  zoom,
  onSelectBean,
  onUserInteract,
  onUnavailable,
}: CoffeeBeltGlobeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<HoveredTooltip | null>(null);

  const originsRef = useRef(origins);
  originsRef.current = origins;
  const onSelectRef = useRef(onSelectBean);
  onSelectRef.current = onSelectBean;
  const onInteractRef = useRef(onUserInteract);
  onInteractRef.current = onUserInteract;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const dynamicLayerRef = useRef<THREE.Group | null>(null);
  const hitMeshesRef = useRef<THREE.Mesh[]>([]);
  const arcEntriesRef = useRef<ArcAnimEntry[]>([]);
  const pulseRingsRef = useRef<PulseRingEntry[]>([]);
  const targetRotRef = useRef<{ pitch: number; spin: number } | null>(null);
  const currentRotRef = useRef<{ pitch: number; spin: number }>({
    pitch: (10.5 * Math.PI) / 180,
    spin: -Math.PI / 2 - (106 * Math.PI) / 180,
  });
  const rebuildMarkersRef = useRef<(() => void) | null>(null);

  // Trigger smooth camera fly-to whenever focusTarget / focusSeq changes
  useEffect(() => {
    if (!focusTarget) return;
    const latRad = (focusTarget.lat * Math.PI) / 180;
    const lngRad = (focusTarget.lng * Math.PI) / 180;
    targetRotRef.current = {
      pitch: Math.max(MIN_PITCH, Math.min(MAX_PITCH, latRad)),
      spin: -Math.PI / 2 - lngRad,
    };
  }, [focusTarget, focusSeq]);

  // Rebuild dynamic markers/arcs whenever origins or selectedBeanId change
  useEffect(() => {
    rebuildMarkersRef.current?.();
  }, [origins, selectedBeanId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onUnavailable?.();
      return;
    }

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const baseCamZ = 3.05;
    camera.position.set(0, 0, baseCamZ / Math.max(0.6, zoomRef.current));

    // Lighting tailored for Arbiter dark-emerald palette
    const ambient = new THREE.AmbientLight(0xd1fae5, 1.35);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(4, 3, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x34d399, 0.9);
    rimLight.position.set(-4, -2, -4);
    scene.add(rimLight);

    // Subtle distant starfield
    const starPositions = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const r = 7 + (i % 7) * 0.7;
      const theta = ((i * 73.13) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - 2 * (((i * 0.6180339) % 1)));
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xa7f3d0, size: 0.032, transparent: true, opacity: 0.45 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Outer Fresnel atmospheric glow
    const atmoGeo = new THREE.SphereGeometry(1.13, 48, 32);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
          gl_FragColor = vec4(0.06, 0.72, 0.50, 0.9) * clamp(intensity, 0.0, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Pivot hierarchy: pitchGroup (X) wraps spinGroup (Y) so every (lat, lng) centers perfectly
    const pitchGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    pitchGroup.add(spinGroup);
    scene.add(pitchGroup);

    pitchGroup.rotation.x = currentRotRef.current.pitch;
    spinGroup.rotation.y = currentRotRef.current.spin;

    // Earth mesh with real continent TopoJSON texture
    const earthTexture = buildEarthTexture();
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTexture,
      specular: new THREE.Color(0x0b3a26),
      shininess: 14,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    spinGroup.add(earthMesh);

    // Translucent 3D Coffee Belt overlay band (23.5°N – 23.5°S)
    const beltBandGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS + 0.005,
      64,
      16,
      0,
      Math.PI * 2,
      ((90 - COFFEE_BELT_LAT) * Math.PI) / 180,
      ((COFFEE_BELT_LAT * 2) * Math.PI) / 180,
    );
    const beltBandMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    });
    spinGroup.add(new THREE.Mesh(beltBandGeo, beltBandMat));

    // Thin 3D Tropic & Equator reference rings
    spinGroup.add(buildLatitudeRing(COFFEE_BELT_LAT, GLOBE_RADIUS + 0.008, 0x6ee7b7, 0.42));
    spinGroup.add(buildLatitudeRing(-COFFEE_BELT_LAT, GLOBE_RADIUS + 0.008, 0x6ee7b7, 0.42));
    spinGroup.add(buildLatitudeRing(0, GLOBE_RADIUS + 0.008, 0xfbbf24, 0.25));

    // Dynamic pins / shop beacon / arcs container
    const dynamicLayer = new THREE.Group();
    spinGroup.add(dynamicLayer);
    dynamicLayerRef.current = dynamicLayer;

    const rebuildMarkers = () => {
      disposeGroupContents(dynamicLayer);
      hitMeshesRef.current = [];
      arcEntriesRef.current = [];
      pulseRingsRef.current = [];

      // 1. Arbiter Coffee Shop Home Beacon (Bongabong, Oriental Mindoro)
      const shopNormal = new THREE.Vector3(...latLngToVector3(ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng, 1)).normalize();
      const shopPos = shopNormal.clone().multiplyScalar(GLOBE_RADIUS + 0.006);

      const shopStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.01, 0.13, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
      );
      shopStem.position.copy(shopNormal.clone().multiplyScalar(GLOBE_RADIUS + 0.065));
      orientAlongNormal(shopStem, shopNormal);
      dynamicLayer.add(shopStem);

      const shopHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      shopHead.position.copy(shopNormal.clone().multiplyScalar(GLOBE_RADIUS + 0.135));
      dynamicLayer.add(shopHead);

      const shopRing = new THREE.Mesh(
        new THREE.RingGeometry(0.022, 0.036, 28),
        new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      );
      shopRing.position.copy(shopPos);
      shopRing.lookAt(shopNormal.clone().multiplyScalar(3));
      dynamicLayer.add(shopRing);
      pulseRingsRef.current.push({ mesh: shopRing, baseScale: 1, phase: 0 });

      const shopHit = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      shopHit.position.copy(shopHead.position);
      shopHit.userData = { isShop: true };
      dynamicLayer.add(shopHit);
      hitMeshesRef.current.push(shopHit);

      // 2. Coffee Bean Origin Pins (height scaled by elevation)
      const activeArcOrigins: MappedBeanOrigin[] = [];
      const currentOrigins = originsRef.current;

      for (const item of currentOrigins) {
        const isSelected = selectedBeanId !== null && item.bean.id === selectedBeanId;
        const isToday = item.isServingToday;
        const normal = new THREE.Vector3(...latLngToVector3(item.lat, item.lng, 1)).normalize();

        const stemHeight = item.pinHeight * (isSelected ? 1.18 : 1);
        const color = isSelected
          ? 0xffffff
          : isToday
            ? 0xfbbf24
            : item.isVisible
              ? 0x34d399
              : 0x334155;

        const stemOpacity = isSelected ? 0.95 : item.isVisible || isToday ? 0.8 : 0.25;
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.004, 0.006, stemHeight, 8),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: stemOpacity }),
        );
        stem.position.copy(normal.clone().multiplyScalar(GLOBE_RADIUS + stemHeight / 2));
        orientAlongNormal(stem, normal);
        dynamicLayer.add(stem);

        const headRadius = isSelected ? 0.028 : isToday ? 0.023 : item.isVisible ? 0.017 : 0.011;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(headRadius, 14, 14),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: item.isVisible || isToday || isSelected ? 1 : 0.35 }),
        );
        const headPos = normal.clone().multiplyScalar(GLOBE_RADIUS + stemHeight);
        head.position.copy(headPos);
        dynamicLayer.add(head);

        if (isSelected || isToday) {
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.018, 0.03, 24),
            new THREE.MeshBasicMaterial({
              color: isSelected ? 0xa7f3d0 : 0xfbbf24,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.85,
            }),
          );
          halo.position.copy(normal.clone().multiplyScalar(GLOBE_RADIUS + 0.007));
          halo.lookAt(normal.clone().multiplyScalar(3));
          dynamicLayer.add(halo);
          pulseRingsRef.current.push({
            mesh: halo,
            baseScale: isSelected ? 1.25 : 1,
            phase: (item.bean.id % 10) * 0.6,
          });
        }

        // Larger invisible hit sphere for effortless tapping/clicking
        const hit = new THREE.Mesh(
          new THREE.SphereGeometry(0.068, 10, 10),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hit.position.copy(headPos);
        hit.userData = { origin: item };
        dynamicLayer.add(hit);
        hitMeshesRef.current.push(hit);

        if (isSelected) {
          activeArcOrigins.unshift(item);
        } else if (isToday) {
          activeArcOrigins.push(item);
        }
      }

      // If nothing is selected or serving today, gently illustrate 2 visible catalog origins
      if (activeArcOrigins.length === 0) {
        const visibleSample = currentOrigins.filter((o) => o.isVisible).slice(0, 2);
        activeArcOrigins.push(...visibleSample);
      }

      // 3. Animated 3D Great-Circle Trade Arcs to Bongabong, Mindoro (cap at 4)
      activeArcOrigins.slice(0, 4).forEach((origin, idx) => {
        const isSelected = selectedBeanId !== null && origin.bean.id === selectedBeanId;
        const curve = createGreatCircleCurve(origin.lat, origin.lng, ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng);
        const arcColor = isSelected ? 0xa7f3d0 : origin.isServingToday ? 0xfbbf24 : 0x34d399;

        const tubeGeo = new THREE.TubeGeometry(curve, 48, isSelected ? 0.0065 : 0.0045, 8, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: arcColor,
          transparent: true,
          opacity: isSelected ? 0.85 : 0.52,
        });
        dynamicLayer.add(new THREE.Mesh(tubeGeo, tubeMat));

        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(isSelected ? 0.018 : 0.013, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        dynamicLayer.add(bead);
        arcEntriesRef.current.push({
          curve,
          bead,
          speed: isSelected ? 0.34 : 0.24,
          offset: idx * 0.27,
        });
      });
    };

    rebuildMarkersRef.current = rebuildMarkers;
    rebuildMarkers();

    // Pointer interaction (drag + inertia + click raycast + hover tooltip)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let movedDist = 0;
    let lastX = 0;
    let lastY = 0;
    let velX = 0;
    let velY = 0;
    let idleResumeAt = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      movedDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
      targetRotRef.current = null;
      idleResumeAt = performance.now() + 4500;
      onInteractRef.current?.();
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = updateNdc(e.clientX, e.clientY);

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedDist += Math.hypot(dx, dy);
        lastX = e.clientX;
        lastY = e.clientY;

        currentRotRef.current.spin += dx * 0.0065;
        currentRotRef.current.pitch = Math.max(
          MIN_PITCH,
          Math.min(MAX_PITCH, currentRotRef.current.pitch + dy * 0.0055),
        );
        velX = dx * 0.0065;
        velY = dy * 0.0055;
        idleResumeAt = performance.now() + 4500;
        setTooltip(null);
        return;
      }

      // Hover tooltip (desktop mouse pointers only)
      if (e.pointerType !== 'mouse') return;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshesRef.current, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const worldPos = new THREE.Vector3();
        hitObj.getWorldPosition(worldPos);
        // Only show tooltips for markers on the camera-facing hemisphere
        if (worldPos.z > 0.15) {
          renderer.domElement.style.cursor = 'pointer';
          const projected = worldPos.project(camera);
          const x = (projected.x * 0.5 + 0.5) * rect.width;
          const y = (-projected.y * 0.5 + 0.5) * rect.height;

          if (hitObj.userData.isShop) {
            setTooltip({
              x,
              y,
              name: ARBITER_SHOP_COORDS.label,
              location: ARBITER_SHOP_COORDS.sublabel,
              elevation: null,
              isToday: false,
              isShop: true,
            });
          } else {
            const origin = hitObj.userData.origin as MappedBeanOrigin;
            setTooltip({
              x,
              y,
              name: origin.bean.name,
              location: origin.matchedLocation,
              elevation: origin.bean.elevation ?? null,
              isToday: origin.isServingToday,
            });
          }
          return;
        }
      }

      renderer.domElement.style.cursor = 'grab';
      setTooltip(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';

      if (movedDist < 6) {
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitMeshesRef.current, false);
        const valid = hits.find((h) => {
          const wp = new THREE.Vector3();
          h.object.getWorldPosition(wp);
          return wp.z > 0.05;
        });
        if (valid?.object.userData.origin) {
          onSelectRef.current(valid.object.userData.origin as MappedBeanOrigin);
        }
      }
    };

    const onPointerLeave = () => {
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      setTooltip(null);
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Main animation loop
    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const elapsed = (now - startTime) * 0.001;

      // Smooth zoom
      const targetZ = baseCamZ / Math.max(0.65, Math.min(1.65, zoomRef.current));
      camera.position.z += (targetZ - camera.position.z) * 0.1;

      if (targetRotRef.current) {
        const dSpin = normalizeAngleDelta(targetRotRef.current.spin, currentRotRef.current.spin);
        const dPitch = targetRotRef.current.pitch - currentRotRef.current.pitch;
        currentRotRef.current.spin += dSpin * 0.08;
        currentRotRef.current.pitch += dPitch * 0.08;
        if (Math.abs(dSpin) < 0.002 && Math.abs(dPitch) < 0.002) {
          targetRotRef.current = null;
        }
      } else if (!isDragging) {
        if (Math.abs(velX) > 0.0001 || Math.abs(velY) > 0.0001) {
          currentRotRef.current.spin += velX;
          currentRotRef.current.pitch = Math.max(
            MIN_PITCH,
            Math.min(MAX_PITCH, currentRotRef.current.pitch + velY),
          );
          velX *= 0.93;
          velY *= 0.93;
        } else if (autoRotateRef.current && !prefersReducedMotion && now > idleResumeAt) {
          currentRotRef.current.spin += 0.0022;
        }
      }

      pitchGroup.rotation.x = currentRotRef.current.pitch;
      spinGroup.rotation.y = currentRotRef.current.spin;

      // Pulse rings animation
      for (const ring of pulseRingsRef.current) {
        const wave = prefersReducedMotion ? 0.25 : ((elapsed * 0.9 + ring.phase) % 1);
        const scale = ring.baseScale * (0.85 + wave * 1.45);
        ring.mesh.scale.set(scale, scale, 1);
        const mat = ring.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - wave) * 0.9);
      }

      // Great-circle arc traveling light beads (Origin -> Arbiter Mindoro)
      for (const entry of arcEntriesRef.current) {
        const t = prefersReducedMotion ? 0.5 : (elapsed * entry.speed + entry.offset) % 1;
        const pt = entry.curve.getPoint(t);
        entry.bead.position.copy(pt);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposeGroupContents(dynamicLayer);
      earthTexture.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      beltBandGeo.dispose();
      beltBandMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onUnavailable]);

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-white/15 bg-brand-black/95 px-2.5 py-1.5 text-left shadow-xl backdrop-blur-md"
          style={{
            left: Math.max(88, Math.min((containerRef.current?.clientWidth ?? 300) - 88, tooltip.x)),
            top: Math.max(52, tooltip.y - 14),
          }}
        >
          <div className="flex items-center gap-1.5">
            <span
              className={
                tooltip.isShop
                  ? 'size-1.5 rounded-full bg-white'
                  : tooltip.isToday
                    ? 'size-1.5 rounded-full bg-amber-400'
                    : 'size-1.5 rounded-full bg-emerald-400'
              }
            />
            <p className="whitespace-nowrap text-xs font-bold text-white">{tooltip.name}</p>
          </div>
          <p className="whitespace-nowrap text-[10px] text-white/70">
            {tooltip.location}
            {tooltip.elevation ? ` · ${tooltip.elevation}` : ''}
          </p>
        </div>
      )}
    </div>
  );
}

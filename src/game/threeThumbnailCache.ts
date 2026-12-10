import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHARACTERS, WEAPONS } from './catalog';
import { buildFighter3DRig, buildWeapon3DMesh } from './threeModels';
import { detectSoftwareWebGl, disposeObjectHierarchy } from './threeShared';
import { CharacterId, WeaponId } from './types';

interface StudioContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.PointLight;
  envTexture: THREE.Texture;
}

let sharedStudio: StudioContext | null = null;
const weaponThumbCache = new Map<WeaponId, string>();
const characterPortraitCache = new Map<CharacterId, string>();

function getStudio(): StudioContext | null {
  if (typeof document === 'undefined') return null;
  if (sharedStudio) return sharedStudio;

  try {
    const isSoftware = detectSoftwareWebGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftware,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(220, 220, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setPixelRatio(1);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const scene = new THREE.Scene();
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.65);
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(2.5, 3.2, 3.8);

    const rimLight = new THREE.PointLight(0xf97316, 3.4, 14);
    rimLight.position.set(-2.6, 1.8, -1.8);

    scene.add(hemi, keyLight, rimLight);

    sharedStudio = { renderer, scene, camera, keyLight, rimLight, envTexture };
    return sharedStudio;
  } catch {
    return null;
  }
}

export function getWeaponThumbnail3D(weaponId: WeaponId): string | null {
  const cached = weaponThumbCache.get(weaponId);
  if (cached) return cached;

  const studio = getStudio();
  if (!studio) return null;

  const { renderer, scene, camera, rimLight } = studio;
  const def = WEAPONS[weaponId];

  const pedestal = new THREE.Group();
  const mesh = buildWeapon3DMesh(weaponId);
  mesh.rotation.set(0.32, -0.58, 0.42);
  pedestal.add(mesh);

  // Fit weapon cleanly inside studio camera frame using bounding box
  const box = new THREE.Box3().setFromObject(mesh);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  mesh.position.sub(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.55);
  const dist = maxDim * 2.05;

  camera.position.set(0, 0.08, dist);
  camera.lookAt(0, 0, 0);
  rimLight.color.set(def.coreColor);

  scene.add(pedestal);
  renderer.setClearColor(0x090b12, 1);
  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  scene.remove(pedestal);
  disposeObjectHierarchy(pedestal);

  weaponThumbCache.set(weaponId, dataUrl);
  return dataUrl;
}

export function getCharacterPortrait3D(charId: CharacterId): string | null {
  const cached = characterPortraitCache.get(charId);
  if (cached) return cached;

  const studio = getStudio();
  if (!studio) return null;

  const { renderer, scene, camera, rimLight } = studio;
  const def = CHARACTERS[charId];

  const rig = buildFighter3DRig(charId, def.signatureWeaponId);
  // Heroic three-quarter upper-body & bust pose
  rig.root.rotation.y = -0.38;
  rig.rightArmPivot.rotation.z = -0.45;
  rig.leftArmPivot.rotation.z = 0.25;

  scene.add(rig.root);
  rimLight.color.set(def.accentHex);

  // Dark basalt backdrop sphere glow illusion via clear color + subtle ring
  camera.position.set(0.14, 1.80, 2.35);
  camera.lookAt(0, 1.62, 0);

  renderer.setClearColor(new THREE.Color(def.secondaryHex).multiplyScalar(0.28), 1);
  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');

  scene.remove(rig.root);
  disposeObjectHierarchy(rig.root);

  characterPortraitCache.set(charId, dataUrl);
  return dataUrl;
}

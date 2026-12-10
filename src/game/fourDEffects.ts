import * as THREE from 'three';

// 16 vertices of a 4D Tesseract in R^4: (+-1, +-1, +-1, +-1)
const HYPERCUBE_VERTS_4D: [number, number, number, number][] = [];
for (let i = 0; i < 16; i++) {
  HYPERCUBE_VERTS_4D.push([
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ]);
}

// 32 edges connecting vertices differing by exactly 1 bit
const HYPERCUBE_EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let bit = 0; bit < 4; bit++) {
    const j = i ^ (1 << bit);
    if (i < j) HYPERCUBE_EDGES.push([i, j]);
  }
}

const _dummy = new THREE.Object3D();

/**
 * True mathematical 4D Tesseract projected stereographically from R^4 into 3D space.
 * Rotates through the 4th spatial dimension (XW, YW, ZW) in real time.
 */
export class FourDTesseractField {
  public readonly group = new THREE.Group();
  private readonly outerLines: THREE.LineSegments;
  private readonly linePosAttr: THREE.BufferAttribute;
  private readonly nodes: THREE.InstancedMesh;
  private readonly projected3D: THREE.Vector3[] = Array.from(
    { length: 16 },
    () => new THREE.Vector3()
  );
  private readonly ringOuter: THREE.Mesh;
  private readonly ringInner: THREE.Mesh;
  private scaleRadius: number;
  private primaryColor: THREE.Color;
  private secondaryColor: THREE.Color;

  constructor(options?: {
    radius?: number;
    primaryHex?: string;
    secondaryHex?: string;
    showRings?: boolean;
  }) {
    this.scaleRadius = options?.radius ?? 1.85;
    this.primaryColor = new THREE.Color(options?.primaryHex ?? '#f59e0b');
    this.secondaryColor = new THREE.Color(options?.secondaryHex ?? '#38bdf8');

    const linePositions = new Float32Array(HYPERCUBE_EDGES.length * 2 * 3);
    const lineColors = new Float32Array(HYPERCUBE_EDGES.length * 2 * 3);
    const geom = new THREE.BufferGeometry();
    this.linePosAttr = new THREE.BufferAttribute(linePositions, 3);
    geom.setAttribute('position', this.linePosAttr);
    geom.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.outerLines = new THREE.LineSegments(geom, lineMat);
    this.group.add(this.outerLines);

    const nodeGeom = new THREE.OctahedronGeometry(0.055 * (this.scaleRadius / 1.85), 0);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: this.primaryColor,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.nodes = new THREE.InstancedMesh(nodeGeom, nodeMat, 16);
    this.nodes.frustumCulled = false;
    this.group.add(this.nodes);

    // Chrono-astrolabe dimensional rings framing the 4D hypercube
    const ringGeo1 = new THREE.TorusGeometry(this.scaleRadius * 1.15, 0.02, 10, 64);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: this.primaryColor,
      transparent: true,
      opacity: options?.showRings === false ? 0 : 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringOuter = new THREE.Mesh(ringGeo1, ringMat1);

    const ringGeo2 = new THREE.TorusGeometry(this.scaleRadius * 0.92, 0.015, 10, 64);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: this.secondaryColor,
      transparent: true,
      opacity: options?.showRings === false ? 0 : 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringInner = new THREE.Mesh(ringGeo2, ringMat2);

    if (options?.showRings !== false) {
      this.group.add(this.ringOuter, this.ringInner);
    }

    this.update(0, 1);
  }

  public setColors(primaryHex: string, secondaryHex: string): void {
    this.primaryColor.set(primaryHex);
    this.secondaryColor.set(secondaryHex);
    (this.nodes.material as THREE.MeshBasicMaterial).color.copy(this.primaryColor);
    (this.ringOuter.material as THREE.MeshBasicMaterial).color.copy(this.primaryColor);
    (this.ringInner.material as THREE.MeshBasicMaterial).color.copy(this.secondaryColor);
  }

  public setOpacity(alpha: number): void {
    (this.outerLines.material as THREE.LineBasicMaterial).opacity = alpha * 0.85;
    (this.nodes.material as THREE.MeshBasicMaterial).opacity = alpha * 0.92;
  }

  public update(time: number, speed = 1): void {
    const aXW = time * 0.72 * speed;
    const aYW = time * 0.49 * speed;
    const aZW = time * 0.31 * speed;
    const aXY = time * 0.24 * speed;

    const cXW = Math.cos(aXW),
      sXW = Math.sin(aXW);
    const cYW = Math.cos(aYW),
      sYW = Math.sin(aYW);
    const cZW = Math.cos(aZW),
      sZW = Math.sin(aZW);
    const cXY = Math.cos(aXY),
      sXY = Math.sin(aXY);

    const wDist = 2.95;

    for (let i = 0; i < 16; i++) {
      let [x, y, z, w] = HYPERCUBE_VERTS_4D[i];

      // Rotate XY plane
      const nx1 = x * cXY - y * sXY;
      const ny1 = x * sXY + y * cXY;
      x = nx1;
      y = ny1;

      // Rotate XW plane (4th dimension)
      const nx2 = x * cXW - w * sXW;
      const nw2 = x * sXW + w * cXW;
      x = nx2;
      w = nw2;

      // Rotate YW plane (4th dimension)
      const ny3 = y * cYW - w * sYW;
      const nw3 = y * sYW + w * cYW;
      y = ny3;
      w = nw3;

      // Rotate ZW plane (4th dimension)
      const nz4 = z * cZW - w * sZW;
      const nw4 = z * sZW + w * cZW;
      z = nz4;
      w = nw4;

      // Stereographic R^4 -> R^3 projection
      const proj = wDist / (wDist - w);
      const px = x * proj * this.scaleRadius * 0.56;
      const py = y * proj * this.scaleRadius * 0.56;
      const pz = z * proj * this.scaleRadius * 0.56;
      this.projected3D[i].set(px, py, pz);

      _dummy.position.set(px, py, pz);
      const nodeScale = THREE.MathUtils.clamp(proj * 0.85, 0.45, 1.5);
      _dummy.scale.setScalar(nodeScale);
      _dummy.rotation.set(time * 1.4, time * 1.1, 0);
      _dummy.updateMatrix();
      this.nodes.setMatrixAt(i, _dummy.matrix);
    }
    this.nodes.instanceMatrix.needsUpdate = true;

    const posArr = this.linePosAttr.array as Float32Array;
    const colAttr = this.outerLines.geometry.getAttribute('color') as THREE.BufferAttribute;
    const colArr = colAttr.array as Float32Array;

    for (let e = 0; e < HYPERCUBE_EDGES.length; e++) {
      const [i, j] = HYPERCUBE_EDGES[e];
      const v1 = this.projected3D[i];
      const v2 = this.projected3D[j];
      const base = e * 6;
      posArr[base] = v1.x;
      posArr[base + 1] = v1.y;
      posArr[base + 2] = v1.z;
      posArr[base + 3] = v2.x;
      posArr[base + 4] = v2.y;
      posArr[base + 5] = v2.z;

      // Color gradient between W-inner (secondary) and W-outer (primary)
      const isOuter = (i & 8) !== 0;
      const cA = isOuter ? this.primaryColor : this.secondaryColor;
      const cB = (j & 8) !== 0 ? this.primaryColor : this.secondaryColor;
      colArr[base] = cA.r;
      colArr[base + 1] = cA.g;
      colArr[base + 2] = cA.b;
      colArr[base + 3] = cB.r;
      colArr[base + 4] = cB.g;
      colArr[base + 5] = cB.b;
    }

    this.linePosAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    this.ringOuter.rotation.set(Math.sin(time * 0.4) * 0.55, time * 0.35, Math.cos(time * 0.3) * 0.3);
    this.ringInner.rotation.set(Math.cos(time * 0.45) * 0.6, -time * 0.48, Math.sin(time * 0.35) * 0.5);
  }

  public dispose(): void {
    this.outerLines.geometry.dispose();
    (this.outerLines.material as THREE.Material).dispose();
    this.nodes.geometry.dispose();
    (this.nodes.material as THREE.Material).dispose();
    this.ringOuter.geometry.dispose();
    (this.ringOuter.material as THREE.Material).dispose();
    this.ringInner.geometry.dispose();
    (this.ringInner.material as THREE.Material).dispose();
  }
}

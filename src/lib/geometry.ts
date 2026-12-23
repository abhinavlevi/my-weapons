import * as THREE from 'three';

/**
 * Creates a centered, beveled ExtrudeGeometry from a 2D polygon or curve callback.
 * Centered on Z = 0.
 */
export function createExtrudedProfile(
  draw: (shape: THREE.Shape) => void,
  depth: number,
  bevelSize = 0.012,
  bevelThickness = 0.012,
  bevelSegments = 3
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  draw(shape);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 16,
  });

  // Center along Z so symmetric parts align cleanly on Z = 0
  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a hollow 2D ring/frame shape (outer contour minus inner hole)
 * for trigger guards, open-top slides, and skeletonized hammers.
 */
export function createHollowExtrudedProfile(
  drawOuter: (shape: THREE.Shape) => void,
  drawHole: (hole: THREE.Path) => void,
  depth: number,
  bevelSize = 0.008,
  bevelThickness = 0.008
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  drawOuter(shape);
  const hole = new THREE.Path();
  drawHole(hole);
  shape.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments: 3,
    curveSegments: 16,
  });

  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

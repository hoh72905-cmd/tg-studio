// Hình khối 3D dùng chung cho trình thiết kế và runtime 3D (nhận THREE làm tham số để không phụ thuộc
// cách mỗi bên nạp thư viện). Mọi hình được co giãn để vừa khít hộp rộng × cao × sâu của vật thể.

const cache = new Map();

export function shapeGeometry(THREE, shape) {
  const key = shape;
  if (cache.has(key)) return cache.get(key);
  let geometry;
  switch (shape) {
    case 'sphere':
      geometry = new THREE.SphereGeometry(0.5, 32, 16);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
      break;
    case 'cone':
      geometry = new THREE.ConeGeometry(0.5, 1, 32);
      break;
    case 'capsule':
      geometry = new THREE.CapsuleGeometry(0.25, 0.5, 8, 16);
      break;
    case 'torus':
      geometry = new THREE.TorusGeometry(0.35, 0.15, 16, 48);
      break;
    case 'gem':
      geometry = new THREE.IcosahedronGeometry(0.5, 0);
      break;
    default:
      geometry = new THREE.BoxGeometry(1, 1, 1);
  }
  geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox.getSize(size);
  geometry.userData.unit = size; // kích thước gốc, để tính tỉ lệ co giãn
  cache.set(key, geometry);
  return geometry;
}

/** Tỉ lệ co giãn để hình vừa hộp w × h × d. */
export function shapeScale(geometry, w, h, d) {
  const unit = geometry.userData.unit;
  return [w / unit.x, h / unit.y, d / unit.z];
}

export function makeMaterial(THREE, look) {
  const opacity = look?.opacity ?? 1;
  return new THREE.MeshStandardMaterial({
    color: look?.color ?? '#ffffff',
    roughness: 0.55,
    metalness: 0.05,
    transparent: opacity < 1,
    opacity,
    flatShading: look?.shape === 'gem',
  });
}

/** Co giãn đều một model (GLTF) để vừa hộp w × h × d và đặt tâm hộp bao của nó vào gốc. */
export function fitModel(THREE, object, w, h, d) {
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const k = Math.min(w / (size.x || 1), h / (size.y || 1), d / (size.z || 1));
  object.scale.multiplyScalar(k);
  object.position.sub(center.multiplyScalar(k));
  return object;
}

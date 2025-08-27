import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ---- Config ----
const MODEL_URL = '/models/train/scene.gltf'; // adjust if your path differs
const MODEL_TARGET_LENGTH = 8; // approximate length after scaling (units)
const MODEL_YAW_OFFSET = 0; // set to Math.PI/2 or -Math.PI/2 if nose faces wrong way

const STRAIGHT_LENGTH = 200; // how far along +X before looping
const TRAIN_UNITS_PER_SEC = 20; // speed along the line (units/sec)
const TRAIN_Y_LIFT = 0.05; // tiny lift so it doesn't clip the ground plane

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.style.margin = '0';
document.body.appendChild(renderer.domElement);

// ---- Scene & Camera ----
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x20232a);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(30, 15, 60);

// ---- Controls (left-drag rotate, wheel zoom) ----
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false; // no smoothing; don't drift unless user moves
controls.enablePan = false;     // rotate + zoom only
controls.autoRotate = false;    // never auto-rotate
controls.target.set(0, 5, 0);   // provisional; will follow the train once loaded
controls.update();

// Keep camera locked relative to the train without auto-rotate/zoom
let _hasLock = false;
const _lastTarget = new THREE.Vector3();

// ---- Lights ----
scene.add(new THREE.AmbientLight(0xffffff, 0.45));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(50, 80, 40);
sun.castShadow = true;
scene.add(sun);

// ---- No track mesh (straight-line motion) ----

// ---- Load train model ----
let trainRoot = null; // the group we move
let baseY = 0; // y-height so it sits on the ground plane

const loader = new GLTFLoader();
loader.load(
  MODEL_URL,
  (gltf) => {
    const train = gltf.scene;

    // Good defaults for materials/shadows
    train.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    // Scale to a reasonable size (target length)
    const box = new THREE.Box3().setFromObject(train);
    const size = box.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z) || 1;
    const s = MODEL_TARGET_LENGTH / longest;
    train.scale.setScalar(s);

    // Wrap in a root group we can move/rotate
    trainRoot = new THREE.Group();
    trainRoot.add(train);
    scene.add(trainRoot);

    // Center pivot at model center for predictable rotation/placement
    const box2 = new THREE.Box3().setFromObject(train);
    const center = box2.getCenter(new THREE.Vector3());
    train.position.sub(center); // move model so its center is at (0,0,0)

    // Compute how high to place the root so the model sits on y=0
    const box3 = new THREE.Box3().setFromObject(train);
    baseY = -box3.min.y + TRAIN_Y_LIFT;

    // Face direction of travel (+X). Tweak MODEL_YAW_OFFSET if wrong.
    trainRoot.rotation.y = MODEL_YAW_OFFSET;
  },
  undefined,
  (err) => console.error('GLTF load error:', err)
);

// ---- Animate (straight-line motion along +X) ----
let distance = 0; // distance traveled along the line
const halfLen = STRAIGHT_LENGTH / 2;
const clock = new THREE.Clock();

function animate() {
  const dt = clock.getDelta();

  if (trainRoot) {
    distance = (distance + TRAIN_UNITS_PER_SEC * dt) % STRAIGHT_LENGTH;
    const x = -halfLen + distance; // wrap back to start when reaching the end
    trainRoot.position.set(x, baseY, 0);
    // Keep camera centered on the train without changing distance or angle
    const newTarget = trainRoot.position;
    if (!_hasLock) {
      controls.target.copy(newTarget);
      camera.lookAt(newTarget);
      _lastTarget.copy(newTarget);
      _hasLock = true;
    } else {
      const delta = new THREE.Vector3().subVectors(newTarget, _lastTarget);
      camera.position.add(delta);          // move camera by the same delta
      controls.target.copy(newTarget);     // keep looking at the train
      _lastTarget.copy(newTarget);
    }
  }

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();

// ---- Resize ----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
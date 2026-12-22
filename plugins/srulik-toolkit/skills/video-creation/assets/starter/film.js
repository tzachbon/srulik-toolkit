// A tiny film that shows the wiring. Replace the set, the shots and the look with your own.
import * as THREE from 'three';
import { createStage, wear } from '/skill/stage.js';
import { during, ease, mix, narration, ramp } from '/skill/motion.js';
import timing from '/build/timing.js';

const { cue, duration } = narration(timing);
const HIT = cue('drop', 'throws'), PUSH = cue('why', 'pushes');
const shots = [{ at: 0, name: 'drop' }, { at: cue('why') - 0.2, name: 'why' }];
const label = document.getElementById('long');

const wood = new THREE.MeshStandardMaterial({ color: '#b0703a', roughness: 0.6, bumpMap: wear({ stretch: 8 }), bumpScale: 1.5 });
const iron = new THREE.MeshStandardMaterial({ color: '#59606b', metalness: 0.9, roughness: 0.42, roughnessMap: wear({ low: 0.5 }) });
const red = new THREE.MeshStandardMaterial({ color: '#d2402c', roughness: 0.4 });
const mesh = (geometry, material) => Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true });

const floor = mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: '#d9c9ae', roughness: 0.95, bumpMap: wear({ repeat: 30 }), bumpScale: 1 }));
floor.rotation.x = -Math.PI / 2;
const plank = new THREE.Group(), board = mesh(new THREE.BoxGeometry(6, 0.16, 1), wood);
board.position.x = 1;
plank.add(board);
plank.position.y = 0.75;
const wedge = mesh(new THREE.CylinderGeometry(0.02, 0.62, 0.7, 3), iron);
wedge.position.y = 0.33;
const light = mesh(new THREE.SphereGeometry(0.3, 48, 32), red), heavy = mesh(new THREE.BoxGeometry(1, 1, 1), iron);

function update(t, stage) {
  const tip = mix(0.34, -0.17, ramp(t, HIT, 0.12, ease.out)), air = Math.max(0, t - HIT), flight = Math.max(0, 5.5 * air - 4.9 * air * air);
  plank.rotation.z = tip;
  const on = (x, up) => new THREE.Vector3(x, up, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tip).add(plank.position);
  const fall = Math.max(0, HIT - t);
  light.position.copy(on(3.6, 0.38));
  light.position.y += 4.9 * fall * fall;
  heavy.position.copy(on(-1.5, 0.58));
  heavy.position.y += flight;
  heavy.rotation.z = tip - flight * 0.4;

  if (t < shots[1].at) {
    const k = ramp(t, 0, shots[1].at, ease.drift);
    stage.camera.position.set(mix(6.2, 1.8, k), mix(2.6, 1.3, k), mix(3.4, 5.4, k));
    stage.target.set(mix(1.6, 0.6, k), mix(1.2, 1.3, k), 0);
  } else {
    const k = ramp(t, shots[1].at, duration - shots[1].at, ease.drift);
    stage.camera.position.set(mix(4.6, -3.2, k), 1.1, mix(3.4, 4.2, k));
    stage.target.set(mix(2.6, -1.1, k), 0.9, 0);
  }
}

const stage = createStage({ canvas: document.getElementById('set'), update, shots });
stage.scene.add(floor, plank, wedge, light, heavy);
stage.scene.background = new THREE.Color('#c9d3dc');
stage.scene.fog = new THREE.Fog('#c9d3dc', 14, 45);
stage.reflections([{ at: [-6, 6, 4], size: [6, 3] }, { at: [6, 4, -5], size: [3, 6], color: '#ffd9a8' }]);

window.film = {
  duration, shots,
  sounds: [{ at: HIT, kind: 'impact' }, { at: HIT + 0.05, kind: 'whoosh', gain: 0.6 }, { at: PUSH, kind: 'thud' }],
  frame(t, how) {
    stage.frame(t, how);
    label.style.opacity = during(t, cue('why', 'long'), cue('why', 'so') + 0.2);
    stage.pin(label, new THREE.Vector3(2.4, 1, 0), -160, -120);
  },
};

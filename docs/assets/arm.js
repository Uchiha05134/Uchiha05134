// Draws the 6-DOF arm in three.js from its D-H frames. World units are centimetres, z up.
import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {fk} from './lib.js';

export function stage(box, {pos = [95, -120, 85], look = [0, 0, 32], fov = 38, zoom = true} = {}) {
  THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
  const r = new THREE.WebGLRenderer({antialias: true, alpha: true}); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; box.append(r.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov, 1, .01, 4000); cam.position.set(...pos);
  const ctl = new OrbitControls(cam, r.domElement); ctl.target.set(...look); ctl.enablePan = false; ctl.enableZoom = zoom; ctl.enableDamping = true; ctl.maxPolarAngle = 1.6; ctl.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(70, -60, 140); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -110, right: 110, top: 110, bottom: -110, far: 400}); scene.add(sun);
  new ResizeObserver(() => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; r.setSize(w, h, false); r.domElement.style.width = '100%'; cam.aspect = w / h; cam.fov = w / h < .9 ? fov * 1.35 : fov; cam.updateProjectionMatrix(); }).observe(box);
  let seen = true; new IntersectionObserver(e => seen = e[0].isIntersecting).observe(box);
  const loop = fn => r.setAnimationLoop(t => { if (!seen) return; fn && fn(t); ctl.update(); r.render(scene, cam); });
  return {THREE, scene, cam, ctl, el: r.domElement, loop};
}
export function floor(S, size = 150, color = 0xdfe1e4, line = 0xbfc3c8) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(size, 64), new THREE.MeshStandardMaterial({color, roughness: .95})); g.receiveShadow = true; g.position.z = -.3; S.scene.add(g);
  const grid = new THREE.PolarGridHelper(size, 12, 6, 64, line, line); grid.rotation.x = Math.PI / 2; S.scene.add(grid);
}
const mat = (color, metalness = .25, roughness = .5) => new THREE.MeshStandardMaterial({color, metalness, roughness});
const V = (F, i) => new THREE.Vector3(F[i][3], F[i][7], F[i][11]);
const axis = (T, k) => new THREE.Vector3(T[k], T[4 + k], T[8 + k]);
const Y = new THREE.Vector3(0, 1, 0);

export function makeArm(scene) {
  const g = new THREE.Group(); scene.add(g);
  const M = {body: mat(0xe2621b), base: mat(0x5b6066), dark: mat(0x2b2e32, .4, .55), steel: mat(0x9ba1a8, .6, .35)};
  const cyl = (r, m, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, 1, 36), m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const box = (x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.castShadow = true; g.add(o); return o; };
  const between = (o, a, b) => { const d = b.clone().sub(a), L = d.length() || .001; o.scale.y = L; o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(Y, d.normalize()); };
  const along = (o, p, ax, L) => { o.scale.y = L; o.position.copy(p); o.quaternion.setFromUnitVectors(Y, ax); };
  // The base column sits below the first joint, so the group is lifted by its height.
  const H = 20; g.position.z = H;
  const foot = box(30, 30, 2, M.base); foot.position.z = 1 - H;
  const col = cyl(11, M.base, 9.5); between(col, new THREE.Vector3(0, 0, 2 - H), new THREE.Vector3(0, 0, 0));
  const turn = cyl(9, M.body), sh = cyl(7.5, M.body), m1 = box(10, 9, 9, M.dark), up = cyl(3.4, M.body), cuff = cyl(4.6, M.body), el = cyl(6, M.body), gear = cyl(5, M.dark), off = cyl(4, M.body),
    fore = cyl(3, M.body), m2 = box(6, 6, 7, M.dark), wr = cyl(4, M.dark), w2 = cyl(3.4, M.dark), palm = cyl(2.6, M.steel, 1.9), fa = box(9, 1.3, 2, M.dark), fb = box(9, 1.3, 2, M.dark);
  function pose(q, grip = 1) {
    const F = fk(q), O = new THREE.Vector3(), p1 = V(F, 0), p3 = V(F, 2), p4 = V(F, 3), p5 = V(F, 4), p7 = V(F, 6), z1 = axis(F[1], 2);
    between(turn, O, p1.clone().multiplyScalar(.55)); along(sh, p1, z1, 15);
    const back = axis(F[1], 0); m1.position.copy(p1).addScaledVector(z1, -11); m1.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), back);
    between(up, p1, p3); between(cuff, p1.clone().lerp(p3, .7), p3); along(el, p3, z1, 11); along(gear, p3.clone().addScaledVector(z1, 6.4), z1, 2); between(off, p3, p4);
    between(fore, p4, p5); m2.position.copy(p4).addScaledVector(axis(F[3], 2), -4); m2.quaternion.copy(fore.quaternion);
    along(wr, p5, axis(F[5], 2), 9); between(w2, p5, p7);
    const x = axis(F[6], 0), y0 = axis(F[6], 1), z0 = axis(F[6], 2), c = Math.cos(q[5]), s = Math.sin(q[5]);
    const y = y0.clone().multiplyScalar(c).addScaledVector(z0, s), z = z0.clone().multiplyScalar(c).addScaledVector(y0, -s);
    between(palm, p7, p7.clone().addScaledVector(x, 14));
    const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    for (const [f, k] of [[fa, 1], [fb, -1]]) { f.position.copy(p7).addScaledVector(x, 18.5).addScaledVector(y, k * (1 + 2.4 * grip)); f.quaternion.copy(R); }
    return new THREE.Vector3(...F.tip).setZ(F.tip[2] + H);
  }
  return {group: g, pose, H};
}

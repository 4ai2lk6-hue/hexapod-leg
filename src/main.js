import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// ---------------------------------------------------------------
// Leg sizes (millimetres). X = forward, Y = side, Z = up.
// ---------------------------------------------------------------
const L1 = 28 // coxa
const L2 = 85 // femur
const L3 = 130 // tibia

const CYCLE = 2 // seconds for one full step at speed 1x
const SWING = 0.4 // part of the cycle when the foot is in the air
const FOOT_Y = 155 // side distance of the foot from the hip (mm)
const GROUND_Z = -80 // foot height when it touches the ground, in leg space (mm)
const LEG_LIFT = -GROUND_Z // the body sits 80 mm above the ground
const GRID = 50 // ground grid cell size (mm)

// ---------------------------------------------------------------
// Renderer, camera, lights
// ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.92
document.getElementById('scene').appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0d1118)
scene.fog = new THREE.Fog(0x0d1118, 1100, 2400)

// Studio-like reflections for the metal and carbon parts
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.7
pmrem.dispose()

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 1, 4000)
camera.up.set(0, 0, 1)
camera.position.set(240, -290, 215)

const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 80, 35)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.minDistance = 120
controls.maxDistance = 1500
controls.maxPolarAngle = Math.PI * 0.492

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a2030, 0.4))

const sun = new THREE.DirectionalLight(0xffffff, 2.2)
sun.position.set(260, -320, 560)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = -460
sun.shadow.camera.right = 460
sun.shadow.camera.top = 460
sun.shadow.camera.bottom = -460
sun.shadow.camera.near = 50
sun.shadow.camera.far = 1700
sun.shadow.bias = -0.0004
sun.shadow.radius = 3
scene.add(sun)

// ---------------------------------------------------------------
// Ground
// ---------------------------------------------------------------
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(2400, 2400),
  new THREE.MeshStandardMaterial({ color: 0x1a2231, roughness: 0.95, metalness: 0 }),
)
ground.receiveShadow = true
scene.add(ground)

const grid = new THREE.GridHelper(1200, 24, 0x5b76a3, 0x2c3850)
grid.rotation.x = Math.PI / 2
grid.position.z = 0.2
scene.add(grid)

// ---------------------------------------------------------------
// Materials
// ---------------------------------------------------------------
function makeCarbonTexture() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.fillStyle = '#0f1217'
  g.fillRect(0, 0, size, size)
  const n = 8
  const s = size / n
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const light = (i + j) % 2 === 0
      const grad = g.createLinearGradient(i * s, j * s, (i + 1) * s, (j + 1) * s)
      grad.addColorStop(0, light ? '#1c212b' : '#14171e')
      grad.addColorStop(0.5, light ? '#4a5468' : '#2a313e')
      grad.addColorStop(1, light ? '#1c212b' : '#14171e')
      g.fillStyle = grad
      g.fillRect(i * s, j * s, s, s)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

const carbonTubeMap = makeCarbonTexture()
carbonTubeMap.repeat.set(2, 9)
const carbonPlateMap = makeCarbonTexture()
carbonPlateMap.repeat.set(1 / 12, 1 / 12)

const matCarbonTube = new THREE.MeshPhysicalMaterial({
  map: carbonTubeMap,
  roughness: 0.34,
  metalness: 0.3,
  clearcoat: 0.7,
  clearcoatRoughness: 0.25,
})
const matCarbonPlate = new THREE.MeshPhysicalMaterial({
  map: carbonPlateMap,
  roughness: 0.4,
  metalness: 0.25,
  clearcoat: 0.5,
  clearcoatRoughness: 0.35,
})
const matAlu = new THREE.MeshStandardMaterial({ color: 0x97a2b1, metalness: 1, roughness: 0.32 })
const matAno = new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.9, roughness: 0.42 })
const matSteel = new THREE.MeshStandardMaterial({ color: 0xe2e7ee, metalness: 1, roughness: 0.18 })
const matServo = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5, metalness: 0.25 })
const matServoEnd = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.68, metalness: 0.15 })
const matAccent = new THREE.MeshStandardMaterial({ color: 0xd6452a, roughness: 0.45, metalness: 0.2 })
const matRubber = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.95, metalness: 0 })
const matCable = new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.55, metalness: 0.1 })

// ---------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------
function shadow(mesh) {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function roundedRectPath(w, h, r, cx = 0, cy = 0) {
  const p = new THREE.Path()
  const x = cx - w / 2
  const y = cy - h / 2
  p.moveTo(x + r, y)
  p.lineTo(x + w - r, y)
  p.quadraticCurveTo(x + w, y, x + w, y + r)
  p.lineTo(x + w, y + h - r)
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  p.lineTo(x + r, y + h)
  p.quadraticCurveTo(x, y + h, x, y + h - r)
  p.lineTo(x, y + r)
  p.quadraticCurveTo(x, y, x + r, y)
  return p
}

function roundedRectShape(w, h, r, cx = 0, cy = 0) {
  return new THREE.Shape(roundedRectPath(w, h, r, cx, cy).getPoints(10))
}

function addHole(shape, x, y, r) {
  const p = new THREE.Path()
  p.absarc(x, y, r, 0, Math.PI * 2, true)
  shape.holes.push(p)
}

function addSlot(shape, w, h, r, cx, cy) {
  shape.holes.push(roundedRectPath(w, h, r, cx, cy))
}

function extrude(shape, depth, mat, bevel = 0.5) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 22,
  })
  return shadow(new THREE.Mesh(geo, mat))
}

// Plate lying flat: shape in the XY plane, thickness along Z, bottom at z0.
function plateXY(shape, thickness, mat, z0) {
  const m = extrude(shape, thickness, mat)
  m.position.z = z0
  return m
}

// Plate standing up: shape x is X, shape y is Z, thickness along Y, centered at y.
function plateXZ(shape, thickness, mat, y) {
  const m = extrude(shape, thickness, mat)
  m.geometry.rotateX(Math.PI / 2)
  m.position.y = y + thickness / 2
  return m
}

// Cylinder along +X, from 0 to len. rTip is the radius at the far end.
function cylinderX(rTip, rRoot, len, mat, seg = 36) {
  const geo = new THREE.CylinderGeometry(rTip, rRoot, len, seg)
  geo.rotateZ(-Math.PI / 2)
  geo.translate(len / 2, 0, 0)
  return shadow(new THREE.Mesh(geo, mat))
}

// Cylinder along +Z, from z0 to z0 + h.
function cylinderZ(r, h, mat, z0, seg = 36) {
  const geo = new THREE.CylinderGeometry(r, r, h, seg)
  geo.rotateX(Math.PI / 2)
  const m = shadow(new THREE.Mesh(geo, mat))
  m.position.z = z0 + h / 2
  return m
}

// Cylinder along +Y, from y0 to y0 + h.
function cylinderY(r, h, mat, y0, seg = 36) {
  const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat))
  m.position.y = y0 + h / 2
  return m
}

// Servo motor case: rounded body, dark end caps and a small label.
function makeServo(dx, dy, dz) {
  const g = new THREE.Group()
  g.add(shadow(new THREE.Mesh(new RoundedBoxGeometry(dx, dy, dz, 3, 2), matServo)))
  for (const s of [-1, 1]) {
    const cap = shadow(new THREE.Mesh(new RoundedBoxGeometry(3.2, dy + 0.8, dz + 0.8, 2, 1.2), matServoEnd))
    cap.position.x = s * (dx / 2 - 1.4)
    g.add(cap)
  }
  const label = shadow(new THREE.Mesh(new THREE.BoxGeometry(dx * 0.5, 0.7, dz * 0.28), matAccent))
  label.position.set(-dx * 0.1, -dy / 2 - 0.25, -dz * 0.12)
  g.add(label)
  const line = shadow(new THREE.Mesh(new THREE.BoxGeometry(dx * 0.44, 0.75, 1.6), matAlu))
  line.position.set(-dx * 0.1, -dy / 2 - 0.28, dz * 0.13)
  g.add(line)
  return g
}

// Servo horn disc whose axis is Y, from y0 to y0 + 3, with 4 screws.
function hornY(y0, z = 0) {
  const g = new THREE.Group()
  g.add(cylinderY(9.5, 3, matAno, y0, 40))
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const s = cylinderY(1.7, 1.4, matSteel, y0 + 3, 6)
    s.position.x = Math.cos(a) * 6
    s.position.z = z + Math.sin(a) * 6
    g.add(s)
  }
  const cap = cylinderY(3.6, 0.8, matSteel, y0 + 3)
  cap.position.z = z
  g.add(cap)
  return g
}

// Servo horn disc whose axis is Z, from z0 to z0 + 3, with 4 screws.
function hornZ(z0) {
  const g = new THREE.Group()
  g.add(cylinderZ(9.5, 3, matAno, z0, 40))
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const s = cylinderZ(1.7, 1.4, matSteel, z0 + 3, 6)
    s.position.x = Math.cos(a) * 6
    s.position.y = Math.sin(a) * 6
    g.add(s)
  }
  g.add(cylinderZ(3.6, 0.8, matSteel, z0 + 3))
  return g
}

// Small cable that hangs in a curve between two points.
function cable(a, b, sag) {
  const mid = a.clone().add(b).multiplyScalar(0.5)
  mid.z -= sag
  mid.y += sag * 0.4
  const curve = new THREE.CatmullRomCurve3([a, mid, b])
  return shadow(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.1, 8, false), matCable))
}

function boltHead(x, y, z) {
  const b = cylinderZ(3.4, 1.8, matAlu, 0, 6)
  b.position.x = x
  b.position.y = y
  b.position.z = z
  return b
}

function boltHeadY(x, y, z) {
  const b = cylinderY(3.4, 1.8, matAlu, 0, 6)
  b.position.x = x
  b.position.y = y
  b.position.z = z
  return b
}

// ---------------------------------------------------------------
// Leg model: coxa (turn) -> femur (lift) -> tibia (knee)
// ---------------------------------------------------------------
const leg = new THREE.Group()
leg.position.z = LEG_LIFT
scene.add(leg)

// ---- Body frame: carbon plate with a slot for the coxa servo ----
{
  const shape = roundedRectShape(68, 64, 8, -28, 0)
  addSlot(shape, 26, 46, 5, 0, 0)
  const bolts = [
    [-56, -22],
    [-56, 22],
    [-14, -24],
    [-14, 24],
  ]
  for (const [bx, by] of bolts) addHole(shape, bx, by, 2.4)
  leg.add(plateXY(shape, 4, matCarbonPlate, -2))
  for (const [bx, by] of bolts) leg.add(boltHead(bx, by, 2))
}

// ---- Coxa group: turns around Z ----
const yawGroup = new THREE.Group()
leg.add(yawGroup)

// Coxa servo stands under the body plate, the output shaft points up.
const coxaServo = makeServo(20, 40, 36)
coxaServo.position.set(0, 0, -6)
yawGroup.add(coxaServo)
yawGroup.add(cylinderZ(6.5, 3, matServoEnd, 12))
yawGroup.add(hornZ(15))

// Coxa top plate (aluminium), with a window that shows the horn.
{
  const shape = roundedRectShape(60, 32, 6, 22, 0)
  addSlot(shape, 22, 22, 11, 0, 0)
  addHole(shape, 42, -6, 2)
  addHole(shape, 42, 6, 2)
  yawGroup.add(plateXY(shape, 4, matAlu, 18))
}

// Coxa side plates (aluminium) that hold the femur servo.
{
  const shape = roundedRectShape(46, 42, 8, L1, -1)
  addSlot(shape, 22, 22, 11, L1, 0)
  for (const [bx, bz] of [
    [L1 - 16, -14],
    [L1 - 16, 13],
    [L1 + 16, -14],
    [L1 + 16, 13],
  ]) {
    addHole(shape, bx, bz, 2)
  }
  yawGroup.add(plateXZ(shape, 3, matAlu, -12.5))
  yawGroup.add(plateXZ(shape, 3, matAlu, 12.5))
  for (const s of [-1, 1]) {
    for (const [bx, bz] of [
      [L1 - 16, -14],
      [L1 - 16, 13],
      [L1 + 16, -14],
      [L1 + 16, 13],
    ]) {
      const b = cylinderY(3, 1.6, matAlu, 0, 6)
      b.position.set(bx, s * 14 + (s > 0 ? 0 : -1.6), bz)
      yawGroup.add(b)
    }
  }
}

// Femur servo: belongs to the coxa, lifts the femur around Y.
{
  const femurServo = makeServo(40, 20, 38)
  femurServo.position.set(L1, 0, -2)
  yawGroup.add(femurServo)
}
yawGroup.add(cable(new THREE.Vector3(6, 9, -22), new THREE.Vector3(L1 - 16, 9, -12), 9))

// ---- Femur group: lifts around Y ----
const femurGroup = new THREE.Group()
femurGroup.position.x = L1
yawGroup.add(femurGroup)

{
  const horn = hornY(14)
  femurGroup.add(horn)

  // Proximal bracket plate, next to the horn
  const plate = roundedRectShape(46, 16, 4, 12, 0)
  addHole(plate, -4, 0, 2)
  addHole(plate, 28, 0, 2)
  femurGroup.add(plateXZ(plate, 4, matAlu, 19.5))
  femurGroup.add(boltHeadY(-4, 23.5, 0))
  femurGroup.add(boltHeadY(28, 23.5, 0))

  // Clamp that joins the bracket to the carbon tube
  const clamp = shadow(new THREE.Mesh(new RoundedBoxGeometry(12, 20, 18, 2, 2), matAlu))
  clamp.position.set(26, 12, 0)
  femurGroup.add(clamp)

  // Carbon tube with aluminium collars
  const collarStart = cylinderX(8.4, 8.4, 12, matAlu)
  collarStart.position.x = 19
  femurGroup.add(collarStart)

  const tube = cylinderX(6.5, 6.5, L2 - 46, matCarbonTube)
  tube.position.x = 26
  femurGroup.add(tube)

  const collarEnd = cylinderX(8.4, 8.4, 12, matAlu)
  collarEnd.position.x = L2 - 30
  femurGroup.add(collarEnd)

  // Knee bracket plates for the tibia servo
  const kneeShape = roundedRectShape(40, 42, 8, L2, -1)
  addSlot(kneeShape, 22, 22, 11, L2, 0)
  for (const [bx, bz] of [
    [L2 - 14, -14],
    [L2 - 14, 13],
    [L2 + 14, -14],
    [L2 + 14, 13],
  ]) {
    addHole(kneeShape, bx, bz, 2)
  }
  femurGroup.add(plateXZ(kneeShape, 3, matAlu, -12.5))
  femurGroup.add(plateXZ(kneeShape, 3, matAlu, 12.5))
  for (const s of [-1, 1]) {
    for (const [bx, bz] of [
      [L2 - 14, -14],
      [L2 - 14, 13],
      [L2 + 14, -14],
      [L2 + 14, 13],
    ]) {
      const b = cylinderY(3, 1.6, matAlu, 0, 6)
      b.position.set(bx, s * 14 + (s > 0 ? 0 : -1.6), bz)
      femurGroup.add(b)
    }
  }

  // Top bridge over the tibia servo
  femurGroup.add(plateXY(roundedRectShape(36, 32, 6, L2 - 2, 0), 4, matAlu, 18))

  // Tibia servo: belongs to the femur
  const tibiaServo = makeServo(40, 20, 38)
  tibiaServo.position.set(L2, 0, -2)
  femurGroup.add(tibiaServo)
}
femurGroup.add(cable(new THREE.Vector3(8, 7, -12), new THREE.Vector3(L2 - 12, 7, -12), 16))

// ---- Tibia group: bends around Y ----
const tibiaGroup = new THREE.Group()
tibiaGroup.position.x = L2
femurGroup.add(tibiaGroup)

{
  tibiaGroup.add(hornY(14))

  // Proximal bracket plate and clamp
  const plate = roundedRectShape(38, 14, 4, 12, 0)
  addHole(plate, -3, 0, 2)
  addHole(plate, 25, 0, 2)
  tibiaGroup.add(plateXZ(plate, 3.5, matAlu, 19.3))
  tibiaGroup.add(boltHeadY(-3, 22.8, 0))
  tibiaGroup.add(boltHeadY(25, 22.8, 0))

  const clamp = shadow(new THREE.Mesh(new RoundedBoxGeometry(10, 18, 15, 2, 2), matAlu))
  clamp.position.set(23, 12, 0)
  tibiaGroup.add(clamp)

  const collarStart = cylinderX(7.4, 7.4, 12, matAlu)
  collarStart.position.x = 17
  tibiaGroup.add(collarStart)

  // Tapered carbon tube
  const tube = cylinderX(4.2, 6.4, L3 - 36, matCarbonTube)
  tube.position.x = 22
  tibiaGroup.add(tube)

  // Tip collar and rubber foot
  const collarEnd = cylinderX(5, 5.4, 12, matAlu)
  collarEnd.position.x = L3 - 17
  tibiaGroup.add(collarEnd)

  const foot = shadow(new THREE.Mesh(new THREE.SphereGeometry(6, 28, 20), matRubber))
  foot.position.set(L3 - 5, 0, 0)
  foot.scale.set(1.2, 1.05, 1.05)
  tibiaGroup.add(foot)
}

// ---------------------------------------------------------------
// Inverse kinematics
// Target (x, y, z) is the foot position in the hip frame, in mm.
// Returns the coxa yaw, the femur lift and the knee angle, in radians.
// ---------------------------------------------------------------
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v))
}

function solveIK(x, y, z) {
  const yaw = Math.atan2(y, x)

  let reach = Math.hypot(x, y) - L1 // horizontal distance from hip joint to foot
  let height = z
  const dist = Math.hypot(reach, height)

  const dMax = L2 + L3 - 0.5
  const dMin = Math.abs(L2 - L3) + 0.5
  let outOfReach = false
  let d = dist
  if (dist > dMax) {
    d = dMax
    outOfReach = true
  }
  if (dist < dMin) {
    d = dMin
    outOfReach = true
  }
  if (outOfReach) {
    const k = d / Math.max(dist, 1e-6)
    reach *= k
    height *= k
  }

  const lineAngle = Math.atan2(height, reach) // hip to foot line, above horizontal
  const hipToKnee = Math.acos(clamp((L2 * L2 + d * d - L3 * L3) / (2 * L2 * d), -1, 1))
  const knee = Math.acos(clamp((L2 * L2 + L3 * L3 - d * d) / (2 * L2 * L3), -1, 1))

  return { yaw, femur: lineAngle + hipToKnee, knee, outOfReach }
}

function poseLeg({ yaw, femur, knee }) {
  yawGroup.rotation.z = yaw
  femurGroup.rotation.y = -femur
  tibiaGroup.rotation.y = Math.PI - knee
}

// ---------------------------------------------------------------
// Walking path of the foot, relative to the hip. phase: 0..1
// Stance (60%): the foot slides back on the ground.
// Swing (40%): the foot lifts and moves to the front.
// ---------------------------------------------------------------
function gaitFoot(phase, stride, lift) {
  let x
  let z
  if (phase < SWING) {
    const u = phase / SWING
    const smooth = u * u * (3 - 2 * u)
    x = -stride / 2 + stride * smooth
    z = GROUND_Z + lift * Math.sin(Math.PI * u)
  } else {
    const u = (phase - SWING) / (1 - SWING)
    x = stride / 2 - stride * u
    z = GROUND_Z
  }
  return [x, FOOT_Y, z]
}

// Foot path line on the ground
const trailGeo = new THREE.BufferGeometry()
const trail = new THREE.LineLoop(
  trailGeo,
  new THREE.LineBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.8 }),
)
scene.add(trail)

function rebuildTrail() {
  const pts = []
  const n = 180
  for (let i = 0; i < n; i++) {
    const p = gaitFoot(i / n, state.stride, state.lift)
    pts.push(new THREE.Vector3(p[0], p[1], p[2] + LEG_LIFT + 0.8))
  }
  trailGeo.setFromPoints(pts)
}

// ---------------------------------------------------------------
// UI
// ---------------------------------------------------------------
const panel = document.getElementById('panel')
const ui = {
  walk: document.getElementById('mode-walk'),
  manual: document.getElementById('mode-manual'),
  speed: document.getElementById('speed'),
  stride: document.getElementById('stride'),
  lift: document.getElementById('lift'),
  footX: document.getElementById('foot-x'),
  footY: document.getElementById('foot-y'),
  footZ: document.getElementById('foot-z'),
  speedOut: document.getElementById('speed-out'),
  strideOut: document.getElementById('stride-out'),
  liftOut: document.getElementById('lift-out'),
  footXOut: document.getElementById('foot-x-out'),
  footYOut: document.getElementById('foot-y-out'),
  footZOut: document.getElementById('foot-z-out'),
  angCoxa: document.getElementById('ang-coxa'),
  angFemur: document.getElementById('ang-femur'),
  angKnee: document.getElementById('ang-knee'),
  warning: document.getElementById('warning'),
}

const state = {
  mode: 'walk',
  speed: 1,
  stride: 70,
  lift: 35,
  footX: 0,
  footY: 155,
  footZ: -80,
  phase: 0,
  groundOffset: 0,
}

function showLabels() {
  ui.speedOut.textContent = state.speed.toFixed(2).replace(/0$/, '') + '×'
  ui.strideOut.textContent = state.stride + ' mm'
  ui.liftOut.textContent = state.lift + ' mm'
  ui.footXOut.textContent = state.footX + ' mm'
  ui.footYOut.textContent = state.footY + ' mm'
  ui.footZOut.textContent = state.footZ + ' mm'
}

function setMode(mode) {
  state.mode = mode
  panel.dataset.mode = mode
  ui.walk.classList.toggle('active', mode === 'walk')
  ui.manual.classList.toggle('active', mode === 'manual')
  trail.visible = mode === 'walk'
}

ui.walk.addEventListener('click', () => setMode('walk'))
ui.manual.addEventListener('click', () => setMode('manual'))

ui.speed.addEventListener('input', () => {
  state.speed = Number(ui.speed.value)
  showLabels()
})
for (const key of ['stride', 'lift']) {
  ui[key].addEventListener('input', () => {
    state[key] = Number(ui[key].value)
    showLabels()
    rebuildTrail()
  })
}
for (const key of ['footX', 'footY', 'footZ']) {
  ui[key].addEventListener('input', () => {
    state[key] = Number(ui[key].value)
    showLabels()
  })
}

showLabels()
rebuildTrail()

// ---------------------------------------------------------------
// Animation loop
// ---------------------------------------------------------------
let lastTime = performance.now()
let labelTimer = 0

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05)
  lastTime = now
  let target

  if (state.mode === 'walk') {
    state.phase = (state.phase + (dt * state.speed) / CYCLE) % 1
    target = gaitFoot(state.phase, state.stride, state.lift)

    // Move the ground grid backwards so the leg looks like it walks forward.
    const speedMm = state.stride / (((1 - SWING) * CYCLE) / state.speed)
    state.groundOffset = (state.groundOffset + speedMm * dt) % GRID
    grid.position.x = -state.groundOffset
  } else {
    target = [state.footX, state.footY, state.footZ]
  }

  const ik = solveIK(target[0], target[1], target[2])
  poseLeg(ik)

  labelTimer += dt
  if (labelTimer > 0.08) {
    labelTimer = 0
    const deg = (r) => (r * 180) / Math.PI
    ui.angCoxa.textContent = deg(ik.yaw).toFixed(0) + '°'
    ui.angFemur.textContent = deg(ik.femur).toFixed(0) + '°'
    ui.angKnee.textContent = deg(Math.PI - ik.knee).toFixed(0) + '°'
    ui.warning.hidden = !ik.outOfReach
  }

  controls.update()
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

requestAnimationFrame(frame)

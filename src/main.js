import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// ---------------------------------------------------------------
// Leg sizes (millimetres). X = forward, Y = side, Z = up.
// ---------------------------------------------------------------
const L1 = 28 // coxa
const L2 = 85 // femur
const L3 = 130 // tibia

const CYCLE = 2 // seconds for one full step at speed 1x
const SWING = 0.4 // part of the cycle when the foot is in the air
const FOOT_Y = 155 // side distance of the foot from the hip (mm)
const GROUND_Z = -80 // foot height when it touches the ground (mm)
const GRID = 50 // ground grid cell size (mm)

// ---------------------------------------------------------------
// Renderer, camera, lights
// ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.getElementById('scene').appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0d1118)
scene.fog = new THREE.Fog(0x0d1118, 1000, 2100)

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 4000)
camera.up.set(0, 0, 1)
camera.position.set(250, -270, 175)

const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 85, -35)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.minDistance = 120
controls.maxDistance = 1500
controls.maxPolarAngle = Math.PI * 0.495

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a2030, 1.7))

const sun = new THREE.DirectionalLight(0xffffff, 3)
sun.position.set(250, -300, 520)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = -460
sun.shadow.camera.right = 460
sun.shadow.camera.top = 460
sun.shadow.camera.bottom = -460
sun.shadow.camera.near = 50
sun.shadow.camera.far = 1600
sun.shadow.bias = -0.0005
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
// Leg model: coxa (turn) -> femur (lift) -> tibia (knee)
// ---------------------------------------------------------------
const matServo = new THREE.MeshStandardMaterial({ color: 0x252c3a, roughness: 0.45, metalness: 0.55 })
const matCoxa = new THREE.MeshStandardMaterial({ color: 0x3f8fe6, roughness: 0.35, metalness: 0.35 })
const matFemur = new THREE.MeshStandardMaterial({ color: 0xf2a63b, roughness: 0.35, metalness: 0.3 })
const matTibia = new THREE.MeshStandardMaterial({ color: 0xcfd8e6, roughness: 0.3, metalness: 0.55 })
const matFoot = new THREE.MeshStandardMaterial({ color: 0xff5d5d, roughness: 0.4, metalness: 0.2 })

// Tapered link along +X, from 0 to len. rEnd is the radius at the far end.
function link(rEnd, rStart, len, material) {
  const geo = new THREE.CylinderGeometry(rEnd, rStart, len, 28)
  geo.rotateZ(-Math.PI / 2)
  geo.translate(len / 2, 0, 0)
  const mesh = new THREE.Mesh(geo, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// Joint disc with the axis along Y (the servo rotation axis).
function joint(radius, width, material) {
  const geo = new THREE.CylinderGeometry(radius, radius, width, 32)
  geo.rotateX(Math.PI / 2)
  const mesh = new THREE.Mesh(geo, material)
  mesh.castShadow = true
  return mesh
}

function ball(radius, material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material)
  mesh.castShadow = true
  return mesh
}

const leg = new THREE.Group()
scene.add(leg)

// Body mount behind the hip
const mount = new THREE.Mesh(new THREE.BoxGeometry(36, 38, 30), matServo)
mount.position.set(-20, 0, 0)
mount.castShadow = true
mount.receiveShadow = true
leg.add(mount)

// Coxa group: turns around Z
const yawGroup = new THREE.Group()
leg.add(yawGroup)
const hip = joint(13, 26, matServo)
yawGroup.add(hip)
const hipCap = ball(6, matTibia)
hipCap.position.y = 13.5
yawGroup.add(hipCap)
const hipCap2 = ball(6, matTibia)
hipCap2.position.y = -13.5
yawGroup.add(hipCap2)
yawGroup.add(link(10, 10, L1, matCoxa))

// Femur group: lifts around Y, placed at the end of the coxa
const femurGroup = new THREE.Group()
femurGroup.position.x = L1
yawGroup.add(femurGroup)
femurGroup.add(joint(12, 22, matServo))
femurGroup.add(link(9, 12, L2, matFemur))

// Tibia group: bends around Y, placed at the knee
const tibiaGroup = new THREE.Group()
tibiaGroup.position.x = L2
femurGroup.add(tibiaGroup)
tibiaGroup.add(joint(10, 20, matServo))
tibiaGroup.add(link(5, 10, L3, matTibia))
const tip = ball(6, matFoot)
tip.position.x = L3
tibiaGroup.add(tip)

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
const trail = new THREE.LineLoop(trailGeo, new THREE.LineBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.8 }))
scene.add(trail)

function rebuildTrail() {
  const pts = []
  const n = 180
  for (let i = 0; i < n; i++) {
    const p = gaitFoot(i / n, state.stride, state.lift)
    pts.push(new THREE.Vector3(p[0], p[1], p[2] + 1))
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

# Hexapod leg: 3D model and simulation

A 3D model of one hexapod leg in the browser, made with Three.js.
The leg has 3 joints: coxa (turn), femur (lift) and tibia (knee).
A small inverse kinematics solver moves the foot to a target point.

## Run locally

```sh
bun install
bun run dev
```

Open the URL printed by Vite.

## What you see

- **Coxa** (blue) turns the leg around the vertical axis.
- **Femur** (orange) lifts the leg.
- **Tibia** (silver) bends at the knee. The red ball is the foot.
- The blue line is the walking path of the foot.

## Modes

- **Walk**: the foot follows a step cycle. It slides back on the ground for
  60% of the cycle, then it lifts and moves forward for 40%.
  The ground grid moves back so the leg looks like it walks forward.
  You can change the speed, the step length and the step height.
- **Manual pose**: you move the foot with 3 sliders (forward, side, height).
  The leg follows the foot with inverse kinematics.

The panel shows the 3 joint angles for the current pose.
If the target is too far away, the leg shows the nearest point it can reach.

## Leg sizes

| Part | Length |
| --- | --- |
| Coxa | 28 mm |
| Femur | 85 mm |
| Tibia | 130 mm |

Change `L1`, `L2` and `L3` at the top of `src/main.js` to use other sizes.

## Files

- `index.html`: page and control panel.
- `src/main.js`: 3D model, inverse kinematics and walking animation.
- `src/style.css`: styles.

## Math

The solver gets the foot point (x, y, z) in the hip frame (mm):

1. Coxa angle: `yaw = atan2(y, x)`.
2. Take the coxa length off the horizontal distance, then the hip to foot
   distance is `d = sqrt(reach² + z²)`.
3. The femur and tibia angles come from the law of cosines on the triangle
   hip, knee and foot.

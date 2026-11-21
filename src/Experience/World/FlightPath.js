import * as THREE from 'three'

export const FLIGHT_DURATION = 21.5
export const ORBIT_START = 3
export const ORBIT_END = 8
export const ARRIVAL_START = 17
export const TATOOINE_PLACEMENT = ['Tatooine', 5, -16, -3, 8, 330, 5.5]
const [, , desktopX, mobileX, planetY, planetZ, planetRadius] = TATOOINE_PLACEMENT
const EXIT_END = 10.5
const exitSpeed = 19
// Time, distance from HOME, forward speed. Hermite joins preserve velocity.
const cruise = [[EXIT_END, 260, exitSpeed], [13, 190, 35], [17, 63, 25], [19, 20, 14], [FLIGHT_DURATION, 0, 0]]
const ease = (t, a, b) => THREE.MathUtils.smootherstep(t, a, b)

function hermite(a, b, speedA, speedB, t, duration) {
  const u = t / duration
  const u2 = u * u, u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * speedA * duration
    + (-2 * u3 + 3 * u2) * b + (u3 - u2) * speedB * duration
}

export function flightPose(time, homeDistance, position, rotation, aspect = 1.6, mobile = false) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const centerX = mobile ? mobileX : desktopX
  // Reserve enough horizontal frame for the whole planet on a narrow screen.
  const radius = Math.max(16, planetRadius * 1.16 / (Math.tan(Math.PI / 8) * aspect))
  const orbitY = planetY + 2.5
  const angularSpeed = Math.PI / (ORBIT_END - ORBIT_START)
  const lateralSpeed = radius * angularSpeed
  let look = 1
  if (t < ORBIT_START) {
    const startZ = Math.max(homeDistance + 360, planetZ + radius + 24)
    position.set(
      hermite(centerX - 8, centerX, 0, lateralSpeed, t, ORBIT_START),
      hermite(0, orbitY, 0, 0, t, ORBIT_START),
      hermite(startZ, planetZ + radius, -5, 0, t, ORBIT_START),
    )
  } else if (t <= ORBIT_END) {
    const angle = (t - ORBIT_START) * angularSpeed
    position.set(centerX + radius * Math.sin(angle), orbitY, planetZ + radius * Math.cos(angle))
  } else if (t < EXIT_END) {
    const elapsed = t - ORBIT_END, duration = EXIT_END - ORBIT_END
    position.set(
      hermite(centerX, 0, -lateralSpeed, 0, elapsed, duration),
      hermite(orbitY, 0, 0, 0, elapsed, duration),
      hermite(planetZ - radius, homeDistance + cruise[0][1], 0, -exitSpeed, elapsed, duration),
    )
    look = 1 - ease(t, ORBIT_END, EXIT_END)
  } else {
    const i = cruise.findIndex((key, index) => index < cruise.length - 1 && t <= cruise[index + 1][0])
    const [from, fromZ, fromSpeed] = cruise[i], [to, toZ, toSpeed] = cruise[i + 1]
    position.set(0, 0, homeDistance + hermite(fromZ, toZ, -fromSpeed, -toSpeed, t - from, to - from))
    look = 0
  }

  // Unwrap the orbit's yaw from front to back, then turn smoothly toward HOME.
  const dx = centerX - position.x, dz = planetZ - position.z
  let yaw = Math.atan2(-dx, -dz)
  if (t > ORBIT_END && yaw < 0) yaw += 2 * Math.PI
  const pitch = Math.atan2(planetY - position.y, Math.hypot(dx, dz))
  rotation.set(pitch * look, t > ORBIT_END && look > 0 ? THREE.MathUtils.lerp(2 * Math.PI, yaw, look) : yaw * look, 0, 'YXZ')

  return {
    rush: ease(t, EXIT_END, 14) * (1 - ease(t, 16, FLIGHT_DURATION - 0.4)),
    fade: ease(t, 0, 0.7) * (1 - ease(t, 18.5, FLIGHT_DURATION - 0.4)),
    arrival: ease(t, ARRIVAL_START, FLIGHT_DURATION),
  }
}

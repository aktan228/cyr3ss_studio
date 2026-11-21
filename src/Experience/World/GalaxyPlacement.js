import { Config } from '../Config.js'

// Anchor the nucleus to the upper-right corner of the opening view in world space.
export function setHomeCornerPosition(position, width, height, homeQuaternion) {
  const aspect = width / height
  const halfHeight = Math.tan(Config.camera.fov * Math.PI / 360) * 143
  return position.set(halfHeight * aspect * .83, halfHeight * .77, -135)
    .applyQuaternion(homeQuaternion)
}

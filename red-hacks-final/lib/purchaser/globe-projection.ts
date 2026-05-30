// Globe projection math kept in sync with cobe's internal marker placement.
//
// cobe converts a [lat, lng] marker location into a unit-sphere position with:
//   lat' = lat * PI / 180
//   lng' = lng * PI / 180 - PI
//   S    = cos(lat')
//   pos  = [ -S * cos(lng'), sin(lat'), S * sin(lng') ]
//
// We render the dotted base globe with cobe and draw our own markers / arcs on a
// 2D overlay. To keep the overlay glued to the rotating globe we reproduce the
// same base position here and apply the same phi (yaw) / theta (pitch) rotation
// that we feed into cobe each frame.

export type Vec3 = { x: number; y: number; z: number }

export type ProjectedPoint = {
  x: number // screen x (px)
  y: number // screen y (px)
  z: number // depth in [-1, 1]; > 0 means front hemisphere (visible)
  visible: boolean
}

const { PI, sin, cos } = Math

export function geoToVec3(lat: number, lng: number): Vec3 {
  const la = (lat * PI) / 180
  const lo = (lng * PI) / 180 - PI
  const s = cos(la)
  return { x: -s * cos(lo), y: sin(la), z: s * sin(lo) }
}

// Rotate a base sphere position by yaw (phi) about the Y axis and pitch (theta)
// about the X axis, matching cobe's render orientation, then orthographically
// project onto the canvas.
export function projectVec3(
  v: Vec3,
  phi: number,
  theta: number,
  centerX: number,
  centerY: number,
  radius: number,
): ProjectedPoint {
  // Yaw about Y.
  const x1 = v.x * cos(phi) + v.z * sin(phi)
  const z1 = -v.x * sin(phi) + v.z * cos(phi)
  const y1 = v.y
  // Pitch about X.
  const y2 = y1 * cos(theta) - z1 * sin(theta)
  const z2 = y1 * sin(theta) + z1 * cos(theta)
  const x2 = x1
  return {
    x: centerX + x2 * radius,
    y: centerY - y2 * radius,
    z: z2,
    visible: z2 > 0.02,
  }
}

export function projectGeo(
  lat: number,
  lng: number,
  phi: number,
  theta: number,
  centerX: number,
  centerY: number,
  radius: number,
): ProjectedPoint {
  return projectVec3(geoToVec3(lat, lng), phi, theta, centerX, centerY, radius)
}

// Compute the yaw (phi) and pitch (theta) needed to bring a [lat, lng] location
// to the front-center of the globe.
export function focusAngles(lat: number, lng: number): { phi: number; theta: number } {
  const lo = (lng * PI) / 180 - PI
  // Solve x1 = 0 with z1 > 0 -> phi = PI/2 - lo.
  const phi = PI / 2 - lo
  // Tilt so the latitude sits at the vertical center.
  const theta = (lat * PI) / 180
  return { phi, theta }
}

// Shortest signed angular delta from a -> b, result in (-PI, PI].
export function shortestAngleDelta(a: number, b: number): number {
  let d = (b - a) % (2 * PI)
  if (d > PI) d -= 2 * PI
  if (d < -PI) d += 2 * PI
  return d
}

// Sample points along a great-circle-ish arc between two geo coords, lifted off
// the surface so the connection reads as a 3D arc.
export function arcPoints(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  segments = 48,
): Vec3[] {
  const a = geoToVec3(fromLat, fromLng)
  const b = geoToVec3(toLat, toLng)
  const pts: Vec3[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    // Linear interpolate then re-normalize to ride the sphere surface.
    let x = a.x + (b.x - a.x) * t
    let y = a.y + (b.y - a.y) * t
    let z = a.z + (b.z - a.z) * t
    const len = Math.sqrt(x * x + y * y + z * z) || 1
    x /= len
    y /= len
    z /= len
    // Lift the middle of the arc outward for a curved appearance.
    const lift = 1 + Math.sin(t * PI) * 0.18
    pts.push({ x: x * lift, y: y * lift, z: z * lift })
  }
  return pts
}

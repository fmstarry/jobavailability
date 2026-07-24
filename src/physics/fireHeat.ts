// API 521 (6th ed.) external pool-fire heat input, simplified for this tool:
//
//   Q [W] = 43200 * F * A_wetted[m^2]^0.82   (adequately drained/protected)
//
// which is the SI-unit equivalent of the well known Q = 21000*F*A^0.82
// (Btu/hr, ft^2) correlation. F is an environment factor (1.0 bare metal,
// lower with insulation or approved drainage/firefighting credits -- see
// API 521 Table 5 for rigorous values; this tool takes F as a direct
// input so any published value can be used).
//
// Vessel geometry is simplified to a bare cylinder (head area/volume
// neglected) for tractability. Only the liquid-wetted shell area within
// 7.62 m (25 ft) of grade is counted, per API 521's fire-height limit.

export type VesselOrientation = 'vertical' | 'horizontal';

export interface VesselGeometry {
  orientation: VesselOrientation;
  diameter: number; // m
  length: number; // m (tan-tan, cylindrical section)
  elevation: number; // m, height of vessel bottom (or, for horizontal, bottom of shell) above grade
}

export function vesselVolume(geom: VesselGeometry): number {
  return (Math.PI / 4) * geom.diameter * geom.diameter * geom.length;
}

const FIRE_HEIGHT_LIMIT = 7.62; // m (25 ft)

// Wetted shell area [m^2] exposed to fire, given current liquid volume
// fraction (0..1) of the vessel.
export function wettedFireArea(geom: VesselGeometry, liquidVolFrac: number): number {
  const { orientation, diameter: D, length: L, elevation } = geom;
  const capHeight = Math.max(0, FIRE_HEIGHT_LIMIT - elevation);

  if (orientation === 'vertical') {
    const liquidHeight = Math.min(L, liquidVolFrac * L);
    const exposedHeight = Math.min(liquidHeight, capHeight, L);
    return Math.PI * D * exposedHeight;
  }

  // Horizontal cylinder: liquid height h from bottom (0..D) via circular
  // segment area fraction = liquidVolFrac (segment area / circle area).
  const R = D / 2;
  const h = solveSegmentHeight(liquidVolFrac, R);
  const exposedHeight = Math.min(h, capHeight, D);
  if (exposedHeight <= 0) return 0;
  const theta = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - exposedHeight / R)));
  const arcLength = R * theta;
  return arcLength * L;
}

// Solve for liquid height h in a horizontal cylinder of radius R such that
// the circular-segment area fraction equals `fracFull` (0..1).
function solveSegmentHeight(fracFull: number, R: number): number {
  if (fracFull <= 0) return 0;
  if (fracFull >= 1) return 2 * R;
  let lo = 0;
  let hi = 2 * R;
  const circleArea = Math.PI * R * R;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    const theta = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - mid / R)));
    const segArea = 0.5 * R * R * (theta - Math.sin(theta));
    if (segArea / circleArea < fracFull) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// exponent: 0.82 for unconfined pool fires (default). Worley KS-PR-DEG-0140
// Section 6.10.11.3.3 (citing API 521 Section 4.4.13.3) recommends raising
// the wetted-area exponent to 1.0 for partially confined fires to account
// for higher heat fluxes and more complete exposure of the wetted surface.
export function fireHeatInput(
  geom: VesselGeometry,
  liquidVolFrac: number,
  F: number,
  confined = false,
): number {
  const A = wettedFireArea(geom, liquidVolFrac);
  if (A <= 0) return 0;
  return 43200 * F * Math.pow(A, confined ? 1.0 : 0.82);
}

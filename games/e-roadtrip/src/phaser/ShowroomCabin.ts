import type { ShowroomPoint, ShowroomProfile } from './ShowroomGeometry';
import type { ShowroomFace } from './ShowroomRaster';

type Glass = NonNullable<ShowroomFace['glass']>;
type Ring = {
  z: number;
  top: (u: number) => ShowroomPoint;
  side: (side: number, t: number) => ShowroomPoint;
  frame: number;
};
type Sill = (z: number, x: number) => ShowroomPoint;
type Section = { z: number; height: number; width: number };
type Aperture = { from: number; to: number; breadth: number; kind: 'windscreen' | 'backlight' | 'roof' };

// Monotone cubic interpolation keeps the specified header heights and rounds the
// changes of slope without overshooting a low bonnet or the top of the roof.
function roofSlope(sections: Section[], i: number): number {
  const current = sections[i];
  const a = sections[Math.max(0, i - 1)], b = sections[Math.min(sections.length - 1, i + 1)];
  if (i === 0) return (b.height - current.height) / (b.z - current.z);
  const left = (current.height - a.height) / (current.z - a.z);
  if (i === sections.length - 1) return left;
  const right = (b.height - current.height) / (b.z - current.z);
  return left * right <= 0 ? 0 : 2 * left * right / (left + right);
}

export function buildShowroomCabin(
  profile: ShowroomProfile, id: string, sill: Sill,
  paint: (shade: number, ...points: ShowroomPoint[]) => void,
  trim: (hex: number, ...points: ShowroomPoint[]) => void,
  glaze: (kind: Glass, hex: number, ...points: ShowroomPoint[]) => void
): Ring[] {
  const { halfLength, halfWidth, roof, headers, sideGlass } = profile;
  const sections = profile.canopy.map(([z, h, w]) => ({
    z, height: h ? h * roof : sill(z * halfLength, 0)[1] - .006, width: w * halfWidth
  }));
  const slopes = sections.map((_, i) => roofSlope(sections, i));
  const tail = sections[0].z, nose = sections[sections.length - 1].z;
  const rearHeader = sections[headers[0]].z, frontHeader = sections[headers[1]].z;
  const juniper = id === 'tesla_model_y_lr';
  const polo = id === 'vw_id3_pro';
  const flushGlazing = polo || juniper;
  const apertures: Aperture[] = [
    { from: tail + .015, to: rearHeader - .012, breadth: juniper ? .89 : .82, kind: 'backlight' },
    { from: frontHeader + .008, to: nose - .016, breadth: juniper ? .90 : .84, kind: 'windscreen' }
  ];
  if (profile.glassRoof) apertures.push({
    from: rearHeader + (juniper ? .018 : .055), to: frontHeader - (juniper ? .016 : .032),
    breadth: juniper ? .85 : .67, kind: 'roof'
  });
  const [start, quarter, pillar, end] = sideGlass;
  const rearWindowRake = polo ? .115 : 0;
  const cuts = new Set([start, pillar - .018, pillar + .018, end]);
  if (quarter !== null) {
    cuts.add(quarter - .014);
    cuts.add(quarter + .014);
  }
  // The Polo's rear door glass ends against a broad, raked C-pillar.
  if (rearWindowRake) cuts.add(start + rearWindowRake);
  sections.forEach(({ z }, i) => {
    cuts.add(z);
    if (i > 0 && z - sections[i - 1].z > .20) cuts.add((z + sections[i - 1].z) / 2);
  });
  for (const light of apertures) {
    const radius = Math.min(.047, (light.to - light.from) / 4);
    for (const z of [light.from, light.from + radius, light.to - radius, light.to]) cuts.add(z);
  }

  function ring(z: number): Ring {
    let i = 0;
    while (i < sections.length - 2 && sections[i + 1].z < z) i++;
    const a = sections[i], b = sections[i + 1], span = b.z - a.z, t = (z - a.z) / span;
    const h = a.height + (b.height - a.height) * t * t * (3 - 2 * t)
      + span * t * (1 - t) * ((1 - t) * slopes[i] - t * slopes[i + 1]);
    const w = a.width + (b.width - a.width) * t;
    const sweep = (flushGlazing ? -.08 : -.20) * Math.max(-1, Math.min(1, z / (z < 0 ? .60 : .38)));
    const shoulder = sill(z * halfLength + sweep, 1);
    const rise = Math.max(0, h - shoulder[1]);
    const blend = Math.min(1, (z - tail) / .10, (nose - z) / .12);
    const deckHeight = blend < 1 ? sill(z * halfLength, 0)[1] : 0;
    const top = (u: number): ShowroomPoint => {
      const v = Math.abs(u);
      // On the Polo and Juniper the pane spans a straight transverse section.
      // Roll the outer rail down to the side glass beyond the pane and seal.
      const roll = flushGlazing ? Math.max(0, (v - .92) / .08) : v;
      const depth = z * halfLength + sweep * roll * roll;
      // Blend into the actual deck at the two ends, including its fender crests.
      const crown = Math.min(flushGlazing ? .065 : .11, rise * .25) * (roll * roll * .45 + roll ** 4 * .55);
      const deckRise = blend < 1 ? (1 - blend) * (sill(depth, v)[1] - deckHeight) : 0;
      return [u * w, h - crown + deckRise, depth];
    };
    const side = (s: number, fraction: number): ShowroomPoint => {
      const edge = top(s);
      const camber = .035 * Math.sin(Math.PI * fraction) * Math.min(1, rise / .35);
      return [s * (shoulder[0] * (1 - fraction) + w * fraction + camber),
        shoulder[1] - .024 + fraction * (edge[1] - shoulder[1] + .024),
        shoulder[2] + fraction * (edge[2] - shoulder[2])];
    };
    // At a high rear haunch the sill can meet or rise above the rail. Close
    // the aperture there with its pillar instead of turning the glass inside out.
    const opening = top(1)[1] - shoulder[1] + .024;
    const frame = opening > 0 ? Math.min(.5, .034 / opening) : .5;
    return { z, top, side, frame };
  }
  const rings = [...cuts].sort((a, b) => a - b).map(ring);
  const aperturesWithHeaders = apertures.map(aperture => ({
    ...aperture, rear: ring(aperture.from).top(0), front: ring(aperture.to).top(0)
  }));

  // The same transverse rings carry the paint, outer seals and panes. Every
  // aperture has a painted header and cant rail, even on panoramic roofs.
  const breadth = (r: Ring) => {
    const pane = apertures.find(light => r.z >= light.from && r.z <= light.to);
    if (!pane) return .68;
    const radius = Math.min(.047, (pane.to - pane.from) / 4);
    const corner = Math.min(1, (r.z - pane.from) / radius, (pane.to - r.z) / radius);
    return pane.breadth - .15 * (1 - corner);
  };
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i], mid = (a.z + b.z) / 2;
    const pane = aperturesWithHeaders.find(light => mid > light.from && mid < light.to);
    const wa = breadth(a), wb = breadth(b);
    // Loft the middle of the pane between its actual headers and side seals.
    // On a steep tailgate the centre of the glass must not bulge aft of the frame.
    const paneCentre = (r: Ring, width: number): ShowroomPoint => {
      if (flushGlazing && r.z > tail && r.z < nose) {
        const [, height, z] = r.top(width);
        return [0, height, z];
      }
      if (!pane) return r.top(0);
      const t = (r.z - pane.from) / (pane.to - pane.from);
      const edgeWeight = 4 * t * (1 - t);
      const [, edgeY, edgeZ] = r.top(width);
      return [0,
        (1 - edgeWeight) * (pane.rear[1] + t * (pane.front[1] - pane.rear[1])) + edgeWeight * edgeY,
        (1 - edgeWeight) * (pane.rear[2] + t * (pane.front[2] - pane.rear[2])) + edgeWeight * edgeZ];
    };
    const centreA = paneCentre(a, wa), centreB = paneCentre(b, wb);
    for (const s of [-1, 1]) {
      // z then x winds the upper face outwards; mirror the winding on the left.
      const belt = (la: number, ra: number, lb: number, rb: number) => {
        const points = [la ? a.top(s * la) : centreA, lb ? b.top(s * lb) : centreB, b.top(s * rb), a.top(s * ra)];
        return s > 0 ? points : points.reverse();
      };
      const outer = belt(wa + .035, 1, wb + .035, 1);
      paint(s < 0 ? 1.21 : 1.03, ...outer);
      const seal = belt(wa, wa + .035, wb, wb + .035);
      const inner = belt(0, wa, 0, wb);
      if (pane) {
        trim(0x364b58, ...seal);
        const atHeader = mid < pane.from + .047;
        const tint = pane.kind === 'windscreen' ? (atHeader ? 0x63828e : 0x496b7d)
          : pane.kind === 'backlight' ? 0x344e5f : 0x344b59;
        glaze(pane.kind, tint, ...inner);
      } else if (juniper && mid > rearHeader - .012 && mid < frontHeader + .008) {
        // Dark transverse seals connect the three panes inside the painted roof rails.
        trim(0x253642, ...seal);
        trim(0x253642, ...inner);
      } else {
        paint(1.14, ...seal);
        paint(1.14, ...inner);
      }

      const strip = (lo: number, hi: number, loB = lo, hiB = hi) => {
        const points = [a.side(s, lo), b.side(s, loB), b.side(s, hiB), a.side(s, hi)];
        return s < 0 ? points : points.reverse();
      };
      if (mid <= start || mid >= end) {
        paint(s < 0 ? 1.08 : .89, ...strip(0, 1));
      } else if ((quarter !== null && Math.abs(mid - quarter) < .014) || Math.abs(mid - pillar) < .018) {
        trim(0x23313a, ...strip(0, 1));
      } else {
        const kind = s < 0 ? 'left' : 'right';
        // The Juniper's rear quarter light narrows to a point above the rear haunch.
        const waist = (r: Ring) => juniper && quarter !== null && r.z < quarter
          ? (1 - 2 * r.frame) * (quarter - r.z) / (quarter - start) : 0;
        const loA = waist(a), loB = waist(b);
        if (loA || loB) paint(s < 0 ? 1.08 : .89, ...strip(0, loA, 0, loB));
        const bottomA = loA + a.frame, bottomB = loB + b.frame;
        trim(0x253642, ...strip(loA, bottomA, loB, bottomB));
        const upper = (r: Ring) => r.z < start + rearWindowRake
          ? r.frame + (1 - 2 * r.frame) * (r.z - start) / rearWindowRake : 1 - r.frame;
        const topA = upper(a), topB = upper(b);
        const glintA = bottomA + .86 * (topA - bottomA), glintB = bottomB + .86 * (topB - bottomB);
        glaze(kind, mid < pillar ? 0x334e60 : 0x47697a, ...strip(bottomA, glintA, bottomB, glintB));
        glaze(kind, mid < pillar ? 0x455e6e : 0x547788, ...strip(glintA, topA, glintB, topB));
        paint(s < 0 ? 1.19 : 1.05, ...strip(topA, 1, topB, 1));
      }
    }
  }
  return sections.map(({ z }) => ring(z));
}

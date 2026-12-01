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
  const taperedQuarter = juniper || id === 'xpeng_g6_lr';
  const flushGlazing = polo || taperedQuarter || id === 'mg4_standard';
  const apertures: Aperture[] = [
    // The sloping fastback screens end above the painted boot lip, clear of the fender crowns.
    { from: tail + (juniper ? .030 : taperedQuarter ? .055 : .015), to: rearHeader - .012, breadth: juniper ? .947 : .88, kind: 'backlight' },
    { from: frontHeader + .008, to: nose - .016, breadth: juniper ? .942 : .91, kind: 'windscreen' }
  ];
  if (profile.glassRoof) apertures.push({
    from: rearHeader + (taperedQuarter ? .018 : .055), to: frontHeader - (taperedQuarter ? .016 : .032),
    breadth: juniper ? .942 : taperedQuarter ? .85 : .67, kind: 'roof'
  });
  const [start, quarter, pillar, end] = sideGlass;
  // The Polo's C-pillar is the wide painted sail of the first Golf, raked over the arch.
  const rearWindowRake = polo ? .10 : 0;
  const cuts = new Set([start, pillar - .018, pillar + .018, end]);
  if (quarter !== null) {
    cuts.add(quarter - .014);
    cuts.add(quarter + .014);
    if (juniper) {
      // The sill sweeps up around the rounded aft corner of the quarter light.
      for (const t of [.04, .16, .40, .70]) cuts.add(start + (quarter - start) * t);
    }
  }
  // The Polo's rear door glass ends against a broad, raked C-pillar.
  if (rearWindowRake) cuts.add(start + rearWindowRake);
  if (juniper) {
    // At most 84 mm between rail sections, also along the raked header reveals.
    const count = Math.ceil((nose - tail) * halfLength / .084);
    for (let i = 1; i < count; i++) cuts.add(tail + (nose - tail) * i / count);
  }
  sections.forEach(({ z }, i) => {
    cuts.add(z);
    if (i > 0 && z - sections[i - 1].z > .20) cuts.add((z + sections[i - 1].z) / 2);
  });
  for (const light of apertures) {
    const radius = Math.min(.034, (light.to - light.from) / 4);
    for (const z of [light.from, light.from + radius, light.to - radius, light.to]) cuts.add(z);
  }

  function ring(z: number): Ring {
    let i = 0;
    while (i < sections.length - 2 && sections[i + 1].z < z) i++;
    const a = sections[i], b = sections[i + 1], span = b.z - a.z, t = (z - a.z) / span;
    const h = a.height + (b.height - a.height) * t * t * (3 - 2 * t)
      + span * t * (1 - t) * ((1 - t) * slopes[i] - t * slopes[i + 1]);
    const w = a.width + (b.width - a.width) * t;
    // Wrap the lower Juniper screen around the same transverse section as the spoiler root.
    const hatchWrap = juniper && z < rearHeader ? ((rearHeader - z) / (rearHeader - tail)) ** 2 : 0;
    const sweep = (flushGlazing ? -.08 : -.20) * (1 - hatchWrap) * Math.max(-1, Math.min(1, z / (z < 0 ? .60 : .38)));
    const shoulder = sill(z * halfLength + sweep, 1);
    const rise = Math.max(0, h - shoulder[1]);
    const blend = Math.min(1, (z - tail) / .10, (nose - z) / .12);
    const deckHeight = blend < 1 ? sill(z * halfLength, 0)[1] : 0;
    const top = (u: number): ShowroomPoint => {
      const v = Math.abs(u);
      // Flush glazing spans a straight transverse section.
      // Roll the outer rail down to the side glass beyond the pane and seal.
      const roll = flushGlazing ? Math.max(0, (v - .92) / .08) : v;
      const offset = juniper ? sweep * v * v * .32 : sweep * roll * roll;
      const depth = z * halfLength + offset;
      // Blend into the actual deck at the two ends, including its fender crests.
      const crown = Math.min(juniper ? .030 : flushGlazing ? .065 : .11, rise * .25) * (roll * roll * .45 + roll ** 4 * .55);
      const deckRise = blend < 1 ? (1 - blend) * (sill(depth, v)[1] - deckHeight) : 0;
      // The painted rail stands just proud of the flush glazing, also from the far side.
      const rail = flushGlazing ? .012 * Math.max(0, Math.min(1, (v - .91) / .035)) * blend : 0;
      const panelHeight = juniper ? h + deckRise + Math.min(0, rail - crown) : h - crown + deckRise + rail;
      if (hatchWrap) {
        const [x, , wrappedZ] = sill(z * halfLength, u);
        const panelZ = depth + (wrappedZ - z * halfLength) * hatchWrap;
        // A corner that turns forwards sits higher on the fastback rake. Otherwise
        // the rail dives below the glass and exposes its underside in the side view.
        const slope = (1 - t) * slopes[i] + t * slopes[i + 1];
        const riseAlongHatch = Math.max(0, panelZ - sill(z * halfLength, 0)[2]) * slope / halfLength;
        const reveal = .007 * Math.max(0, Math.min(1, (v - .947) / .030));
        const footBlend = Math.min(1, (z - tail) / .045);
        return [u * w + (x - u * w) * hatchWrap, panelHeight + footBlend * (riseAlongHatch + reveal), panelZ];
      }
      return [u * w, panelHeight, depth];
    };
    const side = (s: number, fraction: number): ShowroomPoint => {
      const edge = top(s);
      // The Juniper panes share straight transverse edges with the pillars at the window divisions.
      const camber = juniper ? 0 : .035 * Math.sin(Math.PI * fraction) * Math.min(1, rise / .35);
      const upperWidth = hatchWrap ? Math.abs(edge[0]) : w;
      return [s * (shoulder[0] * (1 - fraction) + upperWidth * fraction + camber),
        shoulder[1] - .024 + fraction * (edge[1] - shoulder[1] + .024),
        shoulder[2] + fraction * (edge[2] - shoulder[2])];
    };
    // At a high rear haunch the sill can meet or rise above the rail. Close
    // the aperture there with its pillar instead of turning the glass inside out.
    const opening = top(1)[1] - shoulder[1] + .024;
    const frame = opening > 0 ? Math.min(.5, (juniper ? .024 : .034) / opening) : .5;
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
    const radius = Math.min(.034, (pane.to - pane.from) / 4);
    const corner = Math.min(1, (r.z - pane.from) / radius, (pane.to - r.z) / radius);
    return pane.breadth - (juniper ? .052 : .15) * (1 - corner);
  };
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i], mid = (a.z + b.z) / 2;
    const pane = aperturesWithHeaders.find(light => mid > light.from && mid < light.to);
    const wa = breadth(a), wb = breadth(b);
    // Loft the middle of the pane between its actual headers and side seals.
    // On a steep tailgate the centre of the glass must not bulge aft of the frame.
    const paneCentre = (r: Ring, width: number): ShowroomPoint => {
      if (flushGlazing && r.z > tail && r.z < nose) {
        // Recess the Juniper headers along with the glass so their centreline stays continuous.
        const [, height, z] = r.top(juniper ? 0 : width);
        const inset = juniper || pane ? .014 : 0;
        return [0, height - inset, z];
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
        // Chrome on the 2015 Model S. Every other car here wears a black glass surround.
        trim(id === 'tesla_model_s_2015' ? 0xc5ced2 : 0x1c2830, ...seal);
        const atHeader = mid < pane.from + .047;
        const tint = pane.kind === 'windscreen' ? (atHeader ? 0x63828e : 0x496b7d)
          : pane.kind === 'backlight' ? 0x344e5f : 0x344b59;
        if (juniper) {
          // A shallow transverse bow turns the screens around the black reveal.
          const panePoint = (r: Ring, centre: ShowroomPoint, width: number, t: number): ShowroomPoint => {
            const edge = r.top(s * width);
            return [edge[0] * t, centre[1] + (edge[1] - centre[1]) * t * t,
              centre[2] + (edge[2] - centre[2]) * t * t];
          };
          for (let j = 0; j < 5; j++) {
            const l = j / 5, h = (j + 1) / 5;
            const points = [panePoint(a, centreA, wa, l), panePoint(b, centreB, wb, l),
              panePoint(b, centreB, wb, h), panePoint(a, centreA, wa, h)];
            glaze(pane.kind, tint, ...(s > 0 ? points : points.reverse()));
          }
        } else glaze(pane.kind, tint, ...inner);
      } else if (taperedQuarter && mid > rearHeader - .012 && mid < frontHeader + .008) {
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
        const capA = flushGlazing ? 1 - a.frame : 1, capB = flushGlazing ? 1 - b.frame : 1;
        trim(0x23313a, ...strip(0, capA, 0, capB));
        if (flushGlazing) paint(s < 0 ? 1.19 : 1.05, ...strip(capA, 1, capB, 1));
      } else {
        const kind = s < 0 ? 'left' : 'right';
        // The two coupe crossovers pinch the quarter light above the rear wheel.
        const pinch = (r: Ring) => taperedQuarter && quarter !== null && r.z < quarter
          ? (1 - 2 * r.frame) * ((quarter - r.z) / (quarter - start)) ** 2 : 0;
        const lowerPinch = juniper ? .96 : .55, upperPinch = juniper ? .04 : .45;
        const loA = lowerPinch * pinch(a), loB = lowerPinch * pinch(b);
        if (loA || loB) paint(s < 0 ? 1.08 : .89, ...strip(0, loA, 0, loB));
        const bottomA = loA + a.frame, bottomB = loB + b.frame;
        trim(id === 'tesla_model_s_2015' ? 0x93a4ad : 0x253642, ...strip(loA, bottomA, loB, bottomB));
        const upper = (r: Ring) => r.z < start + rearWindowRake
          ? r.frame + (1 - 2 * r.frame) * (r.z - start) / rearWindowRake : 1 - r.frame - upperPinch * pinch(r);
        const topA = upper(a), topB = upper(b);
        const glintA = bottomA + .86 * (topA - bottomA), glintB = bottomB + .86 * (topB - bottomB);
        glaze(kind, mid < pillar ? 0x334e60 : 0x47697a, ...strip(bottomA, glintA, bottomB, glintB));
        glaze(kind, mid < pillar ? 0x455e6e : 0x547788, ...strip(glintA, topA, glintB, topB));
        paint(s < 0 ? 1.19 : 1.05, ...strip(topA, 1, topB, 1));
        if (juniper) trim(0x253642, ...strip(topA, topA + .5 * a.frame, topB, topB + .5 * b.frame));
      }
    }
  }
  return sections.map(({ z }) => ring(z));
}

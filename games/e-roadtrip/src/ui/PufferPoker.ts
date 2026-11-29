import { finalSocPenalty } from '../sim/ScoringEngine';

export interface PufferZone {
  from: number;
  to: number;
  points: number;
}

function deriveZones(): PufferZone[] {
  const zones: PufferZone[] = [];
  let start = 0;
  for (let end = 1; end <= 100; end++) {
    const points = finalSocPenalty(start);
    if (finalSocPenalty(end) === points) continue;
    // Score steps use whole percentage thresholds. The UI uses the scoring function for both ends.
    zones.push({ from: start, to: end, points });
    start = end;
  }
  return [...zones, { from: start, to: 100, points: finalSocPenalty(start) }];
}

export const PUFFER_ZONES: readonly PufferZone[] = deriveZones();
export const PUFFER_COLORS = ['#4bb89a', '#8bb557', '#dbb744', '#eb9853', '#ce7382'];
export const PUFFER_ZERO_COLOR = '#e45565';

export const PUFFER_GUIDE = 'Je knapper du ankommst, desto weniger Punkte verlierst du. Bei 0 % bleibst du liegen.';

export function pufferPoints(points: number): string {
  return points ? `−${points} Pkt` : '0 Pkt Abzug';
}

export function pufferZoneRange(zone: PufferZone): string {
  if (zone.to === 100) return `≥ ${zone.from} %`;
  return zone.from === 0 ? `> 0 bis < ${zone.to} %` : `${zone.from} bis < ${zone.to} %`;
}

export function pufferForecast(valid: boolean, soc: number) {
  if (!valid || !(soc > 0)) return { zone: undefined, index: -1, position: 0, socText: '0 %' };

  const clamped = Math.min(100, soc);
  const index = clamped === 100 ? PUFFER_ZONES.length - 1 : PUFFER_ZONES.findIndex(zone => clamped < zone.to);
  const zone = PUFFER_ZONES[index];
  // Give each scoring tier the same width and interpolate within the tier.
  const position = 100 * (index + (clamped - zone.from) / (zone.to - zone.from)) / PUFFER_ZONES.length;
  const shown = Math.floor(clamped * 10) / 10;
  const socText = shown === 0 ? '< 0,1 %' : `${shown.toLocaleString('de-DE')} %`;
  return { zone, index, position, socText };
}

export function renderPufferBand(valid: boolean, soc: number, compact = false): string {
  const arrival = pufferForecast(valid, soc);
  return `
    <div class="puffer-band${compact ? ' compact' : ''}" role="img" aria-label="${
      arrival.zone ? `Puffer-Poker. ${arrival.socText.replace('< ', 'unter ')} am Ziel, ${pufferPoints(arrival.zone.points)}`
        : 'Puffer-Poker. Ziel nicht erreichbar, keine Zielwertung'
    }">
      <div class="puffer-track" aria-hidden="true">
        ${PUFFER_ZONES.map((zone, index) => `<span class="puffer-fill" style="--zone-color:${PUFFER_COLORS[index]}" title="${pufferZoneRange(zone)} · ${pufferPoints(zone.points)}"></span>`).join('')}
        <span class="puffer-marker${arrival.zone ? '' : ' depleted'}" style="--arrival:${arrival.position}%"></span>
      </div>
    </div>
    ${compact ? '' : `<ul class="puffer-legend">
      <li><i class="puffer-fill" style="--zone-color:${PUFFER_ZERO_COLOR}"></i><span>0 % · Liegenbleiber</span></li>
      ${PUFFER_ZONES.map((zone, index) => `<li><i class="puffer-fill" style="--zone-color:${PUFFER_COLORS[index]}"></i><span>${pufferZoneRange(zone).replace(/[<>]/g, bracket => bracket === '<' ? '&lt;' : '&gt;')} · ${pufferPoints(zone.points)}${index === 0 ? ' · Puffer-Poker-Zone' : ''}</span></li>`).join('')}
    </ul>`}`;
}

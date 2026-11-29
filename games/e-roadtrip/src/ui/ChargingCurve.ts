import type { ChargingCurvePoint } from '../types';

export function chargingCurveChart(points: ChargingCurvePoint[], label: string): (marker?: ChargingCurvePoint) => string {
  const maxKw = Math.max(10, Math.ceil(Math.max(...points.map(point => point.kw)) / 10) * 10);
  const x = (soc: number) => 32 + soc / 100 * 216;
  const y = (kw: number) => 60 - kw / maxKw * 38;
  const line = points.map(({ soc, kw }) => `${x(soc).toFixed(1)},${y(kw).toFixed(1)}`).join(' ');
  return marker => `
    <div class="charge-curve-box">
      <svg width="270" height="86" viewBox="0 0 270 86" role="img" aria-label="${label}">
        <path d="M32 22V60H248" fill="none" stroke="currentColor" opacity=".55" />
        <text x="32" y="13">kW</text><text x="27" y="25" text-anchor="end">${maxKw}</text>
        <text x="32" y="73" text-anchor="middle">0</text><text x="248" y="73" text-anchor="middle">100</text>
        <text x="140" y="80" text-anchor="middle">SoC %</text>
        <polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${line}" />
        ${marker ? `<circle cx="${x(marker.soc)}" cy="${y(marker.kw)}" r="4" fill="#22c55e" stroke="white" />` : ''}
      </svg>
    </div>
  `;
}

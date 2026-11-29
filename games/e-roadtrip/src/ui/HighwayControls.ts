import type { HighwayEdge } from '../types';
import { getEdgeWaypoints, getPointAlongEdge } from '../phaser/MapLayout';
import { stopSkipCardHtml } from './StopSkipCard';

export function renderStageComputer(
  edge: HighwayEdge,
  progress: number,
  reverse: boolean,
  tollsEur: number,
  pauseCostEur: number
): string {
  const pts = getEdgeWaypoints(edge, reverse);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  pts.forEach(p => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  });
  const w = 210;
  const h = 96;
  const pad = 10;
  const sx = Math.max(1, maxX - minX);
  const sy = Math.max(1, maxY - minY);
  const scale = Math.min((w - pad * 2) / sx, (h - pad * 2) / sy);
  const ox = (w - sx * scale) / 2;
  const oy = (h - sy * scale) / 2;
  const project = (p: { x: number; y: number }) => ({ x: ox + (p.x - minX) * scale, y: oy + (p.y - minY) * scale });
  const mapped = pts.map(project);
  const d = mapped.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const dot = project(getPointAlongEdge(edge, progress, reverse));
  return `
    ${edge.tollEur > 0 || tollsEur > 0 ? `<div class="trip-road">Maut bisher ${tollsEur.toFixed(2)} € · Etappe ${edge.tollEur.toFixed(2)} €</div>` : ''}
    ${pauseCostEur > 0 ? `<div class="trip-road">Pausen bisher ${pauseCostEur.toFixed(2)} €</div>` : ''}
    <svg viewBox="0 0 ${w} ${h}" class="stage-map" aria-hidden="true">
      <path d="${d}" fill="none" stroke="rgba(148,163,184,0.85)" stroke-width="4" stroke-linecap="round" />
      <circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="5.5" fill="#38bdf8" stroke="#f8fafc" stroke-width="2" />
    </svg>
  `;
}

export function renderHighwayControls(sliderMax: number): string {
  const catalog = [70, 80, 100, 110, 120, 130, 150, 175];
  const speeds = [...catalog.filter(value => value < sliderMax), sliderMax];
  return `
    <div class="highway-tools">
      <details name="highway-tools" class="highway-tools-panel highway-drive-controls">
        <summary>Fahrsteuerung <small data-field="road-notice"></small></summary>
        <div class="dhud-controls">
          <div class="dhud-group dhud-speed">
            <span data-field="speed-sign"></span>
            <span class="dhud-tempo"><span data-field="tempo"></span><small data-field="tempo-cap"></small></span>
            <input type="range" class="dhud-speed-slider" min="40" max="${sliderMax}" step="5" value="${sliderMax}" aria-label="Zieltempo" />
            <div class="dhud-presets" aria-label="Tempovorgaben">${speeds.map(value =>
              `<button type="button" class="dhud-btn" data-spd="${value}" aria-label="${value} km/h">${value}</button>`).join('')}</div>
          </div>
          <div class="dhud-group" role="group" aria-label="Zeitraffer">
            <span>Zeitraffer</span>
            <button type="button" class="dhud-btn" data-scale="1" aria-pressed="false">1×</button>
            <button type="button" class="dhud-btn" data-scale="5" aria-pressed="false">5×</button>
            <button type="button" class="dhud-btn" data-scale="15" aria-pressed="false">15×</button>
          </div>
          <div class="dhud-group">
            <button type="button" class="dhud-action" id="btn-force-stop">Früher laden</button>
            <button type="button" class="dhud-action" id="btn-wc-stop">WC (+8 Min)</button>
            <button type="button" class="dhud-action" id="btn-peek-map">Reiseplan</button>
            <button type="button" class="dhud-action tailgate-btn hidden" id="btn-tailgate">Lichthupe</button>
          </div>
        </div>
      </details>
      <details name="highway-tools" class="highway-tools-panel er-trip-computer">
        <summary>Navi</summary>
        <div class="highway-nav">
          <strong data-field="nav-summary"></strong>
          <ol class="trip-segments" data-field="nav-segments" aria-label="Verbleibende Etappen" tabindex="0"></ol>
          <div id="er-trip-computer"></div>
        </div>
      </details>
    </div>
    <div class="highway-a11y" data-field="cockpit-a11y"></div>
    <div class="dhud-replan-feedback" data-field="replan-feedback" role="status"></div>
    ${stopSkipCardHtml}`;
}

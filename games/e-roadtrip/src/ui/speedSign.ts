/** German/French speed-limit disc, or the end-of-restriction sign when the section is unrestricted. */
export function speedSignHtml(limitKmh: number): string {
  const title = speedSignLabel(limitKmh);
  if (limitKmh <= 0) {
    return `<span class="speed-sign end" title="${title}" aria-label="${title}"></span>`;
  }
  return `<span class="speed-sign" title="${title}" aria-label="${title}">${limitKmh}</span>`;
}

export function speedSignLabel(limitKmh: number): string {
  return limitKmh > 0 ? `Tempolimit ${limitKmh} km/h` : 'Unbeschränkt';
}

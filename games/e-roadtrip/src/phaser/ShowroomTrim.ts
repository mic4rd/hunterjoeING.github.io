// One mirrored half of the unfolded body. Column 0 is the centreline, column
// 64 turns the bumper corner. Row 20 folds over the bonnet / boot shut line.
// Outlines are inked once, at integer texel centres. Zero lets the body paint through.
export const TRIM_WIDTH = 108;
export const TRIM_HEIGHT = 64;
export const BUMPER_CORNER = 64;
export const BONNET_EDGE = 20;
export type TrimUV = readonly [number, number];
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
export function packedRGB(r: number, g: number, b: number): number {
  return littleEndian ? (255 << 24 | b << 16 | g << 8 | r) >>> 0 : (r << 24 | g << 16 | b << 8 | 255) >>> 0;
}

const ink = 0x14202c, graphite = 0x303f49, lens = 0x405667, silver = 0xb5c9cf;
const ice = 0x9fcad6, white = 0xecfffb, ruby = 0x841f36, red = 0xff555b, ember = 0xc93848;

export function paintShowroomTrim(id: string, front: boolean): Uint32Array {
  const pixels = new Uint32Array(TRIM_WIDTH * TRIM_HEIGHT);
  function shape(hex: number, ...xy: number[]): void {
    const color = packedRGB(hex >> 16, hex >> 8 & 255, hex & 255);
    const ys = xy.filter((_, i) => i % 2);
    for (let y = Math.max(0, Math.min(...ys)); y < Math.min(TRIM_HEIGHT, Math.max(...ys)); y++) {
      const row = y + .5, cuts: number[] = [];
      for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
        const a = xy[i + 1], b = xy[j + 1];
        if ((a > row) !== (b > row)) cuts.push(xy[i] + (row - a) * (xy[j] - xy[i]) / (b - a));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) {
        const left = Math.max(0, Math.ceil(cuts[i] - .5)), right = Math.min(TRIM_WIDTH, Math.ceil(cuts[i + 1] - .5));
        if (right > left) pixels.fill(color, y * TRIM_WIDTH + left, y * TRIM_WIDTH + right);
      }
    }
  }
  function box(hex: number, x: number, y: number, w: number, h: number): void {
    shape(hex, x,y, x+w,y, x+w,y+h, x,y+h);
  }
  function roundel(y: number): void {
    shape(silver, 0,y-6, 3,y-6, 6,y-3, 6,y+3, 3,y+6, 0,y+6);
    shape(ink, 0,y-4, 3,y-4, 4,y-2, 4,y+2, 2,y+4, 0,y+4);
    shape(ice, 0,y-1, 2,y-4, 3,y-3, 1,y, 3,y-1, 1,y+3, 0,y+2);
  }
  function plate(y: number): void {
    box(graphite,0,y,18,9); box(0xc6d2d3,0,y+1,17,7);
    box(lens,3,y+4,3,2); box(lens,10,y+4,4,2);
  }
  if (front) {
    switch (id) {
      case 'mg4_standard':
        // Scythe on the bonnet edge, separate three-ribbed vertical bumper duct.
        shape(ink, 24,24, 31,17, 57,7, 63,6, 60,17, 49,23, 30,27);
        shape(lens, 30,22, 39,16, 59,9, 55,16, 44,21);
        shape(white, 25,24, 45,18, 59,10, 56,16, 46,21, 30,26);
        shape(ink, 39,37, 57,32, 61,35, 57,60, 48,53);
        for (const y of [38,44,50]) shape(silver, 47,y, 55,y-2, 54,y+1, 48,y+2);
        shape(ink, 0,48, 24,48, 40,61, 57,62, 55,64, 0,64);
        shape(silver, 0,14, 3,15, 3,18, 0,19);
        break;
      case 'tesla_model_s_2015':
        // Black nose cone below the T. The shaded chrome edge is one texel wide.
        shape(0x718089, 0,28, 14,28, 23,30, 28,34, 29,37, 27,41, 20,44, 10,45, 0,45);
        shape(0x101419, 0,29, 14,29, 23,31, 27,34, 28,37, 26,40, 20,43, 10,44, 0,44);
        shape(0x1e262b, 0,29, 13,29, 23,31, 25,33, 13,31, 0,31);
        shape(silver, 0,25, 5,25, 4,26, 2,27, 0,31);
        shape(ink, 32,28, 39,19, 56,12, 63,13, 62,21, 54,28, 42,30);
        shape(lens, 36,26, 42,20, 57,14, 60,15, 54,23, 45,27);
        shape(white, 34,27, 43,24, 53,22, 60,15, 58,21, 53,25, 42,28);
        box(ice,49,18,5,4);
        shape(ink, 0,57, 29,55, 37,52, 31,61, 0,62);
        shape(graphite, 44,48, 59,45, 58,51, 45,53);
        box(ice,51,48,4,2);
        break;
      case 'vw_id3_pro':
        shape(ink, 0,25, 29,24, 37,19, 58,13, 65,14, 62,27, 50,31, 29,31, 0,30);
        shape(lens, 32,26, 42,20, 60,16, 58,23, 49,28);
        shape(white, 3,27, 31,26, 42,27, 54,24, 60,18, 58,25, 50,29, 31,29, 3,30);
        roundel(27);
        shape(ink, 0,51, 38,51, 50,48, 47,57, 36,60, 0,60);
        shape(graphite, 0,56, 39,55, 44,53, 40,57, 0,58);
        shape(ink, 59,35, 61,32, 60,49, 58,46);
        break;
      case 'tesla_model_3_highland':
        shape(ink, 30,24, 41,18, 59,10, 64,10, 61,18, 52,24, 36,26);
        shape(lens, 39,22, 57,14, 60,14, 55,19, 49,22);
        shape(white, 31,24, 51,21, 60,15, 58,19, 52,24, 36,26);
        shape(ink, 0,55, 38,54, 50,51, 42,60, 0,61);
        break;
      case 'xpeng_g6_lr':
        shape(ink, 0,21, 37,21, 59,18, 64,19, 76,23, 68,26, 40,29, 0,28);
        shape(white, 0,23, 37,23, 59,20, 64,22, 67,23, 56,25, 36,26, 0,26);
        shape(graphite, 0,12, 7,8, 8,8, 4,13, 1,14, 6,16, 5,18, 0,15);
        shape(silver, 0,12, 6,8, 7,8, 3,12, 0,14);
        shape(ink, 45,37, 54,34, 63,34, 63,46, 57,49, 44,46);
        shape(lens, 47,39, 55,36, 62,36, 61,42, 47,43);
        box(ice,51,38,7,3);
        shape(graphite, 0,52, 32,51, 52,57, 62,61, 0,61);
        break;
      case 'kia_ev6_gtline':
        shape(ink, 0,24, 21,23, 38,17, 59,10, 64,11, 62,22, 51,29, 37,31, 27,28, 0,30);
        shape(lens, 30,24, 45,18, 60,13, 56,22, 45,27);
        shape(white, 29,24, 46,16, 62,11, 60,15, 39,22, 46,25, 54,23, 48,28, 41,28);
        shape(ink, 0,45, 32,46, 49,40, 62,39, 59,58, 41,53, 28,61, 0,62);
        shape(graphite, 0,51, 30,51, 26,57, 0,58);
        break;
      case 'vw_id7_tourer':
        shape(ink, 0,24, 28,24, 36,19, 57,11, 65,12, 61,25, 50,30, 34,30, 27,28, 0,28);
        shape(lens, 32,25, 45,18, 60,14, 57,22, 48,26);
        shape(white, 0,25, 29,25, 40,20, 59,14, 58,17, 42,23, 36,27, 28,27, 0,28);
        box(ice,50,20,6,4); roundel(26);
        shape(ink, 0,50, 27,50, 49,37, 61,35, 58,59, 43,55, 30,62, 0,63);
        for (const y of [41,47]) shape(ice, 51,y+4, 55,y, 58,y, 56,y+4);
        break;
      case 'porsche_taycan':
        shape(ink, 34,23, 36,12, 43,4, 57,3, 63,7, 62,18, 57,24, 43,25);
        shape(lens, 38,19, 40,12, 45,7, 56,6, 60,9, 59,17, 53,21, 42,22);
        // Four islands with a dark aisle in both directions, above the air curtain.
        for (const [x,y] of [[42,8],[53,7],[39,17],[51,16]]) box(white,x,y,6,3);
        shape(ink, 55,24, 62,20, 61,32, 57,46, 54,47, 57,30);
        shape(graphite, 59,25, 61,23, 60,31, 57,41);
        shape(ink, 0,51, 25,52, 45,46, 58,49, 62,55, 48,60, 0,62);
        shape(graphite, 0,54, 27,55, 46,49, 54,50, 44,54, 25,58, 0,59);
        shape(0xc49a4a, 0,8, 3,9, 2,12, 0,14); box(0x7e3535,0,10,2,1);
        break;
    }
    plate(id === 'tesla_model_s_2015' ? 47 : 42);
  } else {
    switch (id) {
      case 'mg4_standard':
        shape(graphite, 0,51, 40,50, 51,46, 63,45, 76,51, 68,64, 0,64);
        shape(ink, 0,55, 39,54, 49,51, 55,53, 46,59, 0,60);
        shape(ink, 0,21, 44,21, 63,18, 79,22, 70,26, 62,27, 51,41, 44,43, 49,30, 0,27);
        shape(red, 0,23, 44,23, 63,21, 75,23, 62,25, 50,39, 47,40, 54,26, 0,26);
        break;
      case 'tesla_model_s_2015':
        shape(graphite, 0,56, 42,55, 56,51, 60,54, 54,60, 28,62, 0,62);
        shape(silver, 0,57, 31,57, 52,54, 48,56, 25,59, 0,59);
        shape(silver, 0,24, 31,23, 40,25, 37,27, 0,28);
        shape(ruby, 28,25, 42,21, 62,20, 77,26, 70,30, 55,32, 32,32);
        shape(red, 31,26, 44,23, 60,22, 72,26, 62,27, 48,26, 34,30);
        shape(ice, 34,30, 53,28, 58,29, 49,31);
        break;
      case 'vw_id3_pro':
        shape(ink, 0,50, 41,50, 54,47, 63,57, 65,64, 0,64);
        shape(graphite, 0,57, 36,57, 49,54, 56,59, 37,61, 0,61);
        shape(ruby, 57,39, 63,38, 58,41, 56,45);
        shape(ink, 0,23, 62,22, 75,24, 72,32, 63,35, 0,33);
        box(ruby,0,27,33,3);
        for (const x of [34,49]) {box(ruby,x,25,12,7); box(red,x+1,26,9,4)}
        roundel(27); break;
      case 'tesla_model_3_highland':
        shape(ink, 0,56, 39,55, 62,48, 63,54, 47,59, 24,63, 0,63);
        shape(ink, 0,23, 39,22, 62,19, 75,22, 68,27, 62,29, 59,36, 31,36, 30,31, 53,30, 55,27, 0,28);
        shape(ruby, 0,24, 40,23, 62,20, 73,23, 67,26, 61,28, 58,35, 32,35, 31,32, 55,30, 56,26, 0,27);
        shape(red, 0,24, 40,23, 62,21, 68,23, 60,26, 57,33, 34,34, 34,32, 54,30, 55,25, 0,26);
        break;
      case 'xpeng_g6_lr':
        shape(graphite, 0,55, 39,55, 54,50, 64,50, 73,55, 64,64, 0,64);
        shape(ember, 45,52, 59,48, 63,49, 57,51);
        shape(ink, 0,25, 52,24, 64,22, 79,25, 71,30, 59,31, 0,30);
        shape(red, 0,26, 52,25, 64,24, 74,25, 64,28, 50,28, 0,29);
        break;
      case 'kia_ev6_gtline':
        shape(graphite, 0,48, 40,48, 54,45, 63,46, 65,56, 55,60, 0,61);
        shape(ruby, 46,49, 58,47, 61,48, 56,50, 47,51);
        shape(silver, 0,60, 34,60, 58,56, 51,59, 32,62, 0,62);
        // Rear arc and swept quarter blade share texels at the fold (x=64).
        shape(ink, 0,18, 37,18, 63,19, 76,21, 88,26, 101,34, 96,34, 85,30, 73,26, 60,24, 0,23);
        shape(ruby, 0,19, 38,19, 64,20, 76,22, 88,27, 100,33, 96,33, 85,29, 73,25, 60,23, 0,22);
        shape(red, 0,19, 39,19, 64,20, 77,23, 89,27, 99,33, 86,29, 75,25, 61,23, 0,22);
        shape(silver, 0,42, 48,40, 63,36, 78,33, 72,36, 59,39, 44,42, 0,44);
        break;
      case 'vw_id7_tourer':
        shape(graphite, 0,52, 40,52, 62,48, 68,55, 61,62, 0,62);
        shape(ember, 0,54, 42,54, 60,51, 56,54, 39,56, 0,56);
        shape(ink, 0,23, 42,23, 62,21, 76,23, 71,32, 61,35, 42,33, 0,31);
        shape(red, 0,26, 41,26, 63,23, 70,24, 63,27, 42,29, 0,29);
        for (const x of [45,52,59]) shape(ember, x,31, x+2,27, x+5,26, x+4,31);
        roundel(27); break;
      case 'porsche_taycan':
        shape(ink, 0,46, 31,46, 48,42, 63,43, 64,49, 51,53, 38,61, 0,62);
        shape(graphite, 0,48, 28,48, 46,44, 58,44, 55,47, 42,51, 35,59, 0,60);
        shape(ember, 32,48, 47,44, 53,44, 48,46, 33,50);
        shape(ink, 0,24, 44,24, 62,22, 78,24, 71,29, 61,30, 0,30);
        shape(red, 2,25, 43,25, 63,24, 73,24, 69,26, 59,28, 2,28);
        break;
    }
    plate(id === 'porsche_taycan' ? 51 : 36);
  }
  return pixels;
}

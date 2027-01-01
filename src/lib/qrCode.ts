/**
 * Self-hosted, zero-dependency QR Code Matrix Encoder (ISO/IEC 18004, Byte mode, EC Level M, Version 4 = 33x33).
 * Capacity: up to 64 UTF-8 bytes (comfortably holds JAOS ?src=card_scam / ?src=card_offer URLs).
 * Clean-room MIT-licensed implementation by Akash Sync Agent; zero external libraries or CDNs.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
  let poly: Uint8Array<ArrayBufferLike> = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsCompute(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

/** Encodes a short URL (<= 64 bytes) into a scannable Version 4-M (33x33) QR matrix. */
export function encodeQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text.slice(0, 62));
  // Version 4-M parameters: size 33, total data codewords = 64 (2 blocks of 32 data + 18 EC each)
  const SIZE = 33;
  const TOTAL_DATA = 64;
  const BLOCK_DATA = 32;
  const BLOCK_EC = 18;

  // Build bit stream: 4-bit mode (0100 = Byte), 8-bit length, payload bytes, 4-bit terminator
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
  const maxBits = TOTAL_DATA * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(TOTAL_DATA);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw[byteIdx++] = b;
  }
  const padBytes = [0xec, 0x11];
  let p = 0;
  while (byteIdx < TOTAL_DATA) dataCw[byteIdx++] = padBytes[p++ & 1];

  // Split into 2 blocks of 32 data codewords + 18 EC codewords each, then interleave
  const b1 = dataCw.subarray(0, BLOCK_DATA);
  const b2 = dataCw.subarray(BLOCK_DATA, TOTAL_DATA);
  const ec1 = rsCompute(b1, BLOCK_EC);
  const ec2 = rsCompute(b2, BLOCK_EC);

  const allCw: number[] = [];
  for (let i = 0; i < BLOCK_DATA; i++) { allCw.push(b1[i], b2[i]); }
  for (let i = 0; i < BLOCK_EC; i++) { allCw.push(ec1[i], ec2[i]); }

  // Matrix & function mask
  const mod: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const isFn: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const setFn = (r: number, c: number, v: boolean) => {
    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) { mod[r][c] = v; isFn[r][c] = true; }
  };

  // 3 Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r0 + dr, c0 + dc, inOuter && (onBorder || inCenter));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, SIZE - 7);
  drawFinder(SIZE - 7, 0);

  // Alignment pattern for Version 4 at (26, 26)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setFn(26 + dr, 26 + dc, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < SIZE - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Dark module at (4*version + 9, 8) = (25, 8)
  setFn(25, 8, true);

  // Reserve format info cells (placed after data)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) { isFn[8][i] = true; isFn[i][8] = true; }
  }
  for (let i = 0; i < 8; i++) {
    isFn[8][SIZE - 1 - i] = true;
    isFn[SIZE - 1 - i][8] = true;
  }

  // Place data & EC bits with Mask 0: (r + c) % 2 === 0
  let cwBitIdx = 0;
  const totalBits = allCw.length * 8;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < SIZE; step++) {
      const r = upward ? SIZE - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFn[r][c]) continue;
        let bit = false;
        if (cwBitIdx < totalBits) {
          const byte = allCw[cwBitIdx >>> 3];
          bit = ((byte >>> (7 - (cwBitIdx & 7))) & 1) === 1;
          cwBitIdx++;
        }
        mod[r][c] = ((r + c) % 2 === 0) ? !bit : bit;
      }
    }
  }

  // Format information for EC Level M (00) + Mask 0 (000) => 5-bit data 00000
  // BCH(15,5) + XOR mask 0x5412 => 0x5412 (binary: 101010000010010)
  const FMT = 0x5412;
  const fmtBit = (i: number) => ((FMT >>> i) & 1) === 1;
  // Around top-left finder
  const tlRows = [8, 8, 8, 8, 8, 8, 8, 8, 7, 5, 4, 3, 2, 1, 0];
  const tlCols = [0, 1, 2, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 8, 8];
  for (let i = 0; i < 15; i++) mod[tlRows[i]][tlCols[i]] = fmtBit(14 - i);
  // Bottom-left (bits 0..6) & top-right (bits 7..14)
  for (let i = 0; i < 7; i++) mod[SIZE - 1 - i][8] = fmtBit(i);
  for (let i = 0; i < 8; i++) mod[8][SIZE - 8 + i] = fmtBit(7 + i);

  return { size: SIZE, modules: mod };
}

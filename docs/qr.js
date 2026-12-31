// Pure-frontend offline ISO/IEC 18004 QR Code Model 2 encoder (EC Level L, Byte mode, Versions 1-14).
// Zero external dependencies and zero network calls.
(function (root) {
  "use strict";

  // Reed-Solomon GF(256) with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      const next = new Uint8Array(poly.length + 1);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // ISO/IEC 18004 EC Level L table for Versions 1..14:
  // [ecPerBlock, g1Blocks, g1DataCw, g2Blocks, g2DataCw]
  const EC_L_TABLE = [
    null,
    [7, 1, 19, 0, 0],    // V1:  21x21, max 17 bytes
    [10, 1, 34, 0, 0],   // V2:  25x25, max 32 bytes
    [15, 1, 55, 0, 0],   // V3:  29x29, max 53 bytes
    [20, 1, 80, 0, 0],   // V4:  33x33, max 78 bytes
    [26, 1, 108, 0, 0],  // V5:  37x37, max 106 bytes
    [18, 2, 68, 0, 0],   // V6:  41x41, max 134 bytes
    [20, 2, 78, 0, 0],   // V7:  45x45, max 154 bytes
    [24, 2, 97, 0, 0],   // V8:  49x49, max 192 bytes
    [30, 2, 116, 0, 0],  // V9:  53x53, max 230 bytes
    [18, 2, 68, 2, 69],  // V10: 57x57, max 271 bytes
    [20, 4, 81, 0, 0],   // V11: 61x61, max 321 bytes
    [24, 2, 92, 2, 93],  // V12: 65x65, max 367 bytes
    [26, 4, 107, 0, 0],  // V13: 69x69, max 425 bytes
    [30, 3, 115, 1, 116] // V14: 73x73, max 458 bytes
  ];

  const ALIGN_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66]
  ];

  const FORMAT_BITS_L = [
    0x77c4, 0x72f3, 0x7daa, 0x789d,
    0x662f, 0x6318, 0x6c41, 0x6976
  ];

  const VERSION_BITS = {
    7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3,
    11: 0x0bbf6, 12: 0x0c762, 13: 0x0d847, 14: 0x0e60d
  };

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const enc = unescape(encodeURIComponent(str));
    const out = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) out[i] = enc.charCodeAt(i);
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 14; v++) {
      const info = EC_L_TABLE[v];
      const totalDataCw = info[1] * info[2] + info[3] * info[4];
      const headerBits = 4 + (v <= 9 ? 8 : 16);
      const totalBits = headerBits + byteLen * 8;
      if (totalBits <= totalDataCw * 8) return v;
    }
    return -1;
  }

  function encodeDataCodewords(bytes, version) {
    const info = EC_L_TABLE[version];
    const totalDataCw = info[1] * info[2] + info[3] * info[4];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode indicator (0100) + character count
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    // Terminator (up to 4 zero bits)
    const capBits = totalDataCw * 8;
    const term = Math.min(4, capBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);

    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    const cw = new Uint8Array(totalDataCw);
    const dataLen = bits.length / 8;
    for (let i = 0; i < dataLen; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      cw[i] = b;
    }
    const pads = [0xec, 0x11];
    for (let i = dataLen; i < totalDataCw; i++) {
      cw[i] = pads[(i - dataLen) & 1];
    }
    return cw;
  }

  function interleaveBlocks(dataCw, version) {
    const [ecLen, g1b, g1d, g2b, g2d] = EC_L_TABLE[version];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1b; i++) {
      const blk = dataCw.subarray(offset, offset + g1d);
      offset += g1d;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecLen));
    }
    for (let i = 0; i < g2b; i++) {
      const blk = dataCw.subarray(offset, offset + g2d);
      offset += g2d;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecLen));
    }

    const totalLen = dataCw.length + (g1b + g2b) * ecLen;
    const out = new Uint8Array(totalLen);
    let idx = 0;
    const maxData = Math.max(g1d, g2d);
    for (let col = 0; col < maxData; col++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (col < dataBlocks[b].length) out[idx++] = dataBlocks[b][col];
      }
    }
    for (let col = 0; col < ecLen; col++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out[idx++] = ecBlocks[b][col];
      }
    }
    return out;
  }

  function buildBaseMatrix(version) {
    const size = 17 + version * 4;
    const grid = Array.from({ length: size }, () => new Uint8Array(size));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setFixed = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : 0;
      fixed[r][c] = 1;
    };

    const placeFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFixed(r0 + dr, c0 + dc, inOuter && (border || center));
        }
      }
    };

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    // Alignment patterns
    const pos = ALIGN_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const r = pos[i], c = pos[j];
        if (fixed[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFixed(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const dark = i % 2 === 0;
      if (!fixed[6][i]) setFixed(6, i, dark);
      if (!fixed[i][6]) setFixed(i, 6, dark);
    }

    // Dark module
    setFixed(size - 8, 8, true);

    // Reserve format information areas
    for (let i = 0; i <= 8; i++) {
      if (!fixed[8][i]) setFixed(8, i, false);
      if (!fixed[i][8]) setFixed(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!fixed[8][size - 1 - i]) setFixed(8, size - 1 - i, false);
    }
    for (let i = 0; i < 7; i++) {
      if (!fixed[size - 1 - i][8]) setFixed(size - 1 - i, 8, false);
    }

    // Version information (version >= 7)
    if (version >= 7 && VERSION_BITS[version] !== undefined) {
      const vb = VERSION_BITS[version];
      for (let i = 0; i < 18; i++) {
        const dark = ((vb >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFixed(a, b, dark);
        setFixed(b, a, dark);
      }
    }

    return { size, grid, fixed };
  }

  function placeData(grid, fixed, stream) {
    const size = grid.length;
    let bitIdx = 0;
    const totalBits = stream.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = col - k;
          if (fixed[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (stream[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          grid[r][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyFormatBits(grid, mask) {
    const size = grid.length;
    const fmt = FORMAT_BITS_L[mask];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      // Vertical around top-left finder
      if (i < 6) grid[i][8] = bit;
      else if (i < 8) grid[i + 1][8] = bit;
      else grid[size - 15 + i][8] = bit;
      // Horizontal
      if (i < 8) grid[8][size - 1 - i] = bit;
      else if (i < 9) grid[8][15 - i] = bit;
      else grid[8][14 - i] = bit;
    }
  }

  function penaltyScore(grid) {
    const n = grid.length;
    let score = 0;

    // Rule 1: consecutive modules in rows and columns
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) {
          run++;
        } else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === grid[r - 1][c]) {
          run++;
        } else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }

    // Rule 2: 2x2 same-color blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    // Rule 3: finder-like pattern 1011101 with 4 light modules on either side
    const checkLine = (get, len) => {
      for (let i = 0; i <= len - 11; i++) {
        const a = get(i), b = get(i + 1), c = get(i + 2), d = get(i + 3);
        const e = get(i + 4), f = get(i + 5), g = get(i + 6), h = get(i + 7);
        const ii = get(i + 8), j = get(i + 9), k = get(i + 10);
        if ((a && !b && c && d && e && !f && g && !h && !ii && !j && !k) ||
            (!a && !b && !c && !d && e && !f && g && h && ii && !j && k)) {
          score += 40;
        }
      }
    };
    for (let r = 0; r < n; r++) checkLine((i) => grid[r][i], n);
    for (let c = 0; c < n; c++) checkLine((i) => grid[i][c], n);

    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dark += grid[r][c];
    const pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(String(text || ""));
    const version = pickVersion(bytes.length);
    if (version < 0) return null;
    const dataCw = encodeDataCodewords(bytes, version);
    const stream = interleaveBlocks(dataCw, version);
    const { size, grid, fixed } = buildBaseMatrix(version);
    placeData(grid, fixed, stream);

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const trial = grid.map((row) => new Uint8Array(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!fixed[r][c] && maskFn(m, r, c)) trial[r][c] ^= 1;
        }
      }
      applyFormatBits(trial, m);
      const s = penaltyScore(trial);
      if (s < bestScore) {
        bestScore = s;
        bestGrid = trial;
      }
    }
    return { version, size, matrix: bestGrid };
  }

  function makeSvg(text, opts) {
    const encoded = encodeMatrix(text);
    if (!encoded) return "";
    const qz = opts && typeof opts.quietZone === "number" ? opts.quietZone : 4;
    const fg = (opts && opts.fg) || "#071320";
    const bg = (opts && opts.bg) || "#ffffff";
    const dim = encoded.size + qz * 2;
    const parts = [];
    for (let r = 0; r < encoded.size; r++) {
      const row = encoded.matrix[r];
      let c = 0;
      while (c < encoded.size) {
        if (row[c]) {
          let w = 1;
          while (c + w < encoded.size && row[c + w]) w++;
          parts.push(`M${c + qz} ${r + qz}h${w}v1h-${w}z`);
          c += w;
        } else {
          c++;
        }
      }
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" ` +
      `role="img" aria-label="QR code" shape-rendering="crispEdges">` +
      `<rect width="${dim}" height="${dim}" fill="${bg}"/>` +
      `<path d="${parts.join("")}" fill="${fg}"/></svg>`
    );
  }

  root.BancroftQR = { encodeMatrix, makeSvg };
})(typeof window !== "undefined" ? window : globalThis);

// Main Street Kit: a small zip writer, so the kit needs no third-party script.
// Each file is deflated with the platform's CompressionStream("deflate-raw") when that
// is smaller, and stored otherwise. Works in browsers and in Node 18+.

/**
 * Writes zip archives.
 */
export class Zip {
  /**
   * The CRC-32 table.
   */
  static TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  /**
   * Work out a CRC-32.
   *
   * :param bytes: The data.
   * :return: The checksum.
   */
  static crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = Zip.TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * Deflate bytes with the platform's raw deflate, or return null when there is none.
   *
   * :param bytes: The data.
   * :return: A promise of the deflated bytes, or null.
   */
  static async deflate(bytes) {
    if (typeof CompressionStream === "undefined") {
      return null;
    }
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (error) {
      return null;
    }
  }

  /**
   * Make a zip archive.
   *
   * :param entries: A list of {path, data}, where data is a string or Uint8Array.
   * :return: A promise of the archive bytes.
   */
  static async create(entries) {
    const encoder = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    // A fixed date (2026-01-01 00:00), so the same input makes the same archive.
    const dosTime = 0;
    const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
    for (const entry of entries) {
      const name = encoder.encode(entry.path);
      const raw = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = Zip.crc32(raw);
      const deflated = raw.length > 64 ? await Zip.deflate(raw) : null;
      const useDeflate = deflated !== null && deflated.length < raw.length;
      const body = useDeflate ? deflated : raw;
      const method = useDeflate ? 8 : 0;
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint16(8, method, true);
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, body.length, true);
      local.setUint32(22, raw.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      parts.push(new Uint8Array(local.buffer), name, body);
      const record = new DataView(new ArrayBuffer(46));
      record.setUint32(0, 0x02014b50, true);
      record.setUint16(4, 20, true);
      record.setUint16(6, 20, true);
      record.setUint16(8, 0x0800, true);
      record.setUint16(10, method, true);
      record.setUint16(12, dosTime, true);
      record.setUint16(14, dosDate, true);
      record.setUint32(16, crc, true);
      record.setUint32(20, body.length, true);
      record.setUint32(24, raw.length, true);
      record.setUint16(28, name.length, true);
      record.setUint32(42, offset, true);
      central.push(new Uint8Array(record.buffer), name);
      offset += 30 + name.length + body.length;
    }
    const centralSize = central.reduce((sum, part) => sum + part.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of all) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}

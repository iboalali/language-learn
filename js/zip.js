// Writes uncompressed ZIP files and reads uncompressed or deflated ones.
const Zip = (() => {
  const LOCAL = 0x04034b50;
  const CENTRAL = 0x02014b50;
  const END = 0x06054b50;
  const STORED = 0;
  const DEFLATED = 8;

  const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  function crc32(bytes) {
    let crc = ~0;
    for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return ~crc >>> 0;
  }

  // Builds a little-endian header from [size in bytes, value] pairs.
  function header(...fields) {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
    let at = 0;
    for (const [size, value] of fields) {
      if (size === 4) view.setUint32(at, value, true);
      else view.setUint16(at, value, true);
      at += size;
    }
    return new Uint8Array(view.buffer);
  }

  async function write(files) {
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const body = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;

    for (const { name, blob } of files) {
      const data = new Uint8Array(await blob.arrayBuffer());
      const path = new TextEncoder().encode(name);
      const shared = [
        [2, 20], [2, 0x0800], [2, STORED], [2, time], [2, date],
        [4, crc32(data)], [4, data.length], [4, data.length], [2, path.length], [2, 0],
      ];
      const local = header([4, LOCAL], ...shared);
      const central = header([4, CENTRAL], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]);
      body.push(local, path, data);
      directory.push(central, path);
      offset += local.length + path.length + data.length;
      directorySize += central.length + path.length;
    }

    const end = header(
      [4, END], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directorySize], [4, offset], [2, 0]
    );
    return new Blob([...body, ...directory, end], { type: 'application/zip' });
  }

  // Resolves to [{ name, bytes }]. Throws if the file is not a ZIP or is damaged.
  async function read(blob) {
    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== END) end--;
    if (end < 0) throw new Error('not a zip file');

    const files = [];
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      if (view.getUint32(at, true) !== CENTRAL) throw new Error('damaged zip file');
      const method = view.getUint16(at + 10, true);
      const crc = view.getUint32(at + 16, true);
      const size = view.getUint32(at + 20, true);
      const nameLength = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      if (name.endsWith('/')) continue;

      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      let bytes = new Uint8Array(buffer, start, size);
      if (method === DEFLATED) bytes = await inflate(bytes);
      else if (method !== STORED) throw new Error('unsupported zip compression');
      if (crc32(bytes) !== crc) throw new Error('damaged zip file');
      files.push({ name, bytes });
    }
    return files;
  }

  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  return { write, read };
})();

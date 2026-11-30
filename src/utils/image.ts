import { crc32, deflateSync, inflateSync } from 'node:zlib';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function pngDimensions(png: Buffer): { width: number; height: number } {
  if (png.length < 33 || !png.subarray(0, 8).equals(pngSignature) || png.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('截图未生成有效的 PNG 文件头');
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export function optimizePng(png: Buffer): Buffer {
  // Chromium PNGs use consecutive IDAT chunks. Recompress their filtered bytes losslessly.
  const data: Buffer[] = [];
  let start: number | undefined;
  let end = 8;
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const next = offset + length + 12;
    if (type === 'IDAT') {
      start ??= offset;
      end = next;
      data.push(png.subarray(offset + 8, offset + 8 + length));
    } else if (start !== undefined) break;
    offset = next;
  }
  if (start === undefined) return png;
  const optimised = deflateSync(inflateSync(Buffer.concat(data)), { level: 9 });
  if (optimised.length + 12 >= end - start) return png;
  const chunk = Buffer.alloc(optimised.length + 12);
  chunk.writeUInt32BE(optimised.length);
  chunk.write('IDAT', 4, 'ascii');
  optimised.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, chunk.length - 4)), chunk.length - 4);
  return Buffer.concat([png.subarray(0, start), chunk, png.subarray(end)]);
}

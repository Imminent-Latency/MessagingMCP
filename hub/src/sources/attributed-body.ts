/**
 * Extract the plain text from a Messages `attributedBody` blob.
 *
 * Recent macOS versions often leave `message.text` empty and keep the text only in
 * `attributedBody`, an NSAttributedString archived in Apple's "typedstream" format.
 * The string follows the `NSString` class name as: a `+` (0x2B) type tag, then a length,
 * then UTF-8 bytes. Lengths up to 127 take one byte; longer ones are written as 0x81
 * followed by a little-endian uint16, or 0x82 followed by a uint32. Treating the
 * length as one byte is the bug that truncates messages over 127 bytes.
 */
export function decodeAttributedBody(blob: Uint8Array | null | undefined): string | null {
  if (!blob || blob.length === 0) return null;
  const buf = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
  const classIdx = buf.indexOf("NSString", 0, "latin1");
  if (classIdx < 0) return null;
  const from = classIdx + "NSString".length;
  const plus = buf.indexOf(0x2b, from);
  if (plus < 0 || plus - from > 16) return null;

  let p = plus + 1;
  if (p >= buf.length) return null;
  let length = buf[p];
  p += 1;
  if (length === 0x81) {
    if (p + 2 > buf.length) return null;
    length = buf.readUInt16LE(p);
    p += 2;
  } else if (length === 0x82) {
    if (p + 4 > buf.length) return null;
    length = buf.readUInt32LE(p);
    p += 4;
  } else if (length >= 0x80) {
    return null;
  }
  if (p + length > buf.length) return null;
  return buf.subarray(p, p + length).toString("utf8");
}

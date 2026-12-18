/** Exact checksum of the public passport blob bundled with this demo. */
export const REFERENCE_DIGEST = "fc1eb87fdfc694d08d5cec5ebde791c389cc27ac5d04237537b926b6401dd1b8";
export const MAX_PASSPORT_BYTES = 128 * 1024;

type DigestApi = Pick<SubtleCrypto, "digest">;
export type PassportComparison = Readonly<{ actual: string; matched: boolean }>;

export async function comparePassportBytes(
  bytes: ArrayBuffer,
  digestApi: DigestApi | undefined,
): Promise<PassportComparison> {
  if (!digestApi) throw new TypeError("This browser did not provide local SHA-256. Use localhost or HTTPS.");
  if (!bytes.byteLength) throw new RangeError("Choose a non-empty passport file.");
  if (bytes.byteLength > MAX_PASSPORT_BYTES) throw new RangeError("Choose a passport no larger than 128 KiB.");
  const raw = await digestApi.digest("SHA-256", bytes);
  const actual = Array.from(new Uint8Array(raw), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return Object.freeze({ actual, matched: actual === REFERENCE_DIGEST });
}

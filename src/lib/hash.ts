import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Slow hash for PINs and the household passcode. Format: scrypt$<salt>$<hash> */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [alg, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64url");
  const key = await scrypt(secret, Buffer.from(saltB64, "base64url"), expected.length);
  return timingSafeEqual(key, expected);
}

/** Device tokens are long and random, so a fast hash is enough. */
export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}
export function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

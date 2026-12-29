// src/lib/crypto.ts
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // Standard 96-bit IV for GCM

function getMasterKeyBuffer(): Buffer {
  const masterKey = process.env.ENCRYPTION_MASTER_KEY;
  if (!masterKey || masterKey.length !== 64) {
    throw new Error(
      "FATAL: ENCRYPTION_MASTER_KEY must be a 64-character hex string (32 bytes)."
    );
  }
  return Buffer.from(masterKey, "hex");
}

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
}

/**
 * Encrypts a client's signing secret using AES-256-GCM.
 */
export function encryptSecret(plainSecret: string): EncryptedSecret {
  const keyBuffer = getMasterKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);

  let encrypted = cipher.update(plainSecret, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag().toString("hex");

  return {
    ciphertext: encrypted,
    iv: iv.toString("hex"),
    authTag,
  };
}

/**
 * Decrypts a stored secret, verifying integrity via the GCM auth tag.
 */
export function decryptSecret(encrypted: EncryptedSecret): string {
  const keyBuffer = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    keyBuffer,
    Buffer.from(encrypted.iv, "hex")
  );

  decipher.setAuthTag(Buffer.from(encrypted.authTag, "hex"));

  let decrypted = decipher.update(encrypted.ciphertext, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Constant-time string equality assertion to prevent side-channel timing analysis.
 */
export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");

  if (bufA.length !== bufB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes an HMAC signature for a webhook payload.
 */
export function computeHmacSignature(
  payload: string,
  secret: string,
  algorithm: 'sha256' | 'sha512' | 'sha1' = 'sha256'
): string {
  return crypto.createHmac(algorithm, secret).update(payload, 'utf8').digest('hex');
}

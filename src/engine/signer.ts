// src/engine/signer.ts
import crypto from "crypto";
import { ProviderType } from "@prisma/client";

export interface SignatureHeaders {
  [header: string]: string;
}

export class WebhookSigner {
  /**
   * Generates legitimate signature headers for a specific provider.
   */
  static generateValidHeaders(
    provider: ProviderType,
    rawBody: string,
    secret: string
  ): SignatureHeaders {
    const timestamp = Math.floor(Date.now() / 1000);
    switch (provider) {
      case "PAYSTACK": {
        const hash = crypto
          .createHmac("sha512", secret)
          .update(rawBody)
          .digest("hex");
        return { "x-paystack-signature": hash };
      }

      case "STRIPE": {
        const signedPayload = `${timestamp}.${rawBody}`;
        const signature = crypto
          .createHmac("sha256", secret)
          .update(signedPayload)
          .digest("hex");
        return { "stripe-signature": `t=${timestamp},v1=${signature}` };
      }

      case "GENERIC_HMAC":
      default: {
        const hash = crypto
          .createHmac("sha256", secret)
          .update(rawBody)
          .digest("hex");
        return {
          "x-signature-sha256": hash,
          "x-webhook-timestamp": String(timestamp),
        };
      }
    }
  }

  /**
   * Generates deliberately malformed headers to verify rejection handling.
   */
  static generateInvalidHeaders(provider: ProviderType): SignatureHeaders {
    switch (provider) {
      case "PAYSTACK":
        return { "x-paystack-signature": "00000000000000000000000000000000" };
      case "STRIPE":
        return { "stripe-signature": `t=${Math.floor(Date.now() / 1000)},v1=invalid_hmac_hex` };
      case "GENERIC_HMAC":
      default:
        return { "x-signature-sha256": "invalid_signature" };
    }
  }

  /**
   * Generates validly-signed headers carrying a stale timestamp to test replay protection.
   */
  static generateExpiredHeaders(
    provider: ProviderType,
    rawBody: string,
    secret: string,
    ageSeconds = 900
  ): SignatureHeaders {
    const staleTimestamp = Math.floor(Date.now() / 1000) - ageSeconds;
    switch (provider) {
      case "STRIPE": {
        const signedPayload = `${staleTimestamp}.${rawBody}`;
        const signature = crypto
          .createHmac("sha256", secret)
          .update(signedPayload)
          .digest("hex");
        return { "stripe-signature": `t=${staleTimestamp},v1=${signature}` };
      }

      case "PAYSTACK": {
        // Paystack does not define a timestamp header in its signature spec
        const hash = crypto
          .createHmac("sha512", secret)
          .update(rawBody)
          .digest("hex");
        return {
          "x-paystack-signature": hash,
          "x-webhook-timestamp": String(staleTimestamp),
        };
      }

      case "GENERIC_HMAC":
      default: {
        const hash = crypto
          .createHmac("sha256", secret)
          .update(rawBody)
          .digest("hex");
        return {
          "x-signature-sha256": hash,
          "x-webhook-timestamp": String(staleTimestamp),
        };
      }
    }
  }
}

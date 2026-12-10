import express from "express";
import crypto from "crypto";
import {
  ALL_RETAILERS,
  DEFAULT_LOYALTY_FLAGS,
  DEFAULT_USER_PREFERENCES,
  LOYALTY_LABELS,
  RetailerSlug,
  STORES_MAP,
  USERS_FILE,
  escapeHtml,
  packLoyaltyJsonb,
  supabase,
  usersDb,
  writeJsonFile,
} from "../_lib/context.js";
import { asyncHandler, withTimeout } from "../_lib/http.js";
import {
  hmacCredentialHash,
  isProductionEnv,
  otpRateLimiter,
  requireAuth,
  sanitizePlainText,
  timingSafeEqualStr,
} from "../_lib/security.js";

const VALID_RETAILER_SET = new Set<string>(ALL_RETAILERS);
const SUPABASE_LOYALTY_TIMEOUT_MS = 4000;

const MAX_OTP_ATTEMPTS = 5;
const MAX_PENDING_OTPS = 1000;

const pendingLoyaltyOtps = new Map<
  string,
  {
    code: string;
    retailerKey: string;
    record: any;
    expiresAt: number;
    attempts: number;
  }
>();

function pruneExpiredOtps(): void {
  const now = Date.now();
  for (const [key, value] of pendingLoyaltyOtps.entries()) {
    if (now > value.expiresAt) {
      pendingLoyaltyOtps.delete(key);
    }
  }
  while (pendingLoyaltyOtps.size >= MAX_PENDING_OTPS) {
    const oldest = pendingLoyaltyOtps.keys().next().value;
    if (!oldest) break;
    pendingLoyaltyOtps.delete(oldest);
  }
}

function passesLuhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (Number.isNaN(d)) return false;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function passesEan13Check(digits: string): boolean {
  if (!/^\d{13}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = parseInt(digits[i], 10);
    sum += i % 2 === 0 ? d : d * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === parseInt(digits[12], 10);
}

function isValidSouthAfricanId(raw: string): boolean {
  if (!/^\d{13}$/.test(raw)) return false;
  const month = parseInt(raw.slice(2, 4), 10);
  const day = parseInt(raw.slice(4, 6), 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  return passesLuhnCheck(raw);
}

function validateRetailerLoyaltyCredential(
  retailerKey: string,
  rawInput: unknown,
  credentialType: "barcode" | "sa_id" = "barcode"
) {
  const digits = String(rawInput || "").replace(/[^0-9]/g, "");
  const credentialHash = hmacCredentialHash(retailerKey, digits);

  if (credentialType === "sa_id") {
    if (!isValidSouthAfricanId(digits)) {
      return {
        valid: false,
        error: "Invalid 13-digit SA ID number (check birth date YYMMDD or check digit).",
        maskedLast4: "",
        credentialHash,
        credentialType: "sa_id" as const,
      };
    }
    return {
      valid: true,
      maskedLast4: `SA ID ••••${digits.slice(-4)}`,
      credentialHash,
      credentialType: "sa_id" as const,
    };
  }

  if (digits.length === 10 && /^0[678]\d{8}$/.test(digits)) {
    return {
      valid: true,
      maskedLast4: `${digits.slice(0, 3)}•••${digits.slice(-4)}`,
      barcodeDigits: digits,
      credentialHash,
      credentialType: "barcode" as const,
    };
  }

  if (digits.length === 13) {
    if (!digits.startsWith("600") && !digits.startsWith("601")) {
      return {
        valid: false,
        error: `South African ${STORES_MAP[retailerKey as RetailerSlug] || retailerKey} barcodes start with 600 or 601.`,
        maskedLast4: "",
        credentialHash,
        credentialType: "barcode" as const,
      };
    }
    if (!passesEan13Check(digits) && !passesLuhnCheck(digits)) {
      return {
        valid: false,
        error: "Barcode check digit failed. Please check the 13 digits on your card.",
        maskedLast4: "",
        credentialHash,
        credentialType: "barcode" as const,
      };
    }
    return {
      valid: true,
      maskedLast4: `•••• ${digits.slice(-4)}`,
      barcodeDigits: digits,
      credentialHash,
      credentialType: "barcode" as const,
    };
  }

  if (digits.length === 16) {
    if (!passesLuhnCheck(digits)) {
      return {
        valid: false,
        error: "16-digit rewards card check digit failed. Please verify the number.",
        maskedLast4: "",
        credentialHash,
        credentialType: "barcode" as const,
      };
    }
    return {
      valid: true,
      maskedLast4: `•••• ${digits.slice(-4)}`,
      barcodeDigits: digits,
      credentialHash,
      credentialType: "barcode" as const,
    };
  }

  return {
    valid: false,
    error: "Enter a valid 13-digit SA barcode (600...), 16-digit rewards card, or 10-digit SA mobile number.",
    maskedLast4: "",
    credentialHash,
    credentialType: "barcode" as const,
  };
}

async function dispatchLoyaltyVerificationOtpEmail(params: {
  toEmail: string;
  displayName: string;
  retailerName: string;
  programLabel: string;
  otpCode: string;
}): Promise<{ sent: boolean; provider: string; previewMessage: string }> {
  const { toEmail, displayName, retailerName, programLabel, otpCode } = params;
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.FROM_EMAIL || "chuse. Rewards <onboarding@resend.dev>").trim();

  const safeDisplayName = escapeHtml(displayName || "there");
  const safeRetailerName = escapeHtml(retailerName);
  const safeProgramLabel = escapeHtml(programLabel);
  const safeOtpCode = escapeHtml(otpCode);

  const subject = `${otpCode} is your chuse. ${programLabel} verification code`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
      <div style="background: #0f172a; color: #FFE600; display: inline-block; padding: 6px 12px; border-radius: 8px; font-weight: 800; font-size: 14px;">chuse.</div>
      <h2 style="color: #0f172a; margin-top: 16px;">Confirm your ${safeRetailerName} (${safeProgramLabel}) card</h2>
      <p style="color: #475569; font-size: 14px;">Hi ${safeDisplayName}, enter this 6-digit code in chuse. to apply member prices:</p>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; text-align: center; font-family: monospace; font-size: 28px; font-weight: 800; letter-spacing: 0.25em; color: #0f172a; margin: 16px 0;">
        ${safeOtpCode}
      </div>
      <p style="color: #94a3b8; font-size: 12px;">This code expires in 10 minutes.</p>
    </div>
  `;

  if (resendApiKey && toEmail && toEmail.includes("@") && !toEmail.endsWith("@example.com")) {
    try {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: fromEmail, to: [toEmail], subject, html }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        return {
          sent: true,
          provider: "resend",
          previewMessage: `6-digit verification code sent to ${toEmail}`,
        };
      }
      console.warn(`[Email OTP] Resend rejected email delivery (status ${resp.status}).`);
    } catch (err: any) {
      console.warn("[Email OTP] Resend network error:", err.message);
    }
  }

  // Never leak OTP codes in HTTP responses or logs
  if (isProductionEnv()) {
    return {
      sent: false,
      provider: "unavailable",
      previewMessage: "Email verification service is temporarily unavailable. Please try again later.",
    };
  }

  return {
    sent: false,
    provider: "unconfigured",
    previewMessage: "Configure RESEND_API_KEY in .env to send email verification codes.",
  };
}

export function registerLoyaltyRoutes(app: express.Express): void {
  app.put(
    "/api/v1/users/me/loyalty-cards",
    otpRateLimiter,
    requireAuth,
    asyncHandler(async (req, res) => {
    const { uid, email: verifiedEmail } = req.authUser!;
    const {
      retailerKey,
      rawIdentifier,
      credentialType = "barcode",
      nickname = "",
      action = "link",
    } = req.body || {};

    const existing = usersDb[uid] || {
      uid,
      email: verifiedEmail || "",
      displayName: "Member",
      loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS },
      loyaltyCardDetails: {},
      preferences: { ...DEFAULT_USER_PREFERENCES },
      preferredStoreLocation: "Gauteng",
    };

    // Always bind to verified account email (never attacker-supplied req.body.userEmail)
    if (verifiedEmail) {
      existing.email = verifiedEmail;
    }

    if (!retailerKey || typeof retailerKey !== "string" || !VALID_RETAILER_SET.has(retailerKey)) {
      return res.status(400).json({ error: "Invalid supermarket retailerKey." });
    }

    if (action === "unlink") {
      existing.loyaltyCards[retailerKey] = false;
      if (existing.loyaltyCardDetails) {
        delete existing.loyaltyCardDetails[retailerKey];
      }
      pendingLoyaltyOtps.delete(`${uid}:${retailerKey}`);
      usersDb[uid] = existing;
      writeJsonFile(USERS_FILE, usersDb);

      if (supabase) {
        try {
          const { error }: any = await withTimeout(
            supabase
              .from("profiles")
              .update({
                loyalty_cards: packLoyaltyJsonb(existing),
                loyalty_card_details: existing.loyaltyCardDetails || {},
                updated_at: new Date().toISOString(),
              })
              .eq("id", uid),
            SUPABASE_LOYALTY_TIMEOUT_MS,
            "Supabase loyalty unlink"
          );
          if (error) console.warn("[Supabase] Loyalty unlink error:", error.message);
        } catch (err: any) {
          console.warn("[Supabase] Loyalty unlink fallback:", err?.message || err);
        }
      }

      return res.json({
        status: "unlinked",
        loyaltyCards: existing.loyaltyCards,
        loyaltyCardDetails: existing.loyaltyCardDetails,
      });
    }

    if (!existing.email || !existing.email.includes("@")) {
      return res.status(400).json({
        error: "Your account must have a verified email address before linking loyalty cards.",
      });
    }

    const validation = validateRetailerLoyaltyCredential(
      retailerKey,
      rawIdentifier,
      credentialType === "sa_id" ? "sa_id" : "barcode"
    );

    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const duplicateOwner = Object.entries(usersDb).find(
      ([otherUid, otherProf]: [string, any]) =>
        otherUid !== uid &&
        otherProf?.loyaltyCardDetails?.[retailerKey]?.credentialHash === validation.credentialHash &&
        otherProf?.loyaltyCardDetails?.[retailerKey]?.verified === true
    );
    if (duplicateOwner) {
      return res.status(409).json({
        error: "This loyalty card is already verified on another chuse. account.",
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const pendingRecord = {
      maskedLast4: validation.maskedLast4,
      barcodeDigits: validation.barcodeDigits,
      credentialHash: validation.credentialHash,
      credentialType: validation.credentialType,
      nickname: sanitizePlainText(nickname, 40),
      linkedAt: new Date().toISOString(),
      verified: false,
      verificationStatus: "pending_otp",
    };

    const otpEmail = await dispatchLoyaltyVerificationOtpEmail({
      toEmail: existing.email,
      displayName: existing.displayName,
      retailerName: STORES_MAP[retailerKey as RetailerSlug] || retailerKey,
      programLabel: LOYALTY_LABELS[retailerKey as RetailerSlug] || retailerKey,
      otpCode,
    });

    if (!otpEmail.sent) {
      return res.status(503).json({ error: otpEmail.previewMessage });
    }

    pruneExpiredOtps();
    pendingLoyaltyOtps.set(`${uid}:${retailerKey}`, {
      code: otpCode,
      retailerKey,
      record: pendingRecord,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

      return res.json({
        status: "pending_otp",
        retailerKey,
        pendingRecord: {
          maskedLast4: pendingRecord.maskedLast4,
          credentialType: pendingRecord.credentialType,
          nickname: pendingRecord.nickname,
          verificationStatus: pendingRecord.verificationStatus,
        },
        emailNotification: otpEmail,
      });
    })
  );

  app.post(
    "/api/v1/users/me/loyalty-cards/verify-otp",
    otpRateLimiter,
    requireAuth,
    asyncHandler(async (req, res) => {
      const { uid, email: verifiedEmail } = req.authUser!;
      const { retailerKey, otpCode } = req.body || {};

      if (
        !retailerKey ||
        typeof retailerKey !== "string" ||
        !VALID_RETAILER_SET.has(retailerKey)
      ) {
        return res.status(400).json({ error: "Invalid supermarket retailerKey." });
      }

      const challengeKey = `${uid}:${retailerKey}`;
      const challenge = pendingLoyaltyOtps.get(challengeKey);

      if (!challenge) {
        return res
          .status(400)
          .json({ error: "No pending verification found. Please submit your card again." });
      }
      if (Date.now() > challenge.expiresAt) {
        pendingLoyaltyOtps.delete(challengeKey);
        return res.status(400).json({ error: "Verification code expired. Please request a new code." });
      }

      const providedCode = String(otpCode || "").replace(/[^0-9]/g, "").slice(0, 6);
      if (providedCode.length !== 6 || !timingSafeEqualStr(providedCode, challenge.code)) {
        challenge.attempts += 1;
        if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
          pendingLoyaltyOtps.delete(challengeKey);
          return res.status(429).json({
            error: "Too many incorrect verification attempts. Please request a new code.",
          });
        }
        return res.status(400).json({ error: "Incorrect 6-digit verification code." });
      }

      pendingLoyaltyOtps.delete(challengeKey);

      const existing = usersDb[uid] || {
        uid,
        email: verifiedEmail || "",
        displayName: "Member",
        loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS },
        loyaltyCardDetails: {},
        preferences: { ...DEFAULT_USER_PREFERENCES },
        preferredStoreLocation: "Gauteng",
      };

      const verifiedRecord = {
        ...challenge.record,
        verified: true,
        verificationStatus: "verified",
        linkedAt: new Date().toISOString(),
      };

      existing.loyaltyCards[retailerKey] = true;
      existing.loyaltyCardDetails = {
        ...(existing.loyaltyCardDetails || {}),
        [retailerKey]: verifiedRecord,
      };

      usersDb[uid] = existing;
      writeJsonFile(USERS_FILE, usersDb);

      if (supabase) {
        try {
          const { error }: any = await withTimeout(
            supabase
              .from("profiles")
              .update({
                loyalty_cards: packLoyaltyJsonb(existing),
                loyalty_card_details: existing.loyaltyCardDetails || {},
                updated_at: new Date().toISOString(),
              })
              .eq("id", uid),
            SUPABASE_LOYALTY_TIMEOUT_MS,
            "Supabase loyalty verify sync"
          );
          if (error) console.warn("[Supabase] Verified loyalty sync error:", error.message);
        } catch (err: any) {
          console.warn("[Supabase] Verified loyalty sync warning:", err?.message || err);
        }
      }

      return res.json({
        status: "verified",
        loyaltyCards: existing.loyaltyCards,
        loyaltyCardDetails: existing.loyaltyCardDetails,
      });
    })
  );
}

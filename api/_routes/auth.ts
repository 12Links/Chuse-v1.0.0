import express from "express";
import {
  ALL_RETAILERS,
  DEFAULT_LOYALTY_FLAGS,
  DEFAULT_USER_PREFERENCES,
  USERS_FILE,
  packLoyaltyJsonb,
  sanitizeCardNumber,
  supabase,
  unpackProfileRow,
  usersDb,
  writeJsonFile,
} from "../_lib/context.js";
import {
  authRateLimiter,
  avatarRateLimiter,
  isSafeHttpsUrl,
  isSafeInlineImageDataUrl,
  requireAuth,
  sanitizePlainText,
  sanitizePreferences,
  sanitizeRetailerFlags,
} from "../_lib/security.js";

const VALID_RETAILER_SET = new Set<string>(ALL_RETAILERS);

function hasValidImageMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === "png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === "jpg" || ext === "jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === "webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function registerAuthRoutes(app: express.Express): void {
  // Requires a verified Supabase Bearer token; uid & email are taken strictly from the verified token
  app.post("/api/v1/auth/register", authRateLimiter, requireAuth, async (req, res) => {
    const { uid, email: verifiedEmail } = req.authUser!;
    const { displayName, loyaltyCards, preferredStoreLocation } = req.body || {};

    const resolvedEmail = verifiedEmail || sanitizePlainText(req.body?.email, 160);
    if (!resolvedEmail || !resolvedEmail.includes("@")) {
      return res.status(400).json({ error: "A verified email address is required." });
    }

    const safeDisplayName =
      sanitizePlainText(displayName, 80) || resolvedEmail.split("@")[0] || "Member";
    const safeProvince = sanitizePlainText(preferredStoreLocation, 64) || "Gauteng";

    const profile = {
      uid,
      email: resolvedEmail,
      displayName: safeDisplayName,
      loyaltyCards: sanitizeRetailerFlags(loyaltyCards),
      loyaltyCardDetails: {},
      preferences: { ...DEFAULT_USER_PREFERENCES },
      preferredStoreLocation: safeProvince,
    };

    usersDb[uid] = profile;
    writeJsonFile(USERS_FILE, usersDb);

    if (supabase) {
      try {
        await supabase.from("profiles").upsert({
          id: uid,
          email: profile.email,
          display_name: profile.displayName,
          loyalty_cards: packLoyaltyJsonb(profile),
          preferred_store_location: profile.preferredStoreLocation,
          updated_at: new Date().toISOString(),
        });
      } catch (err: any) {
        console.warn("[Supabase] Failed to persist profile:", err.message);
      }
    }

    return res.json({ status: "ok", user: profile });
  });

  app.post("/api/v1/auth/sync-profile", authRateLimiter, requireAuth, async (req, res) => {
    const { uid, email: verifiedEmail } = req.authUser!;
    let profile = usersDb[uid];

    if (supabase) {
      try {
        const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
        if (data) {
          profile = unpackProfileRow(data);
          usersDb[uid] = profile;
          writeJsonFile(USERS_FILE, usersDb);
        }
      } catch {
        // Fallback to local cache
      }
    }

    if (!profile) {
      const safeEmail = verifiedEmail || `${uid.slice(0, 8)}@users.chuse.local`;
      const safeDisplayName =
        sanitizePlainText(req.body?.displayName, 80) ||
        (verifiedEmail ? verifiedEmail.split("@")[0] : `User-${uid.slice(0, 5)}`);

      profile = {
        uid,
        email: safeEmail,
        displayName: safeDisplayName,
        loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS },
        loyaltyCardDetails: {},
        preferences: { ...DEFAULT_USER_PREFERENCES },
        preferredStoreLocation: "Gauteng",
      };
      usersDb[uid] = profile;
      writeJsonFile(USERS_FILE, usersDb);
    }
    return res.json(profile);
  });

  app.get("/api/v1/users/me", authRateLimiter, requireAuth, async (req, res) => {
    const { uid } = req.authUser!;
    let profile = usersDb[uid];

    if (supabase && !profile) {
      try {
        const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
        if (data) {
          profile = unpackProfileRow(data);
          usersDb[uid] = profile;
          writeJsonFile(USERS_FILE, usersDb);
        }
      } catch {
        // Fallback to local cache
      }
    }

    if (!profile) {
      return res.status(404).json({ error: "UserProfile not found" });
    }
    return res.json(profile);
  });

  app.put("/api/v1/users/me", authRateLimiter, requireAuth, async (req, res) => {
    const { uid, email: verifiedEmail } = req.authUser!;
    let profile = usersDb[uid];

    if (supabase && !profile) {
      try {
        const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
        if (data) {
          profile = unpackProfileRow(data);
        }
      } catch {
        // Ignore lookup error
      }
    }

    if (!profile) {
      profile = {
        uid,
        email: verifiedEmail || `${uid.slice(0, 8)}@users.chuse.local`,
        displayName: "Member",
        loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS },
        loyaltyCardDetails: {},
        preferences: { ...DEFAULT_USER_PREFERENCES },
        preferredStoreLocation: "Gauteng",
      };
    }

    const {
      displayName,
      avatarUrl,
      loyaltyCards,
      loyaltyCardDetails,
      preferences,
      preferredStoreLocation,
    } = req.body || {};

    if (displayName !== undefined) {
      const cleaned = sanitizePlainText(displayName, 80);
      if (cleaned) profile.displayName = cleaned;
    }

    // Keep email bound to the authenticated Supabase identity
    if (verifiedEmail) {
      profile.email = verifiedEmail;
    }

    if (avatarUrl !== undefined && typeof avatarUrl === "string") {
      const trimmed = avatarUrl.trim();
      if (isSafeHttpsUrl(trimmed, 512) || isSafeInlineImageDataUrl(trimmed)) {
        profile.avatarUrl = trimmed;
      }
    }

    if (loyaltyCards !== undefined && typeof loyaltyCards === "object") {
      profile.loyaltyCards = sanitizeRetailerFlags(loyaltyCards, profile.loyaltyCards);
    }

    // Prevent client-side privilege escalation: only update display metadata & never allow self-verifying cards
    if (
      loyaltyCardDetails !== undefined &&
      typeof loyaltyCardDetails === "object" &&
      !Array.isArray(loyaltyCardDetails)
    ) {
      const existingDetails: Record<string, any> = { ...(profile.loyaltyCardDetails || {}) };
      for (const [key, val] of Object.entries(loyaltyCardDetails)) {
        if (!VALID_RETAILER_SET.has(key)) continue;
        if (val && typeof val === "object" && !Array.isArray(val)) {
          const entry = val as Record<string, any>;
          const prev = existingDetails[key] || {};
          const cleanNum = entry.barcodeDigits ? sanitizeCardNumber(entry.barcodeDigits) : undefined;
          existingDetails[key] = {
            maskedLast4: sanitizePlainText(entry.maskedLast4 || prev.maskedLast4 || "", 32),
            barcodeDigits:
              cleanNum && cleanNum.length >= 6 ? cleanNum : prev.barcodeDigits,
            credentialHash: prev.credentialHash,
            credentialType: entry.credentialType === "sa_id" ? "sa_id" : "barcode",
            nickname: sanitizePlainText(entry.nickname ?? prev.nickname ?? "", 40),
            linkedAt: prev.linkedAt || new Date().toISOString(),
            // Preserve server-side verification state (must go through OTP flow to verify)
            verified: Boolean(prev.verified),
            verificationStatus: prev.verified ? "verified" : "pending_otp",
          };
        }
      }
      profile.loyaltyCardDetails = existingDetails;
    }

    if (preferences !== undefined && typeof preferences === "object") {
      profile.preferences = sanitizePreferences(preferences, profile.preferences);
    }

    if (preferredStoreLocation !== undefined) {
      const cleanedProvince = sanitizePlainText(preferredStoreLocation, 64);
      if (cleanedProvince) profile.preferredStoreLocation = cleanedProvince;
    }

    usersDb[uid] = profile;
    writeJsonFile(USERS_FILE, usersDb);

    if (supabase) {
      try {
        await supabase.from("profiles").upsert({
          id: uid,
          email: profile.email,
          display_name: profile.displayName,
          avatar_url: profile.avatarUrl,
          loyalty_cards: packLoyaltyJsonb(profile),
          preferred_store_location: profile.preferredStoreLocation,
          updated_at: new Date().toISOString(),
        });
      } catch (err: any) {
        console.warn("[Supabase] Profile update sync failed:", err.message);
      }
    }

    return res.json(profile);
  });

  app.post("/api/v1/users/me/avatar", avatarRateLimiter, requireAuth, async (req, res) => {
    try {
      const { uid, email: verifiedEmail } = req.authUser!;
      const { imageDataUrl, fileName } = req.body || {};

      if (!imageDataUrl || typeof imageDataUrl !== "string") {
        return res.status(400).json({ error: "Missing imageDataUrl payload." });
      }

      const match = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: "Invalid image format. Use PNG, JPEG, or WebP." });
      }

      const ext = match[1] === "jpeg" ? "jpg" : match[1];
      const buffer = Buffer.from(match[2], "base64");

      if (buffer.length > 512 * 1024) {
        return res.status(400).json({ error: "Compressed avatar image must be under 512KB." });
      }

      if (!hasValidImageMagicBytes(buffer, ext)) {
        return res.status(400).json({ error: "Image payload failed file signature verification." });
      }

      const safeUid = String(uid).replace(/[^a-zA-Z0-9_-]/g, "_");
      const outFileName = `${safeUid}/${safeUid}-${Date.now()}.${ext}`;
      let finalAvatarUrl = imageDataUrl;

      if (supabase) {
        try {
          const { error: uploadErr } = await supabase.storage
            .from("avatars")
            .upload(outFileName, buffer, {
              contentType: `image/${ext === "jpg" ? "jpeg" : ext}`,
              upsert: true,
            });
          if (!uploadErr) {
            const { data: pub } = supabase.storage.from("avatars").getPublicUrl(outFileName);
            if (pub?.publicUrl && isSafeHttpsUrl(pub.publicUrl, 512)) {
              finalAvatarUrl = pub.publicUrl;
            }
          }
        } catch (sbErr: any) {
          console.warn("[Avatar] Supabase storage fallback to inline image:", sbErr.message);
        }

        try {
          await supabase
            .from("profiles")
            .update({ avatar_url: finalAvatarUrl, updated_at: new Date().toISOString() })
            .eq("id", uid);
        } catch {
          // Ignore if profiles column differs
        }
      }

      if (!usersDb[uid]) {
        usersDb[uid] = {
          uid,
          displayName: "chuse. Member",
          email: verifiedEmail || "",
          avatarUrl: finalAvatarUrl,
        };
      } else {
        usersDb[uid].avatarUrl = finalAvatarUrl;
      }
      writeJsonFile(USERS_FILE, usersDb);

      const safeReturnedFileName = sanitizePlainText(fileName, 120) || outFileName;
      return res.json({ avatarUrl: finalAvatarUrl, fileName: safeReturnedFileName });
    } catch (err: any) {
      console.error("[Avatar Upload Error]:", err?.message || err);
      return res.status(500).json({ error: "Avatar upload failed. Please try again." });
    }
  });
}

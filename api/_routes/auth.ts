import express from "express";
import {
  DEFAULT_LOYALTY_FLAGS,
  DEFAULT_USER_PREFERENCES,
  USERS_FILE,
  getUserIdFromRequest,
  packLoyaltyJsonb,
  sanitizeCardNumber,
  supabase,
  unpackProfileRow,
  usersDb,
  writeJsonFile,
} from "../_lib/context.js";

const avatarRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function avatarUploadLimiter(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 10;
  const entry = avatarRateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    avatarRateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }
  if (entry.count >= maxRequests) {
    return res.status(429).json({ error: "Too many avatar uploads. Please try again later." });
  }
  entry.count += 1;
  return next();
}

export function registerAuthRoutes(app: express.Express): void {
  app.post("/api/v1/auth/register", async (req, res) => {
    const { uid, email, displayName, loyaltyCards, preferredStoreLocation } = req.body || {};
    if (!uid || !email) {
      return res.status(400).json({ error: "uid and email are required" });
    }

    const profile = {
      uid,
      email,
      displayName: displayName || email.split("@")[0],
      loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS, ...(loyaltyCards || {}) },
      loyaltyCardDetails: {},
      preferences: { ...DEFAULT_USER_PREFERENCES },
      preferredStoreLocation: preferredStoreLocation || "Gauteng",
    };

    usersDb[uid] = profile;
    writeJsonFile(USERS_FILE, usersDb);

    if (supabase && uid !== "mock-user-123") {
      try {
        await supabase.from("profiles").upsert({
          id: uid,
          email,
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

  app.post("/api/v1/auth/sync-profile", async (req, res) => {
    const uid = getUserIdFromRequest(req);
    let profile = usersDb[uid];

    if (supabase && uid !== "mock-user-123" && (!profile || req.body?.email)) {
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
      profile = {
        uid,
        email: req.body?.email || `${uid}@example.com`,
        displayName: req.body?.displayName || `User-${uid.slice(0, 5)}`,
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

  app.get("/api/v1/users/me", async (req, res) => {
    const uid = getUserIdFromRequest(req);
    let profile = usersDb[uid];

    if (supabase && uid !== "mock-user-123" && !profile) {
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

  app.put("/api/v1/users/me", async (req, res) => {
    const uid = getUserIdFromRequest(req);
    const profile = usersDb[uid] || {
      uid,
      email: `${uid}@example.com`,
      displayName: "User",
      loyaltyCards: { ...DEFAULT_LOYALTY_FLAGS },
      loyaltyCardDetails: {},
      preferences: { ...DEFAULT_USER_PREFERENCES },
      preferredStoreLocation: "Gauteng",
    };

    const {
      displayName,
      email,
      avatarUrl,
      loyaltyCards,
      loyaltyCardDetails,
      preferences,
      preferredStoreLocation,
    } = req.body || {};

    if (displayName !== undefined) {
      profile.displayName = String(displayName).trim() || profile.displayName;
    }
    if (email !== undefined && String(email).includes("@")) {
      profile.email = String(email).trim();
    }
    if (avatarUrl !== undefined && typeof avatarUrl === "string") {
      const trimmed = avatarUrl.trim();
      const isHttps = /^https:\/\//i.test(trimmed);
      const isDataImg = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
      if (isHttps || isDataImg) {
        profile.avatarUrl = trimmed;
      }
    }
    if (loyaltyCards !== undefined && typeof loyaltyCards === "object") {
      profile.loyaltyCards = { ...DEFAULT_LOYALTY_FLAGS, ...loyaltyCards };
    }
    if (loyaltyCardDetails !== undefined && typeof loyaltyCardDetails === "object") {
      const cleanedDetails: Record<string, any> = { ...(profile.loyaltyCardDetails || {}) };
      for (const [key, val] of Object.entries(loyaltyCardDetails)) {
        if (val && typeof val === "object") {
          const entry = val as any;
          const cleanNum = entry.barcodeDigits ? sanitizeCardNumber(entry.barcodeDigits) : undefined;
          cleanedDetails[key] = {
            maskedLast4: String(entry.maskedLast4 || "").slice(0, 32),
            barcodeDigits: cleanNum && cleanNum.length >= 6 ? cleanNum : undefined,
            credentialType: entry.credentialType === "sa_id" ? "sa_id" : "barcode",
            nickname: String(entry.nickname || "").slice(0, 40),
            linkedAt: entry.linkedAt || new Date().toISOString(),
            verified: Boolean(entry.verified),
            verificationStatus: entry.verificationStatus || (entry.verified ? "verified" : "pending_otp"),
          };
        }
      }
      profile.loyaltyCardDetails = cleanedDetails;
    }
    if (preferences !== undefined && typeof preferences === "object") {
      profile.preferences = {
        ...DEFAULT_USER_PREFERENCES,
        ...(profile.preferences || {}),
        ...preferences,
      };
    }
    if (preferredStoreLocation !== undefined) {
      profile.preferredStoreLocation = String(preferredStoreLocation);
    }

    usersDb[uid] = profile;
    writeJsonFile(USERS_FILE, usersDb);

    if (supabase && uid !== "mock-user-123") {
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

  app.post("/api/v1/users/me/avatar", avatarUploadLimiter, async (req, res) => {
    try {
      const uid = getUserIdFromRequest(req);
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

      const safeUid = String(uid || "member").replace(/[^a-zA-Z0-9_-]/g, "_");
      const outFileName = `${safeUid}-${Date.now()}.${ext}`;
      let finalAvatarUrl = imageDataUrl;

      if (supabase && uid !== "mock-user-123") {
        try {
          const { error: uploadErr } = await supabase.storage
            .from("avatars")
            .upload(outFileName, buffer, {
              contentType: `image/${ext === "jpg" ? "jpeg" : ext}`,
              upsert: true,
            });
          if (!uploadErr) {
            const { data: pub } = supabase.storage.from("avatars").getPublicUrl(outFileName);
            if (pub?.publicUrl) {
              finalAvatarUrl = pub.publicUrl;
            }
          }
        } catch (sbErr: any) {
          console.warn("[Avatar] Supabase storage fallback to inline WebP:", sbErr.message);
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
          email: "",
          avatarUrl: finalAvatarUrl,
        };
      } else {
        usersDb[uid].avatarUrl = finalAvatarUrl;
      }
      writeJsonFile(USERS_FILE, usersDb);

      return res.json({ avatarUrl: finalAvatarUrl, fileName: fileName || outFileName });
    } catch (err: any) {
      console.error("[Avatar Upload Error]:", err);
      return res.status(500).json({ error: err.message || "Avatar upload failed." });
    }
  });
}

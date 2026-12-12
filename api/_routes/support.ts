import crypto from "crypto";
import type express from "express";
import { supabase } from "../_lib/context.js";
import { asyncHandler } from "../_lib/http.js";
import {
  requireAuth,
  sanitizePlainText,
  verifyBearerToken,
  writeRateLimiter,
} from "../_lib/security.js";

const VALID_CATEGORIES = new Set([
  "login_help",
  "password_reset",
  "personal_details",
  "loyalty_card",
  "price_issue",
  "other",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateTicketNumber(): string {
  const num = crypto.randomInt(10000, 99999);
  return `CHU-${num}`;
}

export function registerSupportRoutes(app: express.Express): void {
  // POST /api/support/tickets — open to both signed-in and locked-out customers
  app.post(
    "/api/support/tickets",
    writeRateLimiter,
    asyncHandler(async (req, res) => {
      if (!supabase) {
        return res.status(503).json({ error: "Support service is temporarily unavailable." });
      }

      const authUser = await verifyBearerToken(req.headers.authorization);
      const rawEmail = authUser?.email || String(req.body?.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 254) {
        return res.status(400).json({ error: "Please enter a valid email address so we can reply." });
      }

      const category = VALID_CATEGORIES.has(String(req.body?.category || ""))
        ? String(req.body.category)
        : "login_help";
      const subject = sanitizePlainText(req.body?.subject, 140);
      const message = sanitizePlainText(req.body?.message, 2500);
      const customerName = sanitizePlainText(req.body?.name, 80) || rawEmail.split("@")[0];

      if (!subject || subject.length < 3) {
        return res.status(400).json({ error: "Please add a short subject for your request." });
      }
      if (!message || message.length < 8) {
        return res.status(400).json({ error: "Please describe the issue so support can assist you." });
      }

      let linkedUserId: string | null = authUser?.uid || null;
      if (!linkedUserId) {
        // Best-effort match to existing shopper profile (never disclosed to unauthenticated caller)
        const { data: prof } = await supabase
          .from("profiles")
          .select("id")
          .ilike("email", rawEmail)
          .maybeSingle();
        if (prof?.id) linkedUserId = prof.id;
      }

      const priority =
        category === "login_help" || category === "password_reset" ? "high" : "normal";
      const ticketNumber = generateTicketNumber();

      const { data: ticket, error: insertErr } = await supabase
        .from("support_tickets")
        .insert({
          ticket_number: ticketNumber,
          user_id: linkedUserId,
          customer_email: rawEmail,
          customer_name: customerName,
          category,
          subject,
          message,
          status: "open",
          priority,
        })
        .select("id, ticket_number, status, created_at")
        .single();

      if (insertErr || !ticket) {
        console.error("[POST /api/support/tickets]", insertErr?.message);
        return res.status(500).json({ error: "Could not submit your support request. Please try again." });
      }

      await supabase.from("support_ticket_messages").insert({
        ticket_id: ticket.id,
        sender_type: "customer",
        sender_email: rawEmail,
        body: message,
        sent_via_email: false,
      });

      return res.status(201).json({
        success: true,
        ticketNumber: ticket.ticket_number,
        ticketId: ticket.id,
        status: ticket.status,
        message: `Support request ${ticket.ticket_number} received. Our team will reply to ${rawEmail}.`,
      });
    })
  );

  // GET /api/support/tickets/mine — signed-in customer views their own tickets & replies
  app.get(
    "/api/support/tickets/mine",
    requireAuth,
    asyncHandler(async (req, res) => {
      if (!supabase) {
        return res.json({ tickets: [] });
      }

      const userId = req.authUser!.uid;
      const { data: tickets, error } = await supabase
        .from("support_tickets")
        .select("id, ticket_number, category, subject, message, status, created_at, updated_at, last_reply_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        return res.status(500).json({ error: "Could not load your support tickets." });
      }

      const ticketList = tickets || [];
      const ids = ticketList.map((t) => t.id);
      const messagesMap = new Map<string, any[]>();

      if (ids.length > 0) {
        const { data: msgs } = await supabase
          .from("support_ticket_messages")
          .select("id, ticket_id, sender_type, body, created_at")
          .in("ticket_id", ids)
          .order("created_at", { ascending: true });

        for (const m of msgs || []) {
          if (!messagesMap.has(m.ticket_id)) messagesMap.set(m.ticket_id, []);
          messagesMap.get(m.ticket_id)!.push(m);
        }
      }

      return res.json({
        tickets: ticketList.map((t) => ({
          ...t,
          messages: messagesMap.get(t.id) || [],
        })),
      });
    })
  );
}

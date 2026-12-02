const { timingSafeEqual } = require("node:crypto");
const { mapCredentials, readBody, rpc, send } = require("./listings.js").shared;

const submissionWindows = new Map();
const allowedPropertyTypes = new Set(["apartment", "villa", "land", "office", "shop", "other"]);
const allowedOccupancies = new Set(["vacant", "owner_occupied", "rented", "under_construction"]);
const allowedTimeframes = new Set(["immediately", "within_3_months", "within_6_months", "exploring"]);
const allowedConditions = new Set(["renovated", "good", "needs_renovation", "shell"]);
const allowedStages = new Set(["new", "contacted", "qualified", "valuation_booked", "listing_signed", "nurture", "lost"]);

function cleanText(value, max = 100) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

function normalizedPhone(value) {
  const compact = String(value ?? "").trim().replace(/[\s().-]/g, "");
  const candidate = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) throw new Error("Enter a valid international WhatsApp number.");
  return candidate;
}

function requiredChoice(value, allowed, name) {
  const result = cleanText(value, 40).toLowerCase();
  if (!allowed.has(result)) throw new Error(`Invalid ${name}.`);
  return result;
}

function numberValue(value, name, min, max, optional = false) {
  if (optional && (value === null || value === undefined || String(value).trim() === "")) return null;
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max) throw new Error(`Invalid ${name}.`);
  return Math.round(result);
}

function allowSubmission(request) {
  const forwarded = String(request.headers["x-forwarded-for"] || request.socket?.remoteAddress || "unknown");
  const key = forwarded.split(",")[0].trim();
  const cutoff = Date.now() - 15 * 60_000;
  const recent = (submissionWindows.get(key) || []).filter((time) => time > cutoff);
  if (recent.length >= 8) return false;
  recent.push(Date.now());
  submissionWindows.set(key, recent);
  return true;
}

function sellerLead(body) {
  if (body.consent !== true) throw new Error("Contact permission is required.");
  if (cleanText(body.website, 200)) throw new Error("Submission rejected.");
  const name = cleanText(body.name, 100);
  const area = cleanText(body.area, 100);
  if (name.length < 2 || area.length < 2) throw new Error("Name and property area are required.");
  return {
    name,
    phone: normalizedPhone(body.phone),
    area,
    propertyType: requiredChoice(body.propertyType, allowedPropertyTypes, "property type"),
    approximateSizeSqm: numberValue(body.approximateSizeSqm, "property size", 20, 20000),
    occupancy: requiredChoice(body.occupancy, allowedOccupancies, "occupancy"),
    sellingTimeframe: requiredChoice(body.sellingTimeframe, allowedTimeframes, "selling timeframe"),
    propertyCondition: requiredChoice(body.propertyCondition, allowedConditions, "property condition"),
    askingPriceUsd: numberValue(body.askingPriceUsd, "expected price", 1000, 100000000, true),
    source: cleanText(body.attribution?.source, 100) || "direct",
    medium: cleanText(body.attribution?.medium, 100) || "none",
    campaign: cleanText(body.attribution?.campaign, 100) || "metn_seller_review",
    content: cleanText(body.attribution?.content, 100) || "seller_page",
    consentStatement: "K Properties may contact me on WhatsApp about my confidential property review; STOP available",
    consentAt: new Date().toISOString()
  };
}


// Server-to-server ingestion only. Never expose this token to browser code.
function intakeAuthorized(request) {
  const expected = process.env.KP_OWNER_INTAKE_TOKEN || "";
  const provided = String(request.headers.authorization || "");
  if (Buffer.byteLength(expected) < 32 || !provided.startsWith("Bearer ")) return false;
  const a = Buffer.from(provided.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function automationSellerLead(body) {
  // Rental intake and incomplete conversations must remain in the upstream queue.
  if (body.intent !== "sell") throw new Error("Only confirmed sale leads are supported.");
  if (body.ownerConfirmed !== true) throw new Error("Owner confirmation is required.");
  if (body.consent !== true) throw new Error("Contact permission is required.");
  const eventId = cleanText(body.eventId, 120);
  if (!eventId || eventId !== String(body.eventId)) throw new Error("A stable event ID is required.");
  return sellerLead({
    ...body,
    attribution: {
      source: "whatsapp",
      medium: "messaging",
      campaign: cleanText(body.attribution?.campaign, 100) || "owner_acquisition",
      content: cleanText(body.attribution?.content, 100) || "automated_intake"
    }
  });
}

module.exports = async function handler(request, response) {
  try {
    if (request.method === "GET") {
      const credentials = mapCredentials(request);
      const leads = await rpc("kp_get_seller_leads", {
        p_username: credentials.username,
        p_password: credentials.password
      });
      send(response, 200, { leads });
      return;
    }

    if (request.method === "POST") {
      const body = await readBody(request, 50_000);
      if (body.action === "ingest_owner") {
        if (!intakeAuthorized(request)) {
          send(response, 401, { error: "Unauthorized." });
          return;
        }
        let validated;
        try {
          validated = automationSellerLead(body);
        } catch (error) {
          send(response, 422, { error: error.message });
          return;
        }
        // Upstream must durably claim eventId before calling this endpoint.
        // The existing RPC has no verified idempotency contract; do not
        // automatically replay requests with an ambiguous outcome.
        try {
          const lead = await rpc("kp_submit_seller_lead", { p_lead: validated });
          send(response, 201, { lead, eventId: body.eventId });
        } catch {
          send(response, 502, { error: "CRM write not confirmed. Reconcile before retrying." });
        }
        return;
      }

      if (body.action === "update") {
        const credentials = mapCredentials(request);
        const stage = requiredChoice(body.stage, allowedStages, "pipeline stage");
        const lead = await rpc("kp_update_seller_lead", {
          p_username: credentials.username,
          p_password: credentials.password,
          p_id: cleanText(body.id, 80),
          p_stage: stage,
          p_notes: cleanText(body.notes, 2000)
        });
        send(response, 200, { lead });
        return;
      }

      if (!allowSubmission(request)) {
        send(response, 429, { error: "Too many requests. Please try again shortly." });
        return;
      }
      const lead = await rpc("kp_submit_seller_lead", { p_lead: sellerLead(body) });
      send(response, 201, { lead });
      return;
    }

    send(response, 405, { error: "Method not allowed." });
  } catch (error) {
    send(response, 400, { error: error.message || "Could not process the seller request." });
  }
};

module.exports.intake = { intakeAuthorized, automationSellerLead };

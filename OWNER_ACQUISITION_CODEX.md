# Owner acquisition engine — implementation handoff for Codex

Status: initial authenticated seller CRM intake adapter; not deployed. This is a private-data workflow: never commit real owner contacts, messages, media, credentials, or API keys to this repository.

## Existing integration
POST /api/seller-leads with Authorization: Bearer <server-only KP_OWNER_INTAKE_TOKEN>.
Use a randomly generated token of at least 32 bytes, stored only in deployment secrets and the workflow credential store. The adapter reuses the existing kp_submit_seller_lead RPC. Do not replace the CRM or existing website submission flow.

Body example (synthetic):
```json
{
  "action": "ingest_owner",
  "eventId": "synthetic-test-001",
  "intent": "sell",
  "ownerConfirmed": true,
  "consent": true,
  "name": "Test Owner",
  "phone": "+12025550123",
  "area": "Fanar",
  "propertyType": "apartment",
  "approximateSizeSqm": 150,
  "occupancy": "vacant",
  "sellingTimeframe": "within_3_months",
  "propertyCondition": "good",
  "askingPriceUsd": 200000,
  "attribution": {"campaign":"owner_acquisition","content":"direct_owner"}
}
```
Required values must come from the owner; never infer consent, price, ownership, condition, size, or timeframe. Optional asking price can be null. Owner confirmation is self-report, not verification of legal title. See existing API for enum values. A 201 means a CRM record was returned. 401 means authorization failed; 422 means incomplete/invalid input; 502 means the outcome is unconfirmed and requires reconciliation before retry. The event ID is echoed, not persisted by this initial adapter.

## Codex implementation sequence
1. Inspect existing deployed CRM, any separate CRM app, Supabase schema/RPC, existing automation agents and current hosting. Confirm intended CRM destination before deployment. No production DB mutations yet.
2. Implement durable WhatsApp webhook verification and ingestion (Meta signature, event/message IDs, encrypted or restricted conversation storage). Use official APIs, consent, opt-out and messaging-window/template rules. Reply in the owner's language; advertisements remain premium English-only, unchanged logo.
3. Maintain pending conversations and ask for missing fields. Collect intent, owner self-confirmation, consent, name, phone, location, type, size, price if known, occupancy, timeframe, condition, and optional photos. Never fabricate. Keep incomplete leads as pending. Store media privately with controlled access.
4. Add durable unique source/event keys and transactionally idempotent database writes; do not auto-retry an ambiguous CRM write. Dedupe by owner plus property, allowing one owner to have multiple properties. Preserve manually edited CRM records. Map rental leads into a verified rental schema; until then keep them in a separate pending queue, never pass them off as sale leads.
5. Send approved complete seller leads to the intake adapter, confirm returned CRM ID, update existing pipeline, and notify owner of K Properties via existing Telegram notification setup. Never post full contact details to public channels. Schedule inspections only against verified availability; human approves valuations/contracts.
6. Connect Meta Marketing API after permissions verification; build campaign drafts and use a maximum $90 per week only after budget and launch approval. No automatic increase or live publishing before authorization. Track qualified owners, signed listings, costs, and conversion, not followers.
7. Add tests for webhook signatures, invalid data, opt-outs, duplicate deliveries, incomplete conversations, failed CRM writes, rental routing, and actual end-to-end staging CRM inserts. Do not use real owner data in tests. Deploy only after review, with a kill switch, monitoring and secure secrets.

Operating target: 24/7 worker independent of Codex session limits. Reuse existing infrastructure where practical. This adapter is only phase one and does not itself receive WhatsApp events or create ads.

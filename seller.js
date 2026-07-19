const form = document.querySelector("#sellerLeadForm");
const submitButton = document.querySelector("#sellerSubmit");
const status = document.querySelector("#sellerStatus");
const confirmation = document.querySelector("#sellerConfirmation");
const whatsappLink = document.querySelector("#sellerWhatsApp");
const reference = document.querySelector("#sellerReference");
const query = new URLSearchParams(window.location.search);
const attribution = {
  source: query.get("utm_source") || "direct",
  medium: query.get("utm_medium") || "none",
  campaign: query.get("utm_campaign") || "metn_seller_review",
  content: query.get("utm_content") || "seller_page"
};
let sellerFormStarted = false;

window.KP_ANALYTICS?.init();
window.KP_ANALYTICS?.track("seller_page_view", { page_path: location.pathname, ...attribution });

function label(value) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

form.addEventListener("input", () => {
  if (sellerFormStarted) return;
  sellerFormStarted = true;
  window.KP_ANALYTICS?.track("seller_form_start", { form_id: "seller_lead", ...attribution });
}, { once: true });

whatsappLink.addEventListener("click", () => {
  window.KP_ANALYTICS?.track("seller_whatsapp_click", {
    form_id: "seller_lead",
    link_kind: "whatsapp",
    ...attribution
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  status.className = "seller-status";
  status.textContent = "Saving your confidential request…";
  const values = new FormData(form);
  const payload = {
    name: values.get("name"), phone: values.get("phone"), area: values.get("area"),
    propertyType: values.get("propertyType"), approximateSizeSqm: values.get("approximateSizeSqm"),
    occupancy: values.get("occupancy"), sellingTimeframe: values.get("sellingTimeframe"),
    propertyCondition: values.get("propertyCondition"), askingPriceUsd: values.get("askingPriceUsd"),
    website: values.get("website"), consent: values.get("consent") === "on",
    attribution
  };
  try {
    const response = await fetch("/api/seller-leads", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not save your request.");
    const lead = result.lead;
    const message = [
      `Hello K Properties, I am ${payload.name}. I requested a confidential property review.`, "",
      `Area: ${payload.area}`, `Property: ${label(payload.propertyType)}`,
      `Approximate size: ${payload.approximateSizeSqm} sqm`, `Occupancy: ${label(payload.occupancy)}`,
      `Selling timeframe: ${label(payload.sellingTimeframe)}`, `Condition: ${label(payload.propertyCondition)}`,
      payload.askingPriceUsd ? `Expected price: $${Number(payload.askingPriceUsd).toLocaleString()}` : "Expected price: Open to review",
      "", `Reference: KP-S-${String(lead.id).slice(0,8).toUpperCase()}`
    ].join("\n");
    whatsappLink.href = `https://wa.me/96171467684?text=${encodeURIComponent(message)}`;
    reference.textContent = `KP-S-${String(lead.id).slice(0,8).toUpperCase()}`;
    window.KP_ANALYTICS?.track("seller_lead_saved", {
      form_id: "seller_lead",
      property_type: payload.propertyType,
      occupancy: payload.occupancy,
      selling_timeframe: payload.sellingTimeframe,
      property_condition: payload.propertyCondition,
      ...attribution
    });
    form.hidden = true;
    confirmation.hidden = false;
    whatsappLink.focus();
  } catch (error) {
    status.textContent = error.message;
    status.className = "seller-status error";
    submitButton.disabled = false;
  }
});

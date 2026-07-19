(function prepareKPropertiesAnalytics() {
  "use strict";

  const config = window.K_PROPERTIES_CONFIG?.analytics || {};
  const allowedParameterNames = new Set([
    "campaign",
    "content",
    "form_id",
    "goal",
    "link_kind",
    "medium",
    "occupancy",
    "page_path",
    "property_condition",
    "property_type",
    "selling_timeframe",
    "source",
    "status",
    "type"
  ]);
  const metaStandardEvents = {
    owner_lead_submit: "Lead",
    owner_valuation_submit: "Lead",
    quick_lead_submit: "Lead",
    seller_lead_saved: "Lead",
    seller_whatsapp_click: "Contact",
    whatsapp_click: "Contact"
  };
  let initialized = false;

  function safeParameters(parameters = {}) {
    return Object.fromEntries(Object.entries(parameters)
      .filter(([key, value]) => allowedParameterNames.has(key) && ["string", "number", "boolean"].includes(typeof value))
      .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 100) : value]));
  }

  function loadGoogleAnalytics(measurementId) {
    if (!measurementId || typeof window.gtag === "function") return;
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.append(script);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", measurementId, { anonymize_ip: true });
  }

  function loadMetaPixel(pixelId) {
    if (!pixelId || typeof window.fbq === "function") return;
    const fbq = function fbq() {
      if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
      else fbq.queue.push(arguments);
    };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.append(script);
    window.fbq("init", String(pixelId));
    window.fbq("track", "PageView");
  }

  function init() {
    if (initialized) return;
    initialized = true;
    loadGoogleAnalytics(String(config.googleAnalyticsId || "").trim());
    loadMetaPixel(String(config.metaPixelId || "").trim());
  }

  function track(name, parameters = {}) {
    init();
    const eventName = String(name || "").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 40);
    if (!eventName) return;
    const safe = safeParameters(parameters);
    if (typeof window.gtag === "function") window.gtag("event", eventName, safe);
    if (typeof window.fbq === "function") {
      window.fbq("trackCustom", eventName, safe);
      const standardEvent = metaStandardEvents[eventName];
      if (standardEvent) window.fbq("track", standardEvent, safe);
    }
  }

  window.KP_ANALYTICS = Object.freeze({ init, track });
})();

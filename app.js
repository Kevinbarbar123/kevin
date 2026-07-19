const STORAGE_KEY = "kPropertiesListings";
const SAVED_KEY = "kPropertiesSavedListingsV2";
const RECENT_KEY = "kPropertiesRecentListings";
const ACTIVITY_KEY = "kPropertiesListingActivityV1";
const LEAD_LOG_KEY = "kPropertiesLeadLogV1";
const META_PATTERN = /\n?\[\[KP_META:([\s\S]*?)\]\]\s*$/;
const WHATSAPP_NUMBER = "96171467684";
const MAX_LISTING_PHOTOS = 6;
const MIN_PHOTO_WIDTH = 800;
const MIN_PHOTO_HEIGHT = 600;
const MIN_PHOTO_PIXELS = MIN_PHOTO_WIDTH * MIN_PHOTO_HEIGHT;
const WATERMARK_LOGO_SRC = "assets/k-properties-logo.png";
const LISTINGS_API = window.K_PROPERTIES_CONFIG && Object.hasOwn(window.K_PROPERTIES_CONFIG, "listingsApi")
  ? window.K_PROPERTIES_CONFIG.listingsApi
  : "/api/listings";
const ADMIN_USER_KEY = "kPropertiesAdminUser";
const ADMIN_PASSWORD_KEY = "kPropertiesAdminPassword";
const ADMIN_ACCOUNT_KEY = "kPropertiesAdminAccount";
const ADMIN_ACCOUNTS_KEY = "kPropertiesAdminAccounts";
const LEAD_POPUP_KEY = "kPropertiesLeadPopupDismissed";
const SUPABASE_CONFIG = window.K_PROPERTIES_CONFIG?.supabase || {};
const ANALYTICS_CONFIG = window.K_PROPERTIES_CONFIG?.analytics || {};
const SUPABASE_LISTINGS_TABLE = SUPABASE_CONFIG.listingsTable || "listings";
const SUPABASE_PHOTOS_BUCKET = SUPABASE_CONFIG.photosBucket || "property-photos";
const SUPABASE_BACKEND = SUPABASE_CONFIG.backend || "table";

let supabaseClientPromise;
let apiAvailabilityPromise;
let watermarkImagePromise;

const defaultListings = [
  {
    id: "skyline-achrafieh",
    title: "Skyline Apartment",
    status: "For Sale",
    type: "Apartment",
    price: "$425,000",
    location: "Achrafieh, Beirut",
    beds: 3,
    baths: 3,
    area: "185 sqm",
    image: "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1100&q=82",
    description: "Bright high-floor home with open living space, refined finishes, parking, and quick access to central Beirut."
  },
  {
    id: "coastal-villa",
    title: "Coastal Family Villa",
    status: "For Sale",
    type: "Villa",
    price: "$1,150,000",
    location: "Dbayeh, Metn",
    beds: 5,
    baths: 6,
    area: "520 sqm",
    image: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=82",
    description: "Private villa with sea-facing terraces, generous reception areas, landscaped outdoor space, and secure parking."
  },
  {
    id: "downtown-suite",
    title: "Downtown Business Suite",
    status: "For Rent",
    type: "Office",
    price: "$2,800/mo",
    location: "Beirut Central District",
    beds: 0,
    baths: 2,
    area: "140 sqm",
    image: "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1100&q=82",
    description: "Polished office suite with reception area, meeting room, natural light, and an address suited for client-facing teams."
  },
  {
    id: "garden-residence",
    title: "Garden Residence",
    status: "For Rent",
    type: "Apartment",
    price: "$1,650/mo",
    location: "Hazmieh, Baabda",
    beds: 2,
    baths: 2,
    area: "150 sqm",
    image: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1100&q=82",
    description: "Warm, practical apartment with a calm balcony outlook, storage, covered parking, and easy highway access."
  }
];

const listingFields = ["title", "status", "type", "price", "location", "beds", "baths", "area", "image", "description"];

function readListings() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    writeListings(defaultListings);
    return [...defaultListings];
  }

  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [...defaultListings];
  } catch {
    return [...defaultListings];
  }
}

function writeListings(listings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(listings));
}

function isCloudConfigured() {
  return Boolean(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
}

function isSupabaseRpcConfigured() {
  return isCloudConfigured() && SUPABASE_BACKEND === "rpc";
}

async function isApiAvailable() {
  if (!LISTINGS_API || !location.protocol.startsWith("http")) {
    return false;
  }

  if (!apiAvailabilityPromise) {
    apiAvailabilityPromise = requestJson(LISTINGS_API)
      .then(({ ok }) => ok)
      .catch(() => false);
  }

  return apiAvailabilityPromise;
}

function getRpcCredentials(admin = true) {
  return {
    p_username: admin ? getAdminUser() : null,
    p_password: admin ? getAdminPassword() : null
  };
}

function getAdminPassword() {
  return sessionStorage.getItem(ADMIN_PASSWORD_KEY) || "";
}

function getAdminUser() {
  return sessionStorage.getItem(ADMIN_USER_KEY) || "";
}

function getAdminAccount() {
  try {
    return JSON.parse(sessionStorage.getItem(ADMIN_ACCOUNT_KEY) || "null");
  } catch {
    return null;
  }
}

function getAdminAccounts() {
  try {
    return JSON.parse(sessionStorage.getItem(ADMIN_ACCOUNTS_KEY) || "[]");
  } catch {
    return [];
  }
}

function getAdminHeaders() {
  return {
    "x-admin-user": getAdminUser(),
    "x-admin-password": getAdminPassword()
  };
}

function setAdminSession(username, password, account, accounts = []) {
  sessionStorage.setItem(ADMIN_USER_KEY, username);
  sessionStorage.setItem(ADMIN_PASSWORD_KEY, password);
  sessionStorage.setItem(ADMIN_ACCOUNT_KEY, JSON.stringify(account));
  sessionStorage.setItem(ADMIN_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function clearAdminSession() {
  sessionStorage.removeItem(ADMIN_USER_KEY);
  sessionStorage.removeItem(ADMIN_PASSWORD_KEY);
  sessionStorage.removeItem(ADMIN_ACCOUNT_KEY);
  sessionStorage.removeItem(ADMIN_ACCOUNTS_KEY);
}

function requestJson(url, options = {}) {
  const headers = {
    "content-type": "application/json",
    ...(options.headers || {})
  };

  if (typeof fetch === "function") {
    return fetch(url, {
      ...options,
      headers,
      cache: "no-store"
    }).then(async (response) => ({
      ok: response.ok,
      status: response.status,
      payload: await response.json().catch(() => ({}))
    }));
  }

  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest !== "function") {
      reject(new Error("Could not reach the online listings service."));
      return;
    }

    const request = new XMLHttpRequest();

    request.open(options.method || "GET", url, true);
    Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
    request.addEventListener("load", () => {
      let payload = {};

      try {
        payload = JSON.parse(request.responseText || "{}");
      } catch {
        payload = {};
      }

      resolve({
        ok: request.status >= 200 && request.status < 300,
        status: request.status,
        payload
      });
    });
    request.addEventListener("error", () => reject(new Error("Could not reach the online listings service.")));
    request.send(options.body || null);
  });
}

async function requestListingsApi(path = "", options = {}) {
  const { ok, payload } = await requestJson(`${LISTINGS_API}${path}`, options);

  if (!ok) {
    throw new Error(payload.error || "Could not reach the online listings service.");
  }

  return payload;
}

async function getSupabaseClient() {
  if (!isCloudConfigured()) {
    return null;
  }

  if (!supabaseClientPromise) {
    supabaseClientPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
      .then(({ createClient }) => createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey));
  }

  return supabaseClientPromise;
}

function toCloudRow(listing) {
  return {
    id: listing.id,
    title: listing.title,
    status: listing.status,
    type: listing.type,
    price: listing.price,
    location: listing.location,
    beds: Number(listing.beds) || 0,
    baths: Number(listing.baths) || 0,
    area: listing.area,
    image: getPrimaryListingImage(listing),
    images: getListingImages(listing),
    photo_locations: Array.isArray(listing.photoLocations) ? listing.photoLocations : [],
    description: listing.description,
    updated_at: new Date().toISOString()
  };
}

function fromCloudRow(row) {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    type: row.type,
    price: row.price,
    location: row.location,
    beds: Number(row.beds) || 0,
    baths: Number(row.baths) || 0,
    area: row.area,
    image: row.image,
    images: Array.isArray(row.images) ? row.images : row.image ? [row.image] : [],
    photoLocations: Array.isArray(row.photo_locations) ? row.photo_locations : [],
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function loadListings(options = {}) {
  if (await isApiAvailable()) {
    try {
      const { listings } = await requestListingsApi(options.admin ? "?admin=1" : "", {
        headers: options.admin ? getAdminHeaders() : {}
      });
      return Array.isArray(listings) ? listings : [...defaultListings];
    } catch (error) {
      console.warn("Using local listings because online listings could not load.", error);
    }
  }

  if (isSupabaseRpcConfigured()) {
    try {
      const client = await getSupabaseClient();
      const { data, error } = await client.rpc("kp_get_listings", getRpcCredentials(options.admin));

      if (error) {
        throw error;
      }

      return Array.isArray(data) ? data : [...defaultListings];
    } catch (error) {
      console.warn("Using local listings because Supabase listings could not load.", error);
      return readListings();
    }
  }

  if (!isCloudConfigured()) {
    return readListings();
  }

  try {
    const client = await getSupabaseClient();
    const { data, error } = await client
      .from(SUPABASE_LISTINGS_TABLE)
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) {
      throw error;
    }

    return data?.length ? data.map(fromCloudRow) : [...defaultListings];
  } catch (error) {
    console.warn("Using local listings because cloud listings could not load.", error);
    return readListings();
  }
}

async function saveListingToStore(listing) {
  if (await isApiAvailable()) {
    return requestListingsApi("", {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ listing })
    });
  }

  if (isSupabaseRpcConfigured()) {
    const client = await getSupabaseClient();
    const { data, error } = await client.rpc("kp_save_listing", {
      ...getRpcCredentials(true),
      p_listing: listing
    });

    if (error) {
      throw error;
    }

    return data;
  }

  if (!isCloudConfigured()) {
    return;
  }

  const client = await getSupabaseClient();
  const { error } = await client
    .from(SUPABASE_LISTINGS_TABLE)
    .upsert(toCloudRow(listing), { onConflict: "id" });

  if (error) {
    throw error;
  }

  return { listing };
}

async function deleteListingFromStore(id) {
  if (await isApiAvailable()) {
    await requestListingsApi(`?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: getAdminHeaders()
    });
    return;
  }

  if (isSupabaseRpcConfigured()) {
    const client = await getSupabaseClient();
    const { error } = await client.rpc("kp_delete_listing", {
      ...getRpcCredentials(true),
      p_id: id
    });

    if (error) {
      throw error;
    }

    return;
  }

  if (!isCloudConfigured()) {
    return;
  }

  const client = await getSupabaseClient();
  const { error } = await client
    .from(SUPABASE_LISTINGS_TABLE)
    .delete()
    .eq("id", id);

  if (error) {
    throw error;
  }
}

async function restoreDefaultListingsInStore() {
  if (await isApiAvailable()) {
    const { listings } = await requestListingsApi("", {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ action: "restore" })
    });
    return Array.isArray(listings) ? listings : [...defaultListings];
  }

  if (isSupabaseRpcConfigured()) {
    const client = await getSupabaseClient();
    const { data, error } = await client.rpc("kp_restore_defaults", getRpcCredentials(true));

    if (error) {
      throw error;
    }

    return Array.isArray(data) ? data : [...defaultListings];
  }

  if (!isCloudConfigured()) {
    return [...defaultListings];
  }

  const client = await getSupabaseClient();
  const { error } = await client
    .from(SUPABASE_LISTINGS_TABLE)
    .upsert(defaultListings.map(toCloudRow), { onConflict: "id" });

  if (error) {
    throw error;
  }

  return loadListings();
}

function readSavedListings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function writeSavedListings(savedListings) {
  localStorage.setItem(SAVED_KEY, JSON.stringify([...savedListings]));
}

function readRecentListings() {
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(recent) ? recent : [];
  } catch {
    return [];
  }
}

function writeRecentListings(recentListings) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentListings.slice(0, 4)));
}

function readListingActivity() {
  try {
    const activity = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "{}");
    return activity && typeof activity === "object" ? activity : {};
  } catch {
    return {};
  }
}

function writeListingActivity(activity) {
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity));
}

function readLocalLeadLog() {
  try {
    const log = JSON.parse(localStorage.getItem(LEAD_LOG_KEY) || "[]");
    return Array.isArray(log) ? log : [];
  } catch {
    return [];
  }
}

function writeLocalLeadLog(log) {
  localStorage.setItem(LEAD_LOG_KEY, JSON.stringify(log.slice(0, 40)));
}

function trackListingActivity(id, type, listing = null) {
  if (!id || !type) {
    return;
  }

  const activity = readListingActivity();
  activity[id] = activity[id] || { views: 0, leads: 0, shares: 0, last: "" };
  activity[id][type] = (activity[id][type] || 0) + 1;
  activity[id].last = new Date().toISOString();
  writeListingActivity(activity);

  if (type === "leads" && listing) {
    const log = readLocalLeadLog();
    log.unshift({
      id,
      title: listing.title,
      reference: getListingReference(listing),
      action: "WhatsApp click",
      at: new Date().toISOString()
    });
    writeLocalLeadLog(log);
  }

  trackGlobalListingEvent(id, type, listing);
}

async function trackGlobalListingEvent(id, type, listing = null) {
  if (!isSupabaseRpcConfigured()) {
    return;
  }

  try {
    const client = await getSupabaseClient();
    await client.rpc("kp_track_listing_event", {
      p_listing_id: id,
      p_event_type: type,
      p_reference_code: listing ? getListingReference(listing) : null,
      p_listing_title: listing?.title || null
    });
  } catch (error) {
    console.warn("Global listing analytics are not enabled yet.", error);
  }
}

async function loadGlobalListingAnalytics() {
  if (!isSupabaseRpcConfigured() || getAdminAccount()?.role !== "main") {
    return null;
  }

  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.rpc("kp_get_listing_analytics", getRpcCredentials(true));

    if (error) {
      throw error;
    }

    return data;
  } catch (error) {
    console.warn("Using local analytics because global analytics are not enabled yet.", error);
    return null;
  }
}

function getListingImages(listing) {
  if (Array.isArray(listing.images) && listing.images.length) {
    return listing.images.filter(Boolean);
  }

  return listing.image ? [listing.image] : [];
}

function getPrimaryListingImage(listing) {
  return getListingImages(listing)[0] || defaultListings[0].image;
}

function parseStoredImages() {
  const input = document.querySelector("#images");

  if (!input?.value) {
    return [];
  }

  try {
    const parsed = JSON.parse(input.value);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function parseStoredPhotoLocations() {
  const input = document.querySelector("#photoLocations");

  if (!input?.value) {
    return [];
  }

  try {
    const parsed = JSON.parse(input.value);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function getPhotoLocations(listing) {
  return Array.isArray(listing.photoLocations) ? listing.photoLocations.filter(Boolean) : [];
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error("Could not read the selected photo.")));
    reader.readAsDataURL(file);
  });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error("Could not read the selected photo metadata.")));
    reader.readAsArrayBuffer(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("Could not prepare the selected photo.")));
    image.src = dataUrl;
  });
}

function getWatermarkImage() {
  if (!watermarkImagePromise) {
    watermarkImagePromise = loadImage(WATERMARK_LOGO_SRC).catch((error) => {
      console.warn("Could not load K Properties watermark.", error);
      return null;
    });
  }

  return watermarkImagePromise;
}

function roundedRectPath(context, x, y, width, height, radius) {
  const size = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + size, y);
  context.lineTo(x + width - size, y);
  context.quadraticCurveTo(x + width, y, x + width, y + size);
  context.lineTo(x + width, y + height - size);
  context.quadraticCurveTo(x + width, y + height, x + width - size, y + height);
  context.lineTo(x + size, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - size);
  context.lineTo(x, y + size);
  context.quadraticCurveTo(x, y, x + size, y);
  context.closePath();
}

function getSelectedWatermarkPosition() {
  return "center";
}

function drawWatermarkLogo(context, watermark, canvas, mode) {
  const logoSize = Math.round(Math.min(canvas.width * 0.18, canvas.height * 0.18, 150));
  const padding = Math.round(Math.max(12, canvas.width * 0.018));
  const isCenter = mode === "center";
  const x = isCenter ? Math.round((canvas.width - logoSize * 1.65) / 2) : canvas.width - logoSize - padding;
  const y = isCenter ? Math.round((canvas.height - logoSize * 1.65) / 2) : canvas.height - logoSize - padding;
  const size = isCenter ? Math.round(logoSize * 1.65) : logoSize;

  context.save();
  context.globalAlpha = isCenter ? 0.12 : 0.82;
  if (!isCenter) {
    context.fillStyle = "rgba(16, 25, 23, 0.58)";
    roundedRectPath(context, x - 8, y - 8, size + 16, size + 16, 12);
    context.fill();
  }
  roundedRectPath(context, x, y, size, size, 9);
  context.clip();
  context.drawImage(watermark, x, y, size, size);
  context.restore();
}

async function renderWatermarkedPhoto(sourceImage) {
  const maxWidth = 1200;
  const scale = Math.min(1, maxWidth / sourceImage.width);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const watermark = await getWatermarkImage();

  canvas.width = Math.round(sourceImage.width * scale);
  canvas.height = Math.round(sourceImage.height * scale);
  context.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);

  if (watermark) {
    drawWatermarkLogo(context, watermark, canvas, getSelectedWatermarkPosition());
  }

  return canvas.toDataURL("image/jpeg", 0.74);
}

async function compressPhoto(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose image files only.");
  }

  const dataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(dataUrl);
  return renderWatermarkedPhoto(image);
}

async function prepareSelectedPhoto(file) {
  if (!file.type.startsWith("image/")) {
    return {
      ok: false,
      file,
      reason: "not an image"
    };
  }

  const dataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(dataUrl);
  const pixelCount = image.width * image.height;

  if (image.width < MIN_PHOTO_WIDTH || image.height < MIN_PHOTO_HEIGHT || pixelCount < MIN_PHOTO_PIXELS) {
    return {
      ok: false,
      file,
      width: image.width,
      height: image.height,
      reason: `${image.width}x${image.height}`
    };
  }

  return {
    ok: true,
    file,
    width: image.width,
    height: image.height,
    dataUrl: await renderWatermarkedPhoto(image)
  };
}

function getExifAscii(view, offset, count) {
  let value = "";

  for (let index = 0; index < count; index += 1) {
    const charCode = view.getUint8(offset + index);

    if (charCode) {
      value += String.fromCharCode(charCode);
    }
  }

  return value.trim();
}

function getExifValueOffset(view, tiffOffset, entryOffset, littleEndian) {
  return tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
}

function getExifCount(view, entryOffset, littleEndian) {
  return view.getUint32(entryOffset + 4, littleEndian);
}

function getExifRational(view, offset, littleEndian) {
  const numerator = view.getUint32(offset, littleEndian);
  const denominator = view.getUint32(offset + 4, littleEndian);

  return denominator ? numerator / denominator : 0;
}

function getExifRationalArray(view, offset, count, littleEndian) {
  return Array.from({ length: count }, (_, index) => getExifRational(view, offset + index * 8, littleEndian));
}

function convertGpsDegrees(values, direction) {
  if (!values || values.length < 3) {
    return null;
  }

  const decimal = values[0] + values[1] / 60 + values[2] / 3600;

  if (!Number.isFinite(decimal)) {
    return null;
  }

  return ["S", "W"].includes(direction) ? -decimal : decimal;
}

function findExifTag(view, directoryOffset, tag, littleEndian) {
  const entryCount = view.getUint16(directoryOffset, littleEndian);

  for (let index = 0; index < entryCount; index += 1) {
    const entryOffset = directoryOffset + 2 + index * 12;

    if (view.getUint16(entryOffset, littleEndian) === tag) {
      return entryOffset;
    }
  }

  return null;
}

function parseGpsFromExif(arrayBuffer) {
  const view = new DataView(arrayBuffer);

  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
    return null;
  }

  let offset = 2;

  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset);
    const size = view.getUint16(offset + 2);

    if (size < 2) {
      return null;
    }

    if (marker === 0xffe1 && getExifAscii(view, offset + 4, 6) === "Exif") {
      const tiffOffset = offset + 10;
      const byteOrder = view.getUint16(tiffOffset);
      const littleEndian = byteOrder === 0x4949;

      if (!littleEndian && byteOrder !== 0x4d4d) {
        return null;
      }

      const firstIfdOffset = tiffOffset + view.getUint32(tiffOffset + 4, littleEndian);
      const gpsTag = findExifTag(view, firstIfdOffset, 0x8825, littleEndian);

      if (!gpsTag) {
        return null;
      }

      const gpsOffset = getExifValueOffset(view, tiffOffset, gpsTag, littleEndian);
      const latitudeRefTag = findExifTag(view, gpsOffset, 0x0001, littleEndian);
      const latitudeTag = findExifTag(view, gpsOffset, 0x0002, littleEndian);
      const longitudeRefTag = findExifTag(view, gpsOffset, 0x0003, littleEndian);
      const longitudeTag = findExifTag(view, gpsOffset, 0x0004, littleEndian);

      if (!latitudeRefTag || !latitudeTag || !longitudeRefTag || !longitudeTag) {
        return null;
      }

      const latitudeRef = getExifAscii(view, latitudeRefTag + 8, 2);
      const longitudeRef = getExifAscii(view, longitudeRefTag + 8, 2);
      const latitude = convertGpsDegrees(
        getExifRationalArray(view, getExifValueOffset(view, tiffOffset, latitudeTag, littleEndian), getExifCount(view, latitudeTag, littleEndian), littleEndian),
        latitudeRef
      );
      const longitude = convertGpsDegrees(
        getExifRationalArray(view, getExifValueOffset(view, tiffOffset, longitudeTag, littleEndian), getExifCount(view, longitudeTag, littleEndian), littleEndian),
        longitudeRef
      );

      if (latitude === null || longitude === null) {
        return null;
      }

      return {
        latitude: Number(latitude.toFixed(7)),
        longitude: Number(longitude.toFixed(7))
      };
    }

    offset += 2 + size;
  }

  return null;
}

async function getPhotoGpsLocation(file, index) {
  try {
    const gps = parseGpsFromExif(await readFileAsArrayBuffer(file));

    if (!gps) {
      return null;
    }

    return {
      index,
      fileName: file.name || `photo-${index + 1}`,
      latitude: gps.latitude,
      longitude: gps.longitude,
      mapUrl: `https://www.google.com/maps?q=${gps.latitude},${gps.longitude}`
    };
  } catch {
    return null;
  }
}

async function getValidSelectedPhotos(files) {
  const prepared = await Promise.all(files.map(prepareSelectedPhoto));

  return {
    accepted: prepared.filter((item) => item.ok),
    rejected: prepared.filter((item) => !item.ok)
  };
}

function formatRejectedPhotoMessage(rejected) {
  if (!rejected.length) {
    return "";
  }

  const count = rejected.length;
  const names = rejected
    .slice(0, 2)
    .map((item) => `${item.file.name || "photo"} (${item.reason})`)
    .join(", ");
  const extra = count > 2 ? ` and ${count - 2} more` : "";

  return `${count} low-resolution ${count === 1 ? "photo was" : "photos were"} removed automatically: ${names}${extra}.`;
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(",");
  const mime = header.match(/:(.*?);/)?.[1] || "image/jpeg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mime });
}

function safeFileName(fileName) {
  return String(fileName || "photo")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42) || "photo";
}

async function uploadCloudPhotos(photos, listingId) {
  const client = await getSupabaseClient();
  const urls = [];

  for (const [index, photo] of photos.entries()) {
    const blob = dataUrlToBlob(photo.dataUrl);
    const path = `${listingId}/${Date.now()}-${index}-${safeFileName(photo.file.name)}.jpg`;
    const { error } = await client.storage
      .from(SUPABASE_PHOTOS_BUCKET)
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });

    if (error) {
      throw error;
    }

    const { data } = client.storage.from(SUPABASE_PHOTOS_BUCKET).getPublicUrl(path);
    urls.push(data.publicUrl);
  }

  return urls;
}

async function getUploadedPhotos(listingId) {
  const galleryInput = document.querySelector("#imageFiles");
  const cameraInput = document.querySelector("#cameraFile");
  const files = [
    ...(galleryInput?.files || []),
    ...(cameraInput?.files || [])
  ].slice(0, MAX_LISTING_PHOTOS);

  if (!files.length) {
    return [];
  }

  const { accepted, rejected } = await getValidSelectedPhotos(files);

  if (rejected.length) {
    updatePhotoPreview(accepted.map((item) => item.dataUrl), formatRejectedPhotoMessage(rejected));
  }

  if (!accepted.length) {
    throw new Error(`All selected photos were too low resolution. Use photos at least ${MIN_PHOTO_WIDTH}x${MIN_PHOTO_HEIGHT}.`);
  }

  const urls = !await isApiAvailable() && isCloudConfigured() && !isSupabaseRpcConfigured()
    ? await uploadCloudPhotos(accepted, listingId)
    : accepted.map((item) => item.dataUrl);
  const photoLocations = (await Promise.all(accepted.map((item, index) => getPhotoGpsLocation(item.file, index))))
    .filter(Boolean);

  return {
    urls,
    photoLocations
  };
}

function updatePhotoPreview(images = [], message, reorderable = false) {
  const previewGrid = document.querySelector("#photoPreviewGrid");
  const previewText = document.querySelector("#photoPreviewText");

  if (!previewGrid || !previewText) {
    return;
  }

  previewGrid.innerHTML = "";
  images.slice(0, MAX_LISTING_PHOTOS).forEach((src) => {
    const item = document.createElement("div");
    const image = document.createElement("img");

    item.className = "photo-preview-item";
    image.src = src;
    image.alt = "Selected property preview";
    item.append(image);

    if (reorderable && images.length > 1) {
      const controls = document.createElement("div");
      const mainButton = document.createElement("button");
      const leftButton = document.createElement("button");
      const rightButton = document.createElement("button");

      controls.className = "photo-order-controls";
      mainButton.type = "button";
      mainButton.textContent = "Main";
      mainButton.disabled = src === images[0];
      leftButton.type = "button";
      leftButton.textContent = "<";
      leftButton.disabled = src === images[0];
      rightButton.type = "button";
      rightButton.textContent = ">";
      rightButton.disabled = src === images[images.length - 1];

      mainButton.addEventListener("click", () => reorderStoredPhoto(images, src, "main"));
      leftButton.addEventListener("click", () => reorderStoredPhoto(images, src, "left"));
      rightButton.addEventListener("click", () => reorderStoredPhoto(images, src, "right"));
      controls.append(mainButton, leftButton, rightButton);
      item.append(controls);
    }

    previewGrid.append(item);
  });

  const count = images.length;
  previewText.textContent = message || (
    count
      ? `${count} ${count === 1 ? "photo" : "photos"} ready. First photo is the main listing image.`
      : `Choose photos from your phone gallery or take a camera photo. Low-resolution photos under ${MIN_PHOTO_WIDTH}x${MIN_PHOTO_HEIGHT} are removed automatically, and K Properties watermark is added.`
  );
}

function reorderStoredPhoto(images, src, direction) {
  const nextImages = [...images];
  const index = nextImages.indexOf(src);

  if (index < 0) {
    return;
  }

  nextImages.splice(index, 1);

  if (direction === "main") {
    nextImages.unshift(src);
  } else if (direction === "left") {
    nextImages.splice(Math.max(0, index - 1), 0, src);
  } else {
    nextImages.splice(Math.min(nextImages.length, index + 1), 0, src);
  }

  document.querySelector("#image").value = nextImages[0];
  document.querySelector("#images").value = JSON.stringify(nextImages);
  updatePhotoPreview(nextImages, "Photo order updated. Save listing to publish the new main photo.", true);
}

function getListingMeta(listing) {
  const match = String(listing.description || "").match(META_PATTERN);

  if (!match) {
    return {};
  }

  try {
    return JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return {};
  }
}

function getCleanListingMeta(listing) {
  return {
    featured: false,
    reviewDate: "",
    privateAddress: "",
    privateNotes: "",
    watermarkPosition: "center",
    priceHistory: [],
    soldAt: "",
    archived: false,
    archivedAt: "",
    featuredOrder: "",
    imageFocus: "center",
    activityLog: [],
    ...getListingMeta(listing)
  };
}

function getListingDescription(listing) {
  return String(listing.description || "").replace(META_PATTERN, "").trim();
}

function composeDescription(description, meta = {}) {
  const cleanMeta = Object.fromEntries(
    Object.entries(meta).filter(([, value]) => {
      if (Array.isArray(value)) {
        return value.length > 0;
      }

      return value !== "" && value !== false && value !== null && value !== undefined;
    })
  );

  if (!Object.keys(cleanMeta).length) {
    return description.trim();
  }

  return `${description.trim()}\n\n[[KP_META:${encodeURIComponent(JSON.stringify(cleanMeta))}]]`;
}

function createWhatsAppLink(listing, options = {}) {
  const viewingTime = options.viewingTime ? ` Preferred viewing: ${options.viewingTime}.` : "";
  const intent = options.intent || "interest";
  const listingSummary = listing
    ? `${getListingReference(listing)} - ${listing.title}. Price: ${listing.price}. Area: ${listing.area}. Location: ${listing.location}.${viewingTime} Link: ${createListingUrl(listing)}`
    : "";
  const templates = {
    viewing: `Hi K Properties, I want to request a viewing for ${listingSummary}`,
    price: `Hi K Properties, can you confirm the latest price and availability for ${listingSummary}`,
    rent: `Hi K Properties, I am interested in renting ${listingSummary}`,
    buy: `Hi K Properties, I am interested in buying ${listingSummary}`,
    seller: "Hi K Properties, I want to sell or rent my property and need help with the next steps.",
    interest: `Hi K Properties, I am interested in ${listingSummary}`
  };
  const text = listing ? templates[intent] || templates.interest : templates.seller;

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

function createOwnerLeadLink({ area = "", type = "Property", goal = "Sell", note = "" } = {}) {
  const cleanArea = area.trim() || "Lebanon";
  const cleanNote = note.trim() ? ` Note: ${note.trim()}` : "";
  const message = `Hi K Properties, I want to ${goal.toLowerCase()} a ${type.toLowerCase()} in ${cleanArea}.${cleanNote}`;

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function createListingUrl(listing) {
  return `${location.origin}/listing/${encodeURIComponent(listing.id)}`;
}

function getListingIdFromLocation() {
  const match = location.pathname.match(/\/listing\/([^/?#]+)/);

  if (match) {
    return decodeURIComponent(match[1]);
  }

  return decodeURIComponent(location.hash.replace("#", ""));
}

function restoreViewerUrl() {
  history.replaceState(null, "", "/");
  document.title = "K Properties | Premium Real Estate Lebanon";
  const metaDescription = document.querySelector('meta[name="description"]');

  if (metaDescription) {
    metaDescription.content = "K Properties is a premium real estate brokerage in Lebanon for apartments, villas, rentals, property owners, and investors in Metn and surrounding areas.";
  }
  updateListingSchema(null);
}

function getImageFocus(listing) {
  return getCleanListingMeta(listing).imageFocus || "center";
}

function applyListingImageFocus(image, listing) {
  if (image) {
    image.style.objectPosition = getImageFocus(listing);
  }
}

function setImagePerformanceAttributes(image, eager = false) {
  if (!image) {
    return;
  }

  image.loading = eager ? "eager" : "lazy";
  image.decoding = "async";
}

function updateListingSchema(listing = null) {
  let script = document.querySelector("#kp-listing-schema");

  if (!listing) {
    script?.remove();
    return;
  }

  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "kp-listing-schema";
    document.head.append(script);
  }

  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    image: getListingImages(listing),
    description: getListingDescription(listing),
    brand: { "@type": "Brand", name: "K Properties" },
    url: createListingUrl(listing),
    sku: getListingReference(listing),
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      price: getNumericPrice(listing) || undefined,
      availability: listing.status === "Sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      url: createListingUrl(listing)
    },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Location", value: listing.location },
      { "@type": "PropertyValue", name: "Area", value: listing.area },
      { "@type": "PropertyValue", name: "Price per sqm", value: formatPricePerSqm(listing) }
    ]
  });
}

function updateListingSeo(listing) {
  const description = `${listing.title} in ${listing.location}. ${listing.price}, ${listing.area}, ${listing.beds} beds, ${listing.baths} baths. Contact K Properties on WhatsApp.`;
  let metaDescription = document.querySelector('meta[name="description"]');
  let canonical = document.querySelector('link[rel="canonical"]');

  if (!metaDescription) {
    metaDescription = document.createElement("meta");
    metaDescription.name = "description";
    document.head.append(metaDescription);
  }

  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.append(canonical);
  }

  document.title = `${listing.title} | K Properties`;
  metaDescription.content = description;
  canonical.href = createListingUrl(listing);
  setSocialMeta("og:title", `${listing.title} | K Properties`);
  setSocialMeta("og:description", description);
  setSocialMeta("og:image", getPrimaryListingImage(listing));
  setSocialMeta("og:url", createListingUrl(listing));
  setSocialMeta("twitter:card", "summary_large_image", "name");
  setSocialMeta("twitter:title", `${listing.title} | K Properties`, "name");
  setSocialMeta("twitter:description", description, "name");
  setSocialMeta("twitter:image", getPrimaryListingImage(listing), "name");
  updateListingSchema(listing);
}

function setSocialMeta(key, content, attribute = "property") {
  let tag = document.querySelector(`meta[${attribute}="${key}"]`);

  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.append(tag);
  }

  tag.content = content;
}

function getPriceChange(listing) {
  const history = Array.isArray(getCleanListingMeta(listing).priceHistory)
    ? getCleanListingMeta(listing).priceHistory
    : [];

  if (!history.length) {
    return null;
  }

  const last = history[0];
  const oldPrice = Number(last.from) || 0;
  const newPrice = Number(last.to) || 0;

  if (!oldPrice || !newPrice) {
    return { label: "Price updated", tone: "updated" };
  }

  if (newPrice < oldPrice) {
    return { label: "Price reduced", tone: "reduced" };
  }

  if (newPrice > oldPrice) {
    return { label: "Price updated", tone: "updated" };
  }

  return null;
}

function listingMatches(listing, query, status, type) {
  const normalizedQuery = query.trim().toLowerCase();
  const searchable = `${listing.title} ${listing.location} ${listing.type} ${listing.status} ${getListingDescription(listing)} ${getListingReference(listing)}`.toLowerCase();
  const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
  const matchesStatus = status === "all" || listing.status === status;
  const matchesType = type === "all" || listing.type === type;

  return matchesQuery && matchesStatus && matchesType;
}

function listingMatchesBudget(listing, budget) {
  if (budget === "all") {
    return true;
  }

  const numericPrice = Number(String(listing.price).replace(/[^0-9]/g, ""));

  if (!numericPrice) {
    return true;
  }

  if (budget === "under-2000") {
    return listing.status === "For Rent" && numericPrice < 2000;
  }

  if (budget === "under-500000") {
    return listing.status !== "For Rent" && numericPrice < 500000;
  }

  if (budget === "over-500000") {
    return listing.status !== "For Rent" && numericPrice >= 500000;
  }

  return true;
}

function getNumericPrice(listing) {
  return Number(String(listing.price).replace(/[^0-9]/g, "")) || 0;
}

function getPricePerSqm(listing) {
  const price = getNumericPrice(listing);
  const area = getNumericArea(listing);

  if (!price || !area) {
    return 0;
  }

  return price / area;
}

function formatPricePerSqm(listing) {
  const value = getPricePerSqm(listing);

  if (!value) {
    return "N/A";
  }

  const suffix = listing.status === "For Rent" ? " / sqm/mo" : " / sqm";

  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)}${suffix}`;
}

function getNumericArea(listing) {
  return Number(String(listing.area).replace(/[^0-9]/g, "")) || 0;
}

function getAreaName(location) {
  return String(location).split(",")[0].trim();
}

function createListingReference(id) {
  const value = String(id || Date.now());
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 9000;
  }

  return `KP-${String(hash + 1000).slice(0, 4)}`;
}

function getListingReference(listing) {
  return listing.referenceCode || createListingReference(listing.id);
}

function getListingVisibilityLabel(listing) {
  if (getCleanListingMeta(listing).archived) {
    return "Archived";
  }

  return listing.isHidden ? "Draft" : listing.status;
}

function isNewListing(listing) {
  return getDaysSince(listing.createdAt) <= 10;
}

function getDaysSince(dateValue) {
  if (!dateValue) {
    return Infinity;
  }

  const days = Math.floor((Date.now() - new Date(dateValue).getTime()) / (24 * 60 * 60 * 1000));
  return Number.isFinite(days) ? days : Infinity;
}

function isStaleListing(listing) {
  return !getCleanListingMeta(listing).archived && !listing.isHidden && listing.status !== "Sold" && getDaysSince(listing.updatedAt || listing.createdAt) >= 30;
}

function getSoldDateLabel(listing) {
  const soldAt = getCleanListingMeta(listing).soldAt;

  if (!soldAt) {
    return "";
  }

  return `Sold ${new Date(soldAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function getSmartListingBadges(listing) {
  const activity = readListingActivity()[listing.id] || {};
  const priceChange = getPriceChange(listing);
  const badges = [];

  if (priceChange?.tone === "reduced") {
    badges.push({ label: "Price Reduced", tone: "reduced" });
  }

  if (isNewListing(listing)) {
    badges.push({ label: "New", tone: "new" });
  }

  if (getCleanListingMeta(listing).featured || (activity.views || 0) >= 8 || (activity.leads || 0) >= 2) {
    badges.push({ label: "Hot", tone: "hot" });
  }

  return badges;
}

function addActivity(meta, label) {
  const current = Array.isArray(meta.activityLog) ? meta.activityLog : [];

  return {
    ...meta,
    activityLog: [
      { label, at: new Date().toISOString() },
      ...current
    ].slice(0, 12)
  };
}

function sortListings(listings, sortMode) {
  const sorted = [...listings];

  if (sortMode === "price-low") {
    sorted.sort((a, b) => getNumericPrice(a) - getNumericPrice(b));
  } else if (sortMode === "price-high") {
    sorted.sort((a, b) => getNumericPrice(b) - getNumericPrice(a));
  } else if (sortMode === "largest") {
    sorted.sort((a, b) => getNumericArea(b) - getNumericArea(a));
  } else if (sortMode === "price-sqm") {
    sorted.sort((a, b) => {
      const left = getPricePerSqm(a);
      const right = getPricePerSqm(b);

      if (!left && !right) {
        return 0;
      }

      if (!left) {
        return 1;
      }

      if (!right) {
        return -1;
      }

      return left - right;
    });
  } else {
    sorted.sort((a, b) => {
      const leftMeta = getCleanListingMeta(a);
      const rightMeta = getCleanListingMeta(b);
      const leftFeatured = Number(Boolean(leftMeta.featured));
      const rightFeatured = Number(Boolean(rightMeta.featured));
      const leftOrder = Number(leftMeta.featuredOrder) || 9999;
      const rightOrder = Number(rightMeta.featuredOrder) || 9999;

      if (rightFeatured !== leftFeatured) {
        return rightFeatured - leftFeatured;
      }

      if (leftFeatured && rightFeatured && leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
    });
  }

  return sorted;
}

async function renderViewer() {
  const grid = document.querySelector("#listingGrid");
  const template = document.querySelector("#listingCardTemplate");
  const emptyState = document.querySelector("#emptyState");
  const searchInput = document.querySelector("#searchInput");
  const statusFilter = document.querySelector("#statusFilter");
  const typeFilter = document.querySelector("#typeFilter");
  const priceFilter = document.querySelector("#priceFilter");
  const locationFilter = document.querySelector("#locationFilter");
  const sortFilter = document.querySelector("#sortFilter");
  const areaSuggestions = document.querySelector("#areaSuggestions");
  const areaQuickFilters = document.querySelector("#areaQuickFilters");
  const resultCount = document.querySelector("#resultCount");
  const savedCount = document.querySelector("#savedCount");
  const compareCount = document.querySelector("#compareCount");
  const clearFilters = document.querySelector("#clearFilters");
  let quickFilters = document.querySelectorAll("[data-quick-filter]");
  const savedFilter = document.querySelector("[data-saved-filter]");
  const availableFilter = document.querySelector("[data-available-filter]");
  const modal = document.querySelector("#listingModal");
  const compareDrawer = document.querySelector("#compareDrawer");
  const compareGrid = document.querySelector("#compareGrid");
  const clearCompare = document.querySelector("#clearCompare");
  const recentGrid = document.querySelector("#recentGrid");
  const recentSection = document.querySelector("#recentSection");
  const clearRecent = document.querySelector("#clearRecent");
  const bestMatchSection = document.querySelector("#bestMatchSection");
  const bestMatchCard = document.querySelector("#bestMatchCard");

  if (!grid || !template) {
    return;
  }

  const listings = await loadListings();
  let savedListings = readSavedListings();
  let comparedListings = new Set();
  let showSavedOnly = false;
  let hideSold = false;

  populateAreaFilter(listings, locationFilter);
  populateAreaSuggestions(listings, areaSuggestions);
  populateAreaQuickFilters(listings, areaQuickFilters);
  quickFilters = document.querySelectorAll("[data-quick-filter]");
  renderAreaGuide(listings);

  function paint() {
    const filtered = sortListings(
      listings.filter((listing) =>
        !listing.isHidden &&
        !getCleanListingMeta(listing).archived &&
        listingMatches(listing, searchInput.value, statusFilter.value, typeFilter.value) &&
        listingMatchesBudget(listing, priceFilter.value) &&
        (locationFilter.value === "all" || getAreaName(listing.location) === locationFilter.value) &&
        (!showSavedOnly || savedListings.has(listing.id)) &&
        (!hideSold || listing.status !== "Sold")
      ),
      sortFilter.value
    );

    grid.innerHTML = "";
    emptyState.hidden = filtered.length > 0;
    resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? "listing" : "listings"}`;
    savedCount.textContent = `${savedListings.size} saved`;
    compareCount.textContent = `${comparedListings.size} compare`;

    filtered.forEach((listing, index) => {
      const card = template.content.firstElementChild.cloneNode(true);
      const whatsappLink = createWhatsAppLink(listing);
      const image = card.querySelector("[data-image]");

      card.style.setProperty("--card-index", index);
      card.dataset.listingId = listing.id;
      image.src = getPrimaryListingImage(listing);
      image.alt = `${listing.title} in ${listing.location}`;
      setImagePerformanceAttributes(image, index < 2);
      applyListingImageFocus(image, listing);
      card.querySelector("[data-status]").textContent = listing.status;
      card.querySelector("[data-reference]").textContent = getListingReference(listing);
      card.querySelector("[data-featured-badge]").hidden = !getCleanListingMeta(listing).featured;
      card.querySelector("[data-new-badge]").hidden = !isNewListing(listing);
      card.querySelector("[data-hot-badge]").hidden = !getSmartListingBadges(listing).some((badge) => badge.tone === "hot");
      const priceBadge = card.querySelector("[data-price-badge]");
      const priceChange = getPriceChange(listing);
      priceBadge.hidden = !priceChange;
      priceBadge.textContent = priceChange?.label || "";
      priceBadge.className = `price-change-badge ${priceChange?.tone || ""}`.trim();
      card.querySelector("[data-title]").textContent = listing.title;
      card.querySelector("[data-price]").textContent = listing.price;
      card.querySelector("[data-location]").textContent = listing.location;
      card.querySelector("[data-type]").textContent = listing.type;
      card.querySelector("[data-beds]").textContent = listing.beds;
      card.querySelector("[data-baths]").textContent = listing.baths;
      card.querySelector("[data-area]").textContent = listing.area;
      card.querySelector("[data-price-sqm]").textContent = formatPricePerSqm(listing);
      card.querySelector("[data-description]").textContent = getListingDescription(listing);
      card.querySelector("[data-save-listing]").textContent = savedListings.has(listing.id) ? "Saved" : "Save";
      card.querySelector("[data-save-listing]").classList.toggle("is-saved", savedListings.has(listing.id));
      card.querySelector("[data-compare-listing]").textContent = comparedListings.has(listing.id) ? "Added" : "Compare";
      card.querySelector("[data-compare-listing]").classList.toggle("is-saved", comparedListings.has(listing.id));
      card.querySelectorAll("[data-whatsapp-link]").forEach((link) => {
        link.href = createWhatsAppLink(listing, { intent: listing.status === "For Rent" ? "rent" : "buy" });
      });

      grid.append(card);
    });

    renderBestMatch(filtered, bestMatchSection, bestMatchCard);
    renderCompareDrawer(listings, comparedListings, compareDrawer, compareGrid);
  }

  [searchInput, statusFilter, typeFilter, priceFilter, locationFilter, sortFilter].forEach((control) => control.addEventListener("input", paint));

  clearFilters.addEventListener("click", () => {
    searchInput.value = "";
    statusFilter.value = "all";
    typeFilter.value = "all";
    priceFilter.value = "all";
    locationFilter.value = "all";
    sortFilter.value = "featured";
    showSavedOnly = false;
    quickFilters.forEach((button) => button.classList.remove("is-active"));
    savedFilter.classList.remove("is-active");
    availableFilter?.classList.remove("is-active");
    paint();
  });

  quickFilters.forEach((button) => {
    button.addEventListener("click", () => {
      const value = button.dataset.quickFilter;
      quickFilters.forEach((item) => item.classList.remove("is-active"));
      button.classList.add("is-active");

      if (["Apartment", "Villa", "Office", "Land"].includes(value)) {
        typeFilter.value = value;
        searchInput.value = "";
      } else if (["For Sale", "For Rent", "Sold"].includes(value)) {
        statusFilter.value = value;
        searchInput.value = "";
      } else {
        searchInput.value = value;
      }

      paint();
    });
  });

  savedFilter.addEventListener("click", () => {
    showSavedOnly = !showSavedOnly;
    savedFilter.classList.toggle("is-active", showSavedOnly);
    paint();
  });

  availableFilter?.addEventListener("click", () => {
    hideSold = !hideSold;
    availableFilter.classList.toggle("is-active", hideSold);
    paint();
  });

  grid.addEventListener("click", (event) => {
    const card = event.target.closest(".listing-card");
    if (!card) {
      return;
    }

    const listing = listings.find((item) => item.id === card.dataset.listingId);
    if (!listing) {
      return;
    }

    if (event.target.closest("[data-view-listing]")) {
      openListingModal(listing, modal, listings);
      addRecentListing(listing.id);
      renderRecentListings(listings, recentSection, recentGrid);
    }

    if (event.target.closest("[data-whatsapp-link]")) {
      trackListingActivity(listing.id, "leads", listing);
      trackConversion("whatsapp_listing_click", {
        listing_id: listing.id,
        reference: getListingReference(listing),
        status: listing.status,
        area: getAreaName(listing.location)
      });
    }

    if (event.target.closest("[data-save-listing]")) {
      toggleSavedListing(listing.id);
    }

    if (event.target.closest("[data-compare-listing]")) {
      toggleComparedListing(listing.id);
    }

    if (event.target.closest("[data-share-listing]")) {
      shareListing(listing, event.target.closest("[data-share-listing]"));
    }
  });

  document.querySelectorAll("[data-close-modal]").forEach((button) => {
    button.addEventListener("click", () => closeListingModal(modal));
  });

  modal?.querySelector("[data-modal-share]")?.addEventListener("click", (event) => {
    const listing = listings.find((item) => item.id === modal.dataset.listingId);

    if (listing) {
      shareListing(listing, event.currentTarget);
    }
  });

  modal?.querySelector("[data-modal-sheet]")?.addEventListener("click", () => {
    const listing = listings.find((item) => item.id === modal.dataset.listingId);

    if (listing) {
      openListingSheet(listing);
    }
  });

  modal?.querySelectorAll("[data-modal-whatsapp], [data-modal-price-chat]")?.forEach((link) => {
    link.addEventListener("click", () => {
      const listing = listings.find((item) => item.id === modal.dataset.listingId);

      if (listing) {
        trackListingActivity(listing.id, "leads", listing);
        trackConversion("whatsapp_modal_click", {
          listing_id: listing.id,
          reference: getListingReference(listing),
          area: getAreaName(listing.location)
        });
      }
    });
  });

  modal?.querySelector("[data-viewing-time]")?.addEventListener("input", () => {
    const listing = listings.find((item) => item.id === modal.dataset.listingId);
    updateModalViewingLink(modal, listing);
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeListingModal(modal);
    }
  });

  function toggleSavedListing(id) {
    if (savedListings.has(id)) {
      savedListings.delete(id);
    } else {
      savedListings.add(id);
    }

    writeSavedListings(savedListings);
    paint();
  }

  function toggleComparedListing(id) {
    if (comparedListings.has(id)) {
      comparedListings.delete(id);
    } else if (comparedListings.size < 3) {
      comparedListings.add(id);
    }

    paint();
  }

  clearCompare.addEventListener("click", () => {
    comparedListings.clear();
    paint();
  });

  clearRecent.addEventListener("click", () => {
    writeRecentListings([]);
    renderRecentListings(listings, recentSection, recentGrid);
  });

  paint();
  renderRecentListings(listings, recentSection, recentGrid);
  openListingFromHash(listings, modal);
  window.addEventListener("hashchange", () => openListingFromHash(listings, modal));
}

function renderAreaGuide(listings) {
  const grid = document.querySelector("#areaGuideGrid");
  if (!grid) {
    return;
  }

  const areaMap = listings.reduce((acc, listing) => {
    const area = getAreaName(listing.location);
    acc[area] = acc[area] || { count: 0, rent: 0, sale: 0 };
    acc[area].count += 1;
    acc[area][listing.status === "For Rent" ? "rent" : "sale"] += 1;
    return acc;
  }, {});

  grid.innerHTML = "";
  Object.entries(areaMap).forEach(([area, stats]) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "area-card";
    card.innerHTML = `<strong>${area}</strong><span>${stats.count} listings</span><small>${stats.sale} sale / ${stats.rent} rent</small>`;
    card.addEventListener("click", () => {
      document.querySelector("#locationFilter").value = area;
      document.querySelector("#locationFilter").dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#listings").scrollIntoView({ behavior: "smooth" });
    });
    grid.append(card);
  });
}

function renderBestMatch(listings, section, card) {
  if (!section || !card) {
    return;
  }

  const listing = listings[0];
  section.hidden = !listing;

  if (!listing) {
    return;
  }

  card.innerHTML = `
    <img src="${getPrimaryListingImage(listing)}" alt="" style="object-position: ${escapeHtml(getImageFocus(listing))}">
    <div>
      <span>${listing.status} - ${listing.type}</span>
      <strong>${listing.title}</strong>
      <small>${listing.location}</small>
      <b>${listing.price}</b>
      <em>${formatPricePerSqm(listing)}</em>
      <a class="primary-button" href="${createWhatsAppLink(listing)}">Ask on WhatsApp</a>
    </div>
  `;
  card.querySelector("img").alt = `${listing.title} preview`;
  setImagePerformanceAttributes(card.querySelector("img"));
}

function addRecentListing(id) {
  const recent = readRecentListings().filter((item) => item !== id);
  recent.unshift(id);
  writeRecentListings(recent);
}

function renderRecentListings(listings, section, grid) {
  if (!section || !grid) {
    return;
  }

  const recentListings = readRecentListings()
    .map((id) => listings.find((listing) => listing.id === id))
    .filter(Boolean);

  section.hidden = recentListings.length === 0;
  grid.innerHTML = "";

  recentListings.forEach((listing) => {
    const item = document.createElement("article");
    item.className = "recent-card";
  item.innerHTML = `
      <img src="${getPrimaryListingImage(listing)}" alt="" style="object-position: ${escapeHtml(getImageFocus(listing))}">
      <div>
        <strong>${listing.title}</strong>
        <span>${listing.location}</span>
        <b>${listing.price}</b>
        <small>${formatPricePerSqm(listing)}</small>
      </div>
    `;
    item.querySelector("img").alt = `${listing.title} preview`;
    setImagePerformanceAttributes(item.querySelector("img"));
    grid.append(item);
  });
}

function renderCompareDrawer(listings, comparedListings, drawer, grid) {
  if (!drawer || !grid) {
    return;
  }

  const selected = [...comparedListings]
    .map((id) => listings.find((listing) => listing.id === id))
    .filter(Boolean);

  drawer.hidden = selected.length === 0;
  grid.innerHTML = "";

  selected.forEach((listing) => {
    const item = document.createElement("article");
    item.innerHTML = `
      <strong>${listing.title}</strong>
      <span>${listing.price}</span>
      <small>${listing.location}</small>
      <small>${listing.beds} beds / ${listing.baths} baths / ${listing.area}</small>
      <small>${formatPricePerSqm(listing)}</small>
    `;
    grid.append(item);
  });
}

function populateAreaFilter(listings, locationFilter) {
  if (!locationFilter) {
    return;
  }

  const areas = getListingAreas(listings);
  locationFilter.innerHTML = '<option value="all">All areas</option>';

  areas.forEach((area) => {
    const option = document.createElement("option");
    option.value = area;
    option.textContent = area;
    locationFilter.append(option);
  });
}

function getListingAreas(listings) {
  return [...new Set(listings.map((listing) => getAreaName(listing.location)).filter(Boolean))].sort();
}

function populateAreaSuggestions(listings, suggestions) {
  if (!suggestions) {
    return;
  }

  suggestions.innerHTML = "";
  getListingAreas(listings).forEach((area) => {
    const option = document.createElement("option");
    option.value = area;
    suggestions.append(option);
  });
}

function populateAreaQuickFilters(listings, container) {
  if (!container) {
    return;
  }

  container.innerHTML = "";
  getListingAreas(listings).slice(0, 4).forEach((area) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.quickFilter = area;
    button.textContent = area;
    container.append(button);
  });
}

function openListingModal(listing, modal, listings = []) {
  const images = getListingImages(listing);
  const gallery = modal.querySelector("[data-modal-gallery]");
  const similar = modal.querySelector("[data-similar-listings]");
  const viewingInput = modal.querySelector("[data-viewing-time]");

  modal.dataset.listingId = listing.id;
  trackListingActivity(listing.id, "views");
  updateListingSeo(listing);
  modal.querySelector("[data-modal-image]").src = getPrimaryListingImage(listing);
  modal.querySelector("[data-modal-image]").alt = `${listing.title} in ${listing.location}`;
  setImagePerformanceAttributes(modal.querySelector("[data-modal-image]"), true);
  applyListingImageFocus(modal.querySelector("[data-modal-image]"), listing);
  modal.querySelector("[data-modal-status]").textContent = `${listing.status} - ${listing.type} - ${getListingReference(listing)}`;
  modal.querySelector("[data-modal-title]").textContent = listing.title;
  modal.querySelector("[data-modal-price]").textContent = listing.price;
  modal.querySelector("[data-modal-location]").textContent = listing.location;
  modal.querySelector("[data-modal-beds]").textContent = listing.beds;
  modal.querySelector("[data-modal-baths]").textContent = listing.baths;
  modal.querySelector("[data-modal-area]").textContent = listing.area;
  modal.querySelector("[data-modal-price-sqm]").textContent = formatPricePerSqm(listing);
  modal.querySelector("[data-modal-description]").textContent = getListingDescription(listing);
  renderModalHighlights(listing, modal.querySelector("[data-modal-highlights]"));
  renderNearbyHighlights(listing, modal.querySelector("[data-modal-nearby]"));

  if (viewingInput) {
    viewingInput.value = "";
    viewingInput.min = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16);
  }
  updateModalViewingLink(modal, listing);

  if (gallery) {
    gallery.innerHTML = "";
    images.forEach((src, index) => {
      const button = document.createElement("button");
      const thumb = document.createElement("img");

      button.type = "button";
      button.className = index === 0 ? "is-active" : "";
      thumb.src = src;
      thumb.alt = `${listing.title} photo ${index + 1}`;
      setImagePerformanceAttributes(thumb);
      applyListingImageFocus(thumb, listing);
      button.append(thumb);
      button.addEventListener("click", () => {
        modal.querySelector("[data-modal-image]").src = src;
        gallery.querySelectorAll("button").forEach((item) => item.classList.remove("is-active"));
        button.classList.add("is-active");
      });
      gallery.append(button);
    });
  }

  renderSimilarListings(listing, listings, similar);

  if (typeof modal.showModal === "function") {
    modal.showModal();
  } else {
    modal.setAttribute("open", "");
  }

  if (location.pathname !== `/listing/${encodeURIComponent(listing.id)}`) {
    history.replaceState(null, "", `/listing/${encodeURIComponent(listing.id)}`);
  }
}

function renderModalHighlights(listing, container) {
  if (!container) {
    return;
  }

  const highlights = [
    "Verified listing",
    formatPricePerSqm(listing),
    `${listing.beds} bed${Number(listing.beds) === 1 ? "" : "s"}`,
    `${listing.baths} bath${Number(listing.baths) === 1 ? "" : "s"}`,
    getCleanListingMeta(listing).featured ? "Featured by K Properties" : "Fast WhatsApp inquiry"
  ].filter(Boolean);

  container.innerHTML = "";
  highlights.forEach((highlight) => {
    const pill = document.createElement("span");
    pill.textContent = highlight;
    container.append(pill);
  });
}

function renderNearbyHighlights(listing, container) {
  if (!container) {
    return;
  }

  const area = getAreaName(listing.location) || "the area";
  const areaLower = area.toLowerCase();
  const metnAreas = ["fanar", "ain saadeh", "bsalim", "beit merry", "mansourieh", "jdeideh", "mar roukoz", "antelias", "qornet chehwen", "mazraat yachouh", "dbayeh"];
  const isMetn = metnAreas.some((name) => areaLower.includes(name));
  const nearby = [
    ["Schools", isMetn ? `Private and public schools around ${area} and Metn` : `Schools and nurseries around ${area}`],
    ["Hospitals", isMetn ? "Metn clinics, pharmacies, and hospital access by car" : "Nearby clinics, pharmacies, and hospital access"],
    ["Shopping", isMetn ? "Groceries, cafes, shopping, and highway connections" : "Daily shopping, cafes, and local services"]
  ];

  container.innerHTML = "<strong>Nearby lifestyle</strong>";
  nearby.forEach(([label, value]) => {
    const item = document.createElement("div");
    item.innerHTML = `<span>${label}</span><small>${value}</small>`;
    container.append(item);
  });
}

function updateModalViewingLink(modal, listing) {
  const link = modal?.querySelector("[data-modal-whatsapp]");
  const priceLink = modal?.querySelector("[data-modal-price-chat]");
  const input = modal?.querySelector("[data-viewing-time]");

  if (!link || !listing) {
    return;
  }

  const viewingTime = input?.value
    ? new Date(input.value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
    : "";

  link.href = createWhatsAppLink(listing, { intent: "viewing", viewingTime });
  if (priceLink) {
    priceLink.href = createWhatsAppLink(listing, { intent: "price" });
  }
}

function closeListingModal(modal) {
  if (typeof modal.close === "function") {
    modal.close();
  } else {
    modal.removeAttribute("open");
  }

  if (modal?.dataset.listingId && location.pathname === `/listing/${encodeURIComponent(modal.dataset.listingId)}`) {
    restoreViewerUrl();
  }
  delete modal.dataset.listingId;
}

async function shareListing(listing, button) {
  const shareUrl = createListingUrl(listing);
  const text = `${getListingReference(listing)} - ${listing.title} - ${listing.price} - ${listing.location}`;
  trackListingActivity(listing.id, "shares", listing);

  if (navigator.share) {
    try {
      await navigator.share({ title: listing.title, text, url: shareUrl });
    } catch (error) {
      if (error.name !== "AbortError") {
        throw error;
      }
    }
  } else if (navigator.clipboard) {
    await navigator.clipboard.writeText(`${text} ${shareUrl}`);
    button.textContent = "Copied";
    window.setTimeout(() => {
      button.textContent = "Share";
    }, 1400);
  }
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function openListingSheet(listing) {
  const images = getListingImages(listing).slice(0, 4);
  const sheet = window.open("", "_blank", "noopener,noreferrer,width=960,height=720");

  if (!sheet) {
    return;
  }

  const specs = [
    ["Reference", getListingReference(listing)],
    ["Status", listing.status],
    ["Type", listing.type],
    ["Location", listing.location],
    ["Price", listing.price],
    ["Area", listing.area],
    ["Price per sqm", formatPricePerSqm(listing)],
    ["Beds", listing.beds],
    ["Baths", listing.baths]
  ];

  sheet.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(listing.title)} | K Properties</title>
        <style>
          body { margin: 0; padding: 28px; color: #172521; font-family: Arial, sans-serif; }
          header { display: flex; align-items: center; justify-content: space-between; gap: 20px; border-bottom: 1px solid #ddd5c8; padding-bottom: 18px; }
          header img { width: 86px; height: 86px; object-fit: contain; background: #17211f; border-radius: 8px; }
          h1 { margin: 22px 0 8px; font-family: Georgia, serif; font-size: 34px; }
          .hero { width: 100%; height: 360px; object-fit: cover; border-radius: 8px; margin-top: 20px; }
          .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 18px 0; }
          .spec { padding: 12px; background: #f7f3eb; border-radius: 8px; }
          .spec small { display: block; color: #74746d; font-weight: 700; text-transform: uppercase; font-size: 11px; }
          .spec strong { display: block; margin-top: 4px; font-size: 16px; }
          .photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 18px; }
          .photos img { width: 100%; aspect-ratio: 1.35; object-fit: cover; border-radius: 8px; }
          .contact { margin-top: 22px; padding: 16px; background: #17211f; color: white; border-radius: 8px; }
          @media print { body { padding: 18px; } button { display: none; } }
        </style>
      </head>
      <body>
        <header>
          <div>
            <strong>K Properties</strong>
            <p>Real Estate Lebanon | +961 71 467 684</p>
          </div>
          <img src="${location.origin}/assets/k-properties-logo.png" alt="K Properties">
        </header>
        <img class="hero" src="${escapeHtml(getPrimaryListingImage(listing))}" style="object-position: ${escapeHtml(getImageFocus(listing))}" alt="">
        <h1>${escapeHtml(listing.title)}</h1>
        <p>${escapeHtml(getListingDescription(listing))}</p>
        <div class="grid">
          ${specs.map(([label, value]) => `<div class="spec"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`).join("")}
        </div>
        <div class="photos">
          ${images.slice(1).map((src) => `<img src="${escapeHtml(src)}" style="object-position: ${escapeHtml(getImageFocus(listing))}" alt="">`).join("")}
        </div>
        <div class="contact">
          <strong>Contact K Properties</strong>
          <p>WhatsApp: +961 71 467 684 | ${escapeHtml(createListingUrl(listing))}</p>
        </div>
        <script>window.setTimeout(() => window.print(), 500);</script>
      </body>
    </html>
  `);
  sheet.document.close();
}

function renderSimilarListings(listing, listings, container) {
  if (!container) {
    return;
  }

  const similar = listings
    .filter((item) => item.id !== listing.id && !item.isHidden)
    .map((item) => {
      let score = 0;
      const price = getNumericPrice(listing);
      const itemPrice = getNumericPrice(item);
      const beds = Number(listing.beds) || 0;
      const itemBeds = Number(item.beds) || 0;

      if (getAreaName(item.location) === getAreaName(listing.location)) score += 5;
      if (item.type === listing.type) score += 4;
      if (item.status === listing.status) score += 2;
      if (beds && itemBeds && Math.abs(itemBeds - beds) <= 1) score += 2;
      if (price && itemPrice && Math.abs(itemPrice - price) / price <= 0.22) score += 3;
      if (getPricePerSqm(listing) && getPricePerSqm(item) && Math.abs(getPricePerSqm(item) - getPricePerSqm(listing)) / getPricePerSqm(listing) <= 0.2) score += 1;
      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ item }) => item);

  container.innerHTML = "";

  if (!similar.length) {
    return;
  }

  const title = document.createElement("strong");
  const list = document.createElement("div");

  title.textContent = "Similar listings";
  similar.forEach((item) => {
    const button = document.createElement("button");
    const name = document.createElement("span");
    const meta = document.createElement("small");

    button.type = "button";
    name.textContent = item.title;
    meta.textContent = `${item.location} - ${item.price}`;
    button.append(name, meta);
    button.addEventListener("click", () => openListingModal(item, document.querySelector("#listingModal"), listings));
    list.append(button);
  });

  container.append(title, list);
}

function openListingFromHash(listings, modal) {
  const id = getListingIdFromLocation();

  if (!id || !modal || modal.open) {
    return;
  }

  const listing = listings.find((item) => item.id === id && !item.isHidden);

  if (listing) {
    openListingModal(listing, modal, listings);
    addRecentListing(listing.id);
  }
}

function prepareDecisionTools() {
  const valuationForm = document.querySelector("#valuationForm");
  const ownerLeadForm = document.querySelector("#ownerLeadForm");
  const quickLeadForm = document.querySelector("#quickLeadForm");

  if (valuationForm) {
    valuationForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const area = document.querySelector("#valuationArea").value.trim();
      const type = document.querySelector("#valuationType").value;
      const goal = document.querySelector("#valuationGoal").value;
      const templates = {
        Sell: `Hi K Properties, I want to sell a ${type.toLowerCase()} in ${area}. Can you help me price it and list it?`,
        Rent: `Hi K Properties, I want to rent out a ${type.toLowerCase()} in ${area}. Can you help me find a tenant?`,
        Evaluate: `Hi K Properties, I want a valuation for a ${type.toLowerCase()} in ${area}.`
      };
      const message = templates[goal] || `Hi K Properties, I want help with a ${type.toLowerCase()} in ${area}.`;

      trackConversion("owner_valuation_submit", { area, type, goal });
      window.location.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    });
  }

  if (ownerLeadForm) {
    ownerLeadForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const area = document.querySelector("#ownerLeadArea").value;
      const type = document.querySelector("#ownerLeadType").value;
      const goal = document.querySelector("#ownerLeadGoal").value;
      const note = document.querySelector("#ownerLeadNote").value;

      trackConversion("owner_lead_submit", { area, type, goal });
      window.location.href = createOwnerLeadLink({ area, type, goal, note });
    });
  }

  if (quickLeadForm) {
    quickLeadForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const area = document.querySelector("#quickLeadArea").value;
      const goal = document.querySelector("#quickLeadGoal").value;

      trackConversion("quick_lead_submit", { area, goal });
      sessionStorage.setItem(LEAD_POPUP_KEY, "1");
      window.location.href = createOwnerLeadLink({ area, type: "Property", goal });
    });
  }
}

function prepareAnalytics() {
  const googleAnalyticsId = ANALYTICS_CONFIG.googleAnalyticsId;

  if (!googleAnalyticsId) {
    return;
  }

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleAnalyticsId)}`;
  document.head.append(script);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", googleAnalyticsId);
}

function trackConversion(name, params = {}) {
  if (typeof window.gtag === "function") {
    window.gtag("event", name, params);
  }
}

function prepareConversionTracking() {
  document.addEventListener("click", (event) => {
    const whatsappLink = event.target.closest?.('a[href*="wa.me"]');

    if (whatsappLink) {
      trackConversion("whatsapp_click", {
        link_text: whatsappLink.textContent.trim().slice(0, 80),
        page_path: location.pathname
      });
    }
  });
}

function prepareLeadPopup() {
  const dialog = document.querySelector("#ownerLeadDialog");

  if (!dialog || sessionStorage.getItem(LEAD_POPUP_KEY)) {
    return;
  }

  const showDialog = () => {
    if (sessionStorage.getItem(LEAD_POPUP_KEY) || dialog.open) {
      return;
    }

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    trackConversion("lead_popup_view");
  };

  const timer = window.setTimeout(showDialog, 32000);
  document.addEventListener("mouseleave", (event) => {
    if (event.clientY <= 0 && window.innerWidth > 860) {
      window.clearTimeout(timer);
      showDialog();
    }
  }, { once: true });

  document.querySelector("[data-close-lead-dialog]")?.addEventListener("click", () => {
    sessionStorage.setItem(LEAD_POPUP_KEY, "1");
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  });
}

function prepareUtilityControls() {
  const backToTop = document.querySelector("#backToTop");

  if (!backToTop) {
    return;
  }

  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function prepareOpeningAnimation() {
  const loader = document.querySelector(".brand-loader");

  if (!loader) {
    return;
  }

  window.setTimeout(() => {
    loader.remove();
  }, 2600);
}

function prepareRevealAnimations() {
  const revealItems = document.querySelectorAll(".reveal");

  if (!revealItems.length) {
    return;
  }

  if (!("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.18 }
  );

  revealItems.forEach((item) => observer.observe(item));
}

async function getFormListing(existingListing = null) {
  const listing = {};

  listingFields.forEach((field) => {
    if (field === "image") {
      return;
    }

    const input = document.querySelector(`#${field}`);
    listing[field] = field === "beds" || field === "baths" ? Number(input.value) : input.value.trim();
  });

  listing.id = document.querySelector("#listingId").value || createListingId();
  listing.ownerId = document.querySelector("#ownerId")?.value || getAdminAccount()?.id || "main";
  listing.isHidden = document.querySelector("#isHidden")?.value === "true";
  listing.referenceCode = existingListing?.referenceCode || getListingReference(listing);
  const nextMeta = mergeListingMeta(existingListing || {}, getFormMeta());
  const oldPrice = existingListing ? getNumericPrice(existingListing) : 0;
  const nextPrice = getNumericPrice(listing);

  if (existingListing && oldPrice && nextPrice && oldPrice !== nextPrice) {
    const history = Array.isArray(nextMeta.priceHistory) ? nextMeta.priceHistory : [];
    nextMeta.priceHistory = [
      { from: oldPrice, to: nextPrice, at: new Date().toISOString() },
      ...history
    ].slice(0, 8);
    Object.assign(nextMeta, addActivity(nextMeta, "Price changed"));
  }

  if (listing.status === "Sold" && existingListing?.status !== "Sold") {
    nextMeta.soldAt = new Date().toISOString();
    Object.assign(nextMeta, addActivity(nextMeta, "Marked sold"));
  } else if (listing.status !== "Sold") {
    delete nextMeta.soldAt;
  }

  if (!existingListing) {
    Object.assign(nextMeta, addActivity(nextMeta, "Created"));
  } else {
    Object.assign(nextMeta, addActivity(nextMeta, "Edited"));
  }

  listing.description = composeDescription(getListingDescription(listing), nextMeta);
  const uploadedPhotos = await getUploadedPhotos(listing.id);
  const storedPhotos = parseStoredImages();
  const photos = uploadedPhotos.urls?.length ? uploadedPhotos.urls : storedPhotos;

  if (!photos.length) {
    throw new Error("Choose at least one property photo before saving.");
  }

  listing.images = photos;
  listing.image = photos[0];
  listing.photoLocations = uploadedPhotos.urls?.length
    ? uploadedPhotos.photoLocations
    : parseStoredPhotoLocations();
  return listing;
}

function createListingId() {
  if (window.crypto?.randomUUID) {
    return crypto.randomUUID();
  }

  return `listing-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function fillForm(listing) {
  const meta = getCleanListingMeta(listing);
  document.querySelector("#listingId").value = listing.id;
  listingFields.forEach((field) => {
    if (field !== "image") {
      document.querySelector(`#${field}`).value = field === "description" ? getListingDescription(listing) : listing[field];
    }
  });
  if (document.querySelector("#isFeatured")) {
    document.querySelector("#isFeatured").checked = Boolean(meta.featured);
  }
  if (document.querySelector("#reviewDate")) {
    document.querySelector("#reviewDate").value = meta.reviewDate || "";
  }
  if (document.querySelector("#featuredOrder")) {
    document.querySelector("#featuredOrder").value = meta.featuredOrder || "";
  }
  if (document.querySelector("#imageFocus")) {
    document.querySelector("#imageFocus").value = meta.imageFocus || "center";
  }
  if (document.querySelector("#privateAddress")) {
    document.querySelector("#privateAddress").value = meta.privateAddress || "";
  }
  if (document.querySelector("#privateNotes")) {
    document.querySelector("#privateNotes").value = meta.privateNotes || "";
  }
  if (document.querySelector("#watermarkPosition")) {
    document.querySelector("#watermarkPosition").value = "center";
  }
  document.querySelector("#image").value = getPrimaryListingImage(listing);
  document.querySelector("#images").value = JSON.stringify(getListingImages(listing));
  document.querySelector("#photoLocations").value = JSON.stringify(getPhotoLocations(listing));
  if (document.querySelector("#ownerId")) {
    document.querySelector("#ownerId").value = listing.ownerId || getAdminAccount()?.id || "main";
  }
  document.querySelector("#isHidden").value = listing.isHidden ? "true" : "false";
  updateStatusShortcutState();
  document.querySelector("#imageFiles").value = "";
  document.querySelector("#cameraFile").value = "";
  updatePhotoPreview(getListingImages(listing), "Current saved photos. Use Main or arrows to reorder, or choose new photos to replace them.", true);
  document.querySelector("#formTitle").textContent = "Edit Listing";
  document.querySelector("#deleteButton").hidden = getAdminAccount()?.role !== "main";
  document.querySelector("#listingForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetForm() {
  document.querySelector("#listingForm").reset();
  document.querySelector("#listingId").value = "";
  document.querySelector("#image").value = "";
  document.querySelector("#images").value = "";
  document.querySelector("#photoLocations").value = "";
  document.querySelector("#imageFiles").value = "";
  document.querySelector("#cameraFile").value = "";
  document.querySelector("#isHidden").value = "false";
  if (document.querySelector("#isFeatured")) {
    document.querySelector("#isFeatured").checked = false;
  }
  if (document.querySelector("#reviewDate")) {
    document.querySelector("#reviewDate").value = "";
  }
  if (document.querySelector("#featuredOrder")) {
    document.querySelector("#featuredOrder").value = "";
  }
  if (document.querySelector("#imageFocus")) {
    document.querySelector("#imageFocus").value = "center";
  }
  if (document.querySelector("#privateAddress")) {
    document.querySelector("#privateAddress").value = "";
  }
  if (document.querySelector("#privateNotes")) {
    document.querySelector("#privateNotes").value = "";
  }
  if (document.querySelector("#watermarkPosition")) {
    document.querySelector("#watermarkPosition").value = "center";
  }
  if (document.querySelector("#ownerId")) {
    document.querySelector("#ownerId").value = getAdminAccount()?.id || "main";
  }
  updateStatusShortcutState();
  document.querySelector("#formTitle").textContent = "Add Listing";
  document.querySelector("#deleteButton").hidden = true;
  document.querySelector("#listingPreviewPanel").hidden = true;
  document.querySelector("#listingPreviewPanel").innerHTML = "";
  updatePhotoPreview();
  updateListingQuality();
}

function setAdminLocked(isLocked) {
  document.body?.classList.toggle("admin-locked", Boolean(isLocked));
}

async function prepareAdminSession(onSignedIn) {
  const authPanel = document.querySelector("#adminAuthPanel");
  const authForm = document.querySelector("#adminAuthForm");
  const authStatus = document.querySelector("#adminAuthStatus");
  const workspace = document.querySelector("#adminWorkspace");
  const signOutButton = document.querySelector("#signOutButton");

  setAdminLocked(true);

  if (!authPanel || !workspace) {
    setAdminLocked(false);
    return true;
  }

  if (await isApiAvailable()) {
    const savedUser = getAdminUser();
    const savedPassword = getAdminPassword();

    signOutButton.addEventListener("click", () => {
      clearAdminSession();
      location.reload();
    });

    if (savedUser && savedPassword) {
      try {
        const { account, accounts } = await requestListingsApi("", {
          method: "POST",
          headers: getAdminHeaders(),
          body: JSON.stringify({ action: "verify" })
        });
        setAdminSession(savedUser, savedPassword, account, accounts);
        authPanel.hidden = true;
        workspace.hidden = false;
        setAdminLocked(false);
        signOutButton.hidden = false;
        return true;
      } catch {
        clearAdminSession();
      }
    }

    workspace.hidden = true;
    setAdminLocked(true);
    authPanel.hidden = false;
    signOutButton.hidden = true;

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
      const username = document.querySelector("#adminUser").value.trim().toLowerCase();
      const password = document.querySelector("#adminPassword").value;
      authStatus.textContent = "Checking password...";

      try {
        const { account, accounts } = await requestListingsApi("", {
          method: "POST",
          headers: {
            "x-admin-user": username,
            "x-admin-password": password
          },
          body: JSON.stringify({ action: "verify" })
        });
        setAdminSession(username, password, account, accounts);
        authStatus.textContent = "";
        authPanel.hidden = true;
        workspace.hidden = false;
        setAdminLocked(false);
        signOutButton.hidden = false;
        await onSignedIn();
      } catch (error) {
        authStatus.textContent = error.message || "Invalid admin password.";
      }
    });

    return false;
  }

  if (isSupabaseRpcConfigured()) {
    const savedUser = getAdminUser();
    const savedPassword = getAdminPassword();
    const client = await getSupabaseClient();

    signOutButton.addEventListener("click", () => {
      clearAdminSession();
      location.reload();
    });

    if (savedUser && savedPassword) {
      try {
        const { data, error } = await client.rpc("kp_verify_admin", {
          p_username: savedUser,
          p_password: savedPassword
        });

        if (error || !data?.account) {
          throw error || new Error("Invalid admin login.");
        }

        setAdminSession(savedUser, savedPassword, data.account, data.accounts || []);
        authPanel.hidden = true;
        workspace.hidden = false;
        setAdminLocked(false);
        signOutButton.hidden = false;
        return true;
      } catch {
        clearAdminSession();
      }
    }

    workspace.hidden = true;
    setAdminLocked(true);
    authPanel.hidden = false;
    signOutButton.hidden = true;

    authForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const username = document.querySelector("#adminUser").value.trim().toLowerCase();
      const password = document.querySelector("#adminPassword").value;
      authStatus.textContent = "Checking password...";

      try {
        const { data, error } = await client.rpc("kp_verify_admin", {
          p_username: username,
          p_password: password
        });

        if (error || !data?.account) {
          throw error || new Error("Invalid admin password.");
        }

        setAdminSession(username, password, data.account, data.accounts || []);
        authStatus.textContent = "";
        authPanel.hidden = true;
        workspace.hidden = false;
        setAdminLocked(false);
        signOutButton.hidden = false;
        await onSignedIn();
      } catch (error) {
        authStatus.textContent = error.message || "Invalid admin password.";
      }
    });

    return false;
  }

  if (!isCloudConfigured()) {
    authPanel.hidden = true;
    workspace.hidden = false;
    setAdminLocked(false);
    signOutButton.hidden = true;
    return true;
  }

  const client = await getSupabaseClient();
  const { data } = await client.auth.getSession();
  signOutButton.addEventListener("click", async () => {
    await client.auth.signOut();
    location.reload();
  });

  if (data.session) {
    authPanel.hidden = true;
    workspace.hidden = false;
    setAdminLocked(false);
    signOutButton.hidden = false;
    return true;
  }

  workspace.hidden = true;
  setAdminLocked(true);
  authPanel.hidden = false;
  signOutButton.hidden = true;

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authStatus.textContent = "Signing in...";

    const email = document.querySelector("#adminEmail").value.trim();
    const password = document.querySelector("#adminPassword").value;
    const { error } = await client.auth.signInWithPassword({ email, password });

    if (error) {
      authStatus.textContent = error.message;
      return;
    }

    authStatus.textContent = "";
    authPanel.hidden = true;
    workspace.hidden = false;
    setAdminLocked(false);
    signOutButton.hidden = false;
    await onSignedIn();
  });

  return false;
}

function configureAdminControls() {
  const account = getAdminAccount();
  const accounts = getAdminAccounts();
  const ownerField = document.querySelector("#ownerField");
  const ownerSelect = document.querySelector("#ownerId");
  const restoreButton = document.querySelector("#restoreDefaultsButton");
  const deleteButton = document.querySelector("#deleteButton");
  const mainOnlyFields = document.querySelectorAll("[data-main-only]");

  if (!account) {
    return;
  }

  if (ownerSelect) {
    const options = account.role === "main" && accounts.length
      ? accounts
      : [account];

    ownerSelect.innerHTML = "";
    options.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.role === "main" ? "Main Admin" : item.name;
      ownerSelect.append(option);
    });
    ownerSelect.value = account.id;
  }

  if (ownerField) {
    ownerField.hidden = account.role !== "main";
  }

  if (restoreButton) {
    restoreButton.hidden = account.role !== "main";
  }

  if (deleteButton && account.role !== "main") {
    deleteButton.hidden = true;
  }

  mainOnlyFields.forEach((field) => {
    field.hidden = account.role !== "main";
  });
}

function populateAdminFilters(listings) {
  const account = getAdminAccount();
  const accounts = getAdminAccounts();
  const ownerFilter = document.querySelector("#adminOwnerFilter");
  const areaFilter = document.querySelector("#adminAreaFilter");

  if (ownerFilter) {
    const current = ownerFilter.value;
    const options = account?.role === "main" && accounts.length ? accounts : [account].filter(Boolean);
    ownerFilter.innerHTML = '<option value="all">All agents</option>';
    options.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.role === "main" ? "Main Admin" : item.name;
      ownerFilter.append(option);
    });
    ownerFilter.value = [...ownerFilter.options].some((option) => option.value === current) ? current : "all";
    ownerFilter.disabled = account?.role !== "main";
  }

  if (areaFilter) {
    const current = areaFilter.value;
    areaFilter.innerHTML = '<option value="all">All areas</option>';
    getListingAreas(listings).forEach((area) => {
      const option = document.createElement("option");
      option.value = area;
      option.textContent = area;
      areaFilter.append(option);
    });
    areaFilter.value = [...areaFilter.options].some((option) => option.value === current) ? current : "all";
  }
}

function updateStatusShortcutState() {
  const status = document.querySelector("#isHidden")?.value === "true"
    ? "Hidden"
    : document.querySelector("#status")?.value;

  document.querySelectorAll("[data-status-shortcut]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.statusShortcut === status);
  });
}

function getListingQuality(listing) {
  const checks = [
    { ok: listing.title?.trim().length >= 8, label: "clear title" },
    { ok: getNumericPrice(listing) > 0, label: "numeric price" },
    { ok: listing.location?.includes(","), label: "specific area" },
    { ok: getNumericArea(listing) > 0, label: "sqm area" },
    { ok: getListingDescription(listing).length >= 70, label: "description under 70 chars" },
    { ok: getListingImages(listing).length >= 3, label: "less than 3 photos" }
  ];
  const passed = checks.filter((check) => check.ok).length;

  return {
    percent: Math.round((passed / checks.length) * 100),
    missing: checks.filter((check) => !check.ok).map((check) => check.label)
  };
}

function updateListingQuality() {
  const panel = document.querySelector("#listingQualityPanel");

  if (!panel) {
    return;
  }

  const listing = getPreviewListingSync();
  const quality = getListingQuality(listing);
  const missing = quality.missing.length ? `Missing: ${quality.missing.join(", ")}.` : "Ready to publish.";

  panel.innerHTML = `
    <span>Listing quality</span>
    <strong>${quality.percent}%</strong>
    <small>${missing}</small>
  `;
}

function getPreviewListingSync() {
  const listing = {};

  listingFields.forEach((field) => {
    if (field === "image") {
      return;
    }

    const input = document.querySelector(`#${field}`);
    listing[field] = field === "beds" || field === "baths" ? Number(input?.value) : (input?.value || "").trim();
  });

  listing.id = document.querySelector("#listingId")?.value || "preview-listing";
  listing.isHidden = document.querySelector("#isHidden")?.value === "true";
  listing.referenceCode = getListingReference(listing);
  listing.images = parseStoredImages();
  listing.image = listing.images[0] || "";
  listing.description = composeDescription(getListingDescription(listing), getFormMeta());
  return listing;
}

function getFormMeta() {
  const account = getAdminAccount();
  const meta = {
    featured: document.querySelector("#isFeatured")?.checked || false,
    reviewDate: document.querySelector("#reviewDate")?.value || "",
    imageFocus: document.querySelector("#imageFocus")?.value || "center",
    watermarkPosition: "center"
  };

  if (account?.role === "main") {
    meta.privateAddress = document.querySelector("#privateAddress")?.value.trim() || "";
    meta.privateNotes = document.querySelector("#privateNotes")?.value.trim() || "";
    meta.featuredOrder = document.querySelector("#featuredOrder")?.value || "";
  }

  return meta;
}

function mergeListingMeta(listing, nextMeta = {}) {
  return {
    ...getCleanListingMeta(listing),
    ...nextMeta
  };
}

function getReviewLabel(listing) {
  const reviewDate = getListingMeta(listing).reviewDate;

  if (!reviewDate) {
    return isStaleListing(listing) ? "Needs refresh" : "";
  }

  const today = new Date();
  const target = new Date(`${reviewDate}T00:00:00`);
  const days = Math.ceil((target - today) / (24 * 60 * 60 * 1000));

  if (days < 0) {
    return "Review overdue";
  }

  if (days <= 7) {
    return "Review soon";
  }

  return `Review ${target.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function getListingAgeLabel(listing) {
  const dateValue = listing.updatedAt || listing.createdAt;

  if (!dateValue) {
    return "";
  }

  const days = Math.floor((Date.now() - new Date(dateValue).getTime()) / (24 * 60 * 60 * 1000));

  if (!Number.isFinite(days) || days < 0) {
    return "";
  }

  if (days === 0) {
    return "Updated today";
  }

  if (days === 1) {
    return "Updated yesterday";
  }

  if (days >= 30) {
    return `${Math.floor(days / 30)} mo old`;
  }

  return `${days} days old`;
}

function renderAdminInsights(listings, globalAnalytics = null) {
  const panel = document.querySelector("#adminInsights");

  if (!panel) {
    return;
  }

  const activity = readListingActivity();
  const localTotals = listings.reduce(
    (acc, listing) => {
      const item = activity[listing.id] || {};
      acc.views += item.views || 0;
      acc.leads += item.leads || 0;
      acc.shares += item.shares || 0;
      return acc;
    },
    { views: 0, leads: 0, shares: 0 }
  );
  const totals = globalAnalytics?.totals || localTotals;
  const available = listings.filter((listing) => !getCleanListingMeta(listing).archived && !listing.isHidden && listing.status !== "Sold").length;
  const sold = listings.filter((listing) => !getCleanListingMeta(listing).archived && !listing.isHidden && listing.status === "Sold").length;
  const drafts = listings.filter((listing) => !getCleanListingMeta(listing).archived && listing.isHidden).length;
  const archived = listings.filter((listing) => getCleanListingMeta(listing).archived).length;
  const needsReview = listings.filter((listing) => ["Review overdue", "Needs refresh"].includes(getReviewLabel(listing))).length;
  const featured = listings.filter((listing) => getListingMeta(listing).featured).length;
  const qualityAverage = listings.length
    ? Math.round(listings.reduce((sum, listing) => sum + getListingQuality(listing).percent, 0) / listings.length)
    : 0;

  panel.innerHTML = `
    <article><strong>${listings.length}</strong><span>total</span></article>
    <article><strong>${available}</strong><span>available</span></article>
    <article><strong>${sold}</strong><span>sold</span></article>
    <article><strong>${drafts}</strong><span>drafts</span></article>
    <article><strong>${archived}</strong><span>archived</span></article>
    <article><strong>${featured}</strong><span>featured</span></article>
    <article><strong>${needsReview}</strong><span>needs review</span></article>
    <article><strong>${qualityAverage}%</strong><span>quality avg</span></article>
    <article><strong>${totals.views || 0}</strong><span>${globalAnalytics ? "views total" : "views here"}</span></article>
    <article><strong>${totals.leads || 0}</strong><span>WhatsApp clicks</span></article>
    <article><strong>${totals.shares || 0}</strong><span>shares</span></article>
  `;
}

function renderLeadLog(listings, globalAnalytics = null) {
  const panel = document.querySelector("#leadLogPanel");

  if (!panel) {
    return;
  }

  if (getAdminAccount()?.role !== "main") {
    panel.hidden = true;
    return;
  }

  const recent = Array.isArray(globalAnalytics?.recent)
    ? globalAnalytics.recent.map((event) => ({
      reference: event.referenceCode || event.reference_code || getListingReference(listings.find((listing) => listing.id === (event.listingId || event.listing_id)) || { id: event.listingId || event.listing_id }),
      title: event.listingTitle || event.listing_title || listings.find((listing) => listing.id === (event.listingId || event.listing_id))?.title || "Listing",
      action: (event.eventType || event.event_type) === "leads" ? "WhatsApp click" : event.eventType || event.event_type,
      at: event.createdAt || event.created_at
    }))
    : readLocalLeadLog();

  panel.hidden = false;
  panel.innerHTML = "";

  const title = document.createElement("strong");
  const hint = document.createElement("span");
  const list = document.createElement("div");

  title.textContent = "Lead log";
  hint.textContent = globalAnalytics ? "Recent viewer activity across devices" : "Recent WhatsApp clicks from this browser";
  list.className = "lead-log-list";
  panel.append(title, hint, list);

  if (!recent.length) {
    const empty = document.createElement("small");
    empty.textContent = "No lead clicks yet.";
    list.append(empty);
    return;
  }

  recent.slice(0, 6).forEach((lead) => {
    const item = document.createElement("article");
    const when = lead.at
      ? new Date(lead.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : "";

    item.innerHTML = `
      <b>${escapeHtml(lead.reference || "")}</b>
      <span>${escapeHtml(lead.title || "Listing")}</span>
      <small>${escapeHtml(lead.action || "Activity")}${when ? ` - ${escapeHtml(when)}` : ""}</small>
    `;
    list.append(item);
  });
}

function createActivityTimeline(listing) {
  const account = getAdminAccount();
  const activity = Array.isArray(getCleanListingMeta(listing).activityLog)
    ? getCleanListingMeta(listing).activityLog
    : [];

  if (account?.role !== "main" || !activity.length) {
    return null;
  }

  const line = document.createElement("p");
  line.className = "admin-activity-line";
  line.textContent = activity
    .slice(0, 3)
    .map((item) => {
      const when = item.at
        ? new Date(item.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "";
      return `${item.label}${when ? ` ${when}` : ""}`;
    })
    .join(" - ");

  return line;
}

function createPhotoLocationLinks(listing) {
  const account = getAdminAccount();
  const locations = getPhotoLocations(listing);

  if (account?.role !== "main" || !locations.length) {
    return null;
  }

  const line = document.createElement("p");
  const label = document.createElement("span");

  line.className = "admin-photo-location";
  label.textContent = "Photo GPS: ";
  line.append(label);

  locations.forEach((location, index) => {
    const link = document.createElement("a");
    const separator = document.createTextNode(index < locations.length - 1 ? ", " : "");

    link.href = location.mapUrl || `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = `Map ${index + 1}`;
    line.append(link, separator);
  });

  return line;
}

function prepareLocationAutocomplete() {
  const input = document.querySelector("#location");
  const datalist = document.querySelector("#lebanonAreaList");
  const suggestions = document.querySelector("#locationSuggestions");

  if (!input || !datalist || !suggestions) {
    return;
  }

  const areas = [...datalist.querySelectorAll("option")]
    .map((option) => option.value)
    .filter(Boolean);

  function hideSuggestions() {
    suggestions.hidden = true;
    suggestions.innerHTML = "";
  }

  function renderSuggestions() {
    const query = input.value.trim().toLowerCase();

    suggestions.innerHTML = "";

    if (!query) {
      hideSuggestions();
      return;
    }

    const matches = areas
      .filter((area) => area.toLowerCase().startsWith(query))
      .slice(0, 10);

    if (!matches.length) {
      hideSuggestions();
      return;
    }

    matches.forEach((area) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = area;
      button.addEventListener("mousedown", (event) => {
        event.preventDefault();
        input.value = area;
        hideSuggestions();
      });
      suggestions.append(button);
    });

    suggestions.hidden = false;
  }

  input.addEventListener("input", renderSuggestions);
  input.addEventListener("focus", renderSuggestions);
  input.addEventListener("blur", () => window.setTimeout(hideSuggestions, 120));
}

async function getPreviewListing() {
  const listing = {};

  listingFields.forEach((field) => {
    if (field === "image") {
      return;
    }

    const input = document.querySelector(`#${field}`);
    listing[field] = field === "beds" || field === "baths" ? Number(input.value) : input.value.trim();
  });

  listing.id = document.querySelector("#listingId").value || "preview-listing";
  listing.isHidden = document.querySelector("#isHidden")?.value === "true";
  listing.referenceCode = getListingReference(listing);
  listing.images = parseStoredImages();
  listing.image = listing.images[0] || defaultListings[0].image;
  listing.description = composeDescription(listing.description || "", getFormMeta());
  return listing;
}

async function renderAdmin() {
  const form = document.querySelector("#listingForm");
  const adminList = document.querySelector("#adminList");
  const count = document.querySelector("#listingCount");
  const ownerFilter = document.querySelector("#adminOwnerFilter");
  const statusFilter = document.querySelector("#adminStatusFilter");
  const typeFilter = document.querySelector("#adminTypeFilter");
  const areaFilter = document.querySelector("#adminAreaFilter");
  const searchFilter = document.querySelector("#adminSearchFilter");

  if (!form || !adminList) {
    return;
  }

  let listings = [];
  let adminAnalytics = null;

  function paintAdminList() {
    const account = getAdminAccount();
    adminList.innerHTML = "";
    const query = (searchFilter?.value || "").trim().toLowerCase();
    const filtered = listings.filter((listing) => {
      const searchable = `${getListingReference(listing)} ${listing.title} ${listing.location} ${listing.price} ${listing.type} ${getListingDescription(listing)}`.toLowerCase();
      return (
        (!query || searchable.includes(query)) &&
        (!ownerFilter || ownerFilter.value === "all" || (listing.ownerId || "main") === ownerFilter.value) &&
        (!statusFilter || statusFilter.value === "all" ||
          (statusFilter.value === "Hidden" ? listing.isHidden && !getCleanListingMeta(listing).archived :
            statusFilter.value === "Archived" ? getCleanListingMeta(listing).archived :
              !listing.isHidden && !getCleanListingMeta(listing).archived && listing.status === statusFilter.value)) &&
        (!typeFilter || typeFilter.value === "all" || listing.type === typeFilter.value) &&
        (!areaFilter || areaFilter.value === "all" || getAreaName(listing.location) === areaFilter.value)
      );
    });

    count.textContent = filtered.length;
    renderAdminInsights(listings, adminAnalytics);
    renderLeadLog(listings, adminAnalytics);

    filtered.forEach((listing) => {
      const listingMeta = getListingMeta(listing);
      const reviewLabel = getReviewLabel(listing);
      const ageLabel = getListingAgeLabel(listing);
      const priceChange = getPriceChange(listing);
      const soldDateLabel = getSoldDateLabel(listing);
      const listingQuality = getListingQuality(listing);
      const item = document.createElement("article");
      const image = document.createElement("img");
      const details = document.createElement("div");
      const title = document.createElement("h3");
      const meta = document.createElement("p");
      const badges = document.createElement("div");
      const actions = document.createElement("div");
      const editButton = document.createElement("button");
      const duplicateButton = document.createElement("button");
      const copyLinkButton = document.createElement("button");
      const sheetButton = document.createElement("button");
      const leadLink = document.createElement("a");
      const statusActions = document.createElement("div");
      const photoLocationLinks = createPhotoLocationLinks(listing);
      const activityTimeline = createActivityTimeline(listing);
      const privateLine = document.createElement("p");

      item.className = "admin-item";
      actions.className = "admin-item-actions";
      statusActions.className = "admin-status-actions";
      editButton.className = "small-button";
      editButton.type = "button";
      editButton.dataset.edit = listing.id;
      editButton.textContent = "Edit";
      duplicateButton.className = "small-button";
      duplicateButton.type = "button";
      duplicateButton.dataset.duplicate = listing.id;
      duplicateButton.textContent = "Duplicate";
      copyLinkButton.className = "small-button";
      copyLinkButton.type = "button";
      copyLinkButton.dataset.copyLink = listing.id;
      copyLinkButton.textContent = "Copy Link";
      sheetButton.className = "small-button";
      sheetButton.type = "button";
      sheetButton.dataset.sheet = listing.id;
      sheetButton.textContent = "Sheet";
      leadLink.className = "small-button";
      leadLink.href = createWhatsAppLink(listing);
      leadLink.textContent = "Lead";
      const statusOptions = account?.role === "main"
        ? ["For Sale", "For Rent", "Sold", "Hidden", "Archived"]
        : ["For Sale", "For Rent", "Sold", "Hidden"];

      statusOptions.forEach((status) => {
        const button = document.createElement("button");
        button.className = "small-button";
        button.type = "button";
        button.dataset.statusUpdate = status;
        button.dataset.id = listing.id;
        button.textContent = status === "Hidden" ? "Draft" : status.replace("For ", "");
        button.classList.toggle("is-active", status === getListingVisibilityLabel(listing));
        statusActions.append(button);
      });
      if (listing.isHidden || listingMeta.archived) {
        item.classList.add("is-hidden-listing");
      }

      image.src = getPrimaryListingImage(listing);
      image.alt = `${listing.title} preview`;
      applyListingImageFocus(image, listing);
      title.textContent = listing.title;
      meta.textContent = `${getListingReference(listing)} - ${getListingVisibilityLabel(listing)} - ${listing.type} - ${listing.price}${
        account?.role === "main" ? ` - ${listing.ownerName || "Main Admin"}` : ""
      }`;
      badges.className = "admin-badges";
      if (listingMeta.featured) {
        badges.append(createAdminBadge("Featured"));
      }
      if (reviewLabel) {
        badges.append(createAdminBadge(reviewLabel, ["Review overdue", "Needs refresh"].includes(reviewLabel) ? "urgent" : ""));
      }
      if (ageLabel) {
        badges.append(createAdminBadge(ageLabel));
      }
      if (soldDateLabel) {
        badges.append(createAdminBadge(soldDateLabel, "success"));
      }
      if (priceChange) {
        badges.append(createAdminBadge(priceChange.label, priceChange.tone === "reduced" ? "success" : ""));
      }
      if (listingQuality.percent < 70) {
        badges.append(createAdminBadge(`Quality ${listingQuality.percent}%`, "urgent"));
      }

      details.append(title, meta);
      if (badges.childElementCount) {
        details.append(badges);
      }
      if (account?.role === "main" && (listingMeta.privateAddress || listingMeta.privateNotes)) {
        privateLine.className = "admin-private-line";
        privateLine.textContent = [
          listingMeta.privateAddress ? "Private address saved" : "",
          listingMeta.privateNotes ? "Private notes saved" : ""
        ].filter(Boolean).join(" - ");
        details.append(privateLine);
      }
      if (activityTimeline) {
        details.append(activityTimeline);
      }
      if (photoLocationLinks) {
        details.append(photoLocationLinks);
      }
      actions.append(editButton, duplicateButton, copyLinkButton, sheetButton, leadLink, statusActions);
      item.append(image, details, actions);
      adminList.append(item);
    });
  }

  async function refreshListings() {
    listings = await loadListings({ admin: true });
    adminAnalytics = await loadGlobalListingAnalytics();
    configureAdminControls();
    populateAdminFilters(listings);
    paintAdminList();
  }

  const canManage = await prepareAdminSession(refreshListings);
  if (canManage) {
    await refreshListings();
  }

  prepareLocationAutocomplete();

  document.querySelectorAll("[data-status-shortcut]").forEach((button) => {
    button.addEventListener("click", () => {
      const value = button.dataset.statusShortcut;
      document.querySelector("#isHidden").value = value === "Hidden" ? "true" : "false";

      if (value !== "Hidden") {
        document.querySelector("#status").value = value;
      }

      updateStatusShortcutState();
      updateListingQuality();
    });
  });
  document.querySelector("#status").addEventListener("input", () => {
    document.querySelector("#isHidden").value = "false";
    updateStatusShortcutState();
    updateListingQuality();
  });
  updateStatusShortcutState();
  updateListingQuality();

  form.addEventListener("input", updateListingQuality);

  [ownerFilter, statusFilter, typeFilter, areaFilter, searchFilter].forEach((control) => {
    control?.addEventListener("input", paintAdminList);
  });

  document.querySelector("#previewListingButton").addEventListener("click", async () => {
    const panel = document.querySelector("#listingPreviewPanel");

    try {
      const listing = await getPreviewListing();
      const image = document.createElement("img");
      const details = document.createElement("div");
      const meta = document.createElement("small");
      const title = document.createElement("strong");
      const location = document.createElement("span");
      const price = document.createElement("b");
      const area = document.createElement("em");

      image.src = getPrimaryListingImage(listing);
      image.alt = `${listing.title || "Listing"} preview`;
      applyListingImageFocus(image, listing);
      meta.textContent = `${getListingReference(listing)} - ${listing.isHidden ? "Draft" : listing.status || "Draft"}`;
      title.textContent = listing.title || "Untitled listing";
      location.textContent = listing.location || "No location yet";
      price.textContent = listing.price || "No price yet";
      area.textContent = `${listing.area || "No area yet"} - ${formatPricePerSqm(listing)}`;
      details.append(meta, title, location, price, area);
      panel.hidden = false;
      panel.replaceChildren(image, details);
    } catch (error) {
      panel.hidden = false;
      panel.textContent = error.message || "Add listing details to preview.";
    }
  });

  async function previewSelectedPhotos() {
    const selected = [
      ...(document.querySelector("#imageFiles")?.files || []),
      ...(document.querySelector("#cameraFile")?.files || [])
    ].slice(0, MAX_LISTING_PHOTOS);

    if (!selected.length) {
      updatePhotoPreview();
      return;
    }

    try {
      const { accepted, rejected } = await getValidSelectedPhotos(selected);
      const previews = accepted.map((item) => item.dataUrl);
      const acceptedMessage = `${accepted.length} ${accepted.length === 1 ? "photo" : "photos"} accepted from phone. Save listing to apply.`;
      const rejectedMessage = formatRejectedPhotoMessage(rejected);
      updatePhotoPreview(previews, [acceptedMessage, rejectedMessage].filter(Boolean).join(" "));
      updateListingQuality();
    } catch (error) {
      updatePhotoPreview([], error.message || "Could not prepare the selected photos.");
      updateListingQuality();
    }
  }

  document.querySelector("#imageFiles").addEventListener("change", previewSelectedPhotos);
  document.querySelector("#cameraFile").addEventListener("change", previewSelectedPhotos);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const saveButton = form.querySelector("[type='submit']");
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
      const currentId = document.querySelector("#listingId").value;
      const existingListing = currentId ? listings.find((item) => item.id === currentId) : null;
      const listing = await getFormListing(existingListing);
      const payload = await saveListingToStore(listing);
      const savedListing = payload?.listing || listing;
      const existingIndex = listings.findIndex((item) => item.id === savedListing.id);

      if (existingIndex >= 0) {
        listings[existingIndex] = savedListing;
      } else {
        listings = [savedListing, ...listings];
      }

      writeListings(listings);
      resetForm();
      populateAdminFilters(listings);
      paintAdminList();
    } catch (error) {
      alert(error.message || "Could not save this listing. Try fewer or smaller photos.");
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Save Listing";
    }
  });

  adminList.addEventListener("click", async (event) => {
    const statusButton = event.target.closest("[data-status-update]");

    if (statusButton) {
      const listing = listings.find((item) => item.id === statusButton.dataset.id);

      if (!listing) {
        return;
      }

      statusButton.disabled = true;

      try {
        const status = statusButton.dataset.statusUpdate;
        const statusMeta = mergeListingMeta(listing);

        if (status === "Sold" && listing.status !== "Sold") {
          statusMeta.soldAt = new Date().toISOString();
          Object.assign(statusMeta, addActivity(statusMeta, "Marked sold"));
        } else if (status !== "Sold") {
          delete statusMeta.soldAt;
        }

        if (status === "Archived") {
          statusMeta.archived = true;
          statusMeta.archivedAt = new Date().toISOString();
          Object.assign(statusMeta, addActivity(statusMeta, "Archived"));
        } else if (status !== "Hidden") {
          statusMeta.archived = false;
          delete statusMeta.archivedAt;
        }

        const updatedListing = {
          ...listing,
          isHidden: status === "Hidden" || status === "Archived",
          status: ["Hidden", "Archived"].includes(status) ? listing.status || "For Sale" : status,
          description: composeDescription(getListingDescription(listing), statusMeta)
        };
        const payload = await saveListingToStore(updatedListing);
        const savedListing = payload?.listing || updatedListing;
        listings = listings.map((item) => item.id === savedListing.id ? savedListing : item);
        writeListings(listings);
        populateAdminFilters(listings);
        paintAdminList();
      } catch (error) {
        alert(error.message || "Could not update this listing status.");
        statusButton.disabled = false;
      }

      return;
    }

    const editButton = event.target.closest("[data-edit]");
    const duplicateButton = event.target.closest("[data-duplicate]");
    const copyLinkButton = event.target.closest("[data-copy-link]");
    const sheetButton = event.target.closest("[data-sheet]");

    if (duplicateButton) {
      const listing = listings.find((item) => item.id === duplicateButton.dataset.duplicate);
      if (listing) {
        fillForm({
          ...listing,
          id: "",
          title: `Copy of ${listing.title}`,
          referenceCode: "",
          isHidden: true,
          status: listing.status === "Sold" ? "For Sale" : listing.status,
          description: composeDescription(getListingDescription(listing), {
            ...getCleanListingMeta(listing),
            soldAt: "",
            archived: false,
            archivedAt: "",
            priceHistory: [],
            activityLog: []
          })
        });
        document.querySelector("#formTitle").textContent = "Duplicate Listing";
        document.querySelector("#deleteButton").hidden = true;
        updateListingQuality();
      }
      return;
    }

    if (copyLinkButton) {
      const listing = listings.find((item) => item.id === copyLinkButton.dataset.copyLink);
      if (listing && navigator.clipboard) {
        await navigator.clipboard.writeText(createListingUrl(listing));
        copyLinkButton.textContent = "Copied";
        window.setTimeout(() => {
          copyLinkButton.textContent = "Copy Link";
        }, 1400);
      }
      return;
    }

    if (sheetButton) {
      const listing = listings.find((item) => item.id === sheetButton.dataset.sheet);
      if (listing) {
        openListingSheet(listing);
      }
      return;
    }

    if (editButton) {
      const listing = listings.find((item) => item.id === editButton.dataset.edit);
      if (listing) {
        fillForm(listing);
        updateListingQuality();
      }
    }
  });

  document.querySelector("#deleteButton").addEventListener("click", async () => {
    const id = document.querySelector("#listingId").value;
    if (!id) {
      return;
    }

    try {
      await deleteListingFromStore(id);
      listings = listings.filter((listing) => listing.id !== id);
      writeListings(listings);
      resetForm();
      populateAdminFilters(listings);
      paintAdminList();
    } catch (error) {
      alert(error.message || "Could not delete this listing online.");
    }
  });

  document.querySelector("#resetFormButton").addEventListener("click", resetForm);
  document.querySelector("#restoreDefaultsButton").addEventListener("click", async () => {
    listings = await restoreDefaultListingsInStore();
    writeListings(listings);
    resetForm();
    populateAdminFilters(listings);
    paintAdminList();
  });
}

function createAdminBadge(label, tone = "") {
  const badge = document.createElement("span");
  badge.className = tone ? `is-${tone}` : "";
  badge.textContent = label;
  return badge;
}

document.querySelector("#year")?.append(new Date().getFullYear());
prepareAnalytics();
prepareOpeningAnimation();
renderViewer();
renderAdmin();
prepareRevealAnimations();
prepareDecisionTools();
prepareConversionTracking();
prepareLeadPopup();
prepareUtilityControls();

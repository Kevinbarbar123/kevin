const SUPABASE_URL = "https://nnvndtabieouujzyywoe.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_jmVPRaIrCnNni4i9RiUPpQ_Tigf8xsu";
const MAIN_PUBLIC_USER = process.env.KP_MAIN_PUBLIC_USER || "";
const MAIN_PUBLIC_PASSWORD = process.env.KP_MAIN_PUBLIC_PASSWORD || "";
const MAIN_DB_USER = process.env.KP_MAIN_DB_USER || "";
const MAIN_DB_PASSWORD = process.env.KP_MAIN_DB_PASSWORD || "";
let ACCOUNT_ALIASES = {};

try {
  ACCOUNT_ALIASES = JSON.parse(process.env.KP_ACCOUNT_ALIASES_JSON || "{}");
} catch {
  ACCOUNT_ALIASES = {};
}

function send(response, status, payload) {
  response.statusCode = status;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("cache-control", "no-store");
  response.setHeader("cross-origin-resource-policy", "same-origin");
  response.setHeader("permissions-policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader("referrer-policy", "no-referrer");
  response.setHeader("x-content-type-options", "nosniff");
  response.setHeader("x-frame-options", "DENY");
  response.end(JSON.stringify(payload));
}

function mapCredentials(request) {
  const username = String(request.headers["x-admin-user"] || "").trim().toLowerCase();
  const password = String(request.headers["x-admin-password"] || "");

  if (username === MAIN_PUBLIC_USER && password === MAIN_PUBLIC_PASSWORD) {
    return {
      username: MAIN_DB_USER,
      password: MAIN_DB_PASSWORD,
      publicUsername: MAIN_PUBLIC_USER
    };
  }

  const alias = Object.values(ACCOUNT_ALIASES).find((account) => (
    username === account.publicUsername && password === account.publicPassword
  ));

  if (alias) {
    return {
      username: alias.dbUsername,
      password: alias.dbPassword,
      publicUsername: alias.publicUsername
    };
  }

  return { username, password, publicUsername: username };
}

function publicAccount(account) {
  if (!account) {
    return account;
  }

  if (account.id === "main") {
    return { ...account, username: MAIN_PUBLIC_USER, name: "Kevin Barbar" };
  }

  const alias = ACCOUNT_ALIASES[account.id];

  if (alias) {
    return { ...account, username: alias.publicUsername, name: alias.publicName };
  }

  return account;
}

function publicAuthPayload(payload) {
  return {
    ...payload,
    account: publicAccount(payload.account),
    accounts: Array.isArray(payload.accounts) ? payload.accounts.map(publicAccount) : []
  };
}

async function readBody(request, limit = 1_000_000) {
  const chunks = [];
  let length = 0;

  for await (const chunk of request) {
    length += chunk.length;
    if (length > limit) throw new Error("Request body is too large.");
    chunks.push(chunk);
  }

  if (!chunks.length) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

async function rpc(name, body) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000)
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(payload?.message || "Could not reach the online listings service.");
  }

  return payload;
}

module.exports = async function handler(request, response) {
  try {
    const credentials = mapCredentials(request);

    if (request.method === "GET") {
      const isAdmin = request.url.includes("admin=1");
      const listings = await rpc("kp_get_listings", {
        p_username: isAdmin ? credentials.username : null,
        p_password: isAdmin ? credentials.password : null
      });
      send(response, 200, { listings });
      return;
    }

    if (request.method === "POST") {
      const body = await readBody(request);

      if (body.action === "verify") {
        const payload = await rpc("kp_verify_admin", {
          p_username: credentials.username,
          p_password: credentials.password
        });
        send(response, 200, publicAuthPayload(payload));
        return;
      }

      if (body.action === "restore") {
        const listings = await rpc("kp_restore_defaults", {
          p_username: credentials.username,
          p_password: credentials.password
        });
        send(response, 200, { listings });
        return;
      }

      if (body.listing) {
        const payload = await rpc("kp_save_listing", {
          p_username: credentials.username,
          p_password: credentials.password,
          p_listing: body.listing
        });
        send(response, 200, payload);
        return;
      }
    }

    if (request.method === "DELETE") {
      const url = new URL(request.url, "https://kpropertieslebanon.com");
      await rpc("kp_delete_listing", {
        p_username: credentials.username,
        p_password: credentials.password,
        p_id: url.searchParams.get("id")
      });
      send(response, 200, { ok: true });
      return;
    }

    send(response, 405, { error: "Method not allowed." });
  } catch (error) {
    send(response, 400, { error: error.message || "Could not reach the online listings service." });
  }
};

module.exports.shared = {
  mapCredentials,
  publicAuthPayload,
  readBody,
  rpc,
  send
};

const ECOMMERCE_EVENTS = new Set([
  "view_item_list",
  "select_item",
  "view_item",
  "add_to_cart",
  "remove_from_cart",
  "view_cart",
  "begin_checkout",
  "add_shipping_info",
  "add_payment_info",
  "purchase"
]);

function unwrapPayload(raw) {
  if (!raw || typeof raw !== "object") return raw;

  if (Array.isArray(raw) && raw[0] === "event" && typeof raw[1] === "string") {
    return {
      "0": raw[0],
      "1": raw[1],
      "2": raw[2] || {}
    };
  }

  if (!Array.isArray(raw) && raw.data && typeof raw.data === "object" && !raw.event) {
    return raw.data;
  }

  return raw;
}

function extractEventInfo(rawInput) {
  const raw = unwrapPayload(rawInput);

  if (!raw || typeof raw !== "object") {
    return { eventName: null, ecommerce: null, format: "raw", cleanPayload: raw };
  }

  if (typeof raw.event === "string" && raw.event.trim() !== "") {
    return {
      eventName: raw.event,
      ecommerce: raw.ecommerce && typeof raw.ecommerce === "object" ? raw.ecommerce : null,
      format: "dataLayer",
      cleanPayload: raw
    };
  }

  if (raw["0"] === "event" && typeof raw["1"] === "string") {
    const p = raw["2"] && typeof raw["2"] === "object" ? raw["2"] : {};
    const items = Array.isArray(p.items)
      ? p.items.map((it) => ({
          ...it,
          item_id: (it && (it.item_id || it.id || it.sku)) || null,
          item_name: (it && (it.item_name || it.name)) || null
        }))
      : [];

    const rawVal =
      p.value !== undefined && p.value !== null ? p.value : p.ecom_totalvalue;
    const numericVal =
      typeof rawVal === "number"
        ? rawVal
        : typeof rawVal === "string" && rawVal.trim() !== "" && !Number.isNaN(Number(rawVal))
        ? Number(rawVal)
        : rawVal;

    return {
      eventName: raw["1"],
      ecommerce: {
        ...p,
        currency: p.currency,
        value: numericVal,
        items
      },
      format: "gtag",
      cleanPayload: raw
    };
  }

  return { eventName: null, ecommerce: null, format: "raw", cleanPayload: raw };
}

function validateEvent(rawInput, seenTxIds) {
  const info = extractEventInfo(rawInput);

  if (!info.eventName || !ECOMMERCE_EVENTS.has(info.eventName)) {
    return { isEcom: false, errors: [], info };
  }

  const errors = [];
  const ecom = info.ecommerce;

  if (!ecom) {
    errors.push("Objeto de e-commerce ausente.");
    return { isEcom: true, errors, info };
  }

  if (!ecom.currency || typeof ecom.currency !== "string") {
    errors.push("`currency` ausente ou inválido.");
  }

  if (typeof ecom.value !== "number" || Number.isNaN(ecom.value)) {
    errors.push("`value` ausente ou não é número.");
  }

  if (!Array.isArray(ecom.items) || ecom.items.length === 0) {
    errors.push("`items` ausente ou vazio.");
  } else {
    ecom.items.forEach((item, i) => {
      if (!item || (!item.item_id && !item.item_name)) {
        errors.push(`Item [${i}] sem \`item_id\`/\`id\` nem \`item_name\`/\`name\`.`);
      }
    });
  }

  if (info.eventName === "purchase") {
    if (!ecom.transaction_id) {
      errors.push("CRÍTICO: `transaction_id` ausente.");
    } else if (seenTxIds.has(String(ecom.transaction_id))) {
      errors.push(`DUPLICADO: \`transaction_id\` "${ecom.transaction_id}".`);
    } else {
      seenTxIds.add(String(ecom.transaction_id));
    }
  }

  return { isEcom: true, errors, info };
}

function getCurrentOrigin(callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    let origin = "default";
    if (tab && tab.url) {
      try {
        origin = new URL(tab.url).origin;
      } catch (_) {
        origin = tab.url;
      }
    }
    callback(origin);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const utmEl = document.getElementById("utm-status");
  const listEl = document.getElementById("events-list");
  const clearBtn = document.getElementById("clear-btn");

  function render() {
    getCurrentOrigin((origin) => {
      chrome.storage.local.get({ eventsByOrigin: {}, utmsByOrigin: {} }, (res) => {
        const events = Array.isArray(res.eventsByOrigin?.[origin])
          ? res.eventsByOrigin[origin]
          : [];
        const utm = res.utmsByOrigin?.[origin] || null;

        if (utmEl) {
          if (utm && utm.params) {
            utmEl.innerHTML = `<div class="card success"><strong>UTMs Ativas (${utm.capturedAt || ""}):</strong><pre>${JSON.stringify(utm.params, null, 2)}</pre></div>`;
          } else {
            utmEl.innerHTML = `<div class="card warning">Nenhuma UTM detectada neste site.</div>`;
          }
        }

        if (!listEl) return;
        listEl.innerHTML = "";

        if (events.length === 0) {
          listEl.innerHTML = `<div class="card warning">Aguardando eventos neste site...</div>`;
          return;
        }

        const seenTx = new Set();
        const processed = events.map((item) => {
          const rawPayload = item && item.payload ? item.payload : item;
          const timestamp = (item && item.timestamp) || "";
          const check = validateEvent(rawPayload, seenTx);
          const payload = (check.info && check.info.cleanPayload) || unwrapPayload(rawPayload);
          return { payload, timestamp, ...check };
        });

        processed
          .slice()
          .reverse()
          .forEach((ev) => {
            const name =
              (ev.info && ev.info.eventName) ||
              (ev.payload && ev.payload.event) ||
              (ev.payload && ev.payload["0"] === "event" && ev.payload["1"]) ||
              "(gtm.js / objeto sem event)";

            const fmt = (ev.info && ev.info.format) || "raw";
            const hasErr = ev.errors.length > 0;
            const cls = hasErr ? "error" : ev.isEcom ? "success" : "neutral";

            const div = document.createElement("div");
            div.className = `event-item ${cls}`;
            div.innerHTML = `
              <div class="event-header">
                <span class="event-name">${name} <small style="opacity:0.65">[${fmt}]</small></span>
                <span class="event-time">${ev.timestamp}</span>
              </div>
              ${
                hasErr
                  ? `<ul class="error-list">${ev.errors.map((e) => `<li>${e}</li>`).join("")}</ul>`
                  : ev.isEcom
                  ? `<div class="ok-badge">Schema GA4 valido</div>`
                  : ""
              }
              <details>
                <summary>Ver JSON</summary>
                <pre>${JSON.stringify(ev.payload, null, 2)}</pre>
              </details>
            `;
            listEl.appendChild(div);
          });
      });
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      getCurrentOrigin((origin) => {
        chrome.storage.local.get({ eventsByOrigin: {}, utmsByOrigin: {} }, (res) => {
          const eventsByOrigin = res.eventsByOrigin || {};
          const utmsByOrigin = res.utmsByOrigin || {};
          delete eventsByOrigin[origin];
          delete utmsByOrigin[origin];
          chrome.storage.local.set({ eventsByOrigin, utmsByOrigin }, render);
        });
      });
    });
  }

  render();
});
(() => {
  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("inject.js");
  script.onload = function () {
    this.remove();
  };
  (document.head || document.documentElement).appendChild(script);

  const origin = window.location.origin || "default";

  const UTM_KEYS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "gclid",
    "fbclid",
    "ttclid",
    "msclkid"
  ];

  const foundUtms = {};
  const params = new URLSearchParams(window.location.search);
  UTM_KEYS.forEach((key) => {
    const val = params.get(key);
    if (val) foundUtms[key] = val;
  });

  if (Object.keys(foundUtms).length > 0) {
    chrome.storage.local.get({ utmsByOrigin: {} }, (res) => {
      const utmsByOrigin = res.utmsByOrigin || {};
      utmsByOrigin[origin] = {
        params: foundUtms,
        url: window.location.href,
        capturedAt: new Date().toLocaleString("pt-BR")
      };
      chrome.storage.local.set({ utmsByOrigin });
    });
  }

  window.addEventListener("message", (event) => {
    if (
      event.source !== window ||
      !event.data ||
      event.data.source !== "GA4_DATALAYER_AUDITOR"
    ) {
      return;
    }

    const raw = event.data.data || event.data.payload;
    if (!raw) return;

    // Se vier embrulhado em { data: { event, ecommerce }, source, type, url }, desembrulha
    const payload =
      raw && typeof raw === "object" && raw.data && typeof raw.data === "object" && !raw.event
        ? raw.data
        : raw;

    const entry = {
      payload,
      url: event.data.url || window.location.href,
      timestamp: event.data.timestamp || new Date().toLocaleTimeString("pt-BR")
    };

    chrome.storage.local.get({ eventsByOrigin: {} }, (res) => {
      const eventsByOrigin = res.eventsByOrigin || {};
      const list = Array.isArray(eventsByOrigin[origin]) ? eventsByOrigin[origin] : [];
      list.push(entry);
      eventsByOrigin[origin] = list.slice(-200);
      chrome.storage.local.set({ eventsByOrigin });
    });
  });
})();
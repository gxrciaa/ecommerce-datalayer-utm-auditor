(function () {
  function safeClone(obj) {
    if (
      obj &&
      typeof obj === "object" &&
      typeof obj.callee === "function" &&
      typeof obj.length === "number"
    ) {
      obj = Array.from(obj);
    }

    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (_) {
      const out = {};
      if (obj && typeof obj === "object") {
        Object.keys(obj).forEach((k) => {
          try {
            const v = obj[k];
            if (typeof v !== "function") {
              out[k] = typeof v === "object" && v !== null ? String(v) : v;
            }
          } catch (_) {}
        });
      }
      return out;
    }
  }

  function emit(payload) {
    try {
      window.postMessage(
        {
          source: "GA4_DATALAYER_AUDITOR",
          type: "DATALAYER_EVENT",
          data: safeClone(payload),
          url: window.location.href,
          timestamp: new Date().toLocaleTimeString("pt-BR")
        },
        "*"
      );
    } catch (_) {}
  }

  function hook() {
    try {
      window.dataLayer = window.dataLayer || [];
      const dl = window.dataLayer;

      if (typeof dl.push === "function" && !dl.push.__auditorHooked) {
        const orig = dl.push;
        const wrapped = function (...args) {
          for (let i = 0; i < args.length; i++) {
            emit(args[i]);
          }
          return orig.apply(this, args);
        };
        wrapped.__auditorHooked = true;

        try {
          dl.push = wrapped;
        } catch (_) {
          Object.defineProperty(dl, "push", {
            value: wrapped,
            configurable: true,
            writable: true
          });
        }
      }
    } catch (_) {}
  }

  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.forEach((item) => emit(item));
  }

  hook();

  const timer = setInterval(hook, 250);
  setTimeout(() => clearInterval(timer), 30000);

  window.addEventListener("popstate", hook);
  document.addEventListener("click", hook, { capture: true });
})();
(() => {
  const status = document.getElementById("pwa-status");
  const installButton = document.getElementById("pwa-install-button");
  let deferredInstallPrompt = null;
  const setStatus = (message, state) => {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state || "info";
  };

  if (window.isSecureContext && "serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
        setStatus("App shell ready", "ready");
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setStatus("Update ready — reload when convenient", "update");
            }
          });
        });
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (event.data && event.data.type === "NAIXBOX_SW_READY") setStatus("App shell ready · " + event.data.version, "ready");
        });
      } catch (error) {
        console.warn("NAIXBOX offline shell registration failed:", error);
        setStatus("Offline setup unavailable", "error");
      }
    });
  } else {
    setStatus("Installable hosting required for offline mode", "info");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installButton) installButton.hidden = false;
  });
  if (installButton) {
    installButton.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installButton.hidden = true;
    });
  }
  window.addEventListener("appinstalled", () => {
    if (installButton) installButton.hidden = true;
    setStatus("NAIXBOX installed", "ready");
  });
})();

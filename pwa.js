(() => {
  const status = document.getElementById("pwa-status");
  const installButton = document.getElementById("pwa-install-button");
  const updateButton = document.getElementById("pwa-update-button");
  let deferredInstallPrompt = null;
  const setStatus = (message, state) => {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state || "info";
  };


  const refreshToLatest = async () => {
    if (!updateButton) return;
    updateButton.disabled = true;
    updateButton.textContent = "CHECKING…";
    setStatus("Checking for NAIXBOX updates…", "info");

    if (!("serviceWorker" in navigator)) {
      setStatus("Refreshing NAIXBOX…", "info");
      window.location.reload();
      return;
    }

    try {
      const registration = await navigator.serviceWorker.getRegistration("./") ||
        await navigator.serviceWorker.register("./sw.js", { scope: "./" });

      let reloadStarted = false;
      const reloadOnce = () => {
        if (reloadStarted) return;
        reloadStarted = true;
        setStatus("Loading the latest NAIXBOX…", "ready");
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", reloadOnce, { once: true });

      await registration.update();

      if (registration.waiting) {
        registration.waiting.postMessage({ type: "NAIXBOX_SKIP_WAITING" });
        window.setTimeout(reloadOnce, 1200);
        return;
      }

      if (registration.installing) {
        const worker = registration.installing;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" || worker.state === "activated") {
            if (registration.waiting) {
              registration.waiting.postMessage({ type: "NAIXBOX_SKIP_WAITING" });
            }
            window.setTimeout(reloadOnce, 700);
          }
        });
        return;
      }

      // The current service worker is already the newest one available.
      window.setTimeout(reloadOnce, 250);
    } catch (error) {
      console.warn("NAIXBOX update check failed:", error);
      setStatus("Update check failed — check your connection and try again", "error");
      updateButton.disabled = false;
      updateButton.textContent = "↻ TRY AGAIN";
    }
  };

  if (updateButton) updateButton.addEventListener("click", refreshToLatest);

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

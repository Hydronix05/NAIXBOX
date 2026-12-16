(() => {
  const status = document.getElementById("pwa-status");
  const installButton = document.getElementById("pwa-install-button");
  const updateButton = document.getElementById("pwa-update-button");
  let deferredInstallPrompt = null;

  const setStatus = (message, state = "info") => {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
  };

  const getWorkerStatus = (worker) => new Promise((resolve, reject) => {
    if (!worker || typeof MessageChannel === "undefined") {
      reject(new Error("No active service worker could be contacted."));
      return;
    }

    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("The service worker did not respond."));
    }, 5000);

    channel.port1.onmessage = (event) => {
      window.clearTimeout(timeout);
      channel.port1.close();
      if (event.data && event.data.type === "NAIXBOX_STATUS") resolve(event.data);
      else reject(new Error("Invalid service worker status response."));
    };

    worker.postMessage({ type: "NAIXBOX_GET_STATUS" }, [channel.port2]);
  });

  const showShellStatus = async (registration) => {
    const worker = registration.active;
    if (!worker) {
      setStatus("Offline shell not ready — no active service worker", "error");
      return;
    }

    try {
      const report = await getWorkerStatus(worker);
      if (report.shellReady) {
        setStatus("Offline app shell ready · " + report.version + " · " +
          report.cachedFiles + "/" + report.totalFiles + " files", "ready");
      } else {
        const missing = report.missing.slice(0, 3).join(", ");
        setStatus("Offline shell incomplete · " + report.cachedFiles + "/" +
          report.totalFiles + " files · Missing: " + missing, "error");
      }
    } catch (error) {
      console.warn("NAIXBOX app-shell status check failed:", error);
      setStatus("Could not verify offline app shell", "error");
    }
  };

  const refreshToLatest = async () => {
    if (!updateButton) return;
    updateButton.disabled = true;
    updateButton.textContent = "CHECKING…";
    setStatus("Checking for NAIXBOX updates…", "info");

    if (!("serviceWorker" in navigator)) {
      setStatus("Service workers are unavailable in this browser", "error");
      updateButton.disabled = false;
      updateButton.textContent = "↻ TRY AGAIN";
      return;
    }

    try {
      const registration = await navigator.serviceWorker.getRegistration("./") ||
        await navigator.serviceWorker.register("./sw.js", { scope: "./" });

      let reloadStarted = false;
      const reloadOnce = () => {
        if (reloadStarted) return;
        reloadStarted = true;
        setStatus("Loading the latest NAIXBOX…", "info");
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
          } else if (worker.state === "redundant") {
            setStatus("Update installation failed — check your connection", "error");
            updateButton.disabled = false;
            updateButton.textContent = "↻ TRY AGAIN";
          }
        });
        return;
      }

      await showShellStatus(registration);
      updateButton.disabled = false;
      updateButton.textContent = "↻ CHECK FOR UPDATES";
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
        await navigator.serviceWorker.ready;
        await showShellStatus(registration);

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setStatus("Update installed — reload to use it", "update");
            } else if (worker.state === "redundant") {
              setStatus("Update installation failed", "error");
            }
          });
        });

        navigator.serviceWorker.addEventListener("controllerchange", () => {
          const current = navigator.serviceWorker.controller;
          if (current) showShellStatus(registration);
        });
      } catch (error) {
        console.warn("NAIXBOX offline shell registration failed:", error);
        setStatus("Offline setup unavailable — " + (error.message || "registration failed"), "error");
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
    setStatus("Naixbox installed", "ready");
  });
})();
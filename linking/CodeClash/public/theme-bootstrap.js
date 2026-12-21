(() => {
  const key = "codeclash-theme";
  let preference = "dark";
  try {
    const saved = localStorage.getItem(key);
    if (saved === "light" || saved === "dark" || saved === "system") preference = saved;
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }

  const media = window.matchMedia?.("(prefers-color-scheme: light)");
  const resolved = preference === "system" ? (media?.matches ? "light" : "dark") : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;

  if (preference === "system" && media) {
    media.addEventListener("change", (event) => {
      if (document.documentElement.dataset.themePreference === "system") {
        document.documentElement.dataset.theme = event.matches ? "light" : "dark";
      }
    });
  }
})();

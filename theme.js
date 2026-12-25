document.documentElement.dataset.theme = "forest";
try {
  const preferred = localStorage.getItem("keyform.theme");
  if (["forest", "ocean", "dusk", "paper"].includes(preferred)) {
    document.documentElement.dataset.theme = preferred;
  }
} catch {}

document.addEventListener("DOMContentLoaded", () => {
  const picker = document.getElementById("theme");
  if (!picker) return;
  picker.value = document.documentElement.dataset.theme;
  picker.addEventListener("change", () => {
    document.documentElement.dataset.theme = picker.value;
    try { localStorage.setItem("keyform.theme", picker.value); } catch {}
  });
});

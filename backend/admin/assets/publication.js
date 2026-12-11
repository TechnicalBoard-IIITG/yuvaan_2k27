import { api } from "./api.js";

export function startPublicationControls() {
  const path = "/admin/dashboard/publication";
  const label = document.getElementById("publicationStatus");
  const publish = document.getElementById("publish");
  const rollback = document.getElementById("rollback");
  let timer;
  let generation = 0;
  async function update(action) {
    const current = ++generation;
    clearTimeout(timer);
    if (action) publish.disabled = rollback.disabled = true;
    try {
      const state = action
        ? await api(path + "/" + action, "POST", {})
        : await api(path);
      if (current !== generation) return;
      const phase = { idle: "Ready", building: "Building", failed: "Publication failed", published: "Published" }[state.phase];
      const active = state.active === null ? "No recorded public revision" : "Public revision " + state.active;
      label.textContent = [phase, active, state.pending ? "Revision " + state.saved + " awaiting publication" : "All changes published"].join(" · ");
      publish.disabled = state.busy || !state.pending;
      rollback.disabled = state.busy || !state.hasPrevious;
    } catch (error) {
      if (current !== generation) return;
      label.textContent = error.message;
      publish.disabled = rollback.disabled = true;
    } finally {
      if (current === generation) timer = setTimeout(() => update(), 2000);
    }
  }
  publish.onclick = () => update("publish");
  rollback.onclick = () => update("rollback");
  update();
}

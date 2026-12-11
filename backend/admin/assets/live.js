export function subscribe(refresh, status) {
  let source, reconnectTimer;
  let pending = [];
  let snapshot = false;
  let busy = false;
  let timer;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(reconnectTimer);
    source.close();
  };
  async function update() {
    if (busy || stopped) return;
    busy = true;
    const all = snapshot;
    const changes = pending;
    snapshot = false;
    pending = [];
    let delay = 50;
    try {
      await refresh(all, changes);
      if (source.readyState === EventSource.OPEN) status("Live");
    } catch {
      snapshot = true;
      delay = 2000;
      status("Retrying updates…");
    } finally {
      busy = false;
      if (!stopped && (snapshot || pending.length))
        timer = setTimeout(update, delay);
    }
  }
  function queue(all, changes) {
    snapshot ||= all;
    pending.push(...changes);
    if (pending.length > 512) {
      snapshot = true;
      pending = [];
    }
    if (!busy) {
      clearTimeout(timer);
      timer = setTimeout(update, 50);
    }
  }
  function denied() {
    stop();
    location.replace("/admin/login");
  }
  function connect() {
    if (stopped) return;
    source = new EventSource("/api/v1/admin/dashboard/stream");
    source.addEventListener("snapshot", () => queue(true, []));
    source.addEventListener("changes", (e) => queue(false, JSON.parse(e.data)));
    source.addEventListener("ready", () => status("Live"));
    source.addEventListener("access-ended", denied);
    source.onerror = async () => {
      status("Reconnecting…");
      if (source.readyState !== EventSource.CLOSED) return; // Native resume retains Last-Event-ID.
      try {
        const response = await fetch("/api/v1/admin/dashboard/overview", {
          cache: "no-store",
        });
        if (response.status === 401 || response.status === 403) {
          denied();
          return;
        }
      } catch {
        /* A gateway outage also terminates some EventSource connections. */
      }
      if (!stopped) reconnectTimer = setTimeout(connect, 2000);
    };
  }
  connect();
  window.addEventListener("pagehide", stop, { once: true });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
}

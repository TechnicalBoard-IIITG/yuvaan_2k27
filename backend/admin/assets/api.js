export async function api(path, method = "GET", body) {
  const headers = {};
  if (method !== "GET") {
    const token = await api("/auth/csrf-token");
    headers["X-CSRF-Token"] = token.csrfToken;
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch("/api/v1" + path, {
    method,
    headers,
    cache: "no-store",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) {
    if (res.status === 401 && location.pathname !== "/admin/login")
      location.assign("/admin/login");
    const error = new Error(
      result.error?.message ||
        result.message ||
        "Request failed (" + res.status + ")",
    );
    error.status = res.status;
    throw error;
  }
  return result.data;
}

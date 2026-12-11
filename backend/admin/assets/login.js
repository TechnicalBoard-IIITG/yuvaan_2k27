import { api } from "./api.js";
document.querySelector("form").onsubmit = async (event) => {
  event.preventDefault();
  const button = event.target.querySelector("button");
  button.disabled = true;
  try {
    const { user } = await api("/auth/login", "POST", {
      email: document.querySelector("#email").value,
      password: document.querySelector("#password").value,
    });
    if (user.role === "ADMIN" || user.role === "SUPERADMIN")
      location.assign("/admin");
    else {
      await api("/auth/logout", "POST", {});
      throw new Error("This account does not have staff access.");
    }
  } catch (error) {
    document.querySelector("#notice").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

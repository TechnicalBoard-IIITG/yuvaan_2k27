import { startPublicationControls } from "./publication.js";
import { subscribe } from "./live.js";
import { api } from "./api.js";
import { catalog, optionsFor } from "./catalog.js";

const $ = (id) => document.getElementById(id);
const pretty = (field) =>
  field.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const numberFields = new Set(
  "day festivalDay sortOrder eventYear maxParticipants individualPoints factionPoints amount price".split(
    " ",
  ),
);
const dateFields = new Set(
  "startTime endTime expiresAt publishedAt registrationDeadline".split(" "),
);
const flags = new Set(["isActive", "isPublished", "attended"]);
const relations = {
  categoryId: "categories",
  teamId: "teams",
  eventId: "events",
  gameId: "games",
  userId: "users",
  factionId: "factions",
};
let appliedSearch = "";
let opened = null;
let current,
  user,
  page = 1,
  total = 0,
  generation = 0;
function element(tag, content) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}
function button(text, fn) {
  const b = element("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function valueText(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join("\n");
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:/.test(value))
    return new Date(value).toLocaleString();
  return String(value);
}
function showNav() {
  $("nav").replaceChildren();
  const groups = new Map();
  for (const [key, spec] of Object.entries(catalog)) {
    if (!groups.has(spec.group)) {
      const group = element("details");
      group.append(element("summary", spec.group));
      groups.set(spec.group, group);
      $("nav").append(group);
    }
    const group = groups.get(spec.group);
    const link = element("a", spec.label);
    link.href = "#" + key;
    if (key === current) {
      group.open = true;
      link.setAttribute("aria-current", "page");
    }
    group.append(link);
  }
}
function isStandings() {
  return current === "individuals" || current === "standings";
}
async function load(background = false) {
  const version = ++generation;
  const spec = catalog[current];
  $("title").textContent = spec.label;
  if (!background) {
    $("notice").textContent = "Loading…";
    $("rows").replaceChildren();
    $("range").textContent = "";
    $("prev").disabled = $("next").disabled = true;
    $("filter").hidden = isStandings();
    $("create").replaceChildren();
    for (const a of spec.actions.filter((a) => a.collection)) {
      const b = button(a.label, () => editor(a, {}));
      b.className = "primary";
      $("create").append(b);
    }
    const header = element("tr");
    for (const field of spec.columns)
      header.append(element("th", pretty(field)));
    header.append(element("th", "Record"));
    $("head").replaceChildren(header);
  }
  try {
    const query = new URLSearchParams({ page, q: appliedSearch });
    let rows, limit, count;
    if (isStandings()) {
      const data = await api(
        "/leaderboard/" +
          (current === "individuals" ? "individual" : "factions") +
          "?page=" +
          page +
          "&limit=25",
      );
      rows = data.entries;
      limit = data.pagination.limit;
      count = data.pagination.total;
    } else {
      const data = await api(
        "/admin/dashboard/records/" + current + "?" + query,
      );
      rows = data.rows;
      limit = data.limit;
      count = data.total;
    }
    if (generation !== version) return;
    total = count;
    if (!rows.length && page > 1) {
      page = Math.max(1, Math.ceil(total / limit));
      return load();
    }
    $("rows").replaceChildren();
    for (const row of rows) {
      const tr = element("tr");
      for (const f of spec.columns) tr.append(element("td", valueText(row[f])));
      const controls = element("td");
      controls.append(button("Open", () => showRecord(row)));
      tr.append(controls);
      $("rows").append(tr);
    }
    $("notice").textContent = rows.length ? "" : "No matching records.";
    $("range").textContent = rows.length
      ? (page - 1) * limit +
        1 +
        "–" +
        ((page - 1) * limit + rows.length) +
        " of " +
        total
      : "0 records";
    $("prev").disabled = page === 1;
    $("next").disabled = page * limit >= total;
  } catch (error) {
    if (generation === version) $("notice").textContent = error.message;
    if (background) throw error;
  }
}
function openDialog(title) {
  $("recordTitle").textContent = title;
  $("recordBody").replaceChildren();
  $("formNotice").textContent = "";
  if (!$("record").open) $("record").showModal();
}
function showRecord(row) {
  opened = { id: row.id, editing: false };
  openDialog(row.title || row.name || row.label || catalog[current].label);
  const list = element("dl");
  for (const [field, value] of Object.entries(row))
    list.append(element("dt", pretty(field)), element("dd", valueText(value)));
  const actions = element("div");
  actions.className = "actions";
  for (const a of catalog[current].actions.filter((a) => !a.collection)) {
    if (
      a.superadmin &&
      (user.role !== "SUPERADMIN" || row.role === "SUPERADMIN")
    )
      continue;
    if (
      current === "sessions" &&
      (row.status !== "IN_PROGRESS" || row.challengeId)
    )
      continue;
    if (current === "challenges" && row.status !== "ACCEPTED") continue;
    actions.append(button(a.label, () => editor(a, row)));
  }
  $("recordBody").append(list, actions);
}
function chooseRelation(input, field, form) {
  const list = element("datalist");
  list.id = "choices-" + field;
  input.setAttribute("list", list.id);
  form.append(list);
  let request = 0;
  const update = async () => {
    const target =
      field === "recipientId"
        ? form.elements.ledgerType.value === "INDIVIDUAL"
          ? "users"
          : "factions"
        : relations[field];
    const sequence = ++request;
    try {
      const result = await api(
        "/admin/dashboard/records/" +
          target +
          "?q=" +
          encodeURIComponent(input.value.trim()),
      );
      if (sequence !== request) return;
      list.replaceChildren(
        ...result.rows.map((row) => {
          const option = element("option");
          option.value = row.id;
          option.label = row.name || row.title || row.id;
          return option;
        }),
      );
    } catch (error) {
      $("formNotice").textContent = error.message;
    }
  };
  input.onfocus = update;
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(update, 150);
  };
}
function editor(action, row) {
  opened = { id: row.id, editing: true };
  openDialog(action.label + " · " + catalog[current].label);
  const form = element("form");
  const fields = [];
  for (const field of action.fields) {
    const options = optionsFor(current, field);
    const multiline = [
      "description",
      "content",
      "rules",
      "shortDescription",
      "reason",
      "rejectionReason",
      "bio",
      "summary",
    ].includes(field);
    const input = element(
      options ? "select" : multiline ? "textarea" : "input",
    );
    const label = element("label", pretty(field));
    input.name = field;
    input.id = "editor-" + field;
    label.htmlFor = input.id;
    if (options)
      for (const option of options) {
        const o = element("option", option || "None");
        o.value = option;
        input.append(o);
      }
    if (input.tagName === "INPUT") {
      input.type = flags.has(field)
        ? "checkbox"
        : numberFields.has(field)
          ? "number"
          : dateFields.has(field)
            ? "datetime-local"
            : "text";
      if (field === "price") input.step = "0.01";
      if (dateFields.has(field)) input.step = "0.001";
    }
    const v = row[field];
    if (flags.has(field))
      input.checked =
        field === "attended"
          ? Boolean(row.participatedAt)
          : (v ?? field === "isActive");
    else if (dateFields.has(field) && v) {
      const date = new Date(v);
      input.value = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, -1);
    } else if (v != null) input.value = Array.isArray(v) ? v.join("\n") : v;
    else if (!options)
      input.value = ["sortOrder", "individualPoints", "factionPoints"].includes(
        field,
      )
        ? "0"
        : "";
    const group = element("div");
    group.className = "field";
    group.append(label, input);
    form.append(group);
    if (relations[field] || field === "recipientId")
      chooseRelation(input, field, form);
    fields.push({
      field,
      input,
      initial: flags.has(field) ? input.checked : input.value,
    });
  }
  const save = element(
    "button",
    action.method === "DELETE" ? "Confirm deletion" : "Save",
  );
  save.className = "primary";
  if (action.method === "DELETE")
    form.append(element("p", "Delete this record?"));
  form.append(save);
  $("recordBody").append(form);
  const key = crypto.randomUUID();
  form.onsubmit = async (e) => {
    e.preventDefault();
    save.disabled = true;
    try {
      let path = action.path.replace(":id", encodeURIComponent(row.id ?? ""));
      const body = {};
      for (const { field, input, initial } of fields) {
        const raw = flags.has(field) ? input.checked : input.value;
        if (path.includes(":" + field)) {
          if (!raw) throw new Error("Choose " + pretty(field));
          path = path.replace(":" + field, encodeURIComponent(raw));
          continue;
        }
        if (action.partial && raw === initial) continue;
        if (
          raw === "" &&
          action.collection &&
          !action.path.startsWith("/admin/dashboard")
        )
          continue;
        body[field] =
          field === "rules"
            ? raw
                .split(/\r?\n/)
                .map((x) => x.trim())
                .filter(Boolean)
            : raw === ""
              ? null
              : numberFields.has(field)
                ? Number(raw)
                : dateFields.has(field)
                  ? new Date(raw).toISOString()
                  : raw;
      }
      if (action.partial && !Object.keys(body).length) {
        $("formNotice").textContent = "No changes to save.";
        return;
      }
      if (current === "points") body.key = key;
      const result = await api(path, action.method, body);
      if (result?.resolved === false) {
        $("formNotice").textContent = String(
          result.reason || "Awaiting both scores.",
        );
        return;
      }
      $("record").close();
      await load();
      await overview();
    } catch (error) {
      $("formNotice").textContent = error.message;
    } finally {
      save.disabled = false;
    }
  };
}
let overviewGeneration = 0;
async function overview() {
  const version = ++overviewGeneration;
  const data = await api("/admin/dashboard/overview");
  if (version !== overviewGeneration) return;
  for (const field of ["openInquiries", "publishedEvents", "registrations"])
    $(field).textContent = data[field];
}
function select() {
  const key = location.hash.slice(1);
  current = Object.hasOwn(catalog, key) ? key : "inquiries";
  page = 1;
  appliedSearch = "";
  $("search").value = "";
  $("record").close();
  showNav();
  load();
}
$("close").onclick = () => $("record").close();
$("prev").onclick = () => {
  page--;
  load();
};
$("next").onclick = () => {
  page++;
  load();
};
$("refresh").onclick = async () => {
  await load();
  try {
    await overview();
  } catch (error) {
    $("notice").textContent = error.message;
  }
};
$("filter").onsubmit = (e) => {
  e.preventDefault();
  appliedSearch = $("search").value.trim();
  page = 1;
  load();
};
$("logout").onclick = async () => {
  try {
    await api("/auth/logout", "POST", {});
    location.assign("/admin/login");
  } catch (error) {
    $("notice").textContent = error.message;
  }
};
try {
  ({ user } = await api("/auth/me"));
  $("identity").textContent = user.name;
  window.addEventListener("hashchange", select);
  select();
  startPublicationControls();
  subscribe(
    async (reset, changes) => {
      const section = current;
      const affected = (resource) =>
        changes.some((c) => c.resource === resource);
      const refreshPage =
        reset ||
        affected(current) ||
        (isStandings() &&
          ["points", current === "individuals" ? "users" : "factions"].some(
            affected,
          ));
      const refreshCounts =
        reset || ["inquiries", "events", "registrations"].some(affected);
      const dialog = opened;
      const refreshDialog =
        $("record").open &&
        dialog?.id &&
        (reset ||
          (isStandings() && refreshPage) ||
          changes.some(
            (c) => c.resource === section && c.recordId === dialog.id,
          ));
      if (refreshDialog) {
        if (dialog.editing)
          $("formNotice").textContent =
            "This record may have changed. Your edits are still here.";
        else {
          const path = isStandings()
            ? "/leaderboard/" +
              (section === "individuals" ? "individual" : "factions")
            : "/admin/dashboard/records/" + section;
          const row = await api(
            path + "/" + encodeURIComponent(dialog.id),
          ).catch((error) => {
            if (error.status === 404) return null;
            throw error;
          });
          if (current === section && opened === dialog && $("record").open) {
            if (row) showRecord(row);
            else $("record").close();
          }
        }
      }
      if (refreshPage && current === section) await load(true);
      if (refreshCounts) await overview();
    },
    (text) => {
      $("liveStatus").textContent = text;
    },
  );
  await overview();
} catch (error) {
  $("notice").textContent = error.message;
}

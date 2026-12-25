/**
 * AirCue — Shared client script
 * Handles theme switching, regional links config, strict privacy masking,
 * closed-only US archive filtering, and graceful rendering of site_data.json.
 */

const AIRCUE_CONFIG = {
  supportEmail: "aircue0@gmail.com",
  // Leave empty while in test mode / pre-launch; fill with live URLs when ready.
  links: {
    ie: {
      lava: "https://app.lava.top/products/816cf7ba-50dc-40e2-866e-17564b55414b/fbaf4cd8-180b-402a-8e18-93b4bc3062f0",
      bot: "https://t.me/irishradioalertsbot?start=site",
      channel: "https://t.me/AirCueIreland"
    },
    de: {
      lava: "",    // e.g. "https://lava.top/..."
      bot: "",     // e.g. "https://t.me/YourDEBot?start=site"
      channel: ""  // e.g. "https://t.me/YourDEChannel"
    },
    us: {
      lava: "",    // e.g. "https://lava.top/..."
      bot: "",     // e.g. "https://discord.gg/..."
      channel: ""  // e.g. "https://t.me/YourUSChannel"
    }
  }
};

/* ---------------- Theme Switcher ---------------- */
(function initTheme() {
  const saved = localStorage.getItem("aircue_theme");
  const prefersDark =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
})();

function updateThemeButton() {
  const btn = document.getElementById("themeToggle");
  if (!btn) return;
  const current = document.documentElement.getAttribute("data-theme");
  const isDe = document.documentElement.lang === "de";
  if (current === "dark") {
    btn.textContent = isDe ? "☀️ Hell" : "☀️ Light";
    btn.setAttribute("aria-label", isDe ? "Helles Design aktivieren" : "Switch to light mode");
  } else {
    btn.textContent = isDe ? "🌙 Dunkel" : "🌙 Dark";
    btn.setAttribute("aria-label", isDe ? "Dunkles Design aktivieren" : "Switch to dark mode");
  }
}

function setupThemeToggle() {
  updateThemeButton();
  const btn = document.getElementById("themeToggle");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const next =
      document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("aircue_theme", next);
    updateThemeButton();
  });
}

/* ---------------- Action Buttons (Bot & Payment Test Mode Handling) ---------------- */
function setupActionButtons() {
  const buttons = document.querySelectorAll("[data-action-region][data-action-type]");
  buttons.forEach((btn) => {
    const region = btn.getAttribute("data-action-region");
    const type = btn.getAttribute("data-action-type");
    const url = AIRCUE_CONFIG.links[region] ? AIRCUE_CONFIG.links[region][type] : "";

    if (url && !url.startsWith("[")) {
      btn.setAttribute("href", url);
      btn.setAttribute("target", "_blank");
      btn.setAttribute("rel", "noopener noreferrer");
      return;
    }

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute("data-notice-target");
      const noticeEl = targetId
        ? document.getElementById(targetId)
        : btn.closest(".card, .hero, .section")?.querySelector(".inline-alert");

      if (noticeEl) {
        noticeEl.classList.add("visible");
      } else {
        window.location.href = `mailto:${AIRCUE_CONFIG.supportEmail}?subject=AirCue%20Early%20Access%20(${region.toUpperCase()})`;
      }
    });
  });
}

/* ---------------- Privacy & Formatting Helpers ---------------- */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * GDPR / DSGVO strict masking for Germany:
 * Never display full last names or phone numbers.
 * Always outputs "Vorname N." (e.g. "Melinda M.").
 */
function maskGermanName(rawName) {
  if (!rawName || typeof rawName !== "string") return "Hörer/in";
  const cleaned = rawName.trim().replace(/\s+/g, " ");
  const parts = cleaned.split(" ");
  if (parts.length === 1) {
    return escapeHtml(parts[0]);
  }
  const firstName = parts[0];
  const lastInitial = parts[1].replace(/[^A-Za-zÄÖÜäöüß]/g, "").charAt(0);
  return escapeHtml(lastInitial ? `${firstName} ${lastInitial}.` : firstName);
}

/**
 * Allowed IE call outcomes only.
 */
const ALLOWED_IE_OUTCOMES = new Set([
  "Won the Cash Machine!",
  "No call logged",
  "Wrong amount",
  "Didn't answer in time",
  "Voicemail"
]);

function getIeOutcomeBadge(outcome) {
  if (!outcome || !ALLOWED_IE_OUTCOMES.has(outcome)) return "";
  let cls = "badge-neutral";
  if (outcome === "Won the Cash Machine!") cls = "badge-live";
  else if (outcome === "Wrong amount") cls = "badge-danger";
  else if (outcome === "Didn't answer in time" || outcome === "Voicemail") cls = "badge-soon";
  return `<span class="badge ${cls}">${escapeHtml(outcome)}</span>`;
}

function formatEuro(val, locale = "en-IE") {
  if (typeof val !== "number" || Number.isNaN(val)) return "";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val);
}

function formatUsd(val) {
  if (typeof val !== "number" || Number.isNaN(val)) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(val);
}

/**
 * US Privacy/Fair-Play Rule:
 * Free static site only publishes words for closed hours.
 */
function getClosedUsEntries(days) {
  if (!Array.isArray(days)) return [];
  const list = [];
  days.forEach((day) => {
    const entries = Array.isArray(day.entries) ? day.entries : [];
    entries.forEach((item) => {
      if (item && item.closed === true && item.keyword) {
        list.push({
          date: day.date || "",
          weekday: day.weekday || "",
          hour: item.hour || "",
          keyword: item.keyword,
          status: "Entry window closed"
        });
      }
    });
  });
  return list;
}

/* ---------------- Data Fetching ---------------- */
async function loadSiteData() {
  try {
    const res = await fetch("/data/site_data.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load site data");
    return await res.json();
  } catch (e) {
    return {
      ie_todayfm: { days: [] },
      de_die_neue_1077: { days: [] },
      us_z100: { days: [] }
    };
  }
}

/* ---------------- Renderers ---------------- */
function renderHomeSummary(data) {
  const ieEl = document.getElementById("home-ie-summary");
  if (!ieEl) return;

  const days = data?.ie_todayfm?.days || [];
  if (!days.length) {
    ieEl.textContent =
      "Monitoring Christmas Cash Machine (Dec 23–30) and the January season. Live updates deliver straight to Telegram.";
    return;
  }

  const latest = days[0];
  const amountText = typeof latest.amount_eur === "number" ? formatEuro(latest.amount_eur) : "";
  const parts = [latest.date, amountText, latest.call_outcome].filter(Boolean);
  ieEl.textContent = `Latest logged day: ${parts.join(" · ")}`;
}

/* --- Ireland Pages --- */
function renderIeIndex(data) {
  const container = document.getElementById("ie-days-container");
  if (!container) return;

  const days = data?.ie_todayfm?.days || [];
  if (!days.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-live">Live Now · Christmas Cash Machine (Dec 23–30)</span>
        <h3>Broadcast monitoring is active</h3>
        <p>Completed daily summaries appear here after the afternoon call window closes. Instant exact-amount digests are delivered in Telegram during early-access testing.</p>
        <div class="btn-row" style="justify-content:center">
          <a class="btn btn-primary btn-sm" href="mailto:${AIRCUE_CONFIG.supportEmail}?subject=Ireland%20Early%20Access">Request Telegram Access</a>
        </div>
      </div>`;
    return;
  }

  const rows = days
    .map((d) => {
      const amount = typeof d.amount_eur === "number" ? formatEuro(d.amount_eur) : "—";
      const outcomeBadge = getIeOutcomeBadge(d.call_outcome);
      const timeNote = d.announced_time ? escapeHtml(d.announced_time) : "—";
      return `
        <tr>
          <td>${escapeHtml(d.date)}</td>
          <td class="amount-val">${escapeHtml(amount)}</td>
          <td>${timeNote}</td>
          <td>${outcomeBadge || '<span class="badge badge-neutral">Archive entry</span>'}</td>
        </tr>`;
    })
    .join("");

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Exact Amount (€)</th>
            <th>Announced</th>
            <th>Call Outcome</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function renderIeAnalytics(data) {
  const container = document.getElementById("ie-analytics-container");
  if (!container) return;

  const days = (data?.ie_todayfm?.days || []).filter((d) => typeof d.amount_eur === "number");
  if (!days.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-live">Seasonal Wave Active</span>
        <h3>Charts populate as completed broadcast days are archived</h3>
        <p>Once multiple days from the current wave are completed, you will see exact daily amount trends, announcement timing patterns, and post-3:00 PM call statistics here.</p>
      </div>`;
    return;
  }

  const maxAmt = Math.max(...days.map((d) => d.amount_eur), 1);
  const bars = days
    .slice(0, 12)
    .reverse()
    .map((d) => {
      const pct = Math.max(8, Math.round((d.amount_eur / maxAmt) * 100));
      return `
        <div class="bar-row">
          <span>${escapeHtml(d.date)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${escapeHtml(formatEuro(d.amount_eur))}</span>
        </div>`;
    })
    .join("");

  const outcomes = {};
  days.forEach((d) => {
    if (ALLOWED_IE_OUTCOMES.has(d.call_outcome)) {
      outcomes[d.call_outcome] = (outcomes[d.call_outcome] || 0) + 1;
    }
  });

  const outcomeRows = Object.entries(outcomes)
    .map(([label, count]) => {
      const pct = Math.round((count / days.length) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(label)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${count}</span>
        </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="grid-2">
      <div class="chart-box">
        <h3>Daily Cash Machine Amounts</h3>
        <p class="section-sub">Completed broadcast days (€)</p>
        <div class="bar-list">${bars}</div>
      </div>
      <div class="chart-box">
        <h3>Call Outcomes Breakdown</h3>
        <p class="section-sub">Based on completed on-air calls</p>
        <div class="bar-list">${outcomeRows || "<p>No call outcome records yet.</p>"}</div>
      </div>
    </div>`;
}

function renderIeWinners(data) {
  const container = document.getElementById("ie-winners-container");
  if (!container) return;

  const calls = (data?.ie_todayfm?.days || []).filter(
    (d) => d.call_outcome && ALLOWED_IE_OUTCOMES.has(d.call_outcome)
  );

  if (!calls.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-live">Live Monitoring</span>
        <h3>On-air call recaps will appear here</h3>
        <p>After the presenter places the afternoon call (typically after 3:00 PM), verified call outcomes—without any personal surnames or phone numbers—are summarized here.</p>
      </div>`;
    return;
  }

  const cards = calls
    .map((d) => {
      const caller = d.caller_first_name ? escapeHtml(d.caller_first_name) : "Listener";
      const location = d.county ? ` · ${escapeHtml(d.county)}` : "";
      const amount = typeof d.amount_eur === "number" ? formatEuro(d.amount_eur) : "";
      return `
        <article class="card">
          <div class="card-meta">
            <strong>${caller}${location}</strong>
            ${getIeOutcomeBadge(d.call_outcome)}
          </div>
          ${amount ? `<div class="amount-val">${escapeHtml(amount)}</div>` : ""}
          <p>${escapeHtml(d.note || `Broadcast date: ${d.date}`)}</p>
        </article>`;
    })
    .join("");

  container.innerHTML = `<div class="grid-2">${cards}</div>`;
}

/* --- Germany Pages (Strict GDPR Masking) --- */
function renderDeIndex(data) {
  const container = document.getElementById("de-days-container");
  if (!container) return;

  const days = data?.de_die_neue_1077?.days || [];
  if (!days.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Start am 4. Januar</span>
        <h3>Nächste Aktionswelle startet am 4. Januar — Frühzugang ist bereits geöffnet</h3>
        <p>Sobald die ersten Rechnungen um 07:00, 12:00 und 16:00 Uhr gezogen wurden, erscheinen hier die abgeschlossenen Tagesergebnisse (streng nach DSGVO gekürzt als Vorname N. &amp; Ort).</p>
        <div class="btn-row" style="justify-content:center">
          <a class="btn btn-primary btn-sm" href="mailto:${AIRCUE_CONFIG.supportEmail}?subject=AirCue%20Deutschland%20Fr%C3%BChzugang">Frühzugang per E-Mail anfragen</a>
        </div>
      </div>`;
    return;
  }

  const rows = [];
  days.forEach((day) => {
    const slots = Array.isArray(day.slots) ? day.slots : [day];
    slots.forEach((s) => {
      const masked = maskGermanName(s.name || s.caller_name);
      const city = s.city ? escapeHtml(s.city) : "Baden-Württemberg";
      const amount = typeof s.amount_eur === "number" ? formatEuro(s.amount_eur, "de-DE") : "—";
      const status = s.status ? escapeHtml(s.status) : "Abgeschlossen";
      rows.push(`
        <tr>
          <td>${escapeHtml(day.date)} · ${escapeHtml(s.slot_time || "")}</td>
          <td><strong>${masked}</strong> · ${city}</td>
          <td class="amount-val">${escapeHtml(amount)}</td>
          <td><span class="badge badge-neutral">${status}</span></td>
        </tr>`);
    });
  });

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Datum &amp; Uhrzeit</th>
            <th>Person &amp; Ort (DSGVO)</th>
            <th>Rechnung</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
    </div>`;
}

function renderDeAnalytics(data) {
  const container = document.getElementById("de-analytics-container");
  if (!container) return;

  const days = data?.de_die_neue_1077?.days || [];
  if (!days.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Start am 4. Januar</span>
        <h3>Nächste Aktionswelle startet am 4. Januar — Frühzugang ist bereits geöffnet</h3>
        <p>Hier entstehen ab dem 4. Januar Auswertungen zu den drei Tageszeiten (07:00, 12:00 und 16:00 Uhr), Wochentagen, Top-Städten in Baden-Württemberg und typischen Rechnungshöhen.</p>
      </div>`;
    return;
  }

  const slotCounts = { "07:00 Uhr": 0, "12:00 Uhr": 0, "16:00 Uhr": 0 };
  const cityCounts = {};

  days.forEach((day) => {
    const slots = Array.isArray(day.slots) ? day.slots : [day];
    slots.forEach((s) => {
      if (s.slot_time && slotCounts[s.slot_time] !== undefined) {
        slotCounts[s.slot_time] += 1;
      }
      if (s.city) {
        cityCounts[s.city] = (cityCounts[s.city] || 0) + 1;
      }
    });
  });

  const maxSlot = Math.max(...Object.values(slotCounts), 1);
  const slotBars = Object.entries(slotCounts)
    .map(([slot, cnt]) => {
      const pct = Math.round((cnt / maxSlot) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(slot)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${cnt}</span>
        </div>`;
    })
    .join("");

  const topCities = Object.entries(cityCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCity = topCities.length ? topCities[0][1] : 1;
  const cityBars = topCities
    .map(([city, cnt]) => {
      const pct = Math.round((cnt / maxCity) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(city)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${cnt}</span>
        </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="grid-2">
      <div class="chart-box">
        <h3>Verteilung nach Uhrzeit</h3>
        <div class="bar-list">${slotBars}</div>
      </div>
      <div class="chart-box">
        <h3>Häufigste Orte in Baden-Württemberg</h3>
        <div class="bar-list">${cityBars || "<p>Noch keine Ortsdaten vorhanden.</p>"}</div>
      </div>
    </div>`;
}

function renderDeWinners(data) {
  const container = document.getElementById("de-winners-container");
  if (!container) return;

  const days = data?.de_die_neue_1077?.days || [];
  if (!days.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Start am 4. Januar</span>
        <h3>Nächste Aktionswelle startet am 4. Januar — Frühzugang ist bereits geöffnet</h3>
        <p>Sobald die ersten Rechnungen im Radio vorgelesen werden, findest du hier kompakte Karten mit gekürztem Namen (Vorname N.), Ort, Anlass und Status.</p>
      </div>`;
    return;
  }

  const cards = [];
  days.forEach((day) => {
    const slots = Array.isArray(day.slots) ? day.slots : [day];
    slots.forEach((s) => {
      const masked = maskGermanName(s.name || s.caller_name);
      const city = s.city ? escapeHtml(s.city) : "Region";
      const amount = typeof s.amount_eur === "number" ? formatEuro(s.amount_eur, "de-DE") : "";
      const isWon = (s.status || "").toLowerCase().includes("bezahlt");
      cards.push(`
        <article class="card">
          <div class="card-meta">
            <strong>${masked} aus ${city}</strong>
            <span class="badge ${isWon ? "badge-live" : "badge-soon"}">${escapeHtml(s.status || "Gezogen")}</span>
          </div>
          ${amount ? `<div class="amount-val">${escapeHtml(amount)}</div>` : ""}
          <p>${escapeHtml(s.reason || `${day.date} · ${s.slot_time || ""}`)}</p>
        </article>`);
    });
  });

  container.innerHTML = `<div class="grid-2">${cards.join("")}</div>`;
}

/* --- USA Pages (Closed Hours Only) --- */
function renderUsIndex(data) {
  const container = document.getElementById("us-days-container");
  if (!container) return;

  const closedEntries = getClosedUsEntries(data?.us_z100?.days || []);
  if (!closedEntries.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Starts ~January 12</span>
        <h3>New seasonal wave starts around January 12 — join early access</h3>
        <p>Once weekdays between 9 AM and 9 PM ET begin, already closed hourly windows will be archived here with their past keyword for reference.</p>
        <div class="btn-row" style="justify-content:center">
          <a class="btn btn-primary btn-sm" href="mailto:${AIRCUE_CONFIG.supportEmail}?subject=AirCue%20US%20Early%20Access">Join Early Access</a>
        </div>
      </div>`;
    return;
  }

  const rows = closedEntries
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.date)}</td>
        <td>${escapeHtml(item.hour)}</td>
        <td><strong>${escapeHtml(item.keyword)}</strong></td>
        <td><span class="badge badge-neutral">${escapeHtml(item.status)}</span></td>
      </tr>`
    )
    .join("");

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Hour (ET)</th>
            <th>Keyword</th>
            <th>Window Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function renderUsAnalytics(data) {
  const container = document.getElementById("us-analytics-container");
  if (!container) return;

  const closedEntries = getClosedUsEntries(data?.us_z100?.days || []);
  if (!closedEntries.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Starts ~January 12</span>
        <h3>New seasonal wave starts around January 12 — join early access</h3>
        <p>Hourly activity breakdowns across the 9 AM – 9 PM ET weekday schedule and closed keyword logs will appear here once the season starts.</p>
      </div>`;
    return;
  }

  const hourCounts = {};
  closedEntries.forEach((e) => {
    hourCounts[e.hour] = (hourCounts[e.hour] || 0) + 1;
  });
  const maxH = Math.max(...Object.values(hourCounts), 1);

  const bars = Object.entries(hourCounts)
    .map(([hr, cnt]) => {
      const pct = Math.round((cnt / maxH) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(hr)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-val">${cnt}</span>
        </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="chart-box">
      <h3>Archived Closed Hours (9 AM – 9 PM ET)</h3>
      <div class="bar-list">${bars}</div>
    </div>`;
}

function renderUsWinners(data) {
  const container = document.getElementById("us-winners-container");
  if (!container) return;

  const closedEntries = getClosedUsEntries(data?.us_z100?.days || []);
  if (!closedEntries.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-soon">Starts ~January 12</span>
        <h3>New seasonal wave starts around January 12 — join early access</h3>
        <p>During active weeks, Z100 runs 12 weekday hours per day (60+ weekly chances at $1,000). Closed-hour recaps will be listed here.</p>
      </div>`;
    return;
  }

  const totalPast = closedEntries.length * 1000;
  const recentCards = closedEntries
    .slice(0, 6)
    .map(
      (item) => `
      <article class="card">
        <div class="card-meta">
          <strong>${escapeHtml(item.date)} · ${escapeHtml(item.hour)}</strong>
          <span class="badge badge-neutral">Entry window closed</span>
        </div>
        <p>Archived keyword: <strong>${escapeHtml(item.keyword)}</strong></p>
      </article>`
    )
    .join("");

  container.innerHTML = `
    <div class="notice-box">
      <strong>Past closed windows logged: ${closedEntries.length} (${formatUsd(totalPast)} in completed hourly rounds)</strong>
      Showing closed windows only. Real-time alerts are delivered privately for subscribers.
    </div>
    <div class="grid-2">${recentCards}</div>`;
}

/* ---------------- Bootstrap ---------------- */
document.addEventListener("DOMContentLoaded", async () => {
  setupThemeToggle();
  setupActionButtons();

  const page = document.body.getAttribute("data-page");
  if (!page) return;

  const data = await loadSiteData();
  const renderers = {
    home: renderHomeSummary,
    "ie-index": renderIeIndex,
    "ie-analytics": renderIeAnalytics,
    "ie-winners": renderIeWinners,
    "de-index": renderDeIndex,
    "de-analytics": renderDeAnalytics,
    "de-winners": renderDeWinners,
    "us-index": renderUsIndex,
    "us-analytics": renderUsAnalytics,
    "us-winners": renderUsWinners
  };

  if (renderers[page]) {
    renderers[page](data);
  }
});

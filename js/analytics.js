/*!
 * analytics.js — автономная аналитика без внешних запросов.
 * UTM → sessionStorage → скрытые поля форм и ссылки Telegram (?start=).
 * trackEvent(goal, params) → window.ym / window.dataLayer (если есть) + console.info.
 * Подключается через <script defer>, работает на file://, localhost и GitHub Pages.
 */
(function (EC, win, doc) {
  "use strict";

  EC.config = EC.config || {
    ymId: null,                 // ID счётчика Яндекс Метрики (скрипт счётчика НЕ подключается — 0 внешних запросов)
    telegramBot: "mcmg_eye_bot",
    formEndpoint: "",           // пусто → офлайн-режим (заявка сохраняется в localStorage)
    phone: "+74951204567"
  };

  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "yclid"];
  var STORAGE_KEY = "ec_utm";

  /* ---------- безопасное хранилище (file:// и приватные режимы) ---------- */
  function store(type) {
    try {
      var s = win[type];
      var probe = "__ec_probe__";
      s.setItem(probe, "1");
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }
  var memory = {};
  EC.storage = {
    get: function (key, type) {
      var s = store(type || "sessionStorage");
      try { return s ? s.getItem(key) : (memory[key] || null); } catch (e) { return memory[key] || null; }
    },
    set: function (key, value, type) {
      var s = store(type || "sessionStorage");
      try { if (s) { s.setItem(key, value); } else { memory[key] = value; } } catch (e) { memory[key] = value; }
    }
  };

  /* ---------- UTM ---------- */
  function parseQuery(search) {
    var out = {};
    if (!search || search.length < 2) { return out; }
    search.replace(/^\?/, "").split("&").forEach(function (pair) {
      if (!pair) { return; }
      var idx = pair.indexOf("=");
      var k = idx > -1 ? pair.slice(0, idx) : pair;
      var v = idx > -1 ? pair.slice(idx + 1) : "";
      try {
        k = decodeURIComponent(k.replace(/\+/g, " "));
        v = decodeURIComponent(v.replace(/\+/g, " "));
      } catch (e) { /* битая кодировка — пропускаем */ }
      out[k] = v;
    });
    return out;
  }

  function captureUtm() {
    var query = parseQuery(win.location.search);
    var saved = EC.getUtm();
    var found = false;
    UTM_KEYS.forEach(function (key) {
      if (query[key]) {
        saved[key] = String(query[key]).slice(0, 200);
        found = true;
      }
    });
    if (found) {
      saved._landing = new Date().toISOString();
      EC.storage.set(STORAGE_KEY, JSON.stringify(saved));
    }
    return saved;
  }

  EC.getUtm = function () {
    try {
      return JSON.parse(EC.storage.get(STORAGE_KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  };

  /* ---------- Цели ---------- */
  EC.trackEvent = function (goalName, params) {
    var payload = {};
    var key;
    params = params || {};
    for (key in params) { if (Object.prototype.hasOwnProperty.call(params, key)) { payload[key] = params[key]; } }
    var utm = EC.getUtm();
    if (utm.utm_source) { payload.utm_source = utm.utm_source; }
    if (utm.utm_campaign) { payload.utm_campaign = utm.utm_campaign; }

    try {
      if (typeof win.ym === "function" && EC.config.ymId) {
        win.ym(EC.config.ymId, "reachGoal", goalName, payload);
      }
    } catch (e) { /* офлайн или счётчик не загружен */ }

    try {
      win.dataLayer = win.dataLayer || [];
      var dlEvent = { event: goalName };
      for (key in payload) { if (Object.prototype.hasOwnProperty.call(payload, key)) { dlEvent[key] = payload[key]; } }
      win.dataLayer.push(dlEvent);
    } catch (e) { /* noop */ }

    try {
      if (win.console && typeof win.console.info === "function") {
        win.console.info("[EyeClinic] goal:", goalName, payload);
      }
    } catch (e) { /* noop */ }
  };
  win.trackEvent = EC.trackEvent;

  /* ---------- Telegram с UTM-контекстом ---------- */
  function slug(value, max) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, max);
  }

  EC.telegramLink = function (context, extra) {
    var utm = EC.getUtm();
    var parts = ["lkz", slug(context, 14) || "site"];
    if (extra) { parts.push(slug(extra, 12)); }
    if (utm.utm_source) { parts.push(slug(utm.utm_source, 12)); }
    if (utm.utm_campaign) { parts.push(slug(utm.utm_campaign, 16)); }
    var payload = parts.filter(Boolean).join("_").slice(0, 64); // лимит Telegram deep-link: 64 символа [A-Za-z0-9_-]
    return "https://t.me/" + EC.config.telegramBot + "?start=" + payload;
  };

  EC.refreshTelegramLinks = function () {
    var links = doc.querySelectorAll("[data-tg]");
    Array.prototype.forEach.call(links, function (a) {
      a.setAttribute("href", EC.telegramLink(a.getAttribute("data-tg")));
    });
  };

  /* ---------- Скрытые поля форм ---------- */
  EC.fillHiddenFields = function (form) {
    if (!form) { return; }
    var utm = EC.getUtm();
    UTM_KEYS.forEach(function (key) {
      var input = form.querySelector('input[type="hidden"][name="' + key + '"]');
      if (input) { input.value = utm[key] || ""; }
    });
    var page = form.querySelector('input[type="hidden"][name="page"]');
    if (page) { page.value = win.location.protocol === "file:" ? "file://index.html" : win.location.href.split("#")[0]; }
  };

  /* ---------- Автоматические цели ---------- */
  function bindGoalClicks() {
    doc.addEventListener("click", function (event) {
      var el = event.target.closest ? event.target.closest("[data-goal]") : null;
      if (!el || el.hasAttribute("data-goal-skip")) { return; }
      if (el.matches('input[type="checkbox"]')) { return; } // переключатели шлют цель сами (с состоянием)
      EC.trackEvent(el.getAttribute("data-goal"), { place: el.getAttribute("data-place") || "" });
    });
  }

  function bindScrollDepth() {
    var marks = [25, 50, 75, 100];
    var reached = {};
    var ticking = false;
    function check() {
      ticking = false;
      var scrollTop = win.pageYOffset || doc.documentElement.scrollTop;
      var height = doc.documentElement.scrollHeight - win.innerHeight;
      if (height <= 0) { return; }
      var percent = Math.round((scrollTop / height) * 100);
      marks.forEach(function (m) {
        if (percent >= m && !reached[m]) {
          reached[m] = true;
          EC.trackEvent("scroll_" + m, {});
        }
      });
    }
    win.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; (win.requestAnimationFrame || setTimeout)(check, 16); }
    }, { passive: true });
  }

  function bindSectionViews() {
    if (!("IntersectionObserver" in win)) { return; }
    var seen = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var name = entry.target.getAttribute("data-section");
        if (entry.isIntersecting && !seen[name]) {
          seen[name] = true;
          EC.trackEvent("section_view", { section: name });
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });
    Array.prototype.forEach.call(doc.querySelectorAll("[data-section]"), function (el) { io.observe(el); });
  }

  /* ---------- Старт ---------- */
  captureUtm();
  EC.refreshTelegramLinks();
  Array.prototype.forEach.call(doc.querySelectorAll("form"), EC.fillHiddenFields);
  bindGoalClicks();
  bindScrollDepth();
  bindSectionViews();
})(window.EyeClinic = window.EyeClinic || {}, window, document);

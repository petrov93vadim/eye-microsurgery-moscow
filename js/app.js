/*!
 * app.js — интерфейс лендинга: тема «Комфорт для глаз», шапка и точная якорная навигация,
 * логотип-кнопка «наверх», табы, сравнение, карта, плавные модальные окна (запись, лицензия,
 * политика, успех), истории, экспресс-тест зрения, FAQ, форма записи и тактильный отклик (Material 3).
 */
(function (EC, win, doc) {
  "use strict";

  var root = doc.documentElement;
  root.classList.add("js");

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  var reduceMotion = win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = win.matchMedia && win.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var header = $(".site-header");

  /* ---------- Высота шапки: целые пиксели, обновление ТОЛЬКО при смене ширины / orientationchange / fonts.ready ---------- */
  var headerH = 0;
  var lastWidth = 0;
  function measureHeader() { return header ? Math.round(header.offsetHeight) : 0; }
  function syncHeaderVar(force) {
    var w = win.innerWidth;
    if (!force && w === lastWidth && headerH) { return; }
    lastWidth = w;
    var h = measureHeader();
    if (h && h !== headerH) {
      headerH = h;
      root.style.setProperty("--header-total", h + "px");
    }
  }
  function headerHeight() { return headerH || measureHeader(); }
  syncHeaderVar(true);
  var resizeTimer = null;
  function onResize() {
    if (win.innerWidth === lastWidth) { return; }
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { syncHeaderVar(false); }, 80);
  }
  win.addEventListener("resize", onResize, { passive: true });
  win.addEventListener("orientationchange", function () { syncHeaderVar(true); }, { passive: true });
  if (doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { syncHeaderVar(true); }); }
  win.addEventListener("load", function () { syncHeaderVar(true); });

  /* ---------- Единый управляемый rAF-скролл: cubic-bezier(0.22, 1, 0.36, 1), 600 ms ---------- */
  function cubicBezier(x1, y1, x2, y2) {
    function a(p1, p2) { return 1 - 3 * p2 + 3 * p1; }
    function b(p1, p2) { return 3 * p2 - 6 * p1; }
    function c(p1) { return 3 * p1; }
    function calc(t, p1, p2) { return ((a(p1, p2) * t + b(p1, p2)) * t + c(p1)) * t; }
    return function (x) {
      if (x <= 0) { return 0; }
      if (x >= 1) { return 1; }
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 28; i++) {
        var cx = calc(t, x1, x2);
        if (Math.abs(cx - x) < 1e-6) { break; }
        if (cx < x) { lo = t; } else { hi = t; }
        t = (lo + hi) / 2;
      }
      return calc(t, y1, y2);
    };
  }
  var easeOut = cubicBezier(0.22, 1, 0.36, 1);
  var SCROLL_MS = 600;
  var scrollRaf = null, animStartedAt = 0, settleTimer = null, navLockUntil = 0;

  function jumpTo(y) {
    try { win.scrollTo({ top: y, left: 0, behavior: "instant" }); }
    catch (e) { win.scrollTo(0, y); }
  }
  function stopScrollAnim() {
    if (scrollRaf) { (win.cancelAnimationFrame || clearTimeout)(scrollRaf); scrollRaf = null; }
  }
  // top — число или функция (цель пересчитывается каждый кадр: подгрузка картинок не сбивает позицию).
  // Итог округляется вверх: верх секции встаёт стык в стык с низом шапки, без полоски предыдущего фона.
  function smoothTo(top) {
    var getTarget = typeof top === "function" ? top : function () { return top; };
    function target() {
      var max = Math.max(0, root.scrollHeight - win.innerHeight);
      return Math.max(0, Math.min(Math.ceil(getTarget() - 0.005), max));
    }
    var start = win.pageYOffset || root.scrollTop;
    var dist = target() - start;
    var lastSetY = null;
    stopScrollAnim();
    clearTimeout(settleTimer);
    function settle() {
      if (top === 0) { return; }
      settleTimer = setTimeout(function () {
        if (scrollRaf) { return; }
        var cur = win.pageYOffset || root.scrollTop;
        if (lastSetY !== null && Math.abs(cur - lastSetY) > 2) { return; }
        var t = target();
        if (Math.abs(t - cur) > 1) { jumpTo(t); }
      }, 260);
    }
    if (reduceMotion || Math.abs(dist) < 1 || !win.requestAnimationFrame) {
      var t0Val = target();
      jumpTo(t0Val);
      lastSetY = t0Val;
      return 0;
    }
    var t0 = null;
    function step(now) {
      if (t0 === null) { t0 = now; }
      var p = Math.min(1, (now - t0) / SCROLL_MS);
      var tg = target();
      var nextY = p < 1 ? start + (tg - start) * easeOut(p) : tg;
      jumpTo(nextY);
      if (p < 1) { scrollRaf = win.requestAnimationFrame(step); }
      else { scrollRaf = null; lastSetY = tg; settle(); }
    }
    scrollRaf = win.requestAnimationFrame(step);
    animStartedAt = Date.now();
    return SCROLL_MS;
  }
  // Ручной скролл колесом / пальцем / клавишами отменяет анимацию и снимает блокировку подсветки
  ["wheel", "touchstart", "keydown"].forEach(function (t) {
    win.addEventListener(t, function (e) {
      if (t === "keydown" && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].indexOf(e.key) < 0) { return; }
      if (Date.now() - animStartedAt < 200) { return; } // события самого тапа по пункту меню не считаются
      stopScrollAnim();
      clearTimeout(settleTimer);
      navLockUntil = 0;
    }, { passive: true });
  });

  // Секция-«экран», к которой относится элемент (#quiz → #methods, #geo → #process и т. д.)
  function screenOf(el) {
    return (el.closest && (el.closest(".screen") || el.closest("section, footer"))) || el;
  }
  EC.scrollToSection = function (el) {
    if (!el) { return 0; }
    return smoothTo(function () {
      var hb = header ? header.getBoundingClientRect().bottom : headerHeight();
      return el.getBoundingClientRect().top + (win.pageYOffset || root.scrollTop) - hb;
    });
  };

  /* ---------- Тост: только opacity + translate3d на фиксированном слое ---------- */
  var toastTimer;
  EC.toast = function (text) {
    var t = $("#toast");
    if (!t) { return; }
    t.textContent = text;
    clearTimeout(toastTimer);
    void t.offsetWidth;
    t.classList.add("is-visible");
    toastTimer = setTimeout(function () { t.classList.remove("is-visible"); }, 2600);
  };
  EC.hideToast = function () {
    var t = $("#toast");
    clearTimeout(toastTimer);
    if (t) { t.classList.remove("is-visible"); }
  };

  /* ---------- 1. Тема «Комфорт для глаз»: View Transitions API + синхронный фолбэк ---------- */
  (function theme() {
    var btn = $("#theme-toggle");
    var meta = $('meta[name="theme-color"]');
    var switching = false;
    function apply(mode, persist) {
      var comfort = mode === "comfort";
      root.setAttribute("data-theme", comfort ? "comfort" : "light");
      if (btn) { btn.setAttribute("aria-checked", comfort ? "true" : "false"); }
      if (meta) { meta.setAttribute("content", comfort ? "#141820" : "#F8FAFC"); }
      if (persist) { EC.storage.set("ec_theme", comfort ? "comfort" : "light", "localStorage"); }
    }
    apply(EC.storage.get("ec_theme", "localStorage") === "comfort" ? "comfort" : "light", false);

    function done(next) {
      switching = false;
      EC.trackEvent(next === "comfort" ? "theme_comfort_on" : "theme_comfort_off", {});
      EC.toast(next === "comfort" ? "Включён режим «Комфорт для глаз»" : "Светлая тема");
    }
    EC.switchTheme = function (next) {
      if (switching) { return; }
      switching = true;
      EC.hideToast();
      if (reduceMotion) { apply(next, true); done(next); return; }
      if (typeof doc.startViewTransition === "function") {
        root.classList.add("is-vt"); // локальные transition не конфликтуют со снимком
        var vt;
        try { vt = doc.startViewTransition(function () { apply(next, true); }); }
        catch (e) { vt = null; apply(next, true); }
        var finish = function () { root.classList.remove("is-vt"); done(next); };
        if (vt && vt.finished) { vt.finished.then(finish, finish); } else { finish(); }
        return;
      }
      // Фолбэк: единый тайминг 340 ms для всех поверхностей
      root.classList.add("is-theme-switching");
      void root.offsetWidth;
      apply(next, true);
      setTimeout(function () { root.classList.remove("is-theme-switching"); done(next); }, 380);
    };
    if (btn) {
      btn.addEventListener("click", function () {
        EC.switchTheme(root.getAttribute("data-theme") === "comfort" ? "light" : "comfort");
      });
    }
  })();

  /* ---------- 2. Меню, активный пункт, логотип (scroll-обработчик не трогает геометрию шапки) ---------- */
  var setMenu = function () {};
  var activateTabFor = function () {};
  (function navigation() {
    var burger = $("#burger");
    var nav = $("#site-nav");
    var links = $$(".nav__list a[href^='#']");
    var targets = links.map(function (a) { return doc.getElementById(a.getAttribute("href").slice(1)); });
    var ticking = false;
    var activeLink;

    setMenu = function (open) {
      if (!burger) { return; }
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
      nav.classList.toggle("is-open", open);
    };
    if (burger) {
      burger.addEventListener("click", function () { setMenu(burger.getAttribute("aria-expanded") !== "true"); });
      doc.addEventListener("click", function (e) {
        if (nav.classList.contains("is-open") && !nav.contains(e.target) && !burger.contains(e.target)) { setMenu(false); }
      });
    }

    function setActive(link) {
      if (link === activeLink) { return; } // DOM трогаем только при реальной смене пункта
      activeLink = link;
      links.forEach(function (l) {
        var on = l === link;
        l.classList.toggle("is-active", on);
        if (on) { l.setAttribute("aria-current", "true"); } else { l.removeAttribute("aria-current"); }
      });
    }
    EC.setActiveNav = setActive;

    function computeActive() {
      ticking = false;
      if (Date.now() < navLockUntil) { return; }
      var y = win.pageYOffset || root.scrollTop;
      var marker = y + headerHeight() + win.innerHeight * 0.3;
      var current = null;
      targets.forEach(function (t, i) {
        if (t && t.getBoundingClientRect().top + y <= marker) { current = links[i]; }
      });
      if (y + win.innerHeight >= root.scrollHeight - 4 && y > 50) { current = links[links.length - 1]; }
      setActive(current);
    }
    win.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; (win.requestAnimationFrame || setTimeout)(computeActive, 16); }
    }, { passive: true });
    computeActive();

    // Якорь на элемент внутри свёрнутой вкладки: сначала раскрываем вкладку
    activateTabFor = function (el) {
      var panel = el.closest && el.closest(".tabs__panel");
      while (panel) {
        var tab = doc.querySelector('[role="tab"][aria-controls="' + panel.id + '"]');
        if (tab && tab.getAttribute("aria-selected") !== "true") { tab.click(); }
        panel = panel.parentElement && panel.parentElement.closest(".tabs__panel");
      }
    };

    doc.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a || a.hasAttribute("data-open-booking") || a.classList.contains("skip-link")) { return; }
      var id = a.getAttribute("href").slice(1);
      if (!id || id === "top") { return; } // логотип обрабатывается отдельно
      var target = doc.getElementById(id);
      if (!target) { return; }
      e.preventDefault();
      setMenu(false);
      activateTabFor(target);
      var screen = screenOf(target);
      var idx = links.indexOf(a);
      if (idx < 0) { idx = targets.indexOf(screen); }
      if (idx > -1) { setActive(links[idx]); }
      var dur = EC.scrollToSection(screen) || 0;
      navLockUntil = Date.now() + dur + 300;
      try { history.replaceState(null, "", "#" + id); } catch (err) { /* file:// в части браузеров */ }
      EC.trackEvent("nav_click", { target: id });
    });

    // Логотип «МЦМГ» — всегда наверх страницы
    function goTop(e) {
      e.preventDefault();
      setMenu(false);
      setActive(null);
      navLockUntil = Date.now() + (smoothTo(0) || 0) + 300;
      try { history.replaceState(null, "", win.location.pathname + win.location.search); } catch (err) { /* noop */ }
    }
    $$("#logo-home, [data-logo-home]").forEach(function (el) { el.addEventListener("click", goTop); });

    // Хеш при загрузке
    if (win.location.hash && win.location.hash.length > 1) {
      var initial = doc.getElementById(win.location.hash.slice(1));
      if (initial) {
        win.addEventListener("load", function () {
          setTimeout(function () { activateTabFor(initial); jumpTo(0); EC.scrollToSection(screenOf(initial)); }, 60);
        });
      }
    }
  })();

  /* ---------- 3. Табы (ARIA, клавиатура) + плавное раскрытие grid-rows 0fr → 1fr ---------- */
  function setPanelState(panel, on) {
    if (!panel) { return; }
    clearTimeout(panel._settle);
    panel.classList.toggle("is-active", on);
    if (on) {
      panel.removeAttribute("inert");
      panel.removeAttribute("aria-hidden");
      panel._settle = setTimeout(function () { panel.classList.add("is-settled"); }, reduceMotion ? 0 : 480);
    } else {
      panel.classList.remove("is-settled");
      panel.setAttribute("inert", "");
      panel.setAttribute("aria-hidden", "true");
    }
  }
  function initTabs(container) {
    var tabs = $$('[role="tab"]', container).filter(function (t) { return t.closest("[data-tabs]") === container; });
    var prefix = container.getAttribute("data-goal-prefix") || "tab";
    function select(tab, focus, track) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.setAttribute("tabindex", on ? "0" : "-1");
        setPanelState(doc.getElementById(t.getAttribute("aria-controls")), on);
      });
      if (focus) { tab.focus(); }
      if (track) { EC.trackEvent(prefix + "_switch", { tab: tab.id }); }
    }
    tabs.forEach(function (t) {
      var panel = doc.getElementById(t.getAttribute("aria-controls"));
      if (panel && t.getAttribute("aria-selected") !== "true") { setPanelState(panel, false); }
    });
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () {
        if (tab.getAttribute("aria-selected") === "true") { return; }
        select(tab, false, true);
      });
      tab.addEventListener("keydown", function (e) {
        var idx = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") { idx = (i + 1) % tabs.length; }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") { idx = (i - 1 + tabs.length) % tabs.length; }
        if (e.key === "Home") { idx = 0; }
        if (e.key === "End") { idx = tabs.length - 1; }
        if (idx !== null) { e.preventDefault(); select(tabs[idx], true, true); }
      });
    });
  }
  $$("[data-tabs]").forEach(initTabs);

  /* ---------- 4. Сравнение методов ---------- */
  (function compare() {
    var table = $(".compare-table");
    var btns = $$("[data-criterion-btn]");
    if (!table) { return; }
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var c = btn.getAttribute("data-criterion-btn");
        btns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        table.classList.toggle("is-filtered", c !== "all");
        $$("tbody tr[data-criterion]", table).forEach(function (tr) {
          tr.classList.toggle("is-hl", tr.getAttribute("data-criterion") === c);
        });
        EC.trackEvent("compare_filter", { criterion: c });
      });
    });
  })();

  /* ---------- 5. Карта проезда ---------- */
  (function routeMap() {
    var map = $("#route-map");
    if (!map) { return; }
    var info = $("#map-info");
    var link = $("#map-route-link");
    var COORDS = "55.777700%2C37.583600";
    var MODES = {
      walk: { rtt: "pd", text: "<strong>Пешком от метро:</strong> выход из м. «Белорусская» к ул. Бутырский Вал, далее 250 м по правой стороне улицы — 3 минуты." },
      car: { rtt: "auto", text: "<strong>На автомобиле:</strong> по Ленинградскому проспекту или ТТК до пл. Тверская Застава, далее по ул. Бутырский Вал. Въезд в подземный паркинг — сразу за зданием клиники, 60 мест." },
      mcd: { rtt: "mt", text: "<strong>С вокзала МЦД:</strong> поезда МЦД-1 (Одинцово — Лобня) и МЦД-4 (Апрелевка — Железнодорожный) прибывают на Белорусский вокзал. Через подземный переход к ул. Бутырский Вал — 4 минуты, 300 м." }
    };
    var HOTSPOTS = {
      metro: "<strong>м. «Белорусская»</strong> — пересадка Кольцевой и Замоскворецкой линий. Выход к ул. Бутырский Вал и Белорусскому вокзалу.",
      vokzal: "<strong>Белорусский вокзал</strong> — станции МЦД-1 и МЦД-4, аэроэкспресс в Шереметьево. До клиники 4 минуты пешком.",
      parking: "<strong>Подземный паркинг</strong> на 60 мест, въезд с ул. Бутырский Вал. Для пациентов — бесплатно на время визита. В день операции за руль садиться нельзя.",
      clinic: "<strong>Московский центр микрохирургии глаза</strong> — ул. Бутырский Вал, д. 5, 2 этаж. Пн–пт 8:00–21:00, сб–вс 9:00–18:00."
    };
    function setMode(mode) {
      map.setAttribute("data-mode", mode);
      $$("[data-map-mode]", map).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-map-mode") === mode ? "true" : "false"); });
      info.innerHTML = MODES[mode].text;
      link.setAttribute("href", "https://yandex.ru/maps/?rtext=~" + COORDS + "&rtt=" + MODES[mode].rtt);
    }
    $$("[data-map-mode]", map).forEach(function (b) {
      b.addEventListener("click", function () {
        setMode(b.getAttribute("data-map-mode"));
        EC.trackEvent("map_mode", { mode: b.getAttribute("data-map-mode") });
      });
    });
    $$("[data-hotspot]", map).forEach(function (h) {
      function activate() {
        info.innerHTML = HOTSPOTS[h.getAttribute("data-hotspot")];
        EC.trackEvent("map_hotspot", { point: h.getAttribute("data-hotspot") });
      }
      h.addEventListener("click", activate);
      h.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); } });
    });
    setMode("walk");
  })();

  /* ---------- 6. Модальные окна: плавное открытие/закрытие, размытие фона, блокировка прокрутки ---------- */
  var stack = [];
  var supportsGutter = win.CSS && CSS.supports && CSS.supports("scrollbar-gutter", "stable");
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var CLOSE_MS = 320;

  function lockScroll() {
    if (root.classList.contains("is-locked")) { return; }
    if (!supportsGutter) {
      var sw = win.innerWidth - root.clientWidth;
      if (sw > 0) { doc.body.style.paddingRight = sw + "px"; }
    }
    root.classList.add("is-locked");
  }
  function unlockScroll() {
    root.classList.remove("is-locked");
    doc.body.style.paddingRight = "";
  }

  EC.openModal = function (id, opts) {
    var modal = doc.getElementById(id);
    if (!modal || modal.classList.contains("is-open")) { return; }
    opts = opts || {};
    clearTimeout(modal._closeTimer);
    stack.push({ modal: modal, focus: doc.activeElement });
    modal.style.zIndex = String(300 + stack.length);
    modal.removeAttribute("inert");
    modal.setAttribute("aria-hidden", "false");
    lockScroll();
    EC.hideToast(); // тост не перекрывает окно
    void modal.offsetWidth; // старт CSS-перехода
    modal.classList.add("is-open");
    var focusEl = opts.focus ? $(opts.focus, modal) : null;
    setTimeout(function () {
      var el = focusEl || $(".modal__close", modal);
      try { el.focus({ preventScroll: true }); } catch (e) { if (el) { el.focus(); } }
    }, 60);
  };

  EC.closeModal = function (target, reason, done) {
    var modal = typeof target === "string" ? doc.getElementById(target) : target;
    if (!modal || !modal.classList.contains("is-open")) { if (done) { done(); } return; }
    modal.classList.remove("is-open"); // плавное затухание: opacity + transform панели
    var entry = null;
    stack = stack.filter(function (s) { if (s.modal === modal) { entry = s; return false; } return true; });
    if (modal.id === "booking-modal") { EC.trackEvent("booking_close", { reason: reason || "api" }); }
    modal._closeTimer = setTimeout(function () {
      modal.setAttribute("aria-hidden", "true");
      modal.setAttribute("inert", "");
      if (!stack.length) { unlockScroll(); }
      if (entry && entry.focus && entry.focus.focus && !done) {
        try { entry.focus.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      }
      if (done) { done(); }
    }, reduceMotion ? 0 : CLOSE_MS);
  };

  function topModal() { return stack.length ? stack[stack.length - 1].modal : null; }

  doc.addEventListener("click", function (e) {
    var opener = e.target.closest("[data-open-modal]");
    if (opener) { e.preventDefault(); EC.openModal(opener.getAttribute("data-open-modal")); return; }
    var closer = e.target.closest("[data-close-modal]");
    if (closer) { EC.closeModal(closer.closest(".modal"), "close_button"); return; }
    if (e.target.hasAttribute && e.target.hasAttribute("data-modal-overlay")) { EC.closeModal(e.target.closest(".modal"), "overlay"); return; }
    if (e.target.classList && e.target.classList.contains("modal")) { EC.closeModal(e.target, "overlay"); }
  });
  doc.addEventListener("keydown", function (e) {
    var m = topModal();
    if (!m) { if (e.key === "Escape") { setMenu(false); } return; }
    if (e.key === "Escape") { e.preventDefault(); EC.closeModal(m, "escape"); return; }
    if (e.key === "Tab") { // ловушка фокуса
      var items = $$(FOCUSABLE, m).filter(function (el) { return el.offsetParent !== null; });
      if (!items.length) { return; }
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- 7. Истории пациентов ---------- */
  (function stories() {
    var btns = $$("[data-story-filter]");
    var items = $$(".story[data-cat]");
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var f = btn.getAttribute("data-story-filter");
        btns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        items.forEach(function (it) { it.hidden = !(f === "all" || it.getAttribute("data-cat") === f); });
        EC.trackEvent("stories_filter", { filter: f });
      });
    });
  })();

  /* ---------- 8. Экспресс-тест зрения ---------- */
  (function visionTest() {
    var box = $("#vtest");
    if (!box) { return; }
    var q = $("#vtest-question");
    var answersBox = $("#vtest-answers");
    var resultBox = $("#vtest-result");
    var labels = $$("[data-vstep-label]", box);
    var frames = { star: $('[data-vframe="star"]', box), duo: $('[data-vframe="duo"]', box) };
    var stage = 0;
    var res = {};
    var STAGES = [
      { frame: "star", q: "Закройте <strong>левый</strong> глаз ладонью, без очков и линз. Все лучи выглядят одинаково чёрными и чёткими?",
        a: [["even", "Да, все одинаковые"], ["uneven", "Часть лучей бледнее или размыта"]] },
      { frame: "star", q: "Теперь закройте <strong>правый</strong> глаз. Все лучи выглядят одинаково чёрными и чёткими?",
        a: [["even", "Да, все одинаковые"], ["uneven", "Часть лучей бледнее или размыта"]] },
      { frame: "duo", q: "Смотрите двумя глазами в привычной коррекции. На каком фоне знаки выглядят чётче и контрастнее?",
        a: [["red", "На красном"], ["green", "На зелёном"], ["equal", "Одинаково"]] }
    ];

    function renderStage() {
      var s = STAGES[stage];
      frames.star.hidden = s.frame !== "star";
      frames.duo.hidden = s.frame !== "duo";
      q.innerHTML = s.q;
      answersBox.innerHTML = "";
      s.a.forEach(function (pair) {
        var b = doc.createElement("button");
        b.type = "button";
        b.className = "btn btn--ghost";
        b.setAttribute("data-vanswer", pair[0]);
        b.textContent = pair[1];
        answersBox.appendChild(b);
      });
      labels.forEach(function (l, i) {
        l.classList.toggle("is-active", i === stage);
        l.classList.toggle("is-done", i < stage);
      });
    }

    function li(text) { return '<li><svg class="icon"><use href="#i-eye"/></svg><span>' + text + "</span></li>"; }

    function finish() {
      var items = [];
      var astigEyes = [];
      if (res[0] === "uneven") { astigEyes.push("правом"); }
      if (res[1] === "uneven") { astigEyes.push("левом"); }
      items.push(astigEyes.length
        ? li("Неравномерная чёткость лучей в " + astigEyes.join(" и ") + " глазу — возможный признак астигматизма.")
        : li("Лучи выглядят равномерно — явных признаков астигматизма на экранном тесте нет."));
      items.push({
        red: li("Знаки чётче на красном — возможна близорукость или недостаточная коррекция текущих очков/линз."),
        green: li("Знаки чётче на зелёном — возможна дальнозоркость или избыточная коррекция очков/линз."),
        equal: li("Баланс красного и зелёного — текущая коррекция близка к оптимальной.")
      }[res[2]]);
      var flagged = astigEyes.length || res[2] !== "equal";
      // Результат теста передаётся в форму записи
      EC.vtestSummary = [
        "звезда: прав. " + (res[0] === "uneven" ? "неравномерно" : "равномерно") + ", лев. " + (res[1] === "uneven" ? "неравномерно" : "равномерно"),
        "дуохром: " + ({ red: "чётче на красном", green: "чётче на зелёном", equal: "баланс" }[res[2]])
      ].join("; ");
      resultBox.innerHTML =
        "<h3>" + (flagged ? "Есть повод пройти аппаратную диагностику" : "Экранный тест без явных отклонений") + "</h3>" +
        "<ul>" + items.join("") + "</ul>" +
        '<p class="footnote">Экранная проверка не заменяет аппаратную кератотопографию и осмотр офтальмолога.</p>' +
        '<div class="btn-row"><a class="btn btn--primary" href="#booking" data-open-booking data-place="vtest" data-goal="vtest_book">Записаться на диагностику</a>' +
        '<button class="btn btn--ghost" type="button" id="vtest-restart">Пройти заново</button></div>';
      resultBox.hidden = false;
      answersBox.hidden = true;
      q.hidden = true;
      labels.forEach(function (l) { l.classList.remove("is-active"); l.classList.add("is-done"); });
      EC.trackEvent("vision_test_complete", { astig_right: res[0], astig_left: res[1], duochrome: res[2] });
    }

    answersBox.addEventListener("click", function (e) {
      var b = e.target.closest("[data-vanswer]");
      if (!b) { return; }
      res[stage] = b.getAttribute("data-vanswer");
      if (stage === 0) { EC.trackEvent("vision_test_start", {}); }
      stage += 1;
      if (stage < STAGES.length) { renderStage(); } else { finish(); }
    });
    resultBox.addEventListener("click", function (e) {
      if (e.target.closest("#vtest-restart")) {
        stage = 0; res = {}; EC.vtestSummary = "";
        resultBox.hidden = true; answersBox.hidden = false; q.hidden = false;
        renderStage();
      }
    });
    renderStage();
  })();

  /* ---------- 9. FAQ ---------- */
  $$(".faq__q").forEach(function (btn) {
    var panel = doc.getElementById(btn.getAttribute("aria-controls"));
    function setOpen(open) {
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (!panel) { return; }
      panel.classList.toggle("is-open", open);   // grid-template-rows 0fr → 1fr + opacity
      if (open) { panel.removeAttribute("inert"); } else { panel.setAttribute("inert", ""); }
    }
    setOpen(btn.getAttribute("aria-expanded") === "true");
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") !== "true";
      setOpen(open);
      if (open) { EC.trackEvent("faq_open", { q: btn.id }); }
    });
  });

  /* ---------- 10. Запись: модальный баннер + форма ---------- */
  (function booking() {
    var form = $("#booking-form");
    if (!form) { return; }
    var name = $("#f-name");
    var phone = $("#f-phone");
    var consent = $("#f-consent");
    var note = $("#booking-quiz-note");
    var chips = $$('input[name="method"]', form);
    var quizSummary = "";
    var quizMethod = "";

    function syncChips() { chips.forEach(function (c) { c.parentNode.classList.toggle("is-checked", c.checked); }); }
    chips.forEach(function (c) { c.addEventListener("change", function () { syncChips(); EC.trackEvent("form_method", { method: c.value }); }); });
    syncChips();
    function selectMethod(method) { chips.forEach(function (c) { c.checked = c.value === method; }); syncChips(); }

    function renderNote() {
      var lines = [];
      if (quizSummary) { lines.push("Квиз: " + quizSummary + " → " + EC.METHOD_NAMES[quizMethod] + "."); }
      if (EC.vtestSummary) { lines.push("Тест зрения: " + EC.vtestSummary + "."); }
      note.textContent = lines.join(" ");
      note.hidden = !lines.length;
      form.querySelector('input[name="quiz_method"]').value = quizMethod;
      form.querySelector('input[name="quiz_answers"]').value = quizSummary;
      form.querySelector('input[name="vtest_result"]').value = EC.vtestSummary || "";
    }

    EC.openBooking = function (opts) {
      opts = opts || {};
      if (opts.method) { selectMethod(opts.method); }
      if (opts.summary) { quizSummary = opts.summary; quizMethod = opts.method || ""; }
      EC.fillHiddenFields(form);
      renderNote();
      EC.openModal("booking-modal", { focus: finePointer ? "#f-name" : null });
      EC.trackEvent("booking_open", { place: opts.place || "", method: opts.method || "" });
    };
    // API квиза: передать параметры в запись
    EC.prefillForm = function (opts) { EC.openBooking({ method: opts.method, summary: opts.summary, place: "quiz" }); };

    doc.addEventListener("click", function (e) {
      var opener = e.target.closest("[data-open-booking]");
      if (opener) {
        e.preventDefault();
        setMenu(false);
        EC.openBooking({ place: opener.getAttribute("data-place") || "" });
        return;
      }
      var b = e.target.closest("[data-book-method]");
      if (b) {
        e.preventDefault();
        EC.openBooking({ method: b.getAttribute("data-book-method"), place: b.getAttribute("data-place") || "" });
      }
    });

    // Маска телефона +7 (___) ___-__-__
    function digitsOf(v) {
      var d = v.replace(/\D/g, "");
      if (d.charAt(0) === "8") { d = "7" + d.slice(1); }
      if (d.charAt(0) !== "7") { d = "7" + d; }
      return d.slice(0, 11);
    }
    function formatPhone(v) {
      var d = digitsOf(v).slice(1);
      var out = "+7";
      if (d.length) { out += " (" + d.slice(0, 3); }
      if (d.length >= 3) { out += ")"; }
      if (d.length > 3) { out += " " + d.slice(3, 6); }
      if (d.length > 6) { out += "-" + d.slice(6, 8); }
      if (d.length > 8) { out += "-" + d.slice(8, 10); }
      return out;
    }
    phone.addEventListener("input", function () {
      var raw = phone.value;
      if (raw === "" || raw === "+") { return; }
      phone.value = formatPhone(raw);
    });
    phone.addEventListener("focus", function () { if (!phone.value) { phone.value = "+7 ("; } });
    phone.addEventListener("blur", function () { if (phone.value === "+7 (" || phone.value === "+7") { phone.value = ""; } });

    function setError(input, errId, msg) {
      var el = doc.getElementById(errId);
      if (el) { el.textContent = msg || ""; }
      if (input) { input.setAttribute("aria-invalid", msg ? "true" : "false"); }
      return !msg;
    }
    function validate() {
      var ok = true;
      ok = setError(name, "f-name-error", name.value.trim().length < 2 ? "Укажите имя — минимум 2 буквы" : "") && ok;
      ok = setError(phone, "f-phone-error", digitsOf(phone.value).length !== 11 ? "Введите телефон полностью: +7 и 10 цифр" : "") && ok;
      ok = setError(consent, "f-consent-error", !consent.checked ? "Нужно согласие на обработку персональных данных" : "") && ok;
      return ok;
    }
    [name, phone].forEach(function (i) { i.addEventListener("input", function () { if (i.getAttribute("aria-invalid") === "true") { validate(); } }); });
    consent.addEventListener("change", function () { if (consent.checked) { setError(consent, "f-consent-error", ""); } });

    function collect() {
      var data = {};
      $$("input, select", form).forEach(function (el) {
        if (!el.name) { return; }
        if ((el.type === "radio" || el.type === "checkbox") && !el.checked) { return; }
        data[el.name] = el.type === "checkbox" ? true : el.value;
      });
      data.created_at = new Date().toISOString();
      return data;
    }
    function saveLead(data) {
      var list;
      try { list = JSON.parse(EC.storage.get("ec_leads", "localStorage") || "[]"); } catch (e) { list = []; }
      list.push(data);
      EC.storage.set("ec_leads", JSON.stringify(list.slice(-20)), "localStorage");
    }
    function onSuccess(data) {
      var method = data.method && data.method !== "doctor" ? data.method : "";
      var tg = $("#success-tg");
      if (tg) { tg.setAttribute("href", EC.telegramLink("lead", method || "doctor")); }
      EC.closeModal("booking-modal", "submit", function () {
        form.reset();
        selectMethod("doctor");
        quizSummary = ""; quizMethod = "";
        ["f-name-error", "f-phone-error", "f-consent-error"].forEach(function (id) { setError(null, id, ""); });
        renderNote();
        EC.openModal("success-modal");
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      EC.fillHiddenFields(form);
      renderNote();
      if (!validate()) {
        var firstBad = $('[aria-invalid="true"]', form);
        if (firstBad) { firstBad.focus(); }
        EC.trackEvent("form_invalid", {});
        return;
      }
      var data = collect();
      EC.trackEvent("form_submit", { method: data.method, quiz_method: data.quiz_method || "", vtest: data.vtest_result ? "yes" : "no", time: data.time });
      saveLead(data);
      var endpoint = EC.config.formEndpoint;
      if (endpoint && win.fetch && win.location.protocol !== "file:") {
        var submitBtn = $('button[type="submit"]', form);
        submitBtn.disabled = true;
        win.fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
          .then(function () { onSuccess(data); })
          .catch(function () { onSuccess(data); }) // заявка уже сохранена локально + Telegram в модалке
          .then(function () { submitBtn.disabled = false; });
      } else {
        onSuccess(data);
      }
    });
  })();

  /* ---------- 11. Тактильное «прожатие» (Material 3): pointer-события + ripple ---------- */
  (function press() {
    var PRESS = ".btn, .chip, .tabs__tab, .faq__q, .option, .nav__list a, .logo, .theme-toggle, .burger, .modal__close, .switch, .geo-badge, .link-arrow, .header__phone";
    var RIPPLE = ".btn, .chip, .tabs__tab, .faq__q, .nav__list a, .burger, .modal__close, .option, .geo-badge";
    var MIN_PRESS = 105; // мс — короткий тап успевает дойти до полного вдавливания за 95 мс перед возвратом
    var current = null, startedAt = 0;

    function ripple(el, x, y) {
      if (reduceMotion || !el.matches(RIPPLE)) { return; }
      var host = el.classList.contains("option") ? el.querySelector(":scope > span") : el;
      if (!host) { return; }
      var prev = host.querySelector(":scope > .ripple");
      if (prev) { host.removeChild(prev); }
      var r = host.getBoundingClientRect();
      var s = doc.createElement("span");
      s.className = "ripple";
      s.style.setProperty("--rx", (x == null ? 50 : Math.round(((x - r.left) / (r.width || 1)) * 100)) + "%");
      s.style.setProperty("--ry", (y == null ? 50 : Math.round(((y - r.top) / (r.height || 1)) * 100)) + "%");
      host.appendChild(s);
      s.addEventListener("animationend", function () { if (s.parentNode) { s.parentNode.removeChild(s); } });
      setTimeout(function () { if (s.parentNode) { s.parentNode.removeChild(s); } }, 950);
    }
    function release() {
      if (!current) { return; }
      var el = current;
      current = null;
      var wait = Math.max(0, MIN_PRESS - (Date.now() - startedAt));
      setTimeout(function () { el.classList.remove("is-pressed"); }, wait);
    }
    doc.addEventListener("pointerdown", function (e) {
      if (e.button > 0) { return; }
      var el = e.target.closest ? e.target.closest(PRESS) : null;
      if (!el || el.disabled) { return; }
      release();
      current = el;
      startedAt = Date.now();
      el.classList.add("is-pressed");
      ripple(el, e.clientX, e.clientY);
    }, { passive: true });
    ["pointerup", "pointercancel", "dragstart"].forEach(function (t) { doc.addEventListener(t, release, { passive: true }); });
    win.addEventListener("blur", release);
    doc.addEventListener("pointerleave", release, { passive: true });
    // Клавиатура: Enter / Space дают тот же отклик
    doc.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") { return; }
      var el = doc.activeElement && doc.activeElement.closest ? doc.activeElement.closest(PRESS) : null;
      if (!el || e.repeat) { return; }
      el.classList.add("is-pressed");
      ripple(el, null, null);
      setTimeout(function () { el.classList.remove("is-pressed"); }, 130);
    });
  })();

  /* ---------- 12. Контент виден сразу: без отложенного появления (якорная навигация показывает раздел целиком) ---------- */

  root.setAttribute("data-js-ready", "true");
})(window.EyeClinic = window.EyeClinic || {}, window, document);

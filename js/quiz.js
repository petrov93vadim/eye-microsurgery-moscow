/*!
 * quiz.js — 4-шаговый квиз подбора метода лазерной коррекции зрения.
 * Ориентировочные показания: SMILE до −10 D / астигм. до −5 D; Femto-LASIK до −15 D и до +6 D; ФРК — тонкая роговица.
 * Результат передаётся в форму записи через EC.prefillForm().
 */
(function (EC, win, doc) {
  "use strict";

  var form = doc.getElementById("quiz-form");
  if (!form) { return; }

  var TOTAL = 4;
  var STATE_KEY = "ec_quiz";
  var steps = form.querySelectorAll(".quiz__step");
  var prevBtn = doc.getElementById("quiz-prev");
  var nextBtn = doc.getElementById("quiz-next");
  var bar = doc.getElementById("quiz-bar");
  var counter = doc.getElementById("quiz-counter");
  var resultBox = doc.getElementById("quiz-result");
  var navBox = prevBtn.parentNode;
  var current = 1;
  var started = false;
  var lastResult = null;

  var LABELS = {
    q1: { low: "до −3 D", mid: "−3…−6 D", high: "−6…−10 D", xhigh: "сильнее −10 D", plus: "дальнозоркость", unknown: "диоптрии не знаю" },
    q2: { none: "без астигматизма", low: "астигматизм до 3 D", high: "астигматизм > 3 D", unknown: "астигматизм не знаю" },
    q3: { ok: "роговица в норме", thin: "тонкая роговица", dry: "сухость от линз", unknown: "роговица — не знаю" },
    q4: { contact: "контактный спорт", swim: "плавание и бег", screen: "экран и вождение ночью", normal: "обычный ритм" }
  };

  function answers() {
    var a = {};
    ["q1", "q2", "q3", "q4"].forEach(function (q) {
      var checked = form.querySelector('input[name="' + q + '"]:checked');
      a[q] = checked ? checked.value : null;
    });
    return a;
  }

  /* ---------- Скоринг ---------- */
  EC.scoreQuiz = function (a) {
    var s = { smile: 0, femto: 0, prk: 0 };
    var blocked = {};
    var reasons = { smile: [], femto: [], prk: [] };

    switch (a.q1) {
      case "low": s.smile += 2; s.femto += 2; s.prk += 2; break;
      case "mid": s.smile += 3; s.femto += 2; s.prk += 1; reasons.smile.push("Диапазон −3…−6 D — оптимальный для ReLEx SMILE"); break;
      case "high": s.smile += 3; s.femto += 2; s.prk -= 2; reasons.smile.push("ReLEx SMILE корректирует близорукость до −10 D"); break;
      case "xhigh": s.femto += 4; blocked.smile = true; blocked.prk = true; reasons.femto.push("Femto-LASIK работает с близорукостью до −15 D"); break;
      case "plus": s.femto += 4; s.prk += 1; blocked.smile = true; reasons.femto.push("Femto-LASIK корректирует дальнозоркость до +6 D"); break;
      default: s.smile += 1; s.femto += 1; s.prk += 1;
    }
    switch (a.q2) {
      case "low": s.smile += 1; s.femto += 1; s.prk += 1; break;
      case "high": s.femto += 3; s.prk -= 2; reasons.femto.push("Сложный астигматизм — сильная сторона Amaris 1050RS с 7D-трекингом"); break;
      default: break;
    }
    switch (a.q3) {
      case "ok": s.smile += 1; break;
      case "thin": s.prk += 5; s.femto -= 3; reasons.prk.push("При тонкой роговице безопаснее поверхностная коррекция без лоскута"); break;
      case "dry": s.smile += 3; s.prk += 1; s.femto -= 1; reasons.smile.push("Микродоступ 2–4 мм минимально затрагивает нервы роговицы — ниже риск сухости"); break;
      default: break;
    }
    switch (a.q4) {
      case "contact": s.smile += 2; s.prk += 2; s.femto -= 2; reasons.smile.push("Нет лоскута — подходит для контактного спорта"); reasons.prk.push("Без лоскута и разреза — подходит для единоборств"); break;
      case "swim": s.smile += 2; s.prk += 1; reasons.smile.push("Бассейн — уже через 2 недели"); break;
      case "screen": s.smile += 2; s.femto += 1; reasons.smile.push("К работе за экраном — на 1–2 день"); reasons.femto.push("Оптическая зона рассчитывается под ночное вождение"); break;
      default: s.femto += 1; s.smile += 1; break;
    }

    var order = ["smile", "femto", "prk"]; // приоритет при равенстве
    var ranked = order
      .filter(function (m) { return !blocked[m]; })
      .sort(function (x, y) { return (s[y] - s[x]) || (order.indexOf(x) - order.indexOf(y)); });

    var best = ranked[0] || "femto";
    var alt = ranked[1] || null;
    var why = reasons[best].slice(0, 3);
    if (!why.length) {
      why.push({
        smile: "Щадящий метод без лоскута с быстрым восстановлением",
        femto: "Универсальный метод с широким диапазоном коррекции",
        prk: "Поверхностная коррекция без лоскута и разреза"
      }[best]);
    }
    why.push("Зрительный комфорт — " + (best === "prk" ? "через 3–5 дней" : "уже на следующий день"));
    return { method: best, alt: alt, scores: s, reasons: why };
  };

  /* ---------- UI ---------- */
  function showStep(n) {
    current = n;
    Array.prototype.forEach.call(steps, function (fs) {
      fs.hidden = +fs.getAttribute("data-step") !== n;
    });
    bar.style.width = (n / TOTAL) * 100 + "%";
    counter.textContent = "Шаг " + n + " из " + TOTAL;
    prevBtn.disabled = n === 1;
    nextBtn.innerHTML = (n === TOTAL ? "Показать результат" : "Далее") + '<svg class="icon"><use href="#i-arrow"/></svg>';
    var hasAnswer = !!form.querySelector('input[name="q' + n + '"]:checked');
    nextBtn.disabled = !hasAnswer;
  }

  function save() {
    EC.storage.set(STATE_KEY, JSON.stringify({ a: answers(), step: current, done: !resultBox.hidden }));
  }

  function showResult(silent) {
    var a = answers();
    var r = EC.scoreQuiz(a);
    lastResult = { result: r, answers: a };
    var price = EC.PRICES[r.method];

    doc.getElementById("quiz-method").textContent = EC.METHOD_NAMES[r.method];
    var list = doc.getElementById("quiz-reasons");
    list.innerHTML = "";
    r.reasons.forEach(function (text) {
      var li = doc.createElement("li");
      li.innerHTML = '<svg class="icon"><use href="#i-check"/></svg>';
      var span = doc.createElement("span");
      span.textContent = text;
      li.appendChild(span);
      list.appendChild(li);
    });
    doc.getElementById("quiz-price").textContent = EC.rub(price);
    doc.getElementById("quiz-monthly").textContent = "или " + EC.rub(EC.monthly(price)) + "/мес. в рассрочку без переплат · вычет до " + EC.rub(EC.taxRefund(price));
    doc.getElementById("quiz-alt").textContent = r.alt
      ? "Альтернатива: " + EC.METHOD_NAMES[r.alt] + " — " + EC.rub(EC.PRICES[r.alt]) + ". Хирург сравнит оба варианта на диагностике."
      : "Хирург подтвердит метод по данным кератотопографии и пахиметрии.";

    Array.prototype.forEach.call(steps, function (fs) { fs.hidden = true; });
    navBox.hidden = true;
    counter.textContent = "Готово";
    bar.style.width = "100%";
    resultBox.hidden = false;
    if (!silent) { EC.trackEvent("quiz_complete", { method: r.method, alt: r.alt || "" }); }
    save();
  }

  function summary(a) {
    return ["q1", "q2", "q3", "q4"].map(function (q) { return a[q] ? LABELS[q][a[q]] : ""; }).filter(Boolean).join(", ");
  }

  form.addEventListener("change", function (e) {
    if (!e.target || e.target.type !== "radio") { return; }
    if (!started) { started = true; EC.trackEvent("quiz_start", {}); }
    var stepNum = +e.target.name.slice(1);
    EC.trackEvent("quiz_step_" + stepNum, { answer: e.target.value });
    nextBtn.disabled = false;
    save();
    // автопереход для скорости на мобильных
    setTimeout(function () {
      if (stepNum === current) { if (current < TOTAL) { showStep(current + 1); } else { showResult(); } save(); }
    }, 260);
  });

  nextBtn.addEventListener("click", function () {
    if (current < TOTAL) { showStep(current + 1); } else { showResult(); }
    save();
  });
  prevBtn.addEventListener("click", function () {
    if (current > 1) { showStep(current - 1); save(); }
  });
  doc.getElementById("quiz-restart").addEventListener("click", function () {
    form.reset();
    resultBox.hidden = true;
    navBox.hidden = false;
    lastResult = null;
    showStep(1);
    save();
  });
  doc.getElementById("quiz-to-form").addEventListener("click", function () {
    if (!lastResult) { return; }
    if (typeof EC.prefillForm === "function") {
      EC.prefillForm({
        method: lastResult.result.method,
        summary: summary(lastResult.answers),
        answers: lastResult.answers
      });
    }
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); });

  /* ---------- Восстановление состояния ---------- */
  (function restore() {
    var saved;
    try { saved = JSON.parse(EC.storage.get(STATE_KEY) || "null"); } catch (e) { saved = null; }
    if (saved && saved.a) {
      Object.keys(saved.a).forEach(function (q) {
        if (!saved.a[q]) { return; }
        var input = form.querySelector('input[name="' + q + '"][value="' + saved.a[q] + '"]');
        if (input) { input.checked = true; }
      });
      if (saved.done && answers().q4) { started = true; showResult(true); return; }
      showStep(Math.min(Math.max(saved.step || 1, 1), TOTAL));
      return;
    }
    showStep(1);
  })();

  EC.getQuizResult = function () { return lastResult; };
})(window.EyeClinic = window.EyeClinic || {}, window, document);

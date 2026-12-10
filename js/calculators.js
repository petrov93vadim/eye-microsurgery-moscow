/*!
 * calculators.js — тарифы (вычет 13% / рассрочка без переплат) и калькулятор окупаемости.
 * Единый источник цен: EC.PRICES. Вычет — социальный, код услуги 01 (лимит 150 000 ₽).
 */
(function (EC, win, doc) {
  "use strict";

  EC.PRICES = { prk: 89000, femto: 149000, smile: 199000, diag: 3500 };
  EC.METHOD_NAMES = { prk: "ФРК", femto: "Femto-LASIK", smile: "ReLEx SMILE", doctor: "Подобрать с врачом" };
  EC.TAX = { rate: 0.13, cap: 150000 };
  EC.INSTALLMENT_MONTHS = 12;

  var nf = (win.Intl && Intl.NumberFormat) ? new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }) : null;
  EC.fmt = function (n) {
    var v = Math.round(n);
    // неразрывный пробел как разделитель разрядов
    return (nf ? nf.format(v) : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ")).replace(/\s/g, "\u00A0");
  };
  EC.rub = function (n) { return EC.fmt(n) + "\u00A0₽"; };
  EC.taxRefund = function (price) { return Math.round(Math.min(price, EC.TAX.cap) * EC.TAX.rate); };
  EC.monthly = function (price) { return Math.ceil(price / EC.INSTALLMENT_MONTHS); };

  EC.plural = function (n, one, few, many) {
    var mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) { return one; }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) { return few; }
    return many;
  };

  /* ---------- Тарифные карточки ---------- */
  function initPrices() {
    var taxToggle = doc.getElementById("toggle-tax");
    var instToggle = doc.getElementById("toggle-installment");
    var cards = doc.querySelectorAll(".price-card[data-method]");
    if (!taxToggle || !instToggle || !cards.length) { return; }

    function render(animate) {
      var withTax = taxToggle.checked;
      var withInst = instToggle.checked;
      Array.prototype.forEach.call(cards, function (card) {
        var method = card.getAttribute("data-method");
        var price = EC.PRICES[method];
        var refund = EC.taxRefund(price);
        var net = price - refund;
        var activePrice = withTax ? net : price;
        var main = card.querySelector("[data-price-main]");
        var sub = card.querySelector("[data-price-sub]");
        var note = card.querySelector("[data-price-note]");
        var mainText, subText, noteText = "";

        if (withInst) {
          mainText = EC.rub(EC.monthly(activePrice)) + "/мес.";
          subText = withTax
            ? "Рассрочка без переплат на 12 мес. · полная стоимость операции на глаза — " + EC.rub(price) + " (" + EC.rub(net) + " с вычетом)"
            : "Рассрочка без переплат на 12 мес. · полная стоимость операции на глаза — " + EC.rub(price);
        } else {
          mainText = EC.rub(activePrice);
          subText = "Цена за полную стоимость операции на глаза";
        }
        if (withTax) {
          noteText = "Итого после вычета 13%";
        }

        clearTimeout(main._animTimer);
        if (animate && main.textContent !== mainText) {
          main.classList.add("is-updating");
          main._animTimer = setTimeout(function () {
            main.textContent = mainText;
            main.classList.remove("is-updating");
          }, 160);
        } else {
          main.classList.remove("is-updating");
          main.textContent = mainText;
        }
        sub.textContent = subText;
        note.textContent = noteText;
        note.hidden = !withTax;
      });
    }

    taxToggle.addEventListener("change", function () {
      render(true);
      EC.trackEvent("price_toggle_tax", { state: taxToggle.checked ? "on" : "off" });
    });
    instToggle.addEventListener("change", function () {
      render(true);
      EC.trackEvent("price_toggle_installment", { state: instToggle.checked ? "on" : "off" });
    });
    render(false);
  }

  /* ---------- Калькулятор окупаемости ---------- */
  function initPayback() {
    var form = doc.getElementById("payback-form");
    if (!form) { return; }
    var ids = ["pb-lenses", "pb-solution", "pb-drops", "pb-glasses"];
    var inputs = ids.map(function (id) { return doc.getElementById(id); });
    var method = doc.getElementById("pb-method");
    var tax = doc.getElementById("pb-tax");
    var out = {
      months: doc.getElementById("pb-months"),
      monthsWord: doc.getElementById("pb-months-word"),
      monthly: doc.getElementById("pb-monthly"),
      save5: doc.getElementById("pb-save5"),
      save10: doc.getElementById("pb-save10"),
      barLenses: doc.getElementById("pb-bar-lenses"),
      barOp: doc.getElementById("pb-bar-op"),
      barLensesVal: doc.getElementById("pb-bar-lenses-val"),
      barOpVal: doc.getElementById("pb-bar-op-val")
    };
    var tracked = false;

    function paintRange(input) {
      var min = +input.min, max = +input.max, val = +input.value;
      input.style.setProperty("--p", ((val - min) / (max - min || 1)) * 100 + "%");
      var o = doc.getElementById(input.id + "-out");
      if (o) { o.textContent = EC.rub(val); }
    }

    EC.calcPayback = function (values) {
      var monthlyCost = values.lenses + values.solution + values.drops + values.glasses / 12;
      var price = EC.PRICES[values.method];
      var net = price - (values.tax ? EC.taxRefund(price) : 0);
      var months = monthlyCost > 0 ? Math.ceil(net / monthlyCost) : Infinity;
      return {
        monthlyCost: monthlyCost,
        net: net,
        months: months,
        save5: monthlyCost * 60 - net,
        save10: monthlyCost * 120 - net,
        spend10: monthlyCost * 120
      };
    };

    function signedRub(v) { return (v < 0 ? "−" : "") + EC.rub(Math.abs(v)); }

    function render() {
      inputs.forEach(paintRange);
      var r = EC.calcPayback({
        lenses: +inputs[0].value, solution: +inputs[1].value, drops: +inputs[2].value, glasses: +inputs[3].value,
        method: method.value, tax: tax.checked
      });
      if (isFinite(r.months)) {
        out.months.textContent = r.months > 600 ? "50+" : String(r.months);
        out.monthsWord.textContent = r.months > 600 ? "лет" : EC.plural(r.months, "месяц", "месяца", "месяцев");
      } else {
        out.months.textContent = "—";
        out.monthsWord.textContent = "укажите расходы";
      }
      out.monthly.textContent = EC.rub(r.monthlyCost) + "/мес.";
      out.save5.textContent = signedRub(r.save5);
      out.save10.textContent = signedRub(r.save10);
      var max = Math.max(r.spend10, r.net, 1);
      out.barLenses.style.width = Math.max(2, (r.spend10 / max) * 100) + "%";
      out.barOp.style.width = Math.max(2, (r.net / max) * 100) + "%";
      out.barLensesVal.textContent = EC.rub(r.spend10);
      out.barOpVal.textContent = EC.rub(r.net);
      return r;
    }

    function onInput() {
      var r = render();
      if (!tracked) {
        tracked = true;
        EC.trackEvent("payback_calc", { method: method.value, months: r.months });
      }
    }

    inputs.forEach(function (i) { i.addEventListener("input", onInput); });
    method.addEventListener("change", onInput);
    tax.addEventListener("change", onInput);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    render();
  }

  initPrices();
  initPayback();
})(window.EyeClinic = window.EyeClinic || {}, window, document);

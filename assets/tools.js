/* Extracted from the DANRENS website theme - https://www.danrens.com/tools/ (MIT licensed). */
/* =====================================================================
   anrens-theme — engineering calculators
   One file, three tools. Each <form data-tool="…"> is wired up only if present.

   Units handled internally in SI + US customary, converted at the edges.

   Sources / rationale (also stated on-page):
   • Damper torque-loading factors: the four-way table (opposed / parallel blade
     × with / without low-leakage seals, at three pressure classes) published in
     actuator manufacturers' damper-actuator selection guides, e.g. Siemens
     document A6V12077765. Final selection must follow the damper maker's data.
   • Valve sizing: standard liquid equations  Q = Kv·√(Δp/SG)
     with Kv = 0.865·Cv (i.e. Cv = 1.156·Kv).
   • Hydronic flow:  P[kW] = Q[m³/h]·SG·cp[kJ/kg·K]·ΔT / 3.6, which reduces to
     the familiar  Q[m³/h] = P[kW] / (1.163 · ΔT)  for water.
   ===================================================================== */
(function () {
  'use strict';

  var IN_PER_MM = 1 / 25.4;
  var NM_PER_INLB = 1 / 8.8507458;
  var M3H_PER_GPM = 0.227125;
  var BAR_PER_PSI = 0.06894757;
  var KW_PER_RT = 3.516853;
  var KW_PER_BTUH = 0.0002930711;
  var KW_PER_KCALH = 0.001163;

  /* ---------- tiny helpers ---------- */
  function q(form, sel) { return form.querySelector(sel); }
  function num(form, name) {
    var el = q(form, '[name="' + name + '"]');
    if (!el) return NaN;
    var v = parseFloat(String(el.value).replace(',', '.'));
    return isFinite(v) ? v : NaN;
  }
  function radio(form, name) {
    var el = q(form, '[name="' + name + '"]:checked');
    return el ? el.value : '';
  }
  function setText(form, sel, txt) {
    var el = q(form, sel);
    if (el) el.textContent = txt;
  }
  /* Set a unit label on every matching element. Works for both <span> (text)
     and readonly <input> (value) — textContent does nothing on an input. */
  function setUnit(form, attr, txt) {
    [].forEach.call(form.querySelectorAll('[' + attr + ']'), function (el) {
      if (el.tagName === 'INPUT') el.value = txt;
      else el.textContent = txt;
    });
  }
  function fmt(n, sig) {
    if (!isFinite(n)) return '—';
    sig = sig || 3;
    var a = Math.abs(n);
    if (a === 0) return '0';
    if (a >= 1000) return n.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (a >= 100) return n.toFixed(1);
    if (a >= 10) return n.toFixed(sig === 3 ? 1 : 2);
    if (a >= 1) return n.toFixed(2);
    if (a >= 0.01) return n.toFixed(3);
    return n.toPrecision(2);
  }
  function nextStandard(value, series) {
    for (var i = 0; i < series.length; i++) {
      if (series[i] >= value - 1e-9) return series[i];
    }
    return null;
  }
  /* Range figures read badly through fmt() ("0–100.0 °C"), so trim them back
     to the whole numbers sensor datasheets actually print. */
  function fmtR(n) {
    if (!isFinite(n)) return '—';
    return String(Math.round(n * 100) / 100);
  }
  function tie(form) {
    function once() { run(form); }
    form.addEventListener('input', once);
    form.addEventListener('change', once);
    once();
  }
  function run(form) {
    var fn = form.getAttribute('data-tool');
    if (fn === 'damper') damper(form);
    else if (fn === 'valve') valve(form);
    else if (fn === 'flow') flow(form);
    else if (fn === 'signal') signal(form);
    else if (fn === 'sensor') sensor(form);
  }

  /* ===================================================================
     1) Damper actuator torque — rectangular multi-blade dampers only.

     Round / VAV dampers are deliberately NOT supported: they use a single
     blade on a central shaft, so the aerodynamic moment is M = Δp·(4/3)·r³
     (≈ 5.3 Nm for a 400 mm damper at 500 Pa) — an order of magnitude above
     what the tabulated per-area loadings give. Mapping round dampers onto
     that table would under-size the actuator, so we tell the user to size
     those from the damper maker's data instead.
     =================================================================== */
  var TORQUE_FACTOR = {
    'opposed|none': [3, 4.5, 6],
    'opposed|seal': [5, 7.5, 10],
    'parallel|none': [4, 6, 8],
    'parallel|seal': [7, 10.5, 14]
  };
  /* Common damper-actuator torque ratings. Starts at 2 Nm — the smallest rating
     damper actuators are normally offered in; 1 Nm parts are valve actuators. */
  var ACTUATOR_SERIES = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 80, 100, 120, 150, 200];

  function damper(form) {
    var inch = radio(form, 'units') === 'inch';
    // NOTE: 'blade' is a <select>, not a radio — :checked never matches a
    // select, so read its value directly.
    var bladeEl = q(form, '[name="blade"]');
    var blade = bladeEl && bladeEl.value ? bladeEl.value : 'opposed';
    var seals = q(form, '[name="seals"]') ? q(form, '[name="seals"]').value : 'none';
    var sf = num(form, 'sf');
    if (!isFinite(sf) || sf <= 0) sf = 1;

    // length unit suffixes
    [].forEach.call(form.querySelectorAll('[data-unit-len]'), function (el) {
      el.textContent = inch ? 'in' : 'mm';
    });

    // area in ft²
    var areaFt2 = NaN, areaM2 = NaN;
    var w = num(form, 'w'), h = num(form, 'h');
    if (isFinite(w) && isFinite(h) && w > 0 && h > 0) {
      var wi = inch ? w : w * IN_PER_MM;
      var hi = inch ? h : h * IN_PER_MM;
      areaFt2 = wi * hi / 144;
    }
    areaM2 = areaFt2 * 0.09290304;

    // pressure → class column 0/1/2
    var dp = num(form, 'dp');
    var dpUnit = q(form, '[name="dpUnit"]') ? q(form, '[name="dpUnit"]').value : 'pa';
    var dpPa = NaN, col = 2;
    if (isFinite(dp) && dp > 0) {
      dpPa = dpUnit === 'inwg' ? dp * 249.089 : dp;
      col = dpPa <= 500 ? 0 : (dpPa <= 750 ? 1 : 2);
    }

    var key = blade + '|' + seals;
    var factor = TORQUE_FACTOR[key] ? TORQUE_FACTOR[key][col] : NaN;

    var baseInLb = areaFt2 * factor;
    var baseNm = baseInLb * NM_PER_INLB;
    var designNm = baseNm * sf;

    setText(form, '[data-out="torque"]', isFinite(designNm) ? fmt(designNm) : '—');
    setText(form, '[data-out="torqueAlt"]', isFinite(designNm)
      ? '= ' + fmt(designNm * 8.8507458) + ' in-lb   ·   base ' + fmt(baseNm) + ' Nm × sizing factor ' + sf
      : 'Enter the damper dimensions to size an actuator.');

    var rec = q(form, '[data-out="rec"]');
    if (rec) {
      if (!isFinite(designNm) || !isFinite(dpPa)) {
        rec.innerHTML = 'Fill in dimensions and design pressure.';
      } else {
        var pick = nextStandard(designNm, ACTUATOR_SERIES);
        var cls = ['≤ 2 in.wg / 500 Pa', '3 in.wg / 750 Pa', '4 in.wg / 1000 Pa'][col];
        rec.innerHTML = pick
          ? 'Select an actuator rated <b>≥ ' + pick + ' Nm</b> — that is the first standard rating above the ' +
            fmt(designNm) + ' Nm design torque (pressure class ' + cls + ').'
          : 'Design torque exceeds 200 Nm. Split the damper into sections on separate shafts, or use two actuators.';
      }
    }

    setText(form, '[data-step="area"]', isFinite(areaFt2)
      ? fmt(areaM2) + ' m²  (' + fmt(areaFt2) + ' ft²)' : '—');
    setText(form, '[data-step="factor"]', isFinite(factor) ? factor + ' in-lb/ft²' : '—');
    setText(form, '[data-step="base"]', isFinite(baseInLb) ? fmt(baseInLb) + ' in-lb / ' + fmt(baseNm) + ' Nm' : '—');
    setText(form, '[data-step="design"]', isFinite(designNm) ? fmt(designNm) + ' Nm' : '—');
  }

  /* ===================================================================
     2) Valve Cv / Kv sizing
     =================================================================== */
  var KV_SERIES = [0.1, 0.16, 0.25, 0.4, 0.63, 1, 1.6, 2.5, 4, 6.3, 10, 16, 25, 40, 63, 100, 160, 250, 400];

  function valve(form) {
    var heatMode = radio(form, 'source') === 'heat';
    var heatBox = q(form, '[data-src="heat"]');
    var directBox = q(form, '[data-src="direct"]');
    if (heatBox) heatBox.hidden = !heatMode;
    if (directBox) directBox.hidden = heatMode;

    // --- flow, either entered or derived from heat load ---
    var flowM3h = NaN;
    if (heatMode) {
      var p = num(form, 'hl');
      var pu = q(form, '[name="hlUnit"]') ? q(form, '[name="hlUnit"]').value : 'kw';
      var dT = num(form, 'dTh');
      var kW = NaN;
      if (isFinite(p)) {
        kW = pu === 'rt' ? p * KW_PER_RT
          : pu === 'btuh' ? p * KW_PER_BTUH
            : pu === 'kcalh' ? p * KW_PER_KCALH : p;
      }
      if (isFinite(kW) && isFinite(dT) && dT > 0) flowM3h = kW / (1.163 * dT);
      setText(form, '[data-out="flowFromHeat"]', isFinite(flowM3h)
        ? 'Flow from heat load: ' + fmt(flowM3h) + ' m³/h   (' + fmt(flowM3h / M3H_PER_GPM) + ' GPM)'
        : 'Enter heat load and water ΔT.');
    } else {
      var fv = num(form, 'flow');
      var fu = q(form, '[name="flowUnit"]') ? q(form, '[name="flowUnit"]').value : 'm3h';
      if (isFinite(fv)) {
        flowM3h = fu === 'ls' ? fv * 3.6 : (fu === 'gpm' ? fv * M3H_PER_GPM : fv);
      }
    }

    // --- pressure drop + SG ---
    var dp = num(form, 'dp');
    var dpu = q(form, '[name="dpUnit"]') ? q(form, '[name="dpUnit"]').value : 'bar';
    var sg = num(form, 'sg');
    if (!isFinite(sg) || sg <= 0) sg = 1;

    var dpBar = NaN;
    if (isFinite(dp) && dp > 0) {
      dpBar = dpu === 'kpa' ? dp * 0.01 : (dpu === 'psi' ? dp * BAR_PER_PSI : dp);
    }

    var kv = NaN, cv = NaN, gpm = NaN, dpPsi = NaN;
    if (isFinite(flowM3h) && flowM3h > 0 && isFinite(dpBar) && dpBar > 0) {
      kv = flowM3h / Math.sqrt(dpBar / sg);
      cv = kv * 1.1561;
      gpm = flowM3h / M3H_PER_GPM;
      dpPsi = dpBar / BAR_PER_PSI;
    }

    setText(form, '[data-out="kv"]', isFinite(kv) ? fmt(kv) : '—');
    setText(form, '[data-out="cv"]', isFinite(cv)
      ? 'Cv ≈ ' + fmt(cv) + '   ·   Q ' + fmt(flowM3h) + ' m³/h (' + fmt(gpm) + ' GPM)   ·   Δp ' +
        fmt(dpBar) + ' bar (' + fmt(dpPsi) + ' psi)'
      : 'Enter flow and the pressure drop you want across the valve.');

    var rec = q(form, '[data-out="rec"]');
    if (rec) {
      if (!isFinite(kv)) {
        rec.innerHTML = 'Fill in the flow and the design pressure drop to get a recommendation.';
      } else {
        var pick = nextStandard(kv, KV_SERIES);
        if (!pick) {
          rec.innerHTML = 'Required Kv exceeds 400 — use a larger line size or split the load over parallel valves.';
        } else {
          var actual = (flowM3h / pick) * (flowM3h / pick) * sg;
          rec.innerHTML = 'Select <b>Kv ' + pick + '</b> (≈ Cv ' + fmt(pick * 1.1561) + '), the first standard size above ' +
            fmt(kv) + '. At full flow that valve will drop <b>' + fmt(actual) + ' bar</b> ' +
            '(' + fmt(actual * 100) + ' kPa) — check valve authority against the coil pressure drop.';
        }
      }
    }

    setText(form, '[data-step="flow"]', isFinite(flowM3h) ? fmt(flowM3h) + ' m³/h' : '—');
    setText(form, '[data-step="dp"]', isFinite(dpBar) ? fmt(dpBar) + ' bar / ' + fmt(dpPa2(dpBar)) + ' kPa' : '—');
    setText(form, '[data-step="kvraw"]', isFinite(kv) ? fmt(kv) : '—');
    setText(form, '[data-step="sg"]', 'SG ' + sg);
  }
  function dpPa2(bar) { return bar * 100; }

  /* ===================================================================
     3) Hydronic flow ⇄ heat load ⇄ ΔT
     =================================================================== */
  function flow(form) {
    var solve = radio(form, 'solveFor') || 'flow';

    var pv = num(form, 'p'), pu = q(form, '[name="pUnit"]') ? q(form, '[name="pUnit"]').value : 'kw';
    var qv = num(form, 'qv'), qu = q(form, '[name="qUnit"]') ? q(form, '[name="qUnit"]').value : 'm3h';
    var dT = num(form, 'dT');
    var sg = num(form, 'sg'); if (!isFinite(sg) || sg <= 0) sg = 1;
    var cp = num(form, 'cp'); if (!isFinite(cp) || cp <= 0) cp = 4.186;

    var kW = isFinite(pv)
      ? (pu === 'rt' ? pv * KW_PER_RT
        : pu === 'btuh' ? pv * KW_PER_BTUH
          : pu === 'kcalh' ? pv * KW_PER_KCALH : pv)
      : NaN;
    var m3h = isFinite(qv)
      ? (qu === 'ls' ? qv * 3.6 : (qu === 'gpm' ? qv * M3H_PER_GPM : qv))
      : NaN;
    var k = 3.6 / (sg * cp);            // P[kW] = m3h · ΔT / k

    // hide the field being solved for
    var boxP = q(form, '[data-solve="power"]');
    var boxQ = q(form, '[data-solve="flow"]');
    var boxT = q(form, '[data-solve="dT"]');
    if (boxP) boxP.hidden = (solve === 'power');
    if (boxQ) boxQ.hidden = (solve === 'flow');
    if (boxT) boxT.hidden = (solve === 'dT');

    var resLabel = 'Flow rate', resUnit = 'm³/h', resVal = NaN, altTxt = '';

    if (solve === 'flow') {
      if (isFinite(kW) && isFinite(dT) && dT > 0) {
        m3h = kW * k / dT;
        resVal = m3h; resLabel = 'Water flow rate'; resUnit = 'm³/h';
        altTxt = '= ' + fmt(m3h * 1000 / 3600) + ' L/s   ·   ' + fmt(m3h / M3H_PER_GPM) + ' GPM';
      }
    } else if (solve === 'power') {
      if (isFinite(m3h) && isFinite(dT) && dT > 0) {
        kW = m3h * dT / k;
        resVal = kW; resLabel = 'Heat load'; resUnit = 'kW';
        altTxt = '= ' + fmt(kW / KW_PER_RT) + ' RT   ·   ' + fmt(kW * 3412.14) + ' BTU/h   ·   ' +
          fmt(kW / KW_PER_KCALH) + ' kcal/h';
      }
    } else {
      if (isFinite(kW) && isFinite(m3h) && m3h > 0) {
        dT = kW * k / m3h;
        resVal = dT; resLabel = 'Temperature difference'; resUnit = 'K';
        altTxt = 'Supply / return split: e.g. 7 °C → ' + fmt(7 + dT) + ' °C';
      }
    }

    setText(form, '[data-out="value"]', isFinite(resVal) ? fmt(resVal) : '—');
    setText(form, '[data-out="unit"]', isFinite(resVal) ? resUnit : '');
    setText(form, '[data-out="label"]', resLabel);
    setText(form, '[data-out="alt"]', isFinite(resVal) ? altTxt
      : 'Enter the two known values to calculate the third.');

    setText(form, '[data-step="p"]', isFinite(kW) ? fmt(kW) + ' kW' : '—');
    setText(form, '[data-step="q"]', isFinite(m3h) ? fmt(m3h) + ' m³/h' : '—');
    setText(form, '[data-step="t"]', isFinite(dT) ? fmt(dT) + ' K' : '—');
    setText(form, '[data-step="fluid"]', 'SG ' + sg + ' · cp ' + cp + ' kJ/kg·K');
  }

  /* ===================================================================
     4) Analog signal scaling — 0-10 V / 4-20 mA ⇄ process value

     Linear scaling:  f = (S − Smin) / (Smax − Smin)
                      V = Vmin + f · (Vmax − Vmin)
     Fault band for 4-20 mA follows the usual NAMUR NE 43 convention
     (signal < 3.6 mA or > 21 mA = under/over-range or broken wire).
     =================================================================== */
  var SIG_TYPES = {
    '4-20ma': { min: 4,  max: 20, unit: 'mA' },
    '0-20ma': { min: 0,  max: 20, unit: 'mA' },
    '0-10v':  { min: 0,  max: 10, unit: 'V'  },
    '2-10v':  { min: 2,  max: 10, unit: 'V'  },
    '0-5v':   { min: 0,  max: 5,  unit: 'V'  },
    '1-5v':   { min: 1,  max: 5,  unit: 'V'  }
  };

  function signal(form) {
    var mode = radio(form, 'solveFor') || 'value';
    var tEl = q(form, '[name="sigType"]');
    var tk = tEl && tEl.value ? tEl.value : '4-20ma';
    var T = SIG_TYPES[tk] || SIG_TYPES['4-20ma'];

    // "Signal → value" needs the signal entered; "Value → signal" needs the value.
    var boxSig = q(form, '[data-solve="signalin"]');
    var boxVal = q(form, '[data-solve="valuein"]');
    if (boxSig) boxSig.hidden = (mode !== 'value');
    if (boxVal) boxVal.hidden = (mode !== 'signal');

    [].forEach.call(form.querySelectorAll('[data-unit-sig]'), function (el) {
      if (el.tagName === 'INPUT') el.value = T.unit;
      else el.textContent = T.unit;
    });

    var pvMin = num(form, 'pvMin'), pvMax = num(form, 'pvMax');
    var uEl = q(form, '[name="pvUnit"]');
    var punit = uEl && uEl.value ? String(uEl.value).trim() : '';
    var pvSpan = (isFinite(pvMin) && isFinite(pvMax) && pvMax > pvMin) ? pvMax - pvMin : NaN;
    var tSpan = T.max - T.min;

    var sig = num(form, 'sig');
    var pv = num(form, 'pv');
    var resVal = NaN, resLabel = '', resUnit = '', altTxt = '', fault = '';

    if (mode === 'value') {
      resLabel = 'Process value';
      if (isFinite(sig) && isFinite(pvSpan)) {
        var f = (sig - T.min) / tSpan;
        resVal = pvMin + f * pvSpan;
        resUnit = punit;
        altTxt = 'Signal is at ' + fmt(f * 100) + ' % of span   ·   ' + fmt(sig) + ' ' + T.unit +
          ' of ' + T.min + '–' + T.max + ' ' + T.unit;
        if (tk === '4-20ma') {
          if (sig < 3.6) fault = '⚠ Below 3.6 mA — under-range or broken loop wire. Most controllers flag this as a fault, not a valid reading.';
          else if (sig > 21) fault = '⚠ Above 21 mA — over-range or transmitter fault. The value below is extrapolated and should not be trusted.';
        } else if (sig < T.min - 1e-9 || sig > T.max + 1e-9) {
          fault = '⚠ The entered signal sits outside the ' + T.min + '–' + T.max + ' ' + T.unit + ' span of this type.';
        }
      }
      setText(form, '[data-out="value"]', isFinite(resVal) ? fmt(resVal) : '—');
      setText(form, '[data-out="unit"]', isFinite(resVal) ? resUnit : '');
    } else {
      resLabel = 'Output signal';
      if (isFinite(pv) && isFinite(pvSpan)) {
        var g = (pv - pvMin) / pvSpan;
        resVal = T.min + g * tSpan;
        resUnit = T.unit;
        altTxt = 'Process value is at ' + fmt(g * 100) + ' % of range   ·   ' +
          pvMin + '–' + pvMax + ' ' + punit + ' maps to ' + T.min + '–' + T.max + ' ' + T.unit;
        if (pv < pvMin - 1e-9 || pv > pvMax + 1e-9) {
          fault = '⚠ The value is outside the configured ' + pvMin + '–' + pvMax + ' ' + punit +
            ' range, so the signal is extrapolated. Widen the range if this is a real operating point.';
        }
      }
      setText(form, '[data-out="value"]', isFinite(resVal) ? fmt(resVal) : '—');
      setText(form, '[data-out="unit"]', isFinite(resVal) ? resUnit : '');
    }

    setText(form, '[data-out="label"]', resLabel);
    setText(form, '[data-out="alt"]', isFinite(resVal) ? altTxt : 'Enter the signal or the process value to convert it.');

    // loop / shunt readings
    var rEl = q(form, '[name="rShunt"]');
    var rShunt = rEl ? parseFloat(rEl.value) : 250;
    var sigNow = (mode === 'value') ? sig : resVal;
    var sigUnitNow = (mode === 'value') ? T.unit : T.unit;
    setText(form, '[data-step="span"]', isFinite(pvSpan)
      ? fmtR(pvMin) + '–' + fmtR(pvMax) + ' ' + punit + '  ·  span ' + fmtR(pvSpan) + ' ' + punit
      : 'Check that max > min.');
    setText(form, '[data-step="signal"]', isFinite(sigNow) ? fmt(sigNow) + ' ' + sigUnitNow : '—');
    if (tk === '4-20ma' || tk === '0-20ma') {
      setText(form, '[data-step="loop"]', isFinite(sigNow) && isFinite(rShunt) && rShunt > 0
        ? fmt(sigNow / 1000 * rShunt) + ' V across the ' + rShunt + ' Ω resistor'
        : '—');
    } else {
      setText(form, '[data-step="loop"]', 'Not a current loop.');
    }

    var rec = q(form, '[data-out="rec"]');
    if (rec) {
      var msgs = [];
      if (fault) msgs.push(fault);
      if (isFinite(pvSpan) && pvSpan <= 0) msgs.push('The range maximum must be greater than the minimum.');
      if (isFinite(sigNow) && resVal !== 0 && mode === 'value' && tk === '4-20ma' && sigNow >= 3.6 && sigNow <= 21) {
        var pct = (sigNow - 4) / 16 * 100;
        msgs.push('Live zero check: <b>' + fmt(pct) + ' %</b> of span. A 4-20 mA loop reads 4 mA (not 0 mA) at the bottom of range, which is how the controller tells "zero" apart from "no signal".');
      }
      rec.innerHTML = msgs.length ? msgs.join('<br><br>') : 'Enter a signal value and the engineering range to convert it.';
    }
  }

  /* ===================================================================
     5) Sensor range & output selector

     Each application carries `prefer` — the measuring range normally
     specified for it — together with the typical operating band (lo/hi).
     The preferred range is returned whenever it covers the user's band;
     otherwise the smallest range in SPAN_LIB that does is used, so an
     unusually wide duty still gets a sensible answer instead of a clip.
     =================================================================== */
  var SPAN_LIB = {
    temp:  [[-50, 50], [-40, 120], [-30, 70], [-20, 80], [0, 50], [0, 100], [0, 150], [0, 200]],
    pres:  [[0, 250], [0, 500], [0, 1000], [0, 2000], [0, 3000], [0, 5000], [0, 10000]],
    dpres: [[0, 100], [0, 200], [0, 500], [0, 1000], [0, 2000]],
    rh:    [[0, 100]],
    co2:   [[0, 2000], [0, 5000], [0, 10000]]
  };

  var SENSOR_APP = {
    'chw': {
      name: 'Chilled / hot water pipe', lib: 'temp', unit: '°C', lo: 5, hi: 60, prefer: [0, 100],
      sensor: 'Immersion RTD (PT100 / PT1000) or NTC 10 kΩ in a stainless steel pocket',
      out: '4–20 mA or 0–10 V transmitter (2-wire loop for long runs)',
      where: 'Return line of each coil, or the common return header',
      note: 'Sense the return, not the supply — mixing at the header hides the coil load. Insulate the pocket and use thermal paste.'
    },
    'dhw': {
      name: 'Domestic / potable hot water', lib: 'temp', unit: '°C', lo: 45, hi: 70, prefer: [0, 100],
      sensor: 'Immersion RTD in a hygienic (drinking-water approved) pocket',
      out: '4–20 mA, isolated',
      where: 'Tank outlet, or the recirculation return',
      note: 'Check the wetted materials against local potable-water rules, and keep the probe’s max. media temperature above the cylinder setpoint.'
    },
    'hiw': {
      name: 'Steam / high-temperature water', lib: 'temp', unit: '°C', lo: 100, hi: 180, prefer: [0, 200],
      sensor: 'Mineral-insulated PT100 RTD with a welded thermowell',
      out: '4–20 mA, 2-wire',
      where: 'Steam header or condensate return, in a thermowell',
      note: 'Never fit a bare probe into steam. Allow a pocket depth of 8–10 × the probe diameter for a true reading.'
    },
    'sa': {
      name: 'Supply / return air in a duct', lib: 'temp', unit: '°C', lo: 12, hi: 38, prefer: [-20, 80],
      sensor: 'Duct averaging probe (NTC 10 kΩ or PT1000)',
      out: 'NTC 10 kΩ, or 0–10 V / 4–20 mA transmitter',
      where: 'At least 3 duct diameters downstream of the coil or fan',
      note: 'Use an averaging probe on wide ducts — a single point in a stratified duct can be several K off.'
    },
    'ra': {
      name: 'Room / space air', lib: 'temp', unit: '°C', lo: 18, hi: 28, prefer: [0, 50],
      sensor: 'Wall-mounted NTC / RTD room sensor, often combined with the thermostat',
      out: 'NTC 10 kΩ, or the controller’s own bus',
      where: '1.2–1.5 m above floor, on an internal wall, out of direct sun and draughts',
      note: 'Avoid outside walls, above heat sources and behind doors. The controller’s own enclosure sensor is a compromise, not a room measurement.'
    },
    'oa': {
      name: 'Outdoor air', lib: 'temp', unit: '°C', lo: -15, hi: 42, prefer: [-50, 50],
      sensor: 'Outdoor NTC / RTD in a louvred weather shield',
      out: 'NTC 10 kΩ, or 4–20 mA transmitter',
      where: 'North façade, 2 m above grade, away from exhausts and solar gain',
      note: 'This reading drives free-cooling and frost protection, so mounting position matters more than sensor accuracy.'
    },
    'ductsp': {
      name: 'Duct static pressure', lib: 'pres', unit: 'Pa', lo: 50, hi: 800, prefer: [0, 1000],
      sensor: 'Dry-air differential pressure transmitter',
      out: '0–10 V (or 4–20 mA)',
      where: 'Two-thirds along the longest run, with a Pitot or averaging grid',
      note: 'Keep the span as tight as the control loop allows — a 0–2000 Pa unit controlling at 200 Pa throws away most of its resolution.'
    },
    'wdp': {
      name: 'Water differential pressure', lib: 'dpres', unit: 'kPa', lo: 20, hi: 150, prefer: [0, 200],
      sensor: 'Liquid differential pressure transmitter with isolation valves',
      out: '4–20 mA, isolated',
      where: 'Across the coil / valve group, or across the pump',
      note: 'Fit isolation and vent valves, and mount above the tapping points so air does not collect in the impulse lines.'
    },
    'rh': {
      name: 'Relative humidity', lib: 'rh', unit: '%RH', lo: 25, hi: 90, prefer: [0, 100],
      sensor: 'Capacitive RH element, wall or duct version (usually RH + temperature)',
      out: '0–10 V or 4–20 mA',
      where: 'In the room or the return duct, away from humidifiers and door draughts',
      note: 'Capacitive elements drift in dusty or chemical-laden air and need periodic recalibration — or use a replaceable element.'
    },
    'co2': {
      name: 'CO₂ (demand-controlled ventilation)', lib: 'co2', unit: 'ppm', lo: 400, hi: 1500, prefer: [0, 2000],
      sensor: 'NDIR (non-dispersive infrared) CO₂ transmitter',
      out: '0–10 V or 4–20 mA; some offer a second temperature output',
      where: 'Return air duct, or wall-mounted at breathing height',
      note: 'Outdoor air is around 420 ppm, so a 0–5000 ppm span wastes resolution. Ask for the factory CO₂ calibration certificate.'
    }
  };

  function sensor(form) {
    var aEl = q(form, '[name="app"]');
    var key = aEl && aEl.value ? aEl.value : 'chw';
    var A = SENSOR_APP[key] || SENSOR_APP['chw'];

    // Show the unit and the typical band for the chosen application
    [].forEach.call(form.querySelectorAll('[data-unit-what]'), function (el) {
      el.textContent = A.unit;
    });

    var loEl = q(form, '[name="lo"]'), hiEl = q(form, '[name="hi"]');
    if (loEl && hiEl && form.getAttribute('data-app') !== key) {
      // first render for this application → load its typical band
      loEl.value = A.lo;
      hiEl.value = A.hi;
      form.setAttribute('data-app', key);
    }
    var lo = num(form, 'lo'), hi = num(form, 'hi');
    if (!isFinite(lo)) lo = A.lo;
    if (!isFinite(hi)) hi = A.hi;

    var ok = hi > lo;
    var span = ok ? hi - lo : NaN;

    // The range normally specified for this application wins, provided it still
    // covers the band. Otherwise take the smallest standard range that does.
    var lib = SPAN_LIB[A.lib] || [];
    var pick = null, why = '';
    if (ok) {
      var pref = A.prefer;
      if (pref && pref[0] <= lo && pref[1] >= hi) {
        pick = pref;
        why = 'This is the range normally specified for ' + A.name.toLowerCase() + ', and it already covers your band.';
      } else {
        var best = null;
        for (var i = 0; i < lib.length; i++) {
          var r = lib[i];
          if (r[0] <= lo && r[1] >= hi) {
            if (!best || (r[1] - r[0]) < (best[1] - best[0])) best = r;
          }
        }
        if (best) {
          pick = best;
          why = pref
            ? 'Your band runs outside the usual ' + fmtR(pref[0]) + '–' + fmtR(pref[1]) + ' ' + A.unit +
              ' range for this application, so the next standard size up is recommended.'
            : '';
        } else {
          // nothing in the library covers it → round the band outwards
          var step = Math.pow(10, Math.floor(Math.log(span) / Math.LN10));
          if (span / step < 5) step = step / 2;
          pick = [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
          why = 'No stock range covers this band, so a custom range rounded outwards to the next sensible values is shown.';
        }
      }
    }

    var rangeTxt = pick ? (fmtR(pick[0]) + '–' + fmtR(pick[1]) + ' ' + A.unit) : '—';
    setText(form, '[data-out="value"]', pick ? rangeTxt : '—');
    setText(form, '[data-out="unit"]', '');
    setText(form, '[data-out="label"]', 'Recommended range');
    setText(form, '[data-out="alt"]', pick && ok
      ? 'Your ' + fmtR(lo) + '–' + fmtR(hi) + ' ' + A.unit + ' band covers ' + fmt(span / (pick[1] - pick[0]) * 100) +
        ' % of that span   ·   ' + fmtR(lo - pick[0]) + ' / ' + fmtR(pick[1] - hi) + ' ' + A.unit + ' headroom at each end'
      : 'Enter the real operating band (lowest and highest value you expect to measure).');

    setText(form, '[data-step="app"]', A.name);
    setText(form, '[data-step="band"]', ok ? fmtR(lo) + ' – ' + fmtR(hi) + ' ' + A.unit + '  ·  span ' + fmtR(span) + ' ' + A.unit : 'Check that the top of the band is above the bottom.');
    setText(form, '[data-step="range"]', rangeTxt);
    setText(form, '[data-step="sensor"]', A.sensor + '.');
    setText(form, '[data-step="out"]', A.out + '.');

    var rec = q(form, '[data-out="rec"]');
    if (rec) {
      var msg = (why ? why + '<br><br>' : '') + 'Mounting: <b>' + A.where + '</b>. ' + A.note;
      if (ok && pick) {
        var used = span / (pick[1] - pick[0]);
        if (used > 0.9) msg += '<br><br>⚠ Your band fills ' + fmt(used * 100) + ' % of the span. If the value can overshoot, step up to the next standard range.';
        else if (used < 0.2) msg += '<br><br>⚠ Your band fills only ' + fmt(used * 100) + ' % of the span, so most of the resolution is wasted. A tighter range would measure more accurately.';
      } else if (!ok) {
        msg = 'Enter an operating band where the maximum is greater than the minimum.';
      }
      rec.innerHTML = msg;
    }
  }

  /* ---------- boot ---------- */
  [].forEach.call(document.querySelectorAll('form[data-tool]'), function (form) {
    // live calculation — Enter must not reload the page
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    tie(form);
  });
})();

/* ============================================================
   NORMAL TIPIFICADA Y TEOREMA CENTRAL DEL LÍMITE — SESIÓN 9
   Lógica interactiva (muestreo real sin reemplazo de N=10.000)
   ============================================================ */

// Parámetros exactos de POP_DATA (sesion_09_poblacion.csv, N=10.000)
const N_POP = POP_DATA.length; // 10000
const FICHA9_MU = POP_DATA.reduce((a, b) => a + b, 0) / N_POP; // 50.214244
const FICHA9_SIGMA = Math.sqrt(POP_DATA.reduce((acc, v) => acc + (v - FICHA9_MU) ** 2, 0) / N_POP); // 49.869095
const FICHA9_SAMPLE_MEAN = SAMPLE_DATA.reduce((a, r) => a + r[1], 0) / SAMPLE_DATA.length; // 57.416967

// Histograma precalculado de la población Ficha 9 (0..260, paso 10)
const FICHA9_HIST = (() => {
  const step = 10, maxX = 260, nBins = maxX / step;
  const counts = new Array(nBins).fill(0);
  POP_DATA.forEach(v => {
    const idx = Math.min(nBins - 1, Math.floor(v / step));
    if (idx >= 0) counts[idx]++;
  });
  return { start: 0, step, dens: counts.map(c => c / (N_POP * step)) };
})();

const POP_MODELS = {
  ficha9: {
    name: 'Demanda Asimétrica (Ficha 9)',
    mu: FICHA9_MU,
    sigma: FICHA9_SIGMA,
    finiteN: N_POP,
    xMaxPop: 250
  },
  uniform: {
    name: 'Uniforme Plana U(0, 100)',
    mu: 50.0,
    sigma: 100 / Math.sqrt(12), // 28.8675
    finiteN: null,
    xMaxPop: 110
  },
  bimodal: {
    name: 'Bimodal Extrema (picos en 20 y 80)',
    mu: 50.0,
    sigma: Math.sqrt(900 + 64), // sqrt(30^2 + 8^2) = 31.0483
    finiteN: null,
    xMaxPop: 110
  }
};

const state = {
  popKey: 'ficha9',
  n: 30,
  stat: 'mean',     // 'mean' | 'sum' | 'z'
  useFpc: false,
  op: 'gt',         // 'gt' | 'lt' | 'between'
  // Guardamos los umbrales siempre en escala de MEDIA X_bar para sincronizar X_bar <-> S_n <-> Z sin perder precisión
  c1Mean: 60.0,
  c2Mean: 65.0,
  showFichaMark: true,
  sampleMeans: [],  // lista de M medias muestrales simuladas
  lastSample: SAMPLE_DATA.map(r => r[1]), // arranca mostrando la muestra oficial n=30 de Ficha 9
  animTimer: null
};

/* ---------- Funciones matemáticas ---------- */
function erf(x) {
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
function normCdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }
function normPdf(x, mu, sigma) {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}
function randNormal(mu, sigma) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ---------- Parámetros del TCL según estado ---------- */
function getCltParams() {
  const pop = POP_MODELS[state.popKey];
  const fpc = (state.useFpc && pop.finiteN && state.n < pop.finiteN)
    ? Math.sqrt((pop.finiteN - state.n) / (pop.finiteN - 1))
    : 1.0;
  const seMean = (pop.sigma / Math.sqrt(state.n)) * fpc;

  if (state.stat === 'mean') {
    return { center: pop.mu, spread: seMean, symbol: 'X̄', unit: ' u.', fpc, seMean, pop };
  }
  if (state.stat === 'sum') {
    return { center: state.n * pop.mu, spread: state.n * seMean, symbol: `S_${state.n}`, unit: ' u.', fpc, seMean, pop };
  }
  return { center: 0, spread: 1, symbol: 'Z', unit: '', fpc, seMean, pop };
}

function meanToStat(xbar) {
  const { seMean, pop } = getCltParams();
  if (state.stat === 'mean') return xbar;
  if (state.stat === 'sum') return state.n * xbar;
  return (xbar - pop.mu) / seMean;
}

function statToMean(val) {
  const { seMean, pop } = getCltParams();
  if (state.stat === 'mean') return val;
  if (state.stat === 'sum') return val / state.n;
  return pop.mu + val * seMean;
}

/* ---------- Extracción de muestras reales ---------- */
function drawOneSample(n) {
  if (state.popKey === 'ficha9') {
    // Muestreo aleatorio simple SIN reemplazo sobre los 10.000 registros exactos de sesion_09_poblacion.csv (Fisher-Yates parcial)
    const chosen = new Array(n);
    const used = new Set();
    let count = 0;
    while (count < n) {
      const idx = Math.floor(Math.random() * N_POP);
      if (!used.has(idx)) {
        used.add(idx);
        chosen[count++] = POP_DATA[idx];
      }
    }
    return chosen;
  }
  if (state.popKey === 'uniform') {
    const arr = new Array(n);
    for (let i = 0; i < n; i++) arr[i] = Math.random() * 100;
    return arr;
  }
  // Bimodal: mezcla 50% N(20, 8) y 50% N(80, 8)
  const arr = new Array(n);
  for (let i = 0; i < n; i++) {
    arr[i] = Math.random() < 0.5 ? randNormal(20, 8) : randNormal(80, 8);
  }
  return arr;
}

function runSimulationBatch(M, resetFirst = false) {
  if (resetFirst) state.sampleMeans = [];
  let last = state.lastSample;
  for (let m = 0; m < M; m++) {
    last = drawOneSample(state.n);
    let sum = 0;
    for (let i = 0; i < last.length; i++) sum += last[i];
    state.sampleMeans.push(sum / last.length);
  }
  state.lastSample = last;
  updateAll();
}

function stopAnimation() {
  if (state.animTimer) {
    clearInterval(state.animTimer);
    state.animTimer = null;
    document.getElementById('btn-animate').textContent = '🎬 Animar en vivo';
  }
}

function toggleAnimation() {
  if (state.animTimer) {
    stopAnimation();
    return;
  }
  document.getElementById('btn-animate').textContent = '⏸ Pausar animación';
  state.animTimer = setInterval(() => {
    runSimulationBatch(5, false);
    if (state.sampleMeans.length >= 3000) stopAnimation();
  }, 75);
}

/* ---------- KaTeX ---------- */
function initMath() {
  if (typeof renderMathInElement === 'function') {
    renderMathInElement(document.body, {
      delimiters: [
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false
    });
  }
}

/* ---------- Sincronización de controles y cálculos ---------- */
function syncThresholdInputs() {
  const c1Disp = meanToStat(state.c1Mean);
  const c2Disp = meanToStat(state.c2Mean);
  const in1 = document.getElementById('in-c1');
  const in2 = document.getElementById('in-c2');
  const dec = state.stat === 'z' ? 2 : (state.stat === 'sum' ? 0 : 1);
  const step = state.stat === 'z' ? '0.1' : (state.stat === 'sum' ? '10' : '1');
  in1.step = step; in2.step = step;
  in1.value = Number(c1Disp.toFixed(dec));
  in2.value = Number(c2Disp.toFixed(dec));
  in2.hidden = state.op !== 'between';
}

function meetsConditionMean(xbar) {
  if (state.op === 'gt') return xbar > state.c1Mean;
  if (state.op === 'lt') return xbar <= state.c1Mean;
  const lo = Math.min(state.c1Mean, state.c2Mean);
  const hi = Math.max(state.c1Mean, state.c2Mean);
  return xbar >= lo && xbar <= hi;
}

function updateAll() {
  const clt = getCltParams();
  const { center, spread, symbol, seMean, pop } = clt;

  // Etiquetas superiores
  document.getElementById('val-n').textContent = `n = ${state.n}`;
  document.querySelectorAll('.mini-pill').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.n, 10) === state.n);
  });

  const badgeMap = { mean: 'Media X̄', sum: `Suma S_${state.n}`, z: 'Tipificada Z' };
  document.getElementById('val-stat-badge').textContent = badgeMap[state.stat];

  const fpcVal = pop.finiteN ? Math.sqrt((pop.finiteN - state.n) / (pop.finiteN - 1)) : 1.0;
  document.getElementById('in-fpc').disabled = !pop.finiteN;
  document.getElementById('fpc-label').textContent = pop.finiteN
    ? `Factor población finita FPC = ${fpcVal.toFixed(4)}`
    : 'Población teórica infinita (FPC = 1)';

  // Probabilidad teórica por TCL
  const z1 = (state.c1Mean - pop.mu) / seMean;
  const z2 = (state.c2Mean - pop.mu) / seMean;
  const dStat = state.stat === 'z' ? 2 : (state.stat === 'sum' ? 0 : 1);
  const c1S = meanToStat(state.c1Mean).toFixed(dStat);
  const c2S = meanToStat(state.c2Mean).toFixed(dStat);

  let probTheo = 0, descTheo = '';
  if (state.op === 'gt') {
    probTheo = 1 - normCdf(z1);
    descTheo = `z = (${state.c1Mean.toFixed(2)} − ${pop.mu.toFixed(2)}) / ${seMean.toFixed(3)} = ${z1.toFixed(3)} → 1 − Φ(${z1.toFixed(3)})`;
    document.getElementById('val-event').textContent = `${symbol} > ${c1S}`;
    document.getElementById('equiv-note').textContent =
      `Equivalencia exacta: X̄ > ${state.c1Mean.toFixed(1)}  ⇔  S_${state.n} > ${(state.n * state.c1Mean).toFixed(0)}  ⇔  Z > ${z1.toFixed(3)}.`;
  } else if (state.op === 'lt') {
    probTheo = normCdf(z1);
    descTheo = `z = (${state.c1Mean.toFixed(2)} − ${pop.mu.toFixed(2)}) / ${seMean.toFixed(3)} = ${z1.toFixed(3)} → Φ(${z1.toFixed(3)})`;
    document.getElementById('val-event').textContent = `${symbol} ≤ ${c1S}`;
    document.getElementById('equiv-note').textContent =
      `Equivalencia exacta: X̄ ≤ ${state.c1Mean.toFixed(1)}  ⇔  S_${state.n} ≤ ${(state.n * state.c1Mean).toFixed(0)}  ⇔  Z ≤ ${z1.toFixed(3)}.`;
  } else {
    const zlo = Math.min(z1, z2), zhi = Math.max(z1, z2);
    const loS = Math.min(+c1S, +c2S).toFixed(dStat), hiS = Math.max(+c1S, +c2S).toFixed(dStat);
    probTheo = normCdf(zhi) - normCdf(zlo);
    descTheo = `Φ(${zhi.toFixed(3)}) − Φ(${zlo.toFixed(3)})`;
    document.getElementById('val-event').textContent = `${loS} ≤ ${symbol} ≤ ${hiS}`;
    document.getElementById('equiv-note').textContent =
      `Equivalencia en Z estándar: ${zlo.toFixed(3)} ≤ Z ≤ ${zhi.toFixed(3)}.`;
  }

  // Tarjeta 1: Teórica TCL
  document.getElementById('theo-prob').textContent = `${(probTheo * 100).toFixed(2)} %`;
  document.getElementById('theo-desc').textContent = descTheo;
  document.getElementById('theo-center').textContent = state.stat === 'z' ? '0.000' : center.toFixed(2);
  document.getElementById('theo-se').textContent = state.stat === 'z' ? '1.000' : spread.toFixed(3);

  // Tarjeta 2: Simulación empírica de M muestras
  const M = state.sampleMeans.length;
  document.getElementById('sim-m-count').textContent = M.toLocaleString('es-ES');
  if (M === 0) {
    document.getElementById('sim-prob').textContent = '—';
    document.getElementById('sim-desc').textContent = 'Pulsa «+200 Muestras» o «Simular 2.000 Muestras»';
    document.getElementById('sim-mean-of-means').textContent = '—';
    document.getElementById('sim-sd-of-means').textContent = '—';
  } else {
    const statVals = state.sampleMeans.map(meanToStat);
    const hits = state.sampleMeans.filter(meetsConditionMean).length;
    const empMean = statVals.reduce((a, b) => a + b, 0) / M;
    const empSd = M > 1 ? Math.sqrt(statVals.reduce((acc, v) => acc + (v - empMean) ** 2, 0) / (M - 1)) : 0;
    document.getElementById('sim-prob').textContent = `${((hits / M) * 100).toFixed(2)} %`;
    document.getElementById('sim-desc').textContent = `${hits} de ${M} muestras cumplen el evento (error vs TCL: ${(Math.abs(hits / M - probTheo) * 100).toFixed(2)} pp)`;
    document.getElementById('sim-mean-of-means').textContent = empMean.toFixed(state.stat === 'z' ? 3 : 2);
    document.getElementById('sim-sd-of-means').textContent = M > 1 ? empSd.toFixed(3) : '—';
  }

  // Títulos dinámicos
  const titles = {
    mean: `2. Distribución Muestral de la Media X̄ (n = ${state.n})`,
    sum: `2. Distribución Muestral de la Suma S_${state.n} (n = ${state.n})`,
    z: `2. Distribución Muestral Tipificada Z ~ N(0, 1) (n = ${state.n})`
  };
  document.getElementById('clt-chart-title').textContent = titles[state.stat];

  updateConverter();
  renderPopulationSVG(pop);
  renderCltSVG(clt);
}

/* ---------- Gráfico 1: Población original X + última muestra extraída ---------- */
function renderPopulationSVG(pop) {
  const W = 520, H = 235, padL = 44, padR = 18, padT = 16, padB = 32;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const xMin = state.popKey === 'bimodal' ? -5 : 0;
  const xMax = pop.xMaxPop;

  let yMax = 0.022;
  if (state.popKey === 'uniform') yMax = 0.0145;
  if (state.popKey === 'bimodal') yMax = 0.030;

  const sx = x => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = y => padT + plotH - (y / yMax) * plotH;

  const parts = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Población original y última muestra">`];

  // Fondo población X
  if (state.popKey === 'ficha9') {
    FICHA9_HIST.dens.forEach((d, i) => {
      const bx0 = FICHA9_HIST.start + i * FICHA9_HIST.step;
      const bx1 = bx0 + FICHA9_HIST.step;
      if (bx0 >= xMax) return;
      const x0 = sx(bx0), x1 = sx(Math.min(xMax, bx1));
      const y0 = sy(Math.min(yMax, d)), bh = sy(0) - y0;
      parts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${Math.max(0, x1 - x0 - 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="#94A3B8" opacity="0.42"/>`);
    });
  } else if (state.popKey === 'uniform') {
    const h = 0.01;
    parts.push(`<rect x="${sx(0).toFixed(1)}" y="${sy(h).toFixed(1)}" width="${(sx(100) - sx(0)).toFixed(1)}" height="${(sy(0) - sy(h)).toFixed(1)}" fill="#94A3B8" opacity="0.32" stroke="#64748B" stroke-width="1.5"/>`);
  } else {
    const pts = [];
    for (let i = 0; i <= 140; i++) {
      const xv = xMin + (i / 140) * (xMax - xMin);
      const yv = 0.5 * normPdf(xv, 20, 8) + 0.5 * normPdf(xv, 80, 8);
      pts.push(`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`);
    }
    const poly = `${sx(xMin).toFixed(1)},${sy(0).toFixed(1)} ${pts.join(' ')} ${sx(xMax).toFixed(1)},${sy(0).toFixed(1)}`;
    parts.push(`<polygon points="${poly}" fill="#94A3B8" opacity="0.32" stroke="#64748B" stroke-width="1.5"/>`);
  }

  // Línea vertical de media poblacional mu
  parts.push(`<line x1="${sx(pop.mu).toFixed(1)}" y1="${padT}" x2="${sx(pop.mu).toFixed(1)}" y2="${sy(0)}" stroke="#64748B" stroke-dasharray="4 3" stroke-width="1.4"/>`);
  parts.push(`<text x="${(sx(pop.mu) + 4).toFixed(1)}" y="${padT + 11}" font-size="10.5" fill="#475569" font-weight="700">μ = ${pop.mu.toFixed(1)}</text>`);

  // Puntos de la última muestra individual extraída (alfombra rug plot)
  if (state.lastSample && state.lastSample.length) {
    const sub = state.lastSample.slice(0, 80); // mostrar hasta 80 puntos individuales nítidos
    sub.forEach(v => {
      const vc = Math.max(xMin, Math.min(xMax, v));
      parts.push(`<circle cx="${sx(vc).toFixed(1)}" cy="${(sy(0) - 7).toFixed(1)}" r="3.4" fill="#D97706" opacity="0.78"/>`);
    });
    const lMean = state.lastSample.reduce((a, b) => a + b, 0) / state.lastSample.length;
    const xm = sx(Math.max(xMin, Math.min(xMax, lMean)));
    parts.push(`<line x1="${xm.toFixed(1)}" y1="${padT + 18}" x2="${xm.toFixed(1)}" y2="${sy(0)}" stroke="#6D28D9" stroke-width="2.1"/>`);
    parts.push(`<circle cx="${xm.toFixed(1)}" cy="${(padT + 20).toFixed(1)}" r="4.2" fill="#6D28D9"/>`);
    parts.push(`<text x="${(xm + 5).toFixed(1)}" y="${padT + 24}" font-size="10.5" fill="#6D28D9" font-weight="700">x̄ = ${lMean.toFixed(1)}</text>`);
  }

  // Eje X
  parts.push(`<line x1="${padL}" y1="${sy(0)}" x2="${W - padR}" y2="${sy(0)}" stroke="#1C1B18" stroke-width="1.2"/>`);
  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const xv = xMin + (i / ticks) * (xMax - xMin);
    const px = sx(xv);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${sy(0)}" x2="${px.toFixed(1)}" y2="${(sy(0) + 4).toFixed(1)}" stroke="#6B6A66"/>`);
    parts.push(`<text x="${px.toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="10.5" fill="#6B6A66">${xv.toFixed(0)}</text>`);
  }
  parts.push(`</svg>`);
  document.getElementById('pop-svg-wrap').innerHTML = parts.join('');
}

/* ---------- Gráfico 2: Distribución muestral de X_bar / S_n / Z (Campana TCL + M muestras) ---------- */
function renderCltSVG(clt) {
  const W = 520, H = 235, padL = 46, padR = 18, padT = 16, padB = 32;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const { center, spread } = clt;

  const xMin = center - 3.75 * spread;
  const xMax = center + 3.75 * spread;
  const yMax = normPdf(center, center, spread) * 1.26;

  const sx = x => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = y => padT + plotH - (y / yMax) * plotH;

  const parts = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribución muestral y campana del TCL">`];

  // Histograma empírico de las M muestras simuladas
  if (state.sampleMeans.length >= 10) {
    const bins = 24;
    const bw = (xMax - xMin) / bins;
    const counts = new Array(bins).fill(0);
    const statVals = state.sampleMeans.map(meanToStat);
    statVals.forEach(v => {
      const idx = Math.floor((v - xMin) / bw);
      if (idx >= 0 && idx < bins) counts[idx]++;
    });
    const M = statVals.length;
    counts.forEach((cnt, i) => {
      if (cnt === 0) return;
      const dens = cnt / (M * bw);
      const x0 = sx(xMin + i * bw), x1 = sx(xMin + (i + 1) * bw);
      const y0 = sy(Math.min(yMax, dens)), bh = sy(0) - y0;
      parts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${Math.max(0, x1 - x0 - 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="rgba(59,109,17,0.20)" stroke="#3B6D11" stroke-width="1.2"/>`);
    });
  }

  // Área sombreada del evento y curva normal teórica del TCL
  const c1S = meanToStat(state.c1Mean);
  const c2S = meanToStat(state.c2Mean);
  let shLo = xMin, shHi = xMax;
  if (state.op === 'gt') { shLo = c1S; shHi = xMax; }
  else if (state.op === 'lt') { shLo = xMin; shHi = c1S; }
  else { shLo = Math.min(c1S, c2S); shHi = Math.max(c1S, c2S); }

  const steps = 160;
  const curvePts = [];
  const shadePts = [];
  for (let i = 0; i <= steps; i++) {
    const xv = xMin + (i / steps) * (xMax - xMin);
    const yv = normPdf(xv, center, spread);
    curvePts.push(`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`);
    if (xv >= shLo && xv <= shHi) shadePts.push(`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`);
  }
  if (shadePts.length > 1) {
    const clampLo = Math.max(xMin, Math.min(xMax, shLo));
    const clampHi = Math.max(xMin, Math.min(xMax, shHi));
    const poly = `${sx(clampLo).toFixed(1)},${sy(0).toFixed(1)} ${shadePts.join(' ')} ${sx(clampHi).toFixed(1)},${sy(0).toFixed(1)}`;
    parts.push(`<polygon points="${poly}" fill="rgba(24,95,165,0.28)"/>`);
  }
  parts.push(`<polyline points="${curvePts.join(' ')}" fill="none" stroke="#185FA5" stroke-width="2.4"/>`);

  // Marcador morado de la muestra oficial Ficha 9 (x_bar = 57.417)
  if (state.showFichaMark && state.popKey === 'ficha9') {
    const fVal = meanToStat(FICHA9_SAMPLE_MEAN);
    if (fVal >= xMin && fVal <= xMax) {
      const xf = sx(fVal);
      parts.push(`<line x1="${xf.toFixed(1)}" y1="${padT + 8}" x2="${xf.toFixed(1)}" y2="${sy(0)}" stroke="#6D28D9" stroke-dasharray="4 2" stroke-width="1.9"/>`);
      parts.push(`<text x="${(xf + 4).toFixed(1)}" y="${padT + 16}" font-size="10" fill="#6D28D9" font-weight="700">Ficha 9 (${fVal.toFixed(state.stat === 'z' ? 2 : 1)})</text>`);
    }
  }

  // Eje X
  parts.push(`<line x1="${padL}" y1="${sy(0)}" x2="${W - padR}" y2="${sy(0)}" stroke="#1C1B18" stroke-width="1.2"/>`);
  const ticks = 6;
  const dec = state.stat === 'z' ? 1 : (state.stat === 'sum' ? 0 : 1);
  for (let i = 0; i <= ticks; i++) {
    const xv = xMin + (i / ticks) * (xMax - xMin);
    const px = sx(xv);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${sy(0)}" x2="${px.toFixed(1)}" y2="${(sy(0) + 4).toFixed(1)}" stroke="#6B6A66"/>`);
    parts.push(`<text x="${px.toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="10.5" fill="#6B6A66">${xv.toFixed(dec)}</text>`);
  }
  parts.push(`</svg>`);
  document.getElementById('clt-svg-wrap').innerHTML = parts.join('');
}

/* ---------- Convertidor sincronizado Media <-> Suma <-> Z ---------- */
function updateConverter() {
  const { seMean, pop } = getCltParams();
  const xbar = parseFloat(document.getElementById('in-conv-xbar').value);
  const sn = state.n * xbar;
  const z = (xbar - pop.mu) / seMean;
  const pLe = normCdf(z);
  const pGt = 1 - pLe;
  document.getElementById('val-conv-xbar').textContent = xbar.toFixed(2);
  document.getElementById('conv-result').innerHTML =
    `Con <strong>n = ${state.n}</strong>: &nbsp;Media <strong>x̄ = ${xbar.toFixed(2)}</strong> &nbsp;&harr;&nbsp; ` +
    `Suma <strong>S<sub>${state.n}</sub> = ${state.n} &times; ${xbar.toFixed(2)} = ${sn.toFixed(1)}</strong> &nbsp;&harr;&nbsp; ` +
    `Tipificado <strong>z = (${xbar.toFixed(2)} &minus; ${pop.mu.toFixed(2)}) / ${seMean.toFixed(3)} = ${z >= 0 ? '+' : ''}${z.toFixed(3)}</strong> &nbsp;|&nbsp; ` +
    `&Phi;(z) = <strong>${(pLe * 100).toFixed(2)} %</strong>, &nbsp;Cola derecha 1 &minus; &Phi;(z) = <strong>${(pGt * 100).toFixed(2)} %</strong>.`;
}

/* ---------- Explorador tabla N(0,1) en pestaña Teoría ---------- */
function updateZTableExplorer() {
  const z = parseFloat(document.getElementById('explorer-z').value);
  const phi = normCdf(z);
  const right = 1 - phi;
  const absZ = Math.abs(z);
  const central = 2 * normCdf(absZ) - 1;
  document.getElementById('explorer-z-val').textContent = `z = ${z >= 0 ? '+' : ''}${z.toFixed(2)}`;
  document.getElementById('explorer-z-result').innerHTML =
    `<strong>&Phi;(${z.toFixed(2)}) = P(Z &le; ${z.toFixed(2)}) = ${phi.toFixed(4)} (${(phi * 100).toFixed(2)} %)</strong> &nbsp;|&nbsp; ` +
    `Cola derecha P(Z &gt; ${z.toFixed(2)}) = <strong>${right.toFixed(4)} (${(right * 100).toFixed(2)} %)</strong> &nbsp;|&nbsp; ` +
    `Central P(|Z| &le; ${absZ.toFixed(2)}) = <strong>${central.toFixed(4)}</strong>`;
}

/* ---------- Tabla de los 30 registros + descargas CSV ---------- */
function populateSampleTable() {
  const tbody = document.getElementById('sample-tbody');
  tbody.innerHTML = SAMPLE_DATA.map((r, i) => {
    const dev = r[1] - FICHA9_MU;
    const gt = r[1] > 60;
    return `<tr class="${gt ? 'row-highlight' : ''}">
      <td>${i + 1}</td>
      <td>${r[0]}</td>
      <td>${r[1].toFixed(3)}</td>
      <td>${dev >= 0 ? '+' : ''}${dev.toFixed(3)}</td>
      <td>${gt ? '<strong>Sí (&gt; 60)</strong>' : 'No'}</td>
    </tr>`;
  }).join('');
}

function downloadCSV(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

/* ---------- Quiz de 6 preguntas tipo examen ---------- */
const QUIZ = [
  {
    q: '1. Según el Teorema Central del Límite, al aumentar n en una población muy asimétrica, lo que se vuelve aproximadamente Normal es:',
    opts: [
      'La distribución de los datos individuales Xᵢ.',
      'La distribución muestral de la media X̄ (y de la suma Sₙ).',
      'La varianza poblacional σ².',
      'Únicamente las muestras extraídas con reemplazo.'
    ],
    ans: 1,
    fb: '¡Exacto! Los datos individuales Xᵢ conservan la asimetría original; es el promedio X̄ (o la suma Sₙ) al repetir el muestreo lo que converge a una campana Normal.'
  },
  {
    q: '2. Si en una población μ = 50 y σ = 50, ¿cuánto vale el error estándar SE(X̄) para muestras de tamaño n = 100?',
    opts: ['50', '0.50', '5.00', '25.00'],
    ans: 2,
    fb: 'SE(X̄) = σ / √n = 50 / √100 = 50 / 10 = 5.00 (se divide por √n, no por n).'
  },
  {
    q: '3. En la Ficha 9 (n = 30, μ = 50.21, σ = 49.87), el suceso «la suma de 30 días supera 1.800 unidades» (S₃₀ > 1800) tiene exactamente la misma probabilidad que:',
    opts: ['X₁ > 60', 'X̄ > 60', 'X̄ > 1800', 'Z > 0'],
    ans: 1,
    fb: 'Como S₃₀ = 30·X̄, la desigualdad 30·X̄ > 1800 equivale exactamente a X̄ > 1800/30 = 60.'
  },
  {
    q: '4. ¿Cuál es la desviación típica de la SUMA muestral Sₙ = X₁ + ··· + Xₙ de n variables i.i.d. con desviación σ?',
    opts: ['σ / √n', 'σ · √n', 'n · σ', 'n · σ²'],
    ans: 1,
    fb: 'Var(Sₙ) = n·σ², luego al tomar raíz cuadrada la desviación típica de la suma es √(n·σ²) = σ·√n.'
  },
  {
    q: '5. Si Z ~ N(0, 1) y sabemos que Φ(1.075) = 0.8588, ¿cuánto vale P(Z < −1.075)?',
    opts: ['0.8588', '0.1412', '−0.1412', '0.4294'],
    ans: 1,
    fb: 'Por simetría de N(0,1) alrededor de 0: Φ(−z) = 1 − Φ(z) = 1 − 0.8588 = 0.1412.'
  },
  {
    q: '6. Para reducir a la mitad el error estándar SE(X̄) = σ/√n, el tamaño muestral n debe multiplicarse por:',
    opts: ['2', '4', '√2', '10'],
    ans: 1,
    fb: 'Como el denominador lleva √n, para dividir SE entre 2 necesitamos √(4n) = 2√n, es decir, cuadruplicar la muestra.'
  }
];

let quizScore = 0;
function renderQuiz() {
  quizScore = 0;
  document.getElementById('quiz-score').textContent = `Puntuación: 0 / ${QUIZ.length}`;
  const container = document.getElementById('quiz-list');
  container.innerHTML = QUIZ.map((item, qi) => `
    <div class="quiz-item" data-qi="${qi}">
      <div class="quiz-q">${item.q}</div>
      <div class="quiz-opts">
        ${item.opts.map((opt, oi) => `<button class="quiz-opt" data-oi="${oi}">${opt}</button>`).join('')}
      </div>
      <div class="quiz-fb" hidden></div>
    </div>
  `).join('');

  container.querySelectorAll('.quiz-item').forEach(el => {
    const qi = parseInt(el.dataset.qi, 10);
    const btns = el.querySelectorAll('.quiz-opt');
    const fb = el.querySelector('.quiz-fb');
    btns.forEach(btn => {
      btn.addEventListener('click', () => {
        const oi = parseInt(btn.dataset.oi, 10);
        btns.forEach(b => b.disabled = true);
        if (oi === QUIZ[qi].ans) {
          btn.classList.add('correct');
          quizScore++;
          document.getElementById('quiz-score').textContent = `Puntuación: ${quizScore} / ${QUIZ.length}`;
        } else {
          btn.classList.add('wrong');
          btns[QUIZ[qi].ans].classList.add('correct');
        }
        fb.textContent = QUIZ[qi].fb;
        fb.hidden = false;
      });
    });
  });
}

/* ---------- Inicialización y eventos ---------- */
document.addEventListener('DOMContentLoaded', () => {
  // Pestañas
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active'); btn.setAttribute('aria-selected', 'true');
      document.getElementById('view-' + btn.dataset.tab).classList.add('active');
    });
  });

  // Selector de población
  document.querySelectorAll('.scenario-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stopAnimation();
      document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.popKey = btn.dataset.pop;
      state.sampleMeans = [];
      state.lastSample = state.popKey === 'ficha9' ? SAMPLE_DATA.map(r => r[1]) : drawOneSample(state.n);
      syncThresholdInputs();
      updateAll();
    });
  });

  // Tamaño muestral n (slider y píldoras rápidas)
  const setN = newN => {
    stopAnimation();
    state.n = newN;
    document.getElementById('in-n').value = newN;
    state.sampleMeans = [];
    state.lastSample = (state.popKey === 'ficha9' && newN === 30) ? SAMPLE_DATA.map(r => r[1]) : drawOneSample(newN);
    syncThresholdInputs();
    updateAll();
  };
  document.getElementById('in-n').addEventListener('input', e => setN(parseInt(e.target.value, 10)));
  document.querySelectorAll('.mini-pill').forEach(b => {
    b.addEventListener('click', () => setN(parseInt(b.dataset.n, 10)));
  });

  // Selector Media / Suma / Z y FPC
  document.getElementById('in-stat').addEventListener('change', e => {
    state.stat = e.target.value;
    syncThresholdInputs();
    updateAll();
  });
  document.getElementById('in-fpc').addEventListener('change', e => {
    state.useFpc = e.target.checked;
    syncThresholdInputs();
    updateAll();
  });

  // Evento y umbrales
  document.getElementById('in-op').addEventListener('change', e => {
    state.op = e.target.value;
    syncThresholdInputs();
    updateAll();
  });
  document.getElementById('in-c1').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) { state.c1Mean = statToMean(v); updateAll(); }
  });
  document.getElementById('in-c2').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) { state.c2Mean = statToMean(v); updateAll(); }
  });

  document.getElementById('toggle-ficha-mark').addEventListener('change', e => {
    state.showFichaMark = e.target.checked;
    updateAll();
  });

  // Botones de simulación
  document.getElementById('btn-draw-1').addEventListener('click', () => runSimulationBatch(1, false));
  document.getElementById('btn-draw-200').addEventListener('click', () => runSimulationBatch(200, false));
  document.getElementById('btn-draw-2000').addEventListener('click', () => { stopAnimation(); runSimulationBatch(2000, true); });
  document.getElementById('btn-animate').addEventListener('click', toggleAnimation);
  document.getElementById('btn-sim-reset').addEventListener('click', () => {
    stopAnimation();
    state.sampleMeans = [];
    state.lastSample = state.popKey === 'ficha9' && state.n === 30 ? SAMPLE_DATA.map(r => r[1]) : [];
    updateAll();
  });
  document.getElementById('btn-sim-default').addEventListener('click', () => {
    stopAnimation();
    state.popKey = 'ficha9'; state.n = 30; state.stat = 'mean'; state.useFpc = false;
    state.op = 'gt'; state.c1Mean = 60.0; state.c2Mean = 65.0;
    state.sampleMeans = []; state.lastSample = SAMPLE_DATA.map(r => r[1]);
    document.querySelectorAll('.scenario-btn').forEach(b => b.classList.toggle('active', b.dataset.pop === 'ficha9'));
    document.getElementById('in-n').value = 30;
    document.getElementById('in-stat').value = 'mean';
    document.getElementById('in-fpc').checked = false;
    document.getElementById('in-op').value = 'gt';
    document.getElementById('in-conv-xbar').value = 57.42;
    syncThresholdInputs();
    updateAll();
  });

  // Sliders auxiliares
  document.getElementById('in-conv-xbar').addEventListener('input', updateConverter);
  document.getElementById('explorer-z').addEventListener('input', updateZTableExplorer);

  // Botones desde Ejercicio Examen
  document.getElementById('btn-practice-load').addEventListener('click', () => {
    document.getElementById('btn-sim-default').click();
    document.querySelector('[data-tab="sim"]').click();
    runSimulationBatch(2000, true);
  });
  document.getElementById('btn-practice-sample').addEventListener('click', () => {
    document.getElementById('btn-sim-default').click();
    document.getElementById('in-conv-xbar').value = 57.42;
    updateConverter();
    document.querySelector('[data-tab="sim"]').click();
    document.getElementById('in-conv-xbar').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // Descargas CSV
  document.getElementById('btn-download-sample').addEventListener('click', () => {
    const body = 'id_pob,demanda\n' + SAMPLE_DATA.map(r => `${r[0]},${r[1]}`).join('\n') + '\n';
    downloadCSV('sesion_09_muestra.csv', body);
  });
  document.getElementById('btn-download-pop').addEventListener('click', () => {
    const lines = ['id_pob,demanda'];
    for (let i = 0; i < POP_DATA.length; i++) lines.push(`${i + 1},${POP_DATA[i]}`);
    downloadCSV('sesion_09_poblacion.csv', lines.join('\n') + '\n');
  });

  document.getElementById('btn-quiz-reset').addEventListener('click', renderQuiz);

  populateSampleTable();
  updateZTableExplorer();
  renderQuiz();
  syncThresholdInputs();
  updateAll();
});

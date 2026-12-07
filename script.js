/* ============================================================
   NORMAL TIPIFICADA Y TEOREMA CENTRAL DEL LÍMITE — SESIÓN 9
   Lógica interactiva: registro completo de muestras + inspector + CSV
   ============================================================ */

const N_POP = POP_DATA.length; // 10000
const FICHA9_MU = POP_DATA.reduce((a, b) => a + b, 0) / N_POP; // 50.214244
const FICHA9_SIGMA = Math.sqrt(POP_DATA.reduce((acc, v) => acc + (v - FICHA9_MU) ** 2, 0) / N_POP); // 49.869095
const FICHA9_SAMPLE_MEAN = SAMPLE_DATA.reduce((a, r) => a + r[1], 0) / SAMPLE_DATA.length; // 57.416967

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
    sigma: 100 / Math.sqrt(12),
    finiteN: null,
    xMaxPop: 110
  },
  bimodal: {
    name: 'Bimodal Extrema (picos en 20 y 80)',
    mu: 50.0,
    sigma: Math.sqrt(900 + 64),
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
  c1Mean: 60.0,
  c2Mean: 65.0,
  showFichaMark: true,
  samples: [],      // Array de objetos { id, n, values, popIds, sum, mean, sd }
  selectedIdx: -1,  // Índice en state.samples de la muestra actualmente inspeccionada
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
    return { center: pop.mu, spread: seMean, symbol: 'X̄', fpc, seMean, pop };
  }
  if (state.stat === 'sum') {
    return { center: state.n * pop.mu, spread: state.n * seMean, symbol: `S_${state.n}`, fpc, seMean, pop };
  }
  return { center: 0, spread: 1, symbol: 'Z', fpc, seMean, pop };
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

/* ---------- Extracción de muestras reales con detalle completo ---------- */
function drawSampleRecord(id, n) {
  const values = new Array(n);
  let popIds = null;

  if (state.popKey === 'ficha9') {
    popIds = new Array(n);
    const used = new Set();
    let count = 0;
    while (count < n) {
      const idx = Math.floor(Math.random() * N_POP);
      if (!used.has(idx)) {
        used.add(idx);
        popIds[count] = idx + 1; // id_pob 1..10000
        values[count] = POP_DATA[idx];
        count++;
      }
    }
  } else if (state.popKey === 'uniform') {
    for (let i = 0; i < n; i++) values[i] = Number((Math.random() * 100).toFixed(3));
  } else {
    for (let i = 0; i < n; i++) {
      values[i] = Number((Math.random() < 0.5 ? randNormal(20, 8) : randNormal(80, 8)).toFixed(3));
    }
  }

  let sum = 0;
  for (let i = 0; i < n; i++) sum += values[i];
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) sq += (values[i] - mean) ** 2;
  const sd = n > 1 ? Math.sqrt(sq / (n - 1)) : 0;

  return { id, n, values, popIds, sum, mean, sd };
}

function runSimulationBatch(M, resetFirst = false) {
  if (resetFirst) state.samples = [];
  const baseId = state.samples.length;
  for (let m = 0; m < M; m++) {
    state.samples.push(drawSampleRecord(baseId + m + 1, state.n));
  }
  state.selectedIdx = state.samples.length - 1;
  updateAll(true);
}

function stopAnimation() {
  if (state.animTimer) {
    clearInterval(state.animTimer);
    state.animTimer = null;
    document.getElementById('btn-animate').textContent = '🎬 Animar una a una';
  }
}

function toggleAnimation() {
  if (state.animTimer) {
    stopAnimation();
    return;
  }
  document.getElementById('btn-animate').textContent = '⏸ Pausar animación';
  state.animTimer = setInterval(() => {
    runSimulationBatch(1, false);
    if (state.samples.length >= 200) stopAnimation();
  }, 150);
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

function updateAll(rebuildLogTable = true) {
  const clt = getCltParams();
  const { center, spread, symbol, seMean, pop } = clt;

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
  const M = state.samples.length;
  document.getElementById('sim-m-count').textContent = M.toLocaleString('es-ES');
  const exportBtn1 = document.getElementById('btn-export-sim-csv');
  const exportBtn2 = document.getElementById('btn-export-sim-csv-2');
  exportBtn1.disabled = M === 0;
  exportBtn2.disabled = M === 0;
  exportBtn1.textContent = `⬇ Descargar CSV de simulación (${M})`;
  exportBtn2.textContent = M > 0 ? `⬇ Descargar CSV con las ${M} muestras y sus medias` : '⬇ Generar y Descargar CSV de Resultados';

  if (M === 0) {
    document.getElementById('sim-prob').textContent = '—';
    document.getElementById('sim-desc').textContent = 'Pulsa «+1 Muestra» o «Simular 200 Muestras»';
    document.getElementById('sim-mean-of-means').textContent = '—';
    document.getElementById('sim-sd-of-means').textContent = '—';
  } else {
    const statVals = state.samples.map(s => meanToStat(s.mean));
    const hits = state.samples.filter(s => meetsConditionMean(s.mean)).length;
    const empMean = statVals.reduce((a, b) => a + b, 0) / M;
    const empSd = M > 1 ? Math.sqrt(statVals.reduce((acc, v) => acc + (v - empMean) ** 2, 0) / (M - 1)) : 0;
    document.getElementById('sim-prob').textContent = `${((hits / M) * 100).toFixed(2)} %`;
    document.getElementById('sim-desc').textContent = `${hits} de ${M} muestras cumplen el evento (dif. vs TCL: ${(Math.abs(hits / M - probTheo) * 100).toFixed(2)} pp)`;
    document.getElementById('sim-mean-of-means').textContent = empMean.toFixed(state.stat === 'z' ? 3 : 2);
    document.getElementById('sim-sd-of-means').textContent = M > 1 ? empSd.toFixed(3) : '—';
  }

  const titles = {
    mean: `2. Distribución Muestral de la Media X̄ (n = ${state.n})`,
    sum: `2. Distribución Muestral de la Suma S_${state.n} (n = ${state.n})`,
    z: `2. Distribución Muestral Tipificada Z ~ N(0, 1) (n = ${state.n})`
  };
  document.getElementById('clt-chart-title').textContent = titles[state.stat];

  updateMeanComparisonCard(clt);
  updateConverter();
  renderInspectorAndLog(clt, rebuildLogTable);
  renderPopulationSVG(pop);
  renderCltSVG(clt);
}

/* ---------- Panel dedicado: Promedio de las M medias (Experimental vs Real) ---------- */
function updateMeanComparisonCard(clt) {
  const { seMean, pop } = clt;
  const M = state.samples.length;
  const badge = document.getElementById('conv-badge');

  document.getElementById('mc-real-mu').textContent = pop.mu.toFixed(3);
  document.getElementById('mc-real-se').textContent = `Error estándar teórico SE(X̄) = σ/√${state.n} = ${seMean.toFixed(3)}`;
  document.getElementById('mc-m-label').textContent = M.toLocaleString('es-ES');

  if (M === 0) {
    badge.textContent = 'Esperando simulación…';
    badge.classList.remove('good');
    document.getElementById('mc-exp-mean').textContent = '—';
    document.getElementById('mc-exp-se').textContent = 'Desv. experimental entre medias s_X̄: —';
    document.getElementById('mc-diff-val').textContent = '—';
    document.getElementById('mc-diff-pct').textContent = 'Simula muestras para comparar x̿ con μ';
    document.getElementById('mc-formula-bar').innerHTML =
      `Pulsa <strong>«+1 Muestra»</strong>, <strong>«Simular 200 Muestras»</strong> o <strong>«Simular 2.000 Muestras»</strong> para ver aquí el promedio de todas las medias muestrales frente a la media real <strong>&mu; = ${pop.mu.toFixed(3)}</strong>.`;
    return;
  }

  let sumMeans = 0;
  for (let i = 0; i < M; i++) sumMeans += state.samples[i].mean;
  const grandMean = sumMeans / M;

  let sqMeans = 0;
  for (let i = 0; i < M; i++) sqMeans += (state.samples[i].mean - grandMean) ** 2;
  const sdMeans = M > 1 ? Math.sqrt(sqMeans / (M - 1)) : 0;

  const diff = grandMean - pop.mu;
  const absDiff = Math.abs(diff);
  const relErrPct = pop.mu !== 0 ? (absDiff / Math.abs(pop.mu)) * 100 : 0;

  document.getElementById('mc-exp-mean').textContent = grandMean.toFixed(3);
  document.getElementById('mc-exp-se').textContent = M > 1
    ? `Desv. experimental entre medias s_X̄ = ${sdMeans.toFixed(3)} (real: ${seMean.toFixed(3)})`
    : 'Simula al menos 2 muestras para medir dispersión entre medias';

  document.getElementById('mc-diff-val').textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(3)}`;
  document.getElementById('mc-diff-pct').textContent = `Error absoluto: ${absDiff.toFixed(3)} u. (${relErrPct.toFixed(2)} % respecto a μ)`;

  if (relErrPct <= 2.0) {
    badge.textContent = `✓ Alta convergencia (error ${relErrPct.toFixed(2)} %)`;
    badge.classList.add('good');
  } else {
    badge.textContent = `M = ${M} muestras (error ${relErrPct.toFixed(2)} %)`;
    badge.classList.remove('good');
  }

  const termsPreview = M <= 6
    ? state.samples.map(s => s.mean.toFixed(2)).join(' + ')
    : `${state.samples.slice(0, 4).map(s => s.mean.toFixed(2)).join(' + ')} + … + ${state.samples[M - 1].mean.toFixed(2)}`;

  document.getElementById('mc-formula-bar').innerHTML =
    `<strong>Promedio de las ${M} medias (Media Experimental):</strong> &nbsp;` +
    `x̿ = (${termsPreview}) / ${M} = <strong>${sumMeans.toFixed(2)} / ${M} = ${grandMean.toFixed(3)}</strong> ` +
    `&nbsp;vs.&nbsp; <strong>Media Real &mu; = ${pop.mu.toFixed(3)}</strong> ` +
    `&nbsp;&rarr;&nbsp; Diferencia = <strong>${diff >= 0 ? '+' : ''}${diff.toFixed(3)}</strong> (${relErrPct.toFixed(2)} %).`;
}

/* ---------- Inspector detallado de una muestra + Tabla de las M muestras ---------- */
function renderInspectorAndLog(clt, rebuildTable = true) {
  const M = state.samples.length;
  const badge = document.getElementById('log-total-badge');
  badge.textContent = M === 1 ? '1 muestra simulada' : `${M.toLocaleString('es-ES')} muestras simuladas`;

  const prevBtn = document.getElementById('btn-prev-sample');
  const nextBtn = document.getElementById('btn-next-sample');
  const inspector = document.getElementById('sample-inspector');
  const tableWrap = document.getElementById('sim-table-wrap');
  const tbody = document.getElementById('sim-log-tbody');
  const tfoot = document.getElementById('sim-log-tfoot');

  if (M === 0) {
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    tableWrap.hidden = true;
    tbody.innerHTML = '';
    tfoot.innerHTML = '';
    inspector.innerHTML =
      `<div class="inspector-empty">Todavía no has simulado muestras. Pulsa <strong>«+1 Muestra»</strong> o <strong>«Simular 200 Muestras»</strong> arriba para ver cómo salió cada muestra, todos sus valores extraídos y el cálculo exacto de su media.</div>`;
    return;
  }

  if (state.selectedIdx < 0 || state.selectedIdx >= M) state.selectedIdx = M - 1;
  prevBtn.disabled = state.selectedIdx <= 0;
  nextBtn.disabled = state.selectedIdx >= M - 1;

  const sel = state.samples[state.selectedIdx];
  const zSel = (sel.mean - clt.pop.mu) / clt.seMean;
  const hitSel = meetsConditionMean(sel.mean);

  const chipsHtml = sel.values.map((v, i) => {
    const idTag = sel.popIds ? ` <span class="chip-idx" title="id_pob=${sel.popIds[i]}">[id:${sel.popIds[i]}]</span>` : '';
    return `<span class="val-chip"><span class="chip-idx">x<sub>${i + 1}</sub>=</span><strong>${v.toFixed(2)}</strong>${idTag}</span>`;
  }).join('');

  const previewSumTerms = sel.values.length <= 6
    ? sel.values.map(v => v.toFixed(2)).join(' + ')
    : `${sel.values.slice(0, 4).map(v => v.toFixed(2)).join(' + ')} + … + ${sel.values[sel.values.length - 1].toFixed(2)}`;

  inspector.innerHTML = `
    <div class="inspector-top">
      <div class="inspector-title">
        🔎 Detalle de la Muestra <strong>#${sel.id}</strong> (de ${M}) · Tamaño <strong>n = ${sel.n}</strong>
      </div>
      <div>
        <span class="badge-hit ${hitSel ? 'yes' : 'no'}">${hitSel ? '✓ Cumple el evento' : 'No cumple el evento'}</span>
      </div>
    </div>
    <div class="inspector-formula">
      <strong>Cálculo verificado de su media:</strong> &nbsp;
      x̄<sub>#${sel.id}</sub> = (${previewSumTerms}) / ${sel.n} = <strong>${sel.sum.toFixed(3)}</strong> / ${sel.n} =
      <strong class="mean-pill">x̄ = ${sel.mean.toFixed(3)}</strong>
      &nbsp;|&nbsp; Desv. muestral <strong>s = ${sel.sd.toFixed(3)}</strong>
      &nbsp;|&nbsp; Tipificado <strong>z = ${zSel >= 0 ? '+' : ''}${zSel.toFixed(3)}</strong>
    </div>
    <div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:0.3rem;">
      Los <strong>${sel.n} valores individuales</strong> que salieron en la Muestra #${sel.id} (dibujados en naranja en el Gráfico 1):
    </div>
    <div class="chips-wrap">${chipsHtml}</div>
  `;

  tableWrap.hidden = false;
  if (rebuildTable) {
    const rowsHtml = new Array(M);
    let runningSumMeans = 0;
    for (let idx = 0; idx < M; idx++) {
      const s = state.samples[idx];
      runningSumMeans += s.mean;
      const runningAvgMean = runningSumMeans / (idx + 1);
      const errVsMu = runningAvgMean - clt.pop.mu;
      const z = (s.mean - clt.pop.mu) / clt.seMean;
      const hit = meetsConditionMean(s.mean);
      const valsText = s.values.length <= 10
        ? s.values.map(v => v.toFixed(2)).join(', ')
        : s.values.slice(0, 6).map(v => v.toFixed(2)).join(', ') + `, … (${s.n} datos; clic para ver)`;
      rowsHtml[idx] = `<tr data-sidx="${idx}" class="${idx === state.selectedIdx ? 'selected-sample-row' : ''}">
        <td><strong>#${s.id}</strong></td>
        <td>${s.n}</td>
        <td class="values-preview">${valsText}</td>
        <td>${s.sum.toFixed(2)}</td>
        <td class="mean-cell">${s.mean.toFixed(3)}</td>
        <td><strong>${runningAvgMean.toFixed(3)}</strong></td>
        <td>${errVsMu >= 0 ? '+' : ''}${errVsMu.toFixed(3)}</td>
        <td>${z >= 0 ? '+' : ''}${z.toFixed(3)}</td>
        <td><span class="badge-hit ${hit ? 'yes' : 'no'}">${hit ? 'Sí' : 'No'}</span></td>
      </tr>`;
    }
    tbody.innerHTML = rowsHtml.join('');

    const finalGrandMean = runningSumMeans / M;
    const finalDiff = finalGrandMean - clt.pop.mu;
    const finalPct = clt.pop.mu !== 0 ? (Math.abs(finalDiff) / Math.abs(clt.pop.mu)) * 100 : 0;
    tfoot.innerHTML = `<tr>
      <td colspan="4">RESUMEN EXPERIMENTAL (${M} muestras de n=${state.n}) vs. MEDIA REAL (μ = ${clt.pop.mu.toFixed(3)})</td>
      <td>x̿ = ${finalGrandMean.toFixed(3)}</td>
      <td>μ = ${clt.pop.mu.toFixed(3)}</td>
      <td colspan="3">Dif: ${finalDiff >= 0 ? '+' : ''}${finalDiff.toFixed(3)} (${finalPct.toFixed(2)} %)</td>
    </tr>`;

    const activeRow = tbody.querySelector('tr.selected-sample-row');
    if (activeRow) activeRow.scrollIntoView({ block: 'nearest' });
  } else {
    tbody.querySelectorAll('tr.selected-sample-row').forEach(r => r.classList.remove('selected-sample-row'));
    const row = tbody.querySelector(`tr[data-sidx="${state.selectedIdx}"]`);
    if (row) {
      row.classList.add('selected-sample-row');
      row.scrollIntoView({ block: 'nearest' });
    }
  }
}

/* ---------- Exportación CSV de todas las muestras simuladas ---------- */
function exportSimulatedSamplesCSV() {
  const M = state.samples.length;
  if (M === 0) return;
  const clt = getCltParams();
  const n = state.samples[0].n;
  const hasIds = Boolean(state.samples[0].popIds);

  const xCols = [];
  for (let i = 1; i <= n; i++) xCols.push(`x_${i}`);
  const idCols = [];
  if (hasIds) {
    for (let i = 1; i <= n; i++) idCols.push(`id_pob_${i}`);
  }

  const header = [
    'muestra_num',
    'poblacion',
    'tamano_n',
    'media_real_mu',
    'suma_Sn',
    'media_muestral_xbar',
    'promedio_acumulado_medias_xbarbar',
    'diferencia_experimental_vs_real',
    'error_relativo_pct',
    'desv_muestral_s',
    'z_tipificado',
    'cumple_evento',
    ...xCols,
    ...idCols
  ].join(',');

  const lines = [header];
  let runningSum = 0;
  for (let idx = 0; idx < M; idx++) {
    const s = state.samples[idx];
    runningSum += s.mean;
    const runningAvg = runningSum / (idx + 1);
    const diff = runningAvg - clt.pop.mu;
    const relPct = clt.pop.mu !== 0 ? (Math.abs(diff) / Math.abs(clt.pop.mu)) * 100 : 0;
    const z = (s.mean - clt.pop.mu) / clt.seMean;
    const hit = meetsConditionMean(s.mean) ? 1 : 0;
    const row = [
      s.id,
      state.popKey,
      s.n,
      clt.pop.mu.toFixed(4),
      s.sum.toFixed(3),
      s.mean.toFixed(4),
      runningAvg.toFixed(4),
      diff.toFixed(4),
      relPct.toFixed(3),
      s.sd.toFixed(4),
      z.toFixed(4),
      hit,
      ...s.values.map(v => v.toFixed(3)),
      ...(hasIds ? s.popIds : [])
    ];
    lines.push(row.join(','));
  }

  // Fila final de resumen en el CSV comparando promedio total de las M medias vs media real
  const grandMean = runningSum / M;
  const totalDiff = grandMean - clt.pop.mu;
  const totalPct = clt.pop.mu !== 0 ? (Math.abs(totalDiff) / Math.abs(clt.pop.mu)) * 100 : 0;
  const padEmpty = new Array(3 + xCols.length + idCols.length).fill('');
  lines.push([
    'PROMEDIO_TOTAL_MEDIAS',
    state.popKey,
    n,
    clt.pop.mu.toFixed(4),
    '',
    grandMean.toFixed(4),
    grandMean.toFixed(4),
    totalDiff.toFixed(4),
    totalPct.toFixed(3),
    ...padEmpty
  ].join(','));

  // Incluir BOM UTF-8 (\uFEFF) para apertura directa y limpia en Excel
  const csvContent = '\uFEFF' + lines.join('\n') + '\n';
  downloadCSV(`resultados_tcl_${M}_muestras_n${n}.csv`, csvContent);
}

/* ---------- Gráfico 1: Población original X + muestra inspeccionada ---------- */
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

  const parts = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Población original y muestra inspeccionada">`];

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

  // Media poblacional mu
  parts.push(`<line x1="${sx(pop.mu).toFixed(1)}" y1="${padT}" x2="${sx(pop.mu).toFixed(1)}" y2="${sy(0)}" stroke="#64748B" stroke-dasharray="4 3" stroke-width="1.4"/>`);
  parts.push(`<text x="${(sx(pop.mu) + 4).toFixed(1)}" y="${padT + 11}" font-size="10.5" fill="#475569" font-weight="700">μ = ${pop.mu.toFixed(1)}</text>`);

  // Mostrar la muestra actualmente seleccionada en state.samples (o la oficial de Ficha 9 si aún M=0)
  const activeSample = (state.samples.length > 0 && state.selectedIdx >= 0)
    ? state.samples[state.selectedIdx]
    : (state.popKey === 'ficha9' && state.n === 30 ? { id: 'Ficha 9', values: SAMPLE_DATA.map(r => r[1]), mean: FICHA9_SAMPLE_MEAN } : null);

  if (activeSample && activeSample.values.length) {
    activeSample.values.forEach((v, idx) => {
      const vc = Math.max(xMin, Math.min(xMax, v));
      const jitterY = sy(0) - 6 - (idx % 3) * 4.5;
      parts.push(`<circle cx="${sx(vc).toFixed(1)}" cy="${jitterY.toFixed(1)}" r="3.4" fill="#D97706" opacity="0.84"/>`);
    });
    const xm = sx(Math.max(xMin, Math.min(xMax, activeSample.mean)));
    const labelTag = typeof activeSample.id === 'number' ? `x̄_#${activeSample.id} = ${activeSample.mean.toFixed(2)}` : `x̄ (Ficha 9) = ${activeSample.mean.toFixed(2)}`;
    parts.push(`<line x1="${xm.toFixed(1)}" y1="${padT + 18}" x2="${xm.toFixed(1)}" y2="${sy(0)}" stroke="#6D28D9" stroke-width="2.2"/>`);
    parts.push(`<circle cx="${xm.toFixed(1)}" cy="${(padT + 20).toFixed(1)}" r="4.3" fill="#6D28D9"/>`);
    parts.push(`<text x="${(xm + 5).toFixed(1)}" y="${padT + 24}" font-size="10.5" fill="#6D28D9" font-weight="700">${labelTag}</text>`);
  }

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

/* ---------- Gráfico 2: Distribución muestral de X_bar / S_n / Z ---------- */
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

  const M = state.samples.length;
  if (M >= 1) {
    const bins = 24;
    const bw = (xMax - xMin) / bins;
    const counts = new Array(bins).fill(0);
    const statVals = state.samples.map(s => meanToStat(s.mean));

    if (M >= 5) {
      statVals.forEach(v => {
        const idx = Math.floor((v - xMin) / bw);
        if (idx >= 0 && idx < bins) counts[idx]++;
      });
      counts.forEach((cnt, i) => {
        if (cnt === 0) return;
        const dens = cnt / (M * bw);
        const x0 = sx(xMin + i * bw), x1 = sx(xMin + (i + 1) * bw);
        const y0 = sy(Math.min(yMax, dens)), bh = sy(0) - y0;
        parts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${Math.max(0, x1 - x0 - 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="rgba(59,109,17,0.20)" stroke="#3B6D11" stroke-width="1.2"/>`);
      });
    }

    // Si hay pocas muestras (<= 60), mostrar también cada media individual como punto verde sobre el eje
    if (M <= 60) {
      statVals.forEach((v, i) => {
        if (v < xMin || v > xMax) return;
        const isSel = i === state.selectedIdx;
        parts.push(`<circle cx="${sx(v).toFixed(1)}" cy="${(sy(0) - 6).toFixed(1)}" r="${isSel ? 5.0 : 3.3}" fill="${isSel ? '#D97706' : '#3B6D11'}" opacity="${isSel ? '1' : '0.78'}"/>`);
      });
    }

    // Línea naranja vertical marcando exactamente dónde cayó la media de la muestra inspeccionada #k
    if (state.selectedIdx >= 0 && state.selectedIdx < M) {
      const selS = state.samples[state.selectedIdx];
      const vSel = meanToStat(selS.mean);
      if (vSel >= xMin && vSel <= xMax) {
        const xs = sx(vSel);
        parts.push(`<line x1="${xs.toFixed(1)}" y1="${padT + 20}" x2="${xs.toFixed(1)}" y2="${sy(0)}" stroke="#D97706" stroke-width="2.2"/>`);
        parts.push(`<circle cx="${xs.toFixed(1)}" cy="${(padT + 22).toFixed(1)}" r="4.2" fill="#D97706"/>`);
        parts.push(`<text x="${(xs + 4).toFixed(1)}" y="${padT + 26}" font-size="10" fill="#B45309" font-weight="700">#${selS.id}: ${vSel.toFixed(state.stat === 'z' ? 2 : 2)}</text>`);
      }
    }
  }

  // Área sombreada del evento y campana normal teórica del TCL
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
    parts.push(`<polygon points="${poly}" fill="rgba(24,95,165,0.26)"/>`);
  }
  parts.push(`<polyline points="${curvePts.join(' ')}" fill="none" stroke="#185FA5" stroke-width="2.4"/>`);

  // Línea roja punteada: Centro real poblacional (μ)
  const xReal = sx(center);
  parts.push(`<line x1="${xReal.toFixed(1)}" y1="${padT}" x2="${xReal.toFixed(1)}" y2="${sy(0)}" stroke="#B91C1C" stroke-dasharray="4 3" stroke-width="1.7"/>`);
  parts.push(`<text x="${(xReal - 4).toFixed(1)}" y="${padT + 11}" text-anchor="end" font-size="9.8" fill="#B91C1C" font-weight="700">Real: ${center.toFixed(state.stat === 'z' ? 2 : 2)}</text>`);

  // Línea verde sólida: Promedio experimental de las M medias (x̿)
  if (M >= 1) {
    const avgMeanRaw = state.samples.reduce((a, s) => a + s.mean, 0) / M;
    const expVal = meanToStat(avgMeanRaw);
    if (expVal >= xMin && expVal <= xMax) {
      const xExp = sx(expVal);
      parts.push(`<line x1="${xExp.toFixed(1)}" y1="${padT + 14}" x2="${xExp.toFixed(1)}" y2="${sy(0)}" stroke="#3B6D11" stroke-width="2.3"/>`);
      parts.push(`<circle cx="${xExp.toFixed(1)}" cy="${(padT + 16).toFixed(1)}" r="4.0" fill="#3B6D11"/>`);
      parts.push(`<text x="${(xExp + 4).toFixed(1)}" y="${padT + 19}" font-size="9.8" fill="#3B6D11" font-weight="700">Exp x̿: ${expVal.toFixed(state.stat === 'z' ? 2 : 2)}</text>`);
    }
  }

  // Marcador morado de la muestra oficial Ficha 9 (x_bar = 57.417)
  if (state.showFichaMark && state.popKey === 'ficha9') {
    const fVal = meanToStat(FICHA9_SAMPLE_MEAN);
    if (fVal >= xMin && fVal <= xMax) {
      const xf = sx(fVal);
      parts.push(`<line x1="${xf.toFixed(1)}" y1="${padT + 6}" x2="${xf.toFixed(1)}" y2="${sy(0)}" stroke="#6D28D9" stroke-dasharray="4 2" stroke-width="1.8"/>`);
      parts.push(`<text x="${(xf + 4).toFixed(1)}" y="${padT + 13}" font-size="9.8" fill="#6D28D9" font-weight="700">Ficha 9 (${fVal.toFixed(state.stat === 'z' ? 2 : 1)})</text>`);
    }
  }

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

/* ---------- Explorador tabla N(0,1) ---------- */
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

/* ---------- Tabla de los 30 registros oficiales + descargas CSV ---------- */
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
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active'); btn.setAttribute('aria-selected', 'true');
      document.getElementById('view-' + btn.dataset.tab).classList.add('active');
    });
  });

  document.querySelectorAll('.scenario-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stopAnimation();
      document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.popKey = btn.dataset.pop;
      state.samples = [];
      state.selectedIdx = -1;
      syncThresholdInputs();
      updateAll(true);
    });
  });

  const setN = newN => {
    stopAnimation();
    state.n = newN;
    document.getElementById('in-n').value = newN;
    state.samples = [];
    state.selectedIdx = -1;
    syncThresholdInputs();
    updateAll(true);
  };
  document.getElementById('in-n').addEventListener('input', e => setN(parseInt(e.target.value, 10)));
  document.querySelectorAll('.mini-pill').forEach(b => {
    b.addEventListener('click', () => setN(parseInt(b.dataset.n, 10)));
  });

  document.getElementById('in-stat').addEventListener('change', e => {
    state.stat = e.target.value;
    syncThresholdInputs();
    updateAll(true);
  });
  document.getElementById('in-fpc').addEventListener('change', e => {
    state.useFpc = e.target.checked;
    syncThresholdInputs();
    updateAll(true);
  });

  document.getElementById('in-op').addEventListener('change', e => {
    state.op = e.target.value;
    syncThresholdInputs();
    updateAll(true);
  });
  document.getElementById('in-c1').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) { state.c1Mean = statToMean(v); updateAll(true); }
  });
  document.getElementById('in-c2').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) { state.c2Mean = statToMean(v); updateAll(true); }
  });

  document.getElementById('toggle-ficha-mark').addEventListener('change', e => {
    state.showFichaMark = e.target.checked;
    updateAll(false);
  });

  // Botones de simulación:
  // "+1 Muestra" acumula 1 muestra nueva y la selecciona para ver cómo salió y su media.
  // "Simular 200 Muestras" genera exactamente 200 muestras (#1 a #200).
  // "Simular 2.000 Muestras" genera exactamente 2.000 muestras (#1 a #2000).
  document.getElementById('btn-draw-1').addEventListener('click', () => { stopAnimation(); runSimulationBatch(1, false); });
  document.getElementById('btn-draw-200').addEventListener('click', () => { stopAnimation(); runSimulationBatch(200, true); });
  document.getElementById('btn-draw-2000').addEventListener('click', () => { stopAnimation(); runSimulationBatch(2000, true); });
  document.getElementById('btn-animate').addEventListener('click', toggleAnimation);

  // Selección de cualquier muestra en la tabla o con Anterior / Siguiente
  document.getElementById('sim-log-tbody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-sidx]');
    if (!tr) return;
    state.selectedIdx = parseInt(tr.dataset.sidx, 10);
    const clt = getCltParams();
    renderInspectorAndLog(clt, false);
    renderPopulationSVG(clt.pop);
    renderCltSVG(clt);
  });
  document.getElementById('btn-prev-sample').addEventListener('click', () => {
    if (state.selectedIdx > 0) {
      state.selectedIdx--;
      const clt = getCltParams();
      renderInspectorAndLog(clt, false);
      renderPopulationSVG(clt.pop);
      renderCltSVG(clt);
    }
  });
  document.getElementById('btn-next-sample').addEventListener('click', () => {
    if (state.selectedIdx < state.samples.length - 1) {
      state.selectedIdx++;
      const clt = getCltParams();
      renderInspectorAndLog(clt, false);
      renderPopulationSVG(clt.pop);
      renderCltSVG(clt);
    }
  });

  // Exportar CSV de resultados de la simulación
  document.getElementById('btn-export-sim-csv').addEventListener('click', exportSimulatedSamplesCSV);
  document.getElementById('btn-export-sim-csv-2').addEventListener('click', exportSimulatedSamplesCSV);

  document.getElementById('btn-sim-reset').addEventListener('click', () => {
    stopAnimation();
    state.samples = [];
    state.selectedIdx = -1;
    updateAll(true);
  });
  document.getElementById('btn-sim-default').addEventListener('click', () => {
    stopAnimation();
    state.popKey = 'ficha9'; state.n = 30; state.stat = 'mean'; state.useFpc = false;
    state.op = 'gt'; state.c1Mean = 60.0; state.c2Mean = 65.0;
    state.samples = []; state.selectedIdx = -1;
    document.querySelectorAll('.scenario-btn').forEach(b => b.classList.toggle('active', b.dataset.pop === 'ficha9'));
    document.getElementById('in-n').value = 30;
    document.getElementById('in-stat').value = 'mean';
    document.getElementById('in-fpc').checked = false;
    document.getElementById('in-op').value = 'gt';
    document.getElementById('in-conv-xbar').value = 57.42;
    syncThresholdInputs();
    updateAll(true);
  });

  document.getElementById('in-conv-xbar').addEventListener('input', updateConverter);
  document.getElementById('explorer-z').addEventListener('input', updateZTableExplorer);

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
  updateAll(true);
});

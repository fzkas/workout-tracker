/* Small dependency-free SVG/HTML chart helpers + the body muscle map. */
(function () {
  const esc = s => H.esc(s);
  const GROUP_VAR = { Chest: 1, Back: 2, Shoulders: 3, Arms: 4, Legs: 5, Core: 6 };
  const groupColor = g => `var(--series-${GROUP_VAR[g] || 1})`;

  /** Horizontal bar list. rows: [{label, value, display?, color?, tip?, sub?}] */
  function barList(rows, { max, empty = 'No data yet' } = {}) {
    rows = rows.filter(r => r.value > 0);
    if (!rows.length) return `<div class="empty-mini">${empty}</div>`;
    const m = max || Math.max(...rows.map(r => r.value));
    return `<div class="barlist">${rows.map(r => `
      <div class="barlist-row" data-tip="${esc(r.tip || `${r.label}: ${r.display || H.fmtNum(r.value, 1)}`)}">
        <div class="barlist-label">${r.color ? `<i class="swatch" style="background:${r.color}"></i>` : ''}${esc(r.label)}${r.sub ? `<span class="muted"> ${esc(r.sub)}</span>` : ''}</div>
        <div class="barlist-track"><div class="barlist-fill" style="width:${Math.max(1.5, (r.value / m) * 100)}%;${r.color ? `background:${r.color}` : ''}"></div></div>
        <div class="barlist-val">${esc(r.display || H.fmtNum(r.value, 1))}</div>
      </div>`).join('')}</div>`;
  }

  /** Donut with legend. rows: [{label, value, color}] */
  function donut(rows, { center = '', centerSub = '' } = {}) {
    rows = rows.filter(r => r.value > 0);
    const total = rows.reduce((a, r) => a + r.value, 0);
    if (!total) return `<div class="empty-mini">No data yet</div>`;
    const R = 60, r = 40, cx = 70, cy = 70;
    let a0 = -Math.PI / 2;
    const gap = rows.length > 1 ? 0.025 : 0;
    const arcs = rows.map(row => {
      const frac = row.value / total;
      const a1 = a0 + frac * Math.PI * 2;
      const s = a0 + gap / 2, e = Math.max(s + 0.001, a1 - gap / 2);
      const large = e - s > Math.PI ? 1 : 0;
      const p = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
      const d = frac >= 0.999
        ? `M${cx - R},${cy} a${R},${R} 0 1,0 ${2 * R},0 a${R},${R} 0 1,0 ${-2 * R},0 M${cx - r},${cy} a${r},${r} 0 1,1 ${2 * r},0 a${r},${r} 0 1,1 ${-2 * r},0`
        : `M${p(R, s)} A${R},${R} 0 ${large} 1 ${p(R, e)} L${p(r, e)} A${r},${r} 0 ${large} 0 ${p(r, s)} Z`;
      a0 = a1;
      return `<path d="${d}" fill="${row.color}" fill-rule="evenodd" class="mark" data-tip="${esc(row.label)}: ${H.fmtNum(row.value, 1)} sets (${Math.round(frac * 100)}%)"/>`;
    }).join('');
    return `<div class="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Distribution chart">${arcs}
        <text x="70" y="68" text-anchor="middle" class="donut-center">${esc(center)}</text>
        <text x="70" y="86" text-anchor="middle" class="donut-sub">${esc(centerSub)}</text>
      </svg>
      <ul class="legend">${rows.map(r => `<li><i class="swatch" style="background:${r.color}"></i>${esc(r.label)}<b>${Math.round((r.value / total) * 100)}%</b></li>`).join('')}</ul>
    </div>`;
  }

  /** Radar chart over a fixed set of axes. rows: [{label, value}] */
  function radar(rows) {
    const max = Math.max(...rows.map(r => r.value), 1);
    const n = rows.length, cx = 130, cy = 120, R = 85;
    const pt = (i, f) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f];
    };
    const rings = [0.25, 0.5, 0.75, 1].map(f => `<polygon class="grid" points="${rows.map((_, i) => pt(i, f).join(',')).join(' ')}"/>`).join('');
    const spokes = rows.map((_, i) => `<line class="grid" x1="${cx}" y1="${cy}" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}"/>`).join('');
    const poly = rows.map((r, i) => pt(i, r.value / max).join(',')).join(' ');
    const dots = rows.map((r, i) => { const [x, y] = pt(i, r.value / max); return `<circle cx="${x}" cy="${y}" r="4" class="radar-dot"/><circle cx="${x}" cy="${y}" r="14" fill="transparent" data-tip="${esc(r.label)}: ${H.fmtNum(r.value, 1)} sets"/>`; }).join('');
    const labels = rows.map((r, i) => {
      const [x, y] = pt(i, 1.2);
      const anchor = Math.abs(x - cx) < 5 ? 'middle' : x > cx ? 'start' : 'end';
      return `<text x="${x}" y="${y + 4}" text-anchor="${anchor}" class="axis-label">${esc(r.label)}</text>`;
    }).join('');
    return `<svg viewBox="0 0 260 240" class="radar" role="img" aria-label="Muscle group radar">${rings}${spokes}<polygon class="radar-area" points="${poly}"/>${dots}${labels}</svg>`;
  }

  const niceMax = v => {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  };
  const shortNum = v => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${+v.toFixed(1)}`);

  /** Column chart. rows: [{label, value, tip}] */
  function columns(rows, { height = 180, fmt = shortNum } = {}) {
    if (!rows.length || !rows.some(r => r.value > 0)) return `<div class="empty-mini">No data yet</div>`;
    const W = 420, Hh = height, padL = 40, padB = 24, padT = 10;
    const max = niceMax(Math.max(...rows.map(r => r.value)));
    const iw = W - padL - 8, ih = Hh - padB - padT;
    const bw = iw / rows.length;
    const barW = Math.min(36, bw - 4);
    const ticks = [0, 0.5, 1].map(f => `<line class="grid" x1="${padL}" x2="${W - 8}" y1="${padT + ih - f * ih}" y2="${padT + ih - f * ih}"/><text class="axis-label" x="${padL - 6}" y="${padT + ih - f * ih + 4}" text-anchor="end">${fmt(max * f)}</text>`).join('');
    const every = Math.ceil(rows.length / 6);
    const bars = rows.map((r, i) => {
      const h = (r.value / max) * ih;
      const x = padL + i * bw + (bw - barW) / 2;
      const y = padT + ih - h;
      const rad = Math.min(4, h / 2, barW / 2);
      const path = h > 0 ? `M${x},${padT + ih} V${y + rad} Q${x},${y} ${x + rad},${y} H${x + barW - rad} Q${x + barW},${y} ${x + barW},${y + rad} V${padT + ih} Z` : '';
      return `<g data-tip="${esc(r.tip || `${r.label}: ${fmt(r.value)}`)}"><rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih}" fill="transparent"/>${path ? `<path d="${path}" class="col-bar mark"/>` : ''}</g>
        ${i % every === 0 ? `<text class="axis-label" x="${x + barW / 2}" y="${Hh - 6}" text-anchor="middle">${esc(r.label)}</text>` : ''}`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${Hh}" class="chart" role="img">${ticks}<line class="baseline" x1="${padL}" x2="${W - 8}" y1="${padT + ih}" y2="${padT + ih}"/>${bars}</svg>`;
  }

  /** Line chart. points: [{t (ms), v, tip}] */
  function line(points, { height = 200, fmt = shortNum, unit = '' } = {}) {
    if (!points.length) return `<div class="empty-mini">No data yet</div>`;
    const W = 480, Hh = height, padL = 48, padB = 24, padT = 12, padR = 14;
    const vs = points.map(p => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (lo === hi) { lo -= 1; hi += 1; }
    const span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
    const t0 = points[0].t, t1 = points[points.length - 1].t || t0 + 1;
    const iw = W - padL - padR, ih = Hh - padT - padB;
    const X = t => padL + (t1 === t0 ? iw / 2 : ((t - t0) / (t1 - t0)) * iw);
    const Y = v => padT + ih - ((v - lo) / (hi - lo)) * ih;
    const ticks = [0, 0.5, 1].map(f => { const v = lo + (hi - lo) * f; return `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis-label" x="${padL - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }).join('');
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t)},${Y(p.v)}`).join(' ');
    const dateLbl = t => H.fmtDate(t, { month: 'short', day: 'numeric' });
    const xl = points.length > 1 ? `<text class="axis-label" x="${padL}" y="${Hh - 6}">${dateLbl(t0)}</text><text class="axis-label" x="${W - padR}" y="${Hh - 6}" text-anchor="end">${dateLbl(t1)}</text>` : `<text class="axis-label" x="${X(t0)}" y="${Hh - 6}" text-anchor="middle">${dateLbl(t0)}</text>`;
    const showDots = points.length <= 40;
    const hits = points.map((p, i) => {
      const prev = i ? X(points[i - 1].t) : padL, next = i < points.length - 1 ? X(points[i + 1].t) : W - padR;
      const x0 = i ? (prev + X(p.t)) / 2 : padL, x1 = i < points.length - 1 ? (X(p.t) + next) / 2 : W - padR;
      return `<g class="hover-col" data-tip="${esc(p.tip || `${dateLbl(p.t)}: ${fmt(p.v)}${unit}`)}"><rect x="${x0}" y="${padT}" width="${Math.max(1, x1 - x0)}" height="${ih}" fill="transparent"/><line class="crosshair" x1="${X(p.t)}" x2="${X(p.t)}" y1="${padT}" y2="${padT + ih}"/><circle class="hover-dot" cx="${X(p.t)}" cy="${Y(p.v)}" r="5"/></g>`;
    }).join('');
    const dots = showDots ? points.map(p => `<circle class="line-dot" cx="${X(p.t)}" cy="${Y(p.v)}" r="3.5"/>`).join('') : '';
    return `<svg viewBox="0 0 ${W} ${Hh}" class="chart" role="img">${ticks}<path d="${d}" class="line-path"/>${dots}${xl}${hits}</svg>`;
  }

  /* ---------------- Body map ---------------- */
  // Shapes are drawn for the figure's left half (x < 100) and mirrored.
  const FRONT = {
    // one continuous half-silhouette (neck → shoulder → arm → hand → torso → leg → foot), mirrored
    _base: `
      <ellipse cx="100" cy="29" rx="15" ry="19"/>
      <path d="M100,46 L93,47 L92,60 Q80,63 68,67 Q54,71 50,86 Q44,100 42,118 Q38,140 34,160 Q30,185 30,205 Q28,222 33,229 Q40,232 41,218 Q44,195 48,170 Q54,150 58,132 L62,112 Q66,150 70,180 Q68,200 68,214 Q65,250 68,290 Q70,315 70,325 Q66,350 70,378 L70,392 Q65,400 72,405 L88,405 Q91,397 87,390 Q90,360 88,330 Q92,315 92,300 Q96,262 98,232 L100,228 Z"/>`,
    traps: '<path d="M92,56 L76,68 L92,66 Z"/>',
    side_delts: '<ellipse cx="56" cy="88" rx="8" ry="14" transform="rotate(15 56 88)"/>',
    front_delts: '<ellipse cx="66" cy="82" rx="11" ry="13" transform="rotate(-25 66 82)"/>',
    chest: '<path d="M98,72 L77,75 Q67,88 72,106 Q85,117 98,112 Z"/>',
    biceps: '<ellipse cx="50" cy="118" rx="8" ry="20" transform="rotate(10 50 118)"/>',
    forearms: '<ellipse cx="41" cy="168" rx="7.5" ry="23" transform="rotate(9 41 168)"/>',
    abs: '<rect x="89" y="118" width="10" height="64" rx="4"/>',
    obliques: '<path d="M86,118 L75,116 Q71,150 77,182 L86,184 Z"/>',
    abductors: '<ellipse cx="70" cy="221" rx="5" ry="12"/>',
    quads: '<ellipse cx="82" cy="260" rx="13" ry="40" transform="rotate(4 82 260)"/>',
    adductors: '<path d="M98,224 L92,228 Q89,250 96,268 L99,262 Z"/>',
    calves: '<ellipse cx="76" cy="340" rx="6" ry="24"/>',
  };
  const BACK = {
    _base: FRONT._base,
    upper_back: '<path d="M99,92 L86,82 L78,92 L84,122 L99,128 Z"/>',
    traps: '<path d="M100,48 L88,60 L70,72 L86,80 L100,112 Z"/>',
    side_delts: '<ellipse cx="54" cy="92" rx="7" ry="12" transform="rotate(15 54 92)"/>',
    rear_delts: '<ellipse cx="63" cy="85" rx="11" ry="11"/>',
    lats: '<path d="M77,96 Q69,112 72,140 L90,172 L95,150 L85,124 Z"/>',
    triceps: '<ellipse cx="50" cy="118" rx="9" ry="21" transform="rotate(10 50 118)"/>',
    forearms: FRONT.forearms,
    lower_back: '<path d="M99,140 L91,150 L89,186 L99,188 Z"/>',
    abductors: '<ellipse cx="74" cy="196" rx="7" ry="8"/>',
    glutes: '<ellipse cx="87" cy="210" rx="14" ry="17"/>',
    hamstrings: '<ellipse cx="84" cy="266" rx="13" ry="37" transform="rotate(3 84 266)"/>',
    adductors: '<path d="M98,232 L93,236 Q92,256 97,268 Z"/>',
    calves: '<ellipse cx="79" cy="334" rx="9" ry="27"/>',
  };
  const mirror = svg => `${svg}<g transform="translate(200,0) scale(-1,1)">${svg}</g>`;

  /* ---------------- Exercise figures (target muscles highlighted) ---------------- */
  // approximate vertical extent of each muscle, used to crop thumbnails around the worked area
  const YR = {
    chest: [70, 115], front_delts: [68, 100], side_delts: [74, 106], rear_delts: [72, 98], biceps: [96, 140], triceps: [96, 140],
    forearms: [143, 193], lats: [94, 174], upper_back: [80, 130], traps: [48, 112], lower_back: [138, 190], abs: [116, 184],
    obliques: [114, 186], glutes: [190, 230], quads: [218, 302], hamstrings: [228, 304], adductors: [222, 270],
    abductors: [186, 234], calves: [304, 362],
  };

  /** Which single view shows an exercise's primary muscles best. */
  function bestView(e) {
    const p = e.primary;
    const f = p.filter(m => FRONT[m] && !BACK[m]).length, b = p.filter(m => BACK[m] && !FRONT[m]).length;
    if (b !== f) return b > f ? 'back' : 'front';
    return p.includes('calves') ? 'back' : 'front';
  }

  function figureParts(shapes, primary, secondary, withTips) {
    return Object.entries(shapes).filter(([k]) => k !== '_base').map(([m, svg]) => {
      const cls = primary.includes(m) ? 'hl-p' : secondary.includes(m) ? 'hl-s' : 'hl-0';
      const tip = withTips ? ` data-tip="${esc(ExerciseDB.MUSCLES[m])}${cls === 'hl-p' ? ' (primary)' : cls === 'hl-s' ? ' (secondary)' : ''}"` : '';
      return `<g class="hl ${cls}"${tip}>${mirror(svg)}</g>`;
    }).join('');
  }

  /** Large front + back figure with primary muscles in red and secondary in a lighter shade (themed via CSS). */
  function muscleFigure(e) {
    const fig = (shapes, dx, title) => `<g transform="translate(${dx},0)"><g class="fig-base">${mirror(shapes._base)}</g>${figureParts(shapes, e.primary, e.secondary, true)}<text x="100" y="420" text-anchor="middle" class="axis-label">${title}</text></g>`;
    return `<div class="musclefig"><svg viewBox="0 0 420 428" role="img" aria-label="Muscles worked: ${esc(e.primary.map(m => ExerciseDB.MUSCLES[m]).join(', '))}">${fig(FRONT, 0, 'Front')}${fig(BACK, 220, 'Back')}</svg>
      <div class="fig-legend"><span><i class="hl-p"></i>Primary</span>${e.secondary.length ? '<span><i class="hl-s"></i>Secondary</span>' : ''}</div></div>`;
  }

  /** Small cropped single-view figure as an <img> (cheap to render hundreds of times in lists). */
  const thumbCache = new Map();
  function thumbColors() {
    const cs = getComputedStyle(document.documentElement);
    return ['--fig-body', '--fig-line', '--fig-idle', '--hl-primary', '--hl-secondary'].map(v => cs.getPropertyValue(v).trim());
  }
  function exerciseThumb(e, cls = '', col = thumbColors()) {
    // Exercises with the same muscle highlights share an identical SVG.
    const key = e.primary.join(',') + '|' + e.secondary.join(',') + '|' + col.join(',');
    let uri = thumbCache.get(key);
    if (!uri) {
      const view = bestView(e);
      const shapes = view === 'back' ? BACK : FRONT;
      const ms = e.primary.length ? e.primary : e.secondary;
      let lo = Math.min(...ms.map(m => (YR[m] || [60, 380])[0])), hi = Math.max(...ms.map(m => (YR[m] || [60, 380])[1]));
      if (!isFinite(lo)) { lo = 0; hi = 410; }
      const size = Math.min(410, Math.max(140, hi - lo + 40));
      const y0 = Math.max(0, Math.min(410 - size, (lo + hi) / 2 - size / 2));
      const fill = c => (c === 'hl-p' ? col[3] : c === 'hl-s' ? col[4] : col[2]);
      const parts = Object.entries(shapes).filter(([k]) => k !== '_base').map(([m, svg]) => {
        const c = e.primary.includes(m) ? 'hl-p' : e.secondary.includes(m) ? 'hl-s' : 'hl-0';
        return `<g fill="${fill(c)}" stroke="${col[0]}" stroke-width="1.5">${mirror(svg)}</g>`;
      }).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${100 - size / 2} ${y0} ${size} ${size}"><g fill="${col[0]}" stroke="${col[1]}" stroke-width="1.5">${mirror(shapes._base)}</g>${parts}</svg>`;
      uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      thumbCache.set(key, uri);
    }
    return `<img class="ex-thumb ${cls}" src="${uri}" alt="" loading="lazy" decoding="async">`;
  }

  /** values: {muscle: number}. Renders front + back figures with a sequential heat scale. */
  function bodyMap(values, { unitLabel = 'sets', tip = null, cls = '', legend = ['Less', 'More'], absolute = false } = {}) {
    const max = Math.max(...Object.values(values), 0);
    const level = v => (!v || !max ? 0 : Math.min(5, Math.ceil((v / (absolute ? 100 : max)) * 5)));
    const fig = (shapes, dx, title) => {
      const parts = Object.entries(shapes).filter(([k]) => k !== '_base').map(([m, svg]) => {
        const v = values[m] || 0;
        const tipText = tip ? tip(m, v) : `${ExerciseDB.MUSCLES[m]}: ${H.fmtNum(v, 1)} ${unitLabel}`;
        return `<g class="muscle lvl-${level(v)}" data-tip="${esc(tipText)}">${mirror(svg)}</g>`;
      }).join('');
      return `<g transform="translate(${dx},0)"><g class="body-base">${mirror(shapes._base)}</g>${parts}<text x="100" y="412" text-anchor="middle" class="axis-label">${title}</text></g>`;
    };
    const legendHtml = `<div class="heat-legend"><span>${legend[0]}</span>${[0, 1, 2, 3, 4, 5].map(l => `<i class="lvl-${l}"></i>`).join('')}<span>${legend[1]}</span></div>`;
    return `<div class="bodymap ${cls}"><svg viewBox="0 0 420 420" role="img" aria-label="Muscle map, front and back">${fig(FRONT, 0, 'Front')}${fig(BACK, 220, 'Back')}</svg>${legendHtml}</div>`;
  }

  /* ---------------- tooltip ---------------- */
  let tipEl;
  function initTooltip() {
    tipEl = document.createElement('div');
    tipEl.className = 'tooltip';
    document.body.appendChild(tipEl);
    const show = (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) { tipEl.classList.remove('show'); return; }
      tipEl.textContent = t.getAttribute('data-tip');
      tipEl.classList.add('show');
      const x = e.clientX, y = e.clientY;
      const w = tipEl.offsetWidth;
      tipEl.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + 'px';
      tipEl.style.top = (y - tipEl.offsetHeight - 14 < 4 ? y + 18 : y - tipEl.offsetHeight - 14) + 'px';
    };
    document.addEventListener('pointermove', show);
    document.addEventListener('pointerdown', show);
    document.addEventListener('scroll', () => tipEl.classList.remove('show'), true);
  }

  window.Charts = { barList, donut, radar, columns, line, bodyMap, muscleFigure, thumbColors, exerciseThumb, bestView, groupColor, initTooltip, shortNum };
})();

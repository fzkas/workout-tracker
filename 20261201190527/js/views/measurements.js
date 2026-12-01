window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  let chartKey = 'weight';
  let editId = null;

  function form() {
    const m = editId ? Store.data.measurements.find(x => x.id === editId) : null;
    return `<div class="card" id="measure-form">
      <div class="card-head"><h2>${m ? 'Edit entry' : 'New entry'}</h2>${m ? '<button class="btn sm ghost" data-act="m-cancel">Cancel edit</button>' : ''}</div>
      <form class="measure-grid" data-form="measure">
        <label class="field"><span>Date</span><input type="date" name="date" value="${m ? m.date : H.dayKey(new Date())}" required></label>
        ${H.MEASURE_FIELDS.map(f => {
          const last = H.latestMeasure(f.key);
          return `<label class="field"><span>${f.label} <small class="muted">${H.unitFor(f)}</small></span>
            <input name="${f.key}" inputmode="decimal" value="${m && m[f.key] != null ? m[f.key] : ''}" placeholder="${last ? H.fmtNum(last[f.key], 1) : ''}"></label>`;
        }).join('')}
      </form>
      <div class="row gap-s mt"><button class="btn primary" data-act="m-save">${icon('check')} ${m ? 'Update' : 'Save'} measurements</button><span class="muted small">Leave fields blank to skip them. Grey numbers are your latest values.</span></div>
    </div>`;
  }

  function latest() {
    const ms = H.sortedMeasurements();
    if (!ms.length) return '';
    const bmi = H.bmi();
    const cards = H.MEASURE_FIELDS.map(f => {
      const withVal = ms.filter(m => m[f.key] != null);
      if (!withVal.length) return '';
      const last = withVal[withVal.length - 1], prev = withVal[withVal.length - 2], first = withVal[0];
      const d = prev ? last[f.key] - prev[f.key] : null;
      const total = withVal.length > 1 ? last[f.key] - first[f.key] : null;
      return `<button class="tile tile-btn ${chartKey === f.key ? 'on' : ''}" data-act="m-chart" data-k="${f.key}">
        <span class="tile-label">${f.label}</span>
        <span class="tile-val">${H.fmtNum(last[f.key], 1)}<small> ${H.unitFor(f)}</small></span>
        <span class="tile-sub">${d != null ? `${d > 0 ? '+' : ''}${H.fmtNum(d, 1)} since last` : H.fmtDate(last.date, { month: 'short', day: 'numeric' })}${total != null && withVal.length > 2 ? ` · ${total > 0 ? '+' : ''}${H.fmtNum(total, 1)} total` : ''}</span>
      </button>`;
    }).join('');
    return `<div class="tiles tiles-auto">
      ${bmi ? `<div class="tile"><span class="tile-label">BMI</span><span class="tile-val">${H.fmtNum(bmi, 1)}</span><span class="tile-sub">${bmi < 18.5 ? 'underweight' : bmi < 25 ? 'normal range' : bmi < 30 ? 'overweight range' : 'obese range'} · weight / height²</span></div>` : ''}
      ${cards}</div>`;
  }

  function chart() {
    const f = H.MEASURE_FIELDS.find(x => x.key === chartKey);
    const pts = H.sortedMeasurements().filter(m => m[chartKey] != null).map(m => ({ t: +H.parseDay(m.date), v: m[chartKey] }));
    if (!pts.length) return '';
    return `<div class="card">
      <div class="card-head"><h2>${f.label} over time</h2>
        <select data-ch="m-chart-select" aria-label="Measurement">${H.MEASURE_FIELDS.map(x => `<option value="${x.key}" ${x.key === chartKey ? 'selected' : ''}>${x.label}</option>`).join('')}</select></div>
      ${Charts.line(pts, { fmt: v => H.fmtNum(v, 1), unit: ' ' + H.unitFor(f) })}
    </div>`;
  }

  function table() {
    const ms = H.sortedMeasurements().reverse();
    if (!ms.length) return '';
    const used = H.MEASURE_FIELDS.filter(f => ms.some(m => m[f.key] != null));
    return `<div class="card"><div class="card-head"><h2>All entries</h2></div><div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Date</th>${used.map(f => `<th class="num">${f.label}</th>`).join('')}<th></th></tr></thead>
      <tbody>${ms.map(m => `<tr><td class="nowrap">${H.fmtDate(H.parseDay(m.date))}</td>${used.map(f => `<td class="num">${m[f.key] != null ? H.fmtNum(m[f.key], 1) : ''}</td>`).join('')}
        <td class="nowrap"><button class="icon-btn sm" data-act="m-edit" data-id="${m.id}" aria-label="Edit">${icon('edit')}</button><button class="icon-btn sm danger" data-act="m-del" data-id="${m.id}" aria-label="Delete">${icon('trash')}</button></td></tr>`).join('')}</tbody>
    </table></div></div>`;
  }

  Views.measurements = {
    title: 'Measurements',
    render() {
      return `<header class="page-head"><div><h1>Body measurements</h1><p class="muted">Track weight, height and circumferences. Units: ${Store.data.settings.unit} / ${Store.data.settings.length} (change in Settings).</p></div></header>
        ${latest()}
        <div class="grid-2">
          ${form()}
          <div class="stack">${chart() || `<div class="empty card">${icon('ruler', 'big')}<h2>No measurements yet</h2><p class="muted">Add your first entry to start tracking progress.</p></div>`}</div>
        </div>
        ${table()}`;
    },
  };

  App.on({
    'm-save': () => {
      const f = document.querySelector('[data-form=measure]');
      const date = f.date.value || H.dayKey(new Date());
      const entry = { date };
      let any = false;
      H.MEASURE_FIELDS.forEach(x => { const v = H.num(f[x.key].value); if (v != null) { entry[x.key] = v; any = true; } });
      if (!any) { UI.toast('Enter at least one value'); return; }
      if (editId) {
        const m = Store.data.measurements.find(x => x.id === editId);
        H.MEASURE_FIELDS.forEach(x => delete m[x.key]);
        Object.assign(m, entry);
      } else {
        const same = Store.data.measurements.find(x => x.date === date);
        if (same) Object.assign(same, entry);
        else Store.data.measurements.push({ id: H.uid(), ...entry });
      }
      editId = null;
      Store.save();
      UI.toast('Measurements saved');
      App.refresh();
    },
    'm-edit': el => { editId = el.dataset.id; App.refresh(); document.getElementById('measure-form').scrollIntoView({ behavior: 'smooth' }); },
    'm-cancel': () => { editId = null; App.refresh(); },
    'm-del': async el => {
      if (!(await UI.confirm('Delete this measurement entry?', { ok: 'Delete', danger: true }))) return;
      Store.data.measurements = Store.data.measurements.filter(x => x.id !== el.dataset.id);
      Store.save(); App.refresh();
    },
    'm-chart': el => { chartKey = el.dataset.k; App.refresh(); },
  });
  App.onChange({ 'm-chart-select': el => { chartKey = el.value; App.refresh(); } });
})();

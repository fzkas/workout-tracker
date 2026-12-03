window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  /** Previous finished session of the same routine (or same name) before this one. */
  function previousOf(s) {
    return H.sortedSessions().find(x => x.id !== s.id && x.start < s.start && (s.workoutId ? x.workoutId === s.workoutId : x.name === s.name)) || null;
  }

  function delta(curV, prevV, fmt) {
    if (!prevV) return '';
    const d = curV - prevV;
    if (Math.abs(d) < 1e-6) return '<span class="delta muted">same as last time</span>';
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))}</span>`;
  }

  function shareText(s, st, prs) {
    const lines = [`${s.name} — ${H.fmtDate(s.start, { weekday: 'short', month: 'short', day: 'numeric' })}`,
      `⏱ ${H.fmtDurLong(st.duration)} · 🏋️ ${H.fmtVol(st.volume)} · ${st.sets} sets`];
    if (prs.length) lines.push(`🏆 ${prs.length} PR${prs.length === 1 ? '' : 's'}: ${prs.map(p => p.name).join(', ')}`);
    s.items.forEach(it => {
      const e = H.ex(it.exId);
      lines.push(`• ${e.name}: ${it.sets.filter(H.isWorking).map(x => H.fmtSet(x, e)).join(', ')}`);
    });
    return lines.join('\n');
  }

  Views.summary = {
    title: 'Workout complete',
    render(p) {
      const s = Store.data.sessions.find(x => x.id === p[0]);
      if (!s) return `<div class="empty card"><h2>Workout not found</h2><a class="link" href="#/">Dashboard</a></div>`;
      const st = H.sessionStats(s);
      const prev = previousOf(s);
      const pst = prev && H.sessionStats(prev);
      const prs = [];
      s.items.forEach(it => it.sets.forEach(x => { if (x.pr) prs.push({ name: H.ex(it.exId).name, kinds: x.pr, set: H.fmtSet(x, H.ex(it.exId)) }); }));
      const total = Store.data.sessions.length;
      const ws = H.startOfWeek(new Date(s.start));
      const thisWeek = H.sessionsBetween(ws, H.addDays(ws, 7)).length;
      const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
      return `
        <section class="summary-hero card">
          <div class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
          <div class="hero-badge">${icon(prs.length ? 'trophy' : 'check')}</div>
          <h1>${prs.length ? 'New records!' : 'Workout complete'}</h1>
          <p class="muted">${esc(s.name)} · your ${ord(total)} workout · ${thisWeek} this week</p>
        </section>
        <div class="tiles">
          <div class="tile"><span class="tile-label">Duration</span><span class="tile-val">${H.fmtDurLong(st.duration)}</span>${pst ? delta(st.duration / 60, pst.duration / 60, v => `${Math.round(v)} min`) : ''}</div>
          <div class="tile"><span class="tile-label">Volume</span><span class="tile-val">${H.fmtVol(st.volume)}</span>${pst ? delta(st.volume, pst.volume, H.fmtVol) : ''}</div>
          <div class="tile"><span class="tile-label">Working sets</span><span class="tile-val">${st.sets}</span>${pst ? delta(st.sets, pst.sets, v => `${v} sets`) : ''}</div>
          <div class="tile"><span class="tile-label">Records</span><span class="tile-val">${prs.length}</span><span class="tile-sub">${prs.length ? 'personal bests' : 'keep pushing'}</span></div>
        </div>
        ${prev ? `<p class="muted small center-text">Compared with ${esc(prev.name)} on ${H.fmtDate(prev.start, { month: 'short', day: 'numeric' })}</p>` : ''}
        <div class="grid-2">
          <div class="stack">
            ${prs.length ? `<div class="card"><div class="card-head"><h2>${icon('trophy')} Personal records</h2></div>
              <ul class="pr-list">${prs.map(r => `<li><b>${esc(r.name)}</b><span>${esc(r.set)}</span><small>${esc(r.kinds.join(' · '))}</small></li>`).join('')}</ul></div>` : ''}
            <div class="card"><div class="card-head"><h2>Exercises</h2></div>
              <ul class="ex-summary">${s.items.map(it => {
                const e = H.ex(it.exId);
                const work = it.sets.filter(H.isWorking);
                return `<li>${Charts.exerciseThumb(e)}<div><b>${esc(e.name)}</b><small>${work.length} set${work.length === 1 ? '' : 's'} · ${esc(work.map(x => H.fmtSet(x, e)).join(', '))}</small></div></li>`;
              }).join('')}</ul></div>
          </div>
          <div class="card"><div class="card-head"><h2>Muscles worked</h2></div>${Charts.bodyMap(H.muscleSets([s]))}</div>
        </div>
        <div class="row gap-s center wrap mt mb-xl">
          <button class="btn ghost" data-act="share-session" data-id="${s.id}">${icon('share')} Share</button>
          <a class="btn ghost" href="#/history/${s.id}">${icon('history')} Details</a>
          <a class="btn primary lg" href="#/">${icon('check')} Done</a>
        </div>`;
    },
    mount() { UI.haptic('success'); },
  };

  App.on({
    'share-session': async el => {
      const s = Store.data.sessions.find(x => x.id === el.dataset.id);
      if (!s) return;
      const prs = [];
      s.items.forEach(it => it.sets.forEach(x => { if (x.pr) prs.push({ name: H.ex(it.exId).name }); }));
      const text = shareText(s, H.sessionStats(s), prs);
      try {
        const C = window.Capacitor;
        if (C && C.isNativePlatform && C.isNativePlatform()) await window.capacitorExports.registerPlugin('Share').share({ title: s.name, text });
        else if (navigator.share) await navigator.share({ title: s.name, text });
        else { await navigator.clipboard.writeText(text); UI.toast('Copied to clipboard'); }
      } catch (e) { /* cancelled */ }
    },
  });
})();

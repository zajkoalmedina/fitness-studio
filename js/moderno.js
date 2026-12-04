/* Moderni dijelovi aplikacije: današnji trening, niz sedmica, rekordi, značke, rezime i „Treba pažnju“ za trenericu */
(() => {
  const { Store, h, today, addDays, weekStart, fmtDate } = FS;
  const cfg = () => FS.config || {};
  const dani7 = ['P', 'U', 'S', 'Č', 'P', 'S', 'N'];
  const diff = (a, b) => Math.round((FS.parse(b) - FS.parse(a)) / 86400000);
  const ascLogs = (u) => Store.logsOf(u.id).slice().sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : (a.ts || 0) - (b.ts || 0)));
  const cilj = (u) => (u.paket && cfg().ciljPoPaketu && cfg().ciljPoPaketu[u.paket]) || 0;

  /* program koji klijentica sada radi: onaj s najnovijim treningom, inače individualni, inače prvi */
  const glavniProgram = (u) => {
    const prs = Store.userPrograms(u).filter((pr) => pr && pr.id !== 'dijastaza' && pr.dani && pr.dani.length && (!FS.access || FS.access(u, pr).on));
    if (!prs.length) return null;
    const zadnji = Store.logsOf(u.id).find((l) => prs.some((pr) => pr.id === l.programId));
    return (zadnji && prs.find((pr) => pr.id === zadnji.programId)) || prs.find((pr) => /^ind_/.test(pr.id)) || prs[0];
  };

  /* sljedeći trening u ovoj sedmici programa */
  FS.sljedeciTrening = (u) => {
    const pr = glavniProgram(u); if (!pr) return null;
    const w = FS.currentWeek(u, pr), N = parseInt(pr.sedmica, 10) || 1, dd = FS.weekDays(pr, w);
    const plan = FS.weekPlan(pr, w).filter((z) => !z.opt && dd[z.i]);
    const sed = (l) => (FS.sedLoga ? FS.sedLoga(u, pr, l) : FS.weekZaDatum(u, pr, l.datum));
    const gotovi = new Set(Store.logsOf(u.id).filter((l) => l.programId === pr.id && sed(l) === w).map((l) => l.dan));
    const z = plan.find((x) => !gotovi.has(dd[x.i].naziv));
    const dan = z ? dd[z.i] : null;
    const min = dan ? Math.max(20, Math.round(dan.vj.reduce((s, x) => s + (x.s || 3) * (((FS.pauza ? FS.pauza(x) : 60) || 0) + 45), 0) / 60 / 5) * 5) : 0;
    return { pr, w, N, dan, di: z ? z.i : -1, min, uradjeno: plan.filter((x) => gotovi.has(dd[x.i].naziv)).length, ukupno: plan.length };
  };

  /* niz sedmica zaredom u kojima je ispunjen plan (ili barem 1 trening ako nema paketa) */
  FS.nizSedmica = (u) => {
    const t = Math.max(1, cilj(u)), po = {};
    Store.logsOf(u.id).forEach((l) => { const k = weekStart(l.datum); po[k] = (po[k] || 0) + 1; });
    let w = weekStart(today()), n = 0;
    if ((po[w] || 0) < t) w = addDays(w, -7);   /* ova sedmica još traje: ne prekida niz */
    while ((po[w] || 0) >= t) { n++; w = addDays(w, -7); }
    const sve = Object.keys(po).sort(); let max = 0, run = 0, prev = null;
    sve.forEach((k) => { if (po[k] >= t) { run = prev && addDays(prev, 7) === k ? run + 1 : 1; prev = k; max = Math.max(max, run); } else { run = 0; prev = null; } });
    return { n, max: Math.max(max, n) };
  };

  /* lični rekordi kroz vrijeme (veća kilaža nego ikad prije na toj vježbi) */
  FS.rekordi = (u) => {
    const best = {}, ev = [];
    ascLogs(u).forEach((l) => (l.vjezbe || []).forEach((v) => {
      const mx = Math.max(0, ...(v.serije || []).map((s) => +s.kg || 0)); if (!mx) return;
      if (best[v.id] != null && mx > best[v.id]) ev.push({ id: v.id, kg: mx, datum: l.datum, prije: best[v.id] });
      best[v.id] = Math.max(best[v.id] || 0, mx);
    }));
    return ev;
  };
  const volumen = (logs) => logs.reduce((s, l) => s + (l.vjezbe || []).reduce((a, v) => a + (v.serije || []).reduce((b, z) => b + (+z.kg || 0) * (+z.rep || 0), 0), 0), 0);
  const tona = (kg) => (kg >= 1000 ? (Math.round(kg / 100) / 10).toLocaleString('bs-BA') + ' t' : Math.round(kg) + ' kg');

  FS.znacke = (u) => {
    const n = Store.logsOf(u.id).length, r = FS.rekordi(u).length, s = FS.nizSedmica(u).max, vol = volumen(Store.logsOf(u.id));
    const z = (ik, naziv, ok, napredak) => ({ ik, naziv, ok, napredak });
    return [
      z('🌱', 'Prvi trening', n >= 1, n + '/1'), z('💪', '10 treninga', n >= 10, Math.min(n, 10) + '/10'), z('🔥', '25 treninga', n >= 25, Math.min(n, 25) + '/25'),
      z('⭐', '50 treninga', n >= 50, Math.min(n, 50) + '/50'), z('👑', '100 treninga', n >= 100, Math.min(n, 100) + '/100'),
      z('📅', 'Sedmica po planu', s >= 1, Math.min(s, 1) + '/1'), z('🚀', '4 sedmice zaredom', s >= 4, Math.min(s, 4) + '/4'), z('💎', '12 sedmica zaredom', s >= 12, Math.min(s, 12) + '/12'),
      z('🏆', 'Prvi rekord', r >= 1, Math.min(r, 1) + '/1'), z('🥇', '10 rekorda', r >= 10, Math.min(r, 10) + '/10'), z('🏋️', '10 tona podignuto', vol >= 10000, tona(Math.min(vol, 10000)) + ' / 10 t')
    ];
  };

  /* ===== početni ekran klijentice ===== */
  FS.mxHero = (u) => {
    const nx = FS.sljedeciTrening(u), t = today(), ws = weekStart(t), logs = Store.logsOf(u.id);
    const c = cilj(u) || (nx ? nx.ukupno : 0), wc = Store.weekCount(u.id), niz = FS.nizSedmica(u);
    const dr = Store.draft && Store.draft.get(), nastavi = dr && dr.uid === u.id && dr.vjezbe && dr.vjezbe.some((v) => v.serije.some((s) => s.ok));
    const sOk = nastavi ? dr.vjezbe.reduce((a, v) => a + v.serije.filter((s) => s.ok).length, 0) : 0, sUk = nastavi ? dr.vjezbe.reduce((a, v) => a + v.serije.length, 0) : 0;
    const pct = c ? Math.min(1, wc / c) : 0, R = 30, O = 2 * Math.PI * R;
    const mjes = t.slice(0, 7), rekMj = FS.rekordi(u).filter((e) => e.datum.startsWith(mjes)).length;
    let glavno;
    if (nastavi) glavno = h`<div class="mx-eye">TRENING U TOKU</div><div class="mx-t">${dr.dan || 'Slobodan trening'}</div><div class="mx-m">${sOk} od ${sUk} serija urađeno</div>
      <div class="progress mt-s" style="background:rgba(255,255,255,.18)"><i style="width:${Math.round((sOk / Math.max(1, sUk)) * 100)}%;background:#fff"></i></div>
      <a class="btn block mx-go" href="#/trening/novi">▶ Nastavi trening</a>`;
    else if (nx && nx.dan) glavno = h`<div class="mx-eye">DANAS · SEDMICA ${nx.w} OD ${nx.N}</div><div class="mx-t">${nx.dan.naziv}</div>
      <div class="mx-m">${nx.dan.vj.length} vježbi · oko ${nx.min} min · ${nx.uradjeno + 1}. trening od ${nx.ukupno} ove sedmice</div>
      <div class="mx-list">${nx.dan.vj.slice(0, 3).map((x) => h`<div>${(Store.ex(x.id) || { naziv: x.id }).naziv} <span>${x.s || 3} × ${x.r}</span></div>`)}${nx.dan.vj.length > 3 ? h`<div class="mx-more">+ još ${nx.dan.vj.length - 3}</div>` : ''}</div>
      <a class="btn block mx-go" href="#/trening/novi?p=${nx.pr.id}&d=${nx.di}&w=${nx.w}">▶ Započni trening</a>`;
    else if (nx) glavno = h`<div class="mx-eye">SEDMICA ${nx.w} OD ${nx.N}</div><div class="mx-t">Sedmica odrađena 🎉</div><div class="mx-m">Svi treninzi ove sedmice su urađeni. Odmori se, nova sedmica počinje u ponedjeljak.</div>
      <a class="btn block mx-go ghost" href="#/trening/novi">+ Dodatni trening</a>`;
    else glavno = h`<div class="mx-eye">TRENING</div><div class="mx-t">Spremna za trening?</div><div class="mx-m">Izaberi program ili slobodan trening.</div><a class="btn block mx-go" href="#/trening/novi">▶ Započni trening</a>`;
    return h`<div class="mx-hero">${glavno}</div>
      <div class="card mx-week"><div class="row" style="gap:14px;align-items:center">
        <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${R}" fill="none" stroke="#f6dfe3" stroke-width="8"/><circle cx="38" cy="38" r="${R}" fill="none" stroke="url(#mxg)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${O}" stroke-dashoffset="${O * (1 - pct)}" transform="rotate(-90 38 38)"/><defs><linearGradient id="mxg"><stop offset="0" stop-color="#ea6d8c"/><stop offset="1" stop-color="#d94f6b"/></linearGradient></defs><text x="38" y="44" text-anchor="middle" font-size="19" font-weight="700" fill="#3b2431">${wc}/${c || '–'}</text></svg>
        <div class="grow"><b>Ova sedmica</b><div class="small muted">${c ? (wc >= c ? 'Plan ispunjen. Bravo!' : 'Još ' + (c - wc) + (c - wc === 1 ? ' trening' : ' treninga') + ' do cilja') : wc + ' treninga'}</div>
          <div class="mx-dots">${dani7.map((dn, i) => { const iso = addDays(ws, i), on = logs.some((l) => l.datum === iso); return h`<span class="${on ? 'on' : ''} ${iso === t ? 'today' : ''}">${on ? '✓' : dn}</span>`; })}</div></div></div>
        <div class="mx-chips"><span>🔥 <b>${niz.n}</b> ${niz.n === 1 ? 'sedmica' : 'sedmica'} zaredom</span><span>🏆 <b>${rekMj}</b> ${rekMj === 1 ? 'rekord' : 'rekorda'} ovog mjeseca</span></div></div>`;
  };

  /* rezime sedmice: ova naspram prošle */
  FS.mxRezime = (u) => {
    const ws = weekStart(today()), pws = addDays(ws, -7), L = Store.logsOf(u.id);
    const ova = L.filter((l) => l.datum >= ws), pro = L.filter((l) => l.datum >= pws && l.datum < ws);
    const vo = volumen(ova), vp = volumen(pro), rek = FS.rekordi(u).filter((e) => e.datum >= ws).length;
    const tr = (a, b) => (b ? (a >= b ? h`<i class="up">▲ ${Math.round(((a - b) / b) * 100)} %</i>` : h`<i class="dn">▼ ${Math.round(((b - a) / b) * 100)} %</i>`) : '');
    return h`<div class="card"><div class="row between"><h3 style="margin:0">Sedmični rezime</h3><span class="small muted">u odnosu na prošlu</span></div>
      <div class="mx-sum"><div><b>${ova.length}</b><span>treninga</span>${tr(ova.length, pro.length)}</div><div><b>${tona(vo)}</b><span>podignuto</span>${tr(vo, vp)}</div><div><b>${rek}</b><span>novih rekorda</span></div></div></div>`;
  };

  FS.mxZnacke = (u, mini) => {
    const z = FS.znacke(u), ok = z.filter((x) => x.ok).length;
    if (mini) return h`<a class="card mx-bmini" href="#/moj?tab=napredak"><div class="grow"><b>Značke</b><div class="small muted">${ok} od ${z.length} osvojeno</div></div><div class="mx-bico">${z.filter((x) => x.ok).slice(-4).map((x) => h`<span>${x.ik}</span>`)}</div><span class="small" style="color:var(--rose-2)">Vidi →</span></a>`;
    const rk = FS.rekordi(u).slice(-5).reverse();
    return h`<div class="card"><div class="row between"><h3 style="margin:0">Značke</h3><span class="small muted">${ok}/${z.length}</span></div>
      <div class="mx-badges">${z.map((x) => h`<div class="${x.ok ? 'ok' : ''}"><span class="i">${x.ik}</span><b>${x.naziv}</b><span class="small">${x.ok ? 'osvojeno' : x.napredak}</span></div>`)}</div></div>
      ${rk.length ? h`<div class="card"><h3 style="margin-top:0">Zadnji rekordi 🏆</h3>${rk.map((e) => h`<div class="kv"><span>${(Store.ex(e.id) || { naziv: e.id }).naziv}<div class="small muted">${fmtDate(e.datum)}</div></span><b>${e.prije} → ${e.kg} kg</b></div>`)}</div>` : ''}`;
  };

  /* ===== trenerica: ko treba pažnju ===== */
  FS.mxPaznja = () => {
    const t = today(), ws = weekStart(t), dow = diff(ws, t);   /* 0 = ponedjeljak */
    const kl = Store.klijentice().filter((u) => u.aktivan !== false);
    const rows = [], pohvale = [];
    kl.forEach((u) => {
      const L = Store.logsOf(u.id), last = L[0], online = !FS.vrsta || FS.vrsta(u) !== 'personalni', r = [];
      const nep = FS.chat ? FS.chat.unread('trener', u.id) : 0;
      if (nep) r.push(['plava', nep + (nep === 1 ? ' nova poruka' : ' nove poruke'), '#/poruke', '']);
      if (online) {
        if (!last && u.kreirano && diff(String(u.kreirano).slice(0, 10), t) >= 3) r.push(['crvena', 'Još nije počela trenirati', '', 'neaktivna']);
        else if (last && diff(last.datum, t) >= 7) r.push(['crvena', 'Nije trenirala ' + diff(last.datum, t) + ' dana', '', 'neaktivna']);
        const c = cilj(u), wc = Store.weekCount(u.id);
        if (c && dow >= 4 && wc < c && !(last && diff(last.datum, t) >= 7)) r.push(['zuta', wc + '/' + c + ' treninga ove sedmice', '', 'plan']);
        const mj = Store.mjereOf(u.id), lm = mj[mj.length - 1];
        if (L.length && (!lm || diff(lm.datum, t) > 30)) r.push(['zuta', lm ? 'Mjerenje prije ' + diff(lm.datum, t) + ' dana' : 'Nema mjerenja', '', 'mjerenje']);
        const rk = FS.rekordi(u).filter((e) => e.datum >= ws).length;
        if (rk) pohvale.push([u, '🏆 ' + rk + (rk === 1 ? ' novi rekord' : ' nova rekorda'), 'rekord']);
        else if (c && wc >= c) pohvale.push([u, '✓ ispunila sedmični plan', 'plan_ok']);
      }
      if (r.length) rows.push([u, r]);
    });
    const tez = (x) => x[1].reduce((s, z) => s + (z[0] === 'crvena' ? 3 : z[0] === 'plava' ? 2 : 1), 0);
    rows.sort((a, b) => tez(b) - tez(a));
    const danas = Store.db.logs.filter((l) => l.datum === t).length, sed = Store.db.logs.filter((l) => l.datum >= ws).length;
    return h`<div class="mx-tstats"><div><b>${kl.length}</b><span>aktivnih</span></div><div><b>${danas}</b><span>treninga danas</span></div><div><b>${sed}</b><span>ove sedmice</span></div><div class="${rows.length ? 'warn' : ''}"><b>${rows.length}</b><span>treba pažnju</span></div></div>
      <div class="card"><h3 style="margin-top:0">Treba pažnju</h3>
      ${rows.length ? rows.slice(0, 8).map(([u, r]) => { const tip = (r.find((z) => z[3]) || [])[3]; return h`<div class="mx-att"><a class="row grow" style="gap:12px;align-items:center;color:inherit;text-decoration:none" href="${r[0][2] && r.length === 1 ? r[0][2] : '#/trener/klijentica/' + u.id}"><div class="avatar" style="width:40px;height:40px;font-size:14px">${FS.initials(u.ime)}</div><div class="grow"><b>${u.ime}</b><div class="mx-tags">${r.map((z) => h`<span class="t-${z[0]}">${z[1]}</span>`)}</div></div></a>${tip && FS.chat && FS.chat.posalji ? h`<button class="mx-qm" data-qmsg="${u.id}|${tip}" aria-label="Pošalji poruku">💬</button>` : ''}</div>`; }) : h`<p class="muted" style="margin:0">Sve je u redu. Sve klijentice su na planu. 👌</p>`}
      ${rows.length > 8 ? h`<a class="small" href="#/trener?tab=klijentice">+ još ${rows.length - 8} →</a>` : ''}</div>
      ${pohvale.length ? h`<div class="card"><h3 style="margin-top:0">Za pohvalu 🎉</h3>${pohvale.slice(0, 6).map(([u, txt, tip]) => h`<div class="mx-att"><a class="row grow" style="gap:12px;align-items:center;color:inherit;text-decoration:none" href="#/trener/klijentica/${u.id}"><div class="avatar" style="width:40px;height:40px;font-size:14px">${FS.initials(u.ime)}</div><div class="grow"><b>${u.ime}</b><div class="small" style="color:#2f8f5b">${txt}</div></div></a>${FS.chat && FS.chat.posalji ? h`<button class="mx-qm" data-qmsg="${u.id}|${tip}" aria-label="Pošalji pohvalu">💬</button>` : ''}</div>`)}</div>` : ''}`;
  };
})();

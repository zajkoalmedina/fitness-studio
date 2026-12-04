/* Trenerica: cijeli trening klijentice za bilo koju sedmicu, izgleda kao kod nje (bez štoperice), s uređivanjem */
(function () {
  const FS = (window.FS = window.FS || {});
  const { h, bind, opts } = FS;
  const GOT = () => (FS.GOTOVI || []);
  const V = (FS.views = FS.views || {});
  const Store = () => FS.Store;
  const S0 = Store;
  const dd = (iso) => FS.parse(iso);
  /* početak programa za klijenticu: najraniji od datuma početka, rasporeda i upisanih treninga tog programa */
  FS.progStart = (u, pr) => {
    const S = Store(), c = [];
    if (u.pstart && u.pstart[pr.id]) c.push(u.pstart[pr.id]);
    (S.db.raspored || []).forEach((e) => { if (e.userId === u.id && e.tip === 'dan' && e.programId === pr.id) c.push(e.datum); });
    S.logsOf(u.id).forEach((l) => { if (l.programId === pr.id) c.push(l.datum); });
    return c.length ? c.sort()[0] : FS.today();
  };
  /* sedmica za datum. Kod „Nastavak programa“ se zapamti od kojeg datuma počinje nova sedmica (u.pstart[id@nast]),
     pa stari treninzi ostaju u sedmici u kojoj su urađeni. */
  FS.weekZaDatum = (u, pr, iso) => {
    const N = parseInt(pr.sedmica, 10) || 1, mk = ((u.pstart && u.pstart[pr.id + '@nast']) || []).slice().sort((a, b) => a.od - b.od);
    const days = (a, b) => Math.round((dd(b) - dd(a)) / 86400000);
    for (let i = mk.length - 1; i >= 0; i--) if (iso >= mk[i].datum) { const cap = i + 1 < mk.length ? mk[i + 1].od - 1 : N; return Math.min(cap, Math.max(mk[i].od, mk[i].od + Math.floor(days(mk[i].datum, iso) / 7))); }
    const cap = mk.length ? mk[0].od - 1 : N;
    return Math.min(cap, N, Math.max(1, Math.floor(days(FS.progStart(u, pr), iso) / 7) + 1));
  };
  /* u kojoj je sedmici upisani trening: zapisana sedmica (novi treninzi) ili po datumu (stari) */
  FS.sedLoga = (u, pr, l) => (l.sed > 0 ? +l.sed : FS.weekZaDatum(u, pr, l.datum));

  V.trener_dan = (el, p, q) => {
    const u = FS.Auth.user();
    if (!u || u.role !== 'trener') { el.innerHTML = h`<div class="empty">Samo za trenericu.</div>`; return; }
    const S = Store(), src = S.program(p.id);
    if (!src) { el.innerHTML = h`<div class="empty">Program nije pronađen.</div><a class="btn block" href="#/trener?tab=programi">Nazad</a>`; return; }
    const builtin = GOT().some((x) => x.id === src.id);
    const P = JSON.parse(JSON.stringify(src));
    const kl = q.k && S.user(q.k) ? S.user(q.k) : (P.vlasnik && S.user(P.vlasnik) ? S.user(P.vlasnik) : null);
    FS.perKlijent = kl;
    let week = Math.min(parseInt(P.sedmica, 10) || 1, Math.max(1, parseInt(q.w, 10) || (kl ? FS.weekZaDatum(kl, P, FS.today()) : 1)));
    const wLogs = (w) => (kl ? S0().logsOf(kl.id).filter((l) => l.programId === P.id && FS.sedLoga(kl, P, l) === w) : []);
    let di = Math.max(0, Math.min(P.dani.length - 1, parseInt(q.d, 10) || 0));
    if (kl && q.d == null) {   /* bez zadanog dana: otvori današnji trening iz rasporeda, a ako ga nema, prvi neodrađeni dan ove sedmice */
      const te = (S.db.raspored || []).find((e) => e.userId === kl.id && e.datum === FS.today() && e.tip === 'dan' && e.programId === P.id);
      if (te && P.dani[te.dan]) di = te.dan;
      else { const pl = FS.weekPlan(P, week), done = wLogs(week).map((l) => l.dan), nx = pl.find((z) => !done.includes(P.dani[z.i].naziv)); di = nx ? nx.i : (pl.length ? pl[pl.length - 1].i : 0); }
    }
    let dirty = false, pend = [];
    const pz = (s) => (s >= 60 && s % 60 === 0 ? s / 60 + ' min' : s + ' s');

    const draw = () => {
      FS.perKlijent = kl;
      const wi = FS.weekInfo(P, week), days = FS.weekDays(P, week), plan = FS.weekPlan(P, week);
      if (!plan.some((z) => z.i === di) && plan.length) di = plan[0].i;
      const dn0 = days[di] && days[di].naziv, dlog = wLogs(week).filter((l) => l.dan === dn0).sort((a, b) => (a.datum < b.datum ? 1 : -1))[0] || null;
      const used = {}, onl = !!(kl && FS.vrsta && FS.vrsta(kl) === 'online' && dlog);
      const lc = {}, pc = {}, doneEx = (z) => z.serije.some((s) => +s.rep > 0 || +s.kg > 0);
      if (dlog) dlog.vjezbe.forEach((z) => { if (doneEx(z)) { lc[z.id] = (lc[z.id] || 0) + 1; if (z.zamj) lc[z.zamj] = (lc[z.zamj] || 0) + 1; } });
      const planCnt = {}; days[di] && days[di].vj.forEach((x) => { planCnt[x.id] = (planCnt[x.id] || 0) + 1; });
      const extra = dlog ? dlog.vjezbe.filter((z, k) => doneEx(z) && dlog.vjezbe.slice(0, k).filter((y) => y.id === z.id && doneEx(y)).length >= (planCnt[z.id] || 0)) : [];
      const d = days[di], base = P.dani[di], bidx = base.vj.map((b, k) => k).filter((k) => !FS.applyWeek(P, week, di, base.vj[k]).skip);
      /* vježba dodana poslije upisanog treninga nije „nije urađeno“, nego nova */
      const novaPoslije = (xi) => { const b = base.vj[bidx[xi]]; return !!(dlog && b && b.dod && dlog.datum < b.dod); };
      const seen = {}, st = (days[di] ? days[di].vj : []).map((x, xi) => { if (novaPoslije(xi)) return null; seen[x.id] = (seen[x.id] || 0) + 1; return (lc[x.id] || 0) >= seen[x.id]; }), nijeN = st.filter((v) => v === false).length, ukN = st.filter((v) => v !== null).length;
      const exOpts = S.exercises().map((e) => [e.id, `${e.grupa} · ${e.naziv}`]);
      /* od 5. sedmice: ako za ovu sedmicu nema upisanog plana, prijedlog su serije, ponavljanja i kg iz 3. sedmice (njen plan ili ono što je klijentica stvarno digla) */
      pend = [];
      const ssLab = FS.ssLabels ? FS.ssLabels(days[di] ? days[di].vj : []) : [];
      const proslo = !!(kl && (dlog || week < FS.weekZaDatum(kl, P, FS.today())));
      const iz3 = (b) => {
        if (week < 5 || proslo || !b || (b.wo && b.wo[week])) return null;
        const a3 = { ...b, ...FS.applyWeek(P, 3, di, b) }; if (a3.skip) return null;
        const o = b.wo && b.wo[3]; let kg = o && o.kg > 0 ? +o.kg : 0;
        if (!kg) wLogs(3).forEach((l) => l.vjezbe.forEach((v) => { if (v.id === a3.id) v.serije.forEach((z) => { if (+z.kg > kg) kg = +z.kg; }); }));
        return { s: o && o.s > 0 ? +o.s : a3.s, r: (o && o.r) || a3.r, kg };
      };
      el.innerHTML = h`<a href="#/trener/program/${P.id}" class="small">← Uredi program</a>
        <div class="eyebrow mt-s">${P.naziv}${kl ? ' · ' + kl.ime : ''}</div><h1>${d.naziv}</h1>
        <div class="weeks" role="tablist">${Array.from({ length: parseInt(P.sedmica, 10) || 1 }, (_, i) => i + 1).map((n) => h`<button class="wk ${n === week ? 'on' : ''} ${wLogs(n).length ? 'done' : ''}" data-act="wk" data-w="${n}"><span class="wk-l">Sed.</span><b>${n}</b>${wLogs(n).length ? h`<i>✓</i>` : ''}</button>`)}</div>
        <div class="weekinfo"><b class="serif">Sedmica ${week} · ${wi.deload ? 'Deload' : wi.faza}</b><div class="small mt-s">Težina oko ${wi.loadPct} % težine iz 1. sedmice. Rezerva: ${wi.rir} ponavljanja.${wi.pump ? ' Pump serije 15–25 ponavljanja s drop setom na kraju.' : ''}</div></div>
        <div class="row wrap mt-s mb">${plan.map((z) => h`<button class="chip ${z.i === di ? 'on' : ''}" data-act="dy" data-i="${z.i}">${wLogs(week).some((l) => l.dan === P.dani[z.i].naziv) ? '✓ ' : ''}${P.dani[z.i].naziv.replace(/^Faza \d · /, '')}</button>`)}</div>
        ${dlog ? h`<div class="card note"><b>✓ Odrađeno ${FS.fmtDate(dlog.datum)}</b><div class="small">${dlog.trajanje ? dlog.trajanje + ' min' : ''}${dlog.rpe ? ' · napor ' + dlog.rpe + '/10' : ''}${dlog.biljeska ? ' · „' + dlog.biljeska + '“' : ''}</div><div class="small">Kod svake vježbe gore je <b>PLAN</b>, a ispod zeleno <b>URAĐENO</b> (šta je stvarno digla).</div></div>` : (kl ? h`<div class="small" style="color:var(--beige)">Ova sedmica: trening još nije upisan.</div>` : '')}
        <p class="small" style="color:var(--beige)">Izmjene u PLAN poljima vrijede samo za sedmicu ${week}.</p>
        ${onl ? h`<div class="card" style="border-left:4px solid ${nijeN ? '#d9534f' : '#3aa76d'}"><b>${nijeN ? 'Nije urađeno: ' + nijeN + ' od ' + ukN + ' vježbi' : '✓ Urađene sve vježbe (' + ukN + ')'}</b>${extra.length ? h`<div class="small">+ ${extra.length} vježbe koje je dodala sama</div>` : ''}</div>` : ''}
        ${d.vj.map((x, xi) => {
          const bi = bidx[d.vj.indexOf(x)] != null ? bidx[d.vj.indexOf(x)] : -1;
          const e = S.ex(x.id) || { naziv: x.id }, last = kl ? S.lastSets(kl.id, x.id) : null;
          let pk = kl && FS.predlogKg ? FS.predlogKg(kl.id, x, week, P) : null;
          const baseKg = kl && x.pct ? S.baseKg(kl.id, x.id) : 0;
          let sug = pk ? pk.kg : (baseKg ? Math.round((baseKg * x.pct / 100) / (baseKg >= 20 ? 2.5 : 1)) * (baseKg >= 20 ? 2.5 : 1) : 0);
          const cilj = x.r + (pk && pk.manual ? ' · prijedlog ' + sug + ' kg (zadala trenerica)' : pk ? ' · prijedlog ' + sug + ' kg (prošli put ' + pk.prev + ' kg: ' + pk.txt + ')' : x.pct ? ' · ≈ ' + x.pct + ' % težine iz 1. sedmice' + (sug ? ' (prijedlog ' + sug + ' kg)' : '') : '');
          const pa = FS.pauza ? FS.pauza(x) : 0, b = bi >= 0 ? base.vj[bi] : null;
          if (proslo) { sug = 0; pk = null; }   /* prošla ili već odrađena sedmica: bez prijedloga, vidi se samo plan i šta je urađeno */
          const sg = iz3(b); if (sg) pend.push({ bi, sg });
          const stc = dlog ? st[xi] : undefined;
          const lv = dlog && dlog.vjezbe.filter((z) => z.id === x.id)[(used[x.id] = (used[x.id] || 0) + 1) - 1], ser = lv ? lv.serije.filter((z) => +z.rep > 0 || +z.kg > 0) : [];
          const chip = stc === null ? h`<span class="chip" style="background:#f3ead9;color:#8a6a2a">Nova</span>` : stc === true ? h`<span class="chip" style="background:#e4f4ea;color:#2f8f5b">✓ Urađeno</span>` : stc === false ? h`<span class="chip" style="background:#fbe5e3;color:#c0392b">✕ Nije urađeno</span>` : '';
          const hint = sg ? 'Prijedlog iz 3. sedmice. Promijeni ako treba i klikni „Sačuvaj“.' : pk && !pk.manual ? 'Prijedlog kg: ' + sug + ' (' + pk.txt + ')' : (!pk && x.pct && sug ? 'Prijedlog kg: ' + sug : '');
          return h`<div class="card" style="${stc === true ? 'border-left:4px solid #3aa76d' : stc === false ? 'border-left:4px solid #d9534f' : ''}">
            <div class="row between" style="align-items:flex-start;gap:8px"><a href="#/vjezba/${x.id}" class="grow">${ssLab[xi] ? h`<span class="mx-ss">Superset ${ssLab[xi]}</span>` : ''}<b style="color:var(--cream);font-size:17px">${e.naziv}</b></a>${chip}</div>
            ${x.n ? h`<div class="small" style="color:var(--beige)">${x.n}</div>` : ''}${x.ds ? h`<div class="mt-s"><span class="chip on">${x.tag === 'pump' ? 'Pump: drop set na zadnjoj seriji' : 'Drop set na zadnjoj seriji'}</span></div>` : ''}
            ${b ? h`<div class="mt-s" style="padding:10px;border-radius:12px;background:#fff;border:1px solid #f0d9de"><div class="row between"><b class="small" style="letter-spacing:.06em">PLAN · SEDMICA ${week}</b>${pa ? h`<span class="small muted">pauza ${pz(pa)}</span>` : ''}</div>
              <div class="grid3 mt-s"><label class="field" style="margin:0"><span>Serije</span><input data-act="wos" data-i="${bi}" inputmode="numeric" value="${sg ? sg.s : x.s}"></label><label class="field" style="margin:0"><span>Ponavljanja</span><input data-act="wor" data-i="${bi}" value="${sg ? sg.r : x.r}"></label><label class="field" style="margin:0"><span>Kg</span><input data-act="wok" data-i="${bi}" inputmode="decimal" value="${sg ? (sg.kg || sug || '') : (x.kgw > 0 ? x.kgw : (sug || ''))}" placeholder="—"></label></div>
              ${hint ? h`<div class="small mt-s" style="color:#b07a2a">${hint}</div>` : ''}</div>` : h`<div class="small mt-s"><b>${x.s} × ${x.r}</b>${sug ? ' · ' + sug + ' kg' : ''}</div>`}
            ${dlog && stc !== null ? h`<div class="mt-s" style="padding:10px;border-radius:12px;background:${ser.length ? '#eef8f1' : '#fbf1f0'}"><b class="small" style="letter-spacing:.06em">URAĐENO · ${FS.fmtDate(dlog.datum)}</b>${ser.length ? h`<div class="mt-s">${ser.map((z, si) => h`<div class="row between small" style="padding:3px 0;border-top:${si ? '1px solid #dcefe3' : '0'}"><span>${si + 1}. serija</span><b>${z.kg ? z.kg + ' kg × ' : ''}${z.rep || 0} pon.</b></div>`)}</div>` : h`<div class="small mt-s">Ovu vježbu nije upisala.</div>`}</div>` : ''}
            ${b ? h`<div class="row mt-s" style="gap:8px;flex-wrap:wrap"><button class="btn sm ${b.ssn ? 'mx-on' : ''}" data-act="xss" data-i="${bi}">🔗 ${b.ssn ? 'U supersetu sa sljedećom' : 'Superset sa sljedećom'}</button><button class="btn sm" data-act="izbaci" data-i="${bi}" style="color:#c0392b;border-color:#f0c8c3">🗑 Izbaci vježbu</button></div>` : ''}
            ${b ? h`<details class="mt-s"><summary style="cursor:pointer"><b>Više opcija</b> <span class="small muted">(zamjena, redoslijed, pauza, napomena, sve sedmice)</span></summary>
              <div class="row mt-s"><select data-act="xe" data-i="${bi}" class="grow">${opts(exOpts, b.id)}</select><button class="icon-btn" data-act="xup" data-i="${bi}" aria-label="Gore">↑</button><button class="icon-btn" data-act="xdn" data-i="${bi}" aria-label="Dolje">↓</button><button class="icon-btn" data-act="rm" data-i="${bi}" aria-label="Ukloni">✕</button></div>
              <div class="card flat mt-s" style="padding:10px"><b class="small">Zamijeni vježbu samo za sedmicu ${week}</b><div class="small muted">Ostale sedmice ostaju iste. Gornji izbor mijenja vježbu u svim sedmicama.</div><select data-act="xwe" data-i="${bi}" class="mt-s" style="width:100%">${opts(exOpts, x.id)}</select></div>
              <div class="small mt-s"><b>Za sve sedmice</b> (osnovni plan programa)</div><div class="grid3"><label class="field" style="margin:0"><span>Serije</span><input data-act="xs" data-i="${bi}" inputmode="numeric" value="${b.s}"></label><label class="field" style="margin:0;grid-column:span 2"><span>Ponavljanja</span><input data-act="xr" data-i="${bi}" value="${b.r}" maxlength="30"></label></div>
              <div class="grid2 mt-s"><label class="field" style="margin:0"><span>Pauza (s)</span><input data-act="xp" data-i="${bi}" inputmode="numeric" placeholder="auto" value="${(b.fix || b.pfix) && b.p != null && b.p !== 0 ? b.p : ''}"></label><label class="check" style="margin:0;align-self:end"><input type="checkbox" data-act="xds" data-i="${bi}" ${b.ds ? 'checked' : ''}><span>Drop set</span></label></div>
              <label class="check mt-s"><input type="checkbox" data-act="xpump" data-i="${bi}" ${b.pump ? 'checked' : ''}><span>Pump vježba (15–25 ponavljanja u pump sedmici)</span></label>
              <input class="mt-s" data-act="xn" data-i="${bi}" value="${b.n || ''}" placeholder="Napomena uz vježbu" maxlength="120">
              <div class="card flat mt-s" style="padding:10px"><b class="small">Zamjene koje klijentica smije izabrati</b><div class="small muted">Ako je sprava zauzeta, u treningu klikne „Zamijeni“ i bira jednu od ovih.</div>
                ${[0, 1, 2].map((k) => h`<select data-act="xalt" data-i="${bi}" data-k="${k}" class="mt-s" style="width:100%">${opts([['', '–'], ...exOpts], (b.alt || [])[k] || '')}</select>`)}</div></details>` : ''}</div>`;
        })}
        ${extra.length ? h`<h3 style="margin:14px 0 6px">Dodala sama</h3>${extra.map((z) => { const e = S.ex(z.id) || { naziv: z.id }; return h`<div class="card" style="border-left:4px solid #e0a030;background:#fff7e6"><a href="#/vjezba/${z.id}"><b style="font-size:17px">${e.naziv}</b></a> <span class="chip on">Dodala sama</span>${z.serije.filter((x) => +x.rep > 0 || +x.kg > 0).map((x, si) => h`<div class="setrow"><span class="n">${si + 1}</span><input readonly value="${x.kg || ''}"><input readonly value="${x.rep || ''}"><button class="ok on" type="button" tabindex="-1" aria-hidden="true">✓</button></div>`)}</div>`; })}` : ''}
        ${(() => { const sk = base.vj.map((b, k) => [b, k]).filter(([b]) => b.wo && b.wo[week] && b.wo[week].skip); return sk.length ? h`<div class="card flat"><b class="small">Izbačeno samo iz sedmice ${week}</b>${sk.map(([b, k]) => h`<div class="row between mt-s"><span class="small">${(S.ex(b.id) || { naziv: b.id }).naziv}</span><button class="btn sm" data-act="vrati" data-i="${k}">Vrati</button></div>`)}</div>` : ''; })()}
        <button class="btn block mb" data-act="add">+ Dodaj vježbu</button>
        <button class="btn primary block" data-act="save" ${dirty || pend.length ? '' : 'disabled'}>Sačuvaj izmjene</button>`;
    };
    draw();
    const mark = () => { dirty = true; const b = el.querySelector('[data-act=save]'); if (b) b.disabled = false; };
    const B = (t) => P.dani[di].vj[+t.dataset.i];
    const wo = (t, k) => { const x = B(t); x.wo = x.wo || {}; if (!x.wo[week]) { const pe = pend.find((z) => z.bi === +t.dataset.i); x.wo[week] = pe ? { s: pe.sg.s, r: pe.sg.r, ...(pe.sg.kg > 0 ? { kg: pe.sg.kg } : {}) } : {}; } const o = x.wo[week]; const v = String(t.value).trim(); if (v === '') delete o[k]; else o[k] = k === 'r' ? v : (parseFloat(v.replace(',', '.')) || 0); if (!Object.keys(o).length) delete x.wo[week]; if (!Object.keys(x.wo).length) delete x.wo; mark(); };
    bind(el, {
      'click:wk': (t) => { week = +t.dataset.w; draw(); },
      'click:dy': (t) => { di = +t.dataset.i; draw(); },
      'change:xwe': (t) => {
        const x = B(t), N = Math.max(1, parseInt(P.sedmica, 10) || 1), old = x.kw && x.kw.length ? x.kw : null;
        const kw = Array.from({ length: N }, (_, i) => old ? { ...old[i % old.length] } : { id: x.id, r: x.r, s: x.s, p: x.p });
        kw[week - 1] = { ...kw[week - 1], id: t.value };
        if (kw.every((k) => k.id === x.id && (!old || !k.n))) delete x.kw; else x.kw = kw;
        mark(); draw();
      },
      'change:xe': (t) => { B(t).id = t.value; B(t).dod = FS.today(); mark(); draw(); },
      'input:xs': (t) => { B(t).s = parseInt(t.value, 10) || 0; mark(); },
      'input:xr': (t) => { B(t).r = t.value; mark(); },
      'input:xn': (t) => { B(t).n = t.value; mark(); },
      'input:xp': (t) => { const x = B(t), v = parseInt(t.value, 10); if (t.value.trim() !== '' && v >= 0 && v <= 900) { x.pfix = true; x.p = v; } else { delete x.pfix; delete x.p; } mark(); },
      'change:xds': (t) => { const x = B(t); if (t.checked) x.ds = true; else delete x.ds; mark(); },
      'change:xpump': (t) => { const x = B(t); if (t.checked) x.pump = true; else delete x.pump; mark(); },
      'input:wos': (t) => wo(t, 's'), 'input:wor': (t) => wo(t, 'r'), 'input:wok': (t) => wo(t, 'kg'),
      'click:xup': (t) => { const a = P.dani[di].vj, i = +t.dataset.i; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; mark(); draw(); } },
      'click:xdn': (t) => { const a = P.dani[di].vj, i = +t.dataset.i; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; mark(); draw(); } },
      'click:xss': (t) => { const x = B(t), i = +t.dataset.i; if (!x.ssn && i >= P.dani[di].vj.length - 1) { FS.toast('Ovo je zadnja vježba. Superset se pravi sa sljedećom vježbom.'); return; } x.ssn = !x.ssn; if (!x.ssn) delete x.ssn; mark(); draw(); },
      'change:xalt': (t) => { const x = B(t), a = (x.alt || ['', '', '']).slice(0, 3); while (a.length < 3) a.push(''); a[+t.dataset.k] = t.value; x.alt = a.filter(Boolean); if (!x.alt.length) delete x.alt; mark(); },
      'click:izbaci': (t) => {
        const i = +t.dataset.i, x = P.dani[di].vj[i], nm = (S.ex(x.id) || { naziv: x.id }).naziv;
        FS.openSheet(h`<h2>Izbaci vježbu</h2><p>${nm}</p><button class="btn primary block" data-act="izW">Samo iz sedmice ${week}</button><button class="btn block mt-s" data-act="izS" style="color:#c0392b">Iz svih sedmica</button><button class="btn block mt-s" data-act="izN">Odustani</button>`, (sh) => bind(sh, {
          'click:izW': () => { if (P.dani[di].vj.filter((y) => !(y.wo && y.wo[week] && y.wo[week].skip)).length < 2) { FS.toast('Dan mora imati barem jednu vježbu.'); return; } x.wo = x.wo || {}; x.wo[week] = { ...(x.wo[week] || {}), skip: true }; pend = pend.filter((z) => z.bi !== i); FS.closeSheet(); mark(); draw(); FS.toast('Izbačeno iz sedmice ' + week + '. Klikni „Sačuvaj izmjene“.'); },
          'click:izS': () => { if (P.dani[di].vj.length < 2) { FS.toast('Dan mora imati barem jednu vježbu.'); return; } P.dani[di].vj.splice(i, 1); pend = []; FS.closeSheet(); mark(); draw(); FS.toast('Izbačeno iz svih sedmica. Klikni „Sačuvaj izmjene“.'); },
          'click:izN': () => FS.closeSheet()
        }));
      },
      'click:vrati': (t) => { const x = P.dani[di].vj[+t.dataset.i]; if (x && x.wo && x.wo[week]) { delete x.wo[week].skip; if (!Object.keys(x.wo[week]).length) delete x.wo[week]; if (!Object.keys(x.wo).length) delete x.wo; } mark(); draw(); },
      'click:rm': (t) => { if (P.dani[di].vj.length < 2) { FS.toast('Dan mora imati barem jednu vježbu.'); return; } P.dani[di].vj.splice(+t.dataset.i, 1); mark(); draw(); },
      'click:add': () => {
        let qs = '';
        const rows = () => h`${S.exercises().filter((e) => !qs || (e.naziv + ' ' + e.grupa).toLowerCase().includes(qs.toLowerCase())).map((e) => h`<button class="ex" style="width:100%;text-align:left;font:inherit" data-act="pickex" data-id="${e.id}"><div class="grow"><b>${e.naziv}</b><div class="small">${e.grupa} · ${e.nivo}</div></div></button>`)}`.s;
        FS.openSheet(h`<h2>Dodaj vježbu</h2><label class="field"><input type="search" data-act="pq" placeholder="Pretraži…"></label><div id="pl">${FS.raw(rows())}</div>`, (sh) => bind(sh, {
          'input:pq': (i) => { qs = i.value; sh.querySelector('#pl').innerHTML = rows(); },
          'click:pickex': (b) => { P.dani[di].vj.push({ id: b.dataset.id, s: 3, r: '10', n: '', dod: FS.today() }); FS.closeSheet(); mark(); draw(); }
        }));
      },
      'click:save': () => {
        pend.forEach(({ bi, sg }) => { const x = P.dani[di].vj[bi]; if (!x) return; x.wo = x.wo || {}; const o = { s: sg.s, r: sg.r }; if (sg.kg > 0) o.kg = sg.kg; x.wo[week] = { ...o, ...(x.wo[week] || {}) }; }); pend = [];
        if (P.dani.some((d) => d.vj.some((x) => !(x.s > 0) || !String(x.r).trim()))) { FS.toast('Unesi serije i ponavljanja za sve vježbe.'); return; }
        if (builtin) { S.db.programMod = S.db.programMod || {}; S.db.programMod[P.id] = { naziv: P.naziv, opis: P.opis, nivo: P.nivo, sedmica: P.sedmica, dana: P.dana, cijena: P.cijena, uShopu: P.uShopu, dani: P.dani, per: FS.perOf(P) }; }
        else { const i = S.db.programi.findIndex((x) => x.id === P.id); if (i >= 0) S.db.programi[i] = P; }
        S.save(); dirty = false; FS.toast('Trening sačuvan.'); draw();
      }
    });
  };
})();

/* nastavak programa: produži za `dodaj` sedmica i prepiši vježbe/serije/ponavljanja/težine iz sedmice `izvor` u nove sedmice (kasnije se mijenjaju po sedmici) */
(function () {
  const FS = window.FS;
  FS.nastaviProgram = (u, p, dodaj, izvor) => {
    const Store = FS.Store, N = Math.max(1, parseInt(p.sedmica, 10) || 1), nova = N + dodaj, src = Math.min(izvor, N);
    const logs = Store.logsOf(u.id).filter((l) => l.programId === p.id && FS.sedLoga(u, p, l) === src);
    const topKg = (id) => { let m = 0; logs.forEach((l) => l.vjezbe.forEach((v) => { if (v.id === id) v.serije.forEach((z) => { if (+z.kg > m) m = +z.kg; }); })); return m; };
    const dani = FS.weekDays(p, src); let kgN = 0;
    /* zamrzni plan prošlih sedmica (serije i ponavljanja), da se ne promijeni kad program postane duži */
    (p.dani || []).forEach((d) => d.vj.forEach((x, k) => { x._i = k; }));
    for (let w = 1; w <= N; w++) FS.weekDays(p, w).forEach((d, di) => d.vj.forEach((y) => { const x = p.dani[di].vj[y._i]; if (!x || x.kw) return; x.wo = x.wo || {}; if (!x.wo[w]) x.wo[w] = { s: y.s, r: y.r }; }));
    (p.dani || []).forEach((d) => d.vj.forEach((x) => { delete x._i; }));
    p.sedmica = nova;
    (p.dani || []).forEach((d, di) => d.vj.forEach((x, xi) => {
      const sv = dani[di] && dani[di].vj.find((y) => y.id === x.id) || null; if (!sv) return;
      const kg = sv.kgw > 0 ? +sv.kgw : topKg(x.id);
      x.wo = x.wo || {};
      for (let w = N + 1; w <= nova; w++) {
        if (FS.weekInfo(p, w).deload || x.wo[w]) continue;
        x.wo[w] = { s: sv.s, r: sv.r }; if (kg > 0) { x.wo[w].kg = kg; }
      }
      if (kg > 0) kgN++;
    }));
    /* poslije završene sedmice N klijentica je sada u sedmici N+1: ako datum to ne pokazuje (pauza), pomjeri početak programa */
    /* nova sedmica N+1 počinje danas; stari treninzi ostaju u svojim sedmicama */
    const mk = (u.pstart = u.pstart || {})[p.id + '@nast'] = (u.pstart[p.id + '@nast'] || []).filter((m) => m.od < N + 1);
    mk.push({ od: N + 1, datum: FS.today() });
    const sad = FS.weekZaDatum(u, p, FS.today());
    Store.save();
    return { nova, kg: kgN, sad };
  };
})();

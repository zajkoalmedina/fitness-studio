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
  FS.weekZaDatum = (u, pr, iso) => Math.min(parseInt(pr.sedmica, 10) || 1, Math.max(1, Math.floor(Math.round((dd(iso) - dd(FS.progStart(u, pr))) / 86400000) / 7) + 1));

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
    const wLogs = (w) => { if (!kl) return []; const a = dd(FS.progStart(kl, P)); a.setDate(a.getDate() + 7 * (w - 1)); const b = new Date(a); b.setDate(b.getDate() + 6); const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); const lo = iso(a), hi = iso(b); return S0().logsOf(kl.id).filter((l) => l.programId === P.id && l.datum >= lo && l.datum <= hi); };
    let di = Math.max(0, Math.min(P.dani.length - 1, parseInt(q.d, 10) || 0));
    if (kl && q.d == null) {   /* bez zadanog dana: otvori današnji trening iz rasporeda, a ako ga nema, prvi neodrađeni dan ove sedmice */
      const te = (S.db.raspored || []).find((e) => e.userId === kl.id && e.datum === FS.today() && e.tip === 'dan' && e.programId === P.id);
      if (te && P.dani[te.dan]) di = te.dan;
      else { const pl = FS.weekPlan(P, week), done = wLogs(week).map((l) => l.dan), nx = pl.find((z) => !done.includes(P.dani[z.i].naziv)); di = nx ? nx.i : (pl.length ? pl[pl.length - 1].i : 0); }
    }
    let dirty = false;
    const pz = (s) => (s >= 60 && s % 60 === 0 ? s / 60 + ' min' : s + ' s');

    const draw = () => {
      FS.perKlijent = kl;
      const wi = FS.weekInfo(P, week), days = FS.weekDays(P, week), plan = FS.weekPlan(P, week);
      if (!plan.some((z) => z.i === di) && plan.length) di = plan[0].i;
      const dn0 = days[di] && days[di].naziv, dlog = wLogs(week).filter((l) => l.dan === dn0).sort((a, b) => (a.datum < b.datum ? 1 : -1))[0] || null;
      const used = {}, onl = !!(kl && FS.vrsta && FS.vrsta(kl) === 'online' && dlog);
      const lc = {}, pc = {}, doneEx = (z) => z.serije.some((s) => +s.rep > 0 || +s.kg > 0);
      if (dlog) dlog.vjezbe.forEach((z) => { if (doneEx(z)) lc[z.id] = (lc[z.id] || 0) + 1; });
      const planCnt = {}; days[di] && days[di].vj.forEach((x) => { planCnt[x.id] = (planCnt[x.id] || 0) + 1; });
      const extra = dlog ? dlog.vjezbe.filter((z, k) => doneEx(z) && dlog.vjezbe.slice(0, k).filter((y) => y.id === z.id && doneEx(y)).length >= (planCnt[z.id] || 0)) : [];
      const seen = {}, st = (days[di] ? days[di].vj : []).map((x) => { seen[x.id] = (seen[x.id] || 0) + 1; return (lc[x.id] || 0) >= seen[x.id]; }), nijeN = st.filter((v) => !v).length;
      const d = days[di], base = P.dani[di], bidx = base.vj.map((b, k) => k).filter((k) => !FS.applyWeek(P, week, di, base.vj[k]).skip);
      const exOpts = S.exercises().map((e) => [e.id, `${e.grupa} · ${e.naziv}`]);
      el.innerHTML = h`<a href="#/trener/program/${P.id}" class="small">← Uredi program</a>
        <div class="eyebrow mt-s">${P.naziv}${kl ? ' · ' + kl.ime : ''}</div><h1>${d.naziv}</h1>
        <div class="weeks" role="tablist">${Array.from({ length: parseInt(P.sedmica, 10) || 1 }, (_, i) => i + 1).map((n) => h`<button class="wk ${n === week ? 'on' : ''} ${wLogs(n).length ? 'done' : ''}" data-act="wk" data-w="${n}"><span class="wk-l">Sed.</span><b>${n}</b>${wLogs(n).length ? h`<i>✓</i>` : ''}</button>`)}</div>
        <div class="weekinfo"><b class="serif">Sedmica ${week} · ${wi.deload ? 'Deload' : wi.faza}</b><div class="small mt-s">Težina oko ${wi.loadPct} % težine iz 1. sedmice. Rezerva: ${wi.rir} ponavljanja.${wi.pump ? ' Pump serije 15–25 ponavljanja s drop setom na kraju.' : ''}</div></div>
        <div class="row wrap mt-s mb">${plan.map((z) => h`<button class="chip ${z.i === di ? 'on' : ''}" data-act="dy" data-i="${z.i}">${P.dani[z.i].naziv.replace(/^Faza \d · /, '')}</button>`)}</div>
        ${dlog ? h`<div class="card note"><b>✓ Odrađeno ${FS.fmtDate(dlog.datum)}</b><div class="small">${dlog.trajanje ? dlog.trajanje + ' min' : ''}${dlog.rpe ? ' · napor ' + dlog.rpe + '/10' : ''}${dlog.biljeska ? ' · „' + dlog.biljeska + '“' : ''}</div><div class="small">Dolje su serije tačno kako ih je klijentica upisala.</div></div>` : (kl ? h`<div class="small" style="color:var(--beige)">Ova sedmica: trening još nije upisan.</div>` : '')}
        <p class="small" style="color:var(--beige)">Ovako trening vidi klijentica (bez štoperice). Vježbe uređuješ ispod svake kartice, a izmjena vrijedi za sve sedmice, sedmične razlike dolaze iz periodizacije.</p>
        ${onl ? h`<div class="card" style="border-left:4px solid ${nijeN ? '#d9534f' : '#3aa76d'}"><b>${nijeN ? 'Nije urađeno: ' + nijeN + ' od ' + d.vj.length + ' vježbi' : '✓ Urađene sve vježbe (' + d.vj.length + ')'}</b>${extra.length ? h`<div class="small">+ ${extra.length} vježbe koje je dodala sama</div>` : ''}</div>` : ''}
        ${d.vj.map((x, xi) => {
          const bi = bidx[d.vj.indexOf(x)] != null ? bidx[d.vj.indexOf(x)] : -1;
          const e = S.ex(x.id) || { naziv: x.id }, last = kl ? S.lastSets(kl.id, x.id) : null;
          const pk = kl && FS.predlogKg ? FS.predlogKg(kl.id, x, week, P) : null;
          const baseKg = kl && x.pct ? S.baseKg(kl.id, x.id) : 0;
          const sug = pk ? pk.kg : (baseKg ? Math.round((baseKg * x.pct / 100) / (baseKg >= 20 ? 2.5 : 1)) * (baseKg >= 20 ? 2.5 : 1) : 0);
          const cilj = x.r + (pk && pk.manual ? ' · prijedlog ' + sug + ' kg (zadala trenerica)' : pk ? ' · prijedlog ' + sug + ' kg (prošli put ' + pk.prev + ' kg: ' + pk.txt + ')' : x.pct ? ' · ≈ ' + x.pct + ' % težine iz 1. sedmice' + (sug ? ' (prijedlog ' + sug + ' kg)' : '') : '');
          const pa = FS.pauza ? FS.pauza(x) : 0, b = bi >= 0 ? base.vj[bi] : null;
          return h`<div class="card" ${onl ? (st[xi] ? 'style="border-left:4px solid #3aa76d"' : 'style="border-left:4px solid #d9534f;background:#fdeaea"') : ''}><div class="row between"><div class="grow"><a href="#/vjezba/${x.id}"><b style="color:var(--cream);font-size:17px">${e.naziv}</b></a>${onl ? (st[xi] ? h`<div class="small" style="color:#2f8f5b"><b>✓ Urađeno</b></div>` : h`<div class="small" style="color:#c0392b"><b>✕ Nije urađeno</b></div>`) : ''}
            <div class="small">Cilj: ${cilj}</div>${pa ? h`<div class="small rest">Pauza između serija: ${pz(pa)}</div>` : (pa === 0 ? h`<div class="small rest">Bez pauze: odmah sljedeća vježba</div>` : '')}${x.n ? h`<div class="small" style="color:var(--beige)">${x.n}</div>` : ''}${x.ds ? h`<div class="mt-s"><span class="chip on">${x.tag === 'pump' ? 'Pump: drop set na zadnjoj seriji' : 'Drop set na zadnjoj seriji'}</span></div>` : ''}${last && !dlog ? h`<div class="small">Zadnji put: ${last.map((s) => (+s.kg > 0 ? s.kg + ' kg × ' : '') + s.rep).join(' · ')}</div>` : ''}</div></div>
            <div class="setrow small mt-s" style="margin-bottom:4px"><span></span><span class="center">kg</span><span class="center">ponavljanja</span><span></span></div>
            ${(() => { const lv = dlog && dlog.vjezbe.filter((z) => z.id === x.id)[(used[x.id] = (used[x.id] || 0) + 1) - 1]; if (lv) { return lv.serije.map((z, si) => h`<div class="setrow"><span class="n">${si + 1}</span><input readonly value="${z.kg || ''}" placeholder="0"><input readonly value="${z.rep || ''}" placeholder="0"><button class="ok on" type="button" tabindex="-1" aria-hidden="true">✓</button></div>`); } return Array.from({ length: x.s }, (_, si) => h`<div class="setrow"><span class="n">${si + 1}</span><input readonly value="${sug ? sug : (last && last[si] && last[si].kg ? last[si].kg : '')}" placeholder="0"><input readonly value="${parseInt(x.r, 10) || ''}" placeholder="0"><button class="ok" type="button" tabindex="-1" aria-hidden="true">✓</button></div>`); })()}
            ${b ? h`<details class="mt-s"><summary style="cursor:pointer"><b>Uredi vježbu</b></summary>
              <div class="row mt-s"><select data-act="xe" data-i="${bi}" class="grow">${opts(exOpts, b.id)}</select><button class="icon-btn" data-act="xup" data-i="${bi}" aria-label="Gore">↑</button><button class="icon-btn" data-act="xdn" data-i="${bi}" aria-label="Dolje">↓</button><button class="icon-btn" data-act="rm" data-i="${bi}" aria-label="Ukloni">✕</button></div>
              <div class="card flat mt-s" style="padding:10px"><b class="small">Zamijeni vježbu samo za sedmicu ${week}</b><div class="small muted">Ostale sedmice ostaju iste. Gornji izbor mijenja vježbu u svim sedmicama.</div><select data-act="xwe" data-i="${bi}" class="mt-s" style="width:100%">${opts(exOpts, x.id)}</select></div>
              <div class="grid3 mt-s"><label class="field" style="margin:0"><span>Serije</span><input data-act="xs" data-i="${bi}" inputmode="numeric" value="${b.s}"></label><label class="field" style="margin:0;grid-column:span 2"><span>Ponavljanja</span><input data-act="xr" data-i="${bi}" value="${b.r}" maxlength="30"></label></div>
              <div class="grid2 mt-s"><label class="field" style="margin:0"><span>Pauza (s)</span><input data-act="xp" data-i="${bi}" inputmode="numeric" placeholder="auto" value="${(b.fix || b.pfix) && b.p != null && b.p !== 0 ? b.p : ''}"></label><label class="check" style="margin:0;align-self:end"><input type="checkbox" data-act="xds" data-i="${bi}" ${b.ds ? 'checked' : ''}><span>Drop set</span></label></div>
              <label class="check mt-s"><input type="checkbox" data-act="xpump" data-i="${bi}" ${b.pump ? 'checked' : ''}><span>Pump vježba (15–25 ponavljanja u pump sedmici)</span></label>
              <div class="card flat mt-s" style="padding:10px"><b class="small">Cilj samo za sedmicu ${week}</b><div class="small muted">Automatski: ${x.tag === 'pump' ? 'pump 15–25 ponavljanja, lakša težina' : x.r}. Upiši da promijeniš samo ovu sedmicu, prazno = automatski.</div>
                <div class="grid3 mt-s"><label class="field" style="margin:0"><span>Serije</span><input data-act="wos" data-i="${bi}" inputmode="numeric" value="${(b.wo && b.wo[week] && b.wo[week].s) || ''}" placeholder="${x.s}"></label><label class="field" style="margin:0"><span>Ponavljanja</span><input data-act="wor" data-i="${bi}" value="${(b.wo && b.wo[week] && b.wo[week].r) || ''}" placeholder="${x.r}"></label><label class="field" style="margin:0"><span>Kg</span><input data-act="wok" data-i="${bi}" inputmode="decimal" value="${(b.wo && b.wo[week] && b.wo[week].kg) || ''}" placeholder="${sug || 'auto'}"></label></div></div>
              <input class="mt-s" data-act="xn" data-i="${bi}" value="${b.n || ''}" placeholder="Napomena uz vježbu" maxlength="120"></details>` : ''}</div>`;
        })}
        ${extra.length ? h`<h3 style="margin:14px 0 6px">Dodala sama</h3>${extra.map((z) => { const e = S.ex(z.id) || { naziv: z.id }; return h`<div class="card" style="border-left:4px solid #e0a030;background:#fff7e6"><a href="#/vjezba/${z.id}"><b style="font-size:17px">${e.naziv}</b></a> <span class="chip on">Dodala sama</span>${z.serije.filter((x) => +x.rep > 0 || +x.kg > 0).map((x, si) => h`<div class="setrow"><span class="n">${si + 1}</span><input readonly value="${x.kg || ''}"><input readonly value="${x.rep || ''}"><button class="ok on" type="button" tabindex="-1" aria-hidden="true">✓</button></div>`)}</div>`; })}` : ''}
        <button class="btn block mb" data-act="add">+ Dodaj vježbu</button>
        <button class="btn primary block" data-act="save" ${dirty ? '' : 'disabled'}>Sačuvaj izmjene</button>`;
    };
    draw();
    const mark = () => { dirty = true; const b = el.querySelector('[data-act=save]'); if (b) b.disabled = false; };
    const B = (t) => P.dani[di].vj[+t.dataset.i];
    const wo = (t, k) => { const x = B(t); x.wo = x.wo || {}; const o = (x.wo[week] = x.wo[week] || {}); const v = String(t.value).trim(); if (v === '') delete o[k]; else o[k] = k === 'r' ? v : (parseFloat(v.replace(',', '.')) || 0); if (!Object.keys(o).length) delete x.wo[week]; if (!Object.keys(x.wo).length) delete x.wo; mark(); };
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
      'change:xe': (t) => { B(t).id = t.value; mark(); draw(); },
      'input:xs': (t) => { B(t).s = parseInt(t.value, 10) || 0; mark(); },
      'input:xr': (t) => { B(t).r = t.value; mark(); },
      'input:xn': (t) => { B(t).n = t.value; mark(); },
      'input:xp': (t) => { const x = B(t), v = parseInt(t.value, 10); if (t.value.trim() !== '' && v >= 0 && v <= 900) { x.pfix = true; x.p = v; } else { delete x.pfix; delete x.p; } mark(); },
      'change:xds': (t) => { const x = B(t); if (t.checked) x.ds = true; else delete x.ds; mark(); },
      'change:xpump': (t) => { const x = B(t); if (t.checked) x.pump = true; else delete x.pump; mark(); },
      'input:wos': (t) => wo(t, 's'), 'input:wor': (t) => wo(t, 'r'), 'input:wok': (t) => wo(t, 'kg'),
      'click:xup': (t) => { const a = P.dani[di].vj, i = +t.dataset.i; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; mark(); draw(); } },
      'click:xdn': (t) => { const a = P.dani[di].vj, i = +t.dataset.i; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; mark(); draw(); } },
      'click:rm': (t) => { if (P.dani[di].vj.length < 2) { FS.toast('Dan mora imati barem jednu vježbu.'); return; } P.dani[di].vj.splice(+t.dataset.i, 1); mark(); draw(); },
      'click:add': () => {
        let qs = '';
        const rows = () => h`${S.exercises().filter((e) => !qs || (e.naziv + ' ' + e.grupa).toLowerCase().includes(qs.toLowerCase())).map((e) => h`<button class="ex" style="width:100%;text-align:left;font:inherit" data-act="pickex" data-id="${e.id}"><div class="grow"><b>${e.naziv}</b><div class="small">${e.grupa} · ${e.nivo}</div></div></button>`)}`.s;
        FS.openSheet(h`<h2>Dodaj vježbu</h2><label class="field"><input type="search" data-act="pq" placeholder="Pretraži…"></label><div id="pl">${FS.raw(rows())}</div>`, (sh) => bind(sh, {
          'input:pq': (i) => { qs = i.value; sh.querySelector('#pl').innerHTML = rows(); },
          'click:pickex': (b) => { P.dani[di].vj.push({ id: b.dataset.id, s: 3, r: '10', n: '' }); FS.closeSheet(); mark(); draw(); }
        }));
      },
      'click:save': () => {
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
    const logs = Store.logsOf(u.id).filter((l) => l.programId === p.id && FS.weekZaDatum(u, p, l.datum) === src);
    const topKg = (id) => { let m = 0; logs.forEach((l) => l.vjezbe.forEach((v) => { if (v.id === id) v.serije.forEach((z) => { if (+z.kg > m) m = +z.kg; }); })); return m; };
    const dani = FS.weekDays(p, src); let kgN = 0;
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
    let sad = FS.weekZaDatum(u, p, FS.today());
    if (sad < N + 1) { const d = new Date(FS.today() + 'T12:00:00'); d.setDate(d.getDate() - N * 7); (u.pstart = u.pstart || {})[p.id] = d.toISOString().slice(0, 10); sad = FS.weekZaDatum(u, p, FS.today()); }
    Store.save();
    return { nova, kg: kgN, sad };
  };
})();

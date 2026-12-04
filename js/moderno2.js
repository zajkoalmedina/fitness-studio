/* Superseti, slike prije/poslije, brze i automatske poruke, izazovi */
(() => {
  const { Store, h, today, addDays, fmtDate, toast, openSheet, closeSheet, bind, Auth, uid } = FS;
  const diff = (a, b) => Math.round((FS.parse(b) - FS.parse(a)) / 86400000);
  const jeT = () => { const x = Auth.user(); return !!x && x.role === 'trener'; };
  const post = () => (Store.db.postavke = Store.db.postavke || {});

  /* ===== superseti: oznake A1, A2, B1… za vježbe spojene sa sljedećom ===== */
  FS.ssLabels = (list) => {
    const out = []; let g = 0, k = 0;
    for (let i = 0; i < list.length; i++) {
      const prev = i > 0 && list[i - 1] && list[i - 1].ssn, inG = (list[i].ssn && list[i + 1]) || prev;
      if (!inG) { out.push(''); continue; }
      if (!prev) { g++; k = 0; }
      k++; out.push(String.fromCharCode(64 + g) + k);
    }
    return out;
  };

  /* ===== slike prije i poslije ===== */
  const POZE = [['sprijeda', 'Sprijeda'], ['bok', 'S boka'], ['ledja', 'S leđa']];
  const cmpState = {};
  const cmpHtml = (u) => {
    const fot = ((u.jelovnik || {}).foto || []).slice().sort((a, b) => (a.d < b.d ? -1 : 1));
    const poze = POZE.filter(([k]) => fot.filter((f) => (f.pos || 'sprijeda') === k).length >= 2);
    if (!poze.length) return '';
    const st = cmpState[u.id] = cmpState[u.id] || {};
    if (!poze.some(([k]) => k === st.poz)) st.poz = poze[0][0];
    const l = fot.filter((f) => (f.pos || 'sprijeda') === st.poz);
    if (!l.some((f) => f.p === st.a)) st.a = l[0].p;
    if (!l.some((f) => f.p === st.b) || st.b === st.a) st.b = l[l.length - 1].p;
    const A = l.find((f) => f.p === st.a), B = l.find((f) => f.p === st.b), pct = st.r == null ? 50 : st.r;
    const sel = (k, v) => h`<select data-cmpsel="${u.id}|${k}" style="width:100%">${l.map((f) => h`<option value="${f.p}" ${f.p === v ? 'selected' : ''}>${fmtDate(f.d)}</option>`)}</select>`;
    return h`<div class="card mx-cmp" data-cmpu="${u.id}"><div class="row between"><h3 style="margin:0">Prije i poslije</h3><span class="small muted">${Math.abs(diff(A.d, B.d))} dana razlike</span></div>
      ${poze.length > 1 ? h`<div class="row mt-s" style="gap:6px">${poze.map(([k, n]) => h`<button class="chip ${k === st.poz ? 'on' : ''}" data-cmppoz="${u.id}|${k}">${n}</button>`)}</div>` : ''}
      <div class="grid2 mt-s"><label class="field" style="margin:0"><span>Prije</span>${sel('a', st.a)}</label><label class="field" style="margin:0"><span>Poslije</span>${sel('b', st.b)}</label></div>
      <div class="mx-cmpbox mt-s"><img data-fotoimg="${B.p}" alt="Poslije"><img class="a" data-fotoimg="${A.p}" alt="Prije" style="clip-path:inset(0 ${100 - pct}% 0 0)"><i class="mx-cmpl" style="left:${pct}%"></i>
        <span class="mx-tag l">PRIJE · ${fmtDate(A.d)}</span><span class="mx-tag r">POSLIJE · ${fmtDate(B.d)}</span>
        <input type="range" min="0" max="100" value="${pct}" data-cmpr="${u.id}" aria-label="Pomjeri za poređenje"></div>
      <p class="small muted center" style="margin:8px 0 0">Povuci klizač lijevo i desno.</p></div>`;
  };
  const f0 = FS.fotoCard;
  if (f0) FS.fotoCard = (u, ro) => h`${cmpHtml(u)}${f0(u, ro)}`;
  const reCmp = (uidv) => {
    const c = document.querySelector('[data-cmpu="' + uidv + '"]'), u = Store.db.users.find((x) => x.id === uidv); if (!c || !u) return;
    const w = document.createElement('div'); w.innerHTML = cmpHtml(u).s || String(cmpHtml(u)); const n = w.firstElementChild; if (!n) return;
    c.replaceWith(n); if (FS.fotoLoad) FS.fotoLoad(n);
  };
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t.matches || !t.matches('[data-cmpr]')) return;
    const v = +t.value, box = t.closest('.mx-cmpbox'); (cmpState[t.dataset.cmpr] = cmpState[t.dataset.cmpr] || {}).r = v;
    box.querySelector('img.a').style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; box.querySelector('.mx-cmpl').style.left = v + '%';
  });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.matches || !t.matches('[data-cmpsel]')) return;
    const [u, k] = t.dataset.cmpsel.split('|'); (cmpState[u] = cmpState[u] || {})[k] = t.value; reCmp(u);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-cmppoz]'); if (!b) return;
    const [u, k] = b.dataset.cmppoz.split('|'); cmpState[u] = { poz: k }; reCmp(u);
  });

  /* ===== brze i automatske poruke ===== */
  const SAB = {
    dobrodoslica: ['Dobrodošlica', 'Dobrodošla {ime}! 🤍 Drago mi je da počinjemo. U aplikaciji imaš svoj plan, a ako te išta zanima, piši mi ovdje.'],
    neaktivna: ['Nije trenirala', 'Hej {ime}! 👋 Nismo se čule par dana. Je li sve okej? Ako ti treba lakši plan ove sedmice, javi mi i prilagodim.'],
    plan: ['Ispod plana', '{ime}, još malo do cilja ove sedmice 💪 Imaš ti to! Ako ti fali vremena, uradi i kraći trening, svaki se računa.'],
    mjerenje: ['Mjerenje', '{ime}, vrijeme je za novo mjerenje i slike napretka 📸 Upiši ih u aplikaciji kad stigneš.'],
    rekord: ['Rekord', 'Bravo {ime}! 🏆 Novi rekord ove sedmice. Ponosna sam na tebe!'],
    plan_ok: ['Plan ispunjen', 'Svaka čast {ime}! ✓ Ispunila si plan ove sedmice. Samo tako nastavi! 🔥']
  };
  const tekst = (tip, u) => String(((post().sabloni || {})[tip]) || (SAB[tip] || ['', ''])[1]).replace(/\{ime\}/g, String(u.ime || '').split(' ')[0]);
  FS.porukaSablon = tekst;

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-qmsg]'); if (!b) return;
    e.preventDefault(); const [id, tip] = b.dataset.qmsg.split('|'), u = Store.db.users.find((x) => x.id === id); if (!u) return;
    openSheet(h`<h2>Poruka za ${u.ime}</h2><p class="small muted">${(SAB[tip] || ['Poruka'])[0]} · možeš izmijeniti tekst prije slanja.</p>
      <label class="field"><textarea id="qmt" rows="5" maxlength="1500">${tekst(tip, u)}</textarea></label>
      <label class="check"><input type="checkbox" id="qms"><span>Sačuvaj ovaj tekst kao šablon (ime se mijenja samo)</span></label>
      <button class="btn primary block mt" data-act="qsend">Pošalji</button>`, (sh) => bind(sh, {
      'click:qsend': async () => {
        const t = sh.querySelector('#qmt').value.trim(); if (!t) { toast('Napiši poruku.'); return; }
        if (sh.querySelector('#qms').checked) { const first = String(u.ime || '').split(' ')[0]; post().sabloni = Object.assign({}, post().sabloni, { [tip]: first ? t.split(first).join('{ime}') : t }); }
        const ok = await FS.chat.posalji({ userId: u.id, from: 'trener', tekst: t }); closeSheet(); toast(ok ? 'Poruka poslana.' : 'Poruka nije poslana.'); if (FS.rerender) FS.rerender();
      }
    }));
  });

  /* automatske poruke: šalje ih aplikacija trenerice kad otvoriš panel (uključuješ ih sama) */
  let autoRan = false;
  FS.mxAuto = () => {
    if (autoRan || !jeT() || !FS.chat || !FS.chat.posalji) return; autoRan = true;
    const a = post().auto || {}; if (!a.dobrodoslica && !a.neaktivna && !a.rekord) return;
    const sent = Object.assign({}, post().autoSent), t = today(), ws = FS.weekStart(t); let n = 0;
    Store.klijentice().filter((u) => u.aktivan !== false).forEach((u) => {
      const L = Store.logsOf(u.id), msgs = FS.chat.list(u.id);
      const send = (key, tip) => { if (sent[key]) return; sent[key] = t; FS.chat.posalji({ userId: u.id, from: 'trener', tekst: tekst(tip, u) }); n++; };
      if (a.dobrodoslica && !msgs.length && u.kreirano && diff(String(u.kreirano).slice(0, 10), t) <= 30) send('dob|' + u.id, 'dobrodoslica');
      if (a.neaktivna && L[0] && diff(L[0].datum, t) >= 7) send('neak|' + u.id + '|' + L[0].datum, 'neaktivna');
      if (a.rekord && FS.rekordi && FS.rekordi(u).some((x) => x.datum >= ws)) send('rek|' + u.id + '|' + ws, 'rekord');
    });
    if (n) { post().autoSent = sent; Store.save(); toast('Automatski poslano poruka: ' + n); }
  };
  FS.mxAutoCard = () => {
    const a = post().auto || {};
    const row = (k, t, d) => h`<label class="check mt-s"><input type="checkbox" data-autok="${k}" ${a[k] ? 'checked' : ''}><span><b>${t}</b><br><span class="small muted">${d}</span></span></label>`;
    return h`<details class="card"><summary style="cursor:pointer"><b>Automatske poruke</b> <span class="small muted">(${['dobrodoslica', 'neaktivna', 'rekord'].filter((k) => a[k]).length} uključeno)</span></summary>
      <p class="small muted">Aplikacija ih pošalje sama kad otvoriš panel. Svaka se šalje samo jednom. Tekst mijenjaš kad pošalješ brzu poruku 💬 i označiš „Sačuvaj kao šablon“.</p>
      ${row('dobrodoslica', 'Dobrodošlica', 'Novoj klijentici koja još nema poruka.')}${row('neaktivna', 'Nije trenirala 7 dana', 'Jednom, dok ponovo ne počne.')}${row('rekord', 'Pohvala za rekord', 'Jednom sedmično kad obori rekord.')}</details>`;
  };
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.matches || !t.matches('[data-autok]')) return;
    post().auto = Object.assign({}, post().auto, { [t.dataset.autok]: t.checked }); Store.save(); toast(t.checked ? 'Uključeno.' : 'Isključeno.');
  });

  /* ===== izazovi ===== */
  const izazov = () => (post().izazovi || []).filter((z) => z.do >= today()).sort((a, b) => (a.od < b.od ? -1 : 1))[0] || null;
  const brojU = (u, z) => Store.logsOf(u.id).filter((l) => l.datum >= z.od && l.datum <= z.do).length;
  FS.mxIzazovKlijent = (u) => {
    const z = izazov(); if (!z || z.od > today()) return '';
    const n = brojU(u, z), pct = Math.min(100, Math.round((n / z.cilj) * 100)), ost = diff(today(), z.do);
    return h`<div class="card mx-iz"><div class="row between"><b>🏁 ${z.naziv}</b><span class="small muted">${ost > 0 ? 'još ' + ost + ' dana' : 'zadnji dan'}</span></div>
      <div class="row between mt-s"><span class="small">${n >= z.cilj ? 'Izazov ispunjen! 🎉' : 'Cilj: ' + z.cilj + ' treninga'}</span><b>${n}/${z.cilj}</b></div>
      <div class="progress mt-s"><i style="width:${pct}%"></i></div></div>`;
  };
  FS.mxIzazovTrener = () => {
    const z = izazov();
    if (!z) return h`<details class="card"><summary style="cursor:pointer"><b>🏁 Izazov za klijentice</b> <span class="small muted">(nema aktivnog)</span></summary>
      <p class="small muted">Npr. „Decembarski izazov: 12 treninga“. Svaka klijentica vidi svoj napredak, a ti vidiš rang listu.</p>
      <label class="field"><span>Naziv</span><input id="izn" value="Decembarski izazov" maxlength="60"></label>
      <div class="grid3"><label class="field"><span>Od</span><input id="izo" type="date" value="${today()}"></label><label class="field"><span>Do</span><input id="izd" type="date" value="${addDays(today(), 27)}"></label><label class="field"><span>Treninga</span><input id="izc" inputmode="numeric" value="12"></label></div>
      <button class="btn primary block" data-izazov="novi">Pokreni izazov</button></details>`;
    const kl = Store.klijentice().filter((u) => u.aktivan !== false).map((u) => [u, brojU(u, z)]).sort((a, b) => b[1] - a[1]);
    return h`<div class="card"><div class="row between"><h3 style="margin:0">🏁 ${z.naziv}</h3><span class="small muted">${fmtDate(z.od)} – ${fmtDate(z.do)}</span></div>
      <div class="small muted">Cilj: ${z.cilj} treninga · ispunilo ${kl.filter(([, n]) => n >= z.cilj).length} od ${kl.length}</div>
      ${kl.map(([u, n], i) => h`<div class="mx-rank"><span class="pos">${i + 1}</span><b class="grow">${u.ime}</b><div class="progress" style="width:90px"><i style="width:${Math.min(100, (n / z.cilj) * 100)}%"></i></div><b style="width:44px;text-align:right">${n}/${z.cilj}</b></div>`)}
      <button class="btn sm danger mt-s" data-izazov="kraj">Završi izazov</button></div>`;
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-izazov]'); if (!b) return;
    const c = b.closest('.card');
    if (b.dataset.izazov === 'novi') {
      const z = { id: uid(), naziv: c.querySelector('#izn').value.trim() || 'Izazov', od: c.querySelector('#izo').value, do: c.querySelector('#izd').value, cilj: Math.max(1, parseInt(c.querySelector('#izc').value, 10) || 12) };
      if (!z.od || !z.do || z.do < z.od) { toast('Provjeri datume.'); return; }
      post().izazovi = (post().izazovi || []).concat(z); Store.save(); toast('Izazov je pokrenut. Klijentice ga vide na početnom ekranu.');
    } else { const z = izazov(); if (z) { post().izazovi = (post().izazovi || []).map((x) => (x.id === z.id ? Object.assign({}, x, { do: addDays(today(), -1) }) : x)); Store.save(); toast('Izazov je završen.'); } }
    if (FS.rerender) FS.rerender();
  });
})();

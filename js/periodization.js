/* Periodizacija i deload: sedmični plan opterećenja za program */
(function () {
  const FS = (window.FS = window.FS || {});

  FS.PER_TIPOVI = [
    ['nema', 'Bez periodizacije (stalno isto)'],
    ['linearna', 'Linearna – intenzitet raste, volumen pada'],
    ['blok', 'Blok – akumulacija pa intenzifikacija'],
    ['valovita', 'Valovita – teški, srednji i lagani dani'],
    ['pump', 'Pump hipertrofija – adaptacija, progresija, pump serije']
  ];
  FS.PER_OPIS = {
    nema: 'Isti broj serija i ponavljanja svake sedmice. Napredak ide povećanjem težine kad ti postane lako.',
    linearna: 'Kroz sedmice postepeno raste težina, a ponavljanja i serije lagano padaju. Pogodno za pripremu snage.',
    blok: 'Prvi blok (akumulacija): volumen postepeno raste uz istu težinu. Drugi blok (intenzifikacija): težina raste, volumen pada.',
    pump: 'Hipertrofija u 4 sedmice: 1. adaptacija i tehnika (10–15 ponavljanja), 2. progresivno opterećenje (8–12), 3. veći stimulans s pump serijama 15–25 ponavljanja na kraju treninga (drop set), 4. još jedna pump sedmica, malo teže.',
    valovita: 'Unutar sedmice se smjenjuju teški dan (manje ponavljanja, veća težina), srednji dan i lagani dan (više ponavljanja, manja težina).'
  };
  FS.DELOAD_OPC = [['0', 'Bez deloada'], ['3', 'Svake 3. sedmice'], ['4', 'Svake 4. sedmice'], ['5', 'Svake 5. sedmice'], ['6', 'Svake 6. sedmice']];
  FS.DELOAD_OPIS = 'Deload je lakša sedmica: serije se prepolove, težina pada na oko 90 %, ponavljanja su za 2 manja, s rezervom od najmanje 4. Cilj je oporavak, a ne napredak.';

  const NOLOAD = new Set(['sklekzid', 'sklek', 'sidelift', 'cucanj', 'frogpump', 'bridge']);
  const SKIP_GR = new Set(['Core', 'Disanje', 'Mobilnost', 'Kardio']);
  const isLoaded = (id) => {
    if (NOLOAD.has(id)) return false;
    const e = FS.Store && FS.Store.ex ? FS.Store.ex(id) : (FS.EXERCISES || []).find((x) => x.id === id);
    return !(e && SKIP_GR.has(e.grupa));
  };
  const hasTimeUnit = (r) => /\bs\b|min|×|x\s?\d/.test(String(r));

  /* individualni programi (online i personalni klijenti) po defaultu: linearna periodizacija. Deload se ne koristi (trenerica ne želi deload sedmice). */
  FS.perOf = (p) => {
    const cu = FS.perKlijent || (FS.Auth && FS.Auth.user && FS.Auth.user());
    const ov = p && cu && cu.role !== 'trener' && cu.perOver && cu.perOver[p.id];
    if (ov) return { tip: ov.tip || 'nema', deload: 0 };
    const ind = !!p && p.tip === 'individualni' && !p.per;
    return { tip: (p && p.per && p.per.tip) || (ind ? 'linearna' : 'nema'), deload: 0 };
  };

  /* trenerica je za program (ili za ovu klijenticu) izabrala periodizaciju/deload: opterećene vježbe tada prate sedmice i kad su zadane kao „fiksne“ */
  FS.perExplicit = (p) => {
    const cu = FS.perKlijent || (FS.Auth && FS.Auth.user && FS.Auth.user());
    return !!(p && ((p.per && (p.per.tip !== 'nema' || parseInt(p.per.deload, 10) > 0)) || (cu && cu.role !== 'trener' && cu.perOver && cu.perOver[p.id])));
  };

  /* prijedlog težine za sljedeći trening prema zadnjem odrađenom (dvostruka progresija):
     sve serije do gornje granice ponavljanja → + korak; ispod donje granice → ista težina; deload sedmica → ≈ 90 % */
  FS.predlogKg = (uid, x, week, prog) => {
    if (x.kgw > 0) return { kg: +x.kgw, prev: 0, txt: '', manual: true };   /* trenerica je zadala težinu za ovu sedmicu */
    if (!isLoaded(x.id) || hasTimeUnit(x.r)) return null;
    const last = FS.Store.lastSets(uid, x.id); if (!last) return null;
    const done = last.filter((z) => z.ok !== false && +z.kg > 0 && +z.rep > 0); if (!done.length) return null;
    const top = Math.max(...done.map((z) => +z.kg)), step = top >= 20 ? 2.5 : 1, rd = (v) => Math.round(v / step) * step;
    const nums = String(x.r).match(/\d+/g) || ['8'], lo = +nums[0], hi = +(nums[1] || nums[0]);
    const atTop = done.filter((z) => +z.kg === top);
    const info = prog ? FS.weekInfo(prog, week) : { deload: false };
    if (x.tag === 'pump') return { kg: Math.max(step, rd(top * 0.7)), prev: top, txt: 'pump serija 15–25 ponavljanja: lakša težina (oko 70 %), do blizu otkaza' };
    if (info.deload) return { kg: rd(top * 0.9), prev: top, txt: 'deload: oko 90 % prošle težine' };
    if (atTop.length >= Math.min(done.length, x.s || done.length) && atTop.every((z) => +z.rep >= hi)) return { kg: top + step, prev: top, txt: 'sve serije do ' + hi + ' ponavljanja, povećaj' };
    if (atTop.some((z) => +z.rep < lo)) return { kg: top, prev: top, txt: 'ostani na istoj težini dok ne dostigneš ' + lo + ' ponavljanja u svim serijama' };
    return { kg: top, prev: top, txt: 'ista težina, cilj ' + hi + ' ponavljanja u svim serijama' };
  };

  /* informacije o sedmici (1..sedmica) */
  FS.weekInfo = (p, week) => {
    const per = FS.perOf(p), N = Math.max(1, parseInt(p.sedmica, 10) || 1), w = Math.min(Math.max(1, week | 0), N), D = per.deload;
    const isDeload = false;
    let T = 0, t = 0;
    for (let i = 1; i <= N; i++) { if (!(D > 0 && i % D === 0)) { T++; if (i <= w) t++; } }
    const x = T > 1 ? Math.max(0, (t - 1) / (T - 1)) : 0;
    const info = { w, N, tip: per.tip, deload: isDeload, t, T, setsAdj: 0, loadPct: 100, repShift: 0, faza: '', rir: '2–3', ciklus: per.tip === 'valovita' };
    if (isDeload) return { ...info, faza: 'Deload', setsMult: 0.5, loadPct: 90, repShift: 0, rir: '4 ili više', opis: 'Lakša sedmica za oporavak.', deload: true };
    if (per.tip === 'linearna') {
      Object.assign(info, { faza: 'Linearna', loadPct: Math.round(100 + 10 * x), repShift: -Math.round(2 * x), setsAdj: -Math.round(1 * x), rir: x > 0.66 ? '1–2' : '2–3' });
    } else if (per.tip === 'blok') {
      const A = Math.max(1, Math.ceil(T * 0.6));
      if (t <= A) Object.assign(info, { faza: 'Akumulacija', setsAdj: Math.floor((2 * (t - 1)) / A), loadPct: 100, repShift: 0, rir: '2–3' });
      else { const I = Math.max(1, T - A), j = t - A; Object.assign(info, { faza: 'Intenzifikacija', setsAdj: j > Math.ceil(I / 2) ? -1 : 0, loadPct: Math.round(105 + (I > 1 ? (5 * (j - 1)) / (I - 1) : 0)), repShift: -2, rir: '1–2' }); }
    } else if (per.tip === 'pump') {
      if (t <= 1) Object.assign(info, { faza: 'Adaptacija i tehnika', loadPct: 100, rir: '3–4' });
      else if (t === 2) Object.assign(info, { faza: 'Progresivno opterećenje', loadPct: 105, rir: '2–3' });
      else Object.assign(info, { faza: 'Pump', loadPct: 110, rir: '1–2', pump: true });
    } else if (per.tip === 'valovita') {
      Object.assign(info, { faza: 'Valovita', loadPct: 100 + Math.min(10, 2 * (t - 1)), rir: '1–3' });
    } else Object.assign(info, { faza: 'Standardno', loadPct: 100 });
    return info;
  };

  /* mjenjuje brojeve u tekstu ponavljanja (npr. "8–10" ili "10 po nozi") */
  const shiftReps = (r, d, min) => String(r).replace(/\d+/g, (m) => String(Math.max(min, parseInt(m, 10) + d))).replace(/^(\d+)[–-]\1\b/, '$1');

  /* primjenjuje sedmicu i dan na jednu vježbu iz programa; vraća {s, r, n, pct} */
  FS.applyWeek = (p, week, dayIdx, x0) => {
    let x = x0, ov = {};
    if (x0.wo && x0.wo[week] && x0.wo[week].skip) return { s: x0.s, r: x0.r, pct: null, tag: '', skip: true };   /* trenerica je izbacila vježbu samo iz ove sedmice */
    if (x0.kw && x0.kw.length) {   /* vježba se po sedmicama mijenja (vrsta kardija, teža varijanta pokreta) */
      const k = x0.kw[(Math.max(1, week | 0) - 1) % x0.kw.length];
      if (k.skip) return { s: x0.s, r: x0.r, pct: null, tag: '', skip: true };
      x = { ...x0, id: k.id, n: k.n || '', r: k.r || x0.r, s: k.s != null ? k.s : x0.s, p: k.p != null ? k.p : x0.p };
      ov = { id: x.id, n: x.n, p: x.p };
    }
    if (x.id === 'zidsjed') return { s: x.s, r: hasTimeUnit(x.r) ? x.r : '30 s', pct: null, tag: '', ...ov };   /* wall sit: štoperica u sekundama, ne ponavljanja */
    /* „fix“ zamrzava vježbu samo kad je kardio/cirkuit; opterećena vježba s upisanom pauzom u individualnom programu prati periodizaciju i deload */
    if (x.fix && !((p.tip === 'individualni' || FS.perExplicit(p)) && isLoaded(x.id) && !hasTimeUnit(x.r))) return { s: x.s, r: x.r, pct: null, tag: '', ...ov };   /* cirkuiti i kardio: serije i trajanje se ne mijenjaju po sedmici */
    const wi = FS.weekInfo(p, week), loaded = isLoaded(x.id);
    let s = x.s, r = x.r, pct = null, tag = '';
    if (wi.deload) {
      s = Math.max(1, Math.ceil(x.s * (wi.setsMult || 0.5)));
      if (loaded) { pct = wi.loadPct; if (!hasTimeUnit(r)) r = shiftReps(r, -2, 5); }   /* deload: manje serija, ≈ 90 % težine i 2 ponavljanja manje */
    } else if (wi.tip === 'valovita') {
      const k = dayIdx % 3;
      const mode = [{ n: 'teški', shift: -3, pct: 8 }, { n: 'srednji', shift: 0, pct: 0 }, { n: 'lagani', shift: 3, pct: -8 }][k];
      tag = mode.n;
      if (loaded && !hasTimeUnit(r)) { r = shiftReps(r, mode.shift, 4); pct = wi.loadPct + mode.pct; }
      else if (loaded) pct = wi.loadPct + mode.pct;
    } else {
      s = Math.max(2, x.s + wi.setsAdj);
      if (x.s <= 2) s = x.s;
      if (loaded) { if (!hasTimeUnit(r) && wi.repShift) r = shiftReps(r, wi.repShift, 5); pct = wi.loadPct; }
    }
    return { s, r, pct: pct && pct !== 100 ? pct : null, tag, ...ov };
  };

  FS.weekDays = (p, week) => {
    const wi = FS.weekInfo(p, week);
    return (p.dani || []).map((d, di) => {
      const vj = d.vj.map((x) => ({ ...x, ...FS.applyWeek(p, week, di, x) })).filter((x) => !x.skip);
      if (wi.pump && !wi.deload) {   /* pump sedmica: označene vježbe (ili zadnja opterećena) idu na 15–25 ponavljanja s drop setom */
        let idx = vj.map((x, i) => (x.pump ? i : -1)).filter((i) => i >= 0);
        if (!idx.length) { for (let i = vj.length - 1; i >= 0; i--) if (isLoaded(vj[i].id) && !hasTimeUnit(vj[i].r)) { idx = [i]; break; } }
        idx.forEach((i) => { vj[i] = { ...vj[i], r: '15–25', ds: true, tag: 'pump', pct: 70, s: Math.max(vj[i].s, 3) }; });
      }
      vj.forEach((x, i) => { const o = x.wo && x.wo[week]; if (o) vj[i] = { ...x, r: o.r || x.r, s: o.s > 0 ? o.s : x.s, kgw: o.kg > 0 ? o.kg : 0, man: true }; });
      return { naziv: d.naziv, vj };
    });
  };


  /* koji se dani rade u kojoj sedmici: [{i: indeks dana, opt: opcionalni trening}] */
  const rang = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const PLAN = {
    fullbody: () => rang(0, 3),
    gluteus: () => rang(0, 4),
    glutefb4: () => rang(0, 4),
    napredni5: (w) => rang(0, 3).concat([4 + ((w - 1) % 4)]),
    pocetnice3: (w) => { const f = Math.min(2, Math.floor((w - 1) / 3)); return rang(3 * f, 3 * f + 2).concat([9]); },
    upperlower4: (w) => { const f = Math.min(2, Math.floor((w - 1) / 3)); return rang(4 * f, 4 * f + 3).concat([12]); },
    oblikuj: (w) => (w <= 4 ? rang(0, 4) : rang(5, 9)),
    sculpt: (w) => { const f = Math.min(2, Math.floor((w - 1) / 2)); return rang(5 * f, 5 * f + 4); },
    conjugate: (w) => { const b = ((w - 1) % 3) * 4; return rang(b, b + 3); }
  };
  FS.weekPlan = (p, week) => {
    const n = (p.dani || []).length, f = PLAN[p.id];
    const w0 = Math.max(1, week | 0), fz = p.faze && (p.faze.find((x) => w0 >= x.od && w0 <= x.do) || p.faze[p.faze.length - 1]);
    const idx = (fz ? fz.dani : f ? f(w0) : rang(0, n - 1)).filter((i) => i >= 0 && i < n);
    return idx.map((i) => ({ i, opt: /opcionalno|HIIT/i.test(p.dani[i].naziv) && p.id !== 'hiit' }));
  };

  /* ukupno direktnih serija po mišićnoj grupi u sedmici */
  FS.weekVolume = (p, week) => {
    const vol = {}; FS.MISICI.forEach((m) => { vol[m] = 0; });
    const dd = FS.weekDays(p, week || 1);
    FS.weekPlan(p, week || 1).filter((z) => !z.opt).map((z) => dd[z.i]).forEach((d) => d.vj.forEach((x) => { const m = FS.primMisic(x.id); if (m && vol[m] != null) vol[m] += x.s; }));
    return vol;
  };

  /* trenutna sedmica klijentice u programu (počinje od prvog otvaranja/dodjele) */
  FS.currentWeek = (u, p) => {
    if (!u || !p) return 1;
    u.pstart = u.pstart || {};
    if (!u.pstart[p.id]) { u.pstart[p.id] = FS.today(); try { FS.Store.save(); } catch (e) { /* ignoriši */ } }
    if (FS.weekZaDatum) return FS.weekZaDatum(u, p, FS.today());   /* jedinstveno pravilo: sedmica ide po datumu, i kad trening nije urađen */
    const a = FS.parse(u.pstart[p.id]), b = FS.parse(FS.today());
    const days = Math.max(0, Math.round((b - a) / 86400000));
    return Math.min(parseInt(p.sedmica, 10) || 1, Math.floor(days / 7) + 1);
  };
})();

/*! pipeline-3d-full.js — ชุดครบตาม roadmap ถอด 2D→3D ให้ใกล้ของจริง
 * 1) รายงานความพร้อม DXF/element
 * 2) Topology (from-to, spool, BOM)
 * 3) กฎแกน isometric + elevation
 * 4) Piping class / สเปกโครงการ
 * 5) QA + เทียบ BOM/MTO
 * (แกน minify convert3d ห่อด้วย hook — แก้ source เต็มไม่ได้จากภายนอก)
 */
(function () {
  var STATE = {
    lastReport: null,
    lastTopo: null,
    classTable: null,
    axis: { northAngleDeg: 0, elevUp: true, isoSkew: 30 }
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) { console.info('[pipe3d]', t); return; }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 3200);
  }

  function app() { return window.__app || null; }

  function getRawElements() {
    var a = app();
    try {
      if (a && a.S && a.S.project && Array.isArray(a.S.project.elements))
        return a.S.project.elements;
      if (a && a.S && Array.isArray(a.S.elements)) return a.S.elements;
    } catch (e) {}
    return [];
  }

  function getProjectMeta() {
    var a = app();
    var p = (a && a.S && a.S.project) || {};
    return {
      lineNo: p.lineNo || p.line || p.LINE || '',
      title: p.title || p.name || '',
      drawingNo: p.drawingNo || p.dwg || '',
      rev: p.rev || p.revision || ''
    };
  }

  // ─── 4) Piping class (ตัวอย่างโครงการปิโตรเลียม) ───
  var DEFAULT_CLASSES = {
    '150-CS-N': { rating: 150, material: 'CS', ends: 'BW', sch: '40', flange: 'RF', note: 'Carbon steel general' },
    '300-CS-N': { rating: 300, material: 'CS', ends: 'BW', sch: '40', flange: 'RF' },
    '600-CS-N': { rating: 600, material: 'CS', ends: 'BW', sch: '80', flange: 'RTJ' },
    '150-SS-N': { rating: 150, material: 'SS316', ends: 'BW', sch: '40S', flange: 'RF' },
    '300-SS-N': { rating: 300, material: 'SS316', ends: 'BW', sch: '40S', flange: 'RF' },
    '150-CS-S': { rating: 150, material: 'CS', ends: 'SW', sch: '80', flange: null, note: 'small bore socket' },
    'CL150': { rating: 150, material: 'CS', ends: 'BW', sch: '40', flange: 'RF' },
    'CL300': { rating: 300, material: 'CS', ends: 'BW', sch: '40', flange: 'RF' },
    'CL600': { rating: 600, material: 'CS', ends: 'BW', sch: '80', flange: 'RTJ' }
  };

  function loadClasses() {
    try {
      var s = localStorage.getItem('drawingApp_pipingClasses');
      if (s) STATE.classTable = JSON.parse(s);
    } catch (e) {}
    if (!STATE.classTable) STATE.classTable = Object.assign({}, DEFAULT_CLASSES);
    return STATE.classTable;
  }

  function saveClasses() {
    try {
      localStorage.setItem('drawingApp_pipingClasses', JSON.stringify(STATE.classTable || DEFAULT_CLASSES));
    } catch (e) {}
  }

  function resolveClass(lineNo, explicit) {
    loadClasses();
    if (explicit && STATE.classTable[explicit]) return Object.assign({ id: explicit }, STATE.classTable[explicit]);
    var blob = String(lineNo || '');
    // เดาจาก line no เช่น ...-150-... หรือ class ในข้อความ
    var m = blob.match(/\b(150|300|600|900|1500)\b/);
    if (m) {
      var id = 'CL' + m[1];
      if (STATE.classTable[id]) return Object.assign({ id: id }, STATE.classTable[id]);
    }
    for (var k in STATE.classTable) {
      if (blob.indexOf(k) >= 0) return Object.assign({ id: k }, STATE.classTable[k]);
    }
    return Object.assign({ id: 'CL150', inferred: true }, STATE.classTable['CL150'] || DEFAULT_CLASSES['CL150']);
  }

  // ─── 3) กฎแกน isometric ───
  function setAxis(opts) {
    opts = opts || {};
    if (opts.northAngleDeg != null) STATE.axis.northAngleDeg = +opts.northAngleDeg;
    if (opts.elevUp != null) STATE.axis.elevUp = !!opts.elevUp;
    if (opts.isoSkew != null) STATE.axis.isoSkew = +opts.isoSkew;
    return STATE.axis;
  }

  /** แปลงพิกัดแบบ ISO (drawing x,y + elev) → โลก 3D เมตร */
  function isoToWorld(x, y, elev, scale) {
    scale = scale != null ? scale : 0.001;
    var skew = (STATE.axis.isoSkew || 30) * Math.PI / 180;
    var north = (STATE.axis.northAngleDeg || 0) * Math.PI / 180;
    // แกน ISO มาตรฐาน: ขวา-ล่าง = east-ish, ซ้าย-ล่าง = south-ish (คร่าว)
    var X = (+x || 0) * scale;
    var Y = (+y || 0) * scale;
    var E = (+elev || 0) * scale;
    // หมุนตาม north
    var c = Math.cos(north), s = Math.sin(north);
    var wx = X * c - Y * s;
    var wz = X * s + Y * c;
    var wy = STATE.axis.elevUp ? E : Y;
    if (!STATE.axis.elevUp) wz = E;
    return { x: wx, y: wy, z: -wz, skew: skew };
  }

  // ─── 1) ความพร้อม DXF / element ───
  function readinessReport() {
    var els = getRawElements();
    var meta = getProjectMeta();
    var withPos = 0, withSize = 0, withType = 0, withFromTo = 0, withElev = 0;
    var issues = [];
    els.forEach(function (el, i) {
      var pose = window.IsoPlace3D ? IsoPlace3D.extractPose(el) : null;
      if (pose && pose.ok) withPos++;
      else if (el.x != null || el.cx != null || (el.from && el.to)) withPos++;
      else issues.push({ i: i, miss: 'position' });
      if (el.nps || el.dn || el.size || (el.iso && el.iso.nps)) withSize++;
      else issues.push({ i: i, miss: 'nps' });
      var blob = [el.type, el.kind, el.sym, el.tag].join(' ');
      if (blob.trim()) withType++;
      else issues.push({ i: i, miss: 'type' });
      if (el.from && el.to) withFromTo++;
      if (el.elev != null || el.elevation != null || el.z != null || (el.iso && el.iso.elev != null)) withElev++;
    });
    var n = els.length || 1;
    var score = Math.round(
      (withPos / n) * 35 +
      (withType / n) * 25 +
      (withSize / n) * 20 +
      (withFromTo / n) * 10 +
      (withElev / n) * 10
    );
    if (!els.length) score = 0;
    var cls = resolveClass(meta.lineNo);
    var report = {
      at: new Date().toISOString(),
      meta: meta,
      pipingClass: cls,
      counts: {
        elements: els.length,
        withPosition: withPos,
        withType: withType,
        withNps: withSize,
        withFromTo: withFromTo,
        withElev: withElev
      },
      score: score,
      readyForNetwork: score >= 50 && els.length > 0,
      readyForAccurate3d: score >= 75 && withFromTo > 0,
      issues: issues.slice(0, 40),
      axis: STATE.axis,
      notes: []
    };
    if (!els.length) report.notes.push('ยังไม่มี element — เปิด DXF/ISO แล้วแปลงหรืออ่านแบบก่อน');
    if (withPos < els.length * 0.5) report.notes.push('พิกัดไม่ครบ — Network จะเดาการเชื่อม');
    if (!withFromTo) report.notes.push('ไม่มี from–to — ใช้ nearest/chain');
    if (cls.inferred) report.notes.push('Piping class เดาจาก line — ควรตั้งค่าคลาสโครงการ');
    STATE.lastReport = report;
    return report;
  }

  // ─── 2) Topology ───
  function buildTopology() {
    var els = getRawElements();
    var nodes = [];
    var edges = [];
    var spools = {};
    var bomMap = [];

    els.forEach(function (el, i) {
      var id = null;
      if (window.IsoPlace3D && IsoPlace3D.guessId) {
        // guessId may not be exported - use analyze
      }
      if (window.IsoPlace3D) {
        try {
          var an = IsoPlace3D.analyze();
          if (an.rows && an.rows[i]) id = an.rows[i].id;
        } catch (e) {}
      }
      if (!id) {
        var t = [el.type, el.kind, el.sym, el.tag, el.name].join(' ').toLowerCase();
        if (/elbow|el90/.test(t)) id = 'EL90_LR';
        else if (/tee/.test(t)) id = 'TEE';
        else if (/valve|gate/.test(t)) id = 'GV';
        else if (/flange|flg/.test(t)) id = 'FLG_WN';
        else if (/pipe|line/.test(t)) id = 'PIPE';
        else id = 'PIPE';
      }
      var pose = window.IsoPlace3D ? IsoPlace3D.extractPose(el) : { x: 0, y: 0, z: 0 };
      var nps = el.nps || el.dn || el.size || '4';
      var spool = el.spool || el.SPL || el.iso && el.iso.spool || '';
      var node = {
        i: i,
        id: id,
        nps: String(nps),
        tag: el.tag || el.name || ('E' + i),
        pose: pose,
        spool: String(spool || ''),
        shopField: /field|fw|fj/i.test(String(el.weld || el.joint || '')) ? 'field' : 'shop'
      };
      nodes.push(node);
      if (node.spool) {
        if (!spools[node.spool]) spools[node.spool] = [];
        spools[node.spool].push(i);
      }
      if (el.bom || el.pt || el.item) {
        bomMap.push({ element: i, pt: el.pt || el.item, tag: node.tag, id: id, nps: node.nps });
      }
      if (el.from && el.to) {
        edges.push({
          from: el.from,
          to: el.to,
          nps: node.nps,
          spool: node.spool,
          i: i,
          kind: 'from-to'
        });
      }
    });

    // chain ภายใน spool
    Object.keys(spools).forEach(function (sp) {
      var idxs = spools[sp];
      for (var k = 0; k < idxs.length - 1; k++) {
        var a = nodes[idxs[k]], b = nodes[idxs[k + 1]];
        if (!a || !b) continue;
        edges.push({
          fromIdx: a.i,
          toIdx: b.i,
          nps: a.nps,
          spool: sp,
          kind: 'spool-chain'
        });
      }
    });

    var topo = {
      nodes: nodes,
      edges: edges,
      spools: spools,
      bomMap: bomMap,
      stats: {
        nodes: nodes.length,
        edges: edges.length,
        spools: Object.keys(spools).length,
        bomLinks: bomMap.length
      }
    };
    STATE.lastTopo = topo;
    return topo;
  }

  // ─── 6) QA + เทียบ BOM/MTO ───
  function qaCompareBom() {
    var topo = STATE.lastTopo || buildTopology();
    var report = readinessReport();
    var mtoLines = [];
    try {
      if (window.MTOEngine && MTOEngine.last) mtoLines = MTOEngine.last() || [];
    } catch (e) {}
    // ถ้ามีข้อความ OCR
    var ocrText = '';
    try {
      if (window.OcrSheet && OcrSheet.lastText) ocrText = OcrSheet.lastText() || '';
      if (!ocrText && window.PanoramaReader) ocrText = PanoramaReader.lastText() || '';
    } catch (e2) {}

    var npsCounts = {};
    topo.nodes.forEach(function (n) {
      var k = n.id + '|' + n.nps;
      npsCounts[k] = (npsCounts[k] || 0) + 1;
    });

    var warnings = [];
    if (report.score < 50) warnings.push('คะแนนความพร้อมต่ำ — อย่าใช้โมเดลงานจริง');
    if (!topo.edges.length) warnings.push('ยังไม่มี edge topology');
    if (report.pipingClass && report.pipingClass.inferred) warnings.push('class ยังเป็นค่าอนุมาน');

    return {
      readiness: report,
      topology: topo.stats,
      npsCounts: npsCounts,
      bomMapCount: topo.bomMap.length,
      mtoAvailable: mtoLines.length > 0,
      ocrChars: ocrText.length,
      warnings: warnings,
      pass: report.score >= 50 && warnings.length <= 2
    };
  }

  // ─── รวม pipeline ───
  async function runFullPipeline() {
    loadClasses();
    var report = readinessReport();
    var topo = buildTopology();
    var qa = qaCompareBom();

    // ตั้งค่า IsoNetwork / IsoPlace จาก class
    if (window.IsoNetwork3D && IsoNetwork3D.cfg) {
      IsoNetwork3D.cfg.defaultNps = '4';
    }

    var netResult = null;
    if (report.readyForNetwork || topo.nodes.length) {
      if (window.IsoNetwork3D && IsoNetwork3D.build) {
        try {
          netResult = await IsoNetwork3D.build();
        } catch (e) {
          netResult = { error: String(e.message || e) };
        }
      }
    }

    // HQ mesh เสริม
    try {
      if (window.MeshRealistic) {
        /* network ใช้ MeshRealistic อยู่แล้ว */
      }
    } catch (e3) {}

    var out = {
      readiness: report,
      topology: topo.stats,
      qa: qa,
      network: netResult,
      pipingClass: report.pipingClass,
      axis: STATE.axis
    };
    toast(
      'Pipeline 3D: พร้อม ' + report.score +
      '% · node ' + topo.stats.nodes +
      ' · edge ' + topo.stats.edges +
      (netResult && netResult.ok ? ' · Network วางแล้ว' : '')
    );
    return out;
  }

  function openPanel() {
    var id = 'pipe3dFullPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('pipe3dFullCss')) {
      var css = document.createElement('style');
      css.id = 'pipe3dFullCss';
      css.textContent =
        '#pipe3dFullPanel{display:none;position:fixed;left:12px;top:80px;bottom:40px;width:min(440px,96vw);z-index:20040;' +
        'background:#0f172a;color:#e2e8f0;border-radius:14px;overflow:auto;font-size:12px;box-shadow:0 16px 50px rgba(0,0,0,.45)}' +
        '#pipe3dFullPanel.open{display:block!important}' +
        '#pipe3dFullPanel .hd{position:sticky;top:0;background:#1d4ed8;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}' +
        '#pipe3dFullPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}' +
        '#pipe3dFullPanel .bd{padding:12px;line-height:1.45}' +
        '#pipe3dFullPanel .go{border:0;background:#22c55e;color:#052e16;font-weight:700;border-radius:10px;padding:10px 12px;cursor:pointer;margin:4px 4px 0 0}' +
        '#pipe3dFullPanel .sec{background:#334155;color:#e2e8f0}' +
        '#pipe3dFullPanel input, #pipe3dFullPanel select{padding:6px 8px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;margin:2px}' +
        '#pipe3dFullPanel pre{background:#020617;padding:8px;border-radius:8px;font-size:10px;max-height:280px;overflow:auto}' +
        '#pipe3dFullPanel .bar{height:8px;background:#334155;border-radius:99px;overflow:hidden;margin:6px 0}' +
        '#pipe3dFullPanel .bar>i{display:block;height:100%;background:#22c55e}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>🎯 Pipeline 2D→3D เต็มชุด</b>' +
      '<div style="opacity:.8;font-size:11px">ความพร้อม · Topology · แกน ISO · Class · QA</div></div>' +
      '<button type="button" id="p3Close">ปิด</button></div>' +
      '<div class="bd">' +
      '<button class="go" type="button" id="p3Run">รันทั้งหมด + Network HQ</button>' +
      '<button class="go sec" type="button" id="p3Ready">รายงานความพร้อม</button>' +
      '<button class="go sec" type="button" id="p3Topo">Topology</button>' +
      '<button class="go sec" type="button" id="p3Qa">QA / BOM</button>' +
      '<div style="margin-top:10px"><b>แกน ISO</b><br/>' +
      'North (°) <input type="number" id="p3North" value="0" style="width:70px"/> ' +
      'Skew <input type="number" id="p3Skew" value="30" style="width:70px"/></div>' +
      '<div style="margin-top:8px"><b>Piping class</b><br/>' +
      '<select id="p3Class"></select> ' +
      '<button class="go sec" type="button" id="p3ClassApply">ใช้กับรายงาน</button></div>' +
      '<div class="bar"><i id="p3Bar" style="width:0%"></i></div>' +
      '<div id="p3Score" style="opacity:.9"></div>' +
      '<pre id="p3Out">{}</pre>' +
      '<p style="opacity:.7">หมายเหตุ: แกน convert3d ใน app.js ยัง minify — ชั้นนี้ห่อและเสริมข้อมูล/ network ให้ใกล้ของจริงที่สุดภายใต้ข้อจำกัดนั้น</p>' +
      '</div>';
    document.body.appendChild(d);

    function fillClassSelect() {
      loadClasses();
      var sel = document.getElementById('p3Class');
      sel.innerHTML = Object.keys(STATE.classTable).map(function (k) {
        var c = STATE.classTable[k];
        return '<option value="' + k + '">' + k + ' · ' + (c.material || '') + ' ' + (c.rating || '') + '</option>';
      }).join('');
    }
    fillClassSelect();

    document.getElementById('p3Close').onclick = function () { d.classList.remove('open'); };
    document.getElementById('p3North').onchange = function (e) {
      setAxis({ northAngleDeg: e.target.value });
    };
    document.getElementById('p3Skew').onchange = function (e) {
      setAxis({ isoSkew: e.target.value });
    };
    document.getElementById('p3ClassApply').onclick = function () {
      var id = document.getElementById('p3Class').value;
      var meta = getProjectMeta();
      var r = readinessReport();
      r.pipingClass = Object.assign({ id: id }, STATE.classTable[id]);
      document.getElementById('p3Out').textContent = JSON.stringify(r, null, 2);
      toast('ใช้ class ' + id);
    };

    function showReport(obj, score) {
      document.getElementById('p3Out').textContent = JSON.stringify(obj, null, 2);
      if (score != null) {
        document.getElementById('p3Bar').style.width = Math.min(100, score) + '%';
        document.getElementById('p3Score').textContent = 'คะแนนความพร้อม ~' + score + '%';
      }
    }

    document.getElementById('p3Ready').onclick = function () {
      var r = readinessReport();
      showReport(r, r.score);
      toast('ความพร้อม ' + r.score + '%');
    };
    document.getElementById('p3Topo').onclick = function () {
      var t = buildTopology();
      showReport({ stats: t.stats, spools: Object.keys(t.spools), sample: t.nodes.slice(0, 10) });
      toast('Topology nodes ' + t.stats.nodes);
    };
    document.getElementById('p3Qa').onclick = function () {
      var q = qaCompareBom();
      showReport(q, q.readiness && q.readiness.score);
      toast(q.pass ? 'QA ผ่านเกณฑ์เบื้องต้น' : 'QA มีคำเตือน');
    };
    document.getElementById('p3Run').onclick = function () {
      toast('กำลังรัน pipeline…');
      runFullPipeline().then(function (out) {
        showReport(out, out.readiness && out.readiness.score);
      });
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="pipe3dfull"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'pipe3dfull');
    b.innerHTML = '🎯 Pipeline 3D <span class="ab">FULL</span>';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
  }

  // ห่อ convert3d — รัน readiness หลังแปลง
  function wrapConvert() {
    var a = app();
    if (!a || typeof a.convert3d !== 'function' || a.convert3d.__pipe3dFull) return;
    var orig = a.convert3d.bind(a);
    a.convert3d = function (opts) {
      return Promise.resolve(orig(opts)).then(function (r) {
        setTimeout(function () {
          try {
            var rep = readinessReport();
            console.info('[pipeline-3d] readiness', rep.score, rep.counts);
          } catch (e) {}
        }, 1000);
        return r;
      });
    };
    a.convert3d.__pipe3dFull = true;
  }

  function boot() {
    loadClasses();
    addBtn();
    wrapConvert();
    setTimeout(wrapConvert, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.Pipeline3D = {
    readiness: readinessReport,
    topology: buildTopology,
    qa: qaCompareBom,
    run: runFullPipeline,
    setAxis: setAxis,
    resolveClass: resolveClass,
    classes: function () { return loadClasses(); },
    setClasses: function (t) { STATE.classTable = t; saveClasses(); },
    isoToWorld: isoToWorld,
    open: openPanel,
    state: STATE
  };
})();

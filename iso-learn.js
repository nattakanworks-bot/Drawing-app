/*! iso-learn.js — ระบบเรียนรู้แบบของแอปเอง (on-device)
 * บันทึกความรู้จากแบบ/OCR/ข้อความที่ผู้ใช้ยืนยัน → ใช้ช่วย parse ครั้งถัดไป
 * เก็บใน localStorage (ไม่ส่งขึ้นเซิร์ฟเวอร์)
 */
(function () {
  var STORAGE_KEY = 'drawingApp_isoLearn_v1';
  var MAX_ITEMS = 400;
  var MAX_LINES = 80;

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) { console.info('[iso-learn]', t); return; }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
  }

  function emptyDB() {
    return {
      version: 1,
      updated: null,
      lines: [],          // รูปแบบ line no ที่เจอ
      materials: [],     // วัสดุ
      bom_phrases: [],   // วลี BOM + ชนิดที่ map
      symbols: [],       // สัญลักษณ์/tag
      notes: [],         // บันทึกจากผู้ใช้
      stats: { teach: 0, parse_hits: 0 }
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyDB();
      var db = JSON.parse(raw);
      if (!db || typeof db !== 'object') return emptyDB();
      db.lines = db.lines || [];
      db.materials = db.materials || [];
      db.bom_phrases = db.bom_phrases || [];
      db.symbols = db.symbols || [];
      db.notes = db.notes || [];
      db.stats = db.stats || { teach: 0, parse_hits: 0 };
      return db;
    } catch (e) {
      return emptyDB();
    }
  }

  function save(db) {
    db.updated = new Date().toISOString();
    // จำกัดขนาด
    ['lines', 'materials', 'bom_phrases', 'symbols', 'notes'].forEach(function (k) {
      if (db[k].length > MAX_ITEMS) db[k] = db[k].slice(-MAX_ITEMS);
    });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      toast('หน่วยความจำเต็ม — ล้างความรู้เก่าบางส่วน');
      db.bom_phrases = db.bom_phrases.slice(-150);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e2) {}
    }
    return db;
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function pushUnique(arr, item, keyFn) {
    var k = keyFn ? keyFn(item) : norm(JSON.stringify(item));
    for (var i = 0; i < arr.length; i++) {
      var ek = keyFn ? keyFn(arr[i]) : norm(JSON.stringify(arr[i]));
      if (ek === k) {
        // อัปเดต count
        arr[i].count = (arr[i].count || 1) + 1;
        if (item.kind) arr[i].kind = item.kind;
        if (item.symbol) arr[i].symbol = item.symbol;
        return arr[i];
      }
    }
    item.count = 1;
    item.ts = Date.now();
    arr.push(item);
    return item;
  }

  /** สอนจากข้อความดิบ (OCR / BOM วาง) */
  function teachText(text, meta) {
    meta = meta || {};
    var db = load();
    text = String(text || '');
    if (!text.trim()) return { ok: false, reason: 'empty' };

    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var taught = 0;

    lines.forEach(function (line) {
      // Line number
      if (window.IsoReader && IsoReader.parseLineNo) {
        var ln = IsoReader.parseLineNo(line);
        if (ln && ln.ok) {
          pushUnique(db.lines, { raw: ln.raw, nps: ln.nps, pattern: 'line_no' }, function (x) { return norm(x.raw); });
          taught++;
        }
      }
      // Material keywords
      if (/alloy|carbon\s*steel|ss\s*3\d{2}|a10[56]|a53|25cr|duplex|inconel/i.test(line)) {
        pushUnique(db.materials, { raw: line.slice(0, 120), kind: 'material' }, function (x) { return norm(x.raw); });
        taught++;
      }
      // BOM-like + map ชนิด
      var kind = null, symbol = null;
      if (window.IsoReader && IsoReader.parseBomLine) {
        var p = IsoReader.parseBomLine(line);
        if (p && p.rule) {
          kind = p.map && p.map.kind;
          symbol = p.map && p.map.symbol;
        }
      }
      if (!kind) {
        var t = norm(line);
        if (/elbow|ข้องอ/.test(t)) { kind = 'fitting'; symbol = 'EL90_LR'; }
        else if (/tee|ที/.test(t)) { kind = 'fitting'; symbol = 'TEE'; }
        else if (/gate\s*valve/.test(t)) { kind = 'valve'; symbol = 'GV'; }
        else if (/swing\s*check|check\s*valve/.test(t)) { kind = 'valve'; symbol = 'CK'; }
        else if (/ball\s*valve/.test(t)) { kind = 'valve'; symbol = 'BV'; }
        else if (/hub/.test(t)) { kind = 'fitting'; symbol = 'HUB'; }
        else if (/flange/.test(t)) { kind = 'flange'; symbol = 'FLG_WN'; }
        else if (/gasket/.test(t)) { kind = 'gasket'; symbol = 'GSK'; }
        else if (/pipe\b|ท่อ/.test(t)) { kind = 'pipe'; symbol = 'PIPE'; }
        else if (/spl-?\d|spool/.test(t)) { kind = 'spool'; symbol = 'SPL'; }
      }
      if (kind || /sch|xxs|asme|b16|b36|qty|pt\s*\d/i.test(line)) {
        pushUnique(db.bom_phrases, {
          raw: line.slice(0, 160),
          kind: kind,
          symbol: symbol,
          source: meta.source || 'text'
        }, function (x) { return norm(x.raw); });
        taught++;
      }
      // Spool / tag
      var sm = line.match(/\b(SPL-?\d+|CLI-?\d+|FJ-?\d+)\b/i);
      if (sm) {
        pushUnique(db.symbols, { raw: sm[1].toUpperCase(), kind: 'tag' }, function (x) { return norm(x.raw); });
        taught++;
      }
    });

    if (meta.note) {
      db.notes.push({ text: String(meta.note).slice(0, 300), ts: Date.now() });
      if (db.notes.length > 50) db.notes = db.notes.slice(-50);
    }

    db.stats.teach = (db.stats.teach || 0) + 1;
    save(db);
    toast('เรียนรู้แล้ว +' + taught + ' รายการ');
    return { ok: true, taught: taught, total_phrases: db.bom_phrases.length };
  }

  /** ใช้ความรู้ช่วยเดาชนิดจากข้อความ */
  function suggest(text) {
    var db = load();
    var n = norm(text);
    if (!n) return null;

    // ตรงจากคลังที่เรียน
    var best = null;
    var bestScore = 0;
    db.bom_phrases.forEach(function (p) {
      var pr = norm(p.raw);
      if (!pr) return;
      var score = 0;
      if (n === pr) score = 100;
      else if (n.indexOf(pr) >= 0 || pr.indexOf(n) >= 0) score = 70 + Math.min(20, (p.count || 1));
      else {
        // token overlap
        var ta = n.split(' ');
        var tb = pr.split(' ');
        var hit = 0;
        ta.forEach(function (w) {
          if (w.length > 2 && tb.indexOf(w) >= 0) hit++;
        });
        if (hit >= 2) score = 40 + hit * 5 + Math.min(10, p.count || 0);
      }
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    });

    if (best && bestScore >= 40) {
      db.stats.parse_hits = (db.stats.parse_hits || 0) + 1;
      save(db);
      return {
        source: 'learned',
        confidence: Math.min(99, bestScore),
        kind: best.kind,
        symbol: best.symbol,
        matched: best.raw,
        count: best.count
      };
    }

    // fallback IsoReader
    if (window.IsoReader && IsoReader.parseBomLine) {
      var p = IsoReader.parseBomLine(text);
      if (p && p.rule) {
        return {
          source: 'rules',
          confidence: 75,
          kind: p.map && p.map.kind,
          symbol: p.map && p.map.symbol,
          rule: p.rule,
          size: p.size
        };
      }
    }
    return null;
  }

  /** ดึงข้อความจาก OCR แผ่น / พาโนราม่า แล้วสอนอัตโนมัติ */
  function learnFromOcrBuffers() {
    var chunks = [];
    try {
      if (window.OcrSheet && OcrSheet.lastText) chunks.push(OcrSheet.lastText());
    } catch (e) {}
    try {
      if (window.PanoramaReader && PanoramaReader.lastText) chunks.push(PanoramaReader.lastText());
    } catch (e2) {}
    var text = chunks.filter(Boolean).join('\n');
    if (!text) return { ok: false, reason: 'no_ocr' };
    return teachText(text, { source: 'ocr_auto' });
  }

  function exportJSON() {
    return JSON.stringify(load(), null, 2);
  }

  function importJSON(str) {
    try {
      var data = JSON.parse(str);
      if (!data || typeof data !== 'object') throw new Error('invalid');
      var db = load();
      ['lines', 'materials', 'bom_phrases', 'symbols', 'notes'].forEach(function (k) {
        if (Array.isArray(data[k])) {
          data[k].forEach(function (item) {
            pushUnique(db[k], item, function (x) { return norm(x.raw || x.text || ''); });
          });
        }
      });
      save(db);
      toast('นำเข้าความรู้แล้ว');
      return { ok: true };
    } catch (e) {
      toast('นำเข้าไม่สำเร็จ');
      return { ok: false };
    }
  }

  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
    toast('ล้างความรู้ที่เรียนแล้ว');
  }

  function summary() {
    var db = load();
    return {
      phrases: db.bom_phrases.length,
      lines: db.lines.length,
      materials: db.materials.length,
      symbols: db.symbols.length,
      notes: db.notes.length,
      teach_count: db.stats.teach,
      parse_hits: db.stats.parse_hits,
      updated: db.updated
    };
  }

  // ผสานเข้า IsoReader.parseBomLine แบบ soft
  function patchIsoReader() {
    if (!window.IsoReader || !IsoReader.parseBomLine || IsoReader.parseBomLine.__learned) return;
    var orig = IsoReader.parseBomLine.bind(IsoReader);
    IsoReader.parseBomLine = function (text) {
      var base = orig(text);
      var sug = suggest(text);
      if (sug && sug.source === 'learned' && (!base.rule || sug.confidence >= 80)) {
        base.learned = sug;
        if (!base.rule && sug.symbol) {
          base.rule = 'LEARNED';
          base.map = { kind: sug.kind, symbol: sug.symbol };
        }
      }
      return base;
    };
    IsoReader.parseBomLine.__learned = true;
  }

  function openPanel() {
    var id = 'isoLearnPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('isoLearnCss')) {
      var css = document.createElement('style');
      css.id = 'isoLearnCss';
      css.textContent = [
        '#isoLearnPanel{display:none;position:fixed;right:12px;top:90px;bottom:48px;width:min(420px,96vw);z-index:20036;',
        'background:#fff;border:1px solid #c5d0dc;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);overflow:auto;font-size:12px}',
        '#isoLearnPanel.open{display:block!important}',
        '#isoLearnPanel .hd{position:sticky;top:0;background:#4c1d95;color:#fff;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}',
        '#isoLearnPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}',
        '#isoLearnPanel .bd{padding:10px 12px;line-height:1.45}',
        '#isoLearnPanel textarea{width:100%;min-height:100px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font-size:11px}',
        '#isoLearnPanel button.go{border:0;background:#7c3aed;color:#fff;font-weight:700;border-radius:8px;padding:8px 12px;cursor:pointer;margin:4px 4px 4px 0}',
        '#isoLearnPanel button.sec{background:#e2e8f0;color:#0f172a}',
        '#isoLearnPanel .stat{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}',
        '#isoLearnPanel .stat span{background:#f3e8ff;color:#5b21b6;border-radius:8px;padding:4px 8px;font-weight:600}'
      ].join('');
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><b>🧠 AI เรียนรู้แบบ (ของแอป)</b><button type="button" id="ilClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<p>สอนแอปจากข้อความ BOM / OCR / แบบใหม่ — ความรู้เก็บในเครื่องคุณ ใช้ช่วยอ่านรอบถัดไป</p>' +
      '<div class="stat" id="ilStat"></div>' +
      '<textarea id="ilIn" placeholder="วางข้อความจาก BOM, OCR หรือรายการชิ้นส่วน…\nเช่น\n2 XXS Gate valve BW CL2500\n2 XXS Hub Connector\nSPL-03"></textarea>' +
      '<div style="margin-top:6px">' +
      '<button class="go" type="button" id="ilTeach">สอนจากข้อความนี้</button>' +
      '<button class="go sec" type="button" id="ilFromOcr">เรียนรู้จาก OCR ล่าสุด</button>' +
      '<button class="go sec" type="button" id="ilTest">ทดสอบ parse</button></div>' +
      '<h4>ผลทดสอบ</h4><pre id="ilOut" style="background:#f8fafc;padding:8px;border-radius:8px;font-size:11px">{}</pre>' +
      '<h4>จัดการ</h4>' +
      '<button class="go sec" type="button" id="ilExport">ส่งออก JSON</button>' +
      '<button class="go sec" type="button" id="ilImport">นำเข้า JSON</button>' +
      '<button class="go sec" type="button" id="ilClear">ล้างความรู้</button>' +
      '<textarea id="ilIO" placeholder="วาง JSON เพื่อนำเข้า หรือกดส่งออกแล้วคัดลอก" style="margin-top:8px;min-height:70px"></textarea>' +
      '</div>';
    document.body.appendChild(d);

    function refreshStat() {
      var s = summary();
      document.getElementById('ilStat').innerHTML =
        '<span>วลี ' + s.phrases + '</span>' +
        '<span>Line ' + s.lines + '</span>' +
        '<span>วัสดุ ' + s.materials + '</span>' +
        '<span>แท็ก ' + s.symbols + '</span>' +
        '<span>สอน ' + s.teach_count + ' ครั้ง</span>';
    }
    refreshStat();

    document.getElementById('ilClose').onclick = function () { d.classList.remove('open'); };
    document.getElementById('ilTeach').onclick = function () {
      var t = document.getElementById('ilIn').value;
      var r = teachText(t, { source: 'manual' });
      document.getElementById('ilOut').textContent = JSON.stringify(r, null, 2);
      refreshStat();
    };
    document.getElementById('ilFromOcr').onclick = function () {
      var r = learnFromOcrBuffers();
      document.getElementById('ilOut').textContent = JSON.stringify(r, null, 2);
      refreshStat();
    };
    document.getElementById('ilTest').onclick = function () {
      var t = document.getElementById('ilIn').value.split(/\r?\n/).filter(Boolean)[0] || '';
      document.getElementById('ilOut').textContent = JSON.stringify({
        suggest: suggest(t),
        iso: window.IsoReader ? IsoReader.parseBomLine(t) : null
      }, null, 2);
    };
    document.getElementById('ilExport').onclick = function () {
      document.getElementById('ilIO').value = exportJSON();
      toast('ส่งออกแล้ว — คัดลอกได้');
    };
    document.getElementById('ilImport').onclick = function () {
      importJSON(document.getElementById('ilIO').value);
      refreshStat();
    };
    document.getElementById('ilClear').onclick = function () {
      if (confirm('ล้างความรู้ที่เรียนทั้งหมด?')) {
        clearAll();
        refreshStat();
      }
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="learn"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'learn');
    b.title = 'AI เรียนรู้แบบของแอป';
    b.innerHTML = '🧠 เรียนรู้แบบ <span class="ab">AI+</span>';
    bar.appendChild(b);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    });
  }

  function boot() {
    addBtn();
    patchIsoReader();
    setTimeout(patchIsoReader, 1500);
    // สอนเริ่มต้นจาก sample ใน IsoReader ถ้ามี
    setTimeout(function () {
      try {
        if (window.IsoReader && IsoReader.sample && IsoReader.sample.bom_highlight) {
          var lines = IsoReader.sample.bom_highlight.map(function (b) {
            return (b.desc || '') + (b.size ? ' ' + b.size : '');
          }).join('\n');
          if (lines && summary().phrases < 5) {
            teachText(lines, { source: 'seed_sample' });
          }
        }
      } catch (e) {}
    }, 2000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.IsoLearn = {
    teach: teachText,
    suggest: suggest,
    fromOcr: learnFromOcrBuffers,
    summary: summary,
    export: exportJSON,
    import: importJSON,
    clear: clearAll,
    open: openPanel
  };
})();

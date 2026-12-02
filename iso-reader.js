/*! iso-reader.js — สอนแอปอ่านแบบ Piping Isometric (Thai Oil / EPC)
 * ตัวอย่าง: 3/4"-P107F56 และ 2"-P107119-25301BB-N (Clean Fuel)
 */
(function () {
  var SHEET_LAYOUT = {
    title: 'Piping Isometric Drawing',
    zones: {
      north: 'มุมซ้ายบน — ลูกศร N (North)',
      iso_view: 'กลางซ้าย — รูป isometric ท่อ + มิติ mm + elevation',
      detail_bubbles: 'ซ้าย — วงรี/กรอบ SEE ISO / detail support / spool',
      bom: 'ขวาบน — BILL OF MATERIALS (PT NO, DESCRIPTION, SIZE, ITEM CODE, QTY)',
      cutting_list: 'ขวากลาง — CUTTING LIST (PIECE, SIZE, ITEM CODE, LENGTH)',
      flange_joint: 'ขวา — FLANGE JOINT NO',
      title_block: 'ล่างขวา — LINE NO, WBS, DRAWING NO, PROJECT, MATERIAL',
      weld_summary: 'ล่างกลาง — WELD SUMMARY (WELD-NO, SIZE, TYPE, NDT, LOCATION)',
      revision: 'ล่างซ้าย — REVISION CONTROL / ISSUED FOR CONSTRUCTION',
      legend: 'ล่างซ้าย — LEGEND สัญลักษณ์ข้อต่อ/support',
      redline: 'กลาง — กล่อง RED-LINE MARK-UP / ลายเซ็น approve'
    }
  };

  var LINE_NO_PATTERN =
    /^(\d+\/?\d*(?:\"|in)?)[-–]([A-Z]?\d+[A-Z0-9]*)[-–](\d+[A-Z0-9]*)[-–]?([A-Z])?/i;

  var BOM_RULES = [
    { id: 'PIPE', test: /pipe\s*(pe|be)?\s*asme\s*b36|\bpipe\b|ท่อ/i, map: { kind: 'pipe', std: 'ASME B36.10' } },
    { id: 'TEE', test: /tee\s*(equal|red)?|ที\s*(เท่า|ลด)?/i, map: { kind: 'fitting', symbol: 'TEE', std: 'ASME B16.9' } },
    { id: 'ELBOW90', test: /elbow\s*90|90\s*deg|el\s*90|ข้องอ\s*90/i, map: { kind: 'fitting', symbol: 'EL90_LR', std: 'ASME B16.9' } },
    { id: 'ELBOW45', test: /elbow\s*45|45\s*deg|ข้องอ\s*45/i, map: { kind: 'fitting', symbol: 'EL45', std: 'ASME B16.9' } },
    { id: 'BALL_VALVE', test: /ball\s*valve|วาล์วบอล/i, map: { kind: 'valve', symbol: 'BV' } },
    { id: 'GATE_VALVE', test: /gate\s*valve|วาล์วเกต/i, map: { kind: 'valve', symbol: 'GV' } },
    { id: 'SWING_CHECK', test: /swing\s*check|check\s*valve|วาล์วเช็ค|nrv/i, map: { kind: 'valve', symbol: 'CK' } },
    { id: 'HUB', test: /hub\s*connector|\bhub\b|clamp.*hub|hub.*clamp/i, map: { kind: 'fitting', symbol: 'HUB' } },
    { id: 'GASKET', test: /gasket|spiral\s*wound|ซีล|packing/i, map: { kind: 'gasket', symbol: 'GSK' } },
    { id: 'CLAMP', test: /clamp\s*set|\bclamp\b/i, map: { kind: 'fitting', symbol: 'CLAMP' } },
    { id: 'SUPPORT_CLI', test: /cantilever|cli-?\d/i, map: { kind: 'support', symbol: 'SUP_CANTILEVER' } },
    { id: 'PIPE_SHOE', test: /pipe\s*shoe|guide\s*on\s*pipe\s*shoe|shoe/i, map: { kind: 'support', symbol: 'SUP_SHOE' } },
    { id: 'BASE_PLATE', test: /base\s*plate|anchored\s*base/i, map: { kind: 'support', symbol: 'SUP_BASE' } },
    { id: 'REDUCER', test: /reducer|concentric|eccentric|รีดิวเซอร์/i, map: { kind: 'fitting', symbol: 'RED_CON' } },
    { id: 'FLANGE', test: /flange|wnrf|sor|หน้าแปลน/i, map: { kind: 'flange', symbol: 'FLG_WN' } },
    { id: 'STUD_BOLT', test: /stud\s*bolt|bolt\s*set|น็อต/i, map: { kind: 'bolting', symbol: 'STUD' } }
  ];

  var JOINT_SYMBOLS = {
    shop_joint: { mark: '○ shop', meaning: 'Shop joint — เชื่อมในร้าน', field: false },
    field_joint: { mark: '△ field / FJ', meaning: 'Field joint — เชื่อมหน้างาน', field: true },
    field_weld_bw: { mark: 'BW', meaning: 'Butt weld', type: 'BW' },
    socket_weld: { mark: 'SW', meaning: 'Socket weld', type: 'SW' },
    threaded: { mark: 'THD', meaning: 'เกลียว', type: 'THD' },
    flanged: { mark: 'FLG / FJ', meaning: 'หน้าแปลน', type: 'FLG' },
    spool: { mark: 'SPL-xx', meaning: 'หมายเลข spool ประกอบร้าน', field: false }
  };

  var WELD_COLS = ['WELD-NO', 'SIZE', 'WELD-TYPE', 'NDT', 'LOCATION', 'NPS NO'];

  /** ตัวอย่างที่ 1 — 3/4" alloy */
  var SAMPLE_A = {
    id: 'P107F56',
    owner: 'Thai Oil Public Company Limited',
    project: 'CLEAN FUEL PROJECT',
    site: 'SRIRACHA THAILAND',
    line_no: '3/4"-P107F56-2521208-H',
    drawing_no: 'R1118111-10700-PI-ISO-P107F56',
    material: 'Alloy 25Cr',
    main_size: '3/4"',
    schedule: 'Sch160',
    status: 'ISSUED FOR CONSTRUCTION'
  };

  /** ตัวอย่างที่ 2 — จากแบบที่ส่งล่าสุด 2"-P107119 */
  var SAMPLE_FROM_DRAWING = {
    id: 'P107119',
    owner: 'Thai Oil Public Company Limited',
    project: 'CLEAN FUEL PROJECT',
    site: 'SRIRACHA THAILAND',
    line_no: '2"-P107119-25301BB-N',
    drawing_no: 'R1118111-10700-PI-ISO-P107119',
    wbs_line_id: 'C03BSTB024-P107119-07',
    area_no: '10700',
    sheet_rev: '2407 0C',
    material: 'Carbon / ดู BOM (A106 / A105 ตาม PT)',
    main_size: '2"',
    schedule: 'XXS / ดู BOM',
    piping_class: 'ดู title block',
    status: 'ISSUED FOR CONSTRUCTION',
    notes: [
      'มี RED-LINE MARK-UP (Wood PLC) — ต้องอ่านลายมือ/แก้แบบด้วย',
      'มี HUB TRANSFER ไป CONT.ISO C03BSTB024-P107119-04',
      'Spool: SPL-01 … SPL-04',
      'Orientation: Orient handle SOUTH',
      'มี Gate valve + Swing check + Hub connector + Clamp set'
    ],
    bom_highlight: [
      { pt: 1, desc: '2" XXS Pipe BE ASME B36.10M', size: '2' },
      { pt: 2, desc: '2" XXS Elbow 90 deg BW ASME B16.9 LR', size: '2' },
      { pt: 3, desc: '2" XXS Hub Connector / Hub ASME', size: '2' },
      { pt: 4, desc: '2" XXS Flange WN ASME B16.5 CL2500', size: '2' },
      { pt: 5, desc: '2" Clamp set for hubs', size: '2' },
      { pt: 6, desc: 'Gasket spiral wound', size: '2' },
      { pt: 8, desc: '2" XXS Gate valve BW CL2500', size: '2' },
      { pt: 10, desc: '2" XXS Swing check valve BW CL2500', size: '2' },
      { pt: 11, desc: 'Guide on pipe shoe', size: '2' },
      { pt: 14, desc: 'Stud bolt set', size: '2' }
    ],
    reading_order: [
      '1) อ่าน LINE NO + SIZE จาก title block (มุมขวาล่าง)',
      '2) ดูสถานะ ISSUED FOR CONSTRUCTION + REV',
      '3) อ่าน BOM ทั้งชุด — แยก pipe / elbow / hub / flange / valve / gasket / bolt / support',
      '4) อ่าน CUTTING LIST — ความยาวท่อแต่ละ piece',
      '5) ไล่รูป ISO ตาม spool SPL-01→04 และลูกศร N',
      '6) จับ EL / มิติ mm / orientation (เช่น handle SOUTH)',
      '7) อ่าน WELD SUMMARY — BW + NDT + LOCATION',
      '8) อ่าน RED-LINE MARK-UP และลายเซ็น (ห้ามข้าม)',
      '9) ดู SEE ISO / HUB TRANSFER ถ้าต่อแผ่นอื่น',
      '10) ตรวจ flange joint no. และ field vs shop'
    ]
  };

  function parseBomLine(text) {
    text = String(text || '');
    var hit = null;
    for (var i = 0; i < BOM_RULES.length; i++) {
      if (BOM_RULES[i].test.test(text)) { hit = BOM_RULES[i]; break; }
    }
    var size = null;
    var m = text.match(/(\d+\/\d+|\d+(?:\.\d+)?)\s*["″]?\s*(?:sch\s*(\d+|xxs|xs|std)|xxs|xs)?/i);
    if (m) size = { nps: m[1], sch: m[2] || null };
    if (/xxs/i.test(text) && size && !size.sch) size.sch = 'XXS';
    var el = null;
    var em = text.match(/EL\s*[:=]?\s*([+-]?\d+(?:\.\d+)?)/i);
    if (em) el = parseFloat(em[1]);
    var spool = null;
    var sm = text.match(/SPL-?\s*(\d+)/i);
    if (sm) spool = 'SPL-' + sm[1];
    return {
      raw: text,
      rule: hit ? hit.id : null,
      map: hit ? hit.map : null,
      size: size,
      elevation: el,
      spool: spool
    };
  }

  function parseLineNo(s) {
    s = String(s || '').trim();
    var m = s.match(LINE_NO_PATTERN);
    if (!m) return { raw: s, ok: false };
    return {
      raw: s,
      ok: true,
      nps: m[1],
      fluid_or_line: m[2],
      serial: m[3],
      insulation_or_suffix: m[4] || null
    };
  }

  function guideForThisSheet() {
    return {
      title: 'วิธีอ่านแบบ ISO (Thai Oil / Clean Fuel)',
      steps: SAMPLE_FROM_DRAWING.reading_order,
      key_fields: {
        line_no: SAMPLE_FROM_DRAWING.line_no,
        material: SAMPLE_FROM_DRAWING.material,
        size_sch: SAMPLE_FROM_DRAWING.main_size + ' ' + SAMPLE_FROM_DRAWING.schedule,
        drawing_no: SAMPLE_FROM_DRAWING.drawing_no
      },
      legend_tips: JOINT_SYMBOLS,
      samples: [SAMPLE_A, SAMPLE_FROM_DRAWING],
      bom_tips: 'PT NO อ้างในรูป; ระวัง XXS, CL2500, Hub connector, Red-line',
      weld_tips: 'WELD SUMMARY: BW + NDT + LOCATION',
      support_tips: 'Pipe shoe / guide on shoe; clamp set กับ hub'
    };
  }

  function openPanel() {
    var id = 'isoReaderPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('isoReaderCss')) {
      var css = document.createElement('style');
      css.id = 'isoReaderCss';
      css.textContent = '#isoReaderPanel{display:none;position:fixed;left:12px;top:96px;bottom:48px;width:min(440px,96vw);z-index:20002;background:#fff;border:1px solid #c5d0dc;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);overflow:auto;font-size:12px;color:#1c1917}#isoReaderPanel.open{display:block!important}#isoReaderPanel .hd{position:sticky;top:0;background:#1e3a5f;color:#fff;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;z-index:1}#isoReaderPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}#isoReaderPanel .bd{padding:10px 12px;line-height:1.45}#isoReaderPanel h4{margin:12px 0 4px;color:#1e3a5f}#isoReaderPanel code,#isoReaderPanel pre{background:#f1f5f9;padding:2px 6px;border-radius:6px;font-size:11px}#isoReaderPanel ol{padding-left:18px}#isoReaderPanel table{width:100%;border-collapse:collapse;margin:6px 0}#isoReaderPanel td,#isoReaderPanel th{border:1px solid #e2e8f0;padding:4px 6px;text-align:left}#isoReaderPanel .tag{display:inline-block;background:#dbeafe;color:#1e40af;border-radius:6px;padding:1px 6px;margin:2px;font-size:11px}';
      document.head.appendChild(css);
    }
    var g = guideForThisSheet();
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><h3 style="margin:0;font-size:14px">📐 อ่านแบบ ISO (EPC / Thai Oil)</h3>' +
      '<button type="button" id="isoReaderClose">ปิด</button></div><div class="bd">' +
      '<p><b>แบบล่าสุดที่สอน:</b><br/>' +
      '<span class="tag">' + SAMPLE_FROM_DRAWING.line_no + '</span> ' +
      '<span class="tag">' + SAMPLE_FROM_DRAWING.main_size + '</span> ' +
      '<span class="tag">' + SAMPLE_FROM_DRAWING.sheet_rev + '</span></p>' +
      '<p>Drawing: <code>' + SAMPLE_FROM_DRAWING.drawing_no + '</code><br/>' +
      'WBS: <code>' + SAMPLE_FROM_DRAWING.wbs_line_id + '</code><br/>' +
      'สถานะ: <b>' + SAMPLE_FROM_DRAWING.status + '</b></p>' +
      '<h4>จุดสำคัญบนแบบนี้</h4><ul>' +
      SAMPLE_FROM_DRAWING.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') +
      '</ul>' +
      '<h4>ลำดับการอ่าน</h4><ol>' +
      g.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') +
      '</ol>' +
      '<h4>BOM หลักที่รู้จัก</h4><table><tr><th>PT</th><th>คำอธิบาย</th></tr>' +
      SAMPLE_FROM_DRAWING.bom_highlight.map(function (b) {
        return '<tr><td>' + b.pt + '</td><td>' + b.desc + '</td></tr>';
      }).join('') +
      '</table>' +
      '<h4>ลอง parse ข้อความ</h4>' +
      '<input id="isoParseIn" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box" placeholder="เช่น 2 XXS Gate valve BW CL2500"/>' +
      '<pre id="isoParseOut" style="margin-top:8px;padding:8px;border-radius:8px">{}</pre>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('isoReaderClose').onclick = function () { d.classList.remove('open'); };
    document.getElementById('isoParseIn').oninput = function (e) {
      document.getElementById('isoParseOut').textContent = JSON.stringify(parseBomLine(e.target.value), null, 2);
    };
  }

  function addButton() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="iso"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'iso');
    b.title = 'สอนอ่านแบบ Piping Isometric';
    b.innerHTML = '📐 อ่าน ISO <span class="ab">ISO</span>';
    bar.appendChild(b);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    });
  }

  function boot() {
    window.__ISO_READER = {
      layout: SHEET_LAYOUT,
      sample: SAMPLE_FROM_DRAWING,
      sampleA: SAMPLE_A,
      parseBomLine: parseBomLine,
      parseLineNo: parseLineNo,
      guide: guideForThisSheet,
      joints: JOINT_SYMBOLS,
      weldCols: WELD_COLS
    };
    addButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.IsoReader = {
    open: openPanel,
    parseBomLine: parseBomLine,
    parseLineNo: parseLineNo,
    guide: guideForThisSheet,
    sample: SAMPLE_FROM_DRAWING
  };
})();

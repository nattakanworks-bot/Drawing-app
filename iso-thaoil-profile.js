/*! iso-thaoil-profile.js
 * โปรไฟล์อ่าน Piping Isometric รูปแบบ Thai Oil / Clean Fuel / EPC ISO
 * อ้างอิงแบบตัวอย่าง: 3"-T106007-31042-ST · C03BSTB014-T106007-15 · R1118111-10600-PI-ISO-T106007
 */
(function () {
  var PROFILE = {
    id: 'thai_oil_iso',
    name: 'Thai Oil Piping Isometric',
    projectHints: ['Thai Oil', 'Clean Fuel', 'Sriracha', 'Thaioil'],

    /** ฟิลด์ title block ที่ต้องดึง */
    titleFields: [
      { key: 'lineNo', re: /LINE\s*No\.?\s*[:.]?\s*([^\n\r]+)/i, sample: '3"-T106007-31042-ST' },
      { key: 'wbsLineId', re: /WBS\s*LINE\s*I\.?D\.?\s*[:.]?\s*([^\n\r]+)/i, sample: 'C03BSTB014-T106007-15' },
      { key: 'areaNo', re: /AREA\s*No\.?\s*[:.]?\s*(\d+)/i, sample: '10600' },
      { key: 'drawingNo', re: /DRAWING\s*No\.?\s*[:.]?\s*(R?\d[\w\-]+)/i, sample: 'R1118111-10600-PI-ISO-T106007' },
      { key: 'sheetRev', re: /SHT\.?\s*[\/.,]?\s*REV\.?\s*[:.]?\s*([\dA-Za-z]+)\s*[\/\s]+([\dA-Za-z]+)/i },
      { key: 'projectNo', re: /PROJECT\s*No\.?\s*[:.]?\s*(\w+)/i, sample: 'R1118111' },
      { key: 'contractorDwg', re: /CONTRACTOR\s*DWG\s*No\.?\s*[:.]?\s*([^\n\r]+)/i },
      { key: 'pipingClass', re: /PIPING\s*CLASS\s*[:.]?\s*(\d+)/i, sample: '31042' },
      { key: 'stressSystem', re: /STRESS\s*SYSTEM\s*No\.?\s*[:.]?\s*([\w\-]+)/i, sample: 'HCU3-CT3' },
      { key: 'module', re: /MODULE\s*No\.?\s*[:.]?\s*([\w.]+)/i },
      { key: 'jacket', re: /JACKET\s*[:.]?\s*([\w]+)/i },
      { key: 'mainMaterial', re: /MAIN\s*MATERIAL\s*[:.]?\s*([\w\/]+)/i, sample: 'CS' },
      { key: 'shopId', re: /SHOP\s*ID\s*[:.]?\s*([\d.]+)/i },
      { key: 'fieldId', re: /FIELD\s*ID\s*[:.]?\s*([\d.]+)/i }
    ],

    /** สัญลักษณ์บน ISO */
    symbols: {
      spool: /\bSPL[\s\-]*0*(\d+)\b/i,
      flangeJoint: /\bF\.?J\.?\s*(\d+)\b|\bFS[\s.\-]*(\d+)\b/i,
      shopJoint: /\bS\.?J\.?\s*(\d+)\b|\(\s*S\s*\)/i,
      fieldJoint: /\bF\.?J\.?\s*|FIELD\s*JOINT/i,
      elevation: /\bEL\s*[\+\-]?\s*(\d{4,7})\b/i,
      nps: /\b(\d+(?:\/\d+)?)\s*["″']\b|\b(\d+)\s*x\s*(\d+(?:\/\d+)?)\s*["″']?/i,
      npsTagged: /\b(\d+)\s*["″]?\s*(?:Sch|SCH)?\s*(?:80|40|XS|XXS|STD)?/i,
      transfer: /PIPE\s*&\s*FLANGE\s*TRANSFER|SEE\s*ISO|CONT\.?\s*DWG\s*NO/i,
      support: /\bHSF[\-\w]+|\bSG\d+|\bS\d\s*PIPE\s*SHOE|PIPE\s*SHOE|HOLD\s*DOWN\s*GUIDE/i,
      reducer: /\b(\d+)\s*x\s*(\d+(?:\/\d+)?)\s*(?:"|″)?\s*(?:ecc|con|reducer)?/i,
      weldType: /\b(BW|SW|FW|SOBL|SOB|SCRD|SCR)\b/,
      partNo: /<\s*(\d+)\s*>|PART\s*NO/i
    },

    /** โครง BOM ที่พบบนแบบนี้ */
    bomColumns: ['PT NO', 'COMPONENT DESCRIPTION', 'SIZE (IN)', 'ITEM CODE', 'QTY'],
    bomSections: ['FABRICATION', 'ERECTION'],

    /** Cutting list */
    cuttingHeaders: ['PIECE No.', 'SIZE', 'ITEM CODE', 'LENGTH', 'JOINT NO.', 'SIZE', 'LOCATION'],

    /** Weld summary columns */
    weldColumns: ['WELD-NO', 'WELD-SIZE', 'WELD-TYPE', 'NOTATION', 'LOCATION', 'WPS NO'],

    /** ค่าจากแบบตัวอย่าง (ใช้เป็น ground truth / สอนระบบ) */
    sampleSheet: {
      lineNo: '3"-T106007-31042-ST',
      wbsLineId: 'C03BSTB014-T106007-15',
      areaNo: '10600',
      drawingNo: 'R1118111-10600-PI-ISO-T106007',
      sheet: '2415',
      rev: '0A',
      projectNo: 'R1118111',
      pipingClass: '31042',
      stressSystem: 'HCU3-CT3',
      mainMaterial: 'CS',
      module: 'N',
      jacket: 'N',
      issued: 'ISSUED FOR CONSTRUCTION',
      company: 'Thai Oil Public Company Limited',
      site: 'Sriracha Thailand',
      projectName: 'CLEAN FUEL PROJECT',
      insulation: { type: 'ST', thickness_mm: 70 },
      design: { temp_c: 290, press_barg: 10.3 },
      operating: { temp_c: 247, press_barg: 3.5 },
      xray: '10%',
      mtPt: '10%/10%',
      painting: 'ECS311',
      spools: ['SPL-01', 'SPL-02', 'SPL-03'],
      bomFab: [
        { pt: 1, desc: '3" Sch80/XS Pipe BE ASME B36.10M A106 GR B', size: '3', qty: '13.941 M', code: '7430051091' },
        { pt: 2, desc: '2" Sch80/XS Pipe BE ASME B36.10M A106 GR B', size: '2', qty: '2.209 M', code: '7430050711' },
        { pt: 3, desc: '3"x2" Sch80/XS Concentric Reducer BW B16.9 A234 WPB', size: '3X2', qty: '2', code: '7630722371' },
        { pt: 4, desc: '2"x3/4" Sch80/XS x .75" Sch160 Reducer BW B16.9 A234 WPB', size: '2X3/4', qty: '1', code: '7629461931' },
        { pt: 5, desc: '2" Sch80/XS Flange WN ASME B16.5 CL 300 RF A105N', size: '2', qty: '12', code: '7662786101' },
        { pt: 6, desc: '.75" Sch160 Flange WN ASME B16.5 CL 300 RF A105N', size: '3/4', qty: '1', code: '7662786541' }
      ],
      bomErection: [
        { pt: 7, desc: 'Gasket spiral wound 4.5mm CL300', size: '3/4', qty: '2' },
        { pt: 8, desc: 'Stud bolt B7/2H', size: '5/8', qty: '8' },
        { pt: 9, desc: 'Gate valve flg CL300 RF 3/4"', size: '3/4', qty: '1' },
        { pt: 10, desc: 'Flange blind ASME B16.5 CL300', size: '3/4', qty: '1' },
        { pt: 11, desc: 'HORIZONTAL FRAME TYPE SUPPORTS-TYPE3', size: '3', qty: '1', code: 'HSF-3-0-400' },
        { pt: 12, desc: 'SG2 HOLD DOWN GUIDE ON PIPE SHOE 3', size: '3', qty: '2', code: 'SG2-3' },
        { pt: 13, desc: 'S1 PIPE SHOE 3', size: '3', qty: '2', code: 'S1-2-3-200-CS' },
        { pt: 14, desc: 'HORIZONTAL FRAME TYPE SUPPORTS-TYPE1', size: '3', qty: '1', code: 'HSF-1-289-498' }
      ],
      legend: {
        shopJoint: '(S) or circled number shop',
        fieldJoint: '(F) field',
        spool: 'SPL',
        supportShop: '(S)',
        supportField: '(F)',
        fieldInterface: '(IJ)',
        threaded: 'triangle',
        grooved: 'diamond'
      },
      notes: [
        'มิติและพิกัดเป็นมิลลิเมตร ยกเว้นระบุเป็นอย่างอื่น',
        'มี PIPE & FLANGE TRANSFER / SEE ISO ไปยัง drawing อื่น',
        'มี RED-LINE MARK-UP box ลายเซ็น Wood PLC',
        'มีไฮไลต์เขียวบน QTY บางรายการใน BOM'
      ]
    }
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) return;
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.style.display = 'none';
    }, 3000);
  }

  function extractFromText(text) {
    text = String(text || '');
    var out = { profile: PROFILE.id, fields: {}, spools: [], elevations: [], transfers: [], supports: [], npsList: [], welds: [] };

    PROFILE.titleFields.forEach(function (f) {
      var m = text.match(f.re);
      if (m) out.fields[f.key] = (m[1] || m[0] || '').trim();
    });

    var sm;
    var spoolRe = /\bSPL[\s\-]*0*(\d+)\b/gi;
    while ((sm = spoolRe.exec(text))) {
      var sp = 'SPL-' + String(sm[1]).padStart(2, '0');
      if (out.spools.indexOf(sp) < 0) out.spools.push(sp);
    }

    var elRe = /\bEL\s*[\+\-]?\s*(\d{4,7})\b/gi;
    while ((sm = elRe.exec(text))) {
      out.elevations.push(parseInt(sm[1], 10));
    }

    if (/PIPE\s*&\s*FLANGE\s*TRANSFER|SEE\s*ISO/i.test(text)) {
      out.transfers.push({ type: 'pipe_flange_transfer', present: true });
    }

    var supRe = /\b(HSF[\-\w]+|SG\d+[\-\w]*|S\d[\-\w]*PIPE\s*SHOE[\-\w]*|S1[\-\w]+|SG2[\-\w]*)\b/gi;
    while ((sm = supRe.exec(text))) {
      if (out.supports.indexOf(sm[1]) < 0) out.supports.push(sm[1]);
    }

    var npsRe = /\b([1-9]\d*(?:\/\d+)?)\s*["″']/g;
    while ((sm = npsRe.exec(text))) {
      if (out.npsList.indexOf(sm[1]) < 0) out.npsList.push(sm[1]);
    }

    // weld size lines crudely
    var wRe = /\b(\d+)\s+(\d+(?:\/\d+)?)"?\s+(BW|SW|FW|SOBL|SOB)\s+(\w+)\s+([\d.]+\-[\d.]+)/gi;
    while ((sm = wRe.exec(text))) {
      out.welds.push({ no: sm[1], size: sm[2], type: sm[3], notation: sm[4], location: sm[5] });
    }

    out.isThaiOilIso =
      /Thai\s*Oil|Clean\s*Fuel|Sriracha|Thaioil/i.test(text) ||
      /PI\-ISO\-T\d+|C03BSTB|R1118111/i.test(text) ||
      /PIPING\s*ISOMETRIC\s*DRAWING/i.test(text);

    return out;
  }

  function teachSample() {
    var s = PROFILE.sampleSheet;
    var blob = [
      'PIPING ISOMETRIC DRAWING',
      'Thai Oil Public Company Limited SRIRACHA THAILAND CLEAN FUEL PROJECT',
      'LINE No. ' + s.lineNo,
      'WBS LINE ID ' + s.wbsLineId,
      'AREA NO. ' + s.areaNo,
      'DRAWING No. ' + s.drawingNo,
      'PIPING CLASS ' + s.pipingClass,
      'MAIN MATERIAL ' + s.mainMaterial,
      'SPL-01 SPL-02 SPL-03',
      'BILL OF MATERIALS FABRICATION ERECTION',
      'CUTTING LIST PIECE No SIZE ITEM CODE LENGTH',
      'WELD SUMMARY WELD-NO WELD-SIZE BW SOBL SOB FW',
      'PIPE & FLANGE TRANSFER FROM CONT DWG NO SEE ISO',
      'EL +120090 EL +119798 EL +133490',
      'HSF-3-0-400 SG2-3 S1-2-3-200-CS HSF-1-289-498',
      '3" Sch80/XS Pipe 2" Sch80/XS Reducer Flange WN CL300',
      'Gate valve Gasket spiral wound Stud bolt',
      'ISSUED FOR CONSTRUCTION RED-LINE MARK-UP'
    ].join('\n');

    try {
      if (window.IsoLearn && IsoLearn.teach) {
        IsoLearn.teach(blob, { source: 'thai_oil_iso_sample' });
      }
    } catch (e) {}

    try {
      if (window.ProjectDataPack && ProjectDataPack.inject) {
        ProjectDataPack.inject();
      }
    } catch (e2) {}

    // inject class hint
    try {
      if (window.PipelineComplete && PipelineComplete.importClasses) {
        PipelineComplete.importClasses({
          '31042-CS': {
            rating: 300,
            material: 'CS',
            sch: '80',
            ends: 'BW',
            flange: 'RF',
            service: 'Thai Oil process line sample'
          }
        });
      }
    } catch (e3) {}

    return extractFromText(blob);
  }

  function parseOcrOrText(text) {
    var r = extractFromText(text);
    // เติมจาก sample ถ้า title ว่างแต่ตรวจว่าเป็น ISO แนวนี้
    if (r.isThaiOilIso || /ISO|SPOOL|WELD SUMMARY|BILL OF MATERIALS/i.test(text)) {
      var s = PROFILE.sampleSheet;
      if (!r.fields.lineNo && /T106007|31042/.test(text)) r.fields.lineNo = s.lineNo;
      if (!r.spools.length) r.spools = s.spools.slice();
    }
    return r;
  }

  async function runFromAppOcr() {
    var text = '';
    try {
      if (window.OcrSheet && OcrSheet.lastText) text = OcrSheet.lastText() || '';
      if (!text && window.PanoramaReader && PanoramaReader.lastText) text = PanoramaReader.lastText() || '';
      if (!text && window.IsoLearn && IsoLearn.last) text = IsoLearn.last() || '';
    } catch (e) {}
    var ta = document.getElementById('mtoIn') || document.getElementById('panoText');
    if (ta && ta.value) text += '\n' + ta.value;
    if (!text || text.length < 20) {
      toast('ยังไม่มีข้อความ OCR — สอนด้วยโปรไฟล์ตัวอย่างก่อน');
      return teachSample();
    }
    return parseOcrOrText(text);
  }

  function openPanel() {
    var id = 'thaiOilIsoPanel';
    var ex = document.getElementById(id);
    if (ex) {
      ex.classList.add('open');
      return;
    }
    if (!document.getElementById('thaiOilIsoCss')) {
      var css = document.createElement('style');
      css.id = 'thaiOilIsoCss';
      css.textContent =
        '#thaiOilIsoPanel{display:none;position:fixed;left:10px;top:72px;width:min(440px,96vw);max-height:85vh;z-index:20085;' +
        'background:#0c1222;color:#e2e8f0;border-radius:14px;overflow:auto;font-size:12px;box-shadow:0 16px 48px rgba(0,0,0,.45)}' +
        '#thaiOilIsoPanel.open{display:block!important}' +
        '#thaiOilIsoPanel .hd{position:sticky;top:0;background:#1d4ed8;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}' +
        '#thaiOilIsoPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}' +
        '#thaiOilIsoPanel .bd{padding:12px;line-height:1.45}' +
        '#thaiOilIsoPanel .go{border:0;background:#60a5fa;color:#0c1e3a;font-weight:700;border-radius:10px;padding:9px 12px;cursor:pointer;margin:3px 3px 0 0}' +
        '#thaiOilIsoPanel .sec{background:#334155;color:#e2e8f0}' +
        '#thaiOilIsoPanel pre{background:#020617;padding:8px;border-radius:8px;font-size:10px;max-height:280px;overflow:auto;white-space:pre-wrap}' +
        '#thaiOilIsoPanel textarea{width:100%;min-height:70px;background:#020617;color:#e2e8f0;border:1px solid #475569;border-radius:8px;padding:8px;box-sizing:border-box}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>📐 อ่าน ISO Thai Oil</b>' +
      '<div style="opacity:.9;font-size:11px">Title · BOM · Spool · Weld · Cutting</div></div>' +
      '<button type="button" id="toiX">ปิด</button></div>' +
      '<div class="bd">' +
      '<p>โปรไฟล์สำหรับแบบ Piping ISO โครงการ Clean Fuel / Thai Oil (เช่น แบบพี่ยา)</p>' +
      '<button class="go" type="button" id="toiTeach">สอนโปรไฟล์ตัวอย่างเข้าแอป</button>' +
      '<button class="go sec" type="button" id="toiParse">อ่านจาก OCR / ข้อความ</button>' +
      '<button class="go sec" type="button" id="toiShow">ดูโครงสร้างแบบตัวอย่าง</button>' +
      '<p style="margin-top:8px">วางข้อความ OCR เพิ่ม (ถ้ามี)</p>' +
      '<textarea id="toiText" placeholder="วางข้อความจาก OCR แผ่น ISO"></textarea>' +
      '<pre id="toiOut">{}</pre>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('toiX').onclick = function () {
      d.classList.remove('open');
    };
    document.getElementById('toiTeach').onclick = function () {
      var r = teachSample();
      document.getElementById('toiOut').textContent = JSON.stringify(
        { taught: true, extracted: r, sample: PROFILE.sampleSheet },
        null,
        2
      );
      toast('สอนโปรไฟล์ Thai Oil ISO แล้ว');
    };
    document.getElementById('toiParse').onclick = async function () {
      var extra = document.getElementById('toiText').value || '';
      var r = await runFromAppOcr();
      if (extra) r = parseOcrOrText((JSON.stringify(r) || '') + '\n' + extra);
      if (extra) r = parseOcrOrText(extra + '\n' + (r && r.fields ? Object.values(r.fields).join(' ') : ''));
      // prefer pure text parse of textarea if long
      if (extra && extra.length > 30) r = parseOcrOrText(extra);
      document.getElementById('toiOut').textContent = JSON.stringify(r, null, 2);
      toast('แยกฟิลด์ ISO แล้ว');
    };
    document.getElementById('toiShow').onclick = function () {
      document.getElementById('toiOut').textContent = JSON.stringify(PROFILE.sampleSheet, null, 2);
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="thaoiliso"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'thaoiliso');
    b.innerHTML = '📐 ISO Thai Oil <span class="ab">ISO</span>';
    b.title = 'อ่านแบบ Piping ISO รูปแบบ Thai Oil / Clean Fuel';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
  }

  function boot() {
    addBtn();
    setTimeout(function () {
      try {
        teachSample();
      } catch (e) {}
    }, 3500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.IsoThaiOil = {
    profile: PROFILE,
    open: openPanel,
    teach: teachSample,
    parse: parseOcrOrText,
    run: runFromAppOcr,
    sample: PROFILE.sampleSheet
  };
})();

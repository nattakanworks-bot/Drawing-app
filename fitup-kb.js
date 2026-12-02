/*! fitup-kb.js — ความรู้ Fitting / Fit-up / แบบจำลอง 2D·3D
 * รวบรวมแนวทางสาธารณะจากมาตรฐาน ASME และแนวปฏิบัติงานท่อ + เครื่องมือที่เข้าถึงได้
 * ไม่ใช่ข้อความลิขสิทธิ์เต็มของ ASME — ใช้เป็นความรู้ในแอปเพื่อช่วยอ่านแบบและโมเดล
 */
(function () {
  var KB = {
    version: '2026-12-02',
    scope: 'piping fittings, field/shop fit-up, 2D ISO symbols, 3D parametric meshes',

    standards: [
      {
        id: 'ASME_B16_9',
        name: 'ASME B16.9',
        th: 'ฟิตติ้งเชื่อมชนโรงงาน (wrought BW)',
        covers: 'Elbow, tee, cross, reducer, cap, stub end, return — NPS ½–48',
        dim: 'center-to-end / overall length ตามตาราง; rating ตาม schedule ท่อที่จับคู่',
        note: 'ใช้กับงาน process / oil&gas ทั่วไปเมื่อเป็น BW'
      },
      {
        id: 'ASME_B16_11',
        name: 'ASME B16.11',
        th: 'ฟิตติ้งตีบ SW / Threaded',
        covers: 'Socket-weld & threaded — โดยปฏิบัติมักถึง ~NPS 4; Class 2000–9000',
        dim: 'A = center-to-bottom of socket; B = socket bore; ช่องว่าง SW ~1.6 mm ก่อนเชื่อม',
        note: 'งาน small-bore, instrument; SW ต้องมี expansion gap'
      },
      {
        id: 'ASME_B16_5',
        name: 'ASME B16.5',
        th: 'หน้าแปลน pipe flanges',
        covers: 'WN, SO, SW, Blind, Lap… Class 150–2500',
        note: 'คู่กับ gasket + bolting'
      },
      {
        id: 'ASME_B16_25',
        name: 'ASME B16.25',
        th: 'เตรียมปลายเชื่อม (bevel)',
        covers: 'มุม bevel, root face สำหรับ BW',
        note: 'ใช้คู่ B16.9 / ท่อ B36.10'
      },
      {
        id: 'ASME_B31_3',
        name: 'ASME B31.3',
        th: 'Process Piping — งานประกอบ/เชื่อม',
        covers: 'Fit-up, alignment, WPS, NDE, fabrication tolerances',
        note: 'Hi-Lo ภายในตาม WPS + engineering design (ไม่มีตัวเลขตายตัวในโค้ด)'
      },
      {
        id: 'ASME_B31_1',
        name: 'ASME B31.1',
        th: 'Power Piping',
        covers: 'แนวทาง hi-lo ภายในมักอ้าง ≤ 1/16 in (~1.5–1.6 mm) ในหลายแนวปฏิบัติ',
        note: 'ต่างจาก B31.3 ที่ชี้ไปที่ WPS'
      },
      {
        id: 'MSS_SP97',
        name: 'MSS SP-97',
        th: 'Branch outlet (olets)',
        covers: 'Weldolet, Sockolet, Threadolet…'
      },
      {
        id: 'ASME_B36_10',
        name: 'ASME B36.10 / B36.19',
        th: 'ขนาดท่อ OD / schedule',
        covers: 'OD คงที่ต่อ NPS; หนาตาม Sch'
      }
    ],

    /** แนวทาง tolerance มิติ B16.9 (สรุปสาธารณะ mm) — งานจริงอ้างตารางฉบับเต็ม */
    b16_9_tol_mm: {
      od_bevel: {
        '0.5-2.5': { plus: 1.6, minus: 0.8 },
        '3-4': { plus: 1.6, minus: 1.6 },
        '5-8': { plus: 2.4, minus: 1.6 },
        '10-18': { plus: 4.0, minus: 3.2 },
        '20-24': { plus: 6.4, minus: 4.8 }
      },
      center_to_end_elbow_tee: {
        '0.5-8': 2,
        '10-24': 2,
        note: '± mm โดยประมาณสำหรับ LR/SR/tee ช่วงทั่วไป'
      },
      wall: 'ความหนาไม่ต่ำกว่า 87.5% ของค่า nominal เว้นแต่สเปกโครงการกำหนด',
      off_angle_off_plane: 'มีค่า off-angle / off-plane ตาม NPS — ใช้ตอน QC ชิ้น fitting'
    },

    /** Fit-up ภาคสนาม / ร้าน */
    fitup: {
      definitions: {
        fitup: 'การจัดแนว/ช่องว่าง/หมุนชิ้นงานให้พร้อมเชื่อมหรือประกอบ',
        hi_lo: 'ความต่างระดับภายใน (internal misalignment) ที่รอยต่อ BW',
        root_gap: 'ช่องว่างรากสำหรับ BW ตาม WPS',
        land_root_face: 'หน้า root ตาม end prep',
        field_fit: 'เผื่อความยาว spool หน้างาน (cutting allowance) แล้วตัดจริงที่ไซต์'
      },
      checklist: [
        'ตรวจ NPS / Sch / material ตรงสเปกและ ISO',
        'ตรวจ end prep (bevel angle, root face) ตาม B16.25 + WPS',
        'จัด centerline — ห้ามดึงท่อจนเกิด strain เกิน (B31.3)',
        'วัด Hi-Lo ภายในด้วยเกจ — เทียบ WPS / โครงการ',
        'BW: root gap ตาม WPS; SW: เผื่อ gap ~1.6 mm จากก้นซ็อกเก็ต',
        'หมุน (clock) เพื่อลด hi-lo ก่อนตัด/เชื่อม',
        'หน้าแปลน: รูน็อต, facing, gasket, bolt-up sequence',
        'บันทึก shop vs field joint ตามสัญลักษณ์บน ISO',
        'Field fit-up: มักเผื่อปลายตรง 100–150 mm แล้วตัดที่ไซต์'
      ],
      hi_lo_guidance: {
        b31_3: 'ไม่มีเพดานตัวเลขตายตัวในโค้ด — ใช้ตาม WPS + engineering design',
        b31_1_practice: 'หลายแนวปฏิบัติอ้าง internal offset ≤ ~1.6 mm (1/16")',
        common_shop: '≤ NPS 24 บางสเปกใช้ 1.6 mm; ใหญ่กว่าอาจ 3.2 mm ถ้า WPS อนุญาต',
        correction: ['หมุนชิ้นงาน', 'line-up clamp', 'counterbore / taper ภายในไม่ให้หนาต่ำกว่า min wall', 'build-up แล้ว blend ตามอนุมัติ']
      },
      socket_weld: {
        gap_mm: 1.6,
        note: 'ดึงท่อออกจากก้นซ็อกเก็ตก่อนเชื่อม เพื่อไม่ให้ expansion ดันรอยเชื่อม',
        fillet: 'ขนาดขา fillet ตามโค้ด/WPS (มักสัมพันธ์ความหนาท่อ)'
      }
    },

    /** ชนิด fitting หลัก + บทบาทใน 2D/3D */
    families: [
      { id: 'EL90_LR', th: 'ข้องอ 90° LR', mesh: 'torus_arc', ports: 2, iso2d: 'elbow symbol / SKEY ELBW' },
      { id: 'EL90_SR', th: 'ข้องอ 90° SR', mesh: 'torus_arc', ports: 2, iso2d: 'short-radius elbow' },
      { id: 'EL45', th: 'ข้องอ 45°', mesh: 'torus_arc', ports: 2, iso2d: '45 elbow' },
      { id: 'TEE', th: 'ที เท่า', mesh: 'tee', ports: 3, iso2d: 'tee / TEBW' },
      { id: 'TEE_RED', th: 'ที ลด', mesh: 'tee', ports: 3, iso2d: 'reducing tee' },
      { id: 'RED_CON', th: 'รีดิวเซอร์ศูนย์', mesh: 'cone_frustum', ports: 2, iso2d: 'REDC' },
      { id: 'RED_ECC', th: 'รีดิวเซอร์นอกศูนย์', mesh: 'cone_frustum_offset', ports: 2, iso2d: 'FOB/FOT' },
      { id: 'CAP', th: 'ฝาปิด', mesh: 'cap', ports: 1, iso2d: 'CAPW' },
      { id: 'FLG_WN', th: 'หน้าแปลน WN', mesh: 'flange', ports: 2, iso2d: 'FLRF / flange' },
      { id: 'WOL', th: 'เวลด์โอเล็ต', mesh: 'olet', ports: 2, iso2d: 'branch outlet' },
      { id: 'GV', th: 'เกตวาล์ว', mesh: 'valve_gate', ports: 2, iso2d: 'VAGL/VAVW' },
      { id: 'CK', th: 'เช็ควาล์ว', mesh: 'valve_check', ports: 2, iso2d: 'VACK' },
      { id: 'HUB', th: 'ฮับคอนเนคเตอร์', mesh: 'hub', ports: 2, iso2d: 'hub + clamp' }
    ],

    /** แนวทางโมเดล 2D */
    model_2d: {
      iso_symbols: 'สัญลักษณ์ isometric ตาม SKEY (Intergraph ASCII / AVEVA IDF)',
      skey_examples: {
        ELBW: 'Elbow BW', TEBW: 'Tee BW', REDC: 'Reducer concentric',
        VAVW: 'Valve', VACK: 'Check valve', CAPW: 'Cap', FLRF: 'Flange RF'
      },
      layers: ['pipe centerline', 'dimension', 'annotation', 'BOM ref', 'weld symbol', 'support'],
      reading: 'อ่านจาก LINE NO → BOM → cutting list → iso path → weld summary → redline'
    },

    /** แนวทางโมเดล 3D */
    model_3d: {
      approaches: [
        {
          name: 'Parametric mesh (เบราว์เซอร์)',
          tools: ['Three.js', 'mesh-builder ในแอปนี้'],
          how: 'สร้าง geometry จาก NPS + ชนิด (cylinder / torus / cone) ใช้ตาราง A,C,OD'
        },
        {
          name: 'BIM / IFC piping',
          tools: ['IfcOpenShell', 'Bonsai (Blender)'],
          how: 'IfcPipeSegment / IfcPipeFitting + ports; แปลง GLB/OBJ ได้'
        },
        {
          name: 'Plant CAD (เชิงพาณิชย์ — อ้างอิง)',
          tools: ['AVEVA E3D/PDMS', 'Intergraph Smart 3D', 'AutoCAD Plant 3D', 'CADWorx'],
          how: 'catalog component + specs; สร้าง ISO อัตโนมัติ'
        },
        {
          name: 'Open ISO symbols',
          tools: ['OpenIso (SKEY editor)'],
          how: 'แก้สัญลักษณ์ 2D isometric สำหรับระบบสร้าง ISO'
        }
      ],
      mesh_params_needed: ['nps', 'od_mm', 'schedule', 'A_or_C_mm', 'angle_deg', 'end_type BW|SW|THD|FLG'],
      export_targets: ['GLB', 'OBJ', 'IFC (ผ่านเครื่องมือภายนอก)', 'glTF']
    },

    /** เครื่องมือที่เข้าถึงได้ / อ้างอิง */
    tools_accessible: [
      { name: 'แอปนี้ (Drawing-app)', access: 'web PWA', role: 'อ่าน ISO, OCR, MTO, mesh 3D เบื้องต้น, เรียนรู้แบบ' },
      { name: 'Three.js', access: 'open source', role: 'เรนเดอร์ mesh 3D ในเบราว์เซอร์' },
      { name: 'IfcOpenShell', access: 'open source LGPL', url: 'https://ifcopenshell.org/', role: 'อ่าน/เขียน IFC, แปลง geometry' },
      { name: 'Bonsai (Blender)', access: 'open source', role: 'author IFC รวมระบบท่อใน Blender' },
      { name: 'OpenIso', access: 'open source', url: 'https://github.com/rompik/OpenIso', role: 'แก้ SKEY สัญลักษณ์ isometric' },
      { name: 'Tesseract.js', access: 'open source', role: 'OCR บนเว็บ eng+tha' }
    ],

    workflow_iso_to_3d: [
      '1) ได้ vector/DXF หรือ OCR ข้อความจากแผ่น ISO',
      '2) แยก LINE NO, BOM, cutting list, spool',
      '3) map แต่ละ PT → ชนิด fitting + NPS + ends',
      '4) สร้าง topology (node = fitting/valve, edge = pipe run)',
      '5) ใส่ขนาดจากตาราง B16.9 / flange class',
      '6) สร้าง mesh 3D + วางตามพิกัด/ทิศ',
      '7) ตรวจ fit-up rules (hi-lo, gap) เป็นชั้น QA — ไม่แทน WPS',
      '8) ส่งออก GLB/MTO + รายงานความมั่นใจ'
    ]
  };

  function search(q) {
    q = String(q || '').toLowerCase();
    if (!q) return KB;
    var hits = [];
    KB.standards.forEach(function (s) {
      if ((s.name + s.th + s.covers).toLowerCase().indexOf(q) >= 0) hits.push({ type: 'standard', item: s });
    });
    KB.families.forEach(function (f) {
      if ((f.id + f.th + f.iso2d).toLowerCase().indexOf(q) >= 0) hits.push({ type: 'family', item: f });
    });
    KB.tools_accessible.forEach(function (t) {
      if ((t.name + t.role).toLowerCase().indexOf(q) >= 0) hits.push({ type: 'tool', item: t });
    });
    if (/fit-?up|hi-?lo|gap|align/.test(q)) hits.push({ type: 'fitup', item: KB.fitup });
    if (/3d|mesh|ifc|glb/.test(q)) hits.push({ type: 'model_3d', item: KB.model_3d });
    if (/2d|skey|iso symbol/.test(q)) hits.push({ type: 'model_2d', item: KB.model_2d });
    return hits.length ? hits : KB;
  }

  function openPanel() {
    var id = 'fitupKbPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('fitupKbCss')) {
      var css = document.createElement('style');
      css.id = 'fitupKbCss';
      css.textContent = '#fitupKbPanel{display:none;position:fixed;left:12px;top:88px;bottom:48px;width:min(460px,96vw);z-index:20037;background:#fff;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.3);overflow:auto;font-size:12px}#fitupKbPanel.open{display:block!important}#fitupKbPanel .hd{position:sticky;top:0;background:#0f766e;color:#fff;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}#fitupKbPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}#fitupKbPanel .bd{padding:10px 12px;line-height:1.45}#fitupKbPanel h4{margin:12px 0 4px;color:#0f766e}#fitupKbPanel input{width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;margin-bottom:8px}#fitupKbPanel .tag{display:inline-block;background:#ccfbf1;color:#115e59;border-radius:6px;padding:2px 6px;margin:2px;font-size:11px}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><b>🔧 Fitting + Fit-up + 2D/3D KB</b><button type="button" id="fuClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<input id="fuQ" placeholder="ค้นหา: fit-up, B16.9, hi-lo, IFC, elbow…"/>' +
      '<div id="fuBody"></div></div>';
    document.body.appendChild(d);
    document.getElementById('fuClose').onclick = function () { d.classList.remove('open'); };

    function render(q) {
      var html = '';
      if (!q) {
        html += '<p>คลังความรู้มาตรฐาน + fit-up + แนวทางโมเดล 2D/3D และเครื่องมือที่เข้าถึงได้</p>';
        html += '<h4>มาตรฐาน</h4>';
        KB.standards.forEach(function (s) {
          html += '<p><span class="tag">' + s.name + '</span> ' + s.th + '<br/><span style="opacity:.8">' + s.covers + '</span></p>';
        });
        html += '<h4>Checklist Fit-up</h4><ol>';
        KB.fitup.checklist.forEach(function (c) { html += '<li>' + c + '</li>'; });
        html += '</ol><h4>เครื่องมือที่เข้าถึงได้</h4><ul>';
        KB.tools_accessible.forEach(function (t) {
          html += '<li><b>' + t.name + '</b> — ' + t.role + (t.url ? ' <a href="' + t.url + '" target="_blank" rel="noopener">ลิงก์</a>' : '') + '</li>';
        });
        html += '</ul><h4>Workflow ISO → 3D</h4><ol>';
        KB.workflow_iso_to_3d.forEach(function (s) { html += '<li>' + s + '</li>'; });
        html += '</ol>';
        html += '<h4>Socket-weld gap</h4><p>~' + KB.fitup.socket_weld.gap_mm + ' mm — ' + KB.fitup.socket_weld.note + '</p>';
        html += '<h4>Hi-Lo</h4><p>B31.3: ' + KB.fitup.hi_lo_guidance.b31_3 + '</p>';
      } else {
        var hits = search(q);
        if (hits === KB) {
          html = '<p>ไม่พบ — ลอง fit-up, elbow, IFC, B16.9</p>';
        } else if (Array.isArray(hits)) {
          hits.forEach(function (h) {
            html += '<h4>' + h.type + '</h4><pre style="background:#f8fafc;padding:8px;border-radius:8px;font-size:10px;overflow:auto">' +
              JSON.stringify(h.item, null, 2) + '</pre>';
          });
        }
      }
      document.getElementById('fuBody').innerHTML = html;
    }
    render('');
    document.getElementById('fuQ').oninput = function (e) { render(e.target.value); };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="fitup"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'fitup');
    b.innerHTML = '🔧 Fit-up KB <span class="ab">FU</span>';
    bar.appendChild(b);
    b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); openPanel(); };
  }

  function boot() {
    addBtn();
    // seed เข้า IsoLearn ถ้ามี
    setTimeout(function () {
      try {
        if (window.IsoLearn && IsoLearn.teach) {
          var seed = KB.families.map(function (f) {
            return f.id + ' ' + f.th + ' ' + (f.iso2d || '');
          }).join('\n');
          seed += '\nASME B16.9 butt weld elbow tee reducer\nASME B16.11 socket weld gap 1.6mm\nfit-up hi-lo B31.3';
          if (IsoLearn.summary && IsoLearn.summary().phrases < 8) {
            IsoLearn.teach(seed, { source: 'fitup_kb_seed' });
          }
        }
      } catch (e) {}
    }, 2500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.FitupKB = {
    data: KB,
    search: search,
    open: openPanel,
    fitup: KB.fitup,
    standards: KB.standards,
    model3d: KB.model_3d,
    model2d: KB.model_2d,
    tools: KB.tools_accessible
  };
})();

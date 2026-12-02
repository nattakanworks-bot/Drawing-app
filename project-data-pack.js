/*! project-data-pack.js — ข้อมูลที่แนะนำทั้งหมดใส่ในแอป
 * Piping class · Cutting ตัวอย่าง · End prep · Support · Insulation · ISO samples
 */
(function () {
  var PACK = {
    version: '2026-12-02',
    title: 'Petroleum piping knowledge + project data pack',

    /** Piping classes งาน process / oil & gas (ตัวอย่างใช้งานจริง) */
    pipingClasses: {
      'CL150-CS-N': { rating: 150, material: 'CS', grade: 'A106-B / A234-WPB', sch: '40', ends: 'BW', flange: 'RF', gasket: 'Spiral_SS316_Graphite', bolt: 'B7/2H', service: 'non-corrosive hydrocarbon' },
      'CL300-CS-N': { rating: 300, material: 'CS', grade: 'A106-B', sch: '40', ends: 'BW', flange: 'RF', gasket: 'Spiral_SS316_Graphite', bolt: 'B7/2H', service: 'higher pressure HC' },
      'CL600-CS-N': { rating: 600, material: 'CS', grade: 'A106-B', sch: '80', ends: 'BW', flange: 'RTJ', gasket: 'Ring_Oval_SoftIron', bolt: 'B7/2H', service: 'HP' },
      'CL150-SS-N': { rating: 150, material: 'SS316/316L', grade: 'A312-TP316L', sch: '40S', ends: 'BW', flange: 'RF', gasket: 'Spiral_SS316_PTFE', bolt: 'B8/B8M', service: 'corrosive / utility' },
      'CL300-SS-N': { rating: 300, material: 'SS316/316L', grade: 'A312-TP316L', sch: '40S', ends: 'BW', flange: 'RF', gasket: 'Spiral_SS316_PTFE', bolt: 'B8M', service: 'corrosive pressure' },
      'CL150-CS-S': { rating: 150, material: 'CS', grade: 'A105', sch: '80', ends: 'SW', flange: null, gap_mm: 1.6, service: 'small bore ≤2"' },
      'CL300-CS-S': { rating: 300, material: 'CS', grade: 'A105', sch: '80', ends: 'SW', flange: null, gap_mm: 1.6, service: 'small bore pressure' },
      'CL150-CS-LT': { rating: 150, material: 'CS-LT', grade: 'A333-6 / A420-WPL6', sch: '40', ends: 'BW', flange: 'RF', service: 'low temperature' },
      'CL150-CS-GALV': { rating: 150, material: 'CS-Galv', sch: '40', ends: 'THD', flange: null, service: 'utility water / air (check project)' },
      'CL150-SDU': { rating: 150, material: 'CS', sch: '40', ends: 'BW', flange: 'RF', insulation: 'heat', service: 'steam / condensate typical' },
      'CL300-FG': { rating: 300, material: 'CS', sch: '40', ends: 'BW', flange: 'RF', service: 'fuel gas' },
      'CL150-IA': { rating: 150, material: 'CS/SS', sch: '40', ends: 'BW/SW', flange: 'RF', service: 'instrument air' }
    },

    /** แมปจากข้อความใน LINE NO → class */
    lineHints: [
      { re: 'P\d+.*H|H-?SERVICE|HC', classId: 'CL150-CS-N' },
      { re: 'FG|FUEL.?GAS', classId: 'CL300-FG' },
      { re: 'ST|STEAM|COND', classId: 'CL150-SDU' },
      { re: 'IA|AIR', classId: 'CL150-IA' },
      { re: 'SS|316|304', classId: 'CL150-SS-N' },
      { re: '150', classId: 'CL150-CS-N' },
      { re: '300', classId: 'CL300-CS-N' },
      { re: '600', classId: 'CL600-CS-N' }
    ],

    /** End preparation (BW) — ความรู้ใช้งาน */
    endPrep: {
      BW: {
        std: 'ASME B16.25',
        bevel_angle_deg: 37.5,
        root_face_mm: '1.6 typical (per WPS)',
        root_gap_mm: 'per WPS',
        note: 'ใช้กับ B16.9 fittings + pipe'
      },
      SW: {
        std: 'ASME B16.11 + B31.3',
        gap_mm: 1.6,
        note: 'ถอยจากก้นซ็อกเก็ตก่อนเชื่อม'
      },
      THD: {
        std: 'ASME B1.20.1 NPT',
        note: 'จำกัดขนาดในงาน HC ตามสเปก'
      },
      FLG: {
        facing: ['RF', 'RTJ', 'FF'],
        std: 'ASME B16.5'
      }
    },

    /** Support ประเภทงานท่อ */
    supports: {
      SHOE: { th: 'Pipe shoe', mesh: 'support', note: 'เลื่อนตามแนว' },
      GUIDE: { th: 'Guide', mesh: 'support', note: 'จำกัดด้านข้าง' },
      ANCHOR: { th: 'Anchor', mesh: 'support', note: 'ยึดแน่น' },
      SPRING: { th: 'Spring hanger', mesh: 'support', note: 'โหลดสปริง' },
      ROD: { th: 'Rod hanger', mesh: 'support' },
      DUMMY: { th: 'Dummy leg', mesh: 'support' },
      TRUNNION: { th: 'Trunnion', mesh: 'support' },
      CLI: { th: 'Clamp', mesh: 'support' }
    },

    /** Insulation / cladding คร่าว */
    insulation: {
      heat: { density: 'mineral wool / calcium silicate', cladding: 'Al/SS', colorHint: 0xfef3c7 },
      cold: { density: 'cellular glass / polyurethane', cladding: 'Al', vaporBarrier: true, colorHint: 0xbfdbfe },
      acoustic: { note: 'ตามสเปก noise', colorHint: 0xe9d5ff },
      none: { colorHint: null }
    },

    /** ตัวอย่าง Cutting List (รูปแบบที่เจอบน ISO) */
    sampleCuttingList: [
      { spool: 'SPL-01', nps: '2', length_mm: 1250, material: 'A106-B', sch: '40', ends: 'BW' },
      { spool: 'SPL-01', nps: '2', length_mm: 840, material: 'A106-B', sch: '40', ends: 'BW' },
      { spool: 'SPL-02', nps: '2', length_mm: 2100, material: 'A106-B', sch: '40', ends: 'BW' },
      { spool: 'SPL-03', nps: '0.75', length_mm: 450, material: 'A106-B', sch: '80', ends: 'SW' },
      { spool: 'SPL-04', nps: '2', length_mm: 980, material: 'A106-B', sch: '40', ends: 'BW' }
    ],

    /** ตัวอย่าง BOM ชิ้นส่วน ISO */
    sampleBom: [
      { pt: '1', qty: 2, desc: 'PIPE 2" SCH40 A106-B', nps: '2', id: 'PIPE' },
      { pt: '2', qty: 4, desc: 'ELBOW 90 LR 2" SCH40 BW', nps: '2', id: 'EL90_LR' },
      { pt: '3', qty: 1, desc: 'TEE 2" SCH40 BW', nps: '2', id: 'TEE' },
      { pt: '4', qty: 2, desc: 'FLANGE WN RF 150 2"', nps: '2', id: 'FLG_WN' },
      { pt: '5', qty: 1, desc: 'GATE VALVE 2" 150 RF', nps: '2', id: 'GV' },
      { pt: '6', qty: 1, desc: 'SWING CHECK 2" 150', nps: '2', id: 'CK' },
      { pt: '7', qty: 1, desc: 'REDUCER 2"x1.5" CON BW', nps: '2', id: 'RED_CON' },
      { pt: '8', qty: 2, desc: 'GASKET SPIRAL 150 2"', nps: '2', id: 'GSK' },
      { pt: '9', qty: 16, desc: 'STUD BOLT B7 5/8"', nps: '2', id: 'BOLT' }
    ],

    /** ตัวอย่าง topology demo (พิกัดเมตร) */
    sampleNetwork: {
      nodes: [
        { id: 'FLG_WN', nps: '2', tag: 'F1', x: 0, y: 0, z: 0 },
        { id: 'GV', nps: '2', tag: 'V1', x: 0.35, y: 0, z: 0 },
        { id: 'EL90_LR', nps: '2', tag: 'E1', x: 0.9, y: 0, z: 0 },
        { id: 'TEE', nps: '2', tag: 'T1', x: 0.9, y: 0, z: -0.55 },
        { id: 'CK', nps: '2', tag: 'C1', x: 1.4, y: 0, z: -0.55 },
        { id: 'FLG_WN', nps: '2', tag: 'F2', x: 1.85, y: 0, z: -0.55 },
        { id: 'EL90_LR', nps: '2', tag: 'E2', x: 0.9, y: 0.4, z: -0.55 },
        { id: 'CAP', nps: '2', tag: 'CP1', x: 0.9, y: 0.85, z: -0.55 }
      ],
      pipeLen_m: [0.35, 0.55, 0.55, 0.5, 0.45, 0.4, 0.45]
    },

    /** ข้อความ cutting ตัวอย่างสำหรับ parser */
    sampleCuttingText:
      'CUTTING LIST\n' +
      'SPL-01  PIPE 2" SCH40  1250 mm\n' +
      'SPL-01  PIPE 2" SCH40  840 mm\n' +
      'SPL-02  PIPE 2" SCH40  2100 mm\n' +
      'SPL-03  PIPE 3/4" SCH80  450 mm\n' +
      'SPL-04  PIPE 2" SCH40  980 mm\n',

    /** แกน ISO ความรู้ */
    isoAxes: {
      skew_deg: 30,
      elevUnit: 'mm or m per drawing',
      north: 'อ่านจากลูกศร N บนกรอบแบบ',
      note: 'ความยาวตามแกนท่อไม่ใช่ความยาวฉายบนกระดาษเสมอไป'
    },

    /** Fit-up สรุป */
    fitup: {
      hi_lo: 'B31.3 ตาม WPS',
      sw_gap_mm: 1.6,
      field_allowance_mm: '100-150 typical one end'
    }
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) return;
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
  }

  function injectClasses() {
    if (window.PipelineComplete && PipelineComplete.importClasses) {
      try {
        PipelineComplete.importClasses(PACK.pipingClasses);
      } catch (e) {}
    }
    if (window.Pipeline3D && Pipeline3D.setClasses) {
      try {
        var cur = Pipeline3D.classes() || {};
        Object.keys(PACK.pipingClasses).forEach(function (k) {
          cur[k] = PACK.pipingClasses[k];
        });
        Pipeline3D.setClasses(cur);
      } catch (e2) {}
    }
    try {
      localStorage.setItem('drawingApp_pipingClasses_v2', JSON.stringify(PACK.pipingClasses));
    } catch (e3) {}
  }

  function injectCutting() {
    if (window.PipelineComplete && PipelineComplete.parseCutting) {
      PipelineComplete.parseCutting(PACK.sampleCuttingText);
    }
  }

  function injectIsoLearn() {
    if (!window.IsoLearn || !IsoLearn.teach) return;
    var text = [];
    PACK.sampleBom.forEach(function (b) {
      text.push(b.desc + ' ' + b.id + ' ' + b.nps);
    });
    Object.keys(PACK.supports).forEach(function (k) {
      text.push(k + ' ' + PACK.supports[k].th);
    });
    text.push('ASME B16.25 bevel BW');
    text.push('socket weld gap 1.6 mm');
    text.push(PACK.sampleCuttingText);
    try {
      IsoLearn.teach(text.join('\n'), { source: 'project_data_pack' });
    } catch (e) {}
  }

  /** สร้าง network ตัวอย่างด้วยข้อมูลแพ็ก */
  async function buildSample3d() {
    if (!window.THREE) {
      await new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'https://unpkg.com/three@0.160.0/build/three.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    var THREE = window.THREE;
    var a = window.__app;
    var v3 = a && a.V3;
    if (!v3 || !(v3.group || v3.scene)) {
      if (a && a.convert3d) {
        try { await Promise.resolve(a.convert3d({})); } catch (e) {}
        await new Promise(function (r) { setTimeout(r, 700); });
        v3 = a.V3;
      }
    }
    if (!v3 || !(v3.group || v3.scene)) {
      toast('เปิดฉาก 3D ก่อน (แปลง 2D→3D)');
      return null;
    }
    var parent = v3.group || v3.scene;
    var old = parent.getObjectByName('ProjectDataSample');
    if (old) parent.remove(old);
    var root = new THREE.Group();
    root.name = 'ProjectDataSample';

    var nodes = PACK.sampleNetwork.nodes;
    nodes.forEach(function (n, i) {
      var recipe = { type: 'cylinder' };
      if (/EL90/.test(n.id)) recipe = { type: 'torus_arc', angle_deg: 90 };
      else if (/TEE/.test(n.id)) recipe = { type: 'tee' };
      else if (/FLG/.test(n.id)) recipe = { type: 'annulus_disc' };
      else if (/GV|GATE/.test(n.id)) recipe = { type: 'valve', body: 'body_gate', handwheel: true };
      else if (/CK/.test(n.id)) recipe = { type: 'valve', body: 'body_check' };
      else if (/CAP/.test(n.id)) recipe = { type: 'cap' };

      var p = { nps: n.nps, category: 'fitting' };
      var obj;
      if (window.MeshRealistic && MeshRealistic.build) {
        obj = MeshRealistic.build(THREE, recipe, p);
      } else {
        obj = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 0.2, 16),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
        );
      }
      if (!obj) return;
      obj.position.set(n.x, n.y, n.z);
      obj.userData.symbolId = n.id;
      obj.userData.tag = n.tag;
      root.add(obj);

      if (i < nodes.length - 1) {
        var aN = n;
        var bN = nodes[i + 1];
        // ไม่ได้เชื่อมทุกคู่ตามลำดับ — เชื่อมตาม sample pipe
      }
    });

    // ท่อตามลำดับ node ที่ออกแบบไว้
    function pipeBetween(a, b, nps) {
      var from = { x: a.x, y: a.y, z: a.z };
      var to = { x: b.x, y: b.y, z: b.z };
      if (window.IsoNetwork3D && false) {}
      var p = { nps: nps || '2', category: 'pipe', len_m: 0.5 };
      var obj;
      if (window.MeshRealistic && MeshRealistic.build) {
        obj = MeshRealistic.build(THREE, { type: 'cylinder' }, p);
      } else {
        obj = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.5, 16),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5 })
        );
        obj.rotation.z = Math.PI / 2;
      }
      var dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.1;
      obj.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      if (window.THREE) {
        var dir = new THREE.Vector3(dx / len, dy / len, dz / len);
        obj.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        obj.scale.x = len / 0.55;
      }
      root.add(obj);
    }

    // connections designed for sample
    pipeBetween(nodes[0], nodes[1], '2');
    pipeBetween(nodes[1], nodes[2], '2');
    pipeBetween(nodes[2], nodes[3], '2');
    pipeBetween(nodes[3], nodes[4], '2');
    pipeBetween(nodes[4], nodes[5], '2');
    pipeBetween(nodes[3], nodes[6], '2');
    pipeBetween(nodes[6], nodes[7], '2');

    parent.add(root);
    try {
      if (a.V3fn && a.V3fn.fit) a.V3fn.fit();
    } catch (e) {}
    toast('โหลดตัวอย่าง 3D จากแพ็กข้อมูลแล้ว (' + nodes.length + ' จุด)');
    return root;
  }

  function openPanel() {
    var id = 'dataPackPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }
    if (!document.getElementById('dataPackCss')) {
      var css = document.createElement('style');
      css.id = 'dataPackCss';
      css.textContent = '#dataPackPanel{display:none;position:fixed;left:10px;top:78px;width:min(420px,96vw);max-height:80vh;z-index:20055;background:#111827;color:#e5e7eb;border-radius:14px;overflow:auto;font-size:12px;box-shadow:0 16px 50px rgba(0,0,0,.45)}#dataPackPanel.open{display:block!important}#dataPackPanel .hd{position:sticky;top:0;background:#b45309;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}#dataPackPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}#dataPackPanel .bd{padding:12px;line-height:1.45}#dataPackPanel .go{border:0;background:#fbbf24;color:#78350f;font-weight:700;border-radius:10px;padding:9px 12px;cursor:pointer;margin:3px 3px 0 0}#dataPackPanel .sec{background:#374151;color:#e5e7eb}#dataPackPanel pre{background:#0b1220;padding:8px;border-radius:8px;font-size:10px;max-height:240px;overflow:auto}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>📦 แพ็กข้อมูลโครงการ</b><div style="opacity:.85;font-size:11px">Class · Cutting · BOM · Sample 3D</div></div>' +
      '<button type="button" id="dpX">ปิด</button></div>' +
      '<div class="bd">' +
      '<button class="go" type="button" id="dpInj">ฉีดข้อมูลทั้งหมดเข้าแอป</button>' +
      '<button class="go sec" type="button" id="dpSample">สร้างตัวอย่าง Network 3D</button>' +
      '<button class="go sec" type="button" id="dpShow">ดู class / BOM</button>' +
      '<pre id="dpOut">กดฉีดข้อมูลเพื่อใส่ class, cutting, สอน IsoLearn</pre>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('dpX').onclick = function () { d.classList.remove('open'); };
    document.getElementById('dpInj').onclick = function () {
      injectClasses();
      injectCutting();
      injectIsoLearn();
      document.getElementById('dpOut').textContent = JSON.stringify({
        classes: Object.keys(PACK.pipingClasses).length,
        cutting: PACK.sampleCuttingList.length,
        bom: PACK.sampleBom.length,
        supports: Object.keys(PACK.supports).length,
        endPrep: Object.keys(PACK.endPrep),
        injected: true
      }, null, 2);
      toast('ฉีดแพ็กข้อมูลเข้าแอปแล้ว');
    };
    document.getElementById('dpSample').onclick = function () {
      buildSample3d();
    };
    document.getElementById('dpShow').onclick = function () {
      document.getElementById('dpOut').textContent = JSON.stringify({
        pipingClasses: PACK.pipingClasses,
        sampleBom: PACK.sampleBom,
        sampleCuttingList: PACK.sampleCuttingList,
        endPrep: PACK.endPrep,
        supports: PACK.supports
      }, null, 2);
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="datapack"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'datapack');
    b.innerHTML = '📦 ข้อมูลโครงการ <span class="ab">DATA</span>';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
  }

  function boot() {
    addBtn();
    // auto inject เบา ๆ
    setTimeout(function () {
      injectClasses();
      injectIsoLearn();
    }, 3000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.ProjectDataPack = {
    data: PACK,
    inject: function () { injectClasses(); injectCutting(); injectIsoLearn(); },
    buildSample3d: buildSample3d,
    open: openPanel
  };
})();

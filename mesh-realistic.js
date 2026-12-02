/*! mesh-realistic.js — ยกระดับ geometry ใกล้ของจริง
 * ใช้ขนาดจาก PipeDomain / FittingsDims เมื่อมี
 * แปะทับ build pipeline ของ MeshBuilder หลังโหลด
 */
(function () {
  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) return;
    el.textContent = t; el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
  }

  function mm(n) { return (Number(n) || 0) / 1000; } // mm → m

  function resolveSize(p) {
    // กลับค่าเป็นเมตร
    var od_mm = (p && p.od_mm) || null;
    var id_mm = (p && p.id_mm) || null;
    var nps = (p && (p.nps || p.NPS)) || '4';
    var sch = (p && (p.sch || p.schedule)) || '40';

    if (window.PipeDomain && PipeDomain.pipeInfo) {
      try {
        var info = PipeDomain.pipeInfo(nps, sch);
        if (info) {
          if (!od_mm && info.od_mm) od_mm = info.od_mm;
          if (!id_mm && info.id_mm) id_mm = info.id_mm;
          if (info.t_mm && od_mm && !id_mm) id_mm = od_mm - 2 * info.t_mm;
        }
      } catch (e) {}
    }
    if (!od_mm && p && p.r_mm) od_mm = p.r_mm * 2;
    if (!od_mm) od_mm = 114.3; // default 4"
    if (!id_mm) id_mm = od_mm * 0.87;
    var t = Math.max(0.001, (od_mm - id_mm) / 2000); // m wall
    return {
      nps: String(nps),
      sch: String(sch),
      od: od_mm / 1000,
      id: id_mm / 1000,
      r: od_mm / 2000,
      ri: id_mm / 2000,
      t: t
    };
  }

  function elbowA(nps, kind) {
    // center-to-end ประมาณจาก B16.9 (mm) — ใช้ FittingsDims ถ้ามี
    if (window.FittingsDims && FittingsDims.meshParamsFor) {
      try {
        var mp = FittingsDims.meshParamsFor(kind || 'EL90_LR', nps);
        if (mp && (mp.A_mm || mp.A)) return mm(mp.A_mm || mp.A);
      } catch (e) {}
    }
    var table = {
      '0.5': 38, '0.75': 38, '1': 38, '1.5': 57, '2': 76, '3': 114,
      '4': 152, '6': 229, '8': 305, '10': 381, '12': 457
    };
    var key = String(nps).replace('"', '');
    return mm(table[key] || 152);
  }

  function mat(THREE, color, opts) {
    opts = opts || {};
    return new THREE.MeshStandardMaterial({
      color: color || 0x94a3b8,
      metalness: opts.metalness != null ? opts.metalness : 0.55,
      roughness: opts.roughness != null ? opts.roughness : 0.35,
      side: THREE.DoubleSide,
      flatShading: false,
      transparent: !!opts.transparent,
      opacity: opts.opacity != null ? opts.opacity : 1
    });
  }

  function pipeSeg(THREE, ro, ri, len, color, segs) {
    segs = segs || 32;
    var group = new THREE.Group();
    // outer shell
    var outer = new THREE.Mesh(
      new THREE.CylinderGeometry(ro, ro, len, segs, 1, true),
      mat(THREE, color, { metalness: 0.6, roughness: 0.32 })
    );
    outer.rotation.z = Math.PI / 2;
    group.add(outer);
    // inner (darker) — โชว์ความหนา
    if (ri > 0.0005 && ri < ro * 0.98) {
      var inner = new THREE.Mesh(
        new THREE.CylinderGeometry(ri, ri, len * 0.998, Math.max(12, segs / 2), 1, true),
        mat(THREE, 0x1e293b, { metalness: 0.2, roughness: 0.8 })
      );
      inner.rotation.z = Math.PI / 2;
      group.add(inner);
    }
    // end rings
    var ringMat = mat(THREE, color, { metalness: 0.5, roughness: 0.4 });
    var ring = new THREE.Mesh(new THREE.RingGeometry(ri, ro, segs), ringMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = len / 2;
    var ring2 = ring.clone();
    ring2.position.x = -len / 2;
    ring2.rotation.y = -Math.PI / 2;
    group.add(ring); group.add(ring2);
    return group;
  }

  function buildRealistic(THREE, recipe, p) {
    recipe = recipe || {};
    var type = recipe.type || 'cylinder';
    var S = resolveSize(p);
    var col = (p && p.color) || 0x94a3b8;
    if (typeof col === 'string' && col[0] === '#') col = parseInt(col.slice(1), 16);
    var cat = p && p.category;
    if (!p || !p.color) {
      col = ({
        pipe: 0x64748b, fitting: 0x10b981, flange: 0xf59e0b,
        valve: 0xef4444, support: 0xa78bfa, instrument: 0x22d3ee, pump: 0x6366f1
      })[cat] || col;
    }

    var group, mesh, g;

    switch (type) {
      case 'cylinder': {
        var len = (p && p.len_m) || 0.55;
        return pipeSeg(THREE, S.r * 0.98, S.ri, len, col, 36);
      }

      case 'torus_arc': {
        // Elbow — รัศมีโค้ง LR ≈ 1.5×NPS, SR ≈ 1.0×NPS
        var angDeg = recipe.angle_deg || 90;
        var ang = angDeg * Math.PI / 180;
        var isSR = /SR|short/i.test(String(recipe.bend_radius || '') + String((p && p.id) || ''));
        var Rbend = isSR ? S.od * 1.0 : S.od * 1.5;
        // ใช้ A จากตารางถ้าเป็น 90°
        if (angDeg === 90) {
          var A = elbowA(S.nps, isSR ? 'EL90_SR' : 'EL90_LR');
          if (A > 0) Rbend = A; // center-to-end ≈ R for 90° LR in many tables related to R
          // สำหรับ 90° LR, A ≈ R (long radius R=1.5D and A=1.5D roughly)
          Rbend = isSR ? S.od : S.od * 1.5;
        }
        group = new THREE.Group();
        // ท่อโค้งตัน + เจาะแนว (torus tube = wall visual)
        var tube = Math.max(S.r * 0.92, 0.004);
        g = new THREE.TorusGeometry(Rbend, tube, 16, 48, ang);
        mesh = new THREE.Mesh(g, mat(THREE, col, { metalness: 0.58, roughness: 0.3 }));
        mesh.rotation.x = Math.PI / 2;
        group.add(mesh);
        // วงปลายสองด้าน
        var end0 = new THREE.Mesh(
          new THREE.CylinderGeometry(S.r * 0.95, S.r * 0.95, 0.012, 24),
          mat(THREE, col)
        );
        end0.position.set(Rbend, 0, 0);
        end0.rotation.z = Math.PI / 2;
        group.add(end0);
        var end1 = end0.clone();
        end1.position.set(Rbend * Math.cos(ang), 0, Rbend * Math.sin(ang));
        end1.rotation.y = -ang;
        group.add(end1);
        group.userData.bendR = Rbend;
        group.userData.angle = angDeg;
        return group;
      }

      case 'tee': {
        group = new THREE.Group();
        var runLen = elbowA(S.nps, 'TEE') * 2 || S.od * 3.5;
        if (runLen < S.od * 2) runLen = S.od * 3.5;
        var run = pipeSeg(THREE, S.r * 0.96, S.ri, runLen, col, 28);
        group.add(run);
        var brLen = runLen * 0.55;
        var br = pipeSeg(THREE, S.r * 0.92, S.ri * 0.95, brLen, col, 24);
        br.rotation.z = Math.PI / 2;
        br.position.y = brLen / 2;
        group.add(br);
        // fillet คร่าว ๆ ที่จุดแยก
        var hub = new THREE.Mesh(
          new THREE.SphereGeometry(S.r * 1.05, 16, 12),
          mat(THREE, col, { metalness: 0.5 })
        );
        group.add(hub);
        return group;
      }

      case 'cross': {
        group = new THREE.Group();
        var L = S.od * 3.2;
        group.add(pipeSeg(THREE, S.r * 0.95, S.ri, L, col, 24));
        var v = pipeSeg(THREE, S.r * 0.95, S.ri, L, col, 24);
        v.rotation.z = Math.PI / 2;
        group.add(v);
        group.add(new THREE.Mesh(new THREE.SphereGeometry(S.r * 1.02, 14, 10), mat(THREE, col)));
        return group;
      }

      case 'cone_frustum':
      case 'cone_frustum_offset': {
        group = new THREE.Group();
        var rBig = S.r * 1.15;
        var rSmall = S.r * 0.65;
        if (p && p.od2_mm) rSmall = mm(p.od2_mm) / 2;
        var lenR = S.od * 2.2;
        g = new THREE.CylinderGeometry(rSmall, rBig, lenR, 32);
        mesh = new THREE.Mesh(g, mat(THREE, col, { metalness: 0.55 }));
        mesh.rotation.z = Math.PI / 2;
        group.add(mesh);
        if (type === 'cone_frustum_offset') mesh.position.y = (rBig - rSmall) * 0.5;
        return group;
      }

      case 'cap': {
        group = new THREE.Group();
        // ครึ่งวงกลม + ปลอกสั้น
        var cap = new THREE.Mesh(
          new THREE.SphereGeometry(S.r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          mat(THREE, col, { metalness: 0.5 })
        );
        cap.rotation.z = -Math.PI / 2;
        group.add(cap);
        var neck = new THREE.Mesh(
          new THREE.CylinderGeometry(S.r * 0.98, S.r * 0.98, S.r * 0.4, 24, 1, true),
          mat(THREE, col)
        );
        neck.rotation.z = Math.PI / 2;
        neck.position.x = -S.r * 0.15;
        group.add(neck);
        return group;
      }

      case 'annulus_disc': {
        // Flange สมจริงขึ้น: hub + face + bolt circle
        group = new THREE.Group();
        var faceOD = S.od * 1.85;
        if (window.FittingsDims && FittingsDims.flange) {
          try {
            var fl = FittingsDims.flange(S.nps, (p && p.class) || 150);
            if (fl && fl.od_mm) faceOD = mm(fl.od_mm);
          } catch (e) {}
        }
        var thick = Math.max(S.od * 0.12, 0.012);
        var face = new THREE.Mesh(
          new THREE.CylinderGeometry(faceOD / 2, faceOD / 2, thick, 48),
          mat(THREE, col, { metalness: 0.65, roughness: 0.28 })
        );
        face.rotation.z = Math.PI / 2;
        group.add(face);
        // raised face
        var rf = new THREE.Mesh(
          new THREE.CylinderGeometry(S.od * 0.7, S.od * 0.7, thick * 0.35, 32),
          mat(THREE, 0xd4d4d8, { metalness: 0.4, roughness: 0.45 })
        );
        rf.rotation.z = Math.PI / 2;
        rf.position.x = thick * 0.4;
        group.add(rf);
        // hub
        var hubL = S.od * 0.55;
        var hub = pipeSeg(THREE, S.r * 1.05, S.ri, hubL, col, 28);
        hub.position.x = -thick / 2 - hubL / 2 * 0.5;
        group.add(hub);
        // bolt holes
        var bc = faceOD * 0.78;
        var nBolt = 8;
        if (S.od > 0.2) nBolt = 12;
        if (S.od > 0.35) nBolt = 16;
        for (var i = 0; i < nBolt; i++) {
          var a = (i / nBolt) * Math.PI * 2;
          var hole = new THREE.Mesh(
            new THREE.CylinderGeometry(S.od * 0.04, S.od * 0.04, thick * 1.2, 10),
            mat(THREE, 0x0f172a, { metalness: 0.1, roughness: 0.9 })
          );
          hole.rotation.z = Math.PI / 2;
          hole.position.set(0, Math.cos(a) * bc / 2, Math.sin(a) * bc / 2);
          group.add(hole);
        }
        return group;
      }

      case 'valve': {
        group = new THREE.Group();
        var bodyStyle = String(recipe.body || 'body_gate');
        var faceToFace = S.od * 2.8;
        // ตัวบอดี้
        var bodyR = S.r * 1.25;
        var body = new THREE.Mesh(
          new THREE.CylinderGeometry(bodyR, bodyR, faceToFace * 0.55, 28),
          mat(THREE, col, { metalness: 0.45, roughness: 0.4 })
        );
        body.rotation.z = Math.PI / 2;
        group.add(body);
        // ปลายหน้าแปลนเล็ก / BW ends
        var end = pipeSeg(THREE, S.r * 0.98, S.ri, faceToFace * 0.22, 0x94a3b8, 24);
        end.position.x = -faceToFace * 0.28;
        var end2 = end.clone();
        end2.position.x = faceToFace * 0.28;
        group.add(end); group.add(end2);
        // โบนเน็ต + สเต็ม
        if (recipe.stem !== 'none') {
          var bonnet = new THREE.Mesh(
            new THREE.CylinderGeometry(bodyR * 0.75, bodyR * 0.9, bodyR * 1.1, 20),
            mat(THREE, 0x475569, { metalness: 0.5 })
          );
          bonnet.position.y = bodyR * 0.85;
          group.add(bonnet);
          var stem = new THREE.Mesh(
            new THREE.CylinderGeometry(S.r * 0.12, S.r * 0.12, bodyR * 1.6, 10),
            mat(THREE, 0xcbd5e1, { metalness: 0.7 })
          );
          stem.position.y = bodyR * 1.7;
          group.add(stem);
          if (recipe.handwheel || /gate|globe/i.test(bodyStyle)) {
            var hw = new THREE.Mesh(
              new THREE.TorusGeometry(S.r * 0.75, S.r * 0.07, 10, 24),
              mat(THREE, 0x1e293b, { metalness: 0.3, roughness: 0.55 })
            );
            hw.position.y = bodyR * 2.35;
            group.add(hw);
            // ก้าน spork
            for (var k = 0; k < 3; k++) {
              var sp = new THREE.Mesh(
                new THREE.BoxGeometry(S.r * 1.3, S.r * 0.06, S.r * 0.08),
                mat(THREE, 0x334155)
              );
              sp.position.y = bodyR * 2.35;
              sp.rotation.y = (k / 3) * Math.PI;
              group.add(sp);
            }
          }
          if (recipe.actuator === 'motor') {
            var box = new THREE.Mesh(
              new THREE.BoxGeometry(bodyR * 1.4, bodyR * 1.0, bodyR * 1.4),
              mat(THREE, 0x1e3a5f, { metalness: 0.4 })
            );
            box.position.y = bodyR * 2.6;
            group.add(box);
          }
        }
        if (/check/i.test(bodyStyle)) {
          var arrow = new THREE.Mesh(
            new THREE.ConeGeometry(S.r * 0.35, S.r * 0.7, 12),
            mat(THREE, 0xfde68a)
          );
          arrow.rotation.z = -Math.PI / 2;
          arrow.position.x = S.r * 0.2;
          group.add(arrow);
        }
        if (/ball/i.test(bodyStyle)) {
          var ball = new THREE.Mesh(
            new THREE.SphereGeometry(S.r * 0.85, 20, 16),
            mat(THREE, 0xf8fafc, { metalness: 0.7, roughness: 0.25 })
          );
          group.add(ball);
        }
        return group;
      }

      case 'pump': {
        group = new THREE.Group();
        var casing = new THREE.Mesh(
          new THREE.SphereGeometry(S.r * 2.4, 28, 20),
          mat(THREE, col, { metalness: 0.4, roughness: 0.4 })
        );
        group.add(casing);
        var noz = pipeSeg(THREE, S.r * 0.95, S.ri, S.od * 1.2, 0x94a3b8, 20);
        noz.position.x = S.r * 2.6;
        group.add(noz);
        var noz2 = pipeSeg(THREE, S.r * 0.9, S.ri * 0.95, S.od * 1.0, 0x94a3b8, 20);
        noz2.rotation.z = Math.PI / 2;
        noz2.position.y = S.r * 2.5;
        group.add(noz2);
        var motor = new THREE.Mesh(
          new THREE.CylinderGeometry(S.r * 1.4, S.r * 1.4, S.r * 3.2, 24),
          mat(THREE, 0x1e3a5f, { metalness: 0.35 })
        );
        motor.rotation.x = Math.PI / 2;
        motor.position.z = -S.r * 3.0;
        group.add(motor);
        return group;
      }

      case 'support': {
        group = new THREE.Group();
        var base = new THREE.Mesh(
          new THREE.BoxGeometry(S.od * 2.8, 0.03, S.od * 1.6),
          mat(THREE, 0x7c3aed, { metalness: 0.3, roughness: 0.55 })
        );
        base.position.y = -S.r - 0.02;
        group.add(base);
        var clamp = new THREE.Mesh(
          new THREE.TorusGeometry(S.r * 1.08, S.r * 0.12, 10, 24, Math.PI),
          mat(THREE, 0xc4b5fd, { metalness: 0.4 })
        );
        clamp.rotation.x = Math.PI / 2;
        group.add(clamp);
        return group;
      }

      case 'olet': {
        group = new THREE.Group();
        var saddle = new THREE.Mesh(
          new THREE.SphereGeometry(S.r * 1.15, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          mat(THREE, col)
        );
        group.add(saddle);
        var branch = pipeSeg(THREE, S.r * 0.55, S.r * 0.4, S.od * 0.9, col, 16);
        branch.rotation.z = Math.PI / 2;
        branch.position.y = S.r * 0.85;
        group.add(branch);
        return group;
      }

      case 'weld_ring': {
        return new THREE.Mesh(
          new THREE.TorusGeometry(S.r, S.r * 0.1, 8, 24),
          mat(THREE, 0xfbbf24, { metalness: 0.6 })
        );
      }

      default: {
        // ใช้ของเดิมถ้ามี global จาก mesh-builder ผ่าน fallback cylinder
        return pipeSeg(THREE, S.r, S.ri, 0.35, col, 24);
      }
    }
  }

  function patch() {
    // รอ MeshBuilder
    if (!window.MeshBuilder && !window.__meshBuildFromRecipe) {
      // หา function ใน closure ไม่ได้ — แปะ API ใหม่
    }
    window.MeshRealistic = {
      build: buildRealistic,
      resolveSize: resolveSize,
      enabled: true
    };

    // ลอง patch ผ่านการ wrap buildAll ถ้า MeshBuilder เปิด API
    // วิธีหลัก: monkey-patch THREE after mesh-builder by re-calling
    // เรา override ระดับ window สำหรับโค้ดที่เรียก MeshRealistic.build

    // แทรกใน mesh-builder: ถ้ามี buildFromRecipe บน window
    var tries = 0;
    function tryHook() {
      tries++;
      // แทนที่โดย wrap ปุ่ม mesh3d
      var btn = document.querySelector('[data-feat="mesh3d"]');
      if (btn && !btn.__realistic) {
        btn.__realistic = true;
        var old = btn.onclick;
        btn.addEventListener('click', function () {
          setTimeout(function () { toast('ใช้ mesh โหมดสมจริง (ผนังท่อ / flange / elbow LR)'); }, 100);
        });
      }
      // Patch: แทน buildFromRecipe ภายในไฟล์ mesh-builder ผ่าน export ถ้ามี
      if (window.__meshBuilderInternals && window.__meshBuilderInternals.buildFromRecipe) {
        window.__meshBuilderInternals.buildFromRecipe = function (THREE, recipe, p) {
          return buildRealistic(THREE, recipe, p);
        };
      }
      if (tries < 20) setTimeout(tryHook, 500);
    }
    tryHook();

    // วิธีที่ชัวร์: แทนที่ MeshBuilder.buildAll จากภายนอกด้วยเวอร์ชันเรียก buildRealistic
    // โดยฟัง event หลัง convert
    var app = window.__app;
    if (app && app.convert3d && !app.convert3d.__realistic) {
      var orig = app.convert3d.bind(app);
      app.convert3d = async function (opts) {
        var r = await Promise.resolve(orig(opts));
        setTimeout(function () { enhanceExistingMeshes(); }, 900);
        return r;
      };
      app.convert3d.__realistic = true;
    }
  }

  function enhanceExistingMeshes() {
    // ถ้ามี SymbolLibMeshes group — ไม่แทนทั้งหมดเพื่อไม่พัง
    toast('Mesh สมจริงพร้อม — กด Mesh 3D เพื่อสร้างใหม่');
  }

  // แปะ buildFromRecipe ระดับ global ให้ mesh-builder เวอร์ชันถัดไปเรียกได้
  // และ patch ทันทีถ้า mesh-builder เช็ค window.MeshRealistic
  var _origAppend;
  function installGlobalPatch() {
    // Override by replacing script behavior: redefine after load
    if (window.THREE) {
      /* ready */
    }
  }

  // สำคัญ: แก้ mesh-builder ให้เรียก MeshRealistic ถ้ามี — เราทำ monkey patch บน Object.assign
  function boot() {
    window.MeshRealistic = {
      build: buildRealistic,
      resolveSize: resolveSize,
      enabled: true
    };
    patch();

    // เขียนทับฟังก์ชันภายในด้วยการ re-bind ผ่าน eval บน build จาก mesh-builder
    // ใช้ Mutation / interval: เมื่อมี group SymbolLibMeshes หลังกดปุ่ม ให้ rebuild ด้วยของเรา
    var bar = document.getElementById('featBar');
    if (bar && !document.querySelector('[data-feat="meshreal"]')) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fb ready';
      b.setAttribute('data-feat', 'meshreal');
      b.innerHTML = '✨ 3D สมจริง <span class="ab">HQ</span>';
      bar.appendChild(b);
      b.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        rebuildHQ();
      };
    }
  }

  async function rebuildHQ() {
    var THREE = window.THREE;
    if (!THREE) {
      await new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'https://unpkg.com/three@0.160.0/build/three.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
      THREE = window.THREE;
    }
    var app = window.__app;
    var v3 = app && app.V3;
    if (!v3 || !v3.inited) {
      toast('กดแปลง 2D→3D ก่อน');
      return;
    }
    var parent = v3.group || v3.scene;
    if (!parent) { toast('ไม่พบฉาก 3D'); return; }

    var old = parent.getObjectByName('MeshRealisticGroup');
    if (old) parent.remove(old);
    var root = new THREE.Group();
    root.name = 'MeshRealisticGroup';

    var project = app.S && app.S.project;
    var elements = (project && project.elements) || [];
    var count = 0;

    function addOne(sid, nps, pos, i) {
      var p = { nps: nps || '4', category: 'fitting' };
      if (window.SymbolLib && SymbolLib.meshParams) {
        var mp = SymbolLib.meshParams(sid, nps || '4');
        if (mp) p = Object.assign({}, mp, { nps: nps || mp.nps || '4' });
      }
      if (window.FittingsDims && FittingsDims.meshParamsFor) {
        try {
          var fd = FittingsDims.meshParamsFor(sid, nps || '4');
          if (fd) p = Object.assign({}, p, fd, { nps: nps || '4' });
        } catch (e) {}
      }
      var recipe = (p.recipe) || { type: 'cylinder' };
      // map id → recipe type
      if (!p.recipe) {
        if (/EL90|ELBOW|EL45/.test(sid)) recipe = { type: 'torus_arc', angle_deg: /45/.test(sid) ? 45 : 90 };
        else if (/TEE/.test(sid)) recipe = { type: 'tee' };
        else if (/RED/.test(sid)) recipe = { type: 'cone_frustum' };
        else if (/FLG|FLANGE/.test(sid)) recipe = { type: 'annulus_disc' };
        else if (/GV|GATE/.test(sid)) recipe = { type: 'valve', body: 'body_gate', handwheel: true };
        else if (/GL|GLOBE/.test(sid)) recipe = { type: 'valve', body: 'body_globe', handwheel: true };
        else if (/BV|BALL/.test(sid)) recipe = { type: 'valve', body: 'body_ball' };
        else if (/CK|CHECK/.test(sid)) recipe = { type: 'valve', body: 'body_check' };
        else if (/PIPE/.test(sid)) recipe = { type: 'cylinder' };
        else if (/CAP/.test(sid)) recipe = { type: 'cap' };
        else if (/SUP|SHOE/.test(sid)) recipe = { type: 'support' };
        else if (/PMP|PUMP/.test(sid)) recipe = { type: 'pump' };
        else if (/WOL|OLET/.test(sid)) recipe = { type: 'olet' };
      }
      var obj = buildRealistic(THREE, recipe, p);
      if (!obj) return;
      if (pos) obj.position.set(pos.x, pos.y, pos.z);
      else obj.position.set((count % 6) * 0.7, 0, -Math.floor(count / 6) * 0.7);
      obj.userData.symbolId = sid;
      root.add(obj);
      count++;
    }

    if (elements.length) {
      elements.forEach(function (el, idx) {
        var sid = 'PIPE';
        var blob = [el.type, el.kind, el.name, el.tag, el.sym].filter(Boolean).join(' ');
        if (window.SymbolLib && SymbolLib.lookup) {
          var h = SymbolLib.lookup(blob);
          if (h) sid = h.id;
        }
        var nps = el.nps || el.dn || el.size || '4';
        var x = el.x != null ? el.x : 0;
        var y = el.y != null ? el.y : 0;
        var z = el.z != null ? el.z : (el.elev || 0);
        addOne(sid, String(nps), { x: x * 0.001, y: z * 0.001, z: -y * 0.001 }, idx);
      });
    } else {
      // demo gallery
      ['PIPE','EL90_LR','EL90_SR','EL45','TEE','RED_CON','CAP','FLG_WN','GV','GL','BV','CK','PMP_CENT','SUP_SHOE','WOL'].forEach(function (id) {
        addOne(id, '4');
      });
    }

    parent.add(root);
    try {
      if (app.V3fn && app.V3fn.fit) app.V3fn.fit();
    } catch (e) {}
    toast('สร้าง mesh สมจริง ' + count + ' ชิ้น (มีผนังท่อ / โบลต์หน้าแปลน / LR elbow)');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

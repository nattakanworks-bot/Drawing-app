/*! rough-shape-from-photo.js
 * ถอดแบบคร่าว ๆ จากรูปภาพอย่างเดียว ให้เห็นรูปทรงงานใน 3D
 * ไม่ต้องมี DXF — ใช้เส้นสีเข้มในรูปสร้างโครง
 */
(function () {
  var STATE = { lastResult: null, groupName: 'RoughFromPhoto' };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) {
      try {
        console.info('[rough]', t);
      } catch (e) {}
      return;
    }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.style.display = 'none';
    }, 3000);
  }

  function app() {
    return window.__app || null;
  }

  function loadFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('เปิดรูปไม่สำเร็จ'));
      };
      img.src = url;
    });
  }

  function toCanvas(img, maxSide) {
    maxSide = maxSide || 1600;
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var s = Math.min(1, maxSide / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * s));
    c.height = Math.max(1, Math.round(h * s));
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  /** หาพิกเซลเส้นงาน (เข้ม) + ข้ามพื้นหลังอ่อน */
  function extractLinePoints(canvas, opts) {
    opts = opts || {};
    var maxPts = opts.maxPts || 3200;
    var lumTh = opts.lumTh != null ? opts.lumTh : 125;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var w = canvas.width;
    var h = canvas.height;
    var data = ctx.getImageData(0, 0, w, h).data;
    var step = Math.max(2, Math.floor(Math.sqrt((w * h) / maxPts)));
    var pts = [];
    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        var i = (y * w + x) * 4;
        var r = data[i],
          g = data[i + 1],
          b = data[i + 2],
          a = data[i + 3];
        if (a < 60) continue;
        // ข้ามแดง (mark) และเหลืองไฮไลต์
        if (r > 160 && r > g + 40 && r > b + 40) continue;
        if (r > 180 && g > 160 && b < 120) continue;
        var lum = 0.3 * r + 0.59 * g + 0.11 * b;
        if (lum < lumTh) {
          pts.push({
            u: x / w,
            v: y / h,
            x: x / w - 0.5,
            y: 0.5 - y / h,
            lum: lum
          });
        }
      }
    }
    return pts;
  }

  /** รวมจุดใกล้กันเป็นโหนด แล้วหาเส้นเชื่อมคร่าว (โครง) */
  function buildSkeleton(pts, cell) {
    cell = cell || 0.028;
    var buckets = {};
    pts.forEach(function (p) {
      var kx = Math.round(p.x / cell);
      var ky = Math.round(p.y / cell);
      var k = kx + ',' + ky;
      if (!buckets[k]) buckets[k] = { x: 0, y: 0, n: 0, kx: kx, ky: ky };
      buckets[k].x += p.x;
      buckets[k].y += p.y;
      buckets[k].n++;
    });
    var nodes = [];
    Object.keys(buckets).forEach(function (k) {
      var b = buckets[k];
      if (b.n < 1) return;
      nodes.push({
        x: b.x / b.n,
        y: b.y / b.n,
        kx: b.kx,
        ky: b.ky,
        weight: b.n
      });
    });
    // edges: โหนดข้างเคียงในกริด
    var index = {};
    nodes.forEach(function (n, i) {
      index[n.kx + ',' + n.ky] = i;
    });
    var edges = [];
    var seen = {};
    nodes.forEach(function (n, i) {
      var neigh = [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1]
      ];
      neigh.forEach(function (d) {
        var j = index[n.kx + d[0] + ',' + (n.ky + d[1])];
        if (j == null) return;
        var a = Math.min(i, j),
          b = Math.max(i, j);
        var key = a + '-' + b;
        if (seen[key]) return;
        seen[key] = 1;
        edges.push({ a: a, b: b });
      });
    });
    return { nodes: nodes, edges: edges };
  }

  async function resolveTHREE() {
    if (window.THREE && window.THREE.Mesh) return window.THREE;
    await new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://unpkg.com/three@0.160.0/build/three.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return window.THREE;
  }

  async function ensureScene() {
    var a = app();
    var v3 = a && a.V3;
    if (v3 && v3.inited && (v3.group || v3.scene)) return v3;
    if (a && typeof a.convert3d === 'function') {
      try {
        await Promise.resolve(a.convert3d({}));
      } catch (e) {}
      await new Promise(function (r) {
        setTimeout(r, 600);
      });
      v3 = a && a.V3;
    }
    return v3;
  }

  async function buildRough3D(canvas, opts) {
    opts = opts || {};
    var THREE = await resolveTHREE();
    var v3 = await ensureScene();
    var a = app();
    if (!v3 || !(v3.group || v3.scene)) {
      // สร้างฉากมินิมอลถ้าแอปยังไม่มี
      toast('สร้างฉาก 3D ชั่วคราว…');
      return buildStandalonePreview(canvas, THREE, opts);
    }
    var parent = v3.group || v3.scene;
    var old = parent.getObjectByName(STATE.groupName);
    if (old) parent.remove(old);

    var pts = extractLinePoints(canvas, { maxPts: opts.maxPts || 3500, lumTh: opts.lumTh || 125 });
    var sk = buildSkeleton(pts, opts.cell || 0.03);
    var scale = opts.scale || 5;

    var root = new THREE.Group();
    root.name = STATE.groupName;

    var matNode = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.35,
      roughness: 0.5
    });
    var matEdge = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.4,
      roughness: 0.4
    });
    var matHL = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.2,
      roughness: 0.6
    });

    var geoN = new THREE.SphereGeometry(0.04, 8, 8);
    sk.nodes.forEach(function (n) {
      var m = new THREE.Mesh(geoN, n.weight > 4 ? matHL : matNode);
      m.position.set(n.x * scale, 0.04, -n.y * scale);
      root.add(m);
    });

    sk.edges.forEach(function (e) {
      var A = sk.nodes[e.a];
      var B = sk.nodes[e.b];
      if (!A || !B) return;
      var ax = A.x * scale,
        az = -A.y * scale;
      var bx = B.x * scale,
        bz = -B.y * scale;
      var dx = bx - ax,
        dz = bz - az;
      var len = Math.sqrt(dx * dx + dz * dz) || 0.01;
      var cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, len, 6),
        matEdge
      );
      cyl.position.set((ax + bx) / 2, 0.04, (az + bz) / 2);
      cyl.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx / len, 0, dz / len)
      );
      root.add(cyl);
    });

    // แผ่นพื้น = กรอบแบบ
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(scale * 1.15, scale * 1.15),
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.95,
        metalness: 0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    ground.rotation.x = -Math.PI / 2;
    root.add(ground);

    // ใส่ texture ภาพแบบลงพื้น (ถ้าได้)
    try {
      var tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding;
      ground.material.map = tex;
      ground.material.opacity = 1;
      ground.material.needsUpdate = true;
    } catch (e) {}

    parent.add(root);
    try {
      if (a && a.V3fn && a.V3fn.fit) a.V3fn.fit();
    } catch (e2) {}

    var result = {
      points: pts.length,
      nodes: sk.nodes.length,
      edges: sk.edges.length,
      mode: 'app-scene'
    };
    STATE.lastResult = result;
    toast('รูปทรงคร่าว: จุด ' + result.nodes + ' · เส้น ' + result.edges);
    return result;
  }

  /** ถ้ายังไม่มีฉากแอป — โชว์ preview บน canvas 2D isometric คร่าว */
  function buildStandalonePreview(canvas, THREE, opts) {
    // วาด preview บน overlay canvas แทน
    var pts = extractLinePoints(canvas, { maxPts: 2000 });
    var sk = buildSkeleton(pts, 0.032);
    var prev = document.createElement('canvas');
    prev.width = 640;
    prev.height = 400;
    var ctx = prev.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 640, 400);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    // isometric projection คร่าว
    function proj(x, y) {
      var X = 320 + x * 280 + y * 140;
      var Y = 200 - y * 160 + x * 40;
      return [X, Y];
    }
    sk.edges.forEach(function (e) {
      var A = sk.nodes[e.a],
        B = sk.nodes[e.b];
      if (!A || !B) return;
      var p = proj(A.x, A.y),
        q = proj(B.x, B.y);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
    });
    ctx.fillStyle = '#38bdf8';
    sk.nodes.forEach(function (n) {
      var p = proj(n.x, n.y);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px sans-serif';
    ctx.fillText('รูปทรงคร่าว (พรีวิว) — เปิดโหมด 3D ในแอปเพื่อหมุนดู', 12, 20);
    STATE.lastPreview = prev;
    var result = { points: pts.length, nodes: sk.nodes.length, edges: sk.edges.length, mode: 'preview2d', preview: prev };
    STATE.lastResult = result;
    toast('พรีวิวโครง: จุด ' + result.nodes + ' · เส้น ' + result.edges);
    return result;
  }

  async function fromFile(file, opts) {
    var img = await loadFile(file);
    var canvas = toCanvas(img, 1600);
    return buildRough3D(canvas, opts || {});
  }

  async function fromView(opts) {
    var c2d = document.getElementById('c2d');
    if (!c2d || c2d.width < 8) {
      toast('เปิดรูป/แบบบนจอ 2D ก่อน');
      return null;
    }
    var c = document.createElement('canvas');
    c.width = c2d.width;
    c.height = c2d.height;
    c.getContext('2d').drawImage(c2d, 0, 0);
    return buildRough3D(c, opts || {});
  }

  function openPanel() {
    var id = 'roughPhotoPanel';
    var ex = document.getElementById(id);
    if (ex) {
      ex.classList.add('open');
      return;
    }
    if (!document.getElementById('roughPhotoCss')) {
      var css = document.createElement('style');
      css.id = 'roughPhotoCss';
      css.textContent =
        '#roughPhotoPanel{display:none;position:fixed;left:10px;top:80px;width:min(400px,96vw);z-index:20075;' +
        'background:#0f172a;color:#e2e8f0;border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.4);font-size:12px;overflow:auto;max-height:80vh}' +
        '#roughPhotoPanel.open{display:block!important}' +
        '#roughPhotoPanel .hd{background:#0369a1;padding:10px 12px;display:flex;justify-content:space-between;position:sticky;top:0}' +
        '#roughPhotoPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}' +
        '#roughPhotoPanel .bd{padding:12px;line-height:1.45}' +
        '#roughPhotoPanel .go{border:0;background:#38bdf8;color:#0c4a6e;font-weight:700;border-radius:10px;padding:9px 12px;cursor:pointer;margin:3px 3px 0 0}' +
        '#roughPhotoPanel .sec{background:#334155;color:#e2e8f0}' +
        '#roughPhotoPanel pre{background:#020617;padding:8px;border-radius:8px;font-size:10px;max-height:160px;overflow:auto}' +
        '#roughPhotoPanel img,#roughPhotoPanel canvas{max-width:100%;border-radius:8px;margin-top:8px}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>🧊 รูปทรงคร่าวจากรูป</b>' +
      '<div style="opacity:.85;font-size:11px">มีแค่รูปแบบ → เห็นโครงงาน 3D</div></div>' +
      '<button type="button" id="rpClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<p>อัปโหลดรูปแบบเบื้องต้น (ถ่าย/สแกน) ระบบจะดึงเส้นสีเข้มมาเป็นโครง 3D คร่าว ๆ</p>' +
      '<input type="file" id="rpFile" accept="image/*" style="color:#e2e8f0;max-width:100%"/>' +
      '<div style="margin-top:8px">' +
      '<button class="go" type="button" id="rpRun">ถอดรูปทรงจากไฟล์</button>' +
      '<button class="go sec" type="button" id="rpView">จากแบบบนจอ</button>' +
      '</div>' +
      '<p id="rpStat" style="opacity:.9">ยังไม่ได้ถอด</p>' +
      '<pre id="rpOut">{}</pre>' +
      '<div id="rpPrev"></div>' +
      '<p style="opacity:.7">ไม่ใช่โมเดล CAD จริง — แค่พอเห็นรูปทรงเส้นงานจากรูป</p>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('rpClose').onclick = function () {
      d.classList.remove('open');
    };

    function show(r) {
      if (!r) return;
      document.getElementById('rpStat').textContent =
        'โครง: จุด ' + r.nodes + ' · เส้น ' + r.edges + ' · โหมด ' + r.mode;
      document.getElementById('rpOut').textContent = JSON.stringify(r, null, 2);
      var box = document.getElementById('rpPrev');
      box.innerHTML = '';
      if (r.preview) box.appendChild(r.preview);
    }

    document.getElementById('rpRun').onclick = async function () {
      var f = document.getElementById('rpFile').files && document.getElementById('rpFile').files[0];
      if (!f) {
        toast('เลือกไฟล์รูปก่อน');
        return;
      }
      try {
        toast('กำลังถอดรูปทรง…');
        var r = await fromFile(f, {});
        show(r);
      } catch (e) {
        toast(e.message || String(e));
      }
    };
    document.getElementById('rpView').onclick = async function () {
      try {
        var r = await fromView({});
        show(r);
      } catch (e) {
        toast(e.message || String(e));
      }
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="roughphoto"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'roughphoto');
    b.innerHTML = '🧊 รูปทรงคร่าว <span class="ab">SHAPE</span>';
    b.title = 'ถอดรูปทรงคร่าวจากรูปแบบอย่างเดียว';
    bar.appendChild(b);
    b.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
  }

  function boot() {
    addBtn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.RoughShapeFromPhoto = {
    open: openPanel,
    fromFile: fromFile,
    fromView: fromView,
    last: function () {
      return STATE.lastResult;
    }
  };
})();

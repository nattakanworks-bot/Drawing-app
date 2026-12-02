/*! panorama-reader.js — คลังภาพ · รู้จำพาโนราม่า · ถ่ายต่อภาพ · OCR อ่านแบบ
 */
(function () {
  var LIB_KEY = 'drawingApp_panoLib_v1';
  var MAX_LIB = 24;

  var STATE = {
    img: null,
    scale: 1,
    panX: 0,
    panY: 0,
    lastText: '',
    tiles: [],
    classify: null,
    forcePano: false,
    shots: [],
    stream: null
  };

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) { console.info('[pano]', t); return; }
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
  }

  /** รู้จำว่าเป็นพาโนราม่า / แบบกว้าง / รูปปกติ */
  function classifyImage(img) {
    var w = img.width || 0;
    var h = img.height || 0;
    var ratio = h ? w / h : 0;
    var level = 'normal';
    var score = 0;
    var reasons = [];
    if (ratio >= 2.4 || w >= 4000) {
      level = 'panorama';
      score = 95;
      reasons.push('สัดส่วนกว้างมากหรือความละเอียดสูง');
    } else if (ratio >= 1.7 || w >= 2500) {
      level = 'wide';
      score = 75;
      reasons.push('แบบกว้าง / กึ่งพาโนราม่า');
    } else if (ratio >= 1.4) {
      level = 'landscape';
      score = 45;
      reasons.push('แนวนอนทั่วไป');
    } else {
      level = 'normal';
      score = 20;
      reasons.push('สัดส่วนปกติ');
    }
    if (STATE.forcePano) {
      level = 'panorama';
      score = Math.max(score, 90);
      reasons.push('บังคับเป็นพาโนราม่า');
    }
    return {
      width: w,
      height: h,
      ratio: Math.round(ratio * 100) / 100,
      level: level,
      isPanorama: level === 'panorama' || level === 'wide' || STATE.forcePano,
      score: score,
      reasons: reasons,
      labelTh: level === 'panorama' ? 'พาโนราม่า' : level === 'wide' ? 'แบบกว้าง' : level === 'landscape' ? 'แนวนอน' : 'รูปปกติ'
    };
  }

  function loadLib() {
    try {
      return JSON.parse(localStorage.getItem(LIB_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveLib(arr) {
    try {
      localStorage.setItem(LIB_KEY, JSON.stringify(arr.slice(0, MAX_LIB)));
    } catch (e) {
      // ลดขนาดถ้าเต็ม
      try {
        localStorage.setItem(LIB_KEY, JSON.stringify(arr.slice(0, 8)));
      } catch (e2) {}
    }
  }

  function addToLib(dataUrl, meta) {
    var lib = loadLib();
    var item = {
      id: 'p' + Date.now(),
      ts: Date.now(),
      thumb: dataUrl,
      w: meta && meta.width,
      h: meta && meta.height,
      level: (meta && meta.level) || 'normal',
      isPanorama: !!(meta && meta.isPanorama),
      name: (meta && meta.name) || 'ภาพ'
    };
    // เก็บ thumb ย่อเพื่อไม่ให้ localStorage เต็ม
    if (dataUrl && dataUrl.length > 180000) {
      item.thumb = shrinkDataUrl(dataUrl, 640);
    }
    lib.unshift(item);
    saveLib(lib);
    return item;
  }

  function shrinkDataUrl(dataUrl, maxW) {
    try {
      var img = new Image();
      // sync path ไม่ได้ — ใช้ canvas จาก STATE ถ้ามี
      return dataUrl.slice(0, 180000);
    } catch (e) {
      return dataUrl;
    }
  }

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('ไม่มีไฟล์'));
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

  function imgToDataUrl(img, maxW) {
    var c = document.createElement('canvas');
    var scale = maxW && img.width > maxW ? maxW / img.width : 1;
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  }

  function makeTiles(img, tileW, overlap) {
    tileW = tileW || 1200;
    overlap = overlap != null ? overlap : 80;
    var tiles = [];
    var w = img.width;
    var h = img.height;
    var cls = classifyImage(img);
    var isPano = cls.isPanorama || STATE.forcePano;
    if (!isPano && w <= tileW) {
      var c0 = document.createElement('canvas');
      c0.width = w;
      c0.height = h;
      c0.getContext('2d').drawImage(img, 0, 0);
      return [{ canvas: c0, x: 0, y: 0, w: w, h: h }];
    }
    var step = Math.max(200, tileW - overlap);
    for (var x = 0; x < w; x += step) {
      var tw = Math.min(tileW, w - x);
      if (tw < 80) break;
      var c = document.createElement('canvas');
      c.width = tw;
      c.height = h;
      c.getContext('2d').drawImage(img, x, 0, tw, h, 0, 0, tw, h);
      tiles.push({ canvas: c, x: x, y: 0, w: tw, h: h });
      if (x + tw >= w) break;
    }
    return tiles;
  }

  function enhanceCanvas(srcCanvas) {
    var c = document.createElement('canvas');
    var maxW = 1600;
    var scale = srcCanvas.width > maxW ? maxW / srcCanvas.width : 1;
    c.width = Math.round(srcCanvas.width * scale);
    c.height = Math.round(srcCanvas.height * scale);
    var ctx = c.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, c.width, c.height);
    try {
      var id = ctx.getImageData(0, 0, c.width, c.height);
      var d = id.data;
      for (var i = 0; i < d.length; i += 4) {
        var g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        g = (g - 128) * 1.25 + 128;
        if (g < 0) g = 0;
        if (g > 255) g = 255;
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(id, 0, 0);
    } catch (e) {}
    return c;
  }

  async function ocrTiles(tiles, onProgress) {
    if (!window.Tesseract && !(window.OcrSheet && OcrSheet.ocrDataUrl)) {
      await new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = resolve;
        s.onerror = function () { reject(new Error('โหลด Tesseract ไม่สำเร็จ')); };
        document.head.appendChild(s);
      });
    }
    var parts = [];
    for (var i = 0; i < tiles.length; i++) {
      if (onProgress) onProgress(Math.round((i / tiles.length) * 100), i + 1, tiles.length);
      var enh = enhanceCanvas(tiles[i].canvas);
      var text = '';
      try {
        if (window.OcrSheet && OcrSheet.ocrDataUrl) {
          var r = await OcrSheet.ocrDataUrl(enh.toDataURL('image/png'));
          text = (r && r.ocr && r.ocr.text) || '';
        } else {
          var res = await Tesseract.recognize(enh, 'eng+tha');
          text = (res && res.data && res.data.text) || '';
        }
      } catch (e) {
        console.warn('[pano] tile', i, e);
      }
      parts.push({ index: i, x: tiles[i].x, text: text });
    }
    if (onProgress) onProgress(100, tiles.length, tiles.length);
    var merged = parts.map(function (p) { return p.text; }).join('\n\n--- tile ---\n\n');
    STATE.lastText = merged;
    STATE.tiles = parts;
    return { text: merged, parts: parts };
  }

  /** ต่อภาพหลายช็อตแนวนอนแบบ overlap คงที่ */
  function stitchShots(images, overlapRatio) {
    overlapRatio = overlapRatio != null ? overlapRatio : 0.18;
    if (!images || !images.length) return null;
    if (images.length === 1) return images[0];
    var h = images[0].height;
    var widths = images.map(function (im) { return im.width; });
    var total = widths[0];
    for (var i = 1; i < widths.length; i++) {
      total += Math.round(widths[i] * (1 - overlapRatio));
    }
    var c = document.createElement('canvas');
    c.width = total;
    c.height = h;
    var ctx = c.getContext('2d');
    var x = 0;
    for (var j = 0; j < images.length; j++) {
      var im = images[j];
      // ปรับความสูงให้เท่าช็อตแรก
      var sc = h / im.height;
      var dw = Math.round(im.width * sc);
      var dh = h;
      ctx.drawImage(im, x, 0, dw, dh);
      if (j < images.length - 1) {
        x += Math.round(dw * (1 - overlapRatio));
      }
    }
    var out = new Image();
    out.src = c.toDataURL('image/jpeg', 0.85);
    return new Promise(function (resolve) {
      out.onload = function () { resolve(out); };
      out.onerror = function () { resolve(null); };
    });
  }

  function drawViewer(viewport) {
    if (!STATE.img || !viewport) return;
    var ctx = viewport.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, viewport.width, viewport.height);
    var img = STATE.img;
    var s = STATE.scale;
    ctx.drawImage(img, STATE.panX, STATE.panY, img.width * s, img.height * s);
    var cls = STATE.classify || classifyImage(img);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      img.width + '×' + img.height + ' · ' + cls.labelTh + ' · zoom ' + Math.round(s * 100) + '%',
      8, 18
    );
  }

  function fitToWidth(viewport) {
    if (!STATE.img || !viewport) return;
    STATE.scale = viewport.width / STATE.img.width;
    STATE.panX = 0;
    STATE.panY = Math.max(0, (viewport.height - STATE.img.height * STATE.scale) / 2);
    drawViewer(viewport);
  }

  function setImage(img, name) {
    STATE.img = img;
    STATE.classify = classifyImage(img);
    var du = imgToDataUrl(img, 900);
    addToLib(du, {
      width: img.width,
      height: img.height,
      level: STATE.classify.level,
      isPanorama: STATE.classify.isPanorama,
      name: name || 'ภาพ'
    });
    return STATE.classify;
  }

  function stopCamera() {
    if (STATE.stream) {
      STATE.stream.getTracks().forEach(function (t) { t.stop(); });
      STATE.stream = null;
    }
    var v = document.getElementById('panoCam');
    if (v) {
      v.srcObject = null;
      v.style.display = 'none';
    }
  }

  function openPanel() {
    var id = 'panoPanel';
    var ex = document.getElementById(id);
    if (ex) { ex.classList.add('open'); return; }

    if (!document.getElementById('panoCss')) {
      var css = document.createElement('style');
      css.id = 'panoCss';
      css.textContent = [
        '#panoPanel{display:none;position:fixed;inset:8px;z-index:20035;background:#0f172a;color:#e2e8f0;border-radius:16px;',
        'box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden;flex-direction:column}',
        '#panoPanel.open{display:flex!important}',
        '#panoPanel .hd{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#1e293b}',
        '#panoPanel .hd button,#panoPanel .tools button{border:0;border-radius:8px;padding:7px 11px;cursor:pointer;font-weight:600;font-size:12px}',
        '#panoPanel .hd button{background:#334155;color:#fff}',
        '#panoPanel .tools{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;background:#1e293b;border-top:1px solid #334155;align-items:center}',
        '#panoPanel .tools button{background:#38bdf8;color:#0f172a}',
        '#panoPanel .tools button.sec{background:#475569;color:#e2e8f0}',
        '#panoPanel .tools button.warn{background:#f59e0b;color:#111}',
        '#panoPanel .tools label.chk{font-size:11px;display:inline-flex;align-items:center;gap:4px;margin-left:4px}',
        '#panoPanel .body{flex:1;display:flex;min-height:0;position:relative}',
        '#panoPanel canvas#panoView{flex:1;width:100%;height:100%;touch-action:none;cursor:grab;background:#0b1220}',
        '#panoPanel video#panoCam{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;display:none;background:#000;z-index:2}',
        '#panoPanel .side{width:min(300px,42vw);border-left:1px solid #334155;display:flex;flex-direction:column;background:#111827;min-width:140px}',
        '#panoPanel .side textarea{flex:1;margin:6px;padding:8px;border-radius:8px;border:1px solid #475569;background:#0b1220;color:#e2e8f0;font-size:11px;resize:none}',
        '#panoPanel .prog{height:5px;background:#334155;margin:0 10px 6px;border-radius:99px;overflow:hidden}',
        '#panoPanel .prog>i{display:block;height:100%;width:0;background:#38bdf8}',
        '#panoPanel .lib{display:flex;gap:6px;overflow-x:auto;padding:6px 10px;background:#0b1220;border-top:1px solid #334155}',
        '#panoPanel .lib .card{flex:0 0 auto;width:88px;border-radius:8px;overflow:hidden;border:2px solid transparent;cursor:pointer;position:relative;background:#1e293b}',
        '#panoPanel .lib .card.pano{border-color:#38bdf8}',
        '#panoPanel .lib .card.sel{border-color:#a78bfa}',
        '#panoPanel .lib img{display:block;width:88px;height:56px;object-fit:cover}',
        '#panoPanel .lib .badge{position:absolute;left:4px;bottom:4px;font-size:9px;background:rgba(15,23,42,.85);padding:1px 4px;border-radius:4px}',
        '@media(max-width:700px){#panoPanel .side{width:100%;max-height:32%;border-left:0;border-top:1px solid #334155}#panoPanel .body{flex-direction:column}}'
      ].join('');
      document.head.appendChild(css);
    }

    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>🌄 พาโนราม่า / คลังภาพ</b>' +
      '<div style="opacity:.75;font-size:11px">เลือกภาพพาโน · ถ่ายต่อภาพ · OCR อ่านแบบ</div></div>' +
      '<button type="button" id="panoClose">ปิด</button></div>' +
      '<div class="tools">' +
      '<input type="file" id="panoFile" accept="image/*" multiple style="max-width:150px;color:#e2e8f0;font-size:11px"/>' +
      '<button type="button" id="panoCamStart" class="warn">📷 เปิดกล้อง</button>' +
      '<button type="button" id="panoShot" class="sec">ถ่ายช็อต</button>' +
      '<button type="button" id="panoStitch" class="sec">ต่อเป็นพาโน</button>' +
      '<button type="button" id="panoCamStop" class="sec">ปิดกล้อง</button>' +
      '<button type="button" id="panoFit">พอดีกว้าง</button>' +
      '<button type="button" id="panoOcr">OCR อ่านแบบ</button>' +
      '<button type="button" id="panoMto" class="sec">→ MTO</button>' +
      '<label class="chk"><input type="checkbox" id="panoForce"/> บังคับพาโน</label>' +
      '</div>' +
      '<div class="prog"><i id="panoProg"></i></div>' +
      '<div class="body">' +
      '<canvas id="panoView"></canvas>' +
      '<video id="panoCam" playsinline muted></video>' +
      '<div class="side">' +
      '<div style="padding:8px;font-size:12px" id="panoStatus">เลือกหรือถ่ายภาพ</div>' +
      '<div style="padding:0 8px;font-size:11px;opacity:.85" id="panoClass"></div>' +
      '<textarea id="panoText" placeholder="ผล OCR"></textarea>' +
      '</div></div>' +
      '<div class="lib" id="panoLib"></div>';
    document.body.appendChild(d);

    var viewport = document.getElementById('panoView');
    function resizeCanvas() {
      var body = d.querySelector('.body');
      var side = d.querySelector('.side');
      var tw = body.clientWidth - (window.innerWidth > 700 && side ? side.offsetWidth : 0);
      var th = body.clientHeight;
      if (tw < 120) tw = body.clientWidth;
      viewport.width = Math.max(200, tw);
      viewport.height = Math.max(160, th);
      drawViewer(viewport);
    }
    setTimeout(resizeCanvas, 40);
    window.addEventListener('resize', resizeCanvas);

    var dragging = false, lx = 0, ly = 0;
    viewport.addEventListener('pointerdown', function (e) {
      dragging = true; lx = e.clientX; ly = e.clientY;
      viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      STATE.panX += e.clientX - lx;
      STATE.panY += e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      drawViewer(viewport);
    });
    viewport.addEventListener('pointerup', function () { dragging = false; });
    viewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      STATE.scale = Math.min(4, Math.max(0.04, STATE.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      drawViewer(viewport);
    }, { passive: false });

    function showClass(cls) {
      if (!cls) { document.getElementById('panoClass').textContent = ''; return; }
      document.getElementById('panoClass').innerHTML =
        '<b>' + cls.labelTh + '</b> · คะแนน ' + cls.score +
        ' · อัตราส่วน ' + cls.ratio +
        (cls.isPanorama ? ' · <span style="color:#38bdf8">ใช้โหมดพาโน/OCR ช่วง</span>' : '');
    }

    function renderLib() {
      var box = document.getElementById('panoLib');
      var lib = loadLib();
      if (!lib.length) {
        box.innerHTML = '<div style="opacity:.6;font-size:11px;padding:6px">คลังว่าง — โหลดหรือถ่ายภาพแล้วจะเก็บที่นี่</div>';
        return;
      }
      box.innerHTML = lib.map(function (it) {
        return '<div class="card' + (it.isPanorama ? ' pano' : '') + '" data-id="' + it.id + '">' +
          '<img src="' + it.thumb + '" alt=""/>' +
          '<span class="badge">' + (it.isPanorama ? 'PANO' : (it.level || '')) + '</span></div>';
      }).join('');
      box.querySelectorAll('.card').forEach(function (card) {
        card.onclick = function () {
          var id = card.getAttribute('data-id');
          var it = loadLib().filter(function (x) { return x.id === id; })[0];
          if (!it) return;
          var img = new Image();
          img.onload = function () {
            // ทำเครื่องหมายในคลังว่าเป็นพาโนถ้าผู้ใช้เลือก
            STATE.forcePano = !!it.isPanorama;
            document.getElementById('panoForce').checked = STATE.forcePano;
            var cls = setImage(img, it.name);
            // อัปเดต flag ใน lib
            var lib2 = loadLib();
            lib2.forEach(function (x) {
              if (x.id === id) {
                x.isPanorama = cls.isPanorama;
                x.level = cls.level;
              }
            });
            saveLib(lib2);
            showClass(cls);
            document.getElementById('panoStatus').textContent = 'จากคลัง · ' + (cls.labelTh);
            fitToWidth(viewport);
            box.querySelectorAll('.card').forEach(function (c) { c.classList.remove('sel'); });
            card.classList.add('sel');
            renderLib();
          };
          img.src = it.thumb;
        };
        card.ondblclick = function () {
          // สลับสถานะพาโนราม่าในคลัง
          var id = card.getAttribute('data-id');
          var lib2 = loadLib();
          lib2.forEach(function (x) {
            if (x.id === id) {
              x.isPanorama = !x.isPanorama;
              x.level = x.isPanorama ? 'panorama' : 'normal';
              toast(x.isPanorama ? 'ตั้งเป็นพาโนราม่าแล้ว' : 'ยกเลิกพาโนราม่า');
            }
          });
          saveLib(lib2);
          renderLib();
        };
      });
    }
    renderLib();

    document.getElementById('panoClose').onclick = function () {
      stopCamera();
      d.classList.remove('open');
    };
    document.getElementById('panoForce').onchange = function (e) {
      STATE.forcePano = !!e.target.checked;
      if (STATE.img) {
        STATE.classify = classifyImage(STATE.img);
        showClass(STATE.classify);
      }
    };

    document.getElementById('panoFile').onchange = async function (e) {
      var files = e.target.files;
      if (!files || !files.length) return;
      try {
        // หลายไฟล์ = ต่อเป็นพาโน
        if (files.length > 1) {
          toast('โหลด ' + files.length + ' ภาพ เพื่อต่อพาโน…');
          var imgs = [];
          for (var i = 0; i < files.length; i++) {
            imgs.push(await loadImageFile(files[i]));
          }
          STATE.shots = imgs;
          var stitched = await stitchShots(imgs, 0.15);
          if (stitched) {
            STATE.forcePano = true;
            document.getElementById('panoForce').checked = true;
            var cls = setImage(stitched, 'stitched');
            showClass(cls);
            document.getElementById('panoStatus').textContent = 'ต่อ ' + imgs.length + ' ช็อตแล้ว';
            fitToWidth(viewport);
            renderLib();
            toast('ต่อภาพพาโนราม่าแล้ว');
          }
        } else {
          var img = await loadImageFile(files[0]);
          var cls2 = setImage(img, files[0].name);
          showClass(cls2);
          document.getElementById('panoStatus').textContent =
            cls2.isPanorama ? 'ตรวจพบภาพพาโนราม่า/แบบกว้าง' : 'โหลดรูปแล้ว (ดับเบิลคลิกในคลังเพื่อติ๊กพาโน)';
          fitToWidth(viewport);
          renderLib();
          toast(cls2.labelTh + ' · คะแนน ' + cls2.score);
        }
      } catch (err) {
        toast(err.message || 'โหลดไม่สำเร็จ');
      }
    };

    document.getElementById('panoCamStart').onclick = async function () {
      try {
        stopCamera();
        var stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false
        });
        STATE.stream = stream;
        STATE.shots = [];
        var v = document.getElementById('panoCam');
        v.style.display = 'block';
        v.srcObject = stream;
        await v.play();
        document.getElementById('panoStatus').textContent = 'กล้องเปิด — กด “ถ่ายช็อต” ทีละช่วงตามแนวแบบ แล้วกดต่อเป็นพาโน';
        toast('เปิดกล้องแล้ว');
      } catch (err) {
        toast('เปิดกล้องไม่ได้: ' + (err.message || err));
      }
    };

    document.getElementById('panoShot').onclick = function () {
      var v = document.getElementById('panoCam');
      if (!STATE.stream || v.style.display === 'none') {
        toast('เปิดกล้องก่อน');
        return;
      }
      var c = document.createElement('canvas');
      c.width = v.videoWidth || 1280;
      c.height = v.videoHeight || 720;
      c.getContext('2d').drawImage(v, 0, 0);
      var im = new Image();
      im.onload = function () {
        STATE.shots.push(im);
        document.getElementById('panoStatus').textContent = 'เก็บช็อตแล้ว ' + STATE.shots.length + ' ภาพ — เลื่อนกล้องตามแนวแบบแล้วถ่ายต่อ';
        toast('ช็อต #' + STATE.shots.length);
      };
      im.src = c.toDataURL('image/jpeg', 0.9);
    };

    document.getElementById('panoStitch').onclick = async function () {
      if (!STATE.shots.length) {
        toast('ยังไม่มีช็อต');
        return;
      }
      toast('กำลังต่อภาพ…');
      var stitched = await stitchShots(STATE.shots, 0.18);
      if (!stitched) { toast('ต่อภาพไม่สำเร็จ'); return; }
      STATE.forcePano = true;
      document.getElementById('panoForce').checked = true;
      stopCamera();
      var cls = setImage(stitched, 'capture-pano');
      showClass(cls);
      document.getElementById('panoStatus').textContent = 'พาโนจากกล้อง ' + STATE.shots.length + ' ช็อต';
      fitToWidth(viewport);
      renderLib();
      toast('ได้ภาพพาโนราม่าแล้ว');
    };

    document.getElementById('panoCamStop').onclick = function () {
      stopCamera();
      document.getElementById('panoStatus').textContent = 'ปิดกล้องแล้ว';
    };

    document.getElementById('panoFit').onclick = function () { fitToWidth(viewport); };

    document.getElementById('panoOcr').onclick = async function () {
      if (!STATE.img) { toast('ยังไม่มีภาพ'); return; }
      var tiles = makeTiles(STATE.img, 1400, 100);
      document.getElementById('panoStatus').textContent = 'OCR ' + tiles.length + ' ช่วง…';
      try {
        var result = await ocrTiles(tiles, function (pct, i, n) {
          document.getElementById('panoProg').style.width = pct + '%';
          document.getElementById('panoStatus').textContent = 'OCR ' + i + '/' + n;
        });
        document.getElementById('panoText').value = result.text;
        document.getElementById('panoStatus').textContent = 'OCR เสร็จ ~' + result.text.length + ' ตัวอักษร';
        toast('OCR เสร็จ');
        if (window.IsoLearn && IsoLearn.teach && result.text.length > 40) {
          IsoLearn.teach(result.text, { source: 'pano_ocr' });
        }
      } catch (err) {
        toast(err.message || 'OCR error');
      }
    };

    document.getElementById('panoMto').onclick = function () {
      var t = document.getElementById('panoText').value;
      if (!t) { toast('ยังไม่มีข้อความ'); return; }
      if (window.MTOEngine && MTOEngine.open) {
        MTOEngine.open();
        setTimeout(function () {
          var ta = document.getElementById('mtoIn');
          if (ta) ta.value = t;
        }, 200);
        toast('ส่งเข้า MTO');
      } else toast('MTO ยังไม่พร้อม');
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="pano"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'pano');
    b.innerHTML = '🌄 พาโนราม่า <span class="ab">Pano</span>';
    bar.appendChild(b);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBtn);
  else addBtn();

  window.PanoramaReader = {
    open: openPanel,
    classify: classifyImage,
    makeTiles: makeTiles,
    lastText: function () { return STATE.lastText; },
    library: loadLib
  };
})();

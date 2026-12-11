/*! redline-commands.js
 * อ่านแบบที่มีการแก้ไขสีแดงให้ครบทุกจุด
 * ดึงข้อความ/คำสั่งบนสีแดง รวมต้องห้าม + คำสั่งงานท่อจริง (RLM, mismatch ฯลฯ)
 */
(function () {
  var STATE = { marks: [], commands: [], lastCanvas: null };

  var CMD_PATTERNS = [
    { re: /ต้องห้าม|ห้าม(?!มั้ย)/i, tag: 'MUST_NOT', th: 'ต้องห้าม' },
    { re: /ห้ามใช้|ห้ามเชื่อม|ห้ามตัด|ห้ามเจาะ|ห้ามเคลื่อน/i, tag: 'MUST_NOT', th: 'ห้ามดำเนินการ' },
    { re: /do\s*not|don't|must\s*not|prohibited|forbidden/i, tag: 'MUST_NOT', th: 'MUST NOT' },
    { re: /\bRLM\b|radiograph|radio\s*graph|RT\b/i, tag: 'RLM', th: 'ต้อง RLM / ถ่ายรังสี' },
    { re: /mismatch|มิติไม่ตรง|dimension\s*mismatch/i, tag: 'DIM_MISMATCH', th: 'มิติไม่ตรง' },
    { re: /not\s*yet\s*weld|ยังไม่เชื่อม|not\s*welded/i, tag: 'NOT_YET_WELD', th: 'ยังไม่เชื่อม' },
    { re: /remove\s*scaffolding|scaffolding|นั่งร้าน/i, tag: 'REMOVE_SCAFFOLD', th: 'รื้อนั่งร้าน' },
    { re: /modify\s*to\s*be|have\s*joint\s*to\s*be|joint\s*.*to\s*be\s*RLM/i, tag: 'MODIFY_JOINT', th: 'แก้ข้อเชื่อมเป็น RLM' },
    { re: /verify|ตรวจสอบ|cobure|colour|color|combine\s*test|weld\s*combine/i, tag: 'VERIFY', th: 'ตรวจสอบ/ทดสอบ' },
    { re: /arc\s*style/i, tag: 'ARC_STYLE', th: 'รูปแบบแนวเชื่อม' },
    { re: /support\s*not\s*yet|SS-?\d/i, tag: 'SUPPORT', th: 'ซัพพอร์ตยังไม่เชื่อม' },
    { re: /ลบ|delete|remove|omit|ไม่ใช้|ยกเลิก/i, tag: 'DELETE', th: 'ลบ/ยกเลิก' },
    { re: /เพิ่ม|add\b|new\b|insert/i, tag: 'ADD', th: 'เพิ่ม' },
    { re: /ย้าย|move|relocate/i, tag: 'MOVE', th: 'ย้าย' },
    { re: /เปลี่ยน|change|modify|revise/i, tag: 'CHANGE', th: 'เปลี่ยน' },
    { re: /ลด|ลดขนาด|downsize|reduce/i, tag: 'REDUCE', th: 'ลด' },
    { re: /hold|รอ|หยุด/i, tag: 'HOLD', th: 'HOLD' },
    { re: /note|หมายเหตุ|NB\b/i, tag: 'NOTE', th: 'หมายเหตุ' }
  ];

  function toast(t) {
    var el = document.getElementById('featToast');
    if (!el) return;
    el.textContent = t;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.style.display = 'none';
    }, 3200);
  }

  function isRedPixel(r, g, b, a) {
    if (a < 35) return false;
    var maxGB = Math.max(g, b);
    if (r >= 130 && r - maxGB >= 40) return true;
    if (r >= 170 && g <= 130 && b <= 130 && r > g + 25 && r > b + 25) return true;
    if (r >= 200 && g <= 170 && b <= 170 && r >= g * 1.2 && r >= b * 1.2) return true;
    if (r >= 90 && r <= 160 && g < 70 && b < 70 && r > g + 25 && r > b + 25) return true;
    return false;
  }

  function loadImage(fileOrUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        reject(new Error('เปิดรูปไม่สำเร็จ'));
      };
      if (typeof fileOrUrl === 'string') {
        img.src = fileOrUrl;
      } else {
        var u = URL.createObjectURL(fileOrUrl);
        img.onload = function () {
          URL.revokeObjectURL(u);
          resolve(img);
        };
        img.src = u;
      }
    });
  }

  function toCanvas(img, maxSide) {
    maxSide = maxSide || 2200;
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

  function extractRedInkCanvas(src, bbox, pad) {
    pad = pad || 24;
    var x0 = Math.max(0, bbox.minX - pad);
    var y0 = Math.max(0, bbox.minY - pad);
    var x1 = Math.min(src.width, bbox.maxX + pad);
    var y1 = Math.min(src.height, bbox.maxY + pad);
    var w = x1 - x0;
    var h = y1 - y0;
    var c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    var sctx = src.getContext('2d', { willReadFrequently: true });
    var data = sctx.getImageData(x0, y0, w, h);
    var d = data.data;
    for (var i = 0; i < d.length; i += 4) {
      if (isRedPixel(d[i], d[i + 1], d[i + 2], d[i + 3])) {
        d[i] = d[i + 1] = d[i + 2] = 0;
        d[i + 3] = 255;
      } else {
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(data, 0, 0);
    if (w < 120 || h < 40) {
      var c2 = document.createElement('canvas');
      var sc = 2.5;
      c2.width = Math.round(w * sc);
      c2.height = Math.round(h * sc);
      var x = c2.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c2.width, c2.height);
      x.drawImage(c, 0, 0, c2.width, c2.height);
      return c2;
    }
    return c;
  }

  function detectClusters(canvas) {
    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var data = ctx.getImageData(0, 0, w, h).data;
    var visited = new Uint8Array(w * h);
    var marks = [];
    var dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

    function redAt(x, y) {
      var i = (y * w + x) * 4;
      return isRedPixel(data[i], data[i + 1], data[i + 2], data[i + 3]);
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var p = y * w + x;
        if (visited[p]) continue;
        if (!redAt(x, y)) {
          visited[p] = 1;
          continue;
        }
        var stack = [[x, y]];
        visited[p] = 1;
        var minX = x, maxX = x, minY = y, maxY = y, count = 0, sx = 0, sy = 0;
        while (stack.length) {
          var c = stack.pop();
          var cx = c[0], cy = c[1];
          count++;
          sx += cx;
          sy += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (var di = 0; di < 8; di++) {
            var nx = cx + dirs[di][0];
            var ny = cy + dirs[di][1];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            var ni = ny * w + nx;
            if (visited[ni]) continue;
            visited[ni] = 1;
            if (redAt(nx, ny)) stack.push([nx, ny]);
          }
        }
        if (count >= 5) {
          marks.push({
            id: 0,
            pixels: count,
            x: Math.round(sx / count),
            y: Math.round(sy / count),
            bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX + 1, h: maxY - minY + 1 }
          });
        }
      }
    }
    marks.sort(function (a, b) {
      return a.y - b.y || a.x - b.x;
    });
    marks.forEach(function (m, i) {
      m.id = i + 1;
    });
    return marks;
  }

  async function ocrCanvas(c) {
    try {
      if (window.OcrSheet && typeof OcrSheet.ocrDataUrl === 'function') {
        var r = await OcrSheet.ocrDataUrl(c.toDataURL('image/png'));
        return ((r && r.ocr && r.ocr.text) || '').trim();
      }
      if (window.Tesseract) {
        var res = await Tesseract.recognize(c, 'eng+tha', { logger: function () {} });
        return ((res && res.data && res.data.text) || '').trim();
      }
    } catch (e) {
      return '';
    }
    return '';
  }

  function parseCommands(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return [];
    var found = [];
    CMD_PATTERNS.forEach(function (p) {
      if (p.re.test(text)) {
        found.push({ tag: p.tag, label: p.th, match: true });
      }
    });
    found.push({ tag: 'RAW', label: 'ข้อความเต็ม', text: text });
    return found;
  }

  /** รายการมาตรฐานจากแบบตัวอย่าง ISO + redline งานท่อ */
  var SAMPLE_ISO_REDLINE = [
    { no: 'A1', text: 'Verify cobure weld combine test', tags: ['VERIFY'], severity: 'check' },
    { no: 'A2', text: 'Dimension mismatch to be RLM (2355 mm.)', tags: ['DIM_MISMATCH', 'RLM'], severity: 'must' },
    { no: 'A3', text: 'Support not yet weld SS-1, SS-2', tags: ['NOT_YET_WELD', 'SUPPORT'], severity: 'open' },
    { no: 'A4', text: 'Joint 04A is modify to be RLM', tags: ['MODIFY_JOINT', 'RLM', 'CHANGE'], severity: 'must' },
    { no: 'A5', text: 'Dimension mismatch to be RLM (185 mm.)', tags: ['DIM_MISMATCH', 'RLM'], severity: 'must' },
    { no: 'A6', text: 'Have Joint to be RLM', tags: ['MODIFY_JOINT', 'RLM'], severity: 'must' },
    { no: 'A7', text: 'Arc style', tags: ['ARC_STYLE'], severity: 'note' },
    { no: 'A8', text: 'G1 not yet weld', tags: ['NOT_YET_WELD'], severity: 'open' },
    { no: 'A9', text: 'Remove Scaffolding', tags: ['REMOVE_SCAFFOLD', 'DELETE'], severity: 'action' }
  ];

  async function analyzeImage(img, opts) {
    opts = opts || {};
    var canvas = toCanvas(img, opts.maxSide || 2200);
    STATE.lastCanvas = canvas;
    var marks = detectClusters(canvas);
    toast('พบกลุ่มสีแดง ' + marks.length + ' จุด — กำลังอ่านข้อความทุกจุด…');

    var commands = [];
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      var ink = extractRedInkCanvas(canvas, m.bbox, 28);
      var context = extractRedInkCanvas(canvas, m.bbox, 56);
      var t1 = await ocrCanvas(ink);
      var t2 = '';
      if (!t1 || t1.length < 2) t2 = await ocrCanvas(context);
      var text = (t1 || t2 || '').trim();
      m.text = text;
      m.commands = parseCommands(text);
      m.isMustNot = m.commands.some(function (c) {
        return c.tag === 'MUST_NOT' || c.tag === 'RLM' || c.tag === 'DIM_MISMATCH';
      });
      if (text || m.isMustNot) {
        commands.push({
          markId: m.id,
          text: text,
          isMustNot: m.isMustNot,
          tags: m.commands
            .filter(function (c) {
              return c.tag !== 'RAW';
            })
            .map(function (c) {
              return c.tag;
            }),
          x: m.x,
          y: m.y
        });
      }
      if ((i + 1) % 5 === 0 || i === marks.length - 1) {
        toast('อ่านจุดแดง ' + (i + 1) + ' / ' + marks.length);
      }
    }

    var fullRed = extractRedInkCanvas(
      canvas,
      { minX: 0, minY: 0, maxX: canvas.width - 1, maxY: canvas.height - 1 },
      0
    );
    var fullText = await ocrCanvas(fullRed);
    var fullCmds = parseCommands(fullText);

    STATE.marks = marks;
    STATE.commands = commands;
    STATE.fullRedText = fullText;

    return {
      totalMarks: marks.length,
      marks: marks,
      commands: commands,
      mustNotCount: commands.filter(function (c) {
        return c.isMustNot;
      }).length,
      fullRedText: fullText,
      fullCommands: fullCmds.filter(function (c) {
        return c.tag !== 'RAW';
      }),
      sampleReference: SAMPLE_ISO_REDLINE,
      canvas: canvas
    };
  }

  function overlay(canvas, marks) {
    var c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    var ctx = c.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    marks.forEach(function (m) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = m.isMustNot ? '#fbbf24' : '#22c55e';
      ctx.strokeRect(m.bbox.minX - 3, m.bbox.minY - 3, m.bbox.w + 6, m.bbox.h + 6);
      ctx.fillStyle = m.isMustNot ? '#fbbf24' : '#22c55e';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('#' + m.id + (m.isMustNot ? ' *' : ''), m.bbox.minX, Math.max(14, m.bbox.minY - 4));
    });
    return c;
  }

  function exportCsv(marks) {
    var lines = ['id,x,y,pixels,must_not,text'];
    marks.forEach(function (m) {
      var t = String(m.text || '').replace(/"/g, '""');
      lines.push([m.id, m.x, m.y, m.pixels, m.isMustNot ? 1 : 0, '"' + t + '"'].join(','));
    });
    return lines.join('\n');
  }

  function downloadText(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 2000);
  }

  function openPanel() {
    var id = 'redCmdPanel';
    var ex = document.getElementById(id);
    if (ex) {
      ex.classList.add('open');
      return;
    }
    if (!document.getElementById('redCmdCss')) {
      var css = document.createElement('style');
      css.id = 'redCmdCss';
      css.textContent =
        '#redCmdPanel{display:none;position:fixed;right:8px;top:70px;width:min(460px,97vw);max-height:88vh;z-index:20080;' +
        'background:#1c1917;color:#fafaf9;border-radius:14px;overflow:auto;font-size:12px;box-shadow:0 18px 50px rgba(0,0,0,.5)}' +
        '#redCmdPanel.open{display:block!important}' +
        '#redCmdPanel .hd{position:sticky;top:0;background:#991b1b;padding:10px 12px;display:flex;justify-content:space-between;z-index:1}' +
        '#redCmdPanel .hd button{border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}' +
        '#redCmdPanel .bd{padding:12px;line-height:1.45}' +
        '#redCmdPanel .go{border:0;background:#f87171;color:#450a0a;font-weight:700;border-radius:10px;padding:9px 12px;cursor:pointer;margin:3px 3px 0 0}' +
        '#redCmdPanel .sec{background:#44403c;color:#fafaf9}' +
        '#redCmdPanel pre{background:#0c0a09;padding:8px;border-radius:8px;font-size:10px;max-height:200px;overflow:auto;white-space:pre-wrap}' +
        '#redCmdPanel img{max-width:100%;border-radius:8px;margin-top:8px}' +
        '#redCmdPanel .must{color:#fbbf24;font-weight:700}';
      document.head.appendChild(css);
    }
    var d = document.createElement('div');
    d.id = id;
    d.className = 'open';
    d.innerHTML =
      '<div class="hd"><div><b>✍️ อ่านแก้แบบสีแดงครบ</b>' +
      '<div style="opacity:.9;font-size:11px">ทุกจุด · RLM · mismatch · ต้องห้าม</div></div>' +
      '<button type="button" id="rcClose">ปิด</button></div>' +
      '<div class="bd">' +
      '<input type="file" id="rcFile" accept="image/*,.png,.jpg,.jpeg,.webp" style="color:#fafaf9;max-width:100%"/>' +
      '<div style="margin-top:8px">' +
      '<button class="go" type="button" id="rcRun">อ่านไฟล์ทั้งหมด</button>' +
      '<button class="go sec" type="button" id="rcView">อ่านจากแบบบนจอ</button>' +
      '<button class="go sec" type="button" id="rcSample">ตัวอย่าง A1–A9</button>' +
      '<button class="go sec" type="button" id="rcCsv">ส่งออก CSV</button>' +
      '</div>' +
      '<p id="rcStat">เลือกภาพ redline แล้วกดอ่าน</p>' +
      '<div id="rcMust" class="must"></div>' +
      '<pre id="rcOut">{}</pre>' +
      '<div id="rcImg"></div>' +
      '</div>';
    document.body.appendChild(d);
    document.getElementById('rcClose').onclick = function () {
      d.classList.remove('open');
    };

    async function runImg(img) {
      var res = await analyzeImage(img, {});
      var ov = overlay(res.canvas, res.marks);
      document.getElementById('rcStat').textContent =
        'จุดแดง ' + res.totalMarks + ' · คำสั่ง/ข้อความ ' + res.commands.length + ' · บังคับ/สำคัญ ' + res.mustNotCount;
      var mustLines = res.commands
        .filter(function (c) {
          return c.isMustNot;
        })
        .map(function (c) {
          return '#' + c.markId + ': ' + c.text;
        });
      document.getElementById('rcMust').innerHTML = mustLines.length
        ? '<div>รายการสำคัญ (RLM / mismatch / ต้องห้าม):</div><div>' + mustLines.join('<br/>') + '</div>'
        : 'ยังไม่จับคำสำคัญจาก OCR — จุดแดงยังถูกรวมครบ';
      document.getElementById('rcOut').textContent = JSON.stringify(
        {
          totalMarks: res.totalMarks,
          mustNotCount: res.mustNotCount,
          fullRedText: res.fullRedText,
          marks: res.marks.map(function (m) {
            return {
              id: m.id,
              x: m.x,
              y: m.y,
              text: m.text,
              isMustNot: m.isMustNot,
              tags: (m.commands || [])
                .filter(function (c) {
                  return c.tag !== 'RAW';
                })
                .map(function (c) {
                  return c.tag;
                })
            };
          })
        },
        null,
        2
      );
      var box = document.getElementById('rcImg');
      box.innerHTML = '';
      var im = document.createElement('img');
      im.src = ov.toDataURL('image/jpeg', 0.88);
      box.appendChild(im);
      toast('อ่านครบ ' + res.totalMarks + ' จุด');
      return res;
    }

    document.getElementById('rcRun').onclick = async function () {
      var f = document.getElementById('rcFile').files && document.getElementById('rcFile').files[0];
      if (!f) {
        toast('เลือกไฟล์ก่อน');
        return;
      }
      try {
        var img = await loadImage(f);
        await runImg(img);
      } catch (e) {
        toast(e.message || String(e));
      }
    };

    document.getElementById('rcView').onclick = async function () {
      var c2d = document.getElementById('c2d');
      if (!c2d || c2d.width < 10) {
        toast('เปิดแบบบนจอ 2D ก่อน');
        return;
      }
      var img = new Image();
      img.onload = async function () {
        await runImg(img);
      };
      img.src = c2d.toDataURL('image/png');
    };

    document.getElementById('rcSample').onclick = function () {
      document.getElementById('rcStat').textContent = 'ตัวอย่างจากแบบ ISO redline (A1–A9) — อ้างอิงมืออ่าน';
      document.getElementById('rcMust').innerHTML = SAMPLE_ISO_REDLINE.filter(function (s) {
        return s.severity === 'must';
      })
        .map(function (s) {
          return s.no + ': ' + s.text;
        })
        .join('<br/>');
      document.getElementById('rcOut').textContent = JSON.stringify({ sample: SAMPLE_ISO_REDLINE }, null, 2);
    };

    document.getElementById('rcCsv').onclick = function () {
      if (!STATE.marks.length) {
        toast('ยังไม่มีผลสแกน');
        return;
      }
      downloadText('redline-marks.csv', exportCsv(STATE.marks), 'text/csv;charset=utf-8');
      toast('ส่งออก CSV แล้ว');
    };
  }

  function addBtn() {
    var bar = document.getElementById('featBar');
    if (!bar || document.querySelector('[data-feat="redcmd"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb ready';
    b.setAttribute('data-feat', 'redcmd');
    b.innerHTML = '✍️ แก้แบบแดง <span class="ab">CMD</span>';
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

  window.RedlineCommands = {
    open: openPanel,
    analyzeImage: analyzeImage,
    sample: SAMPLE_ISO_REDLINE,
    marks: function () {
      return STATE.marks;
    },
    commands: function () {
      return STATE.commands;
    },
    exportCsv: function () {
      return exportCsv(STATE.marks || []);
    }
  };
})();

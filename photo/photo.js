/* ════════════════════════════════════════════════════════════
    PassportSnap — photo.js (Updated with Integrated API)
    • API Key Integrated for Background Removal
    • 6 photos in one row (fixed)
    • White border (4 mm) + 3 px black stroke
    • Dashed cut lines & Mouse drag support
════════════════════════════════════════════════════════════ */

/* ── Constants ───────────────────────────────────────────── */
var PPI      = 288.75;
var PW       = Math.round(35 / 25.4 * PPI);   // ≈ 397 px
var PH       = Math.round(45 / 25.4 * PPI);   // ≈ 511 px
var BORDER   = Math.round(4  / 25.4 * PPI);   // ≈ 46 px
var STROKE   = 3;
var N_PHOTOS = 6;

var CELL_W = PW + 2 * BORDER;
var CELL_H = PH + 2 * BORDER;
var GAP    = 2 * BORDER;
var SW     = N_PHOTOS * CELL_W + (N_PHOTOS - 1) * GAP + 2 * BORDER;
var SH     = CELL_H + 2 * BORDER;

var CVW = 210, CVH = 270;

/* API Configuration */
var BG_API_KEY = "HKa1Cdbx6L8ya75YY4RgzbrT"; 

/* State */
var img          = null;
var zoom         = 100;
var ox           = 0;
var oy           = 0;
var sheetData    = null;
var processedImg = null;
var dragging = false, dragStartX = 0, dragStartY = 0, dragOx = 0, dragOy = 0;

/* ── DOM refs ─────────────────────────────────────────────── */
var dz = document.getElementById('dz'), browseBtn = document.getElementById('browseBtn'), editor = document.getElementById('editor');
var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
var zr = document.getElementById('zr'), yr = document.getElementById('yr'), xr = document.getElementById('xr');
var zvI = document.getElementById('zv'), yvI = document.getElementById('yv'), xvI = document.getElementById('xv');
var genBtn = document.getElementById('genBtn'), wbgBtn = document.getElementById('wbgBtn'), resetBtn = document.getElementById('resetBtn');
var result = document.getElementById('result'), sheetPrev = document.getElementById('sheetPreview'), dlBtn = document.getElementById('dlBtn');
var prBtn = document.getElementById('prBtn'), soBtn = document.getElementById('soBtn'), infoMsg = document.getElementById('infoMsg');
var errMsg = document.getElementById('errMsg'), bgStatus = document.getElementById('bgStatus'), resultTitle = document.getElementById('resultTitle');

/* ── UI Helpers ──────────────────────────────────────────── */
function showInfo(t){ infoMsg.textContent=t; infoMsg.style.display='block'; errMsg.style.display='none'; }
function showErr(t) { errMsg.textContent=t;  errMsg.style.display='block';  infoMsg.style.display='none'; }
function hideMsg()  { infoMsg.style.display='none'; errMsg.style.display='none'; }
function showBgStatus(t){ bgStatus.innerHTML=t; bgStatus.style.display='block'; }
function hideBgStatus(){ bgStatus.style.display='none'; }

/* ── Core Functions ──────────────────────────────────────── */
function getActiveImg(){ return processedImg || img; }

function draw(){
  var src = getActiveImg();
  if(!src) return;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, CVW, CVH);
  var s  = zoom / 100;
  var dw = src.width  * s * (CVW / PW);
  var dh = src.height * s * (CVH / PH);
  var dx = (CVW - dw) / 2 + ox * (CVW / PW);
  var dy = (CVH - dh) / 2 + oy * (CVH / PH);
  ctx.drawImage(src, dx, dy, dw, dh);
  ctx.strokeStyle = 'rgba(26,71,42,0.7)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
  ctx.strokeRect(CVW*0.18, CVH*0.08, CVW*0.64, CVH*0.82);
  ctx.setLineDash([]);
}

function autoFit(image){
  var s = Math.max(PH / image.height, PW / image.width) * 1.1;
  zoom = Math.min(300, Math.max(50, Math.round(s * 100)));
  ox = 0; oy = Math.round(-PH * 0.05);
}

function syncSliders(){
  zr.value = zoom; zvI.value = zoom;
  yr.value = oy;   yvI.value = oy;
  xr.value = ox;   xvI.value = ox;
}

function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

/* ── Controls ────────────────────────────────────────────── */
zr.addEventListener('input', function(){ zoom = +this.value; zvI.value = zoom; draw(); });
yr.addEventListener('input', function(){ oy = +this.value; yvI.value = oy; draw(); });
xr.addEventListener('input', function(){ ox = +this.value; xvI.value = ox; draw(); });

zvI.addEventListener('change', function(){ zoom = clamp(+this.value, 30, 400); zr.value = zoom; this.value = zoom; draw(); });
yvI.addEventListener('change', function(){ oy = clamp(+this.value, -300, 300); yr.value = oy; this.value = oy; draw(); });
xvI.addEventListener('change', function(){ ox = clamp(+this.value, -300, 300); xr.value = ox; this.value = ox; draw(); });

cv.addEventListener('mousedown', function(e){
  dragging=true; dragStartX=e.clientX; dragStartY=e.clientY; dragOx=ox; dragOy=oy;
  cv.style.cursor='grabbing';
});
window.addEventListener('mousemove', function(e){
  if(!dragging) return;
  var scale = PW / CVW;
  ox = clamp(Math.round(dragOx + (e.clientX - dragStartX) * scale), -300, 300);
  oy = clamp(Math.round(dragOy + (e.clientY - dragStartY) * scale), -300, 300);
  yr.value=oy; xr.value=ox; yvI.value=oy; xvI.value=ox; draw();
});
window.addEventListener('mouseup', function(){ dragging=false; cv.style.cursor='grab'; });

resetBtn.addEventListener('click', function(){ if(!img) return; processedImg=null; autoFit(img); syncSliders(); draw(); hideBgStatus(); });

/* ── Sheet Generation Logic ──────────────────────────────── */
function renderPassportPhoto(srcImg){
  var pc = document.createElement('canvas'); pc.width=PW; pc.height=PH;
  var pcx = pc.getContext('2d'); pcx.fillStyle='#fff'; pcx.fillRect(0,0,PW,PH);
  var s=zoom/100;
  pcx.drawImage(srcImg, (PW-srcImg.width*s)/2+ox, (PH-srcImg.height*s)/2+oy, srcImg.width*s, srcImg.height*s);
  return pc;
}

function buildSheet(photoCanvas){
  var sheet = document.createElement('canvas'); sheet.width=SW; sheet.height=SH;
  var scx = sheet.getContext('2d'); scx.fillStyle='#fff'; scx.fillRect(0,0,SW,SH);
  for(var i=0; i<N_PHOTOS; i++){
    var cx = BORDER + i*(CELL_W + GAP), cy = BORDER;
    var px = cx + BORDER, py = cy + BORDER;
    scx.drawImage(photoCanvas, px, py, PW, PH);
    scx.strokeStyle='#000'; scx.lineWidth=STROKE;
    scx.strokeRect(px+STROKE/2, py+STROKE/2, PW-STROKE, PH-STROKE);
  }
  scx.save(); scx.strokeStyle='#555'; scx.lineWidth=1.5; scx.setLineDash([10,8]);
  var EXT = Math.round(BORDER * 0.5), gTop = BORDER, gBottom = BORDER + CELL_H, gLeft = BORDER, gRight = BORDER + N_PHOTOS*CELL_W + (N_PHOTOS-1)*GAP;
  dLine(scx, gLeft, gTop-EXT, gLeft, gBottom+EXT);
  dLine(scx, gRight, gTop-EXT, gRight, gBottom+EXT);
  for(var j=0; j<N_PHOTOS-1; j++){
    var xCut = BORDER + (j+1)*CELL_W + j*GAP + GAP/2;
    dLine(scx, xCut, gTop-EXT, xCut, gBottom+EXT);
  }
  dLine(scx, gLeft-EXT, gTop, gRight+EXT, gTop);
  dLine(scx, gLeft-EXT, gBottom, gRight+EXT, gBottom);
  scx.restore(); return sheet;
}

function dLine(c, x1,y1,x2,y2){ c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke(); }

function showSheet(sheet, label){
  sheetData = sheet.toDataURL('image/jpeg', 0.97);
  var pw=620, ph=Math.round(SH*(620/SW));
  var prev=document.createElement('canvas'); prev.width=pw; prev.height=ph;
  prev.getContext('2d').drawImage(sheet,0,0,pw,ph);
  sheetPrev.src = prev.toDataURL('image/jpeg', 0.92);
  resultTitle.textContent = label;
  result.style.display='block';
  result.scrollIntoView({behavior:'smooth',block:'start'});
}

/* ── Button Actions ──────────────────────────────────────── */
genBtn.addEventListener('click', function(){
  var src = getActiveImg(); if(!src) return;
  genBtn.disabled=true; genBtn.textContent='Generating…';
  setTimeout(function(){
    showSheet(buildSheet(renderPassportPhoto(src)), 'Print sheet — 6 photos');
    showInfo('Sheet ready! Dashed lines par cut karo.');
    genBtn.disabled=false; genBtn.textContent='📷 Generate Sheet';
  }, 50);
});

wbgBtn.addEventListener('click', function(){
  if(!img) return;
  wbgBtn.disabled=true;
  wbgBtn.innerHTML='<span class="spinner"></span> Removing Background...';
  showBgStatus('<span class="spinner"></span> AI is removing background... (10-15 sec)');

  var tmpC = document.createElement('canvas');
  tmpC.width=img.width; tmpC.height=img.height;
  tmpC.getContext('2d').drawImage(img,0,0);
  tmpC.toBlob(function(blob){
    var fd = new FormData();
    fd.append('image_file', blob, 'photo.png');
    fd.append('size', 'auto');

    fetch('https://api.remove.bg/v1.0/removebg', {
      method:'POST',
      headers:{ 'X-Api-Key': BG_API_KEY },
      body: fd
    })
    .then(r => r.ok ? r.blob() : r.json().then(e => { throw new Error(e.errors[0].title); }))
    .then(resultBlob => {
      var nImg = new Image();
      nImg.onload = function(){
        processedImg = nImg;
        autoFit(processedImg); syncSliders(); draw();
        showSheet(buildSheet(renderPassportPhoto(processedImg)), 'Print sheet — White BG');
        showBgStatus('✅ Background removed successfully!');
        wbgBtn.disabled=false; wbgBtn.innerHTML='✨ Generate with White BG';
      };
      nImg.src = URL.createObjectURL(resultBlob);
    })
    .catch(er => {
      showErr('Background Removal Failed: ' + er.message);
      wbgBtn.disabled=false; wbgBtn.innerHTML='✨ Generate with White BG';
      hideBgStatus();
    });
  }, 'image/png');
});

/* ── File Handling & Utils ───────────────────────────────── */
function processFile(file){
  if(!file || !file.type.startsWith('image/')) return;
  var reader=new FileReader();
  reader.onload=e => {
    var image = new Image();
    image.onload = () => {
      img = image; processedImg = null;
      dz.style.display='none'; editor.style.display='block'; result.style.display='none';
      autoFit(img); syncSliders(); draw(); hideBgStatus();
    };
    image.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

browseBtn.addEventListener('click', () => {
  var i=document.createElement('input'); i.type='file'; i.accept='image/*';
  i.onchange=() => processFile(i.files[0]); i.click();
});

dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave', () => dz.classList.remove('over'));
dz.addEventListener('drop', e => { e.preventDefault(); processFile(e.dataTransfer.files[0]); });

dlBtn.addEventListener('click', () => {
  var a=document.createElement('a'); a.href=sheetData; a.download='passport_sheet.jpg'; a.click();
});

prBtn.addEventListener('click', () => {
  var w=window.open('','_blank');
  var wIn = SW/PPI, hIn = SH/PPI;
  w.document.write(`<html><body style="margin:0"><img src="${sheetData}" style="width:${wIn}in;height:${hIn}in;"><script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`);
  w.document.close();
});

soBtn.addEventListener('click', () => location.reload());
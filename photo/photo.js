/* ════════════════════════════════════════════════════════════
   PassportSnap — photo.js
   • 6 photos in one row (fixed)
   • White border (4 mm) + 3 px black stroke on all 4 sides
   • Dashed cut lines in the center of gaps between photos
   • Editable number inputs for zoom / x / y
   • Mouse drag on canvas to reposition photo
   • "Generate with White BG" — removes background via remove.bg
════════════════════════════════════════════════════════════ */

/* ── Constants ───────────────────────────────────────────── */
var PPI    = 288.75;
var PW     = Math.round(35 / 25.4 * PPI);   // ≈ 397 px  (photo width)
var PH     = Math.round(45 / 25.4 * PPI);   // ≈ 511 px  (photo height)
var BORDER = Math.round(4  / 25.4 * PPI);   // ≈ 46 px   (white border each side)
var STROKE = 3;                              // black stroke px
var N_PHOTOS = 6;                            // always 6

/*
  Layout:
  Each cell  = PW + 2*BORDER  wide,  PH + 2*BORDER  tall
  Gap between cells = 2*BORDER   → dashed cut in center → BORDER each side after cut
  Sheet width  chosen to fit exactly 6 cells with gaps + equal outer margins
  Sheet height chosen to fit 1 row   with equal top/bottom margins

  sheetW = 2*margin + 6*cellW + 5*GAP
         = 2*BORDER + 6*(PW+2*BORDER) + 5*(2*BORDER)
         = 2*BORDER + 6*PW + 12*BORDER + 10*BORDER
         = 6*PW + 24*BORDER
  sheetH = 2*BORDER + cellH
         = 2*BORDER + PH + 2*BORDER
         = PH + 4*BORDER
*/
var CELL_W = PW + 2 * BORDER;
var CELL_H = PH + 2 * BORDER;
var GAP    = 2 * BORDER;
var SW     = N_PHOTOS * CELL_W + (N_PHOTOS - 1) * GAP + 2 * BORDER;  // exact fit
var SH     = CELL_H + 2 * BORDER;

/* Preview canvas size */
var CVW = 210, CVH = 270;

/* State */
var img       = null;
var zoom      = 100;
var ox        = 0;    // horizontal offset (in photo px)
var oy        = 0;    // vertical offset   (in photo px)
var sheetData = null;
var processedImg = null;  // image after BG removal (if any)

/* Mouse drag state */
var dragging = false, dragStartX = 0, dragStartY = 0, dragOx = 0, dragOy = 0;

/* ── DOM refs ─────────────────────────────────────────────── */
var dz          = document.getElementById('dz');
var browseBtn   = document.getElementById('browseBtn');
var editor      = document.getElementById('editor');
var cv          = document.getElementById('cv');
var ctx         = cv.getContext('2d');
var zr          = document.getElementById('zr');
var yr          = document.getElementById('yr');
var xr          = document.getElementById('xr');
var zvI         = document.getElementById('zv');  // editable inputs
var yvI         = document.getElementById('yv');
var xvI         = document.getElementById('xv');
var genBtn      = document.getElementById('genBtn');
var wbgBtn      = document.getElementById('wbgBtn');
var resetBtn    = document.getElementById('resetBtn');
var result      = document.getElementById('result');
var sheetPrev   = document.getElementById('sheetPreview');
var dlBtn       = document.getElementById('dlBtn');
var prBtn       = document.getElementById('prBtn');
var soBtn       = document.getElementById('soBtn');
var infoMsg     = document.getElementById('infoMsg');
var errMsg      = document.getElementById('errMsg');
var bgStatus    = document.getElementById('bgStatus');
var resultTitle = document.getElementById('resultTitle');

/* ── Messages ─────────────────────────────────────────────── */
function showInfo(t){ infoMsg.textContent=t; infoMsg.style.display='block'; errMsg.style.display='none'; }
function showErr(t) { errMsg.textContent=t;  errMsg.style.display='block';  infoMsg.style.display='none'; }
function hideMsg()  { infoMsg.style.display='none'; errMsg.style.display='none'; }
function showBgStatus(t){ bgStatus.innerHTML=t; bgStatus.style.display='block'; }
function hideBgStatus(){ bgStatus.style.display='none'; }

/* ── Preview draw ─────────────────────────────────────────── */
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
  /* face guide */
  ctx.strokeStyle = 'rgba(26,71,42,0.7)';
  ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
  ctx.strokeRect(CVW*0.18, CVH*0.08, CVW*0.64, CVH*0.82);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(26,71,42,0.6)'; ctx.font = '7px sans-serif';
  ctx.fillText('face zone', CVW*0.19, CVH*0.065);
}

/* ── Sync all sliders ↔ inputs ─────────────────────────────── */
function syncSliders(){
  zr.value  = zoom; zvI.value = zoom;
  yr.value  = oy;   yvI.value = oy;
  xr.value  = ox;   xvI.value = ox;
}

/* ── Auto-fit ─────────────────────────────────────────────── */
function autoFit(image){
  var s = Math.max(PH / image.height, PW / image.width) * 1.1;
  zoom  = Math.min(300, Math.max(50, Math.round(s * 100)));
  ox = 0; oy = Math.round(-PH * 0.05);
}

/* ── Clamp helper ─────────────────────────────────────────── */
function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

/* ── Slider → input ───────────────────────────────────────── */
zr.addEventListener('input', function(){ zoom = +this.value; zvI.value = zoom; draw(); });
yr.addEventListener('input', function(){ oy   = +this.value; yvI.value = oy;   draw(); });
xr.addEventListener('input', function(){ ox   = +this.value; xvI.value = ox;   draw(); });

/* ── Number input → slider ────────────────────────────────── */
zvI.addEventListener('input', function(){
  var v = clamp(Math.round(+this.value), 30, 400);
  zoom = v; zr.value = v; draw();
});
yvI.addEventListener('input', function(){
  var v = clamp(Math.round(+this.value), -300, 300);
  oy = v; yr.value = v; draw();
});
xvI.addEventListener('input', function(){
  var v = clamp(Math.round(+this.value), -300, 300);
  ox = v; xr.value = v; draw();
});
/* Commit on Enter / blur */
function commitInput(inputEl, min, max, setter){
  var v = clamp(Math.round(+inputEl.value), min, max);
  inputEl.value = v; setter(v); draw();
}
zvI.addEventListener('change', function(){ commitInput(this,30,400,function(v){zoom=v;zr.value=v;}); });
yvI.addEventListener('change', function(){ commitInput(this,-300,300,function(v){oy=v;yr.value=v;}); });
xvI.addEventListener('change', function(){ commitInput(this,-300,300,function(v){ox=v;xr.value=v;}); });

/* ── Mouse drag on canvas ─────────────────────────────────── */
cv.addEventListener('mousedown', function(e){
  dragging=true; dragStartX=e.clientX; dragStartY=e.clientY; dragOx=ox; dragOy=oy;
  cv.style.cursor='grabbing';
});
window.addEventListener('mousemove', function(e){
  if(!dragging) return;
  /* Convert screen px movement → photo px offset */
  var scale = PW / CVW;
  ox = clamp(Math.round(dragOx + (e.clientX - dragStartX) * scale), -300, 300);
  oy = clamp(Math.round(dragOy + (e.clientY - dragStartY) * scale), -300, 300);
  yr.value=oy; xr.value=ox; yvI.value=oy; xvI.value=ox;
  draw();
});
window.addEventListener('mouseup', function(){ if(dragging){ dragging=false; cv.style.cursor='grab'; } });
/* Touch drag */
cv.addEventListener('touchstart', function(e){ var t=e.touches[0]; dragging=true; dragStartX=t.clientX; dragStartY=t.clientY; dragOx=ox; dragOy=oy; }, {passive:true});
window.addEventListener('touchmove', function(e){
  if(!dragging) return;
  var t=e.touches[0], scale=PW/CVW;
  ox=clamp(Math.round(dragOx+(t.clientX-dragStartX)*scale),-300,300);
  oy=clamp(Math.round(dragOy+(t.clientY-dragStartY)*scale),-300,300);
  yr.value=oy; xr.value=ox; yvI.value=oy; xvI.value=ox; draw();
},{passive:true});
window.addEventListener('touchend', function(){ dragging=false; });

resetBtn.addEventListener('click', function(){ if(!img) return; processedImg=null; autoFit(img); syncSliders(); draw(); hideBgStatus(); });

/* ── Render single passport photo canvas ──────────────────── */
function renderPassportPhoto(srcImg){
  var pc = document.createElement('canvas');
  pc.width=PW; pc.height=PH;
  var pcx = pc.getContext('2d');
  pcx.fillStyle='#fff'; pcx.fillRect(0,0,PW,PH);
  var s=zoom/100;
  pcx.drawImage(srcImg, (PW-srcImg.width*s)/2+ox, (PH-srcImg.height*s)/2+oy, srcImg.width*s, srcImg.height*s);
  return pc;
}

/* ── Build sheet canvas ───────────────────────────────────── */
/*
  originX = BORDER  (left margin = BORDER)
  originY = BORDER  (top  margin = BORDER)
  Each photo cell starts at:  originX + i*(CELL_W + GAP),  originY
  Photo inside cell:  cellX + BORDER,  cellY + BORDER
*/
function buildSheet(photoCanvas){
  var sheet = document.createElement('canvas');
  sheet.width=SW; sheet.height=SH;
  var scx = sheet.getContext('2d');
  scx.fillStyle='#fff'; scx.fillRect(0,0,SW,SH);

  for(var i=0; i<N_PHOTOS; i++){
    var cx = BORDER + i*(CELL_W + GAP);   // cell left
    var cy = BORDER;                       // cell top

    /* white cell background */
    scx.fillStyle='#fff';
    scx.fillRect(cx, cy, CELL_W, CELL_H);

    /* photo */
    var px = cx + BORDER, py = cy + BORDER;
    scx.drawImage(photoCanvas, px, py, PW, PH);

    /* 3px black stroke — all 4 sides */
    scx.strokeStyle='#000'; scx.lineWidth=STROKE;
    scx.strokeRect(px+STROKE/2, py+STROKE/2, PW-STROKE, PH-STROKE);
  }

  /* ── Dashed cut lines ── */
  /*
    Vertical lines at:
      left outer  edge  of grid  = BORDER
      right outer edge  of grid  = BORDER + 6*CELL_W + 5*GAP
      between photos i and i+1   = BORDER + (i+1)*CELL_W + i*GAP + GAP/2   (center of gap)

    Horizontal lines:
      top    edge = BORDER
      bottom edge = BORDER + CELL_H
  */
  scx.save();
  scx.strokeStyle='#555'; scx.lineWidth=1.5; scx.setLineDash([10,8]);

  var EXT = Math.round(BORDER * 0.5);   // extend beyond grid
  var gTop    = BORDER;
  var gBottom = BORDER + CELL_H;
  var gLeft   = BORDER;
  var gRight  = BORDER + N_PHOTOS*CELL_W + (N_PHOTOS-1)*GAP;

  /* Vertical cut lines */
  /* left outer */
  dLine(scx, gLeft,  gTop-EXT, gLeft,  gBottom+EXT);
  /* right outer */
  dLine(scx, gRight, gTop-EXT, gRight, gBottom+EXT);
  /* between photos */
  for(var j=0; j<N_PHOTOS-1; j++){
    var xCut = BORDER + (j+1)*CELL_W + j*GAP + GAP/2;
    dLine(scx, xCut, gTop-EXT, xCut, gBottom+EXT);
  }

  /* Horizontal cut lines */
  dLine(scx, gLeft-EXT, gTop,    gRight+EXT, gTop);
  dLine(scx, gLeft-EXT, gBottom, gRight+EXT, gBottom);

  scx.restore();
  return sheet;
}

function dLine(c, x1,y1,x2,y2){ c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke(); }

/* ── Show sheet preview ───────────────────────────────────── */
function showSheet(sheet, label){
  sheetData = sheet.toDataURL('image/jpeg', 0.97);
  /* Preview scaled to 620px wide */
  var pw=620, ph=Math.round(SH*(620/SW));
  var prev=document.createElement('canvas'); prev.width=pw; prev.height=ph;
  prev.getContext('2d').drawImage(sheet,0,0,pw,ph);
  sheetPrev.src = prev.toDataURL('image/jpeg', 0.92);
  resultTitle.textContent = label || 'Print sheet — 6 photos';
  result.style.display='block';
  result.scrollIntoView({behavior:'smooth',block:'start'});
}

/* ── Generate sheet (normal) ──────────────────────────────── */
genBtn.addEventListener('click', function(){
  var src = getActiveImg(); if(!src) return;
  genBtn.disabled=true; genBtn.textContent='Generating…'; hideMsg();
  setTimeout(function(){
    try{
      var pc = renderPassportPhoto(src);
      showSheet(buildSheet(pc), 'Print sheet — 6 photos');
      showInfo('Sheet ready! Dashed lines par cut karo — white border bachega.');
    }catch(er){ showErr('Error: '+er.message); }
    finally{ genBtn.disabled=false; genBtn.textContent='⚡ Generate Sheet'; }
  },30);
});

/* ── Generate with White Background ──────────────────────── */
/*
  Uses remove.bg API (free tier: 50 calls/month).
  User must provide their own API key — we show a one-time prompt.
  Key stored in sessionStorage so they only enter once per session.
*/
var BG_KEY_STORE = 'rbg_api_key';

function getBgKey(){
  var k = sessionStorage.getItem(BG_KEY_STORE);
  if(k) return k;
  k = window.prompt(
    'Remove.bg API key darj karo (free signup: remove.bg)\n\nKey ek baar save ho jaayegi session ke liye:'
  );
  if(k && k.trim()){ sessionStorage.setItem(BG_KEY_STORE, k.trim()); return k.trim(); }
  return null;
}

wbgBtn.addEventListener('click', function(){
  if(!img){ showErr('Pehle photo select karo.'); return; }

  var apiKey = getBgKey();
  if(!apiKey){ showErr('API key nahi mili. Remove.bg par free account banao.'); return; }

  wbgBtn.disabled=true;
  wbgBtn.innerHTML='<span class="spinner"></span>Background hata raha hoon…';
  showBgStatus('<span class="spinner"></span> remove.bg se background remove ho raha hai… (10-20 sec)');
  hideMsg();

  /* Convert current img to blob */
  var tmpC = document.createElement('canvas');
  tmpC.width=img.width; tmpC.height=img.height;
  tmpC.getContext('2d').drawImage(img,0,0);
  tmpC.toBlob(function(blob){
    var fd = new FormData();
    fd.append('image_file', blob, 'photo.png');
    fd.append('size', 'auto');

    fetch('https://api.remove.bg/v1.0/removebg', {
      method:'POST',
      headers:{ 'X-Api-Key': apiKey },
      body: fd
    })
    .then(function(r){
      if(!r.ok){
        return r.json().then(function(e){
          throw new Error(e.errors ? e.errors.map(function(x){return x.title;}).join(', ') : 'API error '+r.status);
        });
      }
      return r.blob();
    })
    .then(function(resultBlob){
      var url = URL.createObjectURL(resultBlob);
      var nImg = new Image();
      nImg.onload = function(){
        processedImg = nImg;
        /* Re-autofit with processed image */
        autoFit(processedImg); syncSliders(); draw();
        showBgStatus('✅ Background remove ho gaya! Ab Generate Sheet dabao.');
        /* Now generate sheet */
        try{
          var pc = renderPassportPhoto(processedImg);
          showSheet(buildSheet(pc), 'Print sheet — 6 photos (White BG)');
          showInfo('White background sheet ready!');
        }catch(er){ showErr('Sheet error: '+er.message); }
        wbgBtn.disabled=false; wbgBtn.innerHTML='✨ Generate with White BG';
      };
      nImg.onerror = function(){ throw new Error('Processed image load nahi hua.'); };
      nImg.src = url;
    })
    .catch(function(er){
      showErr('Background remove failed: '+er.message);
      hideBgStatus();
      wbgBtn.disabled=false; wbgBtn.innerHTML='✨ Generate with White BG';
    });
  }, 'image/png');
});

/* ── File loading ─────────────────────────────────────────── */
function loadFromDataURL(dataURL){
  var image = new Image();
  image.onload = function(){
    img = image; processedImg = null;
    dz.style.display='none'; editor.style.display='block'; result.style.display='none';
    autoFit(img); syncSliders(); draw(); hideBgStatus();
    showInfo('Photo loaded! Sliders ya mouse drag se face adjust karo, phir Generate dabao.');
  };
  image.onerror = function(){ showErr('Image render failed. File corrupted ho sakti hai.'); };
  image.src = dataURL;
}
function processFile(file){
  if(!file){ showErr('No file selected.'); return; }
  if(!file.type.startsWith('image/')){ showErr('JPG, PNG ya WEBP image select karo.'); return; }
  hideMsg(); showInfo('Reading file…');
  var reader=new FileReader();
  reader.onload=function(e){ showInfo('Processing…'); loadFromDataURL(e.target.result); };
  reader.onerror=function(){ showErr('File read error. Doosri file try karo.'); };
  reader.readAsDataURL(file);
}
function openFilePicker(){
  var input=document.createElement('input'); input.type='file'; input.accept='image/*';
  input.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;opacity:0;z-index:9999;';
  document.body.appendChild(input);
  input.addEventListener('change',function(){ if(input.files&&input.files[0]) processFile(input.files[0]); document.body.removeChild(input); });
  input.addEventListener('cancel',function(){ document.body.removeChild(input); });
  input.click();
}
browseBtn.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation(); openFilePicker(); });
dz.addEventListener('dragover',function(e){ e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave',function(){ dz.classList.remove('over'); });
dz.addEventListener('drop',function(e){
  e.preventDefault(); dz.classList.remove('over');
  if(e.dataTransfer.files&&e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
});

/* ── Download ─────────────────────────────────────────────── */
dlBtn.addEventListener('click',function(){
  if(!sheetData) return;
  var a=document.createElement('a'); a.href=sheetData; a.download='passport_india_6photos.jpg';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
});

/* ── Print ────────────────────────────────────────────────── */
prBtn.addEventListener('click',function(){
  if(!sheetData) return;
  var w=window.open('','_blank');
  if(!w){ showErr('Pop-up blocked. Allow karo aur retry karo.'); return; }
  /* Calculate print size in inches */
  var wIn = SW/PPI, hIn = SH/PPI;
  var h='<!DOCTYPE html><html><head><title>Print</title>';
  h+='<style>*{margin:0;padding:0}body{background:#fff}img{width:'+wIn+'in;height:'+hIn+'in;display:block}';
  h+='@page{size:'+wIn+'in '+hIn+'in;margin:0}</style>';
  h+='</head><body><img src="'+sheetData+'">';
  h+='<'+'script>window.onload=function(){setTimeout(function(){window.print();},400);}<'+'/sc'+'ript>';
  h+='</body></html>';
  w.document.write(h); w.document.close();
});

/* ── Start over ───────────────────────────────────────────── */
soBtn.addEventListener('click',function(){
  img=null; sheetData=null; processedImg=null;
  dz.style.display='block'; editor.style.display='none'; result.style.display='none';
  zoom=100; ox=0; oy=0; syncSliders();
  ctx.clearRect(0,0,CVW,CVH); hideMsg(); hideBgStatus();
});
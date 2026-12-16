

// YouTube thumbnail loader
function loadYTThumbs() {
  document.querySelectorAll('[data-yt-id]').forEach(function(wrap) {
    var id = wrap.dataset.ytId;
    var img = wrap.querySelector('img.yt-thumb');
    if (!img) return;
    function fail() {
      var tile = wrap.closest ? wrap.closest('.mstrip-tile') : null;
      if (tile) { tile.style.display = 'none'; }
    }
    function tryLoad(url, fallbackUrl) {
      var i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = function() {
        if (i.naturalWidth > 120) {
          img.src = url;
          img.classList.add('loaded');
        } else if (fallbackUrl) {
          tryLoad(fallbackUrl, null);
        } else { fail(); }
      };
      i.onerror = function() { if (fallbackUrl) { tryLoad(fallbackUrl, null); } else { fail(); } };
      i.src = url;
    }
    tryLoad(
      'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg',
      'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
    );
  });
}
document.addEventListener('DOMContentLoaded', loadYTThumbs);

const obs=new IntersectionObserver(e=>e.forEach(el=>{if(el.isIntersecting)el.target.classList.add('visible')}),{threshold:.07});

function filterMedia(tag, btn) {
  document.querySelectorAll('.mfilter').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.media-card').forEach(card => {
    if (tag === 'all' || card.dataset.tag === tag) {
      card.style.display = '';
    } else {
      card.style.display = 'none';
    }
  });
}

document.querySelectorAll('.reveal').forEach(el=>obs.observe(el));

/* === Capture forms (case intake, CV, book, newsletter) ============== */
/* Forms are saved by Netlify Forms and sent to the Dashboard via /api/intake. */


/* ===== CV DELIVERY: RATE SHEET MATCHED TO CASE TYPE (v7, 2026.10.23) =====
   Wildfire and explosion matters get the premium fee schedule.
   Everything else gets the standard October 2026 card (site documentation kit added).
   Both PDFs are deployed as static files, with matching embedded fallbacks. */
var CV_VARIANTS = {
  standard: {
    path: '/cv/Steve_Wolf_Expert_Witness_CV_and_Fee_Schedule.pdf',
    file: 'Steve_Wolf_Expert_Witness_CV_and_Fee_Schedule.pdf'
  },
  useofforce: {
    path: '/cv/Steve_Wolf_Expert_Witness_CV_Use_of_Force.pdf',
    file: 'Steve_Wolf_Expert_Witness_CV_Use_of_Force.pdf'
  },
  premium: {
    path: '/cv/Steve_Wolf_Expert_Witness_CV_Wildfire_and_Explosives.pdf',
    file: 'Steve_Wolf_Expert_Witness_CV_Wildfire_and_Explosives_Fee_Schedule.pdf'
  }
};
function cvSaveBlob(blob, filename){
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
}
function fileDownloadFallback(path, filename){
  /* Embedded PDF copies were removed on Dec 1, 2026 to cut page weight.
     If the fetch fails, a plain link to the static file still downloads it. */
  var a = document.createElement('a');
  a.href = path; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); }, 1500);
}
function cvRateTierFor(kind){
  if (kind === 'premium' || kind === 'wildfire' || kind === 'explosion') return 'premium';
  if (kind === 'useofforce') return 'useofforce';
  if (kind === 'standard') return 'standard';
  var sel = document.getElementById('cvCaseType');
  if (sel && sel.options[sel.selectedIndex]){
    var t = sel.options[sel.selectedIndex].getAttribute('data-rate');
    if (t === 'premium') return 'premium';
    if (sel.options[sel.selectedIndex].getAttribute('data-cv') === 'useofforce') return 'useofforce';
  }
  return 'standard';
}
function downloadCV(kind){
  var tier = cvRateTierFor(kind);
  var v = CV_VARIANTS[tier];
  function fallback(err){
    if (err) console.warn('CV file fetch failed, using a direct link', err);
    fileDownloadFallback(v.path, v.file);
  }
  if (!window.fetch){ fallback(); return; }
  try{
    fetch(v.path, {cache:'no-store'})
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(function(b){
        if (!b || b.size < 100000 || !/^application\/pdf(?:;|$)/i.test(b.type)) throw new Error('Invalid CV PDF response');
        cvSaveBlob(b, v.file);
      })
      .catch(fallback);
  } catch(err){ fallback(err); }
}

function downloadPress(){
  var path = '/press/Steve_Wolf_Expert_Witness_Press_One_Sheet.pdf', file = 'Steve_Wolf_Expert_Witness_Press_One_Sheet.pdf';
  if (!window.fetch){ fileDownloadFallback(path, file); return; }
  fetch(path).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
    .then(function(b){ cvSaveBlob(b, file); })
    .catch(function(err){ console.warn('Press one-sheet fetch failed, using a direct link', err); fileDownloadFallback(path, file); });
}
(function(){
  /* v2026.11.18: every form is saved by Netlify (stored submission plus email
     to Steve) and handed to the Dashboard as a Leads card through /api/intake.
     "Thanks" shows only after one of those two confirms. If both fail, the
     visitor gets a ready-to-send email and Steve's phone number instead of a
     false confirmation. The old Apps Script signup post was removed on Dec 1,
     2026: that deployment only answered 401 and nothing depended on it. */
  var forms = document.querySelectorAll('form.capture-form');
  if (!forms.length) return;
  var OWNER_EMAIL = 'Steve@SteveWolfExpertWitness.com';
  var OWNER_PHONE = '(512) 653-9653';
  function newId(){ return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function withTimeout(p, ms){ return Promise.race([p, new Promise(function(_, rej){ setTimeout(function(){ rej(new Error('timeout')); }, ms); })]); }
  Array.prototype.forEach.call(forms, function(form){
    var msg = form.dataset.msg ? document.getElementById(form.dataset.msg) : null;
    var source = form.dataset.source || 'website';
    var successText = form.dataset.success || 'Thanks. Steve will be in touch.';
    var dlKind = form.dataset.download || '';
    var doDownload = (dlKind === 'cv' || dlKind === 'press');
    var runDownload = (dlKind === 'press') ? downloadPress : downloadCV;
    var caseSel = form.querySelector('select[name=casetype]');
    var btn = form.querySelector('button[type=submit]');
    var btnLabel = btn ? btn.textContent : '';
    var sending = false;
    form.addEventListener('submit', function(e){
      e.preventDefault();
      if (sending) return;
      if (msg){ msg.style.display='none'; msg.style.color=''; }
      var emailField = form.querySelector('input[type=email]');
      var email = emailField ? emailField.value.trim() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
        if (msg){ msg.textContent='Please enter a valid email address.'; msg.style.color='var(--gold-lt)'; msg.style.display='block'; }
        return;
      }
      var srcField = form.querySelector('input[name=source]');
      var caseType = '', rateTier = '', cvKind = '';
      if (caseSel){
        caseType = caseSel.value || '';
        var selOpt = caseSel.options[caseSel.selectedIndex];
        rateTier = (selOpt && selOpt.getAttribute('data-rate') === 'premium') ? 'premium' : 'standard';
        cvKind = (selOpt && selOpt.getAttribute('data-cv') === 'useofforce') ? 'useofforce' : '';
      }
      if (srcField) srcField.value = source + (caseType ? ' \u00b7 ' + caseType + ' \u00b7 ' + rateTier + ' rate sheet' : '') + ' \u00b7 ' + (location.href || '');
      var idField = form.querySelector('input[name=intakeId]');
      if (idField && !idField.value) idField.value = newId();
      var pageField = form.querySelector('input[name=page]');
      if (pageField) pageField.value = location.href || '';
      sending = true;
      if (btn){ btn.disabled = true; btn.textContent = 'Sending\u2026'; }
      var fd = new FormData(form);
      var data = {};
      fd.forEach(function(v, k){ data[k] = String(v); });
      var encoded = new URLSearchParams(fd).toString();
      var toNetlify = withTimeout(fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: encoded })
        .then(function(r){ if (!r.ok) throw new Error('forms ' + r.status); return true; }), 20000);
      var toDashboard = withTimeout(fetch('/api/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function(r){ if (!r.ok) throw new Error('intake ' + r.status); return true; }), 25000);
      var settled = 0, done = false;
      function finish(ok){
        if (done) return; done = true; sending = false;
        if (ok){
          if (doDownload){ runDownload(cvKind || rateTier); }
          form.style.display = 'none';
          if (msg){
            var againCall = (dlKind === 'press') ? 'downloadPress()' : "downloadCV('" + (cvKind || rateTier || 'standard') + "')";
            msg.innerHTML = successText + (doDownload ? ' <a href="#" onclick="' + againCall + ';return false;">Download again.</a>' : '');
            msg.style.display = 'block';
          }
          return;
        }
        if (btn){ btn.disabled = false; btn.textContent = btnLabel; }
        if (doDownload){ runDownload(cvKind || rateTier); }
        var lines = [];
        ['name','email','phone','casetype','jurisdiction','timeline','details'].forEach(function(k){ if (data[k]) lines.push(k.charAt(0).toUpperCase() + k.slice(1) + ': ' + data[k]); });
        var mailto = 'mailto:' + OWNER_EMAIL + '?subject=' + encodeURIComponent((source === 'case-intake' ? 'New case for Steve Wolf' : 'Website request') + (caseType ? ': ' + caseType : '')) + '&body=' + encodeURIComponent(lines.join('\n'));
        if (msg){
          msg.innerHTML = 'Your submission did not go through, and nothing was sent. Please <a href="' + mailto + '">email it to Steve</a> (your details are filled in) or call ' + OWNER_PHONE + '.';
          msg.style.color = 'var(--gold-lt)';
          msg.style.display = 'block';
        }
      }
      [toNetlify, toDashboard].forEach(function(p){
        p.then(function(){ finish(true); }, function(err){ try { console.error('Form delivery path failed', err); } catch (x) {} settled++; if (settled === 2) finish(false); });
      });
    });
  });
})();


(function(){
  var btn=document.querySelector('.nav-toggle');
  var menu=document.getElementById('navLinks');
  if(!btn||!menu)return;
  function closeMenu(){menu.classList.remove('open');btn.classList.remove('open');btn.setAttribute('aria-expanded','false');}
  btn.addEventListener('click',function(){
    var isOpen=menu.classList.toggle('open');
    btn.classList.toggle('open',isOpen);
    btn.setAttribute('aria-expanded',isOpen?'true':'false');
  });
  menu.addEventListener('click',function(e){ if(e.target.closest('a')) closeMenu(); });
  window.addEventListener('resize',function(){ if(window.innerWidth>920) closeMenu(); });
})();


(function(){
  var dd=document.querySelector('.nav-dd'); if(!dd)return;
  var b=dd.querySelector('.nav-dd-btn');
  function set(o){dd.classList.toggle('open',o);b.setAttribute('aria-expanded',o?'true':'false');}
  b.addEventListener('click',function(e){e.stopPropagation();set(window.matchMedia('(hover:hover) and (min-width:921px)').matches?true:!dd.classList.contains('open'));});
  dd.querySelector('.nav-dd-menu').addEventListener('click',function(e){if(e.target.closest('a'))set(false);});
  document.addEventListener('click',function(e){if(!dd.contains(e.target))set(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){set(false);}});
  var t,wide=window.matchMedia('(hover:hover) and (min-width:921px)');
  dd.addEventListener('mouseenter',function(){if(!wide.matches)return;clearTimeout(t);set(true);});
  dd.addEventListener('mouseleave',function(){if(!wide.matches)return;clearTimeout(t);t=setTimeout(function(){set(false);},450);});
})();

/* Media ticker: tap or button pauses (Dec 15, 2026) */
document.querySelectorAll('.ticker').forEach(function(t){
  var b=t.querySelector('.ticker-toggle');
  function set(p){t.classList.toggle('paused',p);if(b){b.textContent=p?'Play':'Pause';b.setAttribute('aria-pressed',p?'true':'false');}}
  if(b)b.addEventListener('click',function(e){e.stopPropagation();set(!t.classList.contains('paused'));});
  var vp=t.querySelector('.ticker-viewport');
  if(vp)vp.addEventListener('click',function(){set(!t.classList.contains('paused'));});
});


/* ===== CASE TABLE: DATA LOADER v83 (shared multi-specialty feed) ===== */
/* Fetches /cases.json (built and uploaded by the sw-expert-dashboard when Steve
   publishes a case update) and populates #caseTableBody before the search/
   filter/sort IIFE runs. The filter IIFE reads the DOM once at startup, so
   this must complete before it. We block the IIFE using a Promise gate. */
window.__swewCasesReady = new Promise(function(resolve){
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function roleClass(r){ return r === 'defense' ? 'role-d' : (r === 'prosecution' ? 'role-pr' : 'role-p'); }
  function roleLabel(r){ return r === 'defense' ? 'Defense' : (r === 'prosecution' ? 'Prosecution' : 'Plaintiff'); }
  var legacyPlacements = {
    "Higgs v. TSE · High tension systems · Memphis, TN": ["electrocution"],
    "Lubitsch v. Adirondack Scenic, Six Flags · Theatrical rigging · NYC": ["climbing"],
    "Rorick v. In Events · Outdoor rigging · Honolulu, HI": ["climbing"],
    "State v. Terry Smith · Tidal movement · Texas City, TX": ["aquatic"],
    "William Spotts v. 1776 Fest · Explosion · Oklahoma City, OK": ["on-set"]
  };
  var specialtyTypes = {
    "firearms-expert-witness": ["firearms"],
    "climbing-gym-expert-witness": ["climbing"],
    "pyrotechnics-expert-witness": ["explosives"],
    "stunt-expert-witness": ["on-set", "rigging"],
    "wildfire-expert-witness": ["wildfire"],
    "electrocution-expert-witness": ["electrocution"],
    "paintball-airsoft-expert-witness": ["paintball"],
    "aquatics-drowning-expert-witness": ["aquatic"]
  };
  function render(cases){
    cases = cases.map(function(c){
      return Object.assign({}, c, {types:Array.from(new Set((c.types || []).concat(c.categoryVersion === 2 ? [] : legacyPlacements[c.matter] || [])))});
    });
    var body = document.getElementById('caseTableBody');
    if (!body) return resolve();
    /* Preserve sort/filter integrity: renumber sequentially from 1 in the
       server-provided order. */
    var rows = cases.map(function(c, i){
      var num = i + 1;
      var typesAttr = (c.types || []).join(' ');
      var matter = esc(c.matter || '');
      /* A featured flag renders the case name in italics, matching the
         original hand-crafted markup for the marquee matters. */
      if (c.featured) matter = '<em>' + matter + '</em>';
      return '<tr data-role="' + esc(c.role || 'plaintiff') + '" data-type="' + esc(typesAttr) + '">'
        + '<td class="num">' + num + '</td>'
        + '<td class="' + roleClass(c.role) + '">' + roleLabel(c.role) + '</td>'
        + '<td>' + esc(c.injury || '') + '</td>'
        + '<td>' + matter + '</td>'
        + '</tr>';
    });
    body.innerHTML = rows.join('');
    /* One authoritative record can appear in several independent sections.
       A case matching two tags in one section still appears there only once. */
    Object.keys(specialtyTypes).forEach(function(id){
      var tbody = document.querySelector('#' + id + ' .specialty-cases tbody');
      if (!tbody) return;
      var matched = [];
      cases.forEach(function(c, i){
        if (c.types.some(function(t){return specialtyTypes[id].indexOf(t) !== -1;})) matched.push(rows[i]);
      });
      tbody.innerHTML = matched.length ? matched.join('') : '<tr><td colspan="4">No public cases currently listed in this specialty.</td></tr>';
    });
    /* New explicit categories for specialties that previously used "other". */
    var tags = document.querySelector('.ct-tag[data-type="other"]');
    if (tags) [["electrocution","Electrocution"],["aquatic","Aquatics"]].forEach(function(pair){
      if (document.querySelector('.ct-tag[data-type="' + pair[0] + '"]')) return;
      var button = tags.cloneNode(true);
      button.classList.remove('active'); button.setAttribute('aria-pressed','false');
      button.dataset.type = pair[0]; button.textContent = pair[1];
      tags.parentNode.insertBefore(button, tags);
    });
    /* Update the "All N" filter button label so the count matches. */
    var allBtn = document.querySelector('.ct-btn[data-filter="all"]');
    if (allBtn) allBtn.textContent = 'All ' + cases.length;
  }
  /* Cache-bust with the current minute so a publish shows up promptly without
     bypassing the CDN entirely. */
  fetch('/cases.json?t=' + Math.floor(Date.now()/60000))
    .then(function(r){ return r.ok ? r.json() : Promise.reject(new Error('cases.json HTTP ' + r.status)); })
    .then(function(data){ render(Array.isArray(data) ? data : (data && data.cases) || []); resolve(); })
    .catch(function(err){ console.warn('[swew] cases.json load failed:', err); resolve(); });
});


/* ===== CASE TABLE: SEARCH, FILTER, SORT (v82) ===== */
(function(){ (window.__swewCasesReady || Promise.resolve()).then(function(){
  var rows = Array.from(document.querySelectorAll('#caseTableBody tr:not(.ct-no-results-row)'));
  var searchInput = document.querySelector('.ct-search');
  var clearBtn   = document.querySelector('.ct-clear');
  var statusEl   = document.querySelector('.ct-status');
  var roleBtns   = document.querySelectorAll('.ct-btn');
  var typeTags   = document.querySelectorAll('.ct-tag');
  var headers    = document.querySelectorAll('#caseTable thead th[data-col]');
  var body       = document.getElementById('caseTableBody');
  if (!body) return;
  var noResults  = document.createElement('tr');
  noResults.className = 'ct-no-results-row';
  noResults.innerHTML = '<td colspan="4" style="text-align:center;padding:2rem;color:rgba(248,244,237,0.53);font-style:italic">No matching cases found.</td>';
  noResults.style.display = 'none';
  body.appendChild(noResults);

  var state = { role: 'all', type: '', query: '', sortCol: 'num', sortDir: 'asc' };

  function rowMatches(row){
    if(state.role !== 'all' && row.getAttribute('data-role') !== state.role) return false;
    if(state.type){
      var types = (row.getAttribute('data-type') || '').split(' ');
      if(types.indexOf(state.type) === -1) return false;
    }
    if(state.query){
      var text = row.textContent.toLowerCase();
      var words = state.query.trim().toLowerCase().split(/\s+/);
      for(var i=0;i<words.length;i++){ if(text.indexOf(words[i])===-1) return false; }
    }
    return true;
  }

  function highlightHTML(html, query){
    if(!query) return html;
    html = html.replace(/<span class="ct-highlight">(.*?)<\/span>/gi,'$1');
    query.trim().split(/\s+/).forEach(function(w){
      if(!w) return;
      var re = new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');
      html = html.replace(re,'<span class="ct-highlight">$1</span>');
    });
    return html;
  }

  function apply(){
    var visible = 0;
    rows.forEach(function(row){
      if(rowMatches(row)){
        row.classList.remove('ct-hidden');
        visible++;
        Array.from(row.querySelectorAll('td:not(.num)')).forEach(function(td){
          if(state.query){
            td.innerHTML = highlightHTML(td.innerHTML, state.query);
          } else {
            td.innerHTML = td.innerHTML.replace(/<span class="ct-highlight">(.*?)<\/span>/gi,'$1');
          }
        });
      } else {
        row.classList.add('ct-hidden');
      }
    });
    noResults.style.display = (visible===0) ? 'table-row' : 'none';
    var total = rows.length;
    statusEl.textContent = (visible===total && !state.query && state.role==='all' && !state.type) ? '' : (visible+' of '+total+' cases shown');
  }

  function sortRows(){
    rows.sort(function(a,b){
      var av, bv, col=state.sortCol, dir=state.sortDir;
      if(col==='num'){ av=parseInt(a.querySelector('.num').textContent,10); bv=parseInt(b.querySelector('.num').textContent,10); }
      else if(col==='role'){ av=a.getAttribute('data-role'); bv=b.getAttribute('data-role'); }
      else if(col==='matter'){ av=a.cells[2].textContent.toLowerCase(); bv=b.cells[2].textContent.toLowerCase(); }
      else { av=a.cells[3].textContent.toLowerCase(); bv=b.cells[3].textContent.toLowerCase(); }
      if(av<bv) return dir==='asc'?-1:1;
      if(av>bv) return dir==='asc'?1:-1;
      return 0;
    });
    rows.forEach(function(r){ body.insertBefore(r, noResults); });
  }

  headers.forEach(function(th){
    th.addEventListener('click', function(){
      var col = th.getAttribute('data-col');
      if(state.sortCol===col){ state.sortDir = state.sortDir==='asc'?'desc':'asc'; }
      else { state.sortCol=col; state.sortDir='asc'; }
      headers.forEach(function(h){ h.classList.remove('sort-asc','sort-desc'); });
      th.classList.add('sort-'+state.sortDir);
      sortRows();
      apply();
    });
  });
  document.querySelector('#caseTable thead th[data-col="num"]').classList.add('sort-asc');

  roleBtns.forEach(function(btn){
    btn.addEventListener('click',function(){
      state.role = btn.getAttribute('data-filter');
      roleBtns.forEach(function(b){ b.classList.remove('active'); });
      btn.classList.add('active');
      apply();
    });
  });

  typeTags.forEach(function(tag){
    tag.addEventListener('click',function(){
      var t = tag.getAttribute('data-type');
      state.type = (state.type===t) ? '' : t;
      typeTags.forEach(function(tg){ tg.classList.remove('active'); });
      if(state.type){ tag.classList.add('active'); }
      else { document.querySelector('.ct-tag[data-type=""]').classList.add('active'); }
      apply();
    });
  });
  document.querySelector('.ct-tag[data-type=""]').classList.add('active');

  searchInput.addEventListener('input',function(){
    state.query = searchInput.value.trim();
    clearBtn.classList.toggle('visible', state.query.length>0);
    apply();
  });
  clearBtn.addEventListener('click',function(){
    searchInput.value=''; state.query='';
    clearBtn.classList.remove('visible');
    apply();
  });
  apply();
});})();

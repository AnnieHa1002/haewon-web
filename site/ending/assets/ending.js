/* 꺼지지 않는 이름 · 웹 엔딩북
   한 기기로 진행: 투표 결과와 A·B, 원탁에 공개된 카드만 고르면 원고의 [조건]대로 읽을 문단만 골라 차례대로 펼친다.
   결과 코드(KN-…)를 다른 휴대폰에 넣으면 같은 갈래로 보고, 자기 인물을 고르면 내 차례가 표시된다.
   원고: data/ending/endingbook.txt → tools/build_ending.py → assets/book.js */
(function () {
  'use strict';

  // ── 원고 풀기 ─────────────────────────────────────────
  var B;
  try {
    var bin = atob(window.EB_RAW || ''), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i) ^ 0x5A;
    B = JSON.parse(new TextDecoder('utf-8').decode(u));
  } catch (e) { document.getElementById('app').textContent = '엔딩북 원고를 읽지 못했습니다.'; return; }
  var SEC = {}; B.secs.forEach(function (s) { SEC[s.id] = s; });

  var ROLES = [
    { k: '별꽃', name: '차위로' }, { k: '하늘바라기', name: '오믿음' },
    { k: '가우디', name: '서정의' }, { k: '외골수', name: '한소진' }
  ];
  var VOTES = [
    ['외골수', '외골수', '한소진'], ['별꽃', '별꽃', '차위로'], ['하늘바라기', '하늘바라기', '오믿음'], ['가우디', '가우디', '서정의'],
    ['하늘', '하늘', '제비 스스로'], ['사고', '사고', '손바닥'], ['tie', '재투표도 동표', '그 밖의 경우'], ['abst', '모두 기권', '그 밖의 경우']
  ];
  var CARDS = { cap: '병뚜껑', watch: '시계', oil: '정화유 병', knife: '칼' };
  var ASK = ['cap', 'watch', 'oil', 'knife', 'sec'];
  var FIELDS = ['og', 'star', 'sky', 'gaudi'].concat(ASK);
  var ROLE_OF = { og: '외골수', star: '별꽃', sky: '하늘바라기', gaudi: '가우디' };

  // ── 상태 ──────────────────────────────────────────────
  var KEY = 'hw4-ending';
  var st = load();
  function blank() { return { v: {}, pos: 0, me: null, from: null }; }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v) return o; } catch (e) { } return blank(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }

  // ── 조건 ──────────────────────────────────────────────
  function val(key) {
    var v = st.v;
    if (key === 'tie') return v.vote === 'tie';
    if (key === 'abst') return v.vote === 'abst';
    if (key === 'ogAcc') return v.vote == null ? null : v.vote === '외골수';
    if (key === 'starB') return v.star == null ? null : v.star === 'B';
    return v[key] == null ? null : v[key];
  }
  function keysIn(sec) {
    var out = [];
    sec.b.forEach(function (b) { (b.s || []).forEach(function (g) { if (g.c && ASK.indexOf(g.c[0]) >= 0 && out.indexOf(g.c[0]) < 0) out.push(g.c[0]); }); });
    return out;
  }
  function unknown(sec) { return keysIn(sec).filter(function (k) { return st.v[k] == null; }); }

  // ── 읽을 순서 만들기 (모르는 값이 나오면 거기서 묻는다) ──────────
  function plan() {
    var v = st.v, P = [{ k: 'intro' }];
    function q(kind, keys) { P.push({ k: 'q', q: kind, keys: keys || [] }); return P; }
    function sec(id, extra) {
      var s = SEC[id]; if (!s) { P.push({ k: 'missing', id: id }); return true; }
      var u = unknown(s); if (u.length) { q('ask', u); return false; }
      P.push(Object.assign({ k: 'sec', id: id }, extra || {})); return true;
    }
    if (!v.vote) return q('vote');
    var other = v.vote === 'tie' || v.vote === 'abst';
    var vid = 'vote:' + (other ? '그 밖의 경우' : v.vote);
    var accused = ['외골수', '별꽃', '하늘바라기', '가우디'].indexOf(v.vote) >= 0;
    if (!sec(vid, { reader: accused ? v.vote : '별꽃', head: '원탁의 지목', note: B.notes.vote })) return P;
    if (!sec('door')) return P;
    if (!v.og) return q('og');
    var n = (v.vote === '외골수' ? 1 : 3) + (v.og === 'B' ? 1 : 0);
    if (!sec('police' + n, { note: B.notes.police })) return P;
    if (!v.star || !v.sky || !v.gaudi || !v.abok) return q('ab');
    var both = v.star === 'A' && v.sky === 'A';
    var order = [['별꽃', v.star], ['하늘바라기', v.sky], ['가우디', v.gaudi], ['외골수', v.og]];
    for (var i = 0; i < order.length; i++) {
      var r = order[i][0];
      if (!sec('end:' + r + order[i][1], { reader: r, head: '개인 엔딩', cut: both && (r === '별꽃' || r === '하늘바라기') })) return P;
    }
    if (both) sec('reunion', { head: '개인 엔딩' });
    sec('outro');
    sec('letter');
    P.push({ k: 'truth' });
    P.push({ k: 'fin' });
    return P;
  }
  function readers(step) {
    if (step.k !== 'sec') return [];
    var r = step.reader || SEC[step.id].reader || '';
    return ROLES.map(function (x) { return x.k; }).filter(function (k) { return r.indexOf(k) >= 0; });
  }

  // ── 결과 코드 ─────────────────────────────────────────
  var ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function tri(x) { return x == null ? 0 : (x === true || x === 'A') ? 1 : 2; }
  function untri(n, ab) { return n === 0 ? null : ab ? (n === 1 ? 'A' : 'B') : n === 1; }
  function makeCode() {
    var n = 0, vi = 0;
    VOTES.forEach(function (x, i) { if (x[0] === st.v.vote) vi = i + 1; });
    n = vi;
    FIELDS.forEach(function (f, i) { n += tri(st.v[f]) * Math.pow(4, i) * 16; });
    var s = '', sum = 0;
    for (var k = 0; k < 6; k++) { var d = n % 32; s = ALPH[d] + s; sum += d * (k + 1); n = Math.floor(n / 32); }
    return 'KN-' + s + ALPH[sum % 32];
  }
  function readCode(txt) {
    var s = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^KN/, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (s.length !== 7) return null;
    var n = 0, sum = 0;
    for (var k = 0; k < 6; k++) { var d = ALPH.indexOf(s[k]); if (d < 0) return null; n = n * 32 + d; sum += d * (6 - k); }
    if (ALPH[sum % 32] !== s[6]) return null;
    var vi = n % 16, rest = Math.floor(n / 16), v = {};
    if (vi < 1 || vi > VOTES.length) return null;
    v.vote = VOTES[vi - 1][0];
    FIELDS.forEach(function (f, i) { var t = Math.floor(rest / Math.pow(4, i)) % 4; var x = untri(t, i < 4); if (x != null) v[f] = x; });
    if (v.star && v.sky && v.gaudi) v.abok = true;
    return v;
  }
  function codeURL(code) { return location.href.split('#')[0] + '#c=' + code; }

  // ── 그리기 도구 ───────────────────────────────────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { t.className = ''; }, 2200); }
  function roleName(k) { var r = ROLES.filter(function (x) { return x.k === k; })[0]; return r ? k + ' · ' + r.name : k; }
  function condLabel(c) {
    var k = c[0], on = c[1];
    if (CARDS[k]) return CARDS[k] + (on ? ' 공개' : ' 비공개');
    return ({ tie: '재투표도 동표', abst: '모두 기권', starB: on ? '별꽃이 B' : '별꽃이 A', ogAcc: on ? '외골수 지목' : '외골수 미지목', sec: on ? '보안 폴더 열었음' : '보안 폴더 안 열었음' })[k] || k;
  }
  function pass(c) { if (!c) return true; var x = val(c[0]); return x == null ? null : !!x === c[1]; }

  // 문단: 읽기 모드는 맞는 갈래만, 책 모드는 모든 갈래를 표시와 함께
  function blocksHTML(sec, opt) {
    opt = opt || {};
    var out = [], cut = false;
    sec.b.forEach(function (b) {
      if (cut) return;
      if (b.t === 'note') { out.push('<p class="note">' + br(b.x) + '</p>'); return; }
      if (b.t === 'kv') return;
      var segs = [];
      for (var i = 0; i < b.s.length; i++) {
        var g = b.s[i];
        if (g.stop) {
          if (opt.book) { segs.push('<mark class="stop">둘 다 A라면 여기서 멈춘다</mark>'); continue; }
          if (opt.cut) { cut = true; break; }
          continue;
        }
        if (opt.book) { segs.push(g.c ? '<span class="br"><i>' + esc(condLabel(g.c)) + '</i>' + esc(g.x) + '</span>' : esc(g.x)); continue; }
        if (pass(g.c)) segs.push(esc(g.x));
      }
      var html = segs.join(' ').trim();
      if (html) out.push('<p>' + html + '</p>');
    });
    if (cut) out.push('<p class="note">별꽃과 하늘바라기가 둘 다 A여서 여기서 멈춥니다. 나머지는 외골수의 엔딩 뒤 ‘재회’에서 함께 읽습니다.</p>');
    return out.join('');
  }
  function letterHTML(sec, reveal) {
    return '<div class="letter">' + sec.b.filter(function (b) { return b.t === 'kv'; }).map(function (b, i) {
      if (!b.v) return '<div class="l-h">' + esc(b.k) + '</div>';
      return '<div class="l-r"><span>' + esc(b.k) + '</span><b' + (reveal ? '' : ' class="veil"') + '>' + esc(b.v) + '</b></div>';
    }).join('') + '</div>';
  }

  // ── 화면 ──────────────────────────────────────────────
  var app = document.getElementById('app');
  var view = 'read'; // read | toc | past | book | code
  function render() {
    var P = plan();
    if (st.pos >= P.length) st.pos = P.length - 1;
    if (st.pos < 0) st.pos = 0;
    save();
    var step = P[st.pos];
    var h = topBar(P);
    if (view === 'toc') h += tocHTML(P);
    else if (view === 'past') h += pastHTML(P);
    else if (view === 'book') h += bookHTML(P);
    else if (view === 'code') h += codeHTML();
    else h += stepHTML(step, P) + navHTML(P);
    app.innerHTML = h;
    if (view === 'code' || (view === 'read' && step.k === 'fin')) drawQR();
    window.scrollTo(0, 0);
  }
  function topBar(P) {
    var tabs = [['read', '읽기'], ['toc', '차례'], ['past', '지난 이야기'], ['book', '책']];
    return '<header class="top"><div class="brand">꺼지지 않는 이름 <small>엔딩북</small></div><nav>' +
      tabs.map(function (t) { return '<button data-view="' + t[0] + '"' + (view === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') +
      '</nav></header>';
  }
  function navHTML(P) {
    var step = P[st.pos], last = st.pos >= P.length - 1, blocked = step.k === 'q';
    return '<footer class="nav"><button data-go="-1"' + (st.pos === 0 ? ' disabled' : '') + '>‹ 이전</button>' +
      '<span>' + (st.pos + 1) + ' / ' + (P[P.length - 1].k === 'fin' ? P.length : P.length + '…') + '</span>' +
      '<button data-go="1" class="pri"' + (last || blocked ? ' disabled' : '') + '>다음 ›</button></footer>';
  }
  function readerBadge(step) {
    var r = step.reader || SEC[step.id].reader;
    if (!r) return '';
    var mine = st.me && readers(step).indexOf(st.me) >= 0;
    return '<div class="reader' + (mine ? ' mine' : '') + '">' + (mine ? '내 차례 · ' : '읽는 사람 · ') + esc(r) + '</div>';
  }
  function stepHTML(step, P) {
    if (step.k === 'intro') {
      return '<main class="page intro"><h1>엔딩북</h1><p class="lead">' + br(B.notes.intro || '') + '</p>' +
        '<ul class="how"><li>투표 결과와 각자 고른 A·B, 원탁에 공개된 카드를 차례로 물어봅니다.</li><li>읽을 문단만 골라 순서대로 펼칩니다. 대괄호 안 안내는 화면에서 따로 표시하고 읽지 않습니다.</li><li>테이블 가운데 이 기기 하나로 넘기면 됩니다. 각자 휴대폰으로 보려면 끝에 나오는 결과 코드를 나누세요.</li></ul>' +
        (st.from ? '<p class="note">결과 코드 ' + esc(st.from) + '로 불러온 판입니다.</p>' : '') +
        '<div class="row"><button class="btn pri" data-go="1">시작</button>' +
        (Object.keys(st.v).length ? '<button class="btn ghost" data-act="reset">처음부터 다시</button>' : '') + '</div>' +
        '<details class="codein"><summary>결과 코드로 보기</summary><form data-form="code"><input name="code" placeholder="KN-XXXXXXX" autocomplete="off" autocapitalize="characters"><button class="btn">불러오기</button></form></details>' +
        meHTML() + '</main>';
    }
    if (step.k === 'q') return '<main class="page q">' + questionHTML(step) + '</main>';
    if (step.k === 'missing') return '<main class="page"><p class="note">원고에서 ‘' + esc(step.id) + '’ 절을 찾지 못했습니다. ‘책’에서 직접 찾아 읽으세요.</p></main>';
    if (step.k === 'sec') {
      var s = SEC[step.id];
      var kicker = step.head || ({ door: '원탁의 지목 다음', police: '문이 열리고', end: '개인 엔딩', outro: '마무리', letter: '' })[s.g] || '';
      if (s.g === 'letter') {
        return '<main class="page letter-page"><div class="kicker">마지막</div><h2>' + esc(s.title) + '</h2>' + letterHTML(s, true) +
          '<p class="sub">제비가 끝내 부치지 못한 편지가 남아 있습니다. 4막 사이트의 하루글에서 이 계정으로 들어가 비밀글을 열어 보세요.</p>' +
          '<a class="btn pri" href="../#/S11" target="_blank" rel="noopener">하루글 열기</a></main>';
      }
      var title = secTitle(s, true);
      return '<main class="page read">' + (kicker ? '<div class="kicker">' + esc(kicker) + '</div>' : '') + '<h2>' + esc(title) + '</h2>' +
        (s.sub ? '<p class="sub">' + esc(s.sub) + '</p>' : '') + readerBadge(step) +
        (step.note && s.g === 'police' ? '<p class="note">' + br(step.note) + '</p>' : '') +
        '<div class="text">' + blocksHTML(s, { cut: step.cut }) + '</div></main>';
    }
    if (step.k === 'truth') {
      return '<main class="page truth"><div class="kicker">3. 진상 해설</div><h2>' + esc(B.notes.truthHead || '원하는 사람만 읽으세요') + '</h2><p class="note">' + br(B.notes.truth || '') + '</p>' +
        B.secs.filter(function (s) { return s.g === 'truth'; }).map(function (s) {
          return '<details class="tr"><summary>' + esc(s.title) + '</summary><div class="text">' + blocksHTML(s) + '</div></details>';
        }).join('') + '</main>';
    }
    if (step.k === 'fin') return '<main class="page fin"><h2>엔딩북을 모두 읽었습니다</h2><p class="sub">수고하셨습니다. 이 판의 결과 코드를 나누면 각자 휴대폰에서 같은 갈래로 다시 볼 수 있습니다.</p>' + codeBox() +
      '<div class="row"><button class="btn" data-view="past">지난 이야기</button><button class="btn" data-view="book">책 전체 보기</button></div></main>';
    return '';
  }
  function secTitle(s, long) {
    if (s.g === 'end') return (long ? roleName(s.role) : s.role) + ' ' + s.ab + ' · ' + s.title;
    if (s.g === 'vote') return (long ? '' : '원탁의 지목 · ') + (s.title === '하늘' ? '하늘을 가리켰다면' : s.title === '사고' ? '사고라면' : s.title === '그 밖의 경우' ? s.title : s.title + ' 지목');
    if (s.g === 'reunion') return long ? '재회' : '재회 · ' + s.sub;
    return s.title;
  }
  function meHTML() {
    return '<div class="me"><div class="lbl">내 인물 (고르면 내 차례가 표시됩니다)</div><div class="seg">' +
      ROLES.map(function (r) { return '<button data-me="' + r.k + '"' + (st.me === r.k ? ' class="on"' : '') + '>' + r.k + '</button>'; }).join('') +
      '<button data-me=""' + (!st.me ? ' class="on"' : '') + '>함께 보기</button></div></div>';
  }
  function abBtn(field, ab, label) {
    return '<button data-set="' + field + '" data-val="' + ab + '"' + (st.v[field] === ab ? ' class="on"' : '') + '><b>' + ab + '</b>' + esc(label) + '</button>';
  }
  function questionHTML(step) {
    if (step.q === 'vote') {
      return '<div class="kicker">1. 전체 엔딩</div><h2>최종 투표 결과</h2><p class="note">' + br(B.notes.vote || '') + '</p>' +
        '<div class="grid">' + VOTES.map(function (x) {
          return '<button data-set="vote" data-val="' + x[0] + '"><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></button>';
        }).join('') + '</div><p class="sub">가장 많은 손가락이 모인 곳을 고르세요. 재투표에서도 같거나 네 사람 모두 주먹을 쥐었다면 아래 두 칸 가운데 하나입니다.</p>';
    }
    if (step.q === 'og') {
      return '<div class="kicker">문이 열리고</div><h2>외골수는 투표 전에 무엇을 골랐나요?</h2><p class="note">' + br(B.notes.police || '') + '</p>' +
        '<div class="ab">' + abBtn('og', 'A', SEC['end:외골수A'] ? SEC['end:외골수A'].title : '') + abBtn('og', 'B', SEC['end:외골수B'] ? SEC['end:외골수B'].title : '') + '</div>' +
        '<p class="sub">외골수(한소진)를 맡은 분이 설정지 마지막 장에서 고른 쪽을 누르세요.</p>';
    }
    if (step.q === 'ab') {
      return '<div class="kicker">2. 개인 엔딩</div><h2>각자 고른 엔딩</h2><p class="note">' + br(B.notes.end || '') + '</p>' +
        [['star', '별꽃'], ['sky', '하늘바라기'], ['gaudi', '가우디']].map(function (x) {
          return '<div class="abrow"><div class="lbl">' + esc(roleName(x[1])) + '</div><div class="ab">' +
            abBtn(x[0], 'A', SEC['end:' + x[1] + 'A'] ? SEC['end:' + x[1] + 'A'].title : '') + abBtn(x[0], 'B', SEC['end:' + x[1] + 'B'] ? SEC['end:' + x[1] + 'B'].title : '') + '</div></div>';
        }).join('') +
        '<div class="abrow"><div class="lbl">' + esc(roleName('외골수')) + '</div><div class="ab done"><button class="on" data-set="og" data-val="' + st.v.og + '"><b>' + esc(st.v.og) + '</b>앞에서 고름 · 바꾸려면 누르세요</button></div></div>' +
        '<button class="btn pri wide" data-act="abdone"' + (st.v.star && st.v.sky && st.v.gaudi ? '' : ' disabled') + '>엔딩 읽기</button>';
    }
    if (step.q === 'ask') {
      return '<h2>원탁을 확인해 주세요</h2><p class="sub">다음 장면에 이 답에 따라 갈리는 문장이 있습니다.</p>' + step.keys.map(function (k) {
        var q = CARDS[k] ? '‘' + CARDS[k] + '’ 카드가 원탁에 공개되어 있나요?' : '외골수가 다음이 휴대폰의 보안 폴더를 열었나요?';
        return '<div class="abrow"><div class="lbl">' + esc(q) + '</div><div class="ab yn">' +
          '<button data-set="' + k + '" data-val="1"' + (st.v[k] === true ? ' class="on"' : '') + '>예</button>' +
          '<button data-set="' + k + '" data-val="0"' + (st.v[k] === false ? ' class="on"' : '') + '>아니요</button></div></div>';
      }).join('');
    }
    return '';
  }
  function tocHTML(P) {
    var rows = P.map(function (s, i) {
      var t = s.k === 'intro' ? '시작' : s.k === 'q' ? '질문' : s.k === 'truth' ? '3. 진상 해설' : s.k === 'fin' ? '끝 · 결과 코드' : s.k === 'sec' ? secTitle(SEC[s.id]) : s.id;
      var r = s.k === 'sec' ? (s.id === 'reunion' ? '별꽃 · 하늘바라기 번갈아' : s.reader || SEC[s.id].reader || '') : '';
      var mine = st.me && readers(s).indexOf(st.me) >= 0;
      return '<li class="' + (i === st.pos ? 'cur ' : '') + (mine ? 'mine' : '') + '"><button data-jump="' + i + '"><span>' + esc(t) + '</span>' + (r ? '<small>' + esc(r) + '</small>' : '') + '</button></li>';
    }).join('');
    return '<main class="page toc"><h2>차례</h2>' + meHTML() + '<ol>' + rows + '</ol>' + answersHTML() +
      (P[P.length - 1].k !== 'fin' ? '<p class="sub">아직 정하지 않은 것이 있어 그 뒤 차례는 답한 뒤에 나옵니다.</p>' : '') +
      '<div class="row"><button class="btn ghost" data-view="code">결과 코드</button><button class="btn ghost" data-act="reset">처음부터 다시</button></div></main>';
  }
  function pastHTML(P) {
    var parts = P.slice(0, st.pos + 1).filter(function (s) { return s.k === 'sec'; }).map(function (s) {
      var x = SEC[s.id];
      return '<section><h3>' + esc(secTitle(x)) + '</h3>' +
        (x.g === 'letter' ? letterHTML(x, true) : '<div class="text">' + blocksHTML(x, { cut: s.cut }) + '</div>') + '</section>';
    });
    return '<main class="page past"><h2>지난 이야기</h2>' + (parts.length ? parts.join('') : '<p class="sub">아직 읽은 장면이 없습니다.</p>') + '</main>';
  }
  function bookHTML(P) {
    var inPlay = {}; P.forEach(function (s) { if (s.k === 'sec') inPlay[s.id] = 1; });
    var heads = { vote: '1. 전체 엔딩 · 원탁의 지목', door: '문이 열리고', police: '문이 열리고 · 가우디가 하나만 읽는 장면', end: '2. 개인 엔딩', reunion: '', outro: '', letter: '', truth: '3. 진상 해설' };
    var seen = {}, h = '<main class="page book"><h2>책</h2><p class="sub">모든 갈래를 원고 그대로 보여 줍니다. <span class="br"><i>조건</i></span>이 붙은 문장은 그 조건일 때만 읽습니다. 이번 판에 읽은 절에는 ● 표시.</p>';
    if (B.notes.intro) h += '<p class="note">' + br(B.notes.intro) + '</p>';
    B.secs.forEach(function (s) {
      if (heads[s.g] && !seen[s.g]) { seen[s.g] = 1; h += '<h3 class="part">' + esc(heads[s.g]) + '</h3>'; if (s.g === 'vote' && B.notes.vote) h += '<p class="note">' + br(B.notes.vote) + '</p>'; if (s.g === 'police' && B.notes.police) h += '<p class="note">' + br(B.notes.police) + '</p>'; if (s.g === 'end' && B.notes.end) h += '<p class="note">' + br(B.notes.end) + '</p>'; if (s.g === 'truth' && B.notes.truth) h += '<p class="note">' + br(B.notes.truth) + '</p>'; }
      var t = secTitle(s);
      h += '<details class="bk"' + (inPlay[s.id] ? ' open' : '') + '><summary>' + (inPlay[s.id] ? '<em>●</em> ' : '') + esc(t) + (s.reader ? ' <small>' + esc(s.reader) + '</small>' : '') + '</summary>' +
        (s.g === 'letter' ? letterHTML(s, true) : '<div class="text">' + blocksHTML(s, { book: true }) + '</div>') + '</details>';
    });
    return h + '<p class="sub small">원고 ' + esc(B.built || '') + ' 기준</p></main>';
  }
  function codeBox() {
    var done = !!st.v.vote;
    if (!done) return '<p class="sub">투표 결과를 고르면 결과 코드가 만들어집니다.</p>';
    var code = makeCode();
    return '<div class="code"><div class="c">' + code + '</div><div id="qr"></div><div class="row"><button class="btn" data-copy="' + esc(codeURL(code)) + '">링크 복사</button></div>' +
      '<p class="sub small">이 코드에는 투표 결과·A·B·카드 공개 여부만 들어 있습니다.</p></div>';
  }
  function codeHTML() { return '<main class="page fin"><h2>결과 코드</h2>' + codeBox() + meHTML() + '</main>'; }
  function drawQR() {
    var el = document.getElementById('qr'); if (!el || !st.v.vote) return;
    if (typeof window.qrcode !== 'function') { setTimeout(drawQR, 400); return; }
    try { var q = window.qrcode(0, 'M'); q.addData(codeURL(makeCode())); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { }
  }

  // ── 동작 ──────────────────────────────────────────────
  app.addEventListener('click', function (e) {
    var b = e.target.closest('button,[data-view]'); if (!b || b.disabled) return;
    var d = b.dataset;
    if (d.view) { view = d.view; render(); return; }
    if (d.go) { var P = plan(); st.pos = Math.max(0, Math.min(P.length - 1, st.pos + Number(d.go))); view = 'read'; render(); return; }
    if (d.jump) { st.pos = Number(d.jump); view = 'read'; render(); return; }
    if (d.me != null) { st.me = d.me || null; save(); render(); return; }
    if (d.copy) { copy(d.copy); return; }
    if (d.set) {
      var f = d.set, v = d.val;
      if (f === 'og' && st.v.og && plan()[st.pos].q === 'ab') { st.v.og = st.v.og === 'A' ? 'B' : 'A'; trim(); render(); return; }
      st.v[f] = (ASK.indexOf(f) >= 0) ? v === '1' : v;
      trim();
      render(); return; // 질문이 풀리면 그 자리에 장면이 온다. 개인 엔딩 A·B는 '엔딩 읽기'를 눌러야 넘어간다
    }
    if (d.act === 'abdone') { st.v.abok = true; save(); render(); return; }
    if (d.clear) { clearFrom(d.clear); view = 'read'; render(); return; }
    if (d.act === 'reset') { if (confirm('이번 판의 답을 모두 지우고 처음부터 할까요?')) { st = blank(); view = 'read'; render(); } return; }
  });
  // 앞의 답을 바꾸면, 그 뒤에만 쓰이던 답은 그대로 두되 현재 위치가 범위를 넘지 않게
  // 답 고치기: 그 답을 지우면 그 자리에서 다시 묻는다
  function clearFrom(f) {
    delete st.v[f]; if (f === 'star' || f === 'sky' || f === 'gaudi') delete st.v.abok;
    var P = plan(); for (var i = 0; i < P.length; i++) if (P[i].k === 'q') { st.pos = i; break; }
    save();
  }
  function answersHTML() {
    var v = st.v, rows = [];
    if (v.vote) rows.push(['vote', '투표', VOTES.filter(function (x) { return x[0] === v.vote; })[0][1]]);
    ['og', 'star', 'sky', 'gaudi'].forEach(function (f) { if (v[f]) rows.push([f, ROLE_OF[f], v[f]]); });
    ASK.forEach(function (k) { if (v[k] != null) rows.push([k, CARDS[k] ? CARDS[k] + ' 카드' : '보안 폴더', k === 'sec' ? (v[k] ? '열었음' : '안 열었음') : (v[k] ? '공개' : '비공개')]); });
    if (!rows.length) return '';
    return '<div class="answers"><div class="lbl">이번 판의 답 · 잘못 골랐으면 눌러 다시 고르세요</div>' +
      rows.map(function (r) { return '<button data-clear="' + r[0] + '">' + esc(r[1]) + ' <b>' + esc(r[2]) + '</b></button>'; }).join('') + '</div>';
  }
  function trim() { var P = plan(); if (st.pos > P.length - 1) st.pos = P.length - 1; save(); }
  app.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target; if (f.dataset.form !== 'code') return;
    var v = readCode(f.code.value);
    if (!v) { toast('코드를 다시 확인해 주세요'); return; }
    st = blank(); st.v = v; st.from = makeCodeFrom(v); st.pos = 1; view = 'toc'; render(); toast('결과를 불러왔습니다. 내 인물을 고르세요');
  });
  function makeCodeFrom(v) { var keep = st.v; st.v = v; var c = makeCode(); st.v = keep; return c; }
  function copy(text) {
    var ok = function () { toast('복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { prompt('복사하세요', text); });
    else prompt('복사하세요', text);
  }
  document.addEventListener('keydown', function (e) {
    if (view !== 'read' || /INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
    if (e.key === 'ArrowRight') { var n = app.querySelector('[data-go="1"].pri'); if (n && !n.disabled) n.click(); }
    if (e.key === 'ArrowLeft') { var p = app.querySelector('[data-go="-1"]'); if (p && !p.disabled) p.click(); }
  });

  // 주소로 결과 코드 받기: …/ending/#c=KN-XXXXXXX
  var m = location.hash.match(/c=([0-9A-Za-z-]+)/);
  if (m) {
    var v0 = readCode(m[1]);
    if (v0) { var me = st.me; st = blank(); st.v = v0; st.me = me; st.from = makeCodeFrom(v0); st.pos = 1; view = 'toc'; }
    history.replaceState(null, '', location.pathname + location.search);
  }
  render();
})();

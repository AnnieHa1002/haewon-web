/* 꺼지지 않는 이름 · 4막 사이트 — 해시 라우팅 SPA. 서버·네트워크 없이 file://에서도 돈다. */
(function () {
  'use strict';
  window.__hwErr = [];
  window.addEventListener('error', function (e) { window.__hwErr.push(String(e.message || e)); });

  // ── 설정 ────────────────────────────────────────────────
  // 잘못 입력 몇 번이면 잠깐 막을지
  var LOCK_TRIES = 5, LOCK_SECONDS = 30;
  var PAGE = 15;

  // ── 데이터 ──────────────────────────────────────────────
  var D = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(window.HW_DATA), function (c) { return c.charCodeAt(0); })));
  var POST = {}, SITE = {};
  D.posts.forEach(function (p) { POST[p.id] = p; });
  D.sites.forEach(function (s) { SITE[s.id] = s; });
  // 메뉴에 없는 게시판(설명에 '메뉴에 없'): 메뉴와 '전체' 목록·검색에서 빼고 주소로만 들어간다
  var HIDDEN = {};
  Object.keys(D.boards).forEach(function (s) { D.boards[s].forEach(function (b) { if (/메뉴에 없/.test(b.desc)) HIDDEN[s + '/' + b.name] = 1; }); });
  var NOW = D.now;
  // 글ID → 사진 파일 (assets/photos.js). 없으면 사진 설명 글로 대신한다
  var PHOTO = window.HW_PHOTOS || {};
  // 프로필 사진 (제작 에셋). 없는 계정은 글자로만 보인다
  var AVATAR = {
    next_stop: 'img/avatar/next_stop.png', kicho_gongsa: 'img/avatar/kicho_gongsa.png', late_letter: 'img/avatar/late_letter.png',
    nare_nowhere: 'img/avatar/nare_nowhere.png', nare_teacher: 'img/avatar/nare_nowhere.png',
    wiro_cha: 'img/avatar/wiro.png', wiro_c: 'img/avatar/wiro.png',
    dadokim_sms: 'img/brand/dadokim_color.png', geumbangul_sms: 'img/brand/geumbangul_color.png',
    baram_dad: 'img/avatar/baram_dad.jpg', haneul_mideum: 'img/avatar/haneul_mideum.jpg', eunhye_song: 'img/avatar/eunhye_song.jpg',
    // 엑스트라 중 특색 있는 몇 명 (Unsplash)
    letter_star: 'img/avatar/letter_star.jpg',
    rain_sound: 'img/avatar/rain_sound.jpg',
    nyang_jipsa: 'img/avatar/nyang_jipsa.jpg',
    photo_kang: 'img/avatar/photo_kang.jpg',
    haebaragi_kim: 'img/avatar/haebaragi_kim.jpg',
    go3: 'img/avatar/go3.jpg',
    lotus: 'img/avatar/lotus.jpg',
    forget_now: 'img/avatar/forget_now.jpg',
    yoonha_mom: 'img/avatar/yoonha_mom.jpg',
    alone_rice: 'img/avatar/alone_rice.jpg',
    dream_daughter: 'img/avatar/dream_daughter.jpg',
    widow_kim: 'img/avatar/widow_kim.jpg',
    jimin_mint: 'img/avatar/jimin_mint.jpg'
  };
  // 프로필 사진이 없는 계정은 기본 프로필(사람 실루엣). 바탕색만 계정마다 다르다
  var AV_BLANK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9.2" r="4.3"/><path d="M3.6 23c.9-5 4.5-7.6 8.4-7.6s7.5 2.6 8.4 7.6z"/></svg>';
  function av(id) {
    if (AVATAR[id]) return '<img class="av" src="' + AVATAR[id] + '" alt="">';
    var h = +hash(String(id));
    return '<span class="av av-blank" style="background:hsl(' + (h % 360) + ' ' + (h % 3 ? 14 : 22) + '% ' + (78 + h % 9) + '%)">' + AV_BLANK + '</span>';
  }

  // ── 상태 (로그인·잠금 해제). 저장소가 막혀도 메모리로 돈다 ────
  var KEY = 'hw4-state';
  var mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { mem = {}; }
    mem.sess = mem.sess || {}; mem.open = mem.open || {}; mem.fail = mem.fail || {}; mem.like = mem.like || {};
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 메모리만 */ } }
  var st = load();
  // 로그인은 휴대폰마다 따로 (같은 기기에서 다른 휴대폰을 열어도 섞이지 않게). 휴대폰 밖은 공통
  function skey(site, dev) { dev = dev === undefined ? curPhone : dev; return dev ? dev + '|' + site : site; }
  function sess(site) { return st.sess[skey(site)] || null; }
  function isOpen(dev) { return !!st.open[dev]; }

  // ── 유틸 ────────────────────────────────────────────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(str, seed) {
    var h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
    for (var i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return String(4294967296 * (2097151 & h2) + (h1 >>> 0));
  }
  function check(key, value) { return hash(D.auth.salt + ':' + key + ':' + String(value).trim().toLowerCase()); }
  function nick(id) { var u = D.users[id]; return u ? u.n : id; }
  function num(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function ymd(d, sep) { sep = sep || '.'; return d.slice(0, 10).split('-').join(sep); }
  function short(d) { return d.slice(2, 10).split('-').join('.'); }
  function hm(d) { return d.slice(11, 16); }
  function when(d) { return ymd(d) + ' ' + hm(d); }
  function kdate(d) {
    var dt = new Date(d.slice(0, 10) + 'T00:00:00');
    return dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 ' + '일월화수목금토'[dt.getDay()] + '요일';
  }
  function ampm(d) { var h = +d.slice(11, 13), m = d.slice(14, 16); return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + m; }
  function href() { return '#/' + Array.prototype.map.call(arguments, encodeURIComponent).join('/'); }
  function qs(o) { var a = []; for (var k in o) if (o[k] !== '' && o[k] != null) a.push(k + '=' + encodeURIComponent(o[k])); return a.length ? '?' + a.join('&') : ''; }
  function excerpt(x, n) { x = x.replace(/⟦작가⟧/g, '(작가 글 들어갈 자리)').replace(/\[(사진|캡처)[^\]]*\]/g, '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; }
  function tint(id, s, l) { return 'hsl(' + (+hash(id) % 360) + ' ' + (s || 28) + '% ' + (l || 78) + '%)'; }

  var toastT;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  // 본문: 빈 줄로 문단, [사진: …]·[캡처: …] 줄은 사진 자리로, ----- 줄은 구분선으로
  function rich(x, id, withPhotoDescription) {
    var used = false;
    var out = [], para = [];
    function flush() { if (para.length) { out.push('<p>' + para.join('<br>') + '</p>'); para = []; } }
    x.split('\n').forEach(function (line) {
      var t = line.trim(), m = t.match(/^\[(사진|캡처)\s*[:：]?\s*([\s\S]*?)\]$/);
      if (!t) { flush(); return; }
      if (t === '⟦작가⟧') { flush(); out.push('<p><span class="tbd">작가 글 들어갈 자리</span></p>'); return; }
      if (m) {
        flush();
        if (id && PHOTO[id] && !used) {
          used = true;
          out.push('<figure class="ph-img"><img src="' + esc(PHOTO[id]) + '" alt="' + esc(m[2]) + '" loading="lazy"></figure>');
          if (withPhotoDescription && m[2]) {
            out.push('<details class="photo-description" open><summary>사진 설명</summary><p>' + esc(m[2]) + '</p></details>');
          }
        }
        else out.push('<figure class="ph"><span class="ph-k">' + m[1] + '</span>' + esc(m[2]) + '</figure>');
        return;
      }
      if (/^[-―─]{3,}.*[-―─]{3,}$/.test(t)) { flush(); out.push('<div class="rule">' + esc(t.replace(/[-―─]/g, '').trim()) + '</div>'); return; }
      para.push(esc(line));
    });
    flush();
    // [사진] 줄이 없는 글에 붙인 사진은 본문 맨 위에 둔다
    if (id && PHOTO[id] && !used) out.unshift('<figure class="ph-img"><img src="' + esc(PHOTO[id]) + '" alt="" loading="lazy"></figure>');
    return out.join('');
  }

  // ── 공개 조건 ───────────────────────────────────────────
  function acctSite(a) { var x = D.auth.accounts[a]; return x ? x.s : (D.users[a] ? D.users[a].s : null); }
  function asOwner(a) { return sess(acctSite(a)) === a; }
  // 원문 표시 구분선 앞까지가 공개 부분
  function splitOrig(x) {
    var lines = x.split('\n'), i = lines.findIndex(function (l) { return /원문/.test(l) && /로그인/.test(l); });
    return i < 0 ? { pub: x, all: x } : { pub: lines.slice(0, i).join('\n').trim(), all: x };
  }
  var DRAFT_RE = /^\((임시저장|보관함|비공개)\)/;
  // 게시글 상태: show(그대로) · draft(목록에서 숨김) · secret(자물쇠 흔적) · blind · del
  function postState(p) {
    var c = p.c;
    switch (c.t) {
      case 'pub': return { k: 'show', body: p.x };
      case 'vault': return isOpen(c.d) ? { k: 'show', body: p.x } : { k: 'draft' };
      case 'acct':
        if (asOwner(c.a)) return { k: 'show', body: p.x, mine: true, label: DRAFT_RE.test(p.t) ? '' : '비밀글' };
        return DRAFT_RE.test(p.t) ? { k: 'draft' } : { k: 'secret' };
      case 'delorig': {
        var sp = splitOrig(p.x);
        return asOwner(c.a) ? { k: 'show', body: sp.all, mine: true, label: '임시조치' } : { k: 'show', body: sp.pub, dim: true };
      }
      case 'blindorig':
        return asOwner(c.a) ? { k: 'show', body: p.x, mine: true, label: '블라인드' } : { k: 'blind' };
      case 'blind': return { k: 'blind' };
      case 'del': return { k: 'del' };
    }
    return { k: 'show', body: p.x };
  }
  var BLIND_MSG = '신고 누적으로 블라인드 처리된 게시물입니다.';
  var SECRET_MSG = '비밀글입니다.';
  function titleOf(p, s) {
    if (s.k === 'blind') return BLIND_MSG;
    if (s.k === 'secret') return SECRET_MSG;
    if (s.k === 'del') return p.t || '삭제된 게시물입니다.';
    return p.t;
  }

  function sitePosts(site, board) {
    return D.posts.filter(function (p) { return p.s === site && (board ? p.b === board : !HIDDEN[p.s + '/' + p.b]); })
      .map(function (p) { return { p: p, s: postState(p) }; })
      .filter(function (o) { return o.s.k !== 'draft'; })
      .sort(function (a, b) { return a.p.d < b.p.d ? 1 : a.p.d > b.p.d ? -1 : 0; });
  }
  function commentsOf(p) { return D.comments[p.id] || []; }
  function commentCount(p, s) { return (s.k === 'secret') ? 0 : commentsOf(p).length; }

  // ── 광고 ────────────────────────────────────────────────
  var AD_POS = {
    '상단 배너': 'top', '상단': 'top', '메인 배너': 'top', '상단 고정': 'top', '사내 배너': 'top',
    '글 사이': 'mid', '기사 사이': 'mid', '피드 사이 (스폰서)': 'mid', '피드 사이': 'mid',
    '하단': 'bottom', '로그인 화면': 'login'
  };
  // 노출 기간이 끝난 뒤의 처리: cache = 캐시된 배너가 가끔, halt = '광고 송출 중단' 빈 칸
  var AD_AFTER = { 'AD-01': 'cache', 'AD-17': 'cache', 'AD-08': 'halt' };
  function adPhase(ad, d) {
    var per = ad.per, ym = d.slice(0, 7);
    if (per === '상시') return 'on';
    var mm = per.match(/^매년\s*(\d+)월/);
    if (mm) return (+d.slice(5, 7) === +mm[1]) ? 'on' : 'off';
    var ab = per.split('~').map(function (s) { return s.trim(); }), a = ab[0], b = ab[1] || ab[0];
    var lo = a.length === 4 ? a + '-01' : a, hi = b.length === 4 ? b + '-12' : b;
    return ym < lo ? 'before' : ym > hi ? 'after' : 'on';
  }
  function adLink(ad) {
    var m = ad.link.match(/^(S\d+)(?:\s+(.+))?$/);
    if (!m || /아님/.test(ad.link)) return '';
    var site = m[1], b = m[2];
    if (!b) return href(site);
    var board = (D.boards[site] || []).find(function (x) { return x.name === b || x.name.indexOf(b) === 0; });
    return board ? href(site, 'b', board.name) : href(site);
  }
  // 광고주별 꾸밈: 색, 로고, 사진, 버튼, 덧붙임 문구
  var AD_BRAND = [
    [/천명/, '#0b4fa8', 'img/brand/cheonmyeong_mark.png'], [/도원화학/, '#2b4c7e', 'img/brand/dowon_color.png'],
    [/금방울당/, '#a50f0f', 'img/brand/geumbangul_color.png'], [/다독임/, '#5c7f63', 'img/brand/dadokim_color.png'],
    [/정신건강복지센터/, '#2e7d32', ''], [/법무법인/, '#2f3542', ''], [/추모공원/, '#6b7a55', ''],
    [/카페거리/, '#c2410c', ''], [/오피스텔/, '#334155', ''], [/이직/, '#6d28d9', '']
  ];
  var AD_LOOK = {
    'AD-01': ['img/ad/tower.jpg', '분양 문의', '전용 59~84㎡ · 옥상 정원 · 구도심 역세권 · 즉시 입주'],
    'AD-02': ['img/ad/plant.jpg', '도원화학 알아보기', '1997년부터 해원공단 · 무재해 2,000일'],
    'AD-03': ['img/S6-SHOP-001.jpg', '상담 예약', '가신 분 생각에 숨이 막히는 밤, 한 대 피우십시오'],
    'AD-04': ['img/ad/together.jpg', '☎ 109 바로 걸기', '24시간 · 무료 · 비밀 보장'],
    'AD-05': ['img/brand/dajeong_ibyeol.png', '참여 신청', '7월 24일(목) 저녁 7시 · 다독임 4층 다목적실'],
    'AD-06': ['', '함께하기', '지역 아동센터와 함께하는 하루, 아이들의 내일을 짓습니다'],
    'AD-07': ['img/ad/market.jpg', '셀러 신청', '매주 토·일 오후 1시~7시 · 카페거리 광장'],
    'AD-08': ['img/ad/cranes.jpg', '천명건설 실적', '1987 창립 · 해원대교 · 천명타워'],
    'AD-09': ['img/ad/lab.jpg', '채용 공고 보기', '생산·연구 정규직 · 기숙사 제공 · 지역 인재 우대'],
    'AD-10': ['img/ad/justice.jpg', '무료 상담', '착수금 0원 · 승소 후 정산 · 유족 상담 전담팀'],
    'AD-11': ['img/ad/flowers.jpg', '봉안당 둘러보기', '사계절 꽃이 피는 언덕 · 해원 솔바람 추모공원'],
    'AD-12': ['img/brand/geumbangul_banner.png', '상담 예약', '을사년 삼재 · 신년 운세 · 부적'],
    'AD-13': ['img/S6-SHOP-003.jpg', '특가 보기', '망향 한 상자 · 정화유 100ml · 7월 칠성기도 회원 한정'],
    'AD-14': ['', '자세히', '천명건설이 구름재 기도터의 길과 축대를 다시 놓습니다'],
    'AD-17': ['img/ad/tower.jpg', '옥상 정원 둘러보기', '12층 옥탑 커뮤니티 · 2019 리모델링'],
    'AD-18': ['img/ad/plant.jpg', '파트너사 소개', '산업 부산물 위탁 처리 · 공정 세척'],
    'AD-19': ['img/ad/site.jpg', '지원하기', '현장 실습 8주 · 우수 인턴 정규직 전환'],
    'AD-20': ['img/ad/engineer.jpg', '지원하기', '3조 2교대 · 기숙사 · 통근 버스'],
    'AD-21': ['img/ad/apartment.jpg', '분양 문의', '해원역 도보 3분 · 원룸·투룸 · 직장인 중도금 무이자'],
    'AD-22': ['img/ad/office.jpg', '무료로 시작', '내 연봉, 업계 평균과 비교해 보세요'],
    'AD-25': ['', '지원 창구 안내', '피해 접수: 천명빌딩 1층 · 평일 9시~18시'],
    'AD-26': ['img/ad/engineer.jpg', '수상 소식', '해원시 안전문화 대상 · 무재해 사업장']
  };
  function adBrand(who) { for (var i = 0; i < AD_BRAND.length; i++) if (AD_BRAND[i][0].test(who)) return AD_BRAND[i]; return [null, '#5a4a20', '']; }
  function adHTML(ad, cls, halted) {
    if (halted) return '<div class="ad ad-halt ' + (cls || '') + '"><span>광고 송출 중단</span></div>';
    var link = adLink(ad), br = adBrand(ad.who), lk = AD_LOOK[ad.id] || ['', '자세히', ''];
    var parts = ad.x.split('·'), head = parts[0].trim(), sub = parts.slice(1).join('·').trim();
    var badge = /정신건강|보건/.test(ad.who) ? '공익' : ad.pos.indexOf('스폰서') >= 0 ? 'Sponsored' : 'AD';
    var logo = br[2] ? '<img class="ad-logo" src="' + br[2] + '" alt="">' : '';
    var img = lk[0] ? '<span class="ad-img' + (/brand\//.test(lk[0]) ? ' contain' : '') + '" style="background-image:url(&quot;' + lk[0] + '&quot;)"></span>' : '';
    return '<a class="ad ad-card ' + (img ? 'has-img ' : 'no-img ') + (cls || '') + '" style="--ad:' + br[1] + '" ' + (link ? 'href="' + link + '"' : 'data-ext="1"') + '>' + img +
      '<span class="ad-body"><span class="ad-meta"><span class="ad-badge">' + badge + '</span>' + logo + '<span class="ad-who">' + esc(ad.who) + '</span></span>' +
      '<b class="ad-h">' + esc(head) + '</b>' + (sub ? '<span class="ad-s">' + esc(sub) + '</span>' : '') + (lk[2] ? '<span class="ad-x">' + esc(lk[2]) + '</span>' : '') +
      '<span class="ad-cta">' + esc(lk[1]) + ' ›</span></span></a>';
  }
  // pos: top|mid|bottom|login, d: 그 화면의 시점
  function adsFor(site, pos, d, seed) {
    var out = [];
    D.ads.forEach(function (ad) {
      if (ad.s !== site || AD_POS[ad.pos] !== pos) return;
      var ph = adPhase(ad, d);
      if (ph === 'on') out.push({ ad: ad });
      else if (ph === 'after' && AD_AFTER[ad.id] === 'halt') out.push({ ad: ad, halted: true });
      else if (ph === 'after' && AD_AFTER[ad.id] === 'cache' && (+hash(seed + ad.id) % 2 === 0)) out.push({ ad: ad, cached: true });
    });
    return out;
  }
  function adSlot(site, pos, d, seed, cls) {
    return adsFor(site, pos, d, seed || location.hash).map(function (o) { return adHTML(o.ad, (cls || '') + ' ad-' + pos + (o.cached ? ' ad-cached' : ''), o.halted); }).join('');
  }
  // 목록 사이사이에 끼울 광고
  function withMidAds(site, items, every, seed) {
    var mids = adsFor(site, 'mid', NOW, seed || location.hash);
    if (!mids.length) return items.join('');
    var out = [], k = 0;
    items.forEach(function (it, i) {
      out.push(it);
      if ((i + 1) % every === 0 && i < items.length - 1) { var o = mids[k++ % mids.length]; out.push('<li class="ad-row">' + adHTML(o.ad, 'ad-mid' + (o.cached ? ' ad-cached' : ''), o.halted) + '</li>'); }
    });
    return out.join('');
  }

  // ── 공통 조각 ───────────────────────────────────────────
  function pager(total, page, base, q) {
    var n = Math.ceil(total / PAGE);
    if (n <= 1) return '';
    var h = '<nav class="pager">';
    for (var i = 1; i <= n; i++) {
      var o = {}; for (var k in q) o[k] = q[k]; o.p = i > 1 ? i : '';
      h += i === page ? '<b>' + i + '</b>' : '<a href="' + base + qs(o) + '">' + i + '</a>';
    }
    return h + '</nav>';
  }
  function slice(list, page) { return list.slice((page - 1) * PAGE, page * PAGE); }
  function commentsHTML(p, opt) {
    opt = opt || {};
    var list = commentsOf(p);
    if (!list.length) return opt.empty ? '<div class="cm-empty">' + opt.empty + '</div>' : '';
    var byId = {}, roots = [], kids = {};
    list.forEach(function (c) { byId[c.id] = c; });
    list.forEach(function (c) {
      var r = c.r && byId[c.r] ? c.r : null;
      while (r && byId[r].r && byId[byId[r].r]) r = byId[r].r;
      if (r) (kids[r] = kids[r] || []).push(c); else roots.push(c);
    });
    function one(c, reply) {
      var who = opt.anon ? nick(c.a) : av(c.a) + '<a href="' + href(p.s, 'u', c.a) + '">' + esc(nick(c.a)) + '</a>';
      if (c.a === p.a && opt.op) who += ' <span class="op">' + opt.op + '</span>';
      return '<li class="cm' + (reply ? ' re' : '') + '"><div class="cm-h">' + (reply ? '<span class="re-mark">ㄴ</span>' : '') + '<span class="cm-who">' + who + '</span><span class="cm-d">' + (opt.date ? opt.date(c.d) : when(c.d)) + '</span></div><div class="cm-x">' + esc(c.x).replace(/\n/g, '<br>') + '</div></li>';
    }
    var h = '<div class="cms"><div class="cms-h">' + (opt.label || '댓글') + ' <b>' + list.length + '</b></div><ul>';
    roots.forEach(function (c) { h += one(c); (kids[c.id] || []).forEach(function (k) { h += one(k, true); }); });
    return h + '</ul></div>';
  }
  function lockBox(site, msg, extra) {
    return '<div class="lockbox"><div class="lk-i">🔒</div><div class="lk-m">' + msg + '</div>' +
      (site ? '<a class="btn" href="' + href(site, 'login') + qs({ next: location.hash.slice(1) }) + '">로그인</a>' : '') + (extra || '') + '</div>';
  }
  function searchForm(site, q, ph) {
    return '<form class="search" data-site="' + site + '"><input name="q" type="search" value="' + esc(q || '') + '" placeholder="' + (ph || '검색어') + '" enterkeyhint="search"><button>검색</button></form>';
  }
  // 검색: 낱말 단위로 찾는다. 제목·본문·닉네임에 게시판 이름과 날짜(2023-07-18 / 2023.7.18 / 2023년 7월 18일)도 넣는다.
  // 낱말이 하나라도 든 글을 다 보여 주되, 모든 낱말이 든 글이 먼저 오고 그다음 많이 든 순서
  function searchText(o) {
    var p = o.p, d = p.d.slice(0, 10), y = d.slice(0, 4), m = +d.slice(5, 7), dd = +d.slice(8, 10);
    var meta = [p.b, nick(p.a), p.a, (p.c.kw || []).join(' '), d, ymd(d), y + '.' + m + '.' + dd, y + '년 ' + m + '월 ' + dd + '일', y + '년', m + '월 ' + dd + '일'].join('\n');
    var body = o.s.k === 'show' ? p.t + '\n' + o.s.body : titleOf(p, o.s);
    return (body + '\n' + meta).toLowerCase();
  }
  function searchHits(site, q) {
    var words = q.toLowerCase().replace(/[‘’“”"',·]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var hits = [];
    sitePosts(site).forEach(function (o, i) {
      if (o.s.k === 'secret') return;
      var text = searchText(o), flat = text.replace(/\s+/g, ''), n = 0;
      words.forEach(function (w) { if (text.indexOf(w) >= 0 || flat.indexOf(w) >= 0) n++; });
      if (!n && flat.indexOf(words.join('')) >= 0) n = words.length; // '고객의소리'처럼 붙여 쓴 경우
      if (n) hits.push({ o: o, n: n, i: i });
    });
    return hits.sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (h) { return h.o; });
  }

  // 로그인 폼 (사이트 공통)
  function loginForm(site, opt) {
    opt = opt || {};
    var me = sess(site), cur = '';
    if (me) {
      cur = '<div class="login-box"><p><b>' + esc(nick(me)) + '</b> (' + esc(me) + ') 님으로 로그인되어 있습니다.</p>' +
        '<a class="btn" href="' + href(site, 'me') + '">' + (opt.mine || '내 글') + '</a> <button class="btn ghost" data-act="logout" data-site="' + site + '">로그아웃</button></div>';
      opt.head = '<h2>다른 계정으로 로그인</h2>';
    }
    return cur + '<form class="login-box" data-login="' + site + '" data-next="' + esc(opt.next || '') + '">' +
      (opt.head || '<h2>로그인</h2>') +
      '<label>' + (opt.idLabel || '아이디') + '<input name="id" autocomplete="off" autocapitalize="off" spellcheck="false"></label>' +
      '<label>' + (opt.pwLabel || '비밀번호') + '<input name="pw" type="password" autocomplete="off"></label>' +
      '<button class="btn">로그인</button><p class="login-err" hidden></p>' + (opt.foot || '') + '</form>';
  }
  function tryLogin(site, id, pw) {
    id = id.trim();
    var acct = D.auth.accounts[id] || D.auth.accounts[Object.keys(D.auth.accounts).find(function (k) { return k.toLowerCase() === id.toLowerCase(); })];
    if (acct) id = Object.keys(D.auth.accounts).find(function (k) { return D.auth.accounts[k] === acct; });
    if (!acct || acct.s !== site || [].concat(acct.h).indexOf(check(id, pw)) < 0) return false;
    st.sess[skey(site)] = id; save();
    return true;
  }

  // 쪽지·DM: 로그인한 계정이 보내거나 받은 것
  function threads(site, me) {
    var by = {};
    D.messages.forEach(function (m) {
      if (m.s !== site || (m.f !== me && m.to !== me)) return;
      var other = m.f === me ? m.to : m.f;
      (by[other] = by[other] || []).push(m);
    });
    return Object.keys(by).map(function (k) { return { who: k, list: by[k], last: by[k][by[k].length - 1] }; })
      .sort(function (a, b) { return a.last.d < b.last.d ? 1 : -1; });
  }

  // ── 허브 ────────────────────────────────────────────────
  var APPS = [
    { r: 'S1', label: '남은자리', ic: '🕯', bg: '#56635a', img: 'img/brand/namunjari_color.png' },
    { r: 'S5', label: '해원일보', ic: '報', bg: '#163a6b' },
    { r: 'S9', label: '사원증', ic: '▣', bg: '#e8344e' },
    { r: 'S8', label: '천명그룹', ic: '天', bg: '#0b4fa8', img: 'img/brand/cheonmyeong_mark.png' },
    { r: 'S4', label: '한컷', ic: '◎', bg: 'linear-gradient(135deg,#f7b267,#e05780 60%,#7b5ce0)', img: 'img/brand/hancut_mark.png' },
    { r: 'S6', label: '금방울당', ic: '🔔', bg: '#a50f0f', img: 'img/brand/geumbangul_color.png', dark: true },
    { r: 'S11', label: '하루글', ic: '✎', bg: '#8a9a6e', img: 'img/brand/harugl_color.png' },
    { r: 'S7', label: '도원 사내망', ic: 'DW', bg: '#2b4c7e', img: 'img/brand/dowon_color.png', lock: function () { return !sess('S7'); } }
  ];
  // 송은혜의 휴대폰(#/S2)과 이다음의 휴대폰(#/S3)은 허브에 두지 않는다. 카드의 QR로만 들어간다.
  // 허브는 진행 카드 D-1(4 휴대폰)의 QR로 연다: 주소창과 사이트. 인물별 휴대폰은 각자 다른 주소(설정지)로만 들어간다
  function hub() {
    document.title = '홈';
    var h = '<div class="hub"><div class="hub-clock"><b>' + hm(NOW) + '</b><span>' + kdate(NOW) + '</span></div>' +
      addrBar('') + '<div class="hub-grid">';
    APPS.forEach(function (a) {
      h += '<a class="app" href="#/' + a.r + '"><span class="app-ic' + (a.img ? ' logo' + (a.dark ? ' dark' : '') : '') + '" style="background:' + (a.img ? (a.dark ? a.bg : '#fff') : a.bg) + '">' + (a.img ? '<img src="' + a.img + '" alt="">' : a.ic) +
        (a.lock && a.lock() ? '<i class="app-lock">🔒</i>' : '') + '</span><span class="app-l">' + a.label + '</span></a>';
    });
    h += '</div><button class="hub-reset" data-act="reset">기록 지우기</button></div>';
    return { html: h, skin: 'hub' };
  }

  // ── S1 남은자리 ─────────────────────────────────────────
  var S1_TAG = { '공지': '공지', '자유게시판': '자유', '천명타워 유족방': '천명타워', '잊어도 될까요': '토론', '산재·사고 유족방': '산재' };
  function s1Shell(active, body, title) {
    var me = sess('S1');
    var h = '<header class="s1-h"><a class="s1-logo" href="#/S1"><img src="img/brand/namunjari_white.png" alt=""><span>남은자리<small>떠난 사람의 자리를 지키는 사람들</small></span></a>' +
      '<a class="s1-acct" href="' + href('S1', me ? 'me' : 'login') + '">' + (me ? esc(nick(me)) + ' 님' : '로그인') + '</a></header>' +
      '<nav class="s1-tabs" aria-label="남은자리 게시판"><a href="#/S1"' + (active === '' ? ' aria-current="page"' : '') + '>전체글</a>';
    D.boards.S1.forEach(function (b) { h += '<a href="' + href('S1', 'b', b.name) + '"' + (active === b.name ? ' aria-current="page"' : '') + '>' + esc(b.name) + '</a>'; });
    h += '<a href="' + href('S1', 'msg') + '"' + (active === 'msg' ? ' aria-current="page"' : '') + '>쪽지함</a></nav>' +
      adSlot('S1', 'top', NOW, active);
    return { html: h + '<main class="s1-main">' + body + '</main>' + adSlot('S1', 'bottom', NOW) + '<footer class="s1-f">남은자리 · 운영 남은자리지기 · 회원 ' + num(3184) + '명<br>고인과 유족을 평가하는 글은 경고 없이 삭제됩니다.</footer>', title: title || '남은자리' };
  }
  function s1Row(o, withTag) {
    var p = o.p, s = o.s, t = titleOf(p, s), cc = commentCount(p, s);
    var cls = s.k === 'blind' || s.k === 'del' ? ' dim' : s.k === 'secret' ? ' secret' : '';
    return '<li class="s1-row' + cls + '"><a href="' + href('S1', 'p', p.id) + '">' +
      '<div class="s1-t">' + (withTag ? '<span class="hd">[' + S1_TAG[p.b] + ']</span> ' : '') + (s.k === 'secret' ? '🔒 ' : '') + esc(t) +
      (s.label ? ' <span class="lbl">' + s.label + '</span>' : '') + (cc ? ' <b class="cc">[' + cc + ']</b>' : '') + '</div>' +
      '<div class="s1-m">' + esc(nick(p.a)) + ' · ' + short(p.d) + (s.k === 'show' ? ' · 조회 ' + num(p.v) + ' · 추천 ' + num(p.l) : '') + '</div></a></li>';
  }
  function s1List(board, q) {
    var page = +q.p || 1, all = sitePosts('S1', board);
    var pinned = '';
    if (!board) {
      pinned = '<ul class="s1-pin">' + all.filter(function (o) { return o.p.b === '공지'; }).slice(0, 2).map(function (o) {
        return '<li><a href="' + href('S1', 'p', o.p.id) + '"><span class="pin">공지</span>' + esc(o.p.t) + '</a></li>';
      }).join('') + '</ul>';
      all = all.filter(function (o) { return o.p.b !== '공지'; });
    }
    var desc = board ? (D.boards.S1.find(function (b) { return b.name === board; }) || {}).desc : '';
    var rows = slice(all, page).map(function (o) { return s1Row(o, !board); });
    var body = '<h1 class="s1-board-title">' + esc(board || '전체글') + '</h1>' +
      (desc ? '<p class="bdesc">' + esc(desc) + '</p>' : '') + pinned + '<ul class="s1-list">' + withMidAds('S1', rows, 6, board + page) + '</ul>' +
      pager(all.length, page, board ? href('S1', 'b', board) : '#/S1', {}) + searchForm('S1', '', '제목·내용·닉네임');
    return s1Shell(board || '', body, board || '남은자리');
  }
  function s1Post(p) {
    var s = postState(p);
    if (s.k === 'draft') return s1Shell(p.b, lockBox('S1', '작성자만 볼 수 있는 글입니다.'));
    var head = '<div class="s1-ph"><div class="crumb"><a href="' + href('S1', 'b', p.b) + '">' + esc(p.b) + '</a></div><h1>' + (s.k === 'secret' ? '🔒 ' : '') + esc(titleOf(p, s)) + '</h1>' +
      '<div class="s1-pm">' + av(p.a) + '<a href="' + href('S1', 'u', p.a) + '">' + esc(nick(p.a)) + '</a> · ' + when(p.d) + (s.k === 'show' ? ' · 조회 ' + num(p.v) : '') + '</div></div>';
    var body;
    if (s.k === 'secret') body = lockBox('S1', '비밀글입니다. 작성자만 볼 수 있습니다.');
    else if (s.k === 'blind') body = '<div class="blind">' + BLIND_MSG + '<small>운영 원칙에 따라 게시물이 가려졌습니다.</small></div>';
    else if (s.k === 'del') body = '<div class="blind">삭제된 게시물입니다.</div>';
    else body = '<article class="post-x' + (s.dim ? ' dim' : '') + '">' + rich(s.body, p.id) + '</article>' + (s.k === 'show' ? s1Act(p) : '');
    var mid = adsFor('S1', 'mid', p.d, p.id)[0];
    return s1Shell(p.b, head + body + (mid ? adHTML(mid.ad, 'ad-mid' + (mid.cached ? ' ad-cached' : ''), mid.halted) : '') +
      (s.k === 'secret' ? '' : commentsHTML(p, { op: '글쓴이' })), p.t);
  }

  // 좋아요·공유 줄. 좋아요는 이 기기에만 남는다 (허브 '기록 지우기'로 지워짐)
  function s1Act(p) {
    var on = !!st.like[p.id];
    return '<div class="s1-act"><button class="s1-like' + (on ? ' on' : '') + '" data-act="like" data-id="' + esc(p.id) + '" data-n="' + p.l + '" aria-pressed="' + on + '">' +
      '<i>' + (on ? '♥' : '♡') + '</i>좋아요 <b>' + num(p.l + (on ? 1 : 0)) + '</b></button>' +
      '<button class="s1-share" data-act="share"><i>↗</i>공유</button></div>';
  }
  function shareSheet() {
    if (document.querySelector('.sheet-bg')) return;
    var d = document.createElement('div'); d.className = 'sheet-bg';
    d.innerHTML = '<div class="sheet" role="dialog" aria-label="공유하기"><b>공유하기</b><div class="sheet-row">' +
      '<button data-act="share-copy"><i>🔗</i>링크 복사</button><button data-act="share-app"><i class="sh-doran">💬</i>도란</button>' +
      '<button data-act="share-app"><i class="sh-sms">✉</i>문자</button></div><button class="sheet-x" data-act="share-close">닫기</button></div>';
    document.body.appendChild(d);
  }
  function closeSheet() { var d = document.querySelector('.sheet-bg'); if (d) d.remove(); }

  // ── 사이트별 껍데기 레지스트리 ─────────────────────────
  var SK = {};
  SK.S1 = { list: s1List, post: s1Post, shell: s1Shell };

  // ── S5 해원일보 ─────────────────────────────────────────
  function s5Shell(active, body, d, title) {
    var edition = d || NOW;
    var h = '<header class="s5-h"><div class="s5-date"><time datetime="' + edition.slice(0, 10) + '">' + kdate(edition) + '</time>' +
      '<a href="' + href('S5', 'search') + '"' + (active === 'search' ? ' aria-current="page"' : '') + '>기사 검색</a></div>' +
      '<a class="s5-logo" href="#/S5"><img src="img/brand/haewon_ilbo_' + (edition < '2000' ? '1999' : '2023') + '.png" alt="해원일보"></a></header>' +
      '<nav class="tabs s5-tabs" aria-label="해원일보 지면"><a href="#/S5"' + (active === '' ? ' aria-current="page"' : '') + '>홈</a>';
    D.boards.S5.forEach(function (b) { h += '<a href="' + href('S5', 'b', b.name) + '"' + (active === b.name ? ' aria-current="page"' : '') + '>' + esc(b.name) + '</a>'; });
    h += '</nav>';
    h += adSlot('S5', 'top', d || NOW, active);
    return { html: h + '<main class="s5-main">' + body + '</main>' + adSlot('S5', 'bottom', NOW) + '<footer class="s5-f">해원일보 · 해원시 중앙로 12 · 등록번호 해원 가00031<br>© 해원일보. 무단 전재 및 재배포 금지</footer>', title: title || '해원일보' };
  }
  function s5Item(o, lead, summary) {
    var p = o.p, s = o.s, t = titleOf(p, s);
    if (s.k !== 'show') return '<li class="s5-it dim"><a href="' + href('S5', 'p', p.id) + '"><h3>' + esc(t) + '</h3><div class="s5-m">' + ymd(p.d) + '</div></a></li>';
    return '<li class="s5-it' + (lead ? ' lead' : '') + '"><a href="' + href('S5', 'p', p.id) + '"><h3>' + esc(t) + '</h3>' +
      (lead && PHOTO[p.id] ? '<img class="s5-lead-photo" src="' + esc(PHOTO[p.id]) + '" alt="">' : '') +
      (lead || summary ? '<p>' + esc(excerpt(s.body, 90)) + '</p>' : '') + '<div class="s5-m">' + esc(p.b) + ' · ' + ymd(p.d) + (commentCount(p, s) ? ' · 댓글 ' + commentCount(p, s) : '') + '</div></a></li>';
  }
  function s5List(board, q) {
    var page = +q.p || 1, all = sitePosts('S5', board);
    var rows = slice(all, page).map(function (o, i) { return s5Item(o, i === 0 && page === 1); });
    return s5Shell(board || '', '<h1 class="s5-sec">' + esc(board || '최신 기사') + '</h1>' +
      '<ul class="s5-list">' + withMidAds('S5', rows, 5, board + page) + '</ul>' + pager(all.length, page, board ? href('S5', 'b', board) : '#/S5', {}) + searchForm('S5', '', '기사 검색'));
  }
  function s5Search(q) {
    var term = q.q || '', year = q.y || '';
    var years = {};
    D.posts.forEach(function (p) { if (p.s === 'S5') years[p.d.slice(0, 4)] = 1; });
    var hits = term ? searchHits('S5', term) : sitePosts('S5');
    if (year) hits = hits.filter(function (o) { return o.p.d.slice(0, 4) === year; });
    var page = +q.p || 1;
    var chips = '<div class="chips"><a href="' + href('S5', 'search') + qs({ q: term }) + '"' + (!year ? ' class="on"' : '') + '>전체</a>' +
      Object.keys(years).sort().map(function (y) { return '<a href="' + href('S5', 'search') + qs({ q: term, y: y }) + '"' + (year === y ? ' class="on"' : '') + '>' + y + '</a>'; }).join('') + '</div>';
    var body = '<h2 class="s5-sec">기사 아카이브</h2><p class="bdesc">1999년 이후 해원일보 기사를 검색할 수 있습니다.</p>' +
      '<form class="search" data-site="S5" data-route="search"><input name="q" type="search" value="' + esc(term) + '" placeholder="예: 천명타워, 화재, 낙뢰" enterkeyhint="search"><input type="hidden" name="y" value="' + esc(year) + '"><button>검색</button></form>' + chips +
      '<p class="hits">' + (term ? '‘' + esc(term) + '’ ' : '') + '검색 결과 ' + hits.length + '건</p><ul class="s5-list">' + slice(hits, page).map(function (o) { return s5Item(o, false, true); }).join('') + '</ul>' +
      pager(hits.length, page, href('S5', 'search'), { q: term, y: year });
    return s5Shell('search', body);
  }
  function s5Post(p) {
    var s = postState(p);
    var body;
    if (s.k === 'blind' || s.k === 'del') body = '<div class="blind">' + BLIND_MSG + '<small>독자 기고 게시 원칙에 따라 노출이 중단되었습니다.</small></div>';
    else {
      var caption = p.id === 'S5-SOC-013' ? '[사진: 사고 현장 가림막 앞에 놓인 국화와 손편지.]\n\n' : '';
      body = '<article class="post-x s5-x">' + rich(caption + s.body, p.id) + '</article>';
    }
    var mid = adsFor('S5', 'mid', p.d, p.id);
    var h = '<div class="s5-ah"><div class="crumb"><a href="' + href('S5', 'b', p.b) + '">' + esc(p.b) + '</a></div><h1>' + esc(titleOf(p, s)) + '</h1><div class="s5-by">' + esc(nick(p.a)) + ' · 입력 ' + when(p.d) + '</div></div>' + body +
      (mid.length ? adHTML(mid[+hash(p.id) % mid.length].ad, 'ad-mid') : '') +
      commentsHTML(p, { label: '독자 댓글', empty: '첫 댓글을 남겨 주세요.' });
    return s5Shell(p.b, h, p.d, p.t);
  }
  SK.S5 = { list: s5List, post: s5Post, shell: s5Shell, search: s5Search };

  // ── S9 사원증 ──────────────────────────────────────────
  // 회사 목록. 게시판이 곧 회사 라운지다. '더보기'는 끝없이 불러오기만 한다.
  // 즐겨찾기 = 사건과 관련된 두 회사
  var S9_FAV = ['천명건설', '도원화학'];
  var S9_SIZE = { '천명건설': [1388, '건설'], '도원화학': [1102, '화학'] };
  function s9Co(board) { return board.replace(/\s*라운지$/, ''); }
  function s9Shell(co, body, title) {
    var h = '<header class="s9-h">' + (co ? '<a class="s9-back" href="#/S9">‹</a>' : '') + '<a class="s9-logo" href="#/S9">사원증</a><a class="s9-s" href="' + href('S9', 'search') + '">⌕</a></header>';
    if (co) h += '<div class="s9-coh"><span class="s9-lg" style="background:' + tint(co, 45, 42) + '">' + esc(co.slice(0, 1)) + '</span><div><b>' + esc(co) + '</b><small>재직자 인증 라운지</small></div></div>';
    return { html: h + adSlot('S9', 'top', NOW) + '<main class="s9-main">' + body + '</main>', title: title || (co ? co + ' 라운지 · 사원증' : '사원증') };
  }
  function s9Home() {
    function row(c) {
      return '<li><a href="' + c.link + '"><span class="s9-lg" style="background:' + tint(c.co, 45, 42) + '">' + esc(c.co.slice(0, 1)) + '</span><div><b>' + esc(c.co) + '</b><small>' + esc(c.kind) + ' · 인증 ' + num(c.n) + '명</small></div><em>' + (c.fav ? '★' : '›') + '</em></a></li>';
    }
    // 글이 있는 두 회사는 즐겨찾기로 맨 위, 나머지는 세 개만 보이고 '더보기'는 끝없이 불러오기만 한다
    function co(b) { var c = s9Co(b.name), m = S9_SIZE[c] || [900, '']; return { co: c, kind: m[1], n: m[0], link: href('S9', 'b', b.name), fav: S9_FAV.indexOf(c) >= 0 }; }
    var favs = D.boards.S9.map(co).filter(function (c) { return c.fav; });
    var others = D.boards.S9.map(co).filter(function (c) { return !c.fav; }).sort(function (a, b) { return b.n - a.n; });
    return s9Shell('', '<p class="bdesc">회사 메일로 인증한 재직자만 글을 쓸 수 있습니다.</p>' +
      '<h2 class="s9-sec">즐겨찾기</h2><ul class="s9-cos">' + favs.map(row).join('') + '</ul>' +
      '<h2 class="s9-sec">인기 회사 라운지</h2><ul class="s9-cos">' + others.map(row).join('') + '</ul>' +
      '<button class="more s9-more" data-act="loadmore">더보기</button>');
  }
  function s9Offline(co) {
    return s9Shell(co || '', '<div class="s9-err"><div class="s9-err-i">⚠</div><b>인터넷에 연결되어 있지 않습니다</b><p>네트워크 연결을 확인한 뒤 다시 시도해 주세요.</p><button class="btn" data-act="retry">다시 시도</button></div>', '연결 오류');
  }
  function s9Card(o) {
    var p = o.p, s = o.s, t = titleOf(p, s), co = nick(p.a).split(' · ');
    if (s.k !== 'show') return '<li class="s9-c dim"><a href="' + href('S9', 'p', p.id) + '"><div class="s9-co">' + esc(co[0]) + '</div><h3>' + esc(t) + '</h3><div class="s9-m"><span>' + short(p.d) + '</span><span>💬 ' + commentCount(p, s) + '</span></div></a></li>';
    return '<li class="s9-c"><a href="' + href('S9', 'p', p.id) + '"><div class="s9-co">' + esc(co[0]) + ' · ' + esc(co[1] || '') + '</div><h3>' + esc(t) + '</h3><p>' + esc(excerpt(s.body, 70)) + '</p>' +
      '<div class="s9-m"><span>' + short(p.d) + '</span><span>👁 ' + num(p.v) + '</span><span>♡ ' + num(p.l) + '</span><span>💬 ' + commentCount(p, s) + '</span></div></a></li>';
  }
  function s9List(board, q) {
    if (!board) return s9Home();
    var n = (+q.n || 20), all = sitePosts('S9', board);
    var rows = all.slice(0, n).map(s9Card);
    return s9Shell(s9Co(board), '<ul class="s9-list">' + withMidAds('S9', rows, 5, board) + '</ul>' +
      (all.length > n ? '<a class="more" href="' + href('S9', 'b', board) + qs({ n: n + 20 }) + '">더보기</a>' : ''));
  }
  function s9Search(q) {
    var hits = searchHits('S9', q.q || '');
    return s9Shell('', searchForm('S9', q.q, '회사 라운지 검색') + (q.q ? '<p class="hits">검색 결과 ' + hits.length + '건</p>' : '') + '<ul class="s9-list">' + hits.map(s9Card).join('') + '</ul>');
  }
  function s9Post(p) {
    var s = postState(p), co = nick(p.a).split(' · ');
    var body = s.k === 'show' ? '<article class="post-x">' + rich(s.body, p.id) + '</article>' :
      '<div class="blind">' + (s.k === 'del' ? '신고 누적으로 가려진 게시물입니다.' : BLIND_MSG) + '<small>커뮤니티 가이드라인에 따라 가려졌습니다.</small></div>';
    var h = '<div class="s9-ph"><div class="crumb"><a href="' + href('S9', 'b', p.b) + '">' + esc(p.b) + '</a></div><h1>' + esc(titleOf(p, s)) + '</h1><div class="s9-co">' + esc(co[0]) + ' · ' + esc(co[1] || '') + ' · ' + when(p.d) + '</div></div>' + body +
      (s.k === 'show' ? '<div class="s9-m big"><span>👁 ' + num(p.v) + '</span><span>♡ ' + num(p.l) + '</span></div>' : '') +
      commentsHTML(p, { anon: true, op: '작성자' });
    return s9Shell(s9Co(p.b), h, p.t);
  }
  SK.S9 = { list: s9List, post: s9Post, shell: s9Shell, search: s9Search, company: s9Offline };

  // ── S11 하루글 · 늦은 편지 (송은혜의 블로그) ─────────────
  // 허브의 '하루글'은 블로그 주소를 넣는 화면에서 시작한다. 주소(eunhye_song)는 남은자리 댓글에만 나온다.
  var S11_OWNER = 'eunhye_song';
  function s11Shell(active, body, title, landing) {
    var me = sess('S11');
    var h = '<header class="s11-h"><a class="s11-logo" href="#/S11">하루글</a><a class="s11-acct" href="' + href('S11', me ? 'me' : 'login') + '">' + (me ? esc(nick(me)) : '로그인') + '</a></header>';
    if (!landing) {
      h += '<div class="s11-cover"><a href="' + href('S11', 'b', '일상') + '"><b>' + esc(nick(S11_OWNER)) + '</b></a><span>haru.gl/' + S11_OWNER + ' · 그때그때 적어 두는 것들</span></div><nav class="tabs s11-tabs">';
      D.boards.S11.forEach(function (b) { h += '<a href="' + href('S11', 'b', b.name) + '"' + (active === b.name ? ' class="on"' : '') + '>' + esc(b.name) + '</a>'; });
      h += '</nav>';
    }
    return { html: h + '<main class="s11-main">' + body + '</main><footer class="s11-f">하루글 · 하루 한 장씩 남기는 블로그</footer>', title: title || (landing ? '하루글' : nick(S11_OWNER)) };
  }
  function s11Landing() {
    return s11Shell('', '<form class="s11-go" data-s11go="1"><h2>블로그 찾기</h2><p>블로그 주소를 입력하세요.</p><label class="s11-url"><span>haru.gl/</span><input name="u" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="아이디"></label><button class="btn">이동</button><p class="login-err" hidden></p></form>', '하루글', true);
  }
  function s11List(board, q) {
    if (!board) return s11Landing();
    var page = +q.p || 1, all = sitePosts('S11', board);
    var rows = slice(all, page).map(function (o) {
      var p = o.p, s = o.s;
      return '<li class="s11-r' + (s.k !== 'show' ? ' dim' : '') + '"><a href="' + href('S11', 'p', p.id) + '"><div class="s11-t">' + (s.k === 'secret' ? '🔒 ' : '') + esc(titleOf(p, s)) + (s.label ? ' <span class="lbl">' + s.label + '</span>' : '') + '</div><div class="s11-m">' + short(p.d) + '</div></a></li>';
    }).join('');
    return s11Shell(board, '<p class="bdesc">' + esc((D.boards.S11.find(function (b) { return b.name === board; }) || {}).desc || '') + '</p><ul class="s11-list">' + rows + '</ul>' + pager(all.length, page, href('S11', 'b', board), {}));
  }
  function s11Post(p) {
    var s = postState(p), body;
    if (s.k === 'secret') body = lockBox('S11', '비밀글입니다.');
    else body = '<article class="post-x s11-x">' + rich(s.body, p.id) + '</article>';
    var h = '<div class="s11-ph"><h1>' + esc(titleOf(p, s)) + '</h1><div class="s11-m">' + esc(p.b) + ' · ' + when(p.d) + '</div></div>' + body + (s.k === 'secret' ? '' : commentsHTML(p, { label: '댓글' }));
    return s11Shell(p.b, h, p.t);
  }
  SK.S11 = { list: s11List, post: s11Post, shell: s11Shell };

  // ── S6 금방울당 ────────────────────────────────────────
  function s6Shell(active, body, title) {
    var me = sess('S6');
    var h = '<header class="s6-h"><div class="s6-masthead"><a class="s6-logo" href="#/S6"><img src="img/brand/geumbangul_color.png" alt="금방울당"></a>' +
      '<div class="s6-sub">금방울보살 · 신내림 38년 · 해원시 외곽</div></div>' +
      '<p class="s6-services">삼재풀이 · 천도재 · 재수굿 · 부적 · 망향<br>상담 예약은 회원 메시지함으로 · 0OO-OOO-OOOO</p></header>' +
      adSlot('S6', 'top', NOW, active) + '<nav class="s6-nav" aria-label="금방울당 메뉴">';
    D.boards.S6.forEach(function (b) {
      if (HIDDEN['S6/' + b.name]) return;
      var r = b.name === '회원 메시지함' ? href('S6', 'msg') : href('S6', 'b', b.name);
      h += '<a href="' + r + '"' + (active === b.name || (active === 'msg' && b.name === '회원 메시지함') ? ' aria-current="page"' : '') + '>' + esc(b.name) + '</a>';
    });
    h += '</nav><div class="s6-acct">' + (me ? '★ <b>' + esc(nick(me)) + '</b> 회원님 어서 오세요 · <a href="' + href('S6', 'me') + '">내 정보</a>' : '<a href="' + href('S6', 'login') + '">회원 로그인</a>') + '</div>';
    return { html: h + '<main class="s6-main">' + body + '</main>' + adSlot('S6', 'bottom', NOW) +
      '<footer class="s6-f">오늘 방문자 <b>' + (128 + (+hash(location.hash) % 40)) + '</b> · 전체 <b>382,114</b><br>COPYRIGHT ⓒ 金방울堂 ALL RIGHTS RESERVED · 본 홈페이지는 1024×768 해상도에 최적화되어 있습니다</footer>', title: title || '금방울당' };
  }
  function s6List(board, q) {
    board = board || '공지·굿 일정';
    var page = +q.p || 1, all = sitePosts('S6', board);
    var rows = slice(all, page).map(function (o, i) {
      var p = o.p, s = o.s;
      if (s.k === 'del') return '<tr class="dim"><td>' + (all.length - (page - 1) * PAGE - i) + '</td><td>' + esc(p.t) + '</td><td>' + short(p.d) + '</td></tr>';
      return '<tr' + (s.k !== 'show' ? ' class="dim"' : '') + '><td>' + (all.length - (page - 1) * PAGE - i) + '</td><td><a href="' + href('S6', 'p', p.id) + '">' + (s.k === 'secret' ? '🔒 ' : '') + esc(titleOf(p, s)) + '</a>' +
        (commentCount(p, s) ? ' <span class="cc">(' + commentCount(p, s) + ')</span>' : '') + (board === '상품' ? '' : '<div class="s6-w">' + esc(nick(p.a)) + '</div>') + '</td><td>' + short(p.d) + '</td></tr>';
    });
    if (board === '상품') return s6Shell(board, '<h2 class="s6-tt">◈ 금방울당 상품 ◈</h2><p class="s6-shop-note">★ 모든 상품은 선생님이 직접 기도를 올려 드립니다 ★<br>구매·상담은 <a href="' + href('S6', 'msg') + '">회원 메시지함</a>으로</p><div class="s6-shop">' + all.map(function (o) {
      var p = o.p, pr = prodPrices(p.x)[0], img = PHOTO[p.id];
      return '<a class="s6-card" href="' + href('S6', 'p', p.id) + '">' + (img ? '<span class="s6-cimg" style="background-image:url(&quot;' + esc(img) + '&quot;)"></span>' : '<span class="s6-cimg none">🔔</span>') +
        (/망향|정화유/.test(p.t) ? '<i class="s6-best">BEST</i>' : '') + '<b>' + esc(p.t.split('·')[0].trim()) + '</b><small>' + esc((p.t.split('·')[1] || '').trim()) + '</small>' +
        '<em>' + (pr ? esc(pr.v) + (prodPrices(p.x).length > 1 ? ' ~' : '') : '상담 후 결정') + '</em>' + (/상담 후/.test(p.x) ? '<span class="s6-tag">상담 후 판매</span>' : '') + '</a>';
    }).join('') + '</div>', '상품');
    return s6Shell(board, '<h2 class="s6-tt">◈ ' + esc(board) + ' ◈</h2><table class="s6-tb"><thead><tr><th>번호</th><th>제목</th><th>날짜</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' + pager(all.length, page, href('S6', 'b', board), {}));
  }
  // 상품 글의 '· 이름 금액원' 줄
  function prodPrices(x) {
    return x.split('\n').map(function (l) { var m = l.match(/^·\s*(.*?)\s*([\d,]+원(?:부터)?)\s*$/); return m ? { k: m[1].replace(/[,\s]+$/, ''), v: m[2] } : null; }).filter(Boolean);
  }
  function s6Product(p) {
    var pr = prodPrices(p.x), img = PHOTO[p.id];
    var desc = p.x.split('\n').filter(function (l) { return !/^·\s*.*[\d,]+원(부터)?\s*$/.test(l.trim()); }).join('\n');
    var name = p.t.split('·'), notes = desc.split('\n').filter(function (l) { return /^·/.test(l.trim()); }), main = desc.split('\n').filter(function (l) { return !/^·/.test(l.trim()); }).join('\n');
    return '<div class="s6-prod">' + (img ? '<img class="s6-pimg" src="' + esc(img) + '" alt="">' : '') +
      '<div class="s6-pinfo"><h1>' + esc(name[0].trim()) + '</h1>' + (name[1] ? '<p class="s6-pcopy">' + esc(name[1].trim()) + '</p>' : '') +
      '<table class="s6-price">' + (pr.length ? pr.map(function (o) { return '<tr><th>' + esc(o.k || '판매가') + '</th><td>' + esc(o.v) + '</td></tr>'; }).join('') : '<tr><th>판매가</th><td>상담 후 결정</td></tr>') +
      '<tr><th>적립</th><td class="pt">복방울 정성 점수 +' + (pr.length ? Math.round(parseInt(pr[0].v.replace(/\D/g, ''), 10) / 10000) : 10) + '</td></tr><tr><th>배송</th><td class="pt">신당 직접 수령 · 장례식장 출장 판매</td></tr></table>' +
      '<div class="s6-btns"><a href="#" data-act="toast" data-msg="상담 후 판매 상품입니다. 회원 메시지함으로 선생님께 여쭈십시오.">바로 구매</a><a href="' + href('S6', 'msg') + '">상담 예약</a></div></div></div>' +
      '<h3 class="s6-sec">◈ 상품 설명 ◈</h3><article class="post-x s6-x s6-desc">' + rich(main, '') + '</article>' +
      (notes.length ? '<ul class="s6-notes">' + notes.map(function (l) { return '<li>' + esc(l.replace(/^·\s*/, '')) + '</li>'; }).join('') + '</ul>' : '') +
      commentsHTML(p, { label: '구매 후기 · 문의' });
  }
  function s6Post(p) {
    var s = postState(p), body;
    if (s.k === 'secret') body = lockBox('S6', '비밀글입니다. 작성자와 선생님만 볼 수 있습니다.');
    else if (s.k === 'del') body = '<div class="blind">관리자에 의해 삭제된 글입니다.</div>';
    else if (s.k === 'blind') body = '<div class="blind">' + BLIND_MSG + '</div>';
    else if (p.b === '상품') return s6Shell(p.b, s6Product(p), p.t);
    else {
      var original = p.id === 'S6-ROOM-011' && PHOTO[p.id] ? '<a class="s6-photo-original" href="' + esc(PHOTO[p.id]) + '" target="_blank" rel="noopener">원본 사진 열기 (새 탭)</a>' : '';
      body = '<article class="post-x s6-x">' + rich(s.body, p.id) + original + '</article>';
    }
    var h = '<div class="s6-ph"><h1>' + esc(titleOf(p, s)) + '</h1><div>글쓴이 ' + esc(nick(p.a)) + ' | ' + when(p.d) + (s.k === 'show' ? ' | 조회 ' + num(p.v) : '') + '</div></div>' + body + (s.k === 'secret' ? '' : commentsHTML(p, { label: '댓글' }));
    return s6Shell(p.b, h, p.t);
  }
  SK.S6 = { list: s6List, post: s6Post, shell: s6Shell };

  // ── S8 천명그룹 ────────────────────────────────────────
  function s8Shell(active, body, title) {
    var h = '<header class="s8-h"><a class="s8-logo" href="#/S8"><img src="img/brand/cheonmyeong_color.png" alt="천명그룹"></a><span class="s8-en">CHEONMYEONG GROUP</span></header><nav class="tabs s8-tabs">';
    D.boards.S8.forEach(function (b) { h += '<a href="' + href('S8', 'b', b.name) + '"' + (active === b.name ? ' class="on"' : '') + '>' + esc(b.name) + '</a>'; });
    h += '</nav>';
    return { html: h + '<main class="s8-main">' + body + '</main>' + adSlot('S8', 'bottom', NOW, active, 's8-partner') +
      '<footer class="s8-f">천명그룹 · 천명건설㈜ · 천명개발㈜ · 천명타워관리㈜<br>해원시 구도심로 1 천명빌딩 · 대표전화 1588-OOOO<br>© CHEONMYEONG GROUP. All rights reserved.</footer>', title: title || '천명그룹' };
  }
  function s8Home() {
    var top = adsFor('S8', 'top', NOW, 'home');
    var hero = top.length ? '<a class="s8-hero" style="background-image:linear-gradient(100deg,rgba(6,30,70,.88),rgba(11,79,168,.45)),url(&quot;img/ad/skyline.jpg&quot;)" href="' + adLink(top[0].ad) + '"><small>' + esc(top[0].ad.who) + '</small><b>' + esc(top[0].ad.x.split('·')[0]) + '</b><span>' + esc(top[0].ad.x.split('·')[1] || '') + '</span></a>' :
      '<div class="s8-hero" style="background-image:linear-gradient(100deg,rgba(6,30,70,.88),rgba(11,79,168,.45)),url(&quot;img/ad/skyline.jpg&quot;)"><small>CHEONMYEONG</small><b>하늘이 맡긴 일을 짓는다</b><span>해원과 함께 38년</span></div>';
    var cards = D.boards.S8.map(function (b) {
      var latest = sitePosts('S8', b.name).slice(0, 3);
      return '<section class="s8-card"><h2><a href="' + href('S8', 'b', b.name) + '">' + esc(b.name) + ' ›</a></h2><ul>' + latest.map(function (o) {
        return '<li><a href="' + href('S8', 'p', o.p.id) + '">' + esc(titleOf(o.p, o.s)) + '</a><em>' + ymd(o.p.d) + '</em></li>';
      }).join('') + '</ul></section>';
    }).join('');
    return s8Shell('', hero + cards);
  }
  function s8List(board, q) {
    if (!board) return s8Home();
    var page = +q.p || 1, all = sitePosts('S8', board);
    var voc = board === '고객의 소리';
    if (board === '회사소개') all = all.slice().sort(function (a, b) { return a.p.d < b.p.d ? -1 : 1; });
    var rows = slice(all, page).map(function (o) {
      var p = o.p, s = o.s, answered = voc && commentsOf(p).some(function (c) { return c.a === 'cs'; });
      return '<li class="s8-r' + (s.k !== 'show' ? ' dim' : '') + '"><a href="' + href('S8', 'p', p.id) + '"><b>' + esc(titleOf(p, s)) + '</b><span>' +
        (voc ? '<i class="st' + (answered ? ' ok' : '') + '">' + (answered ? '답변완료' : '접수') + '</i> ' + esc(nick(p.a)) + ' · ' : '') + ymd(p.d) + '</span></a></li>';
    });
    var intro = { '회사소개': '천명은 한 번 맡은 것은 끝까지 책임집니다.', '보도자료': '천명그룹의 공식 보도자료와 입장문입니다.', '인재채용': '현장을 아는 사람, 천명이 찾습니다.', '고객의 소리': '입주민·임차인·시민 여러분의 소중한 의견을 듣습니다. 고객지원팀이 성실히 답변드립니다.' }[board] || '';
    return s8Shell(board, '<div class="s8-sh"><h1>' + esc(board) + '</h1><p>' + esc(intro) + '</p></div><ul class="s8-list">' + rows.join('') + '</ul>' + pager(all.length, page, href('S8', 'b', board), {}));
  }
  function s8Post(p) {
    var s = postState(p);
    var body = s.k === 'show' ? '<article class="post-x s8-x">' + rich(s.body, p.id) + '</article>' : '<div class="blind">' + BLIND_MSG + '<small>게시판 운영 정책에 따라 노출이 제한되었습니다.</small></div>';
    var h = '<div class="s8-ph"><div class="crumb"><a href="' + href('S8', 'b', p.b) + '">' + esc(p.b) + '</a></div><h1>' + esc(titleOf(p, s)) + '</h1><div>' + (p.b === '고객의 소리' ? esc(nick(p.a)) + ' · ' : '') + ymd(p.d) + '</div></div>' + body +
      commentsHTML(p, { label: p.b === '고객의 소리' ? '답변' : '댓글', anon: true });
    return s8Shell(p.b, h, p.t);
  }
  SK.S8 = { list: s8List, post: s8Post, shell: s8Shell };

  // ── S7 도원화학 사내망 (사번 로그인 게이트) ─────────────
  function s7Shell(active, body, title) {
    var me = sess('S7');
    var h = '<header class="s7-h"><a class="s7-logo" href="#/S7"><img src="img/brand/dowon_white.png" alt="도원화학"><b>e-Office</b></a><span class="s7-me">' + esc(nick(me)) + ' (' + esc(me) + ') · <a href="#" data-act="logout" data-site="S7">로그아웃</a></span></header>' +
      adSlot('S7', 'top', '2022-06-01 00:00', '', 's7-banner') + '<nav class="tabs s7-tabs">';
    D.boards.S7.forEach(function (b) { h += '<a href="' + href('S7', 'b', b.name) + '"' + (active === b.name ? ' class="on"' : '') + '>' + esc(b.name) + '</a>'; });
    h += '<a href="' + href('S7', 'me') + '"' + (active === 'me' ? ' class="on"' : '') + '>내 문서함</a></nav>';
    return { html: h + '<main class="s7-main">' + body + '</main><footer class="s7-f">도원화학㈜ 정보보안팀 · 사내 자료의 외부 반출을 금합니다.</footer>', title: title || '도원화학 e-Office' };
  }
  function s7Gate() {
    var ads = adsFor('S7', 'login', NOW, '').map(function (o) { return '<div class="s7-warn"><b>⚠ ' + esc(o.ad.who) + '</b>' + esc(o.ad.x) + '</div>'; }).join('');
    return { html: '<div class="s7-gate"><div class="s7-gl"><img src="img/brand/dowon_color.png" alt="도원화학"><b>e-Office</b></div><p>도원화학 임직원 전용 시스템입니다.</p>' +
      loginForm('S7', { head: '', idLabel: '사번', pwLabel: '비밀번호', next: location.hash.slice(1) }) + ads + '<small>비밀번호 분실 시 정보보안팀(내선 2214)에 문의하세요.</small></div>', title: '도원화학 e-Office' };
  }
  function s7List(board, q) {
    board = board || '사내 공지';
    var page = +q.p || 1, all = sitePosts('S7', board), i0 = all.length - (page - 1) * PAGE;
    var rows = slice(all, page).map(function (o, i) {
      var p = o.p, s = o.s;
      return '<tr' + (s.k !== 'show' ? ' class="dim"' : '') + '><td>' + (i0 - i) + '</td><td class="t"><a href="' + href('S7', 'p', p.id) + '">' + esc(titleOf(p, s)) + '</a>' + (commentCount(p, s) ? ' <span class="cc">[' + commentCount(p, s) + ']</span>' : '') +
        '<div class="w">' + esc(nick(p.a)) + '</div></td><td>' + short(p.d) + '</td></tr>';
    });
    return s7Shell(board, '<h2 class="s7-tt">' + esc(board) + '</h2><p class="bdesc">' + esc((D.boards.S7.find(function (b) { return b.name === board; }) || {}).desc || '') + '</p>' +
      searchForm('S7', q.q, '제목·내용 검색') + '<table class="s7-tb"><thead><tr><th>No</th><th>제목</th><th>등록일</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' + pager(all.length, page, href('S7', 'b', board), {}));
  }
  function s7Post(p) {
    var s = postState(p);
    var body = s.k === 'show' ? '<article class="post-x s7-x">' + rich(s.body, p.id) + '</article>' : '<div class="blind">' + BLIND_MSG + '<small>게시판 관리자가 게시물을 비공개 처리했습니다.</small></div>';
    return s7Shell(p.b, '<div class="s7-ph"><div class="crumb">' + esc(p.b) + '</div><h1>' + esc(titleOf(p, s)) + '</h1><table class="s7-meta"><tr><th>작성자</th><td>' + esc(nick(p.a)) + '</td><th>등록일</th><td>' + when(p.d) + '</td></tr></table></div>' + body + commentsHTML(p, { label: '댓글' }), p.t);
  }
  function s7Search(q) {
    var hits = searchHits('S7', q.q || '');
    return s7Shell('', '<h2 class="s7-tt">통합 검색</h2>' + searchForm('S7', q.q, '제목·내용 검색') + '<p class="hits">검색 결과 ' + hits.length + '건</p><table class="s7-tb"><tbody>' + hits.map(function (o) {
      return '<tr><td class="t"><a href="' + href('S7', 'p', o.p.id) + '">' + esc(titleOf(o.p, o.s)) + '</a><div class="w">' + esc(o.p.b) + ' · ' + esc(nick(o.p.a)) + '</div></td><td>' + short(o.p.d) + '</td></tr>';
    }).join('') + '</tbody></table>');
  }
  SK.S7 = { list: s7List, post: s7Post, shell: s7Shell, search: s7Search, gate: function () { return !sess('S7'); } };

  // ── S4 한컷 · 사진 SNS. 첫 화면은 로그인 없는 '둘러보기', 계정마다 프로필 ─────
  var S4_BIO = {
    nare_nowhere: '어디에도 없고 어디에나 있음. 토요일엔 해바라기의 집 🌻', wiro_c: '상담하는 사람. 말보다 듣는 쪽.',
    bareum_bridge: '다리를 짓고 싶은 사람 🌉', haebaragi_kim: '해바라기의 집 · 토요일 봉사 문의는 DM', jimin_mint: '민트초코 ❤ 동네 빵 지도 만드는 중',
    photo_kang: '필름 · 비 오는 날', sohee_88: '소희 아님 주의', dadam_kid: '', nunting3y: ''
  };
  function s4Av(id, cls) { return '<span class="s4-av ' + (cls || '') + '">' + (AVATAR[id] ? '<img src="' + AVATAR[id] + '" alt="">' : '<b style="background:' + tint(id, 35, 60) + '">' + esc((nick(id) || id).slice(0, 1)) + '</b>') + '</span>'; }
  function s4Accounts() { return Object.keys(D.users).filter(function (u) { return D.users[u].s.split(/,\s*/).indexOf('S4') >= 0; }); }
  function s4Shell(body, title, tab) {
    var me = sess('S4');
    var h = '<header class="s4-h"><a class="s4-logo" href="#/S4"><img src="img/brand/hancut_color.png" alt="한컷"></a>' + (me ? '<a class="s4-dm" href="' + href('S4', 'msg') + '" aria-label="DM">✉</a>' : '<a class="s4-login" href="' + href('S4', 'login') + '">로그인</a>') + '</header>';
    return { html: h + '<main class="s4-main">' + body + '</main><nav class="s4-tabbar"><a href="#/S4"' + (tab === 'home' ? ' class="on"' : '') + '>⌂</a><a href="' + href('S4', 'search') + '"' + (tab === 'search' ? ' class="on"' : '') + '>⌕</a><a href="' + href('S4', 'msg') + '"' + (tab === 'msg' ? ' class="on"' : '') + '>✉</a><a href="' + (me ? href('S4', 'u', me) : href('S4', 'login')) + '"' + (tab === 'me' ? ' class="on"' : '') + '>' + (me ? s4Av(me, 'xs') : '○') + '</a></nav>', title: title || '한컷' };
  }
  function photoOf(x) { var m = x.match(/\[(?:사진|캡처)\s*[:：]?\s*([^\]]*)\]/); return m ? m[1] : ''; }
  function s4Tile(o) {
    var p = o.p, s = o.s;
    var bg = PHOTO[p.id] ? "background:#ddd url('" + esc(PHOTO[p.id]) + "') center/cover" : 'background:linear-gradient(160deg,' + tint(p.id, 35, 80) + ',' + tint(p.id + 'x', 30, 62) + ')';
    if (s.k !== 'show') return '<a class="s4-tile blind-t" href="' + href('S4', 'p', p.id) + '">' + (PHOTO[p.id] ? '<i style="background:url(\'' + esc(PHOTO[p.id]) + '\') center/cover"></i>' : '') + '<span>!</span></a>';
    return '<a class="s4-tile" style="' + bg + '" href="' + href('S4', 'p', p.id) + '"><span>' + esc(excerpt(photoOf(s.body) || p.t, 26)) + '</span></a>';
  }
  function s4Card(o) {
    var p = o.p, s = o.s;
    if (s.k !== 'show') return '';
    var cap = (s.body || '').split('\n').filter(function (l) { return !/^\[(사진|캡처)/.test(l.trim()); }).join(' ').trim();
    var img = PHOTO[p.id] ? '<img src="' + esc(PHOTO[p.id]) + '" alt="" loading="lazy">' : '<span style="background:linear-gradient(160deg,' + tint(p.id, 35, 82) + ',' + tint(p.id + 'x', 30, 64) + ')">' + esc(photoOf(s.body)) + '</span>';
    return '<article class="s4-card"><a class="s4-ch" href="' + href('S4', 'u', p.a) + '">' + s4Av(p.a, 'sm') + '<b>' + esc(p.a) + '</b></a><a class="s4-ci" href="' + href('S4', 'p', p.id) + '">' + img + '</a>' +
      '<div class="s4-act">♡ ' + num(p.l) + '</div><div class="s4-cap"><b>' + esc(p.a) + '</b> ' + esc(excerpt(cap, 70)) + '</div><div class="s4-d">' + kdate(p.d) + '</div></article>';
  }
  function s4AdRow() {
    var mids = adsFor('S4', 'mid', NOW, 'grid').concat(adsFor('S4', 'mid', '2022-06-01 00:00', 'grid')), seen = {};
    return mids.filter(function (o) { if (seen[o.ad.id]) return false; seen[o.ad.id] = 1; return true; }).map(function (o) { return adHTML(o.ad, 'ad-mid s4-ad'); }).join('');
  }
  function s4List(board, q) {
    var me = sess('S4'), all = sitePosts('S4', '피드').filter(function (o) { return o.s.k === 'show'; });
    if (me) {  // 로그인: 팔로우한 계정 소식 (최근 것부터)
      var feed = all.filter(function (o) { return o.p.a !== me; }).sort(function (a, b) { return a.p.d < b.p.d ? 1 : -1; });
      var cards = feed.map(s4Card);
      return s4Shell('<div class="s4-hi">' + esc(nick(me) || me) + '님이 팔로우하는 계정의 소식</div>' + cards.slice(0, 4).join('') + s4AdRow() + cards.slice(4).join(''), '한컷', 'home');
    }
    // 로그아웃: 둘러보기 (계정이 섞인 격자, 순서는 매번 같게 섞는다)
    var mix = all.slice().sort(function (a, b) { return +hash('mix' + a.p.id) - +hash('mix' + b.p.id); });
    var tiles = mix.map(s4Tile);
    return s4Shell('<form class="s4-find" onsubmit="location.hash=\'#/S4/search?q=\'+encodeURIComponent(this.q.value);return false"><input name="q" type="search" placeholder="계정 검색 (아이디나 이름)" autocomplete="off"></form>' +
      '<div class="s4-join">한컷에 로그인하고 친구들의 소식을 받아 보세요. <a href="' + href('S4', 'login') + '">로그인</a></div><h2 class="s4-sec">둘러보기</h2>' +
      '<div class="s4-grid">' + tiles.slice(0, 9).join('') + '</div>' + s4AdRow() + '<div class="s4-grid">' + tiles.slice(9).join('') + '</div>', '한컷 · 둘러보기', 'home');
  }
  function s4User(id) {
    var u = D.users[id];
    if (!u || u.s.split(/,\s*/).indexOf('S4') < 0) return s4Shell('<p class="d-empty">찾을 수 없는 계정입니다.</p>', '한컷');
    var all = sitePosts('S4', '피드').filter(function (o) { return o.p.a === id; });
    var f1 = id === 'nare_nowhere' ? 214 : 20 + (+hash(id) % 400), f2 = id === 'nare_nowhere' ? 187 : 30 + (+hash(id + 'g') % 300);
    var head = '<section class="s4-prof">' + s4Av(id) + '<div class="s4-stats"><div><b>' + all.length + '</b>게시물</div><div><b>' + f1 + '</b>팔로워</div><div><b>' + f2 + '</b>팔로잉</div></div>' +
      '<div class="s4-bio"><b>' + esc(nick(id) || id) + '</b> <span>@' + esc(id) + '</span>' + (S4_BIO[id] ? '<br>' + esc(S4_BIO[id]) : '') + '<br><small>가입 ' + ymd(u.j) + '</small></div>' +
      (sess('S4') === id ? '<button class="btn ghost s4-out" data-act="logout" data-site="S4">로그아웃</button>' : '<button class="s4-follow" data-act="toast" data-msg="로그인이 필요합니다.">팔로우</button>') + '</section>';
    var tiles = all.map(s4Tile);
    return s4Shell(head + (tiles.length ? '<div class="s4-grid">' + tiles.join('') + '</div>' : '<p class="d-empty">게시물이 없습니다.</p>'), id + ' · 한컷', sess('S4') === id ? 'me' : '');
  }
  function s4Search(q) {
    var t = ((q && q.q) || '').trim().toLowerCase();
    var acc = s4Accounts().filter(function (u) { return t && (u.toLowerCase().indexOf(t) >= 0 || (nick(u) || '').toLowerCase().indexOf(t) >= 0); });
    return s4Shell('<form class="s4-find" onsubmit="location.hash=\'#/S4/search?q=\'+encodeURIComponent(this.q.value);return false"><input name="q" type="search" value="' + esc((q && q.q) || '') + '" placeholder="계정 검색 (아이디나 이름)" autocomplete="off" autofocus></form>' +
      (t ? (acc.length ? '<ul class="s4-acc">' + acc.map(function (u) { return '<li><a href="' + href('S4', 'u', u) + '">' + s4Av(u, 'sm') + '<div><b>' + esc(u) + '</b><span>' + esc(nick(u) || '') + '</span></div></a></li>'; }).join('') + '</ul>' : '<p class="d-empty">‘' + esc(t) + '’ 계정이 없습니다.</p>') : '<p class="d-empty">아이디나 이름을 넣어 보세요.</p>'), '검색 · 한컷', 'search');
  }
  function s4Post(p) {
    var s = postState(p);
    var lines = (s.body || '').split('\n'), ph = '', cap = [];
    lines.forEach(function (l) { var m = l.trim().match(/^\[(사진|캡처)\s*[:：]?\s*([\s\S]*?)\]$/); if (m && !ph) ph = m[2]; else cap.push(l); });
    var photo = s.k === 'show' ? (PHOTO[p.id] ? '<div class="s4-photo img"><img src="' + esc(PHOTO[p.id]) + '" alt="' + esc(ph || '') + '"></div>' : '<div class="s4-photo" style="background:linear-gradient(160deg,' + tint(p.id, 35, 82) + ',' + tint(p.id + 'x', 30, 64) + ')"><span>' + esc(ph || '') + '</span></div>') :
      '<div class="s4-photo blind-p"><span>' + BLIND_MSG + '<br><small>커뮤니티 가이드라인에 따라 가려진 게시물입니다</small></span></div>';
    var h = '<a class="s4-ph" href="' + href('S4', 'u', p.a) + '">' + s4Av(p.a, 'sm') + '<b>' + esc(p.a) + '</b>' + (s.label ? ' <span class="lbl">' + s.label + '</span>' : '') + '</a>' + photo +
      (s.k === 'show' ? '<div class="s4-act">♡ ' + num(p.l) + '</div><div class="s4-cap"><b>' + esc(p.a) + '</b> ' + rich(cap.join('\n').trim()) + '</div>' : '') +
      '<div class="s4-d">' + kdate(p.d) + '</div>';
    var mid = adsFor('S4', 'mid', p.d, p.id)[0];
    return s4Shell(h + commentsHTML(p, { label: '댓글', date: short }) + (mid ? adHTML(mid.ad, 'ad-mid s4-ad') : ''), p.t);
  }
  SK.S4 = { list: s4List, post: s4Post, shell: s4Shell, search: s4Search, user: s4User };

  // ── 계정별 페이지: 로그인 · 내 글 · 쪽지 · 작성자 글 ────
  var SHELL_OF = {
    S1: function (b, t) { return s1Shell('msg', b, t); }, S5: function (b, t) { return s5Shell('', b, null, t); },
    S6: function (b, t) { return s6Shell('msg', b, t); }, S7: function (b, t) { return s7Shell('me', b, t); },
    S8: function (b, t) { return s8Shell('', b, t); }, S9: function (b, t) { return s9Shell('', b, t); },
    S4: function (b, t) { return s4Shell(b, t, 'msg'); },
    S11: function (b, t) { return s11Shell('', b, t); }, S16: function (b, t) { return s16Shell('', b, t); },
    S17: function (b, t) { return s17Shell('', b, t); }, S19: function (b, t) { return s19Shell('', b, t); }
  };
  var MSG_NAME = { S1: '쪽지함', S6: '회원 메시지함', S4: 'DM' };
  function loginPage(site, q) {
    if (site === 'S7') return s7Gate();
    var foot = site === 'S4' ? '<p class="hint">한컷 계정 아이디로 로그인하세요.</p>' : '';
    return SHELL_OF[site](loginForm(site, { next: q.next || '', foot: foot, mine: site === 'S4' ? '내 보관함' : '내 글' }), '로그인');
  }
  function mePage(site) {
    var me = sess(site);
    if (!me) return loginPage(site, {});
    var mine = D.posts.filter(function (p) { return p.s === site && (p.a === me || (p.c.a === me)); })
      .map(function (p) { return { p: p, s: postState(p) }; }).sort(function (a, b) { return a.p.d < b.p.d ? 1 : -1; });
    var msgs = MSG_NAME[site] ? threads(site, me) : [];
    var h = '<div class="me-box"><h2>' + esc(nick(me)) + ' <small>' + esc(me) + '</small></h2><p>가입일 ' + ymd((D.users[me] || {}).j || '0000-00-00') + '</p>' +
      (MSG_NAME[site] ? '<a class="btn" href="' + href(site, 'msg') + '">' + MSG_NAME[site] + ' (' + msgs.reduce(function (n, t) { return n + t.list.length; }, 0) + ')</a> ' : '') +
      '<button class="btn ghost" data-act="logout" data-site="' + site + '">로그아웃</button></div>' +
      '<h3 class="me-h">작성한 글 · 임시저장 ' + mine.length + '</h3><ul class="me-list">' + mine.map(function (o) {
        return '<li><a href="' + href(site, 'p', o.p.id) + '"><b>' + esc(o.p.t || '(제목 없음)') + '</b>' + (o.s.label ? ' <span class="lbl">' + o.s.label + '</span>' : '') + '<span>' + esc(o.p.b) + ' · ' + when(o.p.d) + '</span></a></li>';
      }).join('') + '</ul>';
    return SHELL_OF[site](h, '내 정보');
  }
  function userPage(site, id) {
    var all = sitePosts(site);
    var list = all.filter(function (o) { return o.p.a === id && o.s.k !== 'secret'; });
    // 이 사람이 단 댓글: 어느 글(제목)에 무엇을 썼는지. 비밀글에 단 댓글은 빼고, 최근 것부터
    var cms = [];
    all.forEach(function (o) {
      if (o.s.k === 'secret') return;
      commentsOf(o.p).forEach(function (c) { if (c.a === id) cms.push({ o: o, c: c }); });
    });
    cms.sort(function (a, b) { return a.c.d < b.c.d ? 1 : a.c.d > b.c.d ? -1 : 0; });
    var u = D.users[id] || {};
    var h = '<div class="me-box"><h2>' + av(id) + esc(nick(id)) + '</h2><p>가입일 ' + (u.j ? ymd(u.j) : '-') + ' · 작성글 ' + list.length + ' · 댓글 ' + cms.length + '</p></div>';
    if (list.length) h += '<div class="me-sec">작성글 ' + list.length + '</div><ul class="me-list">' + list.map(function (o) {
      return '<li><a href="' + href(site, 'p', o.p.id) + '"><b>' + esc(titleOf(o.p, o.s) || '(제목 없음)') + '</b><span>' + esc(o.p.b) + ' · ' + when(o.p.d) + '</span></a></li>';
    }).join('') + '</ul>';
    if (cms.length) h += '<div class="me-sec">댓글 ' + cms.length + '</div><ul class="me-list me-cms">' + cms.map(function (x) {
      return '<li><a href="' + href(site, 'p', x.o.p.id) + '"><p>' + esc(excerpt(x.c.x, 80)) + '</p><span>' + esc(titleOf(x.o.p, x.o.s) || '(제목 없음)') + ' · ' + when(x.c.d) + '</span></a></li>';
    }).join('') + '</ul>';
    if (!list.length && !cms.length) h += '<div class="cm-empty">작성한 글이나 댓글이 없습니다.</div>';
    return SHELL_OF[site](h, nick(id));
  }
  function msgPage(site, other) {
    var me = sess(site), name = MSG_NAME[site] || '쪽지';
    if (!me) return SHELL_OF[site]('<h2 class="pg-h">' + name + '</h2>' + lockBox(site, '로그인이 필요합니다.<br><small>' + name + '은 회원 본인만 볼 수 있습니다.</small>'), name);
    var ts = threads(site, me);
    if (!other) {
      var h = '<h2 class="pg-h">' + name + ' <small>' + esc(nick(me)) + '</small></h2>' + (ts.length ? '<ul class="th-list">' + ts.map(function (t) {
        return '<li><a href="' + href(site, 'msg', t.who) + '"><b>' + esc(nick(t.who)) + '</b><span class="th-n">' + t.list.length + '</span><p>' + esc(excerpt(t.last.x, 40)) + '</p><em>' + when(t.last.d) + '</em></a></li>';
      }).join('') + '</ul>' : '<div class="cm-empty">주고받은 ' + name + '이 없습니다.</div>');
      return SHELL_OF[site](h, name);
    }
    var t = ts.find(function (x) { return x.who === other; });
    if (!t) return SHELL_OF[site]('<div class="cm-empty">대화가 없습니다.</div>', name);
    // 메시지함은 메신저처럼: 상대 말은 왼쪽, 내 말은 오른쪽 말풍선, 날짜가 바뀌면 구분선
    var body = '<div class="pg-h chat-h"><a href="' + href(site, 'msg') + '">‹ ' + name + '</a> <b>' + esc(nick(other)) + '</b><small>' + t.list.length + '개</small></div>' +
      chatHTML(t.list, me, site === 'S4' ? 's4chat' : 'site-chat ' + site.toLowerCase() + 'chat', function () { return nick(other); });
    return SHELL_OF[site](body, nick(other));
  }

  // ── 휴대폰 공통 ────────────────────────────────────────
  // 메신저 말풍선. me = 이 기기 주인 아이디
  // o (도란 전용): av(id) 프로필, mark 안 읽은 첫 메시지 앞 '여기까지 읽었습니다'
  function chatHTML(list, me, cls, names, o) {
    var h = '<div class="chat ' + (cls || '') + '">', lastDay = '';
    o = o || {};
    list.forEach(function (m, i) {
      var day = m.d.slice(0, 10);
      if (day !== lastDay) { h += '<div class="chat-day">' + kdate(m.d) + '</div>'; lastDay = day; }
      if (o.mark && o.mark === m.id) h += '<div class="chat-mark">여기까지 읽었습니다</div>';
      if (o.av) {  // 카톡처럼: 같은 사람이 같은 분에 이어 보내면 프로필·이름은 처음에, 시각은 끝에만
        var pv = list[i - 1], nx = list[i + 1], same = function (a, b) { return a && b && a.f === b.f && a.d.slice(0, 16) === b.d.slice(0, 16) && !/^\(부재중/.test(a.x + b.x); };
        var first = !same(pv, m), last = !same(m, nx), mine2 = m.f === me;
        var bodyK = esc(m.x).replace(/\n/g, '<br>').replace(/⟦작가⟧/g, '<span class="tbd">작가 글 들어갈 자리</span>');
        if (/^\[사진\]/.test(m.x)) bodyK = (PHOTO[m.id] ? '<img class="b-img" src="' + PHOTO[m.id] + '" alt="사진" loading="lazy">' : '<span class="b-ph">사진</span>') + esc(m.x.replace(/^\[사진\]\s*/, ''));
        if (/^\(웃는 이모티콘\)$/.test(m.x)) bodyK = '<span class="emo">☺</span>';
        if (/^\(부재중 통화 \d+\)$/.test(m.x) || /^부재중 발신/.test(m.x)) { h += '<div class="chat-sys">📞 ' + esc(m.x.replace(/[()]/g, '')) + ' <em>' + ampm(m.d) + '</em></div>'; return; }
        var meta = '<span class="k-meta">' + (mine2 && m.u ? '<b class="k-one">1</b>' : '') + (last ? '<em>' + ampm(m.d) + '</em>' : '') + '</span>';
        h += '<div class="kmsg ' + (mine2 ? 'me' : 'you') + (first ? ' first' : '') + '">' + (!mine2 ? '<span class="k-av">' + (first ? o.av(m.f) : '') + '</span>' : '') +
          '<div class="k-col">' + (!mine2 && first ? '<div class="who">' + esc(names ? names(m.f) : m.f) + '</div>' : '') + '<div class="row">' + (mine2 ? meta : '') + '<div class="bub">' + bodyK + '</div>' + (!mine2 ? meta : '') + '</div></div></div>';
        return;
      }
      var mine = m.f === me, x = m.x;
      var sys = /^\(부재중 통화 \d+\)$/.test(x) || /^부재중 발신/.test(x);
      if (sys) { h += '<div class="chat-sys">📞 ' + esc(x.replace(/[()]/g, '')) + ' <em>' + ampm(m.d) + '</em></div>'; return; }
      var inner;
      if (/^\(웃는 이모티콘\)$/.test(x)) inner = '<span class="emo">☺</span>';
      else if (/^\[사진\]/.test(x)) inner = (PHOTO[m.id] ? '<img class="b-img" src="' + PHOTO[m.id] + '" alt="사진" loading="lazy">' : '<span class="b-ph">사진</span>') + esc(x.replace(/^\[사진\]\s*/, ''));
      else if (/^\[해원일보 링크\]/.test(x)) inner = '<span class="b-link">해원일보 · 기사 링크</span>' + esc(x.replace(/^\[해원일보 링크\]\s*/, ''));
      else if (/^\(받은 메시지/.test(x)) inner = '<span class="b-fw">' + esc(x.match(/^\(([^)]*)\)/)[1]) + '</span>' + esc(x.replace(/^\([^)]*\)\s*/, ''));
      else inner = esc(x).replace(/\n/g, '<br>').replace(/⟦작가⟧/g, '<span class="tbd">작가 글 들어갈 자리</span>');
      h += '<div class="msg ' + (mine ? 'me' : 'you') + (m.fail ? ' fail' : '') + '">' + (!mine && names ? '<div class="who">' + esc(names(m.f)) + '</div>' : '') + '<div class="row">' + (m.fail ? '<i class="b-x">!</i>' : '') + '<div class="bub">' + inner + '</div><em>' + ampm(m.d) + '</em></div>' + (m.fail ? '<div class="b-failnote">전송 실패 · 차단된 번호</div>' : '') + '</div>';
    });
    return h + '</div>';
  }
  function lockedFor(dev) {
    var f = st.fail[dev];
    if (f && f.until && Date.now() < f.until) return Math.ceil((f.until - Date.now()) / 1000);
    return 0;
  }
  function unlockAttempt(dev, value) {
    if (lockedFor(dev)) return false;
    if (check(dev, value) === D.auth.devices[dev].h) {
      st.open[dev] = true; delete st.fail[dev];
      save(); return true;
    }
    var f = st.fail[dev] = st.fail[dev] || { n: 0 };
    f.n++;
    if (f.n >= LOCK_TRIES) { f.n = 0; f.until = Date.now() + LOCK_SECONDS * 1000; }
    save(); return false;
  }

  // ── 휴대폰 일곱 대 ──────────────────────────────────────
  // 기준: 원고 「휴대폰 화면 스펙 · 빌드용」 탭(12-02 새 판). 글은 시트, 화면 모양·여는 조건은 스펙.
  // 홈 = 위젯 한 줄 + 앱 격자 + 아래 고정 줄(독). 독은 전화·도란·인터넷·사진, 없는 앱은 다음 앱으로 채운다.
  // 상태 표시줄 시각 [임시 12-03]: 4막 마지막 기록(S6-MSG-045, 20:47) 뒤인 20:58에서 시작해, 그 휴대폰을 처음 연 뒤 흐른 만큼 간다
  var PHONE_T0 = 20 * 60 + 58;
  function ptime(dev) { var t0 = st.first && st.first[dev], m = (PHONE_T0 + (t0 ? Math.floor((Date.now() - t0) / 60000) : 0)) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  var PHONE_DATE = '7월 24일 (목)';
  var PHONE_SLUG = { haneul: 'S12', byeolkkot: 'S13', oegolsu: 'S14', gaudi: 'S15', barum: 'S18', bareum: 'S18' };
  var DOCK = ['call', 'doran', 'web', 'photo'];
  var DEVS = {
    S2: { title: '송은혜의 휴대폰', me: 'late_letter', wall: 'w-gosu', wallCredit: '배경 사진: 고수인쇄 앞 · 1998. 5.', bat: 47,
      apps: ['doran', 'sms', 'memo', 'photo', 'web', 'alarm'], fav: ['S1', 'S5'], alarms: [['04:30', '고수 씨 깨우기', 0]],
      board: { memo: '메모', photo: '사진첩' } },
    S3: { title: '이다음의 휴대폰', me: 'next_stop', wall: 'w-sea', bat: 100, crack: 1,
      apps: ['doran', 'memo', 'rec', 'photo', 'vault', 'call', 'web'], fav: ['S1'], board: { memo: '메모', photo: '수첩 사진', rec: '녹음 목록', call: '통화 기록' } },
    S12: { title: '하늘바라기의 휴대폰', lock: 4, wall: 'w-bujeok', bat: 82, size: 'big', widget: 'clock',
      apps: ['call', 'doran', 'web', 'photo', 'cal', 'memo', 's6'], fav: ['S6', 'S5'], badge: { s6: 1 }, speed: '방 선생님',
      board: { photo: '사진첩', cal: '달력', memo: '메모', call: '통화 기록' } },
    S13: { title: '별꽃의 휴대폰', lock: 4, wall: 'w-navy', bat: 34, widget: 'memo', widgetMemo: 'S13-MEMO-009',
      apps: ['memo', 'work', 'call', 'doran', 'web', 'photo', 'rec', 'set', 'locked'], folders: { work: ['업무', ['mail', 'cal']] }, fav: ['S1', 'S5'],
      board: { memo: '메모장', photo: '사진첩', cal: '달력', call: '통화 기록' } },
    S14: { title: '외골수의 휴대폰', lock: 4, wall: 'w-couple', bat: 12, widget: 'dday', me: '한소진',
      apps: ['doran', 'sms', 'memo', 'call', 'web', 'photo', 'alarm'], fav: ['S7', 'S1'], alarms: [['06:00', '다음이 모닝콜', 1]],
      board: { memo: '메모', photo: '사진첩' } },
    S15: { title: '가우디의 휴대폰', lock: 4, wall: 'w-bridge', wallCredit: '찍은 사람: 바름', bat: 91, size: 'small', me: 'seo_jeongui',
      apps: ['mail', 'er', 'doran', 'sms', 'call', 'rec', 'web', 'photo', 'calc'], fav: ['S1', 'S5'], board: { photo: '사진첩' } },
    S18: { title: '바름의 휴대폰', lock: 8, wall: 'w-lego', me: 'bareum_bridge',
      apps: ['memo', 'photo'], board: { memo: '메모', photo: '사진첩' } }
  };
  var APP = {
    call: ['전화', 'img/icon/phone.png'], doran: ['도란', 'img/icon/doran.png'], web: ['인터넷', '', '◎'], photo: ['사진', 'img/icon/photo.png'],
    sms: ['문자', 'img/icon/chat.png'], mail: ['메일', '', '✉'], memo: ['메모', 'img/icon/memo.png'], cal: ['달력', '', ''], rec: ['녹음', 'img/icon/rec.png'],
    alarm: ['알람', '', '⏰'], calc: ['계산기', '', '±'], vault: ['보안 폴더', '', '🔒'], er: ['해원의료원 상담', 'img/brand/hospital_color.png'],
    s6: ['금방울당', 'img/brand/geumbangul_color.png'], locked: ['', '', '🔒'], set: ['설정', '', '⚙']
  };
  var CONTACT = {
    S2: { late_letter: '나', next_stop: '기사님' },
    S3: { late_letter: '제비', sojin_doran: '소진' },
    S13: { nare_nowhere: '나래' },
    S14: { next_stop: '다음이 ♥', '김 반장 (생산2팀)': '김 반장' },
    S15: { ex_wife: '애 엄마' }
  };
  function cname(dev, id) { return (CONTACT[dev] && CONTACT[dev][id]) || nick(id) || id; }
  function tbd(label) { return '<span class="tbd">' + esc(label || '작가 글 들어갈 자리') + '</span>'; }
  function devPosts(dev, board) { return D.posts.filter(function (p) { return p.s === dev && p.b === board && p.c.t !== 'vault'; }); }
  function devKind(dev, kind) { var re = new RegExp('^' + dev + '-' + kind + '-\\d+$'); return D.messages.filter(function (m) { return re.test(m.id); }); }
  function headOf(x) { var m = x.match(/^\(([^)]*)\)\s*/); return m ? { tag: m[1], body: x.slice(m[0].length) } : { tag: '', body: x }; }
  function byDate(desc) { return function (a, b) { return a.d < b.d ? (desc ? 1 : -1) : a.d > b.d ? (desc ? -1 : 1) : 0; }; }
  function seen(id) { return !!(st.seen && st.seen[id]); }
  function markSeen(ids) { st.seen = st.seen || {}; var ch = false; ids.forEach(function (i) { if (!st.seen[i]) { st.seen[i] = 1; ch = true; } }); if (ch) save(); }

  // ── 상태 표시줄 · 잠금 화면 · 홈 ─────
  function sbar(dev) {
    var d = DEVS[dev];
    return '<div class="sbar"><span>' + ptime(dev) + ' <small>' + PHONE_DATE + '</small></span><span>▂▄▆ ' + (d.bat != null ? d.bat + '%' : '') + ' <i class="bat"><b style="width:' + (d.bat || 50) + '%"></b></i></span></div>';
  }
  function phone(dev, inner, inApp) {
    var d = DEVS[dev];
    var html = '<div class="phone dv p-' + dev + (d.size ? ' sz-' + d.size : '') + (inApp ? ' in' : '') + '">' + inner + (d.crack ? crackSVG() : '') + '</div>';
    if (dev === 'S18' && !inApp) {
      html = '<div class="bareum-case">' + html + '<div class="bareum-case-trim">' +
        '<span class="bridge-sticker" role="img" aria-label="노란 케이스에 붙인 블록 다리 스티커"></span></div></div>';
    }
    return { html: html, title: d.title, skin: 'dev' };
  }
  function crackSVG() { return '<svg class="crack" viewBox="0 0 100 200" preserveAspectRatio="none"><path d="M78 0 L70 38 L84 61 L66 90 L72 120 M70 38 L52 44 L40 70 M84 61 L100 66 M66 90 L45 104 L30 140 L34 200 M72 120 L95 150" /></svg>'; }
  function lockScreen(dev) {
    var d = DEVS[dev], wait = lockedFor(dev), n = d.lock;
    var hint = dev === 'S18' ? '<p class="pl-hint" id="bareum-pin-hint">잠금 힌트: 내 꿈이 생긴 날</p>' : '';
    return sbar(dev) + '<div class="home ' + d.wall + ' p-lock"><div class="pl-clock">' + ptime(dev) + '</div><div class="pl-date">7월 24일 목요일</div>' +
      '<form class="vault pl-form" data-vault="' + dev + '">' + hint + '<p>잠금 해제 번호 ' + (n === 8 ? '(숫자 여덟 자리)' : '네 자리') + '</p>' +
      '<input name="pw" type="password" inputmode="numeric" maxlength="' + (n === 8 ? 10 : 4) + '" autocomplete="off" ' +
      (hint ? 'aria-describedby="bareum-pin-hint" ' : '') +
      (wait ? 'disabled placeholder="' + wait + '초 후에 다시"' : 'placeholder="' + (n === 8 ? '••••-••-••' : '••••') + '"') + '><button class="btn"' + (wait ? ' disabled' : '') + '>열기</button><p class="login-err" hidden></p></form>' +
      wallpaperCaption(d) + '</div>';
  }
  function wallpaperCaption(dev) {
    return dev.wallCredit ? '<span class="wall-credit">' + esc(dev.wallCredit) + '</span>' : '';
  }
  function appIcon(dev, a) {
    var d = DEVS[dev], m = APP[a] || ['', '', '?'], label = m[0], to = href(dev, a), b = badge(dev, a), ic;
    if (d.folders && d.folders[a]) {
      label = d.folders[a][0];
      ic = '<i class="ic folder">' + d.folders[a][1].map(function (x) { return '<span>' + iconInner(x) + '</span>'; }).join('') + '</i>';
    } else ic = '<i class="ic a-' + a + '">' + iconInner(a) + '</i>';
    if (a === 'locked') label = '다 정리한 것';
    return '<a href="' + to + '">' + ic + (b ? '<em class="badge">' + b + '</em>' : '') + '<span>' + esc(label) + '</span></a>';
  }
  function iconInner(a) {
    var m = APP[a] || ['', '', '?'];
    if (a === 'cal') return '<b class="cal-ic"><small>목</small>24</b>';
    return m[1] ? '<img src="' + m[1] + '" alt="">' : m[2];
  }
  function dockOf(dev) {
    var apps = DEVS[dev].apps.slice(), dock = DOCK.filter(function (a) { return apps.indexOf(a) >= 0; });
    apps.forEach(function (a) { if (dock.length < 4 && dock.indexOf(a) < 0 && !(DEVS[dev].folders || {})[a] && a !== 'locked') dock.push(a); });
    return dock;
  }
  function widget(dev) {
    var w = DEVS[dev].widget;
    if (w === 'clock') return '<div class="wg wg-clock"><b>' + ptime(dev) + '</b><span>7월 24일 (목) · 음력 6월 30일</span><em>오늘 · 19:00 다독임 4층</em></div>';
    if (w === 'dday') return '<div class="wg wg-dday"><span>다음이 ♥</span><b>D+2305</b></div>';
    if (w === 'memo') {
      var m = POST[DEVS[dev].widgetMemo] || devPosts(dev, DEVS[dev].board.memo).sort(byDate(1))[0];
      return m ? '<a class="wg wg-memo" href="' + href(dev, 'memo', m.id) + '"><span class="wg-memo-head"><b>메모</b><time datetime="' +
        m.d.slice(0, 10) + '">' + ymd(m.d) + '</time></span><p>' + esc(excerpt(m.x, 80)) + '</p></a>' : '';
    }
    return '';
  }
  function devHome(dev, open) {
    var d = DEVS[dev], dock = dockOf(dev);
    var grid = d.apps.filter(function (a) { return dock.indexOf(a) < 0; });
    var folder = open && d.folders && d.folders[open] ? '<div class="fold-bg"><a class="fold-x" href="' + href(dev) + '" aria-label="닫기"></a><div class="fold"><b>' + esc(d.folders[open][0]) + '</b><div class="home-grid">' + d.folders[open][1].map(function (a) { return appIcon(dev, a); }).join('') + '</div></div></div>' : '';
    return sbar(dev) + '<div class="home ' + d.wall + (dev === 'S12' ? ' burn-' + Math.min(3, Math.floor((st.burn || 0) / 3)) : '') + '">' + widget(dev) + '<div class="home-grid">' + grid.map(function (a) { return appIcon(dev, a); }).join('') + '</div>' +
      (dev === 'S2' ? caseHint() : '') + wallpaperCaption(d) +
      '<div class="dock">' + dock.map(function (a) { return appIcon(dev, a); }).join('') + '</div><a class="homebar" href="' + href(dev) + '" aria-label="홈"></a></div>' + folder;
  }
  function appBar(dev, title, back, right, backAction) {
    return '<div class="d-bar"><a href="' + (back || href(dev)) + '" aria-label="뒤로"' + (backAction ? ' data-act="' + backAction + '"' : '') + '>‹</a><b>' + esc(title) + '</b><span>' + (right || '') + (back ? '<a class="d-home" href="' + href(dev) + '" aria-label="휴대폰 홈">⌂</a>' : '') + '</span></div>';
  }
  function inApp(dev, h) { return phone(dev, sbar(dev) + '<div class="d-app">' + h + '</div><a class="homebar in" href="' + href(dev) + '" aria-label="홈"></a>', true); }

  // ── 알림 숫자: 시트의 '읽지 않음' 수. 연 것은 이 기기에서 지운다 ─────
  function badge(dev, a) {
    if (a === 'mail') return mailList(dev).filter(function (m) { var o = mailOf(m); return o.folder === 'inbox' && o.unread && !mailRead(m.id); }).length;
    if (a === 'doran') { var dc = doranRooms(dev); return dc.rooms.reduce(function (n, r) { return n + r.list.filter(function (m) { return m.u && m.f !== dc.me && !seen(m.id); }).length; }, 0); }
    if (a === 'sms') return devKind(dev, 'SMS').filter(function (m) { return m.u && m.to === DEVS[dev].me && !seen(m.id); }).length;
    if (a === 's6' && DEVS[dev].badge) return seen(dev + '-s6') ? 0 : DEVS[dev].badge.s6;
    if (DEVS[dev].folders && DEVS[dev].folders[a]) return DEVS[dev].folders[a][1].reduce(function (n, x) { return n + (badge(dev, x) || 0); }, 0);
    return 0;
  }

  // ── S2 케이스 속 사진 ─────
  function caseHint() {
    return '<details class="case"><summary>케이스 안쪽에 접힌 사진이 끼워져 있다</summary><div class="case-ph"><div class="case-front" aria-label="바다 사진 출력물"></div><div class="case-back">기사님이 보내 준 바다.<br>봄에 간대요.</div></div></details>';
  }

  // ── 도란 ─────
  function doranRooms(dev) {
    var me, rooms = [];
    if (dev === 'S2' || dev === 'S3') {
      me = DEVS[dev].me;
      var by = {};
      D.messages.filter(function (m) { return m.s === dev && (dev === 'S3' || /-DORAN-/.test(m.id)); }).forEach(function (m) { var o = m.f === me ? m.to : m.f; (by[o] = by[o] || []).push(m); });
      rooms = Object.keys(by).map(function (k) { return { id: k, list: by[k] }; });
    } else if (dev === 'S12' || dev === 'S15') {
      me = dev === 'S12' ? 'mideum_doran' : 'seo_jeongui_doran';
      var by2 = {};
      D.messages.filter(function (m) { return m.s === dev && /-DORAN-/.test(m.id); }).forEach(function (m) { var o = /^grp_/.test(m.to) ? m.to : m.f === me ? m.to : m.f; (by2[o] = by2[o] || []).push(m); });
      rooms = Object.keys(by2).map(function (k) { return { id: k, list: by2[k] }; });
    } else if (dev === 'S13') { me = 'wiro_c'; rooms = [{ id: 'nare_nowhere', list: D.messages.filter(function (m) { return /^S4-DM-WIRO/.test(m.id); }) }]; }
    else if (dev === 'S14') { me = 'sojin_doran'; rooms = [{ id: 'next_stop', pin: 1, list: D.messages.filter(function (m) { return m.s === 'S3' && (m.f === 'sojin_doran' || m.to === 'sojin_doran'); }) }]; }
    rooms.forEach(function (r) { r.list.sort(byDate()); r.last = r.list[r.list.length - 1]; r.me = me; });
    rooms.sort(function (a, b) { return (b.pin || 0) - (a.pin || 0) || (a.last.d < b.last.d ? 1 : -1); });
    return { me: me, rooms: rooms };
  }
  function avatarOf(dev, id) {
    if (dev === 'S14' && id === 'next_stop') return '<span class="d-av couple"></span>';
    return AVATAR[id] ? '<span class="d-av img"><img src="' + AVATAR[id] + '" alt=""></span>' : '<span class="d-av" style="background:' + tint(id, 30, 70) + '">' + esc(cname(dev, id).slice(0, 1)) + '</span>';
  }
  function threadsHTML(dev, app, rooms) {
    if (!rooms.length) return '<p class="d-empty">대화가 없습니다.</p>';
    return '<ul class="d-threads">' + rooms.map(function (r) {
      var n = r.list.filter(function (m) { return m.u && !seen(m.id) && (!r.me || m.f !== r.me); }).length;
      return '<li' + (r.pin ? ' class="pinned"' : '') + '><a href="' + href(dev, app, r.id) + '">' + avatarOf(dev, r.id) + '<div><b>' + esc(cname(dev, r.id)) + (r.pin ? ' <small>📌</small>' : '') + '</b><p>' + esc(excerpt(headOf(r.last.x).body, 34)) + '</p></div><em>' + short(r.last.d) + (n ? '<i class="unread-n">' + n + '</i>' : '') + '</em></a></li>';
    }).join('') + '</ul>';
  }
  function pairable() { return !!(st.first && st.first.S3 && st.first.S14); }
  function doranApp(dev, id) {
    var c = doranRooms(dev);
    if (!id) return appBar(dev, '도란') + threadsHTML(dev, 'doran', c.rooms);
    var r = c.rooms.find(function (x) { return x.id === id; });
    if (!r) return appBar(dev, '도란', href(dev, 'doran')) + '<p class="d-empty">대화가 없습니다.</p>';
    var pair = ((dev === 'S14' && id === 'next_stop') || (dev === 'S3' && id === 'sojin_doran')) && pairable() ? '<a class="pair-btn" href="' + href(dev, 'pair') + '">나란히 보기</a>' : '';
    var firstNew = r.list.find(function (m) { return m.u && m.f !== c.me && !seen(m.id); });
    var html = chatHTML(r.list, c.me, 'doran kakao' + (dev === 'S3' ? ' s3c' : ''), function (x) { return cname(dev, x); }, { av: function (x) { return avatarOf(dev, x); }, mark: firstNew && firstNew.id });
    markSeen(r.list.filter(function (m) { return m.u && m.f !== c.me; }).map(function (m) { return m.id; }));
    return appBar(dev, cname(dev, id), href(dev, 'doran'), pair) + html;
  }
  // 이다음 휴대폰(S3)과 외골수 휴대폰(S14) 나란히: 같은 대화방을 두 기기에서. 메시지마다 보낸 기기와 시각
  function pairApp(dev, view) {
    var views = [['both', '나란히'], ['S14', '외골수'], ['S3', '이다음']];
    view = views.some(function (v) { return v[0] === view; }) ? view : 'both';
    var list = D.messages.filter(function (m) { return m.s === 'S3' && (m.f === 'sojin_doran' || m.to === 'sojin_doran'); }).sort(byDate());
    function col(owner, name) {
      return '<div class="pair-col' + (owner === 'next_stop' ? ' from-s3' : '') + '"><div class="pair-h">' + name + '</div>' + list.map(function (m) {
        var mine = m.f === owner, from = m.f === 'sojin_doran' ? '소진 휴대폰' : '이다음 휴대폰';
        return '<div class="pm ' + (mine ? 'me' : 'you') + '"><div class="bub">' + esc(m.x) + '</div><em>' + from + ' · ' + ymd(m.d) + ' ' + hm(m.d) + '</em></div>';
      }).join('') + '</div>';
    }
    var tabs = '<nav class="pair-views" aria-label="대화 보기 방식">' + views.map(function (v) {
      return '<a href="' + (v[0] === 'both' ? href(dev, 'pair') : href(dev, 'pair', v[0])) + '"' +
        (v[0] === view ? ' aria-current="page"' : '') + '>' + v[1] + '</a>';
    }).join('') + '</nav>';
    return appBar(dev, '대화 비교', href(dev, 'doran', dev === 'S14' ? 'next_stop' : 'sojin_doran')) + tabs +
      '<div class="pair' + (view === 'both' ? '' : ' single') + '">' +
      (view !== 'S3' ? col('sojin_doran', '외골수 휴대폰 · 다음이 ♥') : '') +
      (view !== 'S14' ? col('next_stop', '이다음 휴대폰 · 소진') : '') + '</div>';
  }

  // ── 문자 ─────
  function smsRooms(dev) {
    var me = DEVS[dev].me, by = {};
    devKind(dev, 'SMS').forEach(function (m) { var o = m.f === me ? m.to : m.f; (by[o] = by[o] || []).push(Object.assign({}, m, { x: headOf(m.x).body })); });
    return Object.keys(by).map(function (k) { var l = by[k].sort(byDate()); return { id: k, list: l, last: l[l.length - 1] }; }).sort(function (a, b) { return a.last.d < b.last.d ? 1 : -1; });
  }
  function smsApp(dev, id) {
    var rooms = smsRooms(dev);
    if (!id) return appBar(dev, '문자') + threadsHTML(dev, 'sms', rooms);
    var r = rooms.find(function (x) { return x.id === id; });
    if (!r) return appBar(dev, '문자', href(dev, 'sms')) + '<p class="d-empty">문자가 없습니다.</p>';
    markSeen(r.list.map(function (m) { return m.id; }));
    return appBar(dev, cname(dev, id), href(dev, 'sms')) + chatHTML(r.list, DEVS[dev].me, 'sms');
  }

  // ── 메모 · 사진 · 달력 ─────
  function memoApp(dev, id) {
    var b = DEVS[dev].board.memo;
    if (id === HID_MEMO) return hidFlood(dev);
    if (id) return appBar(dev, '메모', href(dev, 'memo')) + noteView(POST[id]);
    var list = devPosts(dev, b).sort(byDate(1));
    // 외골수: 숨긴 폴더로 가는 메모는 맨 위에 고정해 보이게 한다 (AI 테플 1차: 아무도 존재를 몰랐다)
    var pin = '';
    if (list.some(function (p) { return p.id === HID_MEMO; })) {
      list = list.filter(function (p) { return p.id !== HID_MEMO; });
      pin = '<li class="memo-pin"><a href="' + href(dev, 'memo', HID_MEMO) + '"><b>📌 🔒 (제목 없음)</b><p>열지 마.</p><em>' + ymd(POST[HID_MEMO].d) + '</em></a></li>';
    }
    var extra = dev === 'S14' ? ['S1-FREE-038', 'S1-FREE-039'].filter(function (x) { return POST[x]; }).map(function (x) {
      return '<li><a href="' + href('S1', 'p', x) + '"><b>남은자리에 올린 글 · ' + esc(POST[x].t) + '</b><p>' + esc(excerpt(POST[x].x, 40)) + '</p><em>' + ymd(POST[x].d) + '</em></a></li>';
    }).join('') : '';
    return appBar(dev, '메모') + '<ul class="d-notes">' + pin + list.map(function (p) {
      return '<li><a href="' + href(dev, 'memo', p.id) + '"><b>' + esc(p.t || '') + '</b><p>' + esc(excerpt(p.x, 40)) + '</p><em>' + ymd(p.d) + '</em></a></li>';
    }).join('') + extra + '</ul>';
  }
  function noteView(p) {
    // 자장가 메모: 한 줄씩 노래처럼 떠오르고 끝 줄에서 멈춘다 (스펙 5-4 ③)
    var body = p.id === 'S12-MEMO-001' ? '<div class="lull">' + p.x.split('\n').map(function (l, i) { return '<span style="animation-delay:' + (0.6 + i * 1.4) + 's">' + esc(l) + '</span>'; }).join('') + '</div>' : rich(p.x, p.id);
    return '<div class="d-note"><h2>' + esc(p.t) + '</h2><div class="d-meta">' + when(p.d) + '</div>' + body + '</div>';
  }
  function photoApp(dev, id) {
    var b = DEVS[dev].board.photo, list = devPosts(dev, b).sort(byDate(1));
    var p = list.find(function (photo) { return photo.id === id; });
    if (p) {
      var src = PHOTO[id];
      return appBar(dev, '사진', href(dev, 'photo'), '', 'album-back') + '<div class="d-photo">' + rich(p.x, p.id, true) +
        (src ? '<a class="photo-original" href="' + esc(src) + '" target="_blank" rel="noopener">원본 사진 열기 (새 탭)</a>' : '') +
        '<div class="d-meta">' + esc(p.t) + ' · ' + when(p.d) + '</div></div>';
    }
    return appBar(dev, b === '수첩 사진' ? '사진 · 수첩' : '사진') + (list.length ? '<div class="d-gal" data-album="' + dev + '">' + list.map(function (p, i) {
      var bg = PHOTO[p.id] ? '#333 url(&quot;' + esc(PHOTO[p.id]) + '&quot;) center/cover' : 'linear-gradient(150deg,' + tint(p.id, 18, 72) + ',' + tint(p.id + 'g', 22, 52) + ')';
      var label = p.t || '사진 ' + (i + 1);
      return '<a href="' + href(dev, 'photo', p.id) + '" aria-label="' + esc(label) + '" style="background:' + bg + '"><span>' + esc(label) + '</span></a>';
    }).join('') + '</div>' : '<p class="d-empty">사진이 없습니다.</p>');
  }
  // 달력: 월 그리드. 날짜를 누르면 그날 일정, 일정을 누르면 글처럼 상세
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function calLabel(p) {
    if (!/^(\d+월|매)/.test(p.t || '')) return p.t || '';
    var l = (p.x || '').split('\n')[0].replace(/\(반복[^)]*\)/, '');
    l = l.replace(/^(매일|매주\s*\S+요일|매년\s*\d+월\s*\d+일)?\s*(\d{1,2}:\d\d)?\s*·?\s*/, '');
    return l.trim() || p.t;
  }
  function calRule(p) {
    var t = (p.t || '') + ' ' + (p.x || '');
    if (!/반복|^매/.test(t)) return null;
    if (/매일/.test(t)) return { k: 'd' };
    var w = t.match(/매주\s*(\S)요일/); if (w) return { k: 'w', w: WD.indexOf(w[1]) };
    var y = t.match(/매년\s*(\d+)월\s*(\d+)일/); if (y) return { k: 'y', m: +y[1], d: +y[2] };
    return { k: 'w', w: new Date(p.d.slice(0, 10) + 'T00:00').getDay() };
  }
  function calOn(p, ds) { // ds: YYYY-MM-DD
    var r = calRule(p), start = p.d.slice(0, 10);
    if (!r) return start === ds;
    if (ds < start || ds > NOW.slice(0, 10)) return false;
    var dt = new Date(ds + 'T00:00');
    if (r.k === 'd') return true;
    if (r.k === 'w') return dt.getDay() === r.w;
    return dt.getMonth() + 1 === r.m && dt.getDate() === r.d;
  }
  function calApp(dev, a2, a3) {
    var all = devPosts(dev, DEVS[dev].board.cal), shared = dev === 'S13';
    function isOurs(p) { return shared && p.a === 'nare_nowhere'; }
    if (a2 === 'e') return calEvent(dev, POST[a3], isOurs);
    var filter = a2 === 'mine' || a2 === 'ours' ? a2 : '';
    var list = all.filter(function (p) { return filter === 'ours' ? isOurs(p) : filter === 'mine' ? !isOurs(p) : true; });
    var today = NOW.slice(0, 10), sel = /^\d{4}-\d\d-\d\d$/.test(a3 || '') ? a3 : '', ym = sel ? sel.slice(0, 7) : /^\d{4}-\d\d$/.test(a3 || '') ? a3 : today.slice(0, 7);
    var Y = +ym.slice(0, 4), M = +ym.slice(5, 7);
    function link(x) { return href(dev, 'cal', filter || 'all', x); }
    function mv(n) { var d = new Date(Y, M - 1 + n, 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
    var first = new Date(Y, M - 1, 1).getDay(), days = new Date(Y, M, 0).getDate(), cells = [];
    for (var i = 0; i < first; i++) cells.push('<i></i>');
    for (var dd = 1; dd <= days; dd++) {
      var ds = ym + '-' + ('0' + dd).slice(-2), wd = (first + dd - 1) % 7;
      var evs = list.filter(function (p) { return calOn(p, ds); });
      cells.push('<a href="' + link(ds) + '" class="' + (wd === 0 ? 'sun ' : wd === 6 ? 'sat ' : '') + (ds === today ? 'today ' : '') + (ds === sel ? 'sel ' : '') + (ds > today ? 'fut' : '') + '"><b>' + dd + '</b>' +
        evs.slice(0, 2).map(function (p) { return '<span class="' + (isOurs(p) ? 'ours' : calRule(p) ? 'rep' : '') + '">' + esc(calLabel(p)) + '</span>'; }).join('') +
        (evs.length > 2 ? '<em>+' + (evs.length - 2) + '</em>' : '') + '</a>');
    }
    while (cells.length % 7) cells.push('<i></i>');
    // 아래 목록: 고른 날 또는 그 달의 일정
    var shown = [];
    for (dd = 1; dd <= days; dd++) {
      var d2 = ym + '-' + ('0' + dd).slice(-2);
      if (sel && d2 !== sel) continue;
      list.forEach(function (p) { if (calOn(p, d2) && !(calRule(p) && calRule(p).k === 'd' && !sel)) shown.push({ p: p, d: d2 }); });
    }
    shown.sort(function (a, b) { return (a.d + hm(a.p.d)) < (b.d + hm(b.p.d)) ? -1 : 1; });
    function tm(p) { return hm(p.d) === '00:00' ? '하루 종일' : hm(p.d); }
    var agenda = shown.length ? '<ul class="cal-agenda">' + shown.map(function (o) {
      var dt = new Date(o.d + 'T00:00');
      return '<li><a href="' + href(dev, 'cal', 'e', o.p.id) + '" class="' + (isOurs(o.p) ? 'ours' : '') + '"><time><b>' + dt.getDate() + '</b>' + WD[dt.getDay()] + '</time><div><strong>' + esc(calLabel(o.p)) + '</strong><small>' + (calRule(o.p) ? '반복 · ' : '') + tm(o.p) + (shared ? ' · ' + (isOurs(o.p) ? '우리 집 · 나래' : '내 달력') : '') + '</small></div></a></li>';
    }).join('') + '</ul>' : '<p class="d-empty">' + (sel ? '이날은 일정이 없습니다.' : '이달에는 일정이 없습니다.') + '</p>';
    var months = {};
    list.forEach(function (p) { if (!calRule(p)) months[p.d.slice(0, 7)] = (months[p.d.slice(0, 7)] || 0) + 1; });
    var chips = '<div class="cal-jump">' + Object.keys(months).sort().reverse().map(function (k) { return '<a href="' + link(k) + '"' + (k === ym ? ' class="on"' : '') + '>' + k.slice(0, 4) + '.' + (+k.slice(5)) + '<small>' + months[k] + '</small></a>'; }).join('') + '</div>';
    var tabs = shared ? '<div class="cal-tabs">' + [['all', '전체'], ['mine', '내 달력'], ['ours', '우리 집']].map(function (t) { return '<a href="' + href(dev, 'cal', t[0], ym) + '"' + ((filter || 'all') === t[0] ? ' class="on"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>' : '';
    return appBar(dev, '달력') + tabs +
      '<div class="cal-head"><a href="' + link(mv(-1)) + '" aria-label="이전 달">‹</a><h2>' + Y + '년 ' + M + '월</h2><a href="' + link(mv(1)) + '" aria-label="다음 달">›</a>' + (ym !== today.slice(0, 7) ? '<a class="cal-now" href="' + link(today.slice(0, 7)) + '">오늘</a>' : '') + '</div>' + chips +
      '<div class="cal-grid"><div class="cal-wd">' + WD.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="cal-days">' + cells.join('') + '</div></div>' +
      '<div class="d-sec">' + (sel ? (+sel.slice(5, 7)) + '월 ' + (+sel.slice(8)) + '일 ' + WD[new Date(sel + 'T00:00').getDay()] + '요일' : M + '월 일정') + '</div>' + agenda;
  }
  function calEvent(dev, p, isOurs) {
    if (!p) return appBar(dev, '달력', href(dev, 'cal')) + '<p class="d-empty">일정이 없습니다.</p>';
    var dt = new Date(p.d.slice(0, 10) + 'T00:00'), r = calRule(p), o = isOurs(p);
    var rep = r ? (r.k === 'd' ? '매일' : r.k === 'w' ? '매주 ' + WD[r.w] + '요일' : '매년 ' + r.m + '월 ' + r.d + '일') + ' 반복 · ' + dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일부터' : '';
    var body = (p.x || '').replace(/\(반복[^)]*\)/, '').replace(/^반복:[^\n]*\n?/, '').trim();
    return appBar(dev, '일정', href(dev, 'cal', 'all', p.d.slice(0, 7))) +
      '<article class="cal-ev' + (o ? ' ours' : '') + '"><div class="cal-ev-bar"></div><h1>' + esc(calLabel(p)) + '</h1>' +
      '<dl><dt>날짜</dt><dd>' + dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 (' + WD[dt.getDay()] + ')' + (hm(p.d) !== '00:00' ? ' · ' + hm(p.d) : ' · 하루 종일') + '</dd>' +
      (rep ? '<dt>반복</dt><dd>' + esc(rep) + '</dd>' : '') +
      (dev === 'S13' ? '<dt>달력</dt><dd>' + (o ? '우리 집 (나래와 공유)' : '내 달력') + '</dd>' : '') + '</dl>' +
      (body ? '<div class="cal-ev-x">' + rich(body, p.id) + '</div>' : '') + '</article>';
  }

  // ── 전화 ─────
  // 휴대폰 연락처 (가상 번호: 010-0xxx는 실제로 쓰지 않는 대역). 금방울당 번호는 S12·S13·S15에서 같다
  var BANG = '055-0388-9494';
  var BOOK = {
    S3: [['소진 ♥', '010-0417-2291', ''], ['제비', '010-0624-1180', '모임 · 도란'], ['사장님', '010-0001-1004', '천명건설 강우레 대표'], ['사모님', '010-0415-0789', '사장님 댁'],
      ['관리실', '055-0230-1997', '천명타워 관리실'], ['배차실', '055-0230-1100', '천명건설 본사 차량'], ['엄마', '010-0352-6611', ''], ['단골 정비소', '055-0277-3030', '해원 산단 입구']],
    S12: [['방 선생님', BANG, '단축번호 1'], ['그이', '010-0001-1004', ''], ['김 기사', '010-0521-7733', ''], ['천명건설 비서실', '055-0230-1001', ''],
      ['다독임 심리상담센터', '055-0610-2580', '7월 24일 모임'], ['해원의료원', '055-0119-7000', '']],
    S13: [['나래', '010-0592-1717', ''], ['원장님', '010-0308-1955', '해바라기의 집'], ['해바라기의 집', '055-0221-0404', ''], ['금방울당', BANG, ''],
      ['다독임 심리상담센터', '055-0610-2580', '사무실'], ['위기상담 당직실', '055-0610-2599', ''], ['솔바람 추모공원', '055-0340-2116', '봉안당 · 나래']],
    S14: [['다음이 ♥', '010-0830-5520', ''], ['할머니', '010-0291-3355', ''], ['김 반장 (생산2팀)', '010-0663-4012', '도원화학'], ['오 대리님', '010-0663-7781', '도원화학 생산2팀'],
      ['도원화학 안전환경팀', '055-0880-7119', ''], ['해원의료원 호흡기내과', '055-0119-7300', '정기 검진']],
    S15: [['애 엄마', '010-0596-2214', ''], ['바름이', '010-0910-4488', ''], ['금방울당', BANG, ''], ['설비 업체 사장', '010-0377-5050', ''],
      ['해원정신건강의학과', '055-0662-1200', ''], ['해원경찰서 형사과', '055-0112-3300', ''], ['정해솔 기자', '010-0743-9021', '해원일보'], ['도한결 의원실', '055-0300-2200', '']]
  };
  function callApp(dev, tab, contact) {
    var d = DEVS[dev], rows = [];
    if (d.board && d.board.call) rows = devPosts(dev, d.board.call).map(function (p) { return { who: p.t, line: p.x, d: p.d }; });
    devKind(dev, 'CALL').forEach(function (m) {
      var tag = headOf(m.x).tag.split('·').map(function (t) { return t.trim(); }).filter(function (t) { return t && t !== '통화 기록'; });
      rows.push({ who: cname(dev, m.f === d.me ? m.to : m.f), line: hm(m.d) + ' · ' + tag.join(' · '), d: m.d });
    });
    rows.sort(byDate(1));
    var recent = rows.length ? '<ul class="d-calls">' + rows.map(function (r) { return '<li><b>' + esc(r.who) + '</b><p>' + esc(r.line).replace(/\n/g, '<br>') + '</p><em>' + ymd(r.d) + '</em></li>'; }).join('') + '</ul>' : '<p class="d-empty">최근 기록이 없습니다.</p>';
    var sections = (d.speed ? [['speed', '단축번호']] : []).concat(dev === 'S14' ? [] : [['recent', '최근 기록']], [['people', '연락처']]);
    var t = sections.some(function (x) { return x[0] === tab; }) ? tab : sections[0][0];
    var tabs = sections.length > 1 ? '<nav class="cal-tabs" aria-label="전화">' + sections.map(function (x) {
      return '<a href="' + href(dev, 'call', x[0]) + '"' + (t === x[0] ? ' class="on" aria-current="page"' : '') + '>' + x[1] + '</a>';
    }).join('') + '</nav>' : '';
    var speed = d.speed ? '<div class="speed"><a href="#" data-act="toast" data-msg="통화할 수 없습니다."><span class="sp-n">1</span><b>' + esc(d.speed) + '</b><i>📞</i></a></div>' : '';
    var book = (BOOK[dev] || []).slice(), known = {};
    book.forEach(function (c) { known[c[0]] = 1; });
    rows.forEach(function (r) { if (!known[r.who]) { known[r.who] = 1; book.push([r.who, '', '']); } });
    book.sort(function (a, b) { return a[0].replace(/[^가-힣a-z0-9]/gi, '') < b[0].replace(/[^가-힣a-z0-9]/gi, '') ? -1 : 1; });
    function contactIcon(name) {
      return '<i aria-hidden="true" style="background:' + tint(name, 40, 62) + '">' + esc(name.replace(/[^가-힣A-Za-z]/g, '').charAt(0)) + '</i>';
    }
    var selected = t === 'people' && book.find(function (c) { return c[0] === contact; });
    if (selected) {
      return appBar(dev, '연락처', href(dev, 'call', 'people')) + '<section class="d-contact">' + contactIcon(selected[0]) +
        '<h1>' + esc(selected[0]) + '</h1><p>' + esc(selected[1] || '저장된 번호 없음') + '</p>' +
        (selected[2] ? '<p class="d-contact-note">' + esc(selected[2]) + '</p>' : '') +
        '<button type="button" class="btn" data-act="toast" data-msg="통화할 수 없습니다.">전화 걸기</button></section>';
    }
    var people = '<ul class="d-book">' + book.map(function (c) {
      return '<li><a href="' + href(dev, 'call', 'people', c[0]) + '">' + contactIcon(c[0]) + '<div><b>' + esc(c[0]) + '</b>' +
        (c[1] || c[2] ? '<small>' + esc([c[1], c[2]].filter(Boolean).join(' · ')) + '</small>' : '') + '</div><span aria-hidden="true">›</span></a></li>';
    }).join('') + '</ul>';
    return appBar(dev, dev === 'S14' ? '연락처' : '전화') + tabs + (t === 'speed' ? speed : t === 'recent' ? recent : people);
  }

  // ── 녹음: 소리 없이 자막. 재생 바가 움직이며 자막이 한 줄씩 ─────
  function recItems(dev, vaultOnly) {
    if (dev === 'S3') return D.posts.filter(function (p) { return p.s === 'S3' && p.b === '녹음 목록' && (vaultOnly ? p.c.t === 'vault' : p.c.t !== 'vault'); }).map(function (p) {
      var lines = p.x.split('\n'); return { id: p.id, t: p.t, d: p.d, len: (lines[0].match(/길이\s*(\S+)/) || [])[1] || '', tag: '', lines: lines.slice(1).filter(Boolean) };
    });
    return devKind(dev, 'REC').map(function (m) {
      var h = headOf(m.x), tag = h.tag.replace(/^녹음 앱\s*·?\s*/, '');
      var t = tag.split('·')[0].trim() || '녹음';
      return { id: m.id, t: t, d: m.d, len: '', tag: tag.split('·').slice(1).join('·').trim(), lines: h.body.split('\n').filter(Boolean) };
    });
  }
  function recApp(dev, id, vault) {
    var items = recItems(dev, vault).sort(byDate(1)), back = vault ? href(dev, 'vault') : href(dev, 'rec');
    if (id) {
      var r = items.find(function (x) { return x.id === id; }) || recItems(dev, true).find(function (x) { return x.id === id; });
      if (!r) return appBar(dev, '녹음', back);
      return appBar(dev, '녹음', back) + '<div class="rec-p" data-rec="' + r.id + '"><b>' + esc(r.t) + '</b><p class="rec-meta">' + (r.d ? when(r.d) : '날짜 ' + tbd('미정')) + (r.tag ? ' · ' + esc(r.tag) : '') + '</p>' +
        '<div class="rec-bar"><span></span></div><button class="btn rec-go" data-act="rec-play">▶ 재생 (소리 없이 자막)</button><div class="rec-sub">' + r.lines.map(function (l) { return '<p hidden>' + (l === '⟦작가⟧' ? tbd() : esc(l)) + '</p>'; }).join('') + '</div></div>';
    }
    return appBar(dev, vault ? '보안 폴더 · 녹음' : '녹음', vault ? href(dev, 'vault') : null) + (items.length ? '<ul class="d-notes">' + items.map(function (r) {
      return '<li><a href="' + href(dev, vault ? 'vrec' : 'rec', r.id) + '"><b>🎙 ' + esc(r.t) + '</b><p>' + (r.d ? ymd(r.d) + ' ' + hm(r.d) : '날짜 미정') + (r.len ? ' · ' + esc(r.len) : '') + (r.tag ? ' · ' + esc(r.tag) : '') + '</p></a></li>';
    }).join('') + '</ul>' : '<p class="d-empty">녹음이 없습니다.</p>');
  }

  // ── 알람 · 계산기 · 보안 폴더 · 잠긴 폴더 · 병원 상담 · 금방울당 바로가기 ─────
  function alarmApp(dev) {
    return appBar(dev, '알람') + '<ul class="alarms">' + (DEVS[dev].alarms || []).map(function (a) {
      return '<li class="' + (a[2] ? 'on' : '') + '"><b>' + a[0] + '</b><span>' + esc(a[1]) + '</span><i class="sw"></i></li>';
    }).join('') + '</ul>';
  }
  function calcApp(dev) {
    var keys = ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='];
    return appBar(dev, '계산기') + '<div class="calc"><div class="calc-d">0</div><div class="calc-k">' + keys.map(function (k) { return '<button data-act="calc" data-k="' + k + '"' + (k === '0' ? ' class="z"' : '') + '>' + k + '</button>'; }).join('') + '</div></div>';
  }
  function vaultLock() {
    var wait = lockedFor('S3F');
    return '<form class="vault" data-vault="S3F"><div class="vault-ic">🔒</div><p>보안 폴더 비밀번호를 입력하세요.</p><p class="pl-hint">힌트: 봄, 바다</p>' +
      '<input name="pw" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" ' + (wait ? 'disabled placeholder="' + wait + '초 후에 다시 시도하세요"' : 'placeholder="글자로 입력 (숫자 아님)"') + '><button class="btn"' + (wait ? ' disabled' : '') + '>확인</button><p class="login-err" hidden></p></form>';
  }
  function vaultApp(dev, id) {
    if (!isOpen('S3F')) return appBar(dev, '보안 폴더') + vaultLock();
    if (id) return appBar(dev, '보안 폴더', href(dev, 'vault')) + noteView(POST[id]);
    var memos = D.posts.filter(function (p) { return p.s === 'S3' && p.c.t === 'vault' && p.b !== '녹음 목록'; }).sort(byDate(1));
    return appBar(dev, '보안 폴더') + '<div class="d-sec">녹음</div>' + recApp(dev, null, true).replace(/^<div class="d-bar">[\s\S]*?<\/div>/, '') +
      '<div class="d-sec">메모</div><ul class="d-notes">' + memos.map(function (p) { return '<li><a href="' + href(dev, 'vault', p.id) + '"><b>' + esc(p.t) + '</b><p>' + esc(excerpt(p.x, 40)) + '</p><em>' + ymd(p.d) + '</em></a></li>'; }).join('') + '</ul>';
  }
  // 별꽃 잠긴 폴더 「다 정리한 것」 [임시 12-03]: 번호(S13F) → 경고창 네 번 → 연기처럼 걷히며 열린다. 안의 글은 시트 '잠긴 폴더' 게시판 [작가]
  var LK_WARN = ['지금 열어 봐도 괜찮겠어?', '왜 잠갔는지 기억 안 나?<br>잊고 싶어 했잖아.', '다시 보면,<br>또 보고 싶어질 텐데.', '위로야, 여기까지만 하자.<br>진짜 열어 볼 거야?'];
  var LK_TBD = ['나래 사진', '추억', '나래에게 있었던 일', '일기', '마지막 편지', '나래 녹음 (1)', '나래 녹음 (2)'];
  function lockedApp(dev, id) {
    var bar = appBar(dev, '다 정리한 것', id ? href(dev, 'locked') : '');
    if (!isOpen('S13F')) {
      var wait = lockedFor('S13F');
      return bar + '<form class="vault" data-vault="S13F"><div class="vault-ic">🔒</div><p>잠긴 폴더입니다.<br>번호 네 자리를 입력하세요.</p><p class="pl-hint">힌트: 우리 집에서 처음 촛불 켠 날</p>' +
        '<input name="pw" type="password" inputmode="numeric" maxlength="4" autocomplete="off" ' + (wait ? 'disabled placeholder="' + wait + '초 후에 다시"' : 'placeholder="••••"') + '><button class="btn"' + (wait ? ' disabled' : '') + '>확인</button><p class="login-err" hidden></p></form>';
    }
    var w = st.lkwarn || 0;
    if (w < 4) {
      if (w === 3) return bar + '<div class="lk-full"><p>' + LK_WARN[3] + '</p><div><button class="btn ghost" data-act="lk-no" data-dev="' + dev + '">아니요</button><button class="btn" data-act="lk-yes">열기</button></div></div>';
      return bar + '<div class="lk-dim"><div class="lk-alert"><p>' + LK_WARN[w] + '</p><div><button data-act="lk-no" data-dev="' + dev + '">취소</button><button data-act="lk-yes">열기</button></div></div></div>';
    }
    if (id && POST[id]) return bar + noteView(POST[id]);
    var list = devPosts(dev, '잠긴 폴더').sort(byDate(1));
    return bar + '<div class="lk-open"><ul class="d-notes">' + (list.length ? list.map(function (p) {
      return '<li><a href="' + href(dev, 'locked', p.id) + '"><b>' + esc(p.t || '') + '</b><p>' + esc(excerpt(p.x, 40)) + '</p><em>' + ymd(p.d) + '</em></a></li>';
    }).join('') : LK_TBD.map(function (t) { return '<li><a><b>' + esc(t) + '</b><p>' + tbd() + '</p></a></li>'; }).join('')) + '</ul></div>';
  }
  // 별꽃 설정 앱 [임시 12-03]: 배경화면을 2023년 2월(나래가 떠난 달)에 사진에서 단색으로 바꿨다
  function setApp(dev) {
    return appBar(dev, '설정') + '<ul class="set-l"><li><b>배경화면</b><span>단색 · 짙은 남색</span></li><li class="set-sub"><span>2023년 2월 13일 변경</span><span>이전: 사진</span></li>' +
      '<li><b>잠금 화면</b><span>번호 네 자리</span></li><li><b>배터리</b><span>' + (DEVS[dev].bat || '') + '%</span></li><li><b>휴대폰 정보</b><span>별꽃의 휴대폰</span></li></ul>';
  }
  // 외골수 숨긴 폴더 [임시 12-03]: 메모 '열지 마.'(S14-MEMO-009)를 누르면 빨간 글씨가 쏟아진 뒤 열린다
  var HID_MEMO = 'S14-MEMO-009';
  var HID_WORDS = ['싫어', '죽어', '열지 마', '씨발', '꺼져', '건드리지 마', '우리 사랑을 왜 찢어 놔', '죽어버려'];
  function hidFlood(dev) {
    var w = [], i;
    for (i = 0; i < 48; i++) w.push('<span style="left:' + (+hash('l' + i) % 80) + '%;top:' + (+hash('t' + i) % 92) + '%;font-size:' + (14 + (+hash('f' + i) % 26)) + 'px;animation-delay:' + (i * 0.07).toFixed(2) + 's">' + esc(HID_WORDS[i % HID_WORDS.length]) + '</span>');
    if (!st.hid) { st.hid = 1; save(); }
    return appBar(dev, '메모', href(dev, 'memo')) + '<div class="d-note"><h2>(제목 없음)</h2><p>열지 마.</p></div><div class="hid-flood">' + w.join('') + '<a class="btn" href="' + href(dev, 'hid') + '">숨긴 폴더</a></div>';
  }
  function hidApp(dev, id) {
    if (id && POST[id]) return appBar(dev, '숨긴 폴더', href(dev, 'hid')) + noteView(POST[id]);
    var list = devPosts(dev, '숨긴 폴더').sort(byDate());
    return appBar(dev, '숨긴 폴더', href(dev, 'memo')) + '<ul class="d-notes">' + list.map(function (p) {
      return '<li><a href="' + href(dev, 'hid', p.id) + '"><b>' + esc(p.t || '') + '</b><p>' + esc(excerpt(p.x.replace(/^\([^)]*\)\s*/, ''), 40)) + '</p><em>' + ymd(p.d) + '</em></a></li>';
    }).join('') + '</ul>';
  }
  function erApp(dev) {
    var list = devKind(dev, 'ER').sort(byDate());
    return appBar(dev, '해원의료원 상담') + chatHTML(list, 'seo_mail', 'doran er');
  }
  // 하늘바라기 홈의 금방울당 바로가기: 인터넷에서 S6 메시지함(자동 로그인)과 구매 내역
  function s6App(dev) {
    markSeen([dev + '-s6']);
    return appBar(dev, '금방울당') + '<ul class="d-notes"><li><a href="#" data-act="auto" data-dev="' + dev + '" data-site="S6" data-to="msg"><b>회원 메시지함</b><p>선생님 메시지</p></a></li>' +
      '<li><a href="#" data-act="auto" data-dev="' + dev + '" data-site="S6" data-to="buy"><b>구매 내역</b><p>구매·시주 내역 (2023~2025)</p></a></li></ul>';
  }

  // ── 메일 ─────
  function mailList(dev) { return D.messages.filter(function (m) { return m.s === dev && /-(MAIL|SENT)-\d+$/.test(m.id); }).sort(byDate(1)); }
  function mailOf(m) {
    var head = m.x.match(/^\(([^)]*)\)\s*(?:제목:\s*([^\n]*)\n*)?/) || ['', '', ''];
    var tag = head[1] || '', folder = m.c && m.c.box ? 'archive' : /휴지통/.test(tag) ? 'trash' : /보낸/.test(tag) || /-SENT-/.test(m.id) ? 'sent' : /보관함/.test(tag) ? 'archive' : 'inbox';
    var video = (tag.match(/첨부 영상[^·]*(?:·[^·]*멈춤)?/) || [''])[0];
    var subj = head[2] && head[2] !== '⟦작가⟧' ? head[2] : '';
    return { tag: tag, box: m.c && m.c.box, subj: subj, body: m.x.slice(head[0].length), folder: folder, trash: folder === 'trash', unread: /읽지 않음/.test(tag) || !!m.u, video: video };
  }
  var MAIL_FOLDER = { inbox: '받은 메일함', sent: '보낸 메일함', archive: '보관함', trash: '휴지통' };
  var MAIL_ICON = { inbox: '📥', sent: '📤', archive: '🗂', trash: '🗑' };
  function mailRead(id) { return !!(st.mread && st.mread[id]); }
  function mailAv(id, big) { var n = nick(id) || id; return '<span class="m-av' + (big ? ' big' : '') + '" style="background:' + tint(id, 42, 52) + '">' + esc(n.replace(/^[(（\[]/, '').slice(0, 1)) + '</span>'; }
  function mailDate(d) { var y = d.slice(0, 4), m = +d.slice(5, 7), dd = +d.slice(8, 10); return y === NOW.slice(0, 4) ? m + '월 ' + dd + '일' : y + '. ' + m + '. ' + dd + '.'; }
  // 나중에 열리는 첨부: 메시지 탭의 '<메일ID>-A<n>' 줄. 그 휴대폰을 처음 연 지 15분이 지나야 내려받기가 끝난다
  var LATE_ATT_MS = 15 * 60 * 1000;
  function lateAtt(mailId, n) {
    var a = D.messages.find(function (m) { return m.id === mailId + '-A' + n; });
    if (!a) return null;
    var t0 = st.first && st.first[mailId.slice(0, 3)], left = t0 ? LATE_ATT_MS - (Date.now() - t0) : LATE_ATT_MS;
    return { ready: left <= 0, left: left, pct: Math.max(1, Math.min(99, Math.round(100 - left / LATE_ATT_MS * 100))), x: a.x.replace(/^\([^)]*\)\s*/, '') };
  }
  function remainingDownload(left) {
    return left < 60000 ? '1분 이내에 열립니다' : '약 ' + Math.ceil(left / 60000) + '분 뒤 열립니다';
  }
  function mailBody(x, mailId) {
    var att = [], paras = [];
    x.split('\n').forEach(function (l) { var m = l.match(/^\[첨부\s*(\d+)\]\s*(.*)$/); if (m) att.push(m); else paras.push(l); });
    var body = paras.join('\n').trim().split(/\n{2,}/).map(function (pp) { return pp.trim() === '⟦작가⟧' ? '<p>' + tbd() + '</p>' : '<p>' + esc(pp).replace(/\n/g, '<br>') + '</p>'; }).join('');
    var cards = att.length ? '<div class="m-att"><div class="m-att-h">📎 첨부 ' + att.length + '개</div>' + att.map(function (m) {
      var t = m[2], late = /내려받는 중/.test(t) && mailId ? lateAtt(mailId, m[1]) : null;
      if (late && late.ready) t = late.x;
      var k = t.indexOf(':'), head = k > 0 ? t.slice(0, k) : t.replace(/\s*\(.*$/, ''), rest = k > 0 ? t.slice(k + 1).trim() : '';
      var ic = /사진/.test(head) ? '🖼' : /메모/.test(head) ? '✍' : '📄';
      if (late && !late.ready) return '<div class="m-file dl" data-late="' + esc(mailId) + '" data-late-index="' + m[1] + '"><i>⏳</i><div><b>' + esc(head) + '</b><p>용량이 커서 내려받는 중… <span class="m-pct">' + late.pct + '%</span></p><p class="m-eta">' + remainingDownload(late.left) + '</p><div class="m-prog"><span style="width:' + late.pct + '%"></span></div></div></div>';
      return '<div class="m-file"><i>' + ic + '</i><div><b>' + esc(head) + '</b><p>' + esc(rest).replace(/\n/g, '<br>') + '</p></div></div>';
    }).join('') + '</div>' : '';
    return body + cards;
  }
  function mailApp(dev, sub, id) {
    var all = mailList(dev);
    if (sub === 'm' && id) {
      var m = all.find(function (x) { return x.id === id; }), mo = mailOf(m);
      if (mo.box && !isOpen(mo.box)) return mailApp(dev, 'archive');
      if (!mailRead(id)) { st.mread = st.mread || {}; st.mread[id] = 1; save(); }
      return '<div class="d-bar m-bar"><a href="' + href(dev, 'mail', mo.folder) + '">‹</a><b></b><span class="m-tools">' + (mo.trash ? '<i title="복원">↺</i>' : '') + '<i title="삭제">🗑</i></span></div>' +
        '<article class="m-view"><h2>' + (mo.subj ? esc(mo.subj) : tbd('제목 · 작가')) + '</h2><div class="m-labels"><span class="m-lb' + (mo.trash ? ' trash' : '') + '">' + MAIL_FOLDER[mo.folder] + '</span></div>' +
        '<div class="m-from">' + mailAv(m.f, 1) + '<div><b>' + esc(nick(m.f) || m.f) + '</b><small>받는 사람: ' + esc(nick(m.to) || m.to) + '</small></div><time>' + mailDate(m.d) + '<br>' + hm(m.d) + '</time></div>' +
        '<div class="m-body">' + mailBody(mo.body, m.id) + '</div>' +
        (mo.video ? '<div class="m-att"><div class="m-file vid"><i>▶</i><div><b>첨부 영상</b><p>' + esc(mo.video.replace(/^첨부 영상\s*\d*개?,?\s*/, '').replace(/^·\s*/, '') || '영상 1개') + '</p><div class="m-prog"><span style="width:6%"></span></div></div></div></div>' : '') +
        '<div class="m-reply"><span>↩ 답장</span><span>↪ 전달</span></div></article>';
    }
    var cur = MAIL_FOLDER[sub] ? sub : 'inbox';
    var list = all.filter(function (m) { return mailOf(m).folder === cur; });
    // 잠긴 보관함 (가우디 휴대폰, 12-02 작가): 바름 휴대폰과 같은 번호
    var box = cur === 'archive' && all.some(function (m) { var o = mailOf(m); return o.folder === 'archive' && o.box && !isOpen(o.box); }) ? mailOf(all.find(function (m) { return mailOf(m).box; })).box : '';
    var count = function (f) { return all.filter(function (m) { return mailOf(m).folder === f; }).length; };
    var unreadIn = all.filter(function (m) { var o = mailOf(m); return o.folder === 'inbox' && o.unread && !mailRead(m.id); }).length;
    var drawer = '<details class="m-drawer"><summary aria-label="메일함 목록">☰</summary><nav>' + ['inbox', 'sent', 'archive', 'trash'].map(function (f) {
      var n = f === 'inbox' ? unreadIn : count(f), lk = f === 'archive' && all.some(function (m) { var o = mailOf(m); return o.box && !isOpen(o.box); });
      return '<a href="' + href(dev, 'mail', f) + '"' + (f === cur ? ' class="on"' : '') + '>' + MAIL_ICON[f] + ' ' + MAIL_FOLDER[f] + (lk ? ' 🔒' : n ? ' <small>' + n + '</small>' : '') + '</a>';
    }).join('') + '</nav></details>';
    var note = cur === 'trash' && list.length ? '<p class="m-note">휴지통을 비운 적이 없습니다 · 메일 ' + list.length + '통</p>' : '';
    var rows = list.map(function (m) {
      var mo = mailOf(m), un = mo.unread && !mailRead(m.id), att = /\[첨부/.test(mo.body) || mo.video, who = cur === 'sent' ? m.to : m.f;
      return '<li' + (un ? ' class="unread"' : '') + '><a href="' + href(dev, 'mail', 'm', m.id) + '">' + mailAv(who) +
        '<div class="m-row"><div class="m-top"><b>' + (cur === 'sent' ? '받는 사람: ' : '') + esc(nick(who) || who) + '</b><time>' + mailDate(m.d) + '</time></div>' +
        '<div class="m-subj">' + (mo.subj ? esc(mo.subj) : '<span class="tbd">제목 · 작가</span>') + (att ? ' <span class="m-clip">📎</span>' : '') + '</div><p>' + esc(excerpt(mo.body, 60)) + '</p></div></a></li>';
    }).join('');
    if (box) { var wait = lockedFor(box); return '<div class="d-bar m-head">' + drawer + '<b>' + MAIL_FOLDER[cur] + ' 🔒</b><span></span></div>' +
      '<form class="vault m-lock" data-vault="' + box + '"><div class="vault-ic">🔒</div><p>보관함은 잠겨 있습니다.<br>비밀번호 여덟 자리를 입력하세요.</p><input name="pw" type="password" inputmode="numeric" maxlength="10" autocomplete="off" ' +
      (wait ? 'disabled placeholder="' + wait + '초 후에 다시"' : 'placeholder="••••••••"') + '><button class="btn"' + (wait ? ' disabled' : '') + '>열기</button><p class="login-err" hidden></p></form>'; }
    return '<div class="d-bar m-head">' + drawer + '<b>' + MAIL_FOLDER[cur] + '</b><span></span></div>' + note + (list.length ? '<ul class="m-list">' + rows + '</ul>' :
      '<div class="m-empty"><i>' + (cur === 'trash' ? '🗑' : '📭') + '</i><b>' + MAIL_FOLDER[cur] + '이 비어 있습니다</b>' + (cur === 'inbox' ? '<p>왼쪽 위 ☰에서 다른 메일함을 볼 수 있습니다.</p>' : '') + '</div>');
  }

  // ── 인터넷: 새 탭 = 즐겨찾기 갤러리 + 주소창. 즐겨찾기는 이 기기 브라우저에만 저장 ─────
  var FAV_KEY = 'hw4-fav';
  var SITE_URL = { S1: 'namunjari.kr', S4: 'hancut.me', S5: 'haewonilbo.co.kr', S6: 'geumbangul.kr', S7: 'eoffice.dowonchem.co.kr', S8: 'cheonmyeong.co.kr',
    S9: 'saweonjeung.com', S11: 'haru.gl', S16: 'cafe.eunhaeng-market.kr', S17: 'dowonchem.co.kr', S19: 'wagle.tv', S20: 'luckypedia.kr', find: '검색' };
  var TILE = {
    S1: ['남은자리', '<img src="img/brand/namunjari_white.png" alt="">', '#56635a'], S4: ['한컷', '<img src="img/brand/hancut_mark.png" alt="">', '#fff'], S5: ['해원일보', '報', '#163a6b'],
    S6: ['금방울당', '<img src="img/brand/geumbangul_color.png" alt="">', '#a50f0f'], S7: ['도원 사내망', '<img src="img/brand/dowon_color.png" alt="">', '#fff'],
    S8: ['천명그룹', '<img src="img/brand/cheonmyeong_mark.png" alt="">', '#fff'], S9: ['사원증', '社', '#2b2b2b'], S11: ['하루글', '<img src="img/brand/harugl_color.png" alt="">', '#fff'],
    S16: ['은행동 시장', '市', '#2f7d32'], S17: ['도원화학', '<img src="img/brand/dowon_color.png" alt="">', '#fff'], S19: ['와글TV', '▶', '#ff5a36'], S20: ['럭키백과', '?', '#3b5b8c']
  };
  function favLoad() { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '{}'); } catch (e) { return {}; } }
  function favOf(dev) { var f = favLoad()[dev]; return f || (DEVS[dev].fav || []).slice(); }
  function favSet(dev, list) { var all = favLoad(); if (list) all[dev] = list; else delete all[dev]; try { localStorage.setItem(FAV_KEY, JSON.stringify(all)); } catch (e) { } }
  // 공용 휴대폰(제비·이다음)은 즐겨찾기 사이트만 연다
  var PUBLIC_WEB = { S2: ['S1', 'S5'], S3: ['S1'] };
  function webApp(dev, q) {
    if (PUBLIC_WEB[dev]) return appBar(dev, '인터넷') + '<div class="web"><div class="d-sec">즐겨찾기</div><div class="tiles c3">' + PUBLIC_WEB[dev].map(function (s) {
      var t = TILE[s]; return '<div class="tile"><a href="#" data-act="auto" data-dev="' + dev + '" data-site="' + s + '"><i style="background:' + t[2] + '">' + t[1] + '</i><span>' + esc(t[0]) + '</span></a></div>';
    }).join('') + '</div><p class="web-note">이 휴대폰에서는 즐겨찾기한 사이트만 열 수 있습니다.</p></div>';
    var tiles = favOf(dev).filter(function (s) { return TILE[s]; }).map(function (s) {
      var t = TILE[s];
      return '<div class="tile" data-site="' + s + '"><a href="#" data-act="auto" data-dev="' + dev + '" data-site="' + s + '"><i style="background:' + t[2] + '">' + t[1] + '</i><span>' + esc(t[0]) + '</span></a><button class="tile-x" data-act="fav-del" data-dev="' + dev + '" data-site="' + s + '">삭제</button></div>';
    }).join('');
    return appBar(dev, '인터넷') + '<div class="web">' + addrBar(dev, q || '') + '<div class="sugg" hidden></div><div class="d-sec">즐겨찾기 <small>길게 누르면 삭제</small></div><div class="tiles c' + (DEVS[dev].size === 'big' ? 2 : 3) + '">' + tiles + '</div>' +
      '<button class="lnk-btn" data-act="fav-reset" data-dev="' + dev + '">처음대로</button></div>';
  }
  // 휴대폰에서 연 사이트 위에 붙는 브라우저 막대: 홈 · 주소 · ☆ · 새 탭
  function webBar(dev, site) {
    var on = favOf(dev).indexOf(site) >= 0, url = SITE_URL[site] || site;
    var owner = dev === 'S2' ? '제비의 휴대폰' : DEVS[dev].title;
    return '<div class="wb"><a class="wb-home" href="' + href(dev) + '" aria-label="휴대폰 홈">⌂</a><a class="wb-url" href="' + href(dev, 'web') + '">' +
      '<span class="wb-owner">' + esc(owner) + (PUBLIC_WEB[dev] ? ' · 공용' : '') + '</span><span class="wb-address">🔒 ' + esc(url) + '</span></a>' +
      (TILE[site] ? '<button class="wb-star' + (on ? ' on' : '') + '" data-act="fav" data-dev="' + dev + '" data-site="' + site + '" aria-label="즐겨찾기">' + (on ? '★' : '☆') + '</button>' : '<span></span>') +
      '<a class="wb-tab" href="' + href(dev, 'web') + '" aria-label="새 탭">⧉</a></div>';
  }
  // 주소창 추천: 사이트 이름·낱말에 맞는 사이트 목록 + 전체 검색
  function suggest(q) {
    var t = q.trim().toLowerCase(); if (!t) return [];
    var out = [];
    ADDR.forEach(function (a) { if (a[0].test(t)) out.push(a[1]); });
    Object.keys(TILE).forEach(function (s) { if (TILE[s][0].toLowerCase().indexOf(t) >= 0 || (SITE_URL[s] || '').indexOf(t) >= 0) out.push('#/' + s); });
    var seenH = {};
    return out.filter(function (h) { if (seenH[h]) return false; seenH[h] = 1; return true; });
  }
  function suggHTML(q) {
    var primary = addrDestination(q), list = [primary].concat(suggest(q).filter(function (h) { return h !== primary; }));
    var general = href('find') + qs({ q: q.trim() });
    if (primary !== general) list.push(general);
    return list.map(function (h) {
      var target = parse(h), site = target.parts[0], name = TILE[site] ? TILE[site][0] : site;
      var label = site === 'find' ? '전체 사이트에서 ‘' + q.trim() + '’ 검색'
        : target.q.q ? name + '에서 ‘' + target.q.q + '’ 검색'
        : name + (site === 'S20' && target.parts[2] ? ' · ' + target.parts[2] : target.parts[2] === '신도 사랑방' ? ' · 신도 사랑방' : '');
      return '<a href="' + esc(h) + '">' + esc(label) + (site === 'find' ? '' : '<small>' + esc(SITE_URL[site] || '') + '</small>') + '</a>';
    }).join('');
  }

  // ── 휴대폰 라우팅 ─────
  function devPage(dev, parts) {
    var d = DEVS[dev], app = parts[1], a2 = parts[2], a3 = parts[3];
    if (d.lock && !isOpen(dev)) return phone(dev, lockScreen(dev));
    if (!st.first || !st.first[dev]) { st.first = st.first || {}; st.first[dev] = Date.now(); save(); }
    // 하늘바라기 폰: 앱에서 홈으로 돌아올 때마다 배경 부적 모서리가 그을려 간다 (스펙 5-4 ②, 12-03 작가 채택)
    if (dev === 'S12') { if (app) { if (!st.s12in) { st.s12in = 1; save(); } } else if (st.s12in) { st.s12in = 0; st.burn = (st.burn || 0) + 1; save(); } }
    if (!app || (d.folders && d.folders[app])) return phone(dev, devHome(dev, app));
    var h;
    if (app === 'doran') h = doranApp(dev, a2);
    else if (app === 'pair') h = pairApp(dev, a2);
    else if (app === 'sms') h = smsApp(dev, a2);
    else if (app === 'mail') h = mailApp(dev, a2, a3);
    else if (app === 'memo') h = memoApp(dev, a2);
    else if (app === 'photo') h = photoApp(dev, a2);
    else if (app === 'cal') h = calApp(dev, a2, a3);
    else if (app === 'call') h = callApp(dev, a2, a3);
    else if (app === 'rec') h = recApp(dev, a2);
    else if (app === 'vrec') h = recApp(dev, a2, true);
    else if (app === 'web') h = webApp(dev, a2);
    else if (app === 'alarm') h = alarmApp(dev);
    else if (app === 'calc') h = calcApp(dev);
    else if (app === 'vault') h = vaultApp(dev, a2);
    else if (app === 'locked') h = lockedApp(dev, a2);
    else if (app === 'set') h = setApp(dev);
    else if (app === 'hid') h = hidApp(dev, a2);
    else if (app === 'er') h = erApp(dev);
    else if (app === 's6') h = s6App(dev);
    else return phone(dev, devHome(dev));
    return inApp(dev, h);
  }

  // ── 주소창: 사이트 이름·주소·낱말 → 그 사이트, 아니면 모든 공개 사이트에서 찾기 ─────
  var ADDR = [
    [/eunhye_song/, '#/S11/b/' + encodeURIComponent('일상')],
    [/금방울당\s*신도|신도\s*사랑방/, '#/S6/b/' + encodeURIComponent('신도 사랑방')],
    [/은행동\s*시장|상인회|한일\s*상회/, '#/S16'],
    [/남은\s*자리|namunjari/, '#/S1'], [/해원\s*일보|뉴스|신문/, '#/S5'], [/금방울/, '#/S6'], [/사내망|e-?office/, '#/S7'], [/도원\s*화학|dowon|dw\s*-?\s*[37]|세척액|세정제/, '#/S17'],
    [/럭키|백과|위키|사전/, '#/S20'],
    [/구름재/, '#/S19?q=' + encodeURIComponent('구름재')], [/와글|wagle|뷰\s*튜브|viewtube|사건\s*파일|진실의\s*방|오늘의\s*미스터리/, '#/S19'],
    [/천명\s*그룹|천명건설|천명개발/, '#/S8'], [/사원증/, '#/S9'], [/하루글|늦은\s*편지/, '#/S11'], [/nare_nowhere/, '#/S4/u/nare_nowhere'], [/한컷|hancut/, '#/S4']
  ];
  var FIND_SITES = ['S1', 'S5', 'S6', 'S8', 'S9', 'S4', 'S11', 'S16', 'S17', 'S7', 'S19'];
  function addrBar(dev, q) {
    return '<form class="addr" data-addr="' + (dev || '') + '"><span>⌕</span><input name="q" type="search" value="' + esc(q || '') + '" placeholder="사이트 이름이나 낱말 (예: 해원일보)" enterkeyhint="go" autocomplete="off"></form>';
  }
  function addrDestination(text) {
    var t = text.trim();
    if (Object.prototype.hasOwnProperty.call(WIKI, t)) return href('S20', 'w', t);
    var hit = ADDR.find(function (a) { return a[0].test(t.toLowerCase()); });
    return hit ? hit[1] : href('find') + qs({ q: t });
  }
  function addrGo(text) {
    if (text.trim()) location.hash = addrDestination(text);
  }
  function findPage(q) {
    var t = (q.q || '').trim(), only = q.s || '', groups = [], total = 0;
    FIND_SITES.forEach(function (sid) {
      if (sid === 'S7' && !sess('S7')) return; // 사내망은 로그인한 사번만
      if (only && sid !== only) return;
      var all = searchHits(sid, t);
      if (all.length) { groups.push({ s: sid, hits: only ? all : all.slice(0, 5), n: all.length }); total += all.length; }
    });
    var h = '<div class="find">' + addrBar(curPhone, t) + (only ? '<p class="hits"><a href="#/find' + qs({ q: t }) + '">‹ 모든 사이트</a> · ' + esc(SITE[only].name) + '에서 ‘' + esc(t) + '’ ' + total + '건</p>' : '<p class="hits">‘' + esc(t) + '’ 검색 결과 ' + total + '건</p>') + groups.map(function (g) {
      return '<section><h3><a href="#/' + g.s + '">' + esc(SITE[g.s].name) + '</a>' + (only ? '' : ' <small>' + g.n + '건</small>') + '</h3><ul>' + g.hits.map(function (o) {
        return '<li><a href="' + href(g.s, 'p', o.p.id) + '"><b>' + esc(titleOf(o.p, o.s)) + '</b><p>' + esc(o.s.k === 'show' ? excerpt(o.s.body, 70) : '') + '</p><em>' + esc(o.p.b) + ' · ' + ymd(o.p.d) + '</em></a></li>';
      }).join('') + '</ul>' + (!only && g.n > g.hits.length ? '<a class="find-more" href="#/find' + qs({ q: t, s: g.s }) + '">' + esc(SITE[g.s].name) + ' 결과 ' + (g.n - g.hits.length) + '건 더 보기 ›</a>' : '') + '</section>';
    }).join('') + (total ? '' : '<p class="d-empty">찾는 결과가 없습니다. 사이트 이름(예: 해원일보)을 넣어 보세요.</p>') + '</div>';
    return { html: h, title: '검색', skin: 'find' };
  }


  // ── 진행자 페이지 (#/gm): GM 코드를 넣으면 번호표·모두 열기·바로가기. 번호표는 GM 코드로만 풀린다 ─────
  var GM_KEY = 'hw4-gm';
  function gmRows() { try { return JSON.parse(sessionStorage.getItem(GM_KEY) || 'null'); } catch (e) { return null; } }
  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function gmOpen(code) {
    var g = D.gm, sub = window.crypto && crypto.subtle;
    if (!g || !sub) return Promise.resolve(false);
    var enc = new TextEncoder();
    return sub.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return sub.deriveBits({ name: 'PBKDF2', salt: b64(g.salt), iterations: g.it, hash: 'SHA-256' }, k, 256);
    }).then(function (bits) {
      var key = new Uint8Array(bits);
      function cat(a, b) { var o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
      return sub.digest('SHA-256', cat(key, enc.encode('chk'))).then(function (c) {
        if (hex(c) !== g.chk) return false;
        var ct = b64(g.ct), n = Math.ceil(ct.length / 32) + 1, jobs = [];
        for (var i = 0; i < n; i++) jobs.push(sub.digest('SHA-256', cat(key, new Uint8Array([i >>> 24, (i >>> 16) & 255, (i >>> 8) & 255, i & 255]))));
        return Promise.all(jobs).then(function (blocks) {
          var ks = new Uint8Array(n * 32); blocks.forEach(function (b, j) { ks.set(new Uint8Array(b), j * 32); });
          var out = ct.map(function (x, j) { return x ^ ks[j]; });
          sessionStorage.setItem(GM_KEY, new TextDecoder().decode(out));
          return true;
        });
      });
    }).catch(function () { return false; });
  }
  var GM_LINKS = [
    ['하늘바라기', [['휴대폰 홈', '#/S12'], ['88년 여름 사진', '#/S12/photo/S12-PHOTO-001'], ['달력', '#/S12/cal'], ['전화', '#/S12/call/recent'], ['금방울당 바로가기', '#/S12/s6']]],
    ['별꽃', [['휴대폰 홈', '#/S13'], ['나래 메일', '#/S13/mail/m/S13-MAIL-001'], ['달력 · 우리 집', '#/S13/cal/ours'], ['메모', '#/S13/memo'], ['녹음 · 자장가', '#/S13/rec/S13-REC-007'], ['잠긴 폴더', '#/S13/locked']]],
    ['외골수', [['휴대폰 홈', '#/S14'], ['다음이 ♥ 방', '#/S14/doran/next_stop'], ['나란히 보기', '#/S14/pair'], ['문자', '#/S14/sms'], ['사진', '#/S14/photo']]],
    ['가우디', [['휴대폰 홈', '#/S15'], ['휴지통', '#/S15/mail/trash'], ['보관함', '#/S15/mail/archive'], ['보낸 메일함', '#/S15/mail/sent'], ['녹음', '#/S15/rec'], ['다리 사진(08 10 25)', '#/S15/photo/S15-PHOTO-001']]],
    ['제비', [['휴대폰 홈', '#/S2'], ['진술서 초안', '#/S2/memo/S2-MEMO-021'], ['나래 씨 문자', '#/S2/sms/nare_sms'], ['사진', '#/S2/photo']]],
    ['이다음', [['휴대폰 홈', '#/S3'], ['보안 폴더', '#/S3/vault'], ['소진 방', '#/S3/doran/sojin_doran'], ['전화', '#/S3/call']]],
    ['바름', [['잠금 화면', '#/barum']]],
    ['사이트', [['남은자리', '#/S1'], ['해원일보', '#/S5'], ['금방울당 신도 사랑방', '#/S6/b/' + encodeURIComponent('신도 사랑방')], ['도원 사내망', '#/S7'], ['도원화학 DW-7', '#/S17/p/S17-PROD-001'], ['은행동 상인회', '#/S16'], ['하루글', '#/S11']]]
  ];
  function gmPage() {
    var rows = gmRows();
    if (!rows) return { html: '<div class="chk"><h1>진행자 페이지</h1><p>GM 코드를 넣으세요.</p><form class="gm-in" data-gm="1"><input name="code" type="password" autocomplete="off" placeholder="GM 코드"><button class="btn">열기</button><p class="login-err" hidden></p></form></div>', title: '진행자', skin: 'chk' };
    var open = ['S12', 'S13', 'S14', 'S15', 'S18', 'S3F'].filter(isOpen).length;
    var att = lateAtt('S13-MAIL-001', 4);
    var table = '<table class="gm-t"><tr><th>무엇</th><th>번호 · 비밀번호</th><th>누가 · 어디서 아나</th></tr>' + rows.rows.map(function (r) {
      return '<tr><td><b>' + esc(r[2]) + '</b><small>' + esc(r[1]) + '</small></td><td class="gm-pw">' + esc(r[3]) + '</td><td><small>' + esc(r[4]) + '</small></td></tr>';
    }).join('') + '</table>';
    var links = GM_LINKS.map(function (g) { return '<div class="gm-g"><h3>' + esc(g[0]) + '</h3>' + g[1].map(function (l) { return '<a href="' + l[1] + '">' + esc(l[0]) + '</a>'; }).join('') + '</div>'; }).join('');
    return { html: '<div class="chk gm"><h1>진행자 페이지</h1><p>이 화면은 진행자만 봅니다. 플레이어 기기에서 열었다면 끝나고 \'GM 나가기\'를 누르세요.</p>' +
      '<div class="gm-btns"><button class="btn" data-act="gm-all">휴대폰 모두 열기 <small>(' + open + '/6 열림)</small></button>' +
      '<button class="btn" data-act="gm-att">별꽃 메일 첨부 4 바로 받기 <small>(' + (att && att.ready ? '받음' : att ? att.pct + '%' : '-') + ')</small></button>' +
      '<button class="btn warn" data-act="reset-go">이 기기 기록 지우기</button><a class="btn ghost" href="#/check">사이트 점검</a><button class="btn ghost" data-act="gm-out">GM 나가기</button></div>' +
      '<h2>바로가기</h2><div class="gm-links">' + links + '</div><h2>번호표</h2>' + table + '</div>', title: '진행자', skin: 'chk' };
  }

  // ── 진행자 점검 (#/check): QR로 여는 화면이 모두 열리는지, 사진이 모두 뜨는지. 비밀번호는 두지 않는다 ─────
  var CHECK = [['S1 남은자리', 'S1'], ['S2 제비의 휴대폰', 'S2'], ['바름의 휴대폰', 'barum'], ['S3 이다음의 휴대폰', 'S3'], ['하늘바라기의 휴대폰', 'haneul'], ['별꽃의 휴대폰', 'byeolkkot'],
    ['외골수의 휴대폰', 'oegolsu'], ['가우디의 휴대폰', 'gaudi'], ['S4 한컷', 'S4'], ['S5 해원일보', 'S5'], ['S6 금방울당', 'S6'], ['S7 도원화학 사내망', 'S7'], ['S8 천명그룹', 'S8'],
    ['S9 사원증', 'S9'], ['S11 하루글', 'S11'], ['S16 은행동 시장 상인회 (주소창)', 'S16'], ['S17 도원화학 (주소창)', 'S17']];
  function checkPage() {
    var h = '<div class="chk"><h1>사이트 점검</h1><p>게임 전에 이 기기에서 한 번 돌려 보세요. QR로 여는 화면이 모두 열리는지, 사진이 모두 뜨는지 확인합니다.</p>' +
      '<button class="btn" data-act="check-run">점검 시작</button><ul class="chk-list">' + CHECK.map(function (c, i) {
        return '<li data-i="' + i + '"><span class="chk-st">·</span><a href="#/' + c[1] + '" target="_blank" rel="noopener">' + esc(c[0]) + '</a><em>#/' + esc(c[1]) + '</em></li>';
      }).join('') + '<li data-i="img"><span class="chk-st">·</span><b>사진 ' + Object.keys(PHOTO).length + '장 · 배경 · 로고</b><em></em></li></ul>' +
      '<p class="chk-n">글 ' + D.posts.length + ' · 댓글 ' + Object.keys(D.comments).reduce(function (n, k) { return n + D.comments[k].length; }, 0) + ' · 메시지 ' + D.messages.length + '</p>' +
      '<p class="chk-n">이 기기 기록 지우기는 <a href="#/reset">#/reset</a></p><iframe class="chk-frame" title="점검" hidden></iframe></div>';
    return { html: h, title: '사이트 점검', skin: 'chk' };
  }
  function runCheck() {
    var fr = document.querySelector('.chk-frame'), i = 0;
    function mark(key, ok, note) {
      var li = document.querySelector('.chk-list li[data-i="' + key + '"]'); if (!li) return;
      li.className = ok ? 'ok' : 'bad'; li.querySelector('.chk-st').textContent = ok ? '✓' : '✕'; if (note != null) li.querySelector('em').textContent = note;
    }
    function next() {
      if (i >= CHECK.length) return checkImages();
      var c = CHECK[i], key = i++;
      fr.onload = function () {
        setTimeout(function () {
          var w = fr.contentWindow, app = w.document.getElementById('app'), err = (w.__hwErr || []);
          mark(key, !!app && app.innerHTML.length > 200 && !err.length, err.length ? err[0] : null); next();
        }, 500);
      };
      fr.src = 'index.html?chk=' + Date.now() + '#/' + c[1];
    }
    next();
  }
  function checkImages() {
    var urls = Object.keys(PHOTO).map(function (k) { return PHOTO[k]; }).concat(['img/S2-WALL.jpg', 'img/brand/dowon_color.png', 'img/brand/namunjari_white.png']);
    var left = urls.length, bad = [];
    urls.forEach(function (u) {
      var im = new Image();
      im.onload = im.onerror = function (ev) { if (ev.type === 'error') bad.push(u.replace('img/', '')); if (--left === 0) {
        var li = document.querySelector('.chk-list li[data-i="img"]');
        li.className = bad.length ? 'bad' : 'ok'; li.querySelector('.chk-st').textContent = bad.length ? '✕' : '✓';
        li.querySelector('em').textContent = bad.length ? '안 뜨는 사진: ' + bad.join(', ') : urls.length + '개 모두 뜸';
      } };
      im.src = u;
    });
  }
  function resetPage() {
    return { html: '<div class="chk"><h1>이 기기 기록 지우기</h1><p>다음 팀이 이 기기를 쓰기 전에 누르세요. 로그인, 휴대폰 잠금 해제, 보안 폴더, 읽은 메일 기록이 모두 지워집니다.</p><button class="btn warn" data-act="reset-go">기록 지우기</button></div>', title: '기록 지우기', skin: 'chk' };
  }

  // ── S16 은행동 시장 상인회 (주소창으로만 들어가는 바깥 사이트) ─────
  function s16Shell(active, body, title) {
    return { html: '<header class="s16-h"><a href="#/S16"><b>은행동 시장 상인회</b><span>since 1998 · 회원 카페</span></a></header><nav class="s16-nav"><a href="#/S16" class="on">자유게시판</a></nav><main class="s16-main">' + body + '</main><footer class="s16-f">은행동 시장 상인회 카페 · 회원 214명</footer>', title: title || '은행동 시장 상인회' };
  }
  function s16List(board, q) {
    var all = sitePosts('S16');
    return s16Shell('', '<ul class="s16-list">' + all.map(function (o) {
      return '<li><a href="' + href('S16', 'p', o.p.id) + '"><b>' + esc(o.p.t) + '</b>' + (commentsOf(o.p).length ? ' <span class="cc">[' + commentsOf(o.p).length + ']</span>' : '') + '<em>' + esc(nick(o.p.a)) + ' · ' + ymd(o.p.d) + ' · 조회 ' + num(o.p.v) + '</em></a></li>';
    }).join('') + '</ul>');
  }
  function s16Post(p) {
    return s16Shell('', '<div class="s16-ph"><h1>' + esc(p.t) + '</h1><div>' + esc(nick(p.a)) + ' · ' + when(p.d) + ' · 조회 ' + num(p.v) + '</div></div><article class="post-x">' + rich(p.x, p.id) + '</article>' + commentsHTML(p, { label: '댓글' }), p.t);
  }
  SK.S16 = { list: s16List, post: s16Post, shell: s16Shell };

  // ── S17 도원화학 공식 홈페이지 (주소창으로만 들어가는 바깥 사이트) ─────
  function s17Shell(active, body, title) {
    var h = '<header class="s17-h"><a href="#/S17"><img src="img/brand/dowon_color.png" alt="도원화학"></a><span>깨끗한 화학, 안전한 내일</span></header><nav class="tabs s17-tabs">';
    D.boards.S17.forEach(function (b) { h += '<a href="' + href('S17', 'b', b.name) + '"' + (active === b.name ? ' class="on"' : '') + '>' + esc(b.name) + '</a>'; });
    return { html: h + '</nav><main class="s17-main">' + body + '</main><footer class="s17-f">도원화학㈜ · 해원시 해원공단로 77<br>© DOWON CHEMICAL. All rights reserved.</footer>', title: title || '도원화학' };
  }
  var S17_IMG = { '회사소개': 'img/ad/plant.jpg', '제품 안내': 'img/ad/lab.jpg', '소식': 'img/ad/engineer.jpg' };
  function s17List(board) {
    var all = sitePosts('S17', board || '');
    var hero = !board ? '<div class="s17-hero2" style="background-image:url(&quot;img/ad/plant.jpg&quot;)"><div><small>DOWON CHEMICAL · SINCE 1997</small><b>깨끗한 화학,<br>안전한 내일</b><span>해원공단 본공장 · 공정용 세척액 · 다목적 세정제 · 산업 부산물 처리</span></div></div>' +
      '<div class="s17-stats"><div><b>28</b><span>년</span><small>해원과 함께</small></div><div><b>2,000</b><span>일</span><small>무재해</small></div><div><b>2</b><span>개</span><small>생산 라인</small></div></div>' +
      '<div class="s17-quick">' + D.boards.S17.map(function (b) { return '<a href="' + href('S17', 'b', b.name) + '" style="background-image:linear-gradient(rgba(16,36,70,.5),rgba(16,36,70,.78)),url(&quot;' + (S17_IMG[b.name] || '') + '&quot;)"><b>' + esc(b.name) + '</b><span>' + ({ '회사소개': '1997년부터 해원공단에서', '제품 안내': '공정용 세척액 · 세정제', '소식': '도원 사람들 · 사회공헌' }[b.name] || '') + '</span></a>'; }).join('') + '</div><h2 class="s17-sec">최근 소식</h2>'
      : '<div class="s17-band" style="background-image:linear-gradient(rgba(16,36,70,.55),rgba(16,36,70,.8)),url(&quot;' + (S17_IMG[board] || '') + '&quot;)"><b>' + esc(board) + '</b></div>';
    if (board === '제품 안내') return s17Shell(board, hero + '<div class="s17-prods">' + all.map(function (o) {
      var code = (o.p.t.match(/^(DW-\d+)/) || [])[1] || '', nm = o.p.t.replace(/^DW-\d+\s*·\s*/, '');
      return '<a class="s17-pc" href="' + href('S17', 'p', o.p.id) + '"><span class="s17-code">' + esc(code) + '</span><b>' + esc(nm) + '</b><p>' + esc(excerpt(o.p.x, 46)) + '</p><em>제품 상세 ›</em></a>';
    }).join('') + '</div>');
    return s17Shell(board || '', hero + '<ul class="s17-list">' + all.map(function (o) {
      return '<li><a href="' + href('S17', 'p', o.p.id) + '"><em>' + esc(o.p.b) + '</em><b>' + esc(o.p.t) + '</b><span>' + ymd(o.p.d) + '</span></a></li>';
    }).join('') + '</ul>');
  }
  function s17Post(p) {
    if (p.b === '제품 안내') {
      var code = (p.t.match(/^(DW-\d+)/) || [])[1] || '', nm = p.t.replace(/^DW-\d+\s*·\s*/, '');
      var lines = p.x.split('\n'), bul = lines.filter(function (l) { return /^·/.test(l.trim()); }).map(function (l) { return l.replace(/^·\s*/, '').trim(); });
      var warn = bul.filter(function (l) { return /인화|화기|판매하지|취급|확인하십시오|쓰지 마/.test(l); }), spec = bul.filter(function (l) { return warn.indexOf(l) < 0; });
      var rest = lines.filter(function (l) { return !/^·/.test(l.trim()); }).join('\n');
      return s17Shell(p.b, '<div class="s17-pd"><span class="s17-code big">' + esc(code) + '</span><h1>' + esc(nm) + '</h1><div class="s17-pdate">제품 정보 갱신 ' + ymd(p.d) + '</div></div>' +
        '<article class="post-x s17-px">' + rich(rest, p.id) + '</article>' +
        (spec.length ? '<h2 class="s17-sec">제품 특성</h2><ul class="s17-spec">' + spec.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') +
        (warn.length ? '<div class="s17-warn"><b>⚠ 취급 주의</b><ul>' + warn.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>' : '') +
        '<div class="s17-contact">제품 문의 · 영업팀 055-0880-7000 · 평일 09:00~18:00</div>', p.t);
    }
    return s17Shell(p.b, '<div class="s17-ph"><em>' + esc(p.b) + '</em><h1>' + esc(p.t) + '</h1><div>' + ymd(p.d) + '</div></div><article class="post-x">' + rich(p.x, p.id) + '</article>', p.t);
  }
  SK.S17 = { list: s17List, post: s17Post, shell: s17Shell };

  // ── S19 와글TV ([임시] 12-03, 옛 가칭 뷰튜브) · 가상 동영상 사이트. 소리 없이 자막 ─────
  var S19_CH = { '해원 사건파일': ['#c62828', 'vt_casefile'], '진실의 방': ['#4a148c', 'vt_truthroom'], '오늘의 미스터리': ['#1e3a5f', 'vt_mystery'], '남은 오후': ['#6d6a5f', 'vt_daily'] };
  function s19Name(b) { return /\[작가\]/.test(b) ? tbd('채널 이름 · 작가') : esc(b); }
  function s19Topic(t) { var m = (t || '').match(/^\(주제\)\s*(.*)$/); return m ? tbd('제목 · 작가') + '<small class="vt-topic">주제: ' + esc(m[1]) + '</small>' : esc(t); }
  function s19Views(v) { v = +v || 0; return v >= 10000 ? (Math.round(v / 1000) / 10) + '만회' : v.toLocaleString() + '회'; }
  function s19Av(b, big) { var c = (S19_CH[b] || ['#555'])[0]; return '<span class="vt-av' + (big ? ' big' : '') + '" style="background:' + c + '">' + (/\[작가\]/.test(b) ? '?' : esc(b.charAt(0))) + '</span>'; }
  function s19Thumb(p, big) { var c = (S19_CH[p.b] || ['#555'])[0]; return '<span class="vt-thumb' + (big ? ' big' : '') + '" style="--vt:' + c + '"><i aria-hidden="true">▶</i><em>' + (4 + (+hash(p.id) % 18)) + ':' + ('0' + (+hash(p.id + 's') % 60)).slice(-2) + '</em></span>'; }
  function s19Shell(active, body, title, q) {
    var chips = '<a href="#/S19"' + (!active ? ' class="on"' : '') + '>전체</a>' + (D.boards.S19 || []).map(function (b) { return '<a href="' + href('S19', 'b', b.name) + '"' + (active === b.name ? ' class="on"' : '') + '>' + s19Name(b.name) + '</a>'; }).join('');
    return { html: '<header class="vt-h"><a class="vt-logo" href="#/S19"><b>▶</b>와글TV</a><form class="vt-q" data-video-search><input type="search" name="q" aria-label="와글TV 검색" placeholder="영상 검색" value="' + esc(q || '') + '" enterkeyhint="search"><button>검색</button></form></header><nav class="vt-chips">' + chips + '</nav><main class="vt-main">' + body + '</main><footer class="vt-f">와글TV · 소리 없는 화면, 자막으로 봅니다</footer>', title: title || '와글TV' };
  }
  function s19Card(o) {
    var p = o.p;
    return '<li><a href="' + href('S19', 'p', p.id) + '">' + s19Thumb(p) + '<div class="vt-meta">' + s19Av(p.b) + '<div><b>' + s19Topic(p.t) + '</b><span>' + s19Name(p.b) + ' · 조회수 ' + s19Views(p.v) + ' · ' + ymd(p.d) + '</span></div></div></a></li>';
  }
  function s19List(board, q) {
    var all = sitePosts('S19', board || '');
    var kw = (q && q.q || '').trim();
    if (kw) all = all.filter(function (o) { return (o.p.t + ' ' + o.p.b).indexOf(kw) >= 0; });
    if (board) {
      var b = (D.boards.S19 || []).find(function (x) { return x.name === board; }) || { desc: '' }, c = (S19_CH[board] || ['#555'])[0];
      var subs = (b.desc.match(/구독자\s*([^·]+)/) || [])[1] || '', desc = b.desc.replace(/구독자\s*[^·]+·\s*/, '').replace(/\s*\[임시\]$/, '');
      return s19Shell(board, '<div class="vt-banner" style="background:linear-gradient(120deg,' + c + ',#111)"></div><div class="vt-ch">' + s19Av(board, 1) + '<div><h1>' + s19Name(board) + '</h1><p>@' + ((S19_CH[board] || [, 'channel'])[1]) + ' · 구독자 ' + (/작가/.test(subs) ? tbd() : esc(subs.trim())) + ' · 동영상 ' + all.length + '개</p><p class="vt-desc">' + esc(desc) + '</p></div></div>' +
        '<button class="vt-sub" data-act="toast" data-msg="구독할 수 없습니다.">구독</button><h2 class="vt-sec">동영상</h2><ul class="vt-list">' + all.map(s19Card).join('') + '</ul>', board);
    }
    return s19Shell('', (kw ? '<p class="vt-kw">‘' + esc(kw) + '’ 검색 결과 ' + all.length + '개</p>' : '') + '<ul class="vt-list">' + all.map(s19Card).join('') + '</ul>' +
      (kw && !all.length ? '<p class="vt-kw">일치하는 영상이 없습니다. 다른 제목이나 채널 이름으로 검색해 보세요.</p>' : ''), kw ? '와글TV 검색' : '', kw);
  }
  function s19Post(p) {
    var more = sitePosts('S19', p.b).filter(function (o) { return o.p.id !== p.id; });
    var parts = p.x.split(/\n*\[자막\]\n/), desc = parts[0].trim(), subs = (parts[1] || '').trim();
    var body = desc ? rich(desc, p.id) : tbd();
    return s19Shell(p.b, '<div class="vt-player">' + s19Thumb(p, 1) + '<span class="vt-mute">🔇 소리 없음 · 자막</span></div>' +
      '<div class="vt-info"><h1>' + s19Topic(p.t) + '</h1><p>조회수 ' + s19Views(p.v) + ' · ' + ymd(p.d) + '</p>' +
      '<div class="vt-row"><a href="' + href('S19', 'b', p.b) + '">' + s19Av(p.b) + '<b>' + s19Name(p.b) + '</b></a><button class="vt-sub" data-act="toast" data-msg="구독할 수 없습니다.">구독</button></div>' +
      '<details class="vt-box" open><summary>설명란</summary>' + body + '</details>' +
      '<div class="vt-box"><b>자막</b>' + (subs ? subs.split(/\n{2,}/).map(function (x) { return '<p>' + esc(x).replace(/\n/g, '<br>') + '</p>'; }).join('') : '<p>' + tbd('자막 · 작가') + '</p>') + '</div></div>' +
      commentsHTML(p, { label: '댓글' }) + (more.length ? '<h2 class="vt-sec">이 채널의 다른 영상</h2><ul class="vt-list sm">' + more.map(s19Card).join('') + '</ul>' : ''), p.b);
  }
  SK.S19 = { list: s19List, post: s19Post, shell: s19Shell };

  // ── S20 럭키백과 (12-03 작가 이름) · 국어사전 형식의 낱말 사전 ─────
  var WIKI = {}; (D.wiki || []).forEach(function (w) { WIKI[w.t] = w; });
  function wikiLink(t) { return WIKI[t] ? '<a class="wk-l" href="' + href('S20', 'w', t) + '">' + esc(t) + '</a>' : esc(t); }
  function wikiSense(m) { return esc(m).replace(/『([^』]+)』/g, '<span class="dc-f">『$1』</span>').replace(/≒(\S+?)\./g, '<span class="dc-syn">≒$1</span>.'); }
  function wikiEntry(w, full) {
    var head = '<div class="dc-head"><b class="dc-w">' + esc(w.t) + '</b>' + (w.o ? '<span class="dc-o">(' + esc(w.o) + ')</span>' : '') + '</div>';
    var pos = '<div class="dc-pos">「' + esc(w.p) + '」' + (w.f ? ' <span class="dc-f">『' + esc(w.f) + '』</span>' : '') + '</div>';
    var senses = w.m.length > 1 ? '<ol class="dc-m">' + w.m.map(function (m, i) { return '<li><span>「' + (i + 1) + '」</span>' + wikiSense(m) + '</li>'; }).join('') + '</ol>' : '<p class="dc-m1">' + wikiSense(w.m[0] || '') + '</p>';
    return head + pos + senses + (full && w.see.length ? '<div class="dc-see"><b>참고 어휘</b> ' + w.see.map(wikiLink).join(', ') + '</div>' : '');
  }
  function wikiShell(body, title, q) {
    return { html: '<header class="wk-h"><a class="wk-logo" href="#/S20"><b>?</b><span>럭키백과<small>우리말 낱말 사전</small></span></a></header>' +
      '<form class="wk-q" onsubmit="location.hash=\'#/S20?q=\'+encodeURIComponent(this.q.value);return false"><input name="q" type="search" value="' + esc(q || '') + '" placeholder="낱말 검색" autocomplete="off"><button>검색</button></form>' +
      '<main class="wk-main">' + body + '</main><footer class="wk-f">럭키백과</footer>', title: title || '럭키백과' };
  }
  function wikiPage(parts, q) {
    var what = parts[1], arg = parts[2] ? decodeURIComponent(parts[2]) : '', all = (D.wiki || []).slice().sort(function (a, b) { return a.t < b.t ? -1 : 1; });
    if (what === 'w') {
      var w = WIKI[arg];
      return wikiShell('<article class="wk-doc dc">' + (w ? wikiEntry(w, true) : '<h1>' + esc(arg) + '</h1><p class="wk-none">사전에 없는 낱말입니다.</p>') + '</article>', arg);
    }
    var t = ((q && q.q) || '').trim();
    if (t) {
      if (WIKI[t]) { location.replace('#/S20/w/' + encodeURIComponent(t)); return wikiShell('', t); }
      var hits = all.filter(function (o) { return o.t.indexOf(t) >= 0; }).concat(all.filter(function (o) { return o.t.indexOf(t) < 0 && o.m.join(' ').indexOf(t) >= 0; }));
      return wikiShell('<div class="wk-doc"><p class="wk-from">‘' + esc(t) + '’ 검색 결과 ' + hits.length + '건</p>' + (hits.length ? '<ul class="dc-list">' + hits.map(function (o) {
        return '<li><a href="' + href('S20', 'w', o.t) + '"><b>' + esc(o.t) + '</b>' + (o.o ? ' <small>(' + esc(o.o) + ')</small>' : '') + '<span>' + esc(excerpt(o.m[0].replace(/『[^』]+』\s*/g, ''), 48)) + '</span></a></li>';
      }).join('') + '</ul>' : '<p class="wk-none">찾는 낱말이 없습니다.</p>') + '</div>', '검색', t);
    }
    // 첫 화면: 가나다순 색인
    var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', MAP = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' }, groups = {};
    all.forEach(function (o) { var c = o.t.charCodeAt(0) - 0xAC00, k = c >= 0 && c < 11172 ? CHO.charAt(Math.floor(c / 588)) : '#'; k = MAP[k] || k; (groups[k] = groups[k] || []).push(o); });
    var pick = all[+hash(NOW.slice(0, 10) + 'dc') % (all.length || 1)];
    return wikiShell('<div class="wk-doc">' + (pick ? '<section class="dc-today"><small>오늘의 낱말</small>' + wikiEntry(pick, false) + '</section>' : '') +
      '<p class="wk-from">표제어 ' + all.length + '개 · 가나다순</p>' + Object.keys(groups).sort().map(function (k) {
        return '<section class="dc-idx"><h2>' + k + '</h2><p>' + groups[k].map(function (o) { return wikiLink(o.t); }).join(' · ') + '</p></section>';
      }).join('') + '</div>', '럭키백과');
  }


  // ── 라우터 ─────────────────────────────────────────────
  function parse(hash) {
    var raw = (hash === undefined ? location.hash : hash).replace(/^#\/?/, ''), qi = raw.indexOf('?'), q = {};
    if (qi >= 0) { raw.slice(qi + 1).split('&').forEach(function (kv) { var a = kv.split('='); if (a[0]) q[a[0]] = decodeURIComponent((a[1] || '').replace(/\+/g, ' ')); }); raw = raw.slice(0, qi); }
    return { parts: raw.split('/').filter(Boolean).map(decodeURIComponent), q: q };
  }
  var curPhone = (function () { try { return sessionStorage.getItem('hw4-cur') || ''; } catch (e) { return ''; } })(); // 휴대폰 인터넷에서 연 사이트
  var scrollEntries = new Map(), currentEntry, nextEntry = 0;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  function route() {
    closeSheet();
    var r = parse(), parts = r.parts, q = r.q, site = parts[0], out;
    if (PHONE_SLUG[site]) { location.replace('#/' + PHONE_SLUG[site]); return; }
    if (DEVS[site] && (!DEVS[site].lock || isOpen(site))) curPhone = site;
    else if (!site) curPhone = '';
    try { sessionStorage.setItem('hw4-cur', curPhone); } catch (e) { }
    // 휴대폰에서 연 사이트는 그 휴대폰 주인 계정으로 자동 로그인 (즐겨찾기·주소창 모두)
    if (curPhone && site !== curPhone) {
      var ap = (D.auth.auto[curPhone] || []).find(function (x) { return x[0] === site; });
      if (ap && st.sess[skey(site)] !== ap[1]) { st.sess[skey(site)] = ap[1]; save(); }
    }
    if (!site) out = hub();
    else if (DEVS[site]) out = devPage(site, parts);
    else if (PUBLIC_WEB[curPhone] && PUBLIC_WEB[curPhone].indexOf(site) < 0 && site !== 'S20') out = { html: '<div class="m-empty"><i>🚫</i><b>이 휴대폰에서는 열 수 없는 페이지입니다</b><p>즐겨찾기한 사이트만 열 수 있습니다.</p></div>', title: '인터넷' };
    else if (site === 'S6' && parts[1] === 'buy') out = s6Buy();
    else if (site === 'find') out = findPage(q);
    else if (site === 'S20') out = wikiPage(parts, q);
    else if (site === 'check') out = checkPage();
    else if (site === 'gm') out = gmPage();
    else if (site === 'reset') out = resetPage();
    else if (SK[site]) {
      var sk = SK[site], what = parts[1];
      if (sk.gate && sk.gate() && what !== 'login') out = s7Gate();
      else if (!what) out = sk.list('', q);
      else if (what === 'b') out = sk.list(parts[2], q);
      else if (what === 'p') out = POST[parts[2]] ? sk.post(POST[parts[2]]) : sk.list('', q);
      else if (what === 'search') out = sk.search ? sk.search(q) : searchPage(site, q);
      else if (what === 'login') out = loginPage(site, q);
      else if (what === 'me') out = mePage(site);
      else if (what === 'msg') out = msgPage(site, parts[2]);
      else if (what === 'u') out = sk.user ? sk.user(parts[2]) : userPage(site, parts[2]);
      else if (what === 'c' && sk.company) out = sk.company(parts[2]);
    }
    if (!out) out = hub();
    if (currentEntry) scrollEntries.set(currentEntry, window.scrollY);
    var app = document.getElementById('app');
    var album = app.querySelector('[data-album]');
    var state = history.state || {};
    var entry = state.hwScroll;
    if (!scrollEntries.has(entry)) {
      entry = ++nextEntry;
      history.replaceState(Object.assign({}, state, {
        hwScroll: entry,
        albumBack: !!(album && album.dataset.album === site && parts[1] === 'photo' && parts[2])
      }), '');
    }
    currentEntry = entry;
    app.className = 'skin-' + (out.skin || site || 'hub');
    document.body.className = 'b-' + (out.skin === 'dev' ? 'dev' : (site || 'hub'));
    // 허브로 가는 버튼은 두지 않는다(허브로는 브라우저 뒤로 가기). 휴대폰에서 연 사이트만 휴대폰으로 돌아가는 버튼을 단다.
    // 휴대폰에서 연 사이트는 그 휴대폰의 인터넷 앱 안에서 보인다(위에 브라우저 막대)
    var inWeb = curPhone && site !== curPhone && (SK[site] || site === 'find' || site === 'S20');
    app.innerHTML = (inWeb ? webBar(curPhone, site) : '') + out.html;
    document.body.classList.toggle('in-web', !!inWeb);
    document.title = out.title ? out.title : (SITE[site] ? SITE[site].name : '홈');
    // 처음 연 대화방은 최근 메시지에서 시작하고, 방문한 화면은 읽던 위치로 돌아간다.
    var y = scrollEntries.get(entry);
    window.scrollTo(0, y === undefined && app.querySelector('.chat') ? document.documentElement.scrollHeight : (y || 0));
    var cj = app.querySelector('.cal-jump .on'); if (cj) cj.parentNode.scrollLeft = cj.offsetLeft - cj.parentNode.offsetWidth / 2 + cj.offsetWidth / 2;
    clearInterval(route.dl);
    var downloads = app.querySelectorAll('[data-late]');
    if (downloads.length) route.dl = setInterval(function () {
      for (var i = 0; i < downloads.length; i++) {
        var el = downloads[i], l = lateAtt(el.dataset.late, el.dataset.lateIndex);
        if (!l) continue;
        if (l.ready) { route(); return; }
        el.querySelector('.m-pct').textContent = l.pct + '%';
        el.querySelector('.m-eta').textContent = remainingDownload(l.left);
        el.querySelector('.m-prog span').style.width = l.pct + '%';
      }
    }, 1000);
  }
  function searchPage(site, q) {
    var hits = searchHits(site, q.q || '');
    var rows = hits.map(function (o) {
      return '<li class="s1-row"><a href="' + href(site, 'p', o.p.id) + '"><div class="s1-t">' + esc(titleOf(o.p, o.s)) + '</div><div class="s1-m">' + esc(o.p.b) + ' · ' + esc(nick(o.p.a)) + ' · ' + short(o.p.d) + '</div></a></li>';
    }).join('');
    var body = searchForm(site, q.q, '제목·내용·닉네임') + (q.q ? '<p class="hits">‘' + esc(q.q) + '’ 검색 결과 ' + hits.length + '건</p>' : '') + '<ul class="s1-list">' + rows + '</ul>';
    return site === 'S1' ? s1Shell('', body, '검색') : site === 'S6' ? s6Shell('', body, '검색') : SHELL_OF[site](body, '검색');
  }

  // ── 이벤트 ─────────────────────────────────────────────
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.dataset.login) {
      e.preventDefault();
      var site = f.dataset.login, ok = tryLogin(site, f.id.value, f.pw.value);
      if (!ok) { var er = f.querySelector('.login-err'); er.hidden = false; er.textContent = '아이디 또는 비밀번호가 일치하지 않습니다.'; f.pw.value = ''; return; }
      var before = location.hash;
      location.hash = f.dataset.next || '#/' + site + '/me';
      if (location.hash === before) route();
      return;
    }
    if (f.dataset.gm) {
      e.preventDefault();
      var gerr = f.querySelector('.login-err'), gbtn = f.querySelector('.btn'); gbtn.disabled = true;
      gmOpen(f.code.value.trim()).then(function (ok) { gbtn.disabled = false; if (ok) route(); else { gerr.hidden = false; gerr.textContent = 'GM 코드가 맞지 않습니다.'; } });
      return;
    }
    if (f.dataset.s11go) {
      e.preventDefault();
      var u = f.u.value.trim().toLowerCase().replace(/^.*\//, '').replace(/^@/, '');
      if (u === S11_OWNER) { location.hash = href('S11', 'b', '일상'); return; }
      var er2 = f.querySelector('.login-err'); er2.hidden = false; er2.textContent = u ? '존재하지 않는 블로그입니다.' : '주소를 입력하세요.';
      return;
    }
    if (f.dataset.vault) {
      e.preventDefault();
      var dev = f.dataset.vault, v = f.pw.value.replace(/[\s.,·\-]/g, '');
      if (unlockAttempt(dev, v)) { if (DEVS[dev]) curPhone = dev; route(); return; }
      var w = lockedFor(dev);
      if (w) { route(); toast(w + '초 동안 입력할 수 없습니다.'); return; }
      var er3 = f.querySelector('.login-err'); er3.hidden = false; er3.textContent = DEVS[dev] ? '번호가 맞지 않습니다.' : '비밀번호가 맞지 않습니다.'; f.pw.value = '';
      return;
    }
    if (f.hasAttribute('data-video-search')) {
      e.preventDefault();
      var keyword = f.q.value.trim();
      location.hash = href('S19') + (keyword ? qs({ q: keyword }) : '');
      return;
    }
    if (f.classList.contains('addr')) { e.preventDefault(); addrGo(f.q.value); return; }
    if (f.classList.contains('search')) {
      e.preventDefault();
      var o = { q: f.q.value }; if (f.y && f.y.value) o.y = f.y.value;
      location.hash = href(f.dataset.site, 'search') + qs(o);
    }
  });
  document.addEventListener('click', function (e) {
    if (e.target.classList.contains('sheet-bg')) { closeSheet(); return; }
    var a = e.target.closest('[data-act],[data-ext]');
    if (!a) return;
    if (a.dataset.ext) { e.preventDefault(); toast('외부 페이지로 연결할 수 없습니다.'); return; }
    var act = a.dataset.act;
    if (act === 'album-back' && history.state && history.state.albumBack && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault(); history.back();
    } else if (act === 'logout') { e.preventDefault(); delete st.sess[skey(a.dataset.site)]; save(); location.hash = '#/' + a.dataset.site; route(); }
    else if (act === 'reset') {
      if (confirm('이 기기의 로그인과 잠금 해제 기록을 모두 지울까요? (다음 게임 전에 누르세요)')) wipe();

    } else if (act === 'reset-go') { e.preventDefault(); wipe(); location.hash = '#/';
    } else if (act === 'check-run') { e.preventDefault(); a.disabled = true; runCheck();
    } else if (act === 'auto') {
      e.preventDefault();
      // 휴대폰 즐겨찾기: 그 휴대폰 주인 계정으로 자동 로그인하고 연다
      var pair = (D.auth.auto[a.dataset.dev] || []).find(function (x) { return x[0] === a.dataset.site; });
      if (pair) { st.sess[skey(pair[0], a.dataset.dev)] = pair[1]; save(); }
      location.hash = pair && a.dataset.dev === 'S3' ? href(pair[0], 'me') : a.dataset.to ? href(a.dataset.site, a.dataset.to) : '#/' + a.dataset.site;
    } else if (act === 'retry') { e.preventDefault(); a.disabled = true; a.textContent = '연결 중…'; setTimeout(function () { a.disabled = false; a.textContent = '다시 시도'; toast('연결할 수 없습니다.'); }, 1400);
    } else if (act === 'loadmore') { e.preventDefault(); a.disabled = true; a.classList.add('loading'); a.innerHTML = '<i class="spin"></i>불러오는 중…';
    } else if (act === 'like') {
      e.preventDefault();
      var id = a.dataset.id, on = !st.like[id];
      if (on) st.like[id] = 1; else delete st.like[id];
      save();
      a.classList.toggle('on', on); a.setAttribute('aria-pressed', on);
      a.innerHTML = '<i>' + (on ? '♥' : '♡') + '</i>좋아요 <b>' + num(+a.dataset.n + (on ? 1 : 0)) + '</b>';
    } else if (act === 'share') { e.preventDefault(); shareSheet();
    } else if (act === 'share-copy') {
      e.preventDefault(); closeSheet();
      var url = location.href;
      try { navigator.clipboard.writeText(url).then(function () { toast('링크를 복사했습니다.'); }, function () { toast('링크를 복사하지 못했습니다.'); }); } catch (x) { toast('링크를 복사하지 못했습니다.'); }
    } else if (act === 'share-app') { e.preventDefault(); closeSheet(); toast('이 기기에서는 앱을 열 수 없습니다.');
    } else if (act === 'share-close') { e.preventDefault(); closeSheet();
    } else if (act === 'play') { e.preventDefault(); toast('파일을 재생할 수 없습니다. (손상된 파일)');
    } else if (act === 'gm-all') {
      e.preventDefault(); ['S12', 'S13', 'S14', 'S15', 'S18', 'S3F', 'S13F'].forEach(function (d) { st.open[d] = true; }); save(); toast('휴대폰과 보안 폴더를 모두 열었습니다.'); route();
    } else if (act === 'gm-att') {
      e.preventDefault(); st.first = st.first || {}; st.first.S13 = Date.now() - 16 * 60 * 1000; save(); toast('첨부 4를 받았습니다.'); route();
    } else if (act === 'gm-out') { e.preventDefault(); try { sessionStorage.removeItem(GM_KEY); } catch (x) { } route();
    } else if (act === 'lk-yes') { e.preventDefault(); st.lkwarn = (st.lkwarn || 0) + 1; save(); route();
    } else if (act === 'lk-no') { e.preventDefault(); st.lkwarn = 0; save(); location.hash = href(a.dataset.dev);
    } else if (act === 'toast') { e.preventDefault(); toast(a.dataset.msg || '');
    } else if (act === 'fav') {
      e.preventDefault();
      var fl = favOf(a.dataset.dev), fi = fl.indexOf(a.dataset.site);
      if (fi >= 0) fl.splice(fi, 1); else fl.push(a.dataset.site);
      favSet(a.dataset.dev, fl); toast(fi >= 0 ? '즐겨찾기에서 뺐습니다.' : '즐겨찾기에 넣었습니다.'); route();
    } else if (act === 'fav-del') {
      e.preventDefault();
      favSet(a.dataset.dev, favOf(a.dataset.dev).filter(function (x) { return x !== a.dataset.site; })); route();
    } else if (act === 'fav-reset') { e.preventDefault(); favSet(a.dataset.dev, null); toast('즐겨찾기를 처음대로 되돌렸습니다.'); route();
    } else if (act === 'calc') { e.preventDefault(); calcKey(a.dataset.k);
    } else if (act === 'rec-play') { e.preventDefault(); recPlay(a.closest('.rec-p')); }
  });

  // 계산기
  var calcS = { v: '0', acc: null, op: null, fresh: true };
  function calcKey(k) {
    var c = calcS, el = document.querySelector('.calc-d');
    function n(x) { return parseFloat(x) || 0; }
    function run() { var a = c.acc, b = n(c.v); return c.op === '+' ? a + b : c.op === '−' ? a - b : c.op === '×' ? a * b : c.op === '÷' ? (b ? a / b : 0) : b; }
    if (/[0-9]/.test(k)) { c.v = c.fresh || c.v === '0' ? k : c.v + k; c.fresh = false; }
    else if (k === '.') { if (c.fresh) { c.v = '0.'; c.fresh = false; } else if (c.v.indexOf('.') < 0) c.v += '.'; }
    else if (k === 'C') { c.v = '0'; c.acc = null; c.op = null; c.fresh = true; }
    else if (k === '±') c.v = String(-n(c.v));
    else if (k === '%') c.v = String(n(c.v) / 100);
    else if (k === '=') { if (c.op) { c.v = String(+run().toPrecision(12)); c.op = null; c.acc = null; c.fresh = true; } }
    else { if (c.op && !c.fresh) c.v = String(+run().toPrecision(12)); c.acc = n(c.v); c.op = k; c.fresh = true; }
    if (el) el.textContent = c.v;
  }
  // 녹음 재생: 소리 없이 자막만 한 줄씩. 재생 바가 함께 찬다
  function recPlay(box) {
    if (!box) return;
    var lines = box.querySelectorAll('.rec-sub p'), bar = box.querySelector('.rec-bar span'), btn = box.querySelector('.rec-go'), i = 0;
    clearInterval(recPlay.t);
    lines.forEach(function (l) { l.hidden = true; });
    btn.disabled = true; btn.textContent = '재생 중 · 소리 없이 자막';
    function step() {
      if (i < lines.length) { lines[i].hidden = false; i++; bar.style.width = Math.round(i / lines.length * 100) + '%'; }
      else { clearInterval(recPlay.t); btn.disabled = false; btn.textContent = '▶ 다시 재생'; }
    }
    step(); recPlay.t = setInterval(step, 1800);
  }
  // 인터넷 주소창: 치는 동안 맞는 사이트 목록
  document.addEventListener('input', function (e) {
    var f = e.target.closest('.web form.addr'); if (!f) return;
    var box = document.querySelector('.web .sugg'), q = e.target.value;
    box.hidden = !q.trim(); box.innerHTML = q.trim() ? suggHTML(q) : '';
  });
  // 즐겨찾기 타일 길게 누르기 → 삭제 단추
  var pressT;
  document.addEventListener('pointerdown', function (e) {
    var t = e.target.closest('.tile'); if (!t) return;
    pressT = setTimeout(function () { t.classList.add('del'); t.dataset.held = '1'; }, 600);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { clearTimeout(pressT); }); });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('.tile'); if (t && t.dataset.held && !e.target.closest('.tile-x')) { e.preventDefault(); e.stopPropagation(); delete t.dataset.held; }
  }, true);
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('.tile')) e.preventDefault(); });
  // 금방울당 회원 구매 내역 (하늘바라기 휴대폰의 바로가기에서)
  function s6Buy() {
    var me = sess('S6');
    if (me !== 'haneul_mideum') return s6Shell('', '<h2 class="pg-h">구매 내역</h2>' + lockBox('S6', '로그인이 필요합니다.'), '구매 내역');
    var list = D.posts.filter(function (p) { return p.s === 'S12' && p.b === '구매 내역'; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return s6Shell('', '<h2 class="pg-h">구매 내역 · ' + esc(nick(me)) + '님</h2>' + list.map(function (p) { return '<section class="s6-buy"><h3>' + esc(p.t) + '</h3>' + rich(p.x, p.id) + '</section>'; }).join(''), '구매 내역');
  }

  function wipe() { st = mem = { sess: {}, open: {}, fail: {}, like: {} }; save(); try { localStorage.removeItem(FAV_KEY); } catch (e) { } curPhone = ''; route(); toast('기록을 지웠습니다.'); }

  window.addEventListener('hashchange', route);
  // 휴대폰 홈에서 뒤로 가기를 눌러도 사이트를 빠져나가지 않게: 홈에 한 칸을 더 쌓아 둔다
  function atPhoneHome() { var p = parse().parts; return !!(DEVS[p[0]] && !p[1]); }
  function guardHome() { try { if (atPhoneHome() && !(history.state && history.state.hw)) history.pushState(Object.assign({}, history.state, { hw: 1 }), '', location.href); } catch (e) { } }
  window.addEventListener('popstate', function () { if (atPhoneHome()) setTimeout(guardHome, 0); });
  window.addEventListener('hashchange', guardHome);
  setTimeout(guardHome, 0);
  route();

  // 오프라인: 한 번 연 화면과 사진은 기기에 저장해 두고, 인터넷이 끊겨도 연다 (https에서만)
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/chk=/.test(location.search)) {
    navigator.serviceWorker.register('sw.js').then(function () {
      // 사진은 화면이 한가할 때 한 장씩 미리 받아 둔다
      var list = ['img/S2-WALL.jpg', 'img/S12-WALL.webp', 'img/S14-WALL.webp', 'img/S15-WALL.webp', 'img/S2-WALL-GOSU.webp', 'img/S18-WALL.webp']
        .concat(Object.keys(PHOTO).map(function (k) { return PHOTO[k]; }));
      var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 400); };
      (function warm() { var u = list.shift(); if (!u) return; fetch(u).catch(function () {}).then(function () { idle(warm); }); })();
    }).catch(function () {});
  }
})();

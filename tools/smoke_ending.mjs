// 엔딩북 점검: 한 기기로 처음부터 끝까지 넘기고, 결과 코드로 다른 기기에서 불러온다.
//   (cd site && python3 -m http.server 8765) 를 띄운 뒤  node tools/smoke_ending.mjs [스크린샷폴더]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const BASE = process.env.BASE || 'http://localhost:8765/ending/';
const OUT = process.argv[2];
const errs = [];
const b = await pw.chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error' && !/qrcode|ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
let n = 0;
const shot = async (name, pg = p) => { if (OUT) await pg.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const click = (sel) => p.click(sel);
const next = () => click('.nav [data-go="1"]');
const h2 = () => p.textContent('main h2');
const text = () => p.textContent('main');
const check = (ok, msg) => { if (!ok) { errs.push('실패: ' + msg); console.log('  ✗', msg); } else console.log('  ✓', msg); };

await p.goto(BASE); await p.evaluate(() => localStorage.clear()); await p.reload();
await shot('intro');
await click('.intro [data-go="1"]');
check(/최종 투표 결과/.test(await h2()), '투표 질문');
await shot('vote');
await click('[data-set="vote"][data-val="외골수"]');
check(/원탁을 확인/.test(await h2()), '병뚜껑 공개 여부를 묻는다');
await click('[data-set="cap"][data-val="0"]');
check(/외골수 지목/.test(await h2()), '외골수 지목 장면');
let t = await text();
check(/바지 주머니 속에서 뚜껑/.test(t) && !/원탁 가운데 흰 뚜껑/.test(t), '병뚜껑 비공개 갈래만');
check(/읽는 사람 · 외골수/.test(t), '읽는 사람 = 지목된 사람');
check(!/\[/.test(await p.textContent('.text')), '본문에 대괄호 없음');
await shot('vote-scene');
await next(); check(/문이 열리고/.test(await h2()), '문이 열리고');
await next(); check(/무엇을 골랐/.test(await h2()), '외골수 A/B 질문');
await click('[data-set="og"][data-val="B"]');
t = await text();
check(/일 분만요/.test(t) && /경찰이 소진의 바지 주머니에서 흰 뚜껑/.test(t), '② 외골수 지목×B, 뚜껑 비공개');
check(/읽는 사람 · 가우디/.test(t), '경찰 장면은 가우디');
await next(); check(/각자 고른 엔딩/.test(await h2()), '개인 엔딩 A/B');
await click('[data-set="star"][data-val="A"]'); await click('[data-set="sky"][data-val="A"]'); await click('[data-set="gaudi"][data-val="B"]');
await shot('ab');
await click('[data-act="abdone"]');
t = await text();
check(/잊지 않기로/.test(t) && /여기서 멈춥니다/.test(t) && !/이듬해 봄, 그는 해원/.test(t), '별꽃 A, 둘 다 A라 멈춤');
await shot('star-A');
await next(); t = await text(); check(/방 선생님을 떠났다면/.test(t) && !/젊은 상담 선생님에게/.test(t), '하늘바라기 A 멈춤');
check(!/임시/.test(await p.textContent('.text')), '[임시] 표시 없음');
await next(); check(/다시 재조사를/.test(await text()), '가우디 B');
await next(); check(/보안 폴더/.test(await text()), '보안 폴더 질문');
await click('[data-set="sec"][data-val="1"]');
t = await text();
check(/다음이와 함께했다면/.test(t) && /밤이면 소진은 일 분을/.test(t) && !/이듬해 봄, 소진은/.test(t) && /거기서 본 이름은/.test(t), '외골수 B · 지목됨 · 폴더 열었음');
await next(); check(/재회/.test(await h2()), '재회');
await next(); check(/마무리/.test(await h2()), '마무리');
await next(); t = await text(); check(/eunhye_song/.test(t) && /dasom1004/.test(t), '늦은 편지 아이디·비밀번호');
await shot('letter');
await next(); check(/진상 해설|원하는/.test(await text()), '진상 해설');
await next(); check(/모두 읽었습니다/.test(await h2()), '끝');
const code = (await p.textContent('.code .c')).trim();
check(/^KN-[0-9A-Z]{7}$/.test(code), '결과 코드 ' + code);
await p.waitForTimeout(800); await shot('fin');
await click('.top [data-view="book"]'); check((await p.$$('details.bk')).length >= 26, '책: 모든 절');
await shot('book');

// 다른 기기에서 코드로
const p2 = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
p2.on('pageerror', e => errs.push(e.message));
await p2.goto(BASE + '#c=' + code);
await p2.click('[data-me="가우디"]');
const mine = await p2.$$eval('.toc li.mine', els => els.map(e => e.textContent));
check(mine.length === 2 && /일 분만요/.test(mine.join()), '코드로 불러와 가우디 차례 2곳: ' + mine.join(' / '));
await shot('code-toc', p2);

// 모두 기권 → 별꽃이 그 밖의 경우
await p.evaluate(() => localStorage.clear()); await p.goto(BASE); await p.reload();
await click('.intro [data-go="1"]'); await click('[data-set="vote"][data-val="abst"]');
t = await text(); check(/읽는 사람 · 별꽃/.test(t) && /네 사람이 주먹을/.test(t) && !/다시 셋을 세어도/.test(t), '모두 기권 → 별꽃이 그 밖의 경우');

await b.close();
console.log(errs.length ? '\n문제 ' + errs.length + '개:\n' + errs.join('\n') : '\n모두 통과');
process.exit(errs.length ? 1 : 0);

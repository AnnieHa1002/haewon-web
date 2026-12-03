// 휴대폰 크기로 모든 화면을 열어 보고 스크린샷을 남긴다: node tools/smoke.mjs [출력폴더]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
import path from 'path'; import fs from 'fs';
const out = process.argv[2] || 'shots'; fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.resolve('site/index.html');
const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
async function go(h, name, full = false) {
  await page.goto(url + h); await page.waitForTimeout(120);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
}
const routes = [
  ['#/', 'hub'], ['#/S1', 's1'], ['#/S1/b/천명타워 유족방', 's1-tower'], ['#/S1/p/S1-TOWER-001', 's1-post'],
  ['#/S1/b/산재·사고 유족방', 's1-sanjae'], ['#/S1/p/S1-SANJAE-015', 's1-blind'], ['#/S1/p/S1-FREE-008', 's1-del'], ['#/S1/msg', 's1-msg'],
  ['#/S5', 's5'], ['#/S5/p/S5-SOC-001', 's5-1999'], ['#/S5/search?q=천명타워', 's5-search'],
  ['#/S9', 's9'], ['#/S9/b/천명건설 라운지', 's9-lounge'], ['#/S9/p/S9-CM-001', 's9-post'], ['#/S11', 's11'], ['#/S11/b/일상', 's11-day'], ['#/S11/p/S11-OLD-003', 's11-lock'],
  ['#/S6', 's6'], ['#/S6/b/상품', 's6-shop'], ['#/S6/p/S6-SHOP-001', 's6-post'], ['#/S8', 's8'], ['#/S8/b/고객의 소리', 's8-voc'], ['#/S8/p/S8-VOC-001', 's8-post'],
  ['#/S7', 's7-gate'], ['#/S4', 's4'], ['#/S4/p/S4-FEED-001', 's4-post'], ['#/S4/msg', 's4-dm'], ['#/S4/u/nare_nowhere', 's4-nare'], ['#/S4/search?q=wiro', 's4-search'], ['#/S2', 's2-home'], ['#/S3', 's3-home'], ['#/S3/vault', 's3-vault'],
  ['#/S12', 's12'], ['#/S12/cal', 's12-cal'], ['#/S12/call', 's12-call'], ['#/S12/s6', 's12-s6'], ['#/S13', 's13'], ['#/S13/mail', 's13-mail'], ['#/S13/doran/nare_nowhere', 's13-doran'],
  ['#/S14', 's14'], ['#/S14/doran/next_stop', 's14-chat'], ['#/S14/sms', 's14-sms'], ['#/S14/pair', 's14-pair'], ['#/S13/cal', 's13-cal'], ['#/S13/rec/S13-REC-007', 's13-rec'], ['#/S13/work', 's13-work'], ['#/S15/calc', 's15-calc'], ['#/S15/rec', 's15-rec'], ['#/S15/call', 's15-call'], ['#/S12/web', 's12-web'], ['#/S6/buy', 's6-buy'], ['#/barum', 's18-lock'], ['#/S15/mail/trash', 's15-trash'], ['#/S15/er', 's15-er'], ['#/S15/mail/archive', 's15-archive'], ['#/S15/mail/sent', 's15-sent'],
  ['#/S16', 's16'], ['#/S14/photo', 's14-album'], ['#/S15/photo', 's15-album'], ['#/S3/call', 's3-call'], ['#/S2/alarm', 's2-alarm'], ['#/S2/sms/nare_sms', 's2-fail'], ['#/check', 'check'], ['#/gm', 'gm'], ['#/reset', 'reset'], ['#/S17', 's17'], ['#/S17/p/S17-PROD-001', 's17-post'], ['#/S19', 's19'], ['#/S20', 's20'], ['#/S20/w/자연발화', 's20-doc'], ['#/S20?q=불', 's20-search'], ['#/S19/p/S19-CASE-001', 's19-video'], ['#/S15/mail/archive', 's15-archive'], ['#/find?q=DW-7', 'find-dw'], ['#/find?q=망향', 'find'],
];
await go('#/haneul', 's12-lock');
for (const [slug, pin] of [['haneul', '0717'], ['byeolkkot', '5050'], ['oegolsu', '0403'], ['gaudi', '1998']]) {
  await page.goto(url + '#/' + slug); await page.waitForTimeout(80); await page.fill('.pl-form input', pin); await page.click('.pl-form .btn'); await page.waitForTimeout(80);
}
for (const [h, n] of routes) await go(h, n);
// 로그인·잠금 해제 흐름
await page.goto(url + '#/S7'); await page.fill('input[name=id]', 'DW11-0347'); await page.fill('input[name=pw]', 'sojin0347'); await page.click('form.login-box .btn'); await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/s7-in.png` });
await go('#/S7/b/배차 기록', 's7-car');
await page.goto(url + '#/S1/login'); await page.fill('input[name=id]', 'baram_dad'); await page.fill('input[name=pw]', '1998baram'); await page.click('form.login-box .btn'); await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/s1-me.png` });
await go('#/S1/p/S1-SANJAE-029', 's1-scrap');
await go('#/S3/doran/sojin_doran', 's3-chat'); await go('#/S3/rec', 's3-rec');
await page.goto(url + '#/S3/vault'); await page.fill('.vault input', '봄,바다'); await page.click('.vault .btn'); await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/s3-vault-open.png` });
await go('#/S2/doran/next_stop', 's2-chat'); await go('#/S2/memo', 's2-memo'); await go('#/S2/photo', 's2-photo');
await page.goto(url + '#/S12/web'); await page.fill('.addr input', '금방울당 신도'); await page.press('.addr input', 'Enter'); await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/s6-room.png` });
await page.goto(url + '#/S4/login'); await page.fill('input[name=id]', 'nare_nowhere'); await page.fill('input[name=pw]', '19880924'); await page.click('form.login-box .btn'); await page.waitForTimeout(150);
await go('#/S4/msg', 's4-dm-in');
// 진행 화면
const stage = 'file://' + path.resolve('site/stage.html');
await page.goto(stage); await page.click('#go'); await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/stage-1.png` });
await page.click('#hud', { force: true }).catch(() => {});
const jump = (i, ago) => page.evaluate(([i, ago]) => { const s = JSON.parse(localStorage.getItem('hw4-stage-5')); s.i = i; s.t0 = Date.now() - ago * 60000; s.armed = i === 12 ? 'vote' : null; s.turn = 0; localStorage.setItem('hw4-stage-5', JSON.stringify(s)); }, [i, ago]);
await jump(8, 0.2); await page.goto(stage); await page.click('#resume'); await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/stage-probe.png` });
await jump(11, 2.5); await page.goto(stage); await page.click('#resume'); await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/stage-final.png` });
// 투표: 시작 버튼으로 하나, 둘, 셋을 셀 때 동시에 지목
await jump(12, 0.2); await page.goto(stage); await page.click('#resume'); await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/stage-4.png` });
await page.getByRole('button', { name: '하나, 둘, 셋 시작' }).click(); await page.waitForTimeout(4500);
await page.screenshot({ path: `${out}/stage-vote.png` });
await page.waitForTimeout(500);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/stage-panel.png` });
const state = await page.evaluate(() => localStorage.getItem('hw4-state'));
console.log('state', state);
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
await browser.close();

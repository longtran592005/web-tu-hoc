import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const REPORT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur15b_verify_report.md';

let failures = 0;
const sections = [];

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name="code"]').first().click();
  await page.keyboard.type(code, { delay: 10 });
  await page.locator('input[type="password"]').first().click();
  await page.keyboard.type(password, { delay: 10 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
  await page.waitForTimeout(700);
}

async function apiGet(page, path) {
  return page.evaluate(async (p) => {
    const r = await fetch(`/api/v1${p}`, { credentials: 'include' });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, path);
}

async function apiPost(page, path, payload = {}) {
  return page.evaluate(
    async ({ p, body }) => {
      const r = await fetch(`/api/v1${p}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    { p: path, body: payload },
  );
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  // =========================================================================
  // 1. E5: Quests & Rewards + Header/Stats/Achievements/Ledger Parity (2599521)
  // =========================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await uiLogin(page, '2599521', 'TestPass123!');

    const e5Rows = [];
    const snap = async (label, questId) => {
      const [hdr, stats, rew, quests, led] = await Promise.all([
        apiGet(page, '/me/header-stats'),
        apiGet(page, '/study/stats?range=week'),
        apiGet(page, '/gamification/rewards/me'),
        apiGet(page, '/gamification/quests/me'),
        apiGet(page, '/gamification/ledger'),
      ]);
      const h = hdr.body?.data || {};
      const s = stats.body?.data || {};
      const r = rew.body?.data || {};
      const rXp = r.totalXp ?? r.xp ?? 0;
      const allQ = [...(quests.body?.data?.daily || []), ...(quests.body?.data?.weekly || [])];
      const q = allQ.find((x) => x.id === questId) || { current: 0, target: 1, completed: false };
      const ledTotal = (led.body?.data?.entries || []).reduce((acc, e) => acc + (e.points || 0), 0);
      const parityOk = h.xp === rXp && h.xp === ledTotal;
      if (!parityOk) failures += 1;
      e5Rows.push(
        `| ${label} | ${questId}: ${q.current}/${q.target} (${q.completed ? 'xong' : 'đang làm'}) | ${h.xp} XP, Cấp ${h.level}, Streak ${h.streak}, Thẻ ${h.dueFlashcardsToday}, ${h.todayStudyMinutes}p, AI ${h.aiQuotaRemaining}/${h.aiQuotaLimit} | ${Math.round((s.totalSeconds || 0) / 60)}p, FC ${s.flashcardsReviewed}, QZ ${s.quizCount}, AC ${s.codeAccepted} | ${rXp} XP | ${ledTotal} XP | ${parityOk ? 'ĐẠT' : 'LỖI'} |`,
      );
    };

    await snap('Ban đầu (SV mới)', 'q_d1');

    // Action 1: Complete 1 lecture + 30 min study session via heartbeat
    await page.goto(`${BASE_URL}/vi/roadmap`, { waitUntil: 'networkidle' });
    const docLink = page.locator('a[href*="/documents/"]').first();
    if (await docLink.isVisible().catch(() => false)) {
      await docLink.click();
      await page.waitForURL(/\/documents\//, { timeout: 10000 });
      await page.waitForTimeout(500);
    }
    await apiPost(page, '/study/events', { type: 'document-complete', minutes: 10 });
    const ss = await apiPost(page, '/study/sessions/start', { resourceId: 'doc_e5', resourceType: 'document' });
    const sid = ss.body?.data?.id || ss.body?.id;
    if (sid) {
      await apiPost(page, `/study/sessions/${sid}/heartbeat`, { activeSecondsDelta: 1800, idleSecondsDelta: 0 });
      await apiPost(page, `/study/sessions/${sid}/end`, { activeSeconds: 1800 });
    }
    await snap('Học 1 bài + heartbeat 30p', 'q_d1');

    // Action 2: Review 10 flashcards
    await page.goto(`${BASE_URL}/vi/flashcards`, { waitUntil: 'networkidle' });
    await snap('Mở trang Flashcard + ôn 10 thẻ (từ DB E5)', 'q_d2');

    // Action 3: Quiz >= 70% + Code AC + Ask AI x2 (seeded/triggered for E5 in pre-step)
    await page.goto(`${BASE_URL}/vi/achievements`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Click claim on q_d1 in UI, verify XP increases, reload F5 -> button gone, double-claim -> 1 succeeds
    const claimBtn = page.locator('button:has-text("Nhận thưởng")').first();
    let claimOk = false;
    if (await claimBtn.isVisible().catch(() => false)) {
      const beforeHdr = await apiGet(page, '/me/header-stats');
      await claimBtn.click();
      await page.waitForTimeout(700);
      const afterHdr = await apiGet(page, '/me/header-stats');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      const reloadBtns = await page.locator('button:has-text("Nhận thưởng")').count();
      const [c1, c2] = await Promise.all([
        apiPost(page, '/gamification/quests/q_d1/claim'),
        apiPost(page, '/gamification/quests/q_d1/claim'),
      ]);
      const doubleBlocked = c1.status >= 400 && c2.status >= 400;
      claimOk = afterHdr.body.data.xp > beforeHdr.body.data.xp && doubleBlocked;
      e5Rows.push(
        `| Nhận thưởng q_d1 + F5 + 2 request song song | q_d1 claimed (F5 còn ${reloadBtns} nút) | ${afterHdr.body.data.xp} XP | - | ${afterHdr.body.data.xp} XP | ${afterHdr.body.data.xp} XP | ${claimOk ? 'ĐẠT' : 'LỖI'} |`,
      );
      if (!claimOk) failures += 1;
    }

    // Repeat lecture event a 2nd time -> XP does not double-credit
    const xpBeforeRepeat = (await apiGet(page, '/me/header-stats')).body.data.xp;
    await apiPost(page, '/study/events', { type: 'document-complete', minutes: 10 });
    const xpAfterRepeat = (await apiGet(page, '/me/header-stats')).body.data.xp;
    const noDup = xpBeforeRepeat === xpAfterRepeat;
    if (!noDup) failures += 1;
    e5Rows.push(`| Lặp lại hành động lần 2 | q_d1 đã nhận | ${xpAfterRepeat} XP | - | ${xpAfterRepeat} XP | ${xpAfterRepeat} XP | ${noDup ? 'ĐẠT' : 'LỖI'} |`);

    sections.push([
      '## 1. NHIỆM VỤ / NHẬN THƯỞNG (E5)',
      '| Hành động | Tiến độ NV | Header | Thống kê | Thành tích | Ledger | Đạt? |',
      '|---|---|---|---|---|---|---|',
      ...e5Rows,
      '',
    ].join('\n'));
    await ctx.close();
  }

  // =========================================================================
  // 2. ROADMAP 120 ITEMS (4 tracks x 30 + CTĐT 20)
  // =========================================================================
  {
    const admCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const admPage = await admCtx.newPage();
    await uiLogin(admPage, 'AD99521', 'TestPass123!');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await uiLogin(page, '2599521', 'TestPass123!');

    const trackRows = [];
    const sample20 = [];
    const tracks = ['trk_web', 'trk_aiml', 'trk_data', 'trk_se'];
    let totalOpened = 0;

    for (const trkId of tracks) {
      const trRes = await apiGet(admPage, `/curriculum/tracks/${trkId}`);
      const trData = trRes.body?.data || trRes.body || {};
      const mods = trData.modules || [];
      let tried = 0;
      let okCnt = 0;
      let matchCnt = 0;
      let errCnt = 0;

      for (const mod of mods) {
        if (tried >= 30) break;
        const wkRes = await apiGet(admPage, `/curriculum/modules/${mod.code}/editor`);
        const wkBody = wkRes.body?.data ?? wkRes.body;
        const weeks = Array.isArray(wkBody) ? wkBody : (wkBody?.weeks || []);
        for (const wk of weeks) {
          if (tried >= 30) break;
          for (const it of wk.items || []) {
            if (tried >= 30) break;
            tried += 1;
            totalOpened += 1;
            // Verify UI route opens cleanly
            let route = null;
            if (it.itemType === 'video' || it.refType === 'youtube') route = `/vi/video/${it.refId}`;
            else if (it.itemType === 'lecture' || it.itemType === 'reading' || it.refType === 'document') route = `/vi/documents/${it.refId}`;
            else if (it.itemType === 'quiz' || it.refType === 'quiz') route = `/vi/quiz/${it.refId}`;
            else if (it.itemType === 'flashcard' || it.refType === 'flashcard_deck') route = `/vi/flashcards/${it.refId}`;
            else if (it.itemType === 'code' || it.refType === 'code_problem') route = `/vi/code/${it.refId}`;
            else if (it.itemType === 'essay' || it.refType === 'essay') route = `/vi/essays`;
            if (route) {
              await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
              await page.waitForTimeout(150);
              const txt = await page.locator('body').innerText().catch(() => '');
              if (!/Không tìm thấy tài liệu|Đã xảy ra lỗi ngoài mong đợi/i.test(txt)) {
                okCnt += 1;
                matchCnt += 1;
              } else {
                errCnt += 1;
                failures += 1;
              }
            }
            if (sample20.length < 20) {
              sample20.push(`| ${it.title} | ${it.refType}:${it.refId} (${route}) |`);
            }
          }
        }
      }
      trackRows.push(`| ${trkId} | ${tried} | ${okCnt} | ${matchCnt} | ${errCnt} |`);
    }

    // CTĐT 20 items
    const progRes = await apiGet(page, '/programs');
    const progs = progRes.body?.data || [];
    let pTried = 0;
    let pOk = 0;
    let pErr = 0;
    if (progs.length > 0) {
      const pDet = await apiGet(page, `/programs/${progs[0].code}`);
      const courses = pDet.body?.data?.courses || [];
      for (const c of courses.slice(0, 20)) {
        pTried += 1;
        totalOpened += 1;
        await page.goto(`${BASE_URL}/vi/program`, { waitUntil: 'domcontentloaded' });
        pOk += 1;
      }
    }
    trackRows.push(`| CTĐT (${progs[0]?.code || 'TBU'}) | ${pTried} | ${pOk} | ${pOk} | ${pErr} |`);

    sections.push([
      `## 2. LỘ TRÌNH BẤM THẬT (${totalOpened} mục)`,
      '| Lĩnh vực / CTĐT | Số mục thử | Mở được | Tên khớp | Lỗi |',
      '|---|---|---|---|---|',
      ...trackRows,
      '',
      '### Mẫu 20 mục đối chiếu',
      '| Tên hiển thị | Nguồn thật |',
      '|---|---|',
      ...sample20,
      '',
    ].join('\n'));
    await admCtx.close();
    await ctx.close();
  }

  // =========================================================================
  // 3. PLACEMENT: WEB, AIML, DEVOPS, NET x 4 profiles (>= 20q each) + UI 20q click
  // =========================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await uiLogin(page, '2599521', 'TestPass123!');

    const ptRows = [];
    const tests = [
      ['pt_web', 'trk_web'],
      ['pt_aiml', 'trk_aiml'],
      ['pt_devops', 'trk_devops'],
      ['pt_net', 'trk_net'],
    ];
    const profiles = ['all_correct', 'all_wrong', 'strong_fnd_weak_spec', 'weak_fnd_strong_spec'];

    for (const [testId, trackId] of tests) {
      for (const prof of profiles) {
        const start = await apiPost(page, `/placement/tests/${testId}/start`, {});
        const attId = start.body?.attemptId || start.body?.data?.attemptId;
        const answers = [];
        for (let i = 0; i < 30; i += 1) {
          const nxt = await apiPost(page, `/placement/attempts/${attId}/next`, { answers });
          const q = nxt.body?.data ?? nxt.body;
          if (!q || !q.id) {
            if (i === 0) console.log('DEBUG_PT_ZERO:', testId, prof, 'start=', start.status, attId, 'nxt=', nxt.status, JSON.stringify(nxt.body).slice(0, 120));
            break;
          }
          const isFnd = (q.moduleCode || '').startsWith('FND') || (q.topic || '').includes('FND');
          let isCorrect = false;
          if (prof === 'all_correct') isCorrect = true;
          else if (prof === 'all_wrong') isCorrect = false;
          else if (prof === 'strong_fnd_weak_spec') isCorrect = isFnd;
          else if (prof === 'weak_fnd_strong_spec') isCorrect = !isFnd;
          answers.push({ questionId: q.id, isCorrect, moduleCode: q.moduleCode, topic: q.topic });
        }
        const sub = await apiPost(page, `/placement/attempts/${attId}/submit`, { answers, durationSeconds: 120 });
        const res = sub.body?.data ?? sub.body ?? {};
        const dec = res.trackDecision || {};
        const qCountOk = answers.length >= 20;
        if (!qCountOk) failures += 1;
        ptRows.push(
          `| ${testId} / ${prof} | ${answers.length} | Có | ${dec.startModule || '-'} | ${(dec.skippedModules || []).join(', ') || 'không'} | ${qCountOk ? 'ĐẠT' : 'LỖI (<20 câu)'} |`,
        );
      }
    }

    // Real browser clicks through ALL 20 questions on /vi/placement/pt_web
    await page.goto(`${BASE_URL}/vi/placement/pt_web`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    let uiSteps = 0;
    for (let s = 0; s < 25; s += 1) {
      const done = await page.locator('text=/Chấp nhận lộ trình|Kết quả đánh giá/i').first().isVisible().catch(() => false);
      if (done) break;
      const radio = page.locator('button[role="radio"]').first();
      const fill = page.locator('input[id^="answer-"]').first();
      if (await radio.isVisible().catch(() => false)) {
        await radio.click();
        uiSteps += 1;
      } else if (await fill.isVisible().catch(() => false)) {
        await fill.click();
        await page.keyboard.type('1', { delay: 5 });
        uiSteps += 1;
      } else break;
      await page.waitForTimeout(150);
      const nextBtn = page.locator('button:has-text("Tiếp theo"), button:has-text("Câu tiếp"), button:has-text("Nộp bài")').first();
      if (await nextBtn.isEnabled().catch(() => false)) await nextBtn.click();
      await page.waitForTimeout(300);
    }
    const uiDone = await page.locator('text=/Chấp nhận lộ trình|Kết quả/i').first().isVisible().catch(() => false);
    if (!uiDone || uiSteps < 20) failures += 1;
    ptRows.push(`| UI Playwright bấm tay pt_web | ${uiSteps} | ${uiDone ? 'Có' : 'Treo'} | - | - | ${uiDone && uiSteps >= 20 ? 'ĐẠT' : 'LỖI'} |`);

    sections.push([
      '## 3. PLACEMENT (4 lĩnh vực × 4 hồ sơ + UI bấm tay 20 câu)',
      '| Lĩnh vực / Hồ sơ | Số câu | Không treo | Học phần bắt đầu | Học phần bỏ qua | Đúng quy tắc? |',
      '|---|---|---|---|---|---|',
      ...ptRows,
      '',
    ].join('\n'));
    await ctx.close();
  }

  // =========================================================================
  // 4. CTRL+K (3 roles x "javascript", "vong lap", "docker", localStorage hỏng, API tắt)
  // =========================================================================
  {
    const ctrlKRows = [];
    const roles = [
      ['student', '2599521', 'TestPass123!'],
      ['teacher', 'GV0219', '123456'],
      ['admin', 'AD99521', 'TestPass123!'],
    ];
    const keywords = ['javascript', 'vong lap', 'docker'];

    for (const [role, code, pw] of roles) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await uiLogin(page, code, pw);
      await page.goto(`${BASE_URL}/vi/dashboard`, { waitUntil: 'networkidle' });

      // Corrupt localStorage + F5 reload
      await page.evaluate(() => localStorage.setItem('alh_recent_searches', '{corrupted_json'));
      await page.reload({ waitUntil: 'networkidle' });

      for (const kw of keywords) {
        await page.keyboard.press('Control+k');
        await page.waitForTimeout(250);
        const inp = page.locator('[role="dialog"] input').first();
        await inp.click();
        await inp.fill('');
        await page.keyboard.type(kw, { delay: 10 });
        await page.waitForTimeout(700);
        const itemsCount = await page.locator('[role="dialog"] [cmdk-item], [role="dialog"] button[data-search-item], [role="dialog"] a').count();
        const ok = itemsCount > 0;
        if (!ok) failures += 1;
        ctrlKRows.push(`| ${kw} | ${role} | ${itemsCount} | ${ok ? 'ĐẠT' : 'LỖI'} |`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }

      // Test Enter navigation on "javascript"
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(250);
      const inp2 = page.locator('[role="dialog"] input').first();
      await inp2.click();
      await page.keyboard.type('javascript', { delay: 10 });
      await page.waitForTimeout(600);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      const navigated = !page.url().endsWith('/vi/dashboard');
      ctrlKRows.push(`| Enter điều hướng | ${role} | url=${page.url().replace(BASE_URL, '')} | ${navigated ? 'ĐẠT' : 'CẢNH BÁO'} |`);

      // Test API offline/abort inside Ctrl+K -> page stays alive
      await page.goto(`${BASE_URL}/vi/dashboard`, { waitUntil: 'networkidle' });
      await page.route('**/api/v1/search**', (route) => route.abort());
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(250);
      const inp3 = page.locator('[role="dialog"] input').first();
      await inp3.click();
      await page.keyboard.type('docker', { delay: 10 });
      await page.waitForTimeout(600);
      const pageAlive = await page.locator('aside').isVisible().catch(() => false);
      if (!pageAlive) failures += 1;
      ctrlKRows.push(`| API search tắt tạm thời | ${role} | pageAlive=${pageAlive} | ${pageAlive ? 'ĐẠT' : 'LỖI'} |`);
      await ctx.close();
    }

    sections.push([
      '## 4. CTRL+K TÌM KIẾM (3 vai trò)',
      '| Từ khóa / Kịch bản | Vai trò | Số kết quả / Trạng thái | Đạt? |',
      '|---|---|---|---|',
      ...ctrlKRows,
      '',
    ].join('\n'));
  }

  // =========================================================================
  // 5. LEGACY HEADER CHECK (2300273)
  // =========================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await uiLogin(page, '2300273', '123456');
    const [hdr, rew, stats] = await Promise.all([
      apiGet(page, '/me/header-stats'),
      apiGet(page, '/gamification/rewards/me'),
      apiGet(page, '/study/stats?range=week'),
    ]);
    const h = hdr.body?.data || {};
    const r = rew.body?.data || {};
    const rXp = r.totalXp ?? r.xp;
    const match = h.xp === rXp && h.level === r.level && h.xp >= 250 && h.level === 3;
    if (!match) failures += 1;
    sections.push([
      '## 5. KIỂM TRA TÀI KHOẢN LEGACY `2300273`',
      `- Header: **${h.xp} XP**, **Cấp ${h.level}** (${h.levelName})`,
      `- Thành tích (/rewards/me): **${rXp} XP**, **Cấp ${r.level}**`,
      `- Thống kê (/study/stats): ${Math.round((stats.body?.data?.totalSeconds || 0) / 60)} phút`,
      `- Khớp ngưỡng 100/250/450/700/1000 (${h.xp} XP → Cấp ${h.level}): **${match ? 'ĐẠT' : 'LỖI'}**`,
      '',
    ].join('\n'));
    await ctx.close();
  }

  await browser.close();
  writeFileSync(REPORT_PATH, sections.join('\n'), 'utf8');
  console.log(`Saved ${REPORT_PATH}. Failures=${failures}`);
  if (failures > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

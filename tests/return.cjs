// UI only. Check both ways back from help and from an interrupted edit.
const {chromium, webkit} = require('playwright');
const assert = require('node:assert/strict');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.TEST_URL || 'http://127.0.0.1:18973/';

async function exercise(page, width) {
    const at = selector => page.locator(selector);
    const enter = selector => at(selector).press('Enter');
    const focus = selector => at(selector + ':focus').waitFor();
    await page.goto(base);
    await enter('#terms-open');
    await enter('#terms-close');
    await focus('#terms-open');
    await enter('#practice-open');
    assert.equal(await page.getByRole('dialog').getByRole('button', {name:'用語'}).count(), 1);
    for (const projected of [false, true]) {
        if (projected) {
            await enter('#projection');
            await enter('#practice-next');
        }
        const choice = projected ? '#practice-old' : '#practice-current';
        await enter(choice);
        const feedback = await at('#practice-feedback').textContent();
        await enter('#practice-terms');
        await focus('#terms-close');
        await page.keyboard.press('Alt+4');
        if (projected) await page.keyboard.press('Escape');
        else await enter('#terms-close');
        await focus('#practice-terms');
        assert.equal(await at('#practice').isVisible(), true);
        assert.equal(await at('#home-tab').getAttribute('aria-selected'), 'true');
        assert.equal(await at(choice).getAttribute('aria-pressed'), 'true');
        assert.equal(await at('#practice-feedback').textContent(), feedback);
        assert.equal(await at('#view-mode').innerText(), projected ? '投影表示' : '個人練習');
        assert.ok(await at('#practice').evaluate(el => el.scrollWidth <= el.clientWidth));
        const box = await at('#practice-terms').boundingBox();
        assert.ok(box.y >= 0 && box.x >= 0 && box.x + box.width <= width);
        const back = await at('#practice-close').boundingBox();
        assert.ok(back.y + back.height <= page.viewportSize().height + 1, JSON.stringify(back));
        if (projected) {
            await page.keyboard.press(engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
            await focus('#practice-new');
            await page.keyboard.press('Enter');
            assert.equal(await at(choice).getAttribute('aria-pressed'), 'false');
            assert.equal(await at('#practice-new').getAttribute('aria-pressed'), 'true');
        }
    }
    await page.keyboard.press('Escape');
    await focus('#practice-open');

    const message = width === 390 ? '〇〇' : '△△';
    await enter('#decrypt-tab');
    await page.fill('#ciphertext', message);
    for (const discarded of [false, true]) {
        if (discarded) await enter('#clear-decrypt');
        await enter('#encrypt-tab');
        await page.fill('#plaintext', '□□');
        await page.fill('#plaintext', '');
        await enter('#home-tab');
        assert.ok(await at('#resume-turn').isVisible());
        assert.equal((await at('#round-role').innerText()).includes('文を戻せます'), discarded);
        assert.equal((await at('#round-guide').innerText()).includes(message), false);
        await enter('#resume-turn');
        if (discarded) {
            await focus('#undo-decrypt');
            await page.keyboard.press('Enter');
        }
        await focus('#ciphertext');
        assert.equal(await page.inputValue('#ciphertext'), message);
    }
    await page.fill('#ciphertext', '');
    await enter('#home-tab');
    assert.equal(await at('#round-guide').isVisible(), false);
}

(async () => {
    const browser = await ({chromium, webkit})[engine].launch();
    try {
        for (const width of [390,1280,320]) {
            const page = await browser.newPage({viewport:{width, height:width === 320 ? 568 : 844}});
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
            await exercise(page, width);
            assert.deepEqual(errors, []);
            await page.close();
            console.log(engine, width, 'return OK');
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

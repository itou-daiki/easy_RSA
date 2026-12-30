// Isolated UI tests. No calculation, exercise submission or system clipboard access.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.TEST_URL || 'http://127.0.0.1:18973/';

async function check(page, width) {
    const locator = selector => page.locator(selector);
    const enter = selector => locator(selector).press('Enter');
    const onScreen = async selector => {
        const box = await locator(selector).boundingBox();
        assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1
            && box.y + box.height <= page.viewportSize().height + 1, selector + ' ' + JSON.stringify(box));
    };
    await page.goto(base);
    await page.click('[data-go=encrypt]');
    const example = Array(70).fill('24 10 67').join(' ');
    await locator('#encrypted-result').evaluate((el, example) => {
        Object.defineProperty(navigator, 'clipboard', {value: {
            async writeText() { throw new DOMException('拒否', 'NotAllowedError'); }
        }});
        el.innerHTML = '<div class="result-card"><div class="key-display"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem"><h6>表示例</h6><button class="btn-modern btn-secondary">コピー</button></div><p></p></div></div>';
        el.querySelector('p').textContent = example;
        el.querySelector('button').onclick = () => copyToClipboard(example);
    }, example);
    for (const large of width === 320 ? [false, true] : [false]) {
        if (large) {
            await page.setViewportSize({width, height: 400});
            await page.addStyleTag({content: 'html { font-size:160% !important }'});
        }
        await enter('#encrypted-result button');
        await locator('#select-copy').waitFor();
        await onScreen('#copy-status');
        await onScreen('#select-copy');
        await enter('#select-copy');
        await onScreen('#copy-status');
        assert.equal(await page.evaluate(() => getSelection().toString()), example);
    }

    await page.setViewportSize({width, height:width === 320 ? 568 : 844});
    await page.goto(base);
    await enter('#practice-open');
    const active = locator('#practice-current');
    const dialog = locator('#practice');
    await active.click();
    await locator('#practice-next').focus();
    assert.equal(await active.getAttribute('aria-pressed'), 'true');
    assert.equal(await dialog.locator('[aria-pressed=true]').count(), 1);
    await onScreen('#practice-next');
    await enter('#projection');
    assert.equal(await locator('#view-mode').innerText(), '投影表示');
    assert.equal(await active.getAttribute('aria-pressed'), 'true');
    if (width === 1280) {
        await page.setViewportSize({width, height:720});
        await active.click();
        await onScreen('#projection');
        await onScreen('#practice-next');
    }
    await page.keyboard.press('Alt+3');
    assert.equal(await locator('#home-tab').getAttribute('aria-selected'), 'true');
    await enter('#practice-next');
    assert.ok(await locator('#practice-receive-title').evaluate(el => document.activeElement === el));
    assert.equal(await dialog.locator('[aria-pressed=true]').count(), 0);
    await enter('#practice-old');
    await enter('#practice-new');
    assert.equal(await locator('#practice-old').getAttribute('aria-pressed'), 'false');
    assert.equal(await locator('#practice-new').getAttribute('aria-pressed'), 'true');
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press('Escape');
    await locator('#practice-open:focus').waitFor();
    await enter('#practice-open');
    assert.equal(await locator('#view-mode').innerText(), '個人練習');
    assert.equal(await dialog.locator('[aria-pressed=true]').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

(async () => {
    const browser = await ({chromium, webkit})[engine].launch();
    try {
        for (const width of [320,390,1280]) {
            const page = await browser.newPage({viewport:{width,height:width === 320 ? 568 : 844}, serviceWorkers:'block'});
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
            await check(page, width);
            assert.deepEqual(errors, []);
            await page.close();
            console.log(engine, width, 'display OK');
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

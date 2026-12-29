// Exercise classroom controls with independent display fixtures and no system clipboard.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.TEST_URL || 'http://127.0.0.1:18973/';

async function exercise(page, width) {
    const at = selector => page.locator(selector);
    const enter = selector => at(selector).press('Enter');
    // macOS WebKit uses Option+Tab to include buttons with the default keyboard settings.
    const tab = () => page.keyboard.press(engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
    const focused = async selector => assert.equal(await at(selector).evaluate(el => el === document.activeElement), true, selector);
    const visible = async selector => {
        const box = await at(selector).boundingBox();
        assert.ok(box && box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1 &&
            box.x >= -1 && box.x + box.width <= width + 1, selector + ' ' + JSON.stringify(box));
    };
    const capture = async name => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
        if (process.env.CAPTURE_DIR) {
            await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + engine + '-' + width + '-' + name + '.png' });
        }
    };
    const example = width === 390 ? 'つばめ' : 'さくら';
    const digits = width === 390 ? '62 17 49' : '03 81 23';
    const long = Array(90).fill(width === 390 ? '27 64 08' : '83 91 20').join(' ');
    await page.goto(base);
    if (width === 320 || width === 640) await page.click('#theme-toggle');
    await enter('[data-go="encrypt"]');
    await page.fill('#plaintext', example);
    await at('#encrypted-result').evaluate((el, text) => {
        el.innerHTML = '<div class="result-card"><div class="key-display"><div style="display:flex;justify-content:space-between;margin-bottom:1rem"><h6>暗号文（コピーして相手に送信）</h6><button type="button" class="btn-modern btn-secondary">コピー</button></div><p></p></div></div>';
        el.querySelector('p').textContent = text;
        el.querySelector('button').onclick = () => copyToClipboard(text);
    }, long);
    await focused('#encrypted-result button');
    await visible('#encrypted-result button');
    await page.keyboard.press('Enter');
    await at('#select-copy').waitFor();
    await visible('#copy-status');
    await visible('#select-copy');
    assert.equal(await at('#encrypted-result h6').getAttribute('aria-level'), '3');
    assert.match(await at('#copy-status').innerText(), /コピーできません/);
    await capture('denied');
    await tab();
    await focused('#encrypted-result p');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.querySelector('#encrypted-result p').scrollTop > 0);
    await page.keyboard.press('ArrowUp');
    assert.equal(await at('#encrypted-result p').evaluate(el => el.scrollTop), 0);
    await tab();
    await focused('#select-copy');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => getSelection().toString()), long);
    await visible('#copy-status');
    await capture('manual');

    // Pause before the very first swap. The practice example must never expose the pair's text.
    await page.keyboard.press('Alt+1');
    await tab();
    await focused('#resume-turn');
    assert.match(await at('#resume-turn').innerText(), /暗号文/);
    await capture('resume');
    await enter('#practice-open');
    const dialog = page.getByRole('dialog');
    assert.doesNotMatch(await dialog.innerText(), new RegExp(example));
    await page.keyboard.press('Alt+4');
    assert.equal(await at('#home').isVisible(), true);
    await tab();
    await focused('#practice-message');
    await page.keyboard.press('Enter');
    assert.match(await dialog.getByRole('status').innerText(), /手元/);
    await capture('correct-choice');
    await tab();
    await focused('#practice-current');
    await page.keyboard.press('Enter');
    assert.match(await dialog.getByRole('status').innerText(), /受信者/);
    await visible('#practice-next');
    await tab();
    await focused('#practice-next');
    await page.keyboard.press('Enter');
    await focused('#practice-receive-title');
    await enter('#practice-old');
    assert.match(await dialog.getByRole('status').innerText(), /前回/);
    await enter('#practice-new');
    assert.match(await dialog.getByRole('status').innerText(), /答え合わせ/);
    await capture('receiver-choice');
    await page.keyboard.press('Escape');
    await focused('#practice-open');
    await enter('#practice-open');
    assert.equal(await dialog.getByRole('status').textContent(), '');
    await enter('#practice-close');
    await enter('#resume-turn');
    await focused('#select-copy');
    assert.equal(await page.inputValue('#plaintext'), example);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => getSelection().toString()), long);

    for (const [step, field, text] of [['encrypt', 'plaintext', example], ['decrypt', 'ciphertext', digits]]) {
        if (step === 'decrypt') {
            await page.click('#decrypt-tab');
            await page.fill('#ciphertext', digits);
        }
        await enter('#clear-' + step);
        await focused('#' + field);
        await enter('#clear-' + step);
        await tab();
        await focused('#undo-' + step);
        await capture(step + '-undo');
        await page.keyboard.press('Enter');
        await focused('#' + field);
        assert.equal(await page.inputValue('#' + field), text);
        assert.equal(await at('#' + step + 'ed-result').textContent(), '');
        await enter('#clear-' + step);
        await page.fill('#' + field, text + (step === 'encrypt' ? 'の' : ' 10'));
        assert.equal(await at('#undo-' + step).isVisible(), false);
        await page.click('#home-tab');
        await enter('#resume-turn');
        await focused('#' + field);
    }

    await at('#decrypted-result').evaluate(el => {
        el.innerHTML = '<div class="result-card"><div class="key-display"><h6>表示例</h6><h3></h3></div></div>';
        el.querySelector('h3').textContent = 'きつね'.repeat(120);
    });
    await visible('#decrypt .handoff h3');
    await capture('compare');
    await page.click('#encrypt-tab');
    await page.click('#clear-encrypt');
    await page.click('#decrypt-tab');
    await enter('#decrypt [data-swap]');
    await enter('#swap-confirm');
    assert.equal(await at('#undo-encrypt').isVisible(), false);
    await page.fill('#plaintext', example);
    await page.click('#home-tab');
    await enter('#home [data-finish]');
    await focused('#finish-cancel');
    await page.keyboard.press('Escape');
    await focused('#home [data-finish]');
    await page.click('#encrypt-tab');
    assert.equal(await page.inputValue('#plaintext'), example);
    await page.click('#decrypt-tab');
    await page.fill('#ciphertext', digits);
    await at('#decrypted-result').evaluate(el => {
        el.innerHTML = '<div class="key-display"><h6>表示例</h6><h3>ことり</h3></div>';
    });
    await enter('#decrypt [data-finish]');
    await capture('finish');
    await tab();
    await focused('#finish-confirm');
    await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')]);
    assert.ok(await at('#home').isVisible());
    assert.equal(await at('#round-guide').isVisible(), false);
    assert.equal(await page.inputValue('#plaintext'), '');
    assert.equal(await page.inputValue('#ciphertext'), '');
    assert.equal(await at('#decrypted-result').textContent(), '');
    assert.equal(await at('.handoff:visible, #undo-encrypt:visible, #undo-decrypt:visible').count(), 0);
    await capture('fresh');
    await page.addStyleTag({content: 'html { font-size: 200% !important }'});
    await enter('#practice-open');
    await enter('#practice-current');
    await enter('#practice-next');
    await enter('#practice-new');
    await tab();
    await focused('#practice-old');
    await tab();
    await focused('#practice-close');
    await visible('#practice-close');
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await capture('large-text');
}

(async () => {
    const browser = await ({chromium, webkit})[engine].launch();
    try {
        for (const [width, height] of [[320, 568], [1280, 720], [640, 360], [390, 844]]) {
            const page = await browser.newPage({viewport: {width, height}, serviceWorkers: 'block'});
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('dialog', popup => { errors.push(popup.message()); return popup.dismiss(); });
            await page.route('**/*', route => {
                const req = route.request();
                if (req.method() === 'GET' && req.url().startsWith(base)) return route.continue();
                errors.push('unexpected request');
                return route.abort();
            });
            await page.addInitScript(() => {
                Object.defineProperty(navigator, 'clipboard', {value: {
                    async writeText() { throw new DOMException('拒否', 'NotAllowedError'); }
                }});
            });
            await exercise(page, width);
            assert.deepEqual(errors, []);
            await page.close();
            console.log(engine, width, height, 'classroom OK');
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });

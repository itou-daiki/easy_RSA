// UI-only scenarios. The results are fictional display fixtures, not calculations.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.TEST_URL || 'http://127.0.0.1:18973/';

async function exercise(page, width) {
    const focus = () => page.evaluate(() => document.activeElement.id);
    const shot = async name => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
        if (process.env.CAPTURE_DIR) {
            await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${engine}-${width}-${name}.png` });
        }
    };
    await page.goto(base);
    await shot('home');
    assert.equal(await page.locator('#round-guide:visible').count(), 0);
    assert.deepEqual(await page.locator('#home .step-content strong').allTextContents(),
        ['受信者　鍵生成', '送信者　暗号化', '受信者　復号']);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[aria-describedby]')]
        .flatMap(el => el.getAttribute('aria-describedby').split(' ')).filter(id => !document.getElementById(id))), []);
    await page.locator('#start').press('Enter');
    assert.equal(await focus(), 'keygen-tab');
    await page.keyboard.press('ArrowRight');
    assert.equal(await focus(), 'encrypt-tab');

    for (const [step, field, hint] of [['encrypt', 'plaintext', /架空/], ['decrypt', 'ciphertext', /送信者/]]) {
        await page.click('#' + step + '-tab');
        const input = page.locator('#' + field);
        await page.click('#' + step + '-btn');
        assert.equal(await focus(), field);
        assert.equal(await input.getAttribute('aria-invalid'), 'true');
        assert.match(await input.evaluate(el => el.getAttribute('aria-describedby').split(' ')
            .map(id => document.getElementById(id).textContent).join(' ')), hint);
        await shot(step + '-empty');
        await input.fill('　 ');
        await page.locator('#' + step + '-btn').press('Control+Enter');
        assert.equal(await focus(), field);
        assert.equal(await input.getAttribute('aria-invalid'), 'true');
        await input.fill(step === 'encrypt' ? 'あした' : '123 456 789');
        assert.notEqual(await input.getAttribute('aria-invalid'), 'true');
        await page.click('#clear-' + step);
        assert.equal(await focus(), field);
        assert.equal(await input.inputValue(), '');
        assert.match(await page.locator('#' + step).innerText(), /消しました/);
    }
    await page.click('#encrypt-tab');
    await page.fill('#plaintext', 'あした');
    await page.getByRole('tab', { name: /復号/ }).click();
    await page.getByRole('tab', { name: /暗号化/ }).click();
    assert.equal(await page.inputValue('#plaintext'), 'あした');
    // Stand in for the algorithm's output at the existing result panel boundary.
    const showMessage = (text = '123 456 789') => page.locator('#encrypted-result').evaluate((element, text) => {
        element.innerHTML = `<div class="result-card"><div class="key-display">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem">
            <div><h6>暗号文（コピーして相手に送信）</h6></div><button class="btn-modern btn-secondary"
              type="button">コピー</button></div><p></p></div></div>`;
        element.querySelector('p').textContent = text;
        element.querySelector('button').onclick = () => copyToClipboard(text);
    }, text);
    const clipboard = mode => page.evaluate(mode => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: mode === 'missing' ? undefined : {
                async writeText(value) {
                    if (mode === 'denied') throw Error('拒否');
                    if (mode === 'delayed') await new Promise(resolve => window.completeCopy = resolve);
                    window.copied = value;
                }
            }
        });
    }, mode);
    await showMessage();
    assert.match(await page.evaluate(() => document.activeElement.textContent.trim()), /^コピー$/);
    const copy = page.getByRole('button', { name: /コピー/ }).first();
    await clipboard('ok');
    await copy.press('Enter');
    assert.equal(await page.evaluate(() => window.copied), '123 456 789');
    const status = page.locator('#copy-status[role=status]');
    assert.equal(await status.count(), 1);
    assert.match(await status.innerText(), /コピーしました/);
    for (const mode of ['denied', 'missing']) {
        await clipboard(mode);
        await copy.press('Enter');
        assert.match(await status.innerText(), /コピーできません/);
        assert.doesNotMatch(await status.innerText(), /コピーしました/);
        assert.ok(await status.evaluate(el => {
            const box = el.getBoundingClientRect();
            return box.top >= 0 && box.bottom <= innerHeight;
        }), 'copy feedback should be on screen');
        await page.getByRole('button', { name: '暗号文を選択' }).press('Enter');
        assert.equal(await page.evaluate(() => window.getSelection().toString()), '123 456 789');
        await shot('copy-' + mode);
    }
    await clipboard('ok');
    await copy.press('Enter');
    assert.match(await status.innerText(), /コピーしました/);
    assert.equal(await page.getByRole('button', { name: '暗号文を選択' }).count(), 0);
    await clipboard('delayed');
    await copy.press('Enter');
    await page.fill('#plaintext', 'あ');
    await showMessage();
    await page.evaluate(() => window.completeCopy());
    assert.equal(await status.textContent(), '');
    const swap = page.getByRole('button', { name: /受信者に交代/ });
    assert.equal(await swap.count(), 1);
    await swap.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.keyboard.press('Alt+4');
    assert.equal(await page.locator('#encrypt').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.ok(await swap.evaluate(el => el === document.activeElement));
    assert.equal(await page.inputValue('#plaintext'), 'あ');
    assert.equal(await page.locator('#round-guide:visible').count(), 0);
    await swap.press('Enter');
    await dialog.getByRole('button', { name: /消して交代/ }).press('Enter');
    assert.equal(await focus(), 'keygen-tab');
    assert.equal(await page.inputValue('#plaintext'), '');
    assert.equal(await page.locator('#encrypted-result').textContent(), '');
    assert.equal(await page.locator('#keygen .handoff').isVisible(), false);
    await page.locator('#keygen-result').evaluate(el => {
        el.innerHTML = '<div class="result-card"><div class="key-display">公開鍵</div><div class="key-display secret-key">秘密鍵</div></div>';
    });
    await shot('receiver');
    await page.getByRole('button', { name: /復号へ/ }).press('Enter');
    assert.equal(await focus(), 'decrypt-tab');
    await page.fill('#ciphertext', '123 456 789');
    await page.click('#theme-toggle');
    await page.locator('#decrypted-result').evaluate(el => {
        el.innerHTML = `<div class="result-card">
            <table class="table table-bordered"><thead><tr>${'<th>文字</th>'.repeat(24)}</tr></thead>
            <tbody><tr>${'<td>あ</td>'.repeat(24)}</tr></tbody></table>
            <div class="key-display" style="background:linear-gradient(135deg,#d1fae5,#a7f3d0)">
            <h6>復号されたメッセージ</h6><h3 style="color:var(--success-color)">あした</h3></div></div>`;
    });
    const results = page.getByRole('region', { name: '文字ごとの結果' });
    if (width < 650) {
        await results.press('ArrowRight');
        assert.ok(await results.evaluate(el => el.scrollLeft > 0));
        await results.press('ArrowLeft');
        assert.equal(await results.evaluate(el => el.scrollLeft), 0);
    }
    await page.locator('#decrypt .handoff').scrollIntoViewIfNeeded();
    await shot('end-dark');
    assert.match(await page.locator('#decrypt .handoff').innerText(), /手元に残した/);
    await page.getByRole('button', { name: /送信者に交代/ }).press('Enter');
    await shot('swap');
    await dialog.getByRole('button', { name: '戻る' }).press('Enter');
    assert.equal(await page.inputValue('#ciphertext'), '123 456 789');
    assert.ok(await page.locator('#decrypt [data-swap]').evaluate(el => el === document.activeElement));
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: /消して交代/ }).press('Enter');
    assert.equal(await focus(), 'encrypt-tab');
    assert.equal(await page.inputValue('#ciphertext'), '');
    assert.equal(await page.locator('#decrypted-result').textContent(), '');
    await page.click('#keygen-tab');
    assert.equal(await page.locator('#received').isVisible(), false, '交代前の表示で次の番を案内しない');
    assert.match(await page.locator('#keygen').innerText(), /交代前の表示/);
    await shot('previous');
    await page.click('#home-tab');
    await shot('home-dark');
    assert.match(await page.locator('#round-guide').innerText(), /3回目.*送信者/);
    await page.locator('#resume-turn').press('Enter');
    assert.equal(await focus(), 'encrypt-tab');
    assert.match(await page.locator('#encrypt-tab').getAttribute('aria-describedby'), /round-role/);
    assert.doesNotMatch(await page.locator('#encrypt').innerText(), /消しました/);
    await page.fill('#plaintext', 'もり');
    await showMessage('46 25 90 13');
    await clipboard('denied');
    await copy.press('Enter');
    await page.locator('#select-copy').press('Enter');
    assert.equal(await page.evaluate(() => window.getSelection().toString()), '46 25 90 13');
    await page.click('#encrypt .handoff h3');
    await page.click('#home-tab');
    await page.locator('#resume-turn').press('Enter');
    assert.equal(await page.evaluate(() => window.getSelection().toString()), '');
    assert.doesNotMatch(await status.innerText(), /選択しました/);
    assert.equal(await focus(), 'select-copy');
    await shot('retry');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.getSelection().toString()), '46 25 90 13');
    assert.equal(await page.evaluate(() => window.copied), '123 456 789');
    await clipboard('ok');
    await copy.press('Enter');
    assert.equal(await page.evaluate(() => window.copied), '46 25 90 13');
    await swap.press('Enter');
    await page.locator('#swap-confirm').press('Enter');
    assert.equal(await focus(), 'keygen-tab');
    assert.match(await page.locator('#round-guide').innerText(), /4回目.*受信者/);
    assert.equal(await page.locator('#received').isVisible(), false);
    await page.locator('#keygen-result').evaluate(el => {
        el.innerHTML = '<div class="result-card"><div class="key-display">今回の表示例</div></div>';
    });
    assert.doesNotMatch(await page.locator('#keygen').innerText(), /交代前の表示/);
    assert.equal(await page.locator('#received').isVisible(), true);
    await page.locator('#received').press('Enter');
    await page.fill('#ciphertext', '46 25 90 13');
    await page.click('#home-tab');
    await page.locator('#resume-turn').press('Enter');
    assert.equal(await focus(), 'decrypt-tab');
    assert.equal(await page.inputValue('#ciphertext'), '46 25 90 13');
}

(async () => {
    const browser = await ({ chromium, webkit })[engine].launch();
    try {
        for (const width of process.env.WIDTH ? [+process.env.WIDTH] : [390, 1280, 320]) {
            const page = await browser.newPage({ viewport: { width, height: width === 1280 ? 720 : 820 } });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('dialog', dialog => { errors.push(dialog.message()); return dialog.dismiss(); });
            await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
            await page.addInitScript(() => {
                Storage.prototype.getItem = Storage.prototype.setItem = () => { throw Error('保存不可'); };
            });
            await exercise(page, width);
            assert.deepEqual(errors, []);
            await page.close();
            console.log(engine, width, 'ok');
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });

// Appearance only. Serve the UI fixture locally and run one browser at a time.
const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.TEST_URL || 'http://127.0.0.1:18973/';
const toggle = '[data-dit-theme-toggle]';

async function appearance(page, mode) {
    const dark = mode === 'dark';
    assert.equal(await page.getAttribute('html', 'data-theme'), mode);
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), mode);
    const button = page.getByRole('button', {name:'ダークモード', exact:true});
    assert.equal(await button.getAttribute('aria-pressed'), String(dark));
    assert.equal(await button.getAttribute('title'), dark ? 'ライトモードに切り替える' : 'ダークモードに切り替える');
    assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
        dark ? 'rgb(15, 23, 42)' : 'rgb(255, 255, 255)');
}

async function geometry(page) {
    const width = page.viewportSize().width;
    const logo = page.locator('header [data-dit-logo]');
    assert.equal(await logo.getAttribute('href'), 'https://dit-lab.jp/');
    assert.ok(await logo.locator('img[alt="Dit-Lab."]').evaluate(img => img.naturalWidth > 0));
    assert.equal(await page.locator('[data-dit-logo]').count(), 1);
    assert.equal(await page.locator('[data-dit-credit]').count(), 2);
    assert.equal(await page.locator(toggle).count(), 1);
    for (const where of ['header','footer']) {
        const link = page.locator(where + ' [data-dit-credit="' + where + '"]');
        assert.equal(await link.textContent(), 'Created by Dit-Lab,(Daiki ITO)');
        assert.equal(await link.getAttribute('href'), 'https://dit-lab.jp/profile/');
        assert.ok(await link.isVisible());
    }
    for (const selector of ['header h1', 'header [data-dit-credit]', '#terms-open', toggle]) {
        assert.ok(await page.locator(selector).evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
        }), selector);
    }
    const box = selector => page.locator(selector).boundingBox();
    const mark = await logo.boundingBox();
    const title = await box('header h1');
    const credit = await box('header [data-dit-credit]');
    const help = await box('#terms-open');
    const control = await box(toggle);
    assert.ok(help.width >= 44 && help.height >= 44);
    assert.equal(control.width, 44);
    assert.equal(control.height, 44);
    assert.ok(mark.x + mark.width <= title.x && title.x === credit.x && title.y + title.height <= credit.y + 1);
    assert.ok(credit.x + credit.width <= help.x && help.x + help.width <= control.x);
    assert.ok(Math.abs(mark.y - control.y) < 2 && Math.abs(width - mark.x - control.x - control.width) < 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

async function helpReturn(page) {
    await page.locator('#terms-open').press('Enter');
    await page.keyboard.press('Escape');
    await page.locator('#terms-open:focus').waitFor();
    await page.locator('#terms-open').press('Enter');
    // Move on immediately, before the browser dispatches the queued close event.
    const focused = await page.locator('#terms').evaluate(async dialog => {
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
        dialog.close();
        document.getElementById('theme-toggle').focus();
        await closed;
        return document.activeElement.id;
    });
    assert.equal(focused, 'theme-toggle');
}

async function check(page) {
    await page.goto(base);
    assert.equal(await page.locator('head link[rel="icon"][type="image/svg+xml"]').getAttribute('href'), 'dit-favicon.svg');
    await appearance(page, 'dark');
    await geometry(page);
    await page.emulateMedia({colorScheme:'light'});
    await page.waitForSelector('html[data-theme=light]');
    await appearance(page, 'light');
    await page.evaluate(() => {
        window.changes = [];
        window.addEventListener('dit-theme-change', event => window.changes.push(event.detail.theme));
    });
    await page.locator(toggle).press('Space');
    await appearance(page, 'dark');
    assert.ok(await page.locator(toggle + ':focus-visible').evaluate(el => getComputedStyle(el).outlineStyle !== 'none'));
    assert.equal(await page.evaluate(() => localStorage.getItem('dit-lab-theme')), 'dark');
    await page.keyboard.press('Control+d');
    await appearance(page, 'light');
    await page.locator(toggle).press('Enter');
    assert.deepEqual(await page.evaluate(() => window.changes), ['dark','light','dark']);
    await page.reload();
    await appearance(page, 'dark');
    await page.click(toggle);
    await page.emulateMedia({colorScheme:'dark'});
    await page.reload();
    await appearance(page, 'light');
    await helpReturn(page);
    await page.locator('#home-tab').focus();
    for (let i = 0; i < 4; i++) {
        const current = page.locator('#mainTabs [aria-selected=true]:focus');
        await current.waitFor();
        await page.click(toggle);
        await appearance(page, i % 2 ? 'light' : 'dark');
        await geometry(page);
        await page.locator('#mainTabs [aria-selected=true]').press('ArrowRight');
    }
    await page.locator('#home-tab:focus').waitFor();
    await page.locator('#practice-open').press('Enter');
    await page.locator('#projection').press('Enter');
    assert.equal(await page.locator('#practice [data-dit-logo], #practice [data-dit-credit], #practice ' + toggle).count(), 0);
    const modes = await page.locator('#practice').evaluate(async dialog => {
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
        dialog.close();
        document.getElementById('practice-open').click();
        const mode = document.getElementById('view-mode');
        const first = mode.innerText;
        document.getElementById('projection').click();
        await closed;
        return [first, mode.innerText];
    });
    assert.deepEqual(modes, ['個人練習', '投影表示']);
    await page.keyboard.press('Escape');
    await page.locator('#practice-open:focus').waitFor();
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('[data-dit-logo]:visible, [data-dit-credit]:visible, [data-dit-theme-toggle]:visible').count(), 0);
    await page.emulateMedia({media:'screen'});
}

async function preferences(page) {
    await page.goto(base);
    for (const mode of ['light','dark']) {
        await page.evaluate(value => {
            localStorage.removeItem('dit-lab-theme');
            localStorage.setItem('theme', value);
        }, mode);
        await page.reload();
        await appearance(page, mode);
        assert.equal(await page.evaluate(() => localStorage.getItem('dit-lab-theme')), mode);
        await page.click(toggle);
        await page.reload();
        await appearance(page, mode === 'dark' ? 'light' : 'dark');
    }
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {get(){throw new Error('保存不可');}});
    });
    await page.reload();
    await appearance(page, 'dark');
    await page.click(toggle);
    await appearance(page, 'light');
    await page.reload();
    await appearance(page, 'dark');
}

(async () => {
    const browser = await ({chromium, webkit})[engine].launch();
    try {
        for (const width of [320,390,1280]) {
            const page = await browser.newPage({colorScheme:'dark', viewport:{width, height:844}, serviceWorkers:'block'});
            page.setDefaultTimeout(5000);
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
            await check(page);
            if (width === 320) await preferences(page);
            assert.deepEqual(errors, []);
            await page.close();
            console.log(engine, width, 'appearance OK');
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

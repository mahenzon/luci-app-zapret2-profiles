// Capture the actual package view offline. Never contact a router or use a saved profile.
const { chromium } = require('playwright-core');
const { mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { scripts, mount } = require('../tests/luci');
const root = join(__dirname, '..');
const dir = join(root, 'build/luci');
const out = join(root, 'docs/images');

async function capture() {
	const browser = await chromium.launch(process.env.CHROME_BIN
		? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
	try {
		mkdirSync(out, { recursive: true });
		const context = await browser.newContext({
			viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.5,
			colorScheme: 'light', offline: true, serviceWorkers: 'block'
		});
		await context.route('**/*', route => route.abort());
		for (const scene of ['setup', 'active']) {
			const page = await context.newPage();
			const errors = [];
			page.on('pageerror', err => errors.push(err.message));
			await page.setContent('<!doctype html><html lang="en"><body><main class="container" id="maincontent"><div id="view"></div></main></body></html>');
			await page.addStyleTag({ content: readFileSync(join(dir, 'cascade.css'), 'utf8') });
			await page.evaluate(mount, { scripts: scripts(dir), scene });
			const view = page.locator('#view');
			assert.match(await view.innerText(), scene === 'active'
				? /86 outbound packets/ : /Profiles are off\. Main Zapret2 is running on queue 300/);
			assert.equal(await view.locator('.cbi-tabmenu li').count(), 3);
			const box = await view.boundingBox();
			const end = scene === 'active' ? box.y + box.height
				: (await view.locator('.cbi-tabmenu').boundingBox()).y;
			const path = join(out, scene + '.png');
			await page.screenshot({ path, animations: 'disabled', clip: {
				x: box.x - 18, y: Math.max(0, box.y - 12), width: box.width + 36,
				height: end - Math.max(0, box.y - 12) + (scene === 'active' ? 10 : -1)
			} });
			assert.deepEqual(errors, []);
			console.log('Rendered ' + path);
			await page.close();
		}
	} finally {
		await browser.close();
	}
}

capture().catch(error => { console.error(error); process.exitCode = 1; });

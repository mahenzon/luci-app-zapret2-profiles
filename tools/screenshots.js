// Capture the actual package view offline. Never contact a router or use a saved profile.
const { chromium } = require('playwright-core');
const { mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { scripts, mount } = require('../tests/luci');
const root = join(__dirname, '..');
const dir = join(root, 'build/luci');
const out = join(root, 'docs/images');

async function checkTransfer(page) {
	const panel = page.locator('#z2p-options-1');
	const text = panel.locator('textarea');
	const file = panel.locator('input[type=file]');
	const source = await text.inputValue();
	const exported = page.waitForEvent('download');
	await panel.getByRole('button', { name: 'Export' }).click();
	const download = await exported;
	assert.equal(readFileSync(await download.path(), 'utf8'), source);
	await file.setInputFiles({ name: 'invalid.conf', mimeType: 'text/plain', buffer: Buffer.from('--new') });
	await panel.getByText('Import failed.', { exact: false }).waitFor();
	assert.equal(await text.inputValue(), source);
	const invalidEncoding = Buffer.concat([Buffer.from('# '), Buffer.from([0xff]), Buffer.from('\n' + source)]);
	await file.setInputFiles({ name: 'bad-encoding.txt', mimeType: 'text/plain', buffer: invalidEncoding });
	await panel.getByText('Choose a UTF-8 text file', { exact: false }).waitFor();
	assert.equal(await text.inputValue(), source);
	await panel.getByRole('button', { name: 'Restore preset' }).click();
	assert.match(await text.inputValue(), /fake:blob=z2p_google/);
	await file.setInputFiles({ name: 'TV.conf', mimeType: 'text/plain', buffer: Buffer.from(source.replace(/\n/g, '\r\n')) });
	await panel.getByText('Imported into this profile.', { exact: false }).waitFor();
	assert.equal(await text.inputValue(), source);
	await panel.getByRole('button', { name: 'Save as preset' }).click();
	await panel.getByRole('button', { name: 'Add preset' }).click();
	assert.equal(await page.locator('[data-name="strategy1"] select').inputValue(), 'saved:TV');
	await page.setViewportSize({ width: 390, height: 900 });
	assert.ok(await panel.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth));
	assert.ok(await text.evaluate(el => el.scrollWidth <= el.clientWidth));
	console.log('Offline import, export, preset naming and mobile layout passed');
}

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
		for (const scene of ['setup', 'active', 'editor']) {
			const page = await context.newPage();
			const errors = [];
			page.on('pageerror', err => errors.push(err.message));
			await page.setContent('<!doctype html><html lang="en"><body><main class="container" id="maincontent"><div id="view"></div></main></body></html>');
			await page.addStyleTag({ content: readFileSync(join(dir, 'cascade.css'), 'utf8') });
			await page.evaluate(mount, { scripts: scripts(dir), scene: scene === 'setup' ? 'setup' : 'active' });
			const view = page.locator('#view');
			assert.match(await view.innerText(), scene !== 'setup'
				? /86 outbound packets/ : /Profiles are off\. Main Zapret2 is running on queue 300/);
			assert.equal(await view.locator('.cbi-tabmenu li').count(), 3);
			if (scene === 'editor') {
				await view.getByRole('button', {name: 'Edit', exact: true}).first().click();
				await view.locator('#z2p-options-1 textarea').fill([
					'# Living room TV',
					'--in-range=-d1000',
					'--out-range=-d1000',
					'--lua-desync=circular:fails=1:time=300:retrans=3:nld=2',
					'--payload=tls_client_hello',
					'--lua-desync=multidisorder:pos=1,midsld:strategy=1',
					'--lua-desync=multisplit:pos=1,midsld:strategy=2'
				].join('\n'));
				assert.match(await view.innerText(), /2 actions · Circular/);
			}
			const box = await view.boundingBox();
			const top = scene === 'editor' ? (await view.locator('.cbi-tabmenu').boundingBox()).y : box.y;
			const end = scene === 'setup' ? (await view.locator('.cbi-tabmenu').boundingBox()).y : box.y + box.height;
			const path = join(out, scene + '.png');
			await page.screenshot({ path, animations: 'disabled', clip: {
				x: box.x - 18, y: Math.max(0, top - 12), width: box.width + 36,
				height: end - Math.max(0, top - 12) + (scene === 'setup' ? -1 : 10)
			} });
			if (scene === 'editor') await checkTransfer(page);
			assert.deepEqual(errors, []);
			console.log('Rendered ' + path);
			await page.close();
		}
	} finally {
		await browser.close();
	}
}

capture().catch(error => { console.error(error); process.exitCode = 1; });

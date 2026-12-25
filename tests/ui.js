// Use the original LuCI widgets in an offline DOM. Only ubus data is simulated.
const { JSDOM } = require('jsdom');
const { scripts, mount } = require('./luci');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const w = new JSDOM('<div id="maincontent"><div id="view"></div></div>', {
	url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
}).window;
function checkStrategies() {
	const simple = '--lua-desync=multisplit:pos=1,midsld';
	const circular = [
		'######## HTTPS', '--filter-tcp=443', '--filter-l7=tls <HOSTLIST>', '--in-range=-d1000', '--out-range=-d1000',
		'--lua-desync=circular:fails=1:time=300:retrans=3:nld=2', '--payload=tls_client_hello',
		'--lua-desync=multidisorder:pos=1,midsld:strategy=1',
		'--lua-desync=multidisorder:pos=1,midsld:tcp_ack=-66000:strategy=2',
		'--lua-desync=multidisorder:pos=1,midsld:ip_autottl=-1,3-20:ip6_autottl=-1,3-20:strategy=3',
		'--lua-desync=multidisorder:pos=1,midsld:strategy=4',
		'--lua-desync=multidisorder:pos=1,midsld:tcp_md5:strategy=5',
		'--lua-desync=multidisorder:pos=3:strategy=6',
		'--lua-desync=multidisorder:pos=midsld-1:seqovl=1:strategy=7',
		'--lua-desync=multidisorder:pos=1,host+2,sld+2,sld+5,sniext+1,sniext+2,endhost-2:seqovl=1:strategy=8',
		'--lua-desync=multidisorder:pos=midsld,midsld+2:seqovl=1:tcp_md5:strategy=9'
	].join('\n');
	const maxLength = '#'.repeat(8192 - simple.length - 1) + '\n' + simple;
	const valid = [simple, circular, '# Зал\n  ' + simple + '  # note\n',
		circular.replace('circular:', 'circular:reset:'), maxLength, Array(64).fill(simple).join('\n'),
		simple + ':ip_autottl=+2,1-255:tcp_seq=-2147483648:repeats=32:ip_ttl=255:seqovl=16384',
		'--lua-desync=fake:blob=fake_default_tls:tls_mod=rnd,dupsid',
		'--lua-desync=fake:blob=z2p_google:tcp_seq=-10000:tcp_ack=-66000\n' + simple,
		'--out-range=n1<n4\n--lua-desync=fakedsplit:pos=host:repeats=3:pattern=0x00',
		'--in-range=n1-\n--out-range=<d1000\n' + simple,
		'--in-range=x\n--out-range=a\n' + simple,
		'--in-range=b4-b50\n--out-range=p2<\n' + simple,
		'--lua-desync=hostfakesplit:host=example.org:midhost=midsld:disorder_after',
		'--lua-desync=multidisorder:seqovl=midsld-1:seqovl_pattern=fake_default_tls',
		'--lua-desync=fakeddisorder:pos=3:tcp_md5', '--lua-desync=multidisorder_legacy:pos=2'];
	const invalid = ['', '# comment', ' --new', '--lua-desync=fake', '--lua-desync=circular',
		simple + ':pos=3', simple + ':strategy=1', simple + ':repeats=999', simple + ':hostkey=bad',
		simple + ':tcp_seq=-2147483649', simple + ':seqovl=9999999', simple + ':ip_ttl=256',
		circular.replace('strategy=3', 'strategy=7'), circular.replace(':strategy=1', ''),
		simple + ':ip_autottl=-2,30-5', simple + ':ip_autottl=+2,3-256', simple + ':ip6_autottl=-2,10-2',
		simple + ':host=example.org', simple + ':nofake1', simple + ':midhost=sld', simple + ':pattern=0x00',
		simple + ':tls_mod=rnd', '--lua-desync=fake:blob=0x00:tls_mod=unknown',
		'--lua-desync=fakedsplit:pos=host,2', '--lua-desync=hostfakesplit:midhost=host,2',
		'--lua-desync=fake:blob=0x00:pos=1', '--lua-desync=hostfakesplit:nofake3',
		'# \x7f\n' + simple, simple + '\r', maxLength + '\n',
		circular + '\n--new\n--filter-tcp=80', '--filter-l7=tls ^example.org\n' + simple,
		'--payload=all\n' + simple, '--in-range=bad\n' + simple, simple + '\n--qnum=302',
		'--in-range=d1000\n' + simple, '--out-range=n1\n' + simple, '--out-range=-\n' + simple,
		'--lua-desync=luaexec:code=1', simple + ' | sh', simple + ':tcp_ts=$(id)',
		simple + ':blob=@file', simple + ':blob=0x0', simple + ':pos=2 --new', simple + ':pos=1;',
		Array(65).fill(simple).join('\n'), '#'.repeat(8192) + '\n' + simple, simple + ':host=' + 'a'.repeat(512)];
	for (const source of [...valid, ...invalid]) {
		const expected = valid.includes(source);
		assert.equal(!w.L.strategy.check(source).error, expected, 'LuCI validation ' + source.slice(-100));
		const result = spawnSync('awk', ['-v', 'slot=2', '-f', 'app/usr/libexec/zapret2-profiles/strategy.awk'],
			{ input: source + '\n', encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
		assert.equal(result.status, expected ? 0 : 1, 'runtime validation ' + source.slice(-100) + result.stderr);
		if (!expected) assert.equal(result.stdout, '');
		if (expected && source.includes('z2p_google')) assert.match(result.stdout, /blob=z2p2_google/);
		if (source === circular) {
			const args = result.stdout.trim().split(' ');
			assert.deepEqual(args.slice(1), circular.split('\n').slice(3));
		}
	}
	assert.match(w.L.strategy.check('# TV\n--in-range=d1000\n' + simple).error, /Line 2 .*packet range.*-d1000/);
	console.log('Strategy validation passed for %d accepted and %d rejected inputs', valid.length, invalid.length);
}

async function exerciseEditor(root, data, map) {
	const pane = i => root.querySelector('#z2p-options-' + i);
	const select = i => root.querySelector('[data-name="strategy' + i + '"] select');
	const edit = i => root.querySelector('[aria-controls="z2p-options-' + i + '"]').click();
	const textarea = i => pane(i).querySelector('textarea');
	const change = (i, key) => {
		select(i).value = key;
		select(i).dispatchEvent(new w.Event('change', { bubbles: true }));
	};
	const type = (i, source) => {
		textarea(i).value = source;
		textarea(i).dispatchEvent(new w.Event('input', { bubbles: true }));
	};
	const click = (i, label) => Array.from(pane(i).querySelectorAll('button')).find(b => b.textContent === label).click();
	const save = () => map.save(null, true);
	assert.ok(pane(1).hidden);
	edit(1);
	assert.ok(!pane(1).hidden);
	assert.match(textarea(1).value, /fake:blob=z2p_google/);
	const source = '# Гостиная\n\n--lua-desync=multidisorder:pos=3  # trial\n';
	type(1, source + '--new');
	assert.equal(select(1).value, 'custom');
	await assert.rejects(save(), /Profile 1 · Line 4/);
	assert.equal(data.rules.strategy1, 'tv');
	type(1, source);
	click(1, 'Save as preset');
	const name = pane(1).querySelector('input[type=text]');
	name.value = 'TV test';
	click(1, 'Add preset');
	assert.equal(select(1).value, 'saved:TV test');
	change(2, 'saved:TV test');
	assert.equal(textarea(2).value, source);
	await save();
	assert.equal(data.rules.strategy1, 'custom');
	assert.equal(data.rules.custom2, source);
	assert.equal(select(2).value, 'saved:TV test');
	assert.equal(data.rules.presets.length, 1);
	assert.deepEqual(JSON.parse(data.rules.presets[0]), { name: 'TV test', options: source });
	edit(1);
	type(1, '--lua-desync=multisplit:pos=1');
	assert.equal(textarea(2).value, source);
	await map.reset();
	assert.equal(textarea(1).value, source);
	edit(1);
	w.confirm = () => true;
	click(1, 'Delete preset');
	await save();
	assert.equal(data.rules.presets, undefined);
	assert.equal(select(2).value, 'custom');
	assert.equal(textarea(2).value, source);
	click(1, 'Restore preset');
	click(2, 'Restore preset');
	await save();
	assert.equal(data.rules.strategy1, 'tv');
	assert.equal(data.rules.strategy2, 'split');
	assert.equal(data.rules.custom1, undefined);
	change(3, 'custom');
	assert.ok(!pane(3).hidden);
	assert.equal(textarea(3).value, '');
	await assert.rejects(save(), /Profile 3/);
	await map.reset();

	// Retain unknown or newer template formats, including fields this version doesn't use.
	const stored = ['invalid JSON', JSON.stringify({ name: 'Newer', options: '--future' }),
		JSON.stringify({ name: 'Existing', options: source, extra: true })];
	data.rules.presets = stored.slice();
	await map.render();
	assert.match(pane(1).textContent, /original entries will be kept/);
	edit(1);
	click(1, 'Save as preset');
	pane(1).querySelector('input[type=text]').value = 'New';
	click(1, 'Add preset');
	await save();
	assert.deepEqual(Array.from(data.rules.presets).slice(0, 3), stored);
	edit(1);
	click(1, 'Delete preset');
	await save();
	assert.deepEqual(Array.from(data.rules.presets), stored);

	// Turning off a live profile must be possible without writing a broken draft.
	data.main.enabled = '1';
	data.rules.devices1 = ['02:00:00:00:00:01'];
	data.rules.custom1 = source;
	await map.render();
	type(1, '--new');
	map.children[0].getUIElement('main', 'enabled').setValue('0');
	w.confirm = () => false;
	await assert.rejects(save(), /cancelled/);
	assert.equal(data.main.enabled, '1');
	assert.equal(textarea(1).value, '--new');
	w.confirm = () => true;
	await save();
	assert.equal(data.main.enabled, '0');
	assert.equal(textarea(1).value, source);
	assert.equal(data.rules.custom1, source);
	assert.equal(data.rules.strategy1, 'custom');
	data.rules.strategy1 = 'tv';
	data.rules.devices1 = [];
	delete data.rules.presets;
	delete data.rules.custom1;
	delete data.rules.base1;
	await map.render();
}

async function test() {
	const { root, data, tv, dom, setOutput } = await mount({ scripts: scripts(process.argv[2]), scene: 'test', w });
	assert.match(root.textContent, /Profiles are off\. Main Zapret2 is running on queue 300\./);
	assert.match(root.textContent, /i\.ytimg\.com/);
	assert.match(root.textContent, /Living room TV · 192\.0\.2\.10 · 02/);
	assert.equal(root.querySelectorAll('img[src=x]').length, 0);
	assert.equal(root.querySelectorAll('.cbi-tabmenu li').length, 3);
	const map = dom.findClassInstance(root.querySelector('.cbi-map'));
	checkStrategies();
	await exerciseEditor(root, data, map);
	const [main, rules] = map.children;
	const field = key => rules.getUIElement('rules', key);
	const enable = main.getUIElement('main', 'enabled');
	enable.setValue('1');
	await assert.rejects(map.parse(), /MAC addresses/);
	field('devices1').setValue([tv]);
	await map.parse();
	assert.equal(data.main.enabled, '1');
	assert.equal(data.rules.devices1[0], tv);
	assert.equal(data.rules.domains1.join(' '), 'www.youtube.com youtube.com i.ytimg.com');
	field('enabled2').setValue('1');
	field('domains2').setValue(['example.org']);
	field('devices2').setValue([tv]);
	await assert.rejects(map.parse(), /only once/);
	field('devices2').setValue(['02:00:00:00:00:02']);
	await map.parse();
	assert.equal(data.rules.devices2[0], '02:00:00:00:00:02');
	field('domains2').setValue(['Example.org', 'example.org']);
	await assert.rejects(map.parse(), /repeated domains/);
	field('domains2').setValue(['https://example.org/']);
	await assert.rejects(map.parse(), /domain names/);
	enable.setValue('0');
	await map.parse();
	assert.equal(data.main.enabled, '0');
	setOutput('core ready\nenabled 1\n1 active 1 4 25 2\n2 stale\n3 off\n');
	root.querySelector('button').click();
	await new Promise(resolve => setImmediate(resolve));
	assert.match(root.textContent, /25 outbound packets/);
	assert.match(root.textContent, /1 of 2 devices matched/);
	assert.match(root.textContent, /Refresh overdue/);
	setOutput('core ready\nenabled 1\n1 active 1 1 1 1\n2 off\n3 off\n');
	let scheduled;
	const timeout = w.setTimeout;
	w.setTimeout = cb => { scheduled = cb; };
	w.document.dispatchEvent(new w.CustomEvent('uci-applied'));
	w.setTimeout = timeout;
	await scheduled();
	assert.match(root.textContent, /1 device · 1 address · 1 outbound packet/);
	assert.equal(field('devices1').getValue()[0], tv);
	setOutput('core ready\nenabled 1\n1 auto_missing\n2 invalid\n3 off\n');
	root.querySelector('button').click();
	await new Promise(resolve => setImmediate(resolve));
	assert.match(root.textContent, /Circular needs zapret-auto.lua/);
	assert.match(root.textContent, /Check devices, domains and strategy/);
	setOutput('');
	root.querySelector('button').click();
	await new Promise(resolve => setImmediate(resolve));
	assert.match(root.textContent, /Cannot read live status/);
	assert.doesNotMatch(root.textContent, /Active ·/);
	console.log('LuCI render, strategy parity, preset library, save, reset and status refresh passed');
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => w.close());

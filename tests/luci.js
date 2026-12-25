// Run the packaged view with the real LuCI form modules in jsdom or Chromium.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

exports.scripts = function (dir) {
	const scripts = {};
	for (const name of ['luci', 'cbi', 'validation', 'ui', 'form'])
		scripts[name] = readFileSync(join(dir, name + '.js'), 'utf8');
	scripts.view = readFileSync(join(__dirname, '../app/www/luci-static/resources/view/zapret2-profiles.js'), 'utf8');
	scripts.strategy = readFileSync(join(__dirname, '../app/www/luci-static/resources/z2profiles/strategy.js'), 'utf8');
	return scripts;
};

// Self-contained so the same function can also execute in a browser context.
exports.mount = async function ({ scripts, scene, w = window }) {
	const lib = name => scripts[name];
	w.eval(lib('luci'));
	w.eval(lib('cbi').split("document.addEventListener('DOMContentLoaded'")[0]);
	const L = w.L = w.LuCI.prototype;
	w._ = s => s;
	const dom = L.dom;
	const tv = '02:00:00:00:00:01';
	const active = scene === 'active';
	const data = {
		main: { '.type': 'settings', enabled: active ? '1' : '0' },
		rules: { '.type': 'profiles', enabled1: '1', name1: 'YouTube TV', strategy1: 'tv',
			devices1: active ? [tv] : [], domains1: ['www.youtube.com', 'youtube.com', 'i.ytimg.com'], enabled2: '0', enabled3: '0',
			strategy2: 'split', strategy3: 'split' }
	};
	const uci = {
		load: async () => ['zapret2_profiles'], save: async () => {},
		get: (c, s, k) => k == null ? data[s] : data[s]?.[k],
		set: (c, s, k, v) => { data[s][k] = v; },
		unset: (c, s, k) => { delete data[s][k]; }
	};
	const hosts = { [tv]: { name: 'Living room TV', ipaddrs: ['192.0.2.10'] } };
	if (scene === 'test')
		hosts['02:00:00:00:00:02'] = { name: '<img src=x>', ipaddrs: ['192.0.2.2'] };
	const rpc = { declare: def => async () => def.method === 'getHostHints' ? hosts : true };
	let output = active
		? 'core ready\nenabled 1\n1 active 1 12 86 1\n2 off\n3 off\n'
		: 'core ready\nenabled 0\n1 off\n2 off\n3 off\n';
	const fs = { exec: async () => ({ code: 0, stdout: output }) };
	const deps = { dom, baseclass: L.Class, session: { getLocalData() {}, setLocalData() {} },
		poll: L.Poll, request: L.Request, view: L.view, rpc, uci, fs };
	function load(src) {
		return w.Function(...Object.keys(deps), src).apply(w, Object.values(deps));
	}
	for (const name of ['validation', 'ui', 'form', 'strategy']) {
		const Module = load(lib(name));
		L[name] = deps[name] = new Module();
	}
	const Page = load(scripts.view);
	const page = Page.prototype;
	const root = w.document.getElementById('view');
	root.appendChild(await page.render(await page.load()));
	return { root, data, tv, dom, setOutput(value) { output = value; } };
};

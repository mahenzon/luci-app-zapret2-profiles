'use strict';
'require view';
'require form';
'require uci';
'require fs';
'require rpc';
'require z2profiles.strategy as strategy';

const config = 'zapret2_profiles';
const slots = [1, 2, 3];
const hints = rpc.declare({ object: 'luci-rpc', method: 'getHostHints', expect: { '': {} } });
const validMac = v => /^[0-9a-f][02468ace](:[0-9a-f]{2}){5}$/i.test(v) && v !== '00:00:00:00:00:00';
const validHost = v => v.length <= 253 && v.includes('.') && /[a-z]/i.test(v.split('.').pop()) &&
	v.split('.').every(p => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(p));
const safeLabel = v => String(v || '').replace(/[^\p{L}\p{N} ._()\-:]/gu, '').slice(0, 48);
const text = v => document.createTextNode(String(v));

function status() {
	return fs.exec('/usr/libexec/zapret2-profiles/status', []).then(result => {
		if (result.code !== 0 || !result.stdout)
			throw new Error('status');
		const info = {};
		result.stdout.trim().split('\n').forEach(line => {
			const [key, ...fields] = line.trim().split(/\s+/);
			if (/^(core|enabled|[123])$/.test(key))
				info[key] = fields;
		});
		return info;
	}).catch(() => ({}));
}

function live(info) {
	const labels = {
		off: _('Off'), waiting: _('Waiting for service'), invalid: _('Check devices, domains and strategy'),
		auto_missing: _('Circular needs zapret-auto.lua'),
		duplicate: _('Device in two profiles'),
		base: _('Waiting for Zapret2'), queue: _('Check worker or queue conflict'),
		dns: _('No IPv4 DNS answers'), lease: _('No matching DHCP lease'),
		firewall: _('Firewall update failed'), stale: _('Refresh overdue. Check the profile service.')
	};
	if (!info.core)
		return E('div', { class: 'alert-message warning' },
			_('Cannot read live status. Sign in again to refresh LuCI permissions.'));
	const core = info.core[0];
	const parts = [];
	if (core !== 'ready')
		parts.push(E('div', { class: 'alert-message warning' }, core === 'missing'
			? _('Required Zapret2 files are missing from /opt/zapret2. Leave profiles off until the engine is installed.')
			: _('Check the main Zapret2 service. Profiles need queue 300 and the IPv4 postnat and prenat rules.')));
	const rows = slots.map(i => {
		const [state, leases, addresses, packets, total] = info[i] || [];
		const name = safeLabel(uci.get(config, 'rules', 'name' + i)) || _('Profile %d').format(i);
		const details = state === 'active' ? [
			total && leases !== total ? _('%s of %s devices matched').format(leases, total)
				: leases === '1' ? _('1 device') : _('%s devices').format(leases),
			addresses === '1' ? _('1 address') : _('%s addresses').format(addresses),
			packets === '1' ? _('1 outbound packet') : _('%s outbound packets').format(packets)
		].join(' · ') : labels[state] || _('Unknown');
		return E('tr', { class: 'tr' }, [
			E('td', { class: 'td' }, [text(i + ' · ' + name)]),
			E('td', { class: 'td' }, [text(301 + i)]),
			E('td', { class: 'td' }, [
				state === 'active' ? E('strong', { style: 'color:var(--success-color,#16824c)' }, _('Active') + ' · ') : '',
				text(details)
			])
		]);
	});
	parts.push(E('table', { class: 'table' }, [
		E('tr', { class: 'tr table-titles' }, [_('Profile'), _('Queue'), _('Live status')].map(t => E('th', { class: 'th' }, t))),
		...rows
	]));
	if (core === 'ready')
		parts.push(E('small', {}, info.enabled?.[0] === '0'
			? _('Profiles are off. Main Zapret2 is running on queue 300.')
			: _('Main Zapret2 is running on queue 300. Changes can take up to 30 seconds.')));
	return E('div', {}, parts);
}

function checkProfiles(main, rules) {
	if (main.formvalue('main', 'enabled') !== '1')
		return;
	const seen = new Set();
	let count = 0;
	for (const i of slots) {
		const value = key => rules.formvalue('rules', key + i);
		if (value('enabled') !== '1')
			continue;
		count++;
		const devices = L.toArray(value('devices')).map(d => d.toLowerCase());
		const domains = L.toArray(value('domains')).map(d => d.toLowerCase());
		if (!devices.length || devices.length > 16 || !devices.every(validMac))
			throw new Error(_('Profile %d needs 1 to 16 valid unicast MAC addresses.').format(i));
		if (!domains.length || domains.length > 8 || !domains.every(validHost))
			throw new Error(_('Profile %d needs 1 to 8 exact domain names. Use ASCII or Punycode.').format(i));
		if (new Set(domains).size !== domains.length)
			throw new Error(_('Remove repeated domains from Profile %d.').format(i));
		for (const mac of devices) {
			if (seen.has(mac))
				throw new Error(_('A device can appear only once across enabled profiles. Check Profile %d.').format(i));
			seen.add(mac);
		}
	}
	if (!count)
		throw new Error(_('Enable at least one profile or turn off the main switch.'));
}

return view.extend({
	load() {
		return Promise.all([uci.load(config), L.resolveDefault(hints(), {}), status()]);
	},
	render(data) {
		const [, hosts, info] = data;
		const panel = E('div', {}, [live(info)]);
		const update = async () => {
			if (refresh.disabled || !panel.isConnected)
				return;
			refresh.disabled = true;
			try { panel.replaceChildren(live(await status())); }
			finally { refresh.disabled = false; }
		};
		const refresh = E('button', {
			'class': 'btn cbi-button cbi-button-action', 'type': 'button',
			'click': update
		}, _('Refresh status'));
		// procd reloads asynchronously. Preserve any edits in the form.
		let timer;
		document.addEventListener('uci-applied', () => {
			window.clearTimeout(timer);
			timer = window.setTimeout(update, 3500);
		});

		const choices = new Map();
		for (const key of Object.keys(hosts).sort()) {
			if (!validMac(key) || choices.has(key.toUpperCase()))
				continue;
			const host = hosts[key] || {};
			const label = [safeLabel(host.name), safeLabel(L.toArray(host.ipaddrs || host.ipv4)[0]), key.toUpperCase()];
			choices.set(key.toUpperCase(), label.filter(Boolean).join(' · '));
		}

		const m = new form.Map(config);
		const strategies = strategy.attach(m);
		const main = m.section(form.NamedSection, 'main', 'settings', _('Device profiles'));
		const enabled = main.option(form.Flag, 'enabled', _('Enable profiles'),
			_('Applies to the selected devices on IPv4 TCP port 443. Other devices keep using the main configuration.'));
		enabled.rmempty = false;
		const rules = m.section(form.NamedSection, 'rules', 'profiles');
		for (const i of slots) {
			const tab = 'p' + i;
			rules.tab(tab, _('Profile %d').format(i));
			const field = (type, key, label, help) => rules.taboption(tab, type, key + i, label, help);
			let o = field(form.Flag, 'enabled', _('Use this profile'));
			o.rmempty = false;
			o = field(form.Value, 'name', _('Name'));
			o.datatype = 'maxlength(40)';
			o.placeholder = _('Profile %d').format(i);
			o = field(form.DynamicList, 'devices', _('Devices'),
				_('Select a DHCP client or enter its MAC. Each device can belong to one enabled profile. Up to 16 devices.'));
			o.datatype = 'macaddr';
			o.placeholder = _('Choose or type a MAC address');
			for (const [key, label] of choices)
				o.value(key, label);
			o = field(form.DynamicList, 'domains', _('Exact domains'),
				_('Enter up to 8 exact hostnames. Sites sharing an IPv4 address can also enter this queue. For YouTube, use www.youtube.com and youtube.com for the feed and i.ytimg.com for thumbnails.'));
			o.placeholder = 'www.example.org';
			o.validate = (id, value) => !value || validHost(value) || _('Enter one exact hostname.');
			o = field(form.ListValue, 'strategy', _('Strategy'));
			strategies.field(o, i);
		}
		const parse = m.parse.bind(m);
		m.parse = async function() {
			checkProfiles(main, rules);
			const on = main.formvalue('main', 'enabled') === '1';
			const selected = i => rules.formvalue('rules', 'enabled' + i) === '1';
			const turningOff = !on && uci.get(config, 'main', 'enabled') === '1';
			strategies.validate(i => on && selected(i),
				i => turningOff || (!selected(i) && uci.get(config, 'rules', 'enabled' + i) === '1'));
			await parse();
			strategies.write();
		};
		return m.render().then(node => E('div', {}, [
			E('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:1em;flex-wrap:wrap' }, [
				E('h2', {}, _('Zapret2 Profiles')), refresh
			]),
			panel, node
		]));
	}
});

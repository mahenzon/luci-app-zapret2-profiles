'use strict';
'require baseclass';

const builtins = {
	tv: {
		name: _('YouTube TV · fake + multisplit'),
		options: '--lua-desync=fake:blob=z2p_google:tcp_seq=-10000:tcp_ack=-66000\n--lua-desync=multisplit:pos=1,midsld'
	},
	split: { name: _('Multisplit only'), options: '--lua-desync=multisplit:pos=1,midsld' },
	disorder: { name: _('Multidisorder only'), options: '--lua-desync=multidisorder:pos=1,midsld' }
};
const maxBytes = 8192;
const maxPresets = 8;
const validName = name => typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} ._()\-]{0,39}$/u.test(name);
const position = v => /^(-?[0-9]+|(host|endhost|sld|midsld|endsld|sniext|extlen)([-+][0-9]+)?)$/.test(v);

// Mirror strategy.awk for inline errors. The service validates committed UCI independently.
function parameter(method, arg, circular) {
	const [key, v = '', extra] = arg.split('=');
	if (extra != null)
		return false;
	if (method === 'circular')
		return /^(reqhost|reset)$/.test(arg) || (/^(fails|time|retrans|nld|reset)$/.test(key) && /^[1-9][0-9]*$/.test(v) && +v <= 86400);
	if (key.startsWith('seqovl') && !/^(multi|faked)/.test(method))
		return false;
	if (key === 'pattern' && !method.startsWith('faked'))
		return false;
	switch (key) {
	case 'strategy':
		return circular && /^[1-9][0-9]*$/.test(v) && +v <= 32;
	case 'pos':
		if (method === 'fake' || method === 'hostfakesplit') return false;
		if (method.startsWith('faked')) return position(v);
		return v.split(',').length <= 32 && v.split(',').every(position);
	case 'midhost':
	case 'disorder_after':
		return method === 'hostfakesplit' && (arg === 'disorder_after' || position(v));
	case 'seqovl':
		return (/^[0-9]+$/.test(v) && +v <= 16384) || (method.includes('disorder') && !/^-?[0-9]+$/.test(v) && position(v));
	case 'repeats':
		return /^[1-9][0-9]*$/.test(v) && +v <= 32;
	case 'ip_ttl':
	case 'ip6_ttl':
		return /^[0-9]+$/.test(v) && +v <= 255;
	case 'tcp_ack':
	case 'tcp_seq':
	case 'tcp_ts':
		return /^[-+]?[0-9]+$/.test(v) && +v >= -2147483648 && +v <= 2147483647;
	case 'ip_autottl':
	case 'ip6_autottl': {
		const ttl = /^[-+]?([0-9]+),([0-9]+)-([0-9]+)$/.exec(v);
		return !!ttl && +ttl[1] <= 255 && +ttl[2] <= +ttl[3] && +ttl[3] <= 255;
	}
	case 'blob':
	case 'pattern':
	case 'seqovl_pattern':
		return /^(z2p[123]?_google|fake_default_tls|0x([0-9a-fA-F][0-9a-fA-F])+)$/.test(v);
	case 'host':
		return method === 'hostfakesplit' && /^[a-zA-Z0-9.-]+$/.test(v);
	case 'tls_mod':
		return method === 'fake' && v.split(',').every(mod => /^(rnd|dupsid|rndsni|padencap)$/.test(mod));
	default:
		if (/^nofake[1-4]$/.test(arg))
			return method.startsWith('faked') || (method === 'hostfakesplit' && /[12]$/.test(arg));
		return /^(badsum|tcp_md5|tcp_ts_up|nodrop|optional)$/.test(arg);
	}
}

function check(source) {
	if (new Blob([source]).size > maxBytes)
		return { error: _('Use up to 8 KiB for this strategy.') };
	if (/[\x00-\x08\x0b-\x1f\x7f]/.test(source))
		return { error: _('Remove non-printing characters.') };
	const numbered = new Set();
	let count = 0, actions = 0, payload = false, circular = false;
	for (const [index, raw] of source.split('\n').entries()) {
		const line = raw.replace(/^[ \t]+|[ \t]+$/g, '').replace(/[ \t]+#.*/, '');
		const fail = msg => ({ error: _('Line %d · %s').format(index + 1, msg) });
		if (!line || line.startsWith('#'))
			continue;
		if (!count && /^(--filter-tcp=443|--filter-l7=tls([ \t]+<HOSTLIST>)?|--filter-l3=ipv4)$/.test(line))
			continue;
		if (line.length > 512 || ++count > 64)
			return fail(_('Use up to 64 options and 512 characters per option.'));
		if (/^--(in|out)-range=/.test(line)) {
			if (!/^--(in|out)-range=([ax]|[ndbsp][0-9]+[-<]|([ndbsp][0-9]+)?[-<][ndbsp][0-9]+)$/.test(line))
				return fail(_('Use a, x or a packet range such as -d1000, n1-n4 or n1-.'));
			continue;
		}
		if (line === '--payload=tls_client_hello' && !payload) {
			payload = true;
			continue;
		}
		if (!line.startsWith('--lua-desync='))
			return fail(_('Use one HTTPS block. The profile controls ports, domains and queues.'));
		const [method, ...args] = line.slice(13).split(':');
		if (method === 'circular') {
			if (payload || circular)
				return fail(_('Put circular once before the payload and actions.'));
			circular = true;
		}
		else {
			if (!/^(fake|multisplit|multidisorder|multidisorder_legacy|fakedsplit|fakeddisorder|hostfakesplit)$/.test(method))
				return fail(_('Unsupported action. Check the strategy guide.'));
			payload = true;
			actions++;
		}
		const keys = new Set();
		for (const arg of args) {
			const [key, value] = arg.split('=');
			if (keys.has(key) || !parameter(method, arg, circular))
				return fail(/^[a-z0-9_]{1,32}$/.test(key) ? _('Check %s in %s.').format(key, method)
					: _('Check parameter %d of %s.').format(keys.size + 1, method));
			keys.add(key);
			if (key === 'strategy')
				numbered.add(+value);
		}
		if (method === 'fake' && !keys.has('blob'))
			return fail(_('Choose a fake TLS sample, for example blob=z2p_google.'));
		if (circular && method !== 'circular' && !keys.has('strategy'))
			return fail(_('Give each circular action a strategy number.'));
	}
	if (!actions)
		return { error: _('Enter at least one --lua-desync action.') };
	if (numbered.size && Math.max(...numbered) !== numbered.size)
		return { error: _('Number circular strategies from 1 without gaps.') };
	return { actions, circular };
}

const row = children => E('div', { style: 'display:flex;align-items:center;gap:.5em;flex-wrap:wrap' }, children);
const savedKey = name => 'saved:' + name;
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function editor(widget, slot, saved, library) {
	const select = widget.querySelector('select');
	const initial = select.value;
	const button = (label, action, kind = 'neutral') => E('button', {
		type: 'button', class: 'btn cbi-button cbi-button-' + kind, click: action
	}, label);
	const fallback = slot === 1 ? 'tv' : 'split';
	let base, draft;
	const options = E('textarea', {
		class: 'cbi-input-textarea', rows: 5, spellcheck: 'false', wrap: 'soft', autocapitalize: 'off',
		'aria-label': _('HTTPS strategy options for Profile %d').format(slot),
		placeholder: '--lua-desync=multisplit:pos=1,midsld',
		style: 'width:100%;min-width:0;box-sizing:border-box;font:13px/1.65 monospace;padding:.55em .7em;resize:vertical;white-space:pre-wrap;word-break:break-all;overflow:auto'
	});
	const feedback = E('small', { role: 'status', id: 'z2p-feedback-' + slot });
	options.setAttribute('aria-describedby', feedback.id);
	const note = E('small', { role: 'status' });
	const name = E('input', { type: 'text', maxlength: 40, placeholder: _('Preset name'), 'aria-label': _('Preset name') });
	const file = E('input', { type: 'file', accept: '.txt,.conf,text/plain', style: 'display:none' });
	const toggle = button(_('Edit'), () => show(panel.hidden), 'action');
	const restore = button(_('Restore preset'), () => {
		draft = '';
		select.value = base;
		choose();
	});
	const remove = button(_('Delete preset'), () => {
		if (!window.confirm(_('Remove this saved preset? Profiles keep their own copies.')))
			return;
		const item = library.items.get(select.value);
		library.records.delete(item);
		library.items.delete(select.value);
		library.refresh();
		note.textContent = _('Removed. Save & Apply to keep the change.');
	}, 'remove');
	const download = button(_('Export'), () => {
		const label = library.items.get(select.value)?.name || builtins[select.value]?.name || 'custom';
		const url = URL.createObjectURL(new Blob([options.value], { type: 'text/plain;charset=utf-8' }));
		const link = E('a', { href: url, download: label.replace(/[^\p{L}\p{N}._-]+/gu, '-') + '.txt' });
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	});
	const save = button(_('Save as preset'), () => {
		naming.hidden = !naming.hidden;
		if (!naming.hidden)
			name.focus();
	});
	const naming = E('div', { style: 'margin-top:.65em' }, [row([name, button(_('Add preset'), add, 'action')])]);
	naming.hidden = true;
	const panel = E('div', { id: 'z2p-options-' + slot, style: 'margin-top:1em;flex-basis:100%;width:100%;min-width:0' }, [
		E('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;gap:.5em;flex-wrap:wrap;margin-bottom:.4em' }, [
			E('strong', {}, _('HTTPS options')), feedback
		]),
		options,
		E('div', { style: 'margin:.35em 0 .65em' },
			_('Paste the HTTPS section only. Use one option per line and # for comments.')),
		row([save, button(_('Import'), () => file.click()), download, restore, remove]), file,
		naming, note,
		library.records.size > library.items.size
			? E('div', { class: 'alert-message warning' }, _('Some saved presets cannot be loaded. Their original entries will be kept.'))
			: '',
		E('details', { style: 'margin-top:.7em' }, [
			E('summary', { style: 'cursor:pointer' }, _('Strategy guide')),
			E('p', {}, _('Use --lua-desync with fake, multisplit, multidisorder, multidisorder_legacy, fakedsplit, fakeddisorder or hostfakesplit. Use blob=z2p_google for the bundled TV sample.')),
			E('p', {}, _('For rotation, put --in-range and --out-range before --lua-desync=circular. Number each action with strategy=1, strategy=2 and so on. Requires zapret-auto.lua.')),
			E('p', {}, _('The profile supplies the IPv4, TCP 443, TLS and hostname filters. Leave out --new, queue settings and file paths. Exports include your comments.'))
		])
	]);
	toggle.setAttribute('aria-controls', panel.id);
	const group = E('optgroup', { label: _('Saved presets') });
	select.insertBefore(group, select.querySelector('option[value="custom"]'));
	select.style.maxWidth = '100%';
	widget.style.minWidth = '0';
	const node = E('div', { class: 'z2p-strategy' }, [row([widget, toggle]), panel]);
	if (select.disabled)
		node.querySelectorAll('input,textarea,button').forEach(el => { el.disabled = true; });

	function show(open) {
		panel.hidden = !open;
		toggle.textContent = open ? _('Close editor') : _('Edit');
		toggle.setAttribute('aria-expanded', String(open));
	}
	function validate() {
		const result = check(options.value);
		const error = result.error;
		feedback.textContent = error || (result.actions === 1 ? _('1 action') : _('%d actions').format(result.actions))
			+ (result.circular ? _(' · Circular') : '') + _(' · Syntax checked');
		feedback.style.color = error ? 'var(--error-color,#b42318)' : 'var(--success-color,#16824c)';
		options.setAttribute('aria-invalid', String(!!error));
		save.disabled = download.disabled = select.disabled || !!error;
		restore.disabled = select.disabled || select.value === base;
		remove.style.display = library.items.has(select.value) ? '' : 'none';
		return error;
	}
	function replace(value) {
		options.value = value;
		options.rows = Math.max(5, Math.min(14, value.split('\n').length + 1));
		naming.hidden = true;
		note.textContent = '';
		validate();
	}
	function choose() {
		const key = select.value;
		if (own(builtins, key))
			base = key;
		replace(builtins[key]?.options ?? library.items.get(key)?.options ?? draft);
		if (key === 'custom') {
			show(true);
			options.focus();
		}
	}
	function edited() {
		draft = options.value;
		options.rows = Math.max(options.rows, Math.min(14, draft.split('\n').length + 1));
		select.value = 'custom';
		note.textContent = '';
		validate();
	}
	function refresh() {
		const last = select.value;
		group.replaceChildren(...Array.from(library.items, ([key, item]) => new Option(item.name, key)));
		group.hidden = !library.items.size;
		select.value = last.startsWith('saved:') && !library.items.has(last) ? 'custom' : last;
		if (last !== select.value)
			edited();
	}
	function add() {
		const label = name.value.trim();
		if (validate()) return;
		if (!validName(label)) {
			note.textContent = _('Start with a letter or digit. Use up to 40 letters, digits, spaces or . _ ( ) -');
			return;
		}
		if (library.items.size >= maxPresets) {
			note.textContent = _('Delete a saved preset first. The limit is eight.');
			return;
		}
		if ([...library.items.values(), ...Object.values(builtins)].some(p => p.name.toLowerCase() === label.toLowerCase())) {
			note.textContent = _('This name is in use. Choose another.');
			return;
		}
		const item = { name: label, options: options.value };
		item.raw = JSON.stringify(item);
		library.records.add(item);
		library.items.set(savedKey(label), item);
		library.refresh();
		select.value = savedKey(label);
		name.value = '';
		naming.hidden = true;
		note.textContent = _('Added to all three menus. Save & Apply to keep this preset.');
		validate();
	}
	file.addEventListener('change', async () => {
		const input = file.files[0];
		file.value = '';
		if (!input) return;
		try {
			if (input.size > maxBytes) throw new Error();
			const decoder = new TextDecoder('utf-8', { fatal: true });
			const source = decoder.decode(await input.arrayBuffer()).replace(/\r\n?/g, '\n');
			const result = check(source);
			if (result.error) {
				note.textContent = _('Import failed. %s').format(result.error);
				return;
			}
			if (select.value === 'custom' && options.value && !window.confirm(_('Replace the custom text in this profile?')))
				return;
			replace(source);
			edited();
			name.value = input.name.replace(/\.[^.]*$/, '').slice(0, 40);
			note.textContent = _('Imported into this profile. Use Save as preset to reuse it.');
		}
		catch {
			note.textContent = _('Choose a UTF-8 text file up to 8 KiB.');
		}
	});
	options.addEventListener('input', edited);
	select.addEventListener('change', choose);
	refresh();
	function reset() {
		base = own(builtins, saved.base) ? saved.base : fallback;
		draft = saved.source;
		select.value = saved.custom && library.items.get(saved.key)?.options === draft ? saved.key : initial;
		show(select.value === 'custom');
		choose();
	}
	reset();
	return {
		node, refresh, reset,
		validate(active, disabling) {
			const error = validate();
			// A broken, previously saved profile must still be possible to turn off.
			if (error && (active(slot) || !saved.custom || options.value !== saved.source)) {
				show(true);
				if (disabling(slot)) return true;
				throw new Error(_('Profile %d · %s').format(slot, error));
			}
			return false;
		},
		write(set) {
			const custom = !own(builtins, select.value);
			set('custom' + slot, custom ? options.value : null);
			set('base' + slot, custom ? base : null);
			set('preset' + slot, library.items.has(select.value) ? select.value : null);
		}
	};
}

// A saved preset is a template. Each profile holds its own copy, including comments.
// Rebuild the in-memory library whenever LuCI renders after Save or Reset.
function attach(map) {
	const get = key => map.data.get(map.config, 'rules', key);
	const set = (key, value) => {
		if (value == null) {
			if (get(key) != null) map.data.unset(map.config, 'rules', key);
		}
		else if (get(key) !== value) map.data.set(map.config, 'rules', key, value);
	};
	const render = map.renderContents.bind(map);
	let library;
	map.renderContents = function() {
		const items = new Map();
		// Keep every raw record in order, even entries from a different version.
		// Removing a template only drops that exact record.
		const records = new Set();
		const stored = get('presets') || [];
		for (const entry of Array.isArray(stored) ? stored : [stored]) {
			const item = { raw: entry };
			records.add(item);
			try {
				const { name, options } = JSON.parse(entry);
				if (items.size < maxPresets && validName(name) && !items.has(savedKey(name)) &&
				    typeof options === 'string' && !check(options).error) {
					item.name = name;
					item.options = options;
					items.set(savedKey(name), item);
				}
			}
			catch { /* An unreadable template must never replace a profile. */ }
		}
		library = {
			items, records, editors: [], changed: false,
			refresh() {
				this.changed = true;
				this.editors.forEach(e => e.refresh());
			}
		};
		return render();
	};
	return {
		field(option, slot) {
			for (const [key, preset] of Object.entries(builtins))
				option.value(key, preset.name);
			option.value('custom', _('Custom…'));
			option.rmempty = false;
			// Give the editor the full row, like the NFQWS2_OPT field in LuCI.
			const frame = option.renderFrame.bind(option);
			option.renderFrame = (...args) => {
				const el = frame(...args);
				el.appendChild(el.querySelector('#z2p-options-' + slot));
				return el;
			};
			const widget = option.renderWidget.bind(option);
			option.renderWidget = (id, index, value) => {
				const custom = value != null && !own(builtins, value);
				const view = editor(widget(id, index, custom ? 'custom' : value), slot, {
					custom, base: get('base' + slot), key: get('preset' + slot),
					source: value === 'custom' ? String(get('custom' + slot) || '') : ''
				}, library);
				library.editors.push(view);
				return view.node;
			};
			const read = option.formvalue.bind(option);
			option.formvalue = id => {
				const value = read(id);
				return library.items.has(value) ? 'custom' : value;
			};
		},
		validate(active, disabling) {
			const invalid = library.editors.filter(e => e.validate(active, disabling));
			if (!invalid.length) return;
			if (!window.confirm(_('Discard invalid strategy edits and turn off the selected profiles? Previously saved strategies will be kept.')))
				throw new Error(_('Save cancelled. Your edits are still in the form.'));
			invalid.forEach(e => e.reset());
		},
		write() {
			library.editors.forEach(e => e.write(set));
			if (library.changed)
				set('presets', library.records.size ? Array.from(library.records, item => item.raw) : null);
		}
	};
}

return baseclass.extend({ attach, check });

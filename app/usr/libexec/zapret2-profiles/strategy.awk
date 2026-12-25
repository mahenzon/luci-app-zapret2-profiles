# Compile one HTTPS block into space-separated, non-shell arguments.
# Only this output enters procd. Comments and the original text stay in UCI.
function fail() { invalid = 1; exit 1 }
function emit(token) { args = args " " token }
function position(v) {
    return v ~ /^(-?[0-9]+|(host|endhost|sld|midsld|endsld|sniext|extlen)([-+][0-9]+)?)$/
}
function parameter(method, arg,   kv,k,v,n,j,items,ttl) {
    if (split(arg, kv, "=") > 2) return 0
    k = kv[1]; v = kv[2]
    if (seen[k] == NR) return 0
    seen[k] = NR
    if (method == "circular")
        return arg ~ /^(reqhost|reset)$/ || (k ~ /^(fails|time|retrans|nld|reset)$/ && v ~ /^[1-9][0-9]*$/ && v+0 <= 86400)
    if (k == "strategy") {
        if (!circular || v !~ /^[1-9][0-9]*$/ || v+0 > 32) return 0
        numbered[v] = 1
        if (v+0 > highest) highest = v+0
        return 1
    }
    if (k == "midhost" || k == "disorder_after")
        return method == "hostfakesplit" && (arg == "disorder_after" || position(v))
    if (k == "pos") {
        if (method == "fake" || method == "hostfakesplit") return 0
        if (method ~ /^faked/) return position(v)
        n = split(v, items, ",")
        for (j = 1; j <= n; j++) if (!position(items[j])) return 0
        return n > 0 && n <= 32
    }
    if (k ~ /^seqovl/ && method !~ /^(multi|faked)/) return 0
    if (k == "seqovl") return (v ~ /^[0-9]+$/ && v+0 <= 16384) || (method ~ /disorder/ && v !~ /^-?[0-9]+$/ && position(v))
    if (k == "repeats") return v ~ /^[1-9][0-9]*$/ && v+0 <= 32
    if (k == "ip_ttl" || k == "ip6_ttl") return v ~ /^[0-9]+$/ && v+0 <= 255
    if (k ~ /^(tcp_ack|tcp_seq|tcp_ts)$/) return v ~ /^[-+]?[0-9]+$/ && v+0 >= -2147483648 && v+0 <= 2147483647
    if (k == "ip_autottl" || k == "ip6_autottl") {
        if (v !~ /^[-+]?[0-9]+,[0-9]+-[0-9]+$/) return 0
        sub(/^[+-]/, "", v)
        split(v, ttl, /[,-]/)
        return ttl[1]+0 <= 255 && ttl[2]+0 <= ttl[3]+0 && ttl[3]+0 <= 255
    }
    if (k == "pattern" && method !~ /^faked/) return 0
    if (k ~ /^(blob|pattern|seqovl_pattern)$/) return v ~ /^(z2p[123]?_google|fake_default_tls|0x([0-9a-fA-F][0-9a-fA-F])+)$/
    if (k == "host") return method == "hostfakesplit" && v ~ /^[a-zA-Z0-9.-]+$/
    if (k == "tls_mod") return method == "fake" && v ~ /^(rnd|dupsid|rndsni|padencap)(,(rnd|dupsid|rndsni|padencap))*$/
    if (arg ~ /^nofake[1-4]$/) return method ~ /^faked/ || (method == "hostfakesplit" && arg ~ /[12]$/)
    return arg ~ /^(badsum|tcp_md5|tcp_ts_up|nodrop|optional)$/
}
{
    size += length($0) + (NR > 1)
    if (size > 8192 || /[\001-\010\013-\037\177]/) fail()
    sub(/^[ \t]+/, ""); sub(/[ \t]+$/, "")
    if (/^#/ || !length($0)) next
    sub(/[ \t]+#.*/, "")
    # Accept equivalent headers from NFQWS2_OPT. The worker supplies the real filters.
    if (/^--filter-tcp=443$/ || /^--filter-l7=tls([ \t]+<HOSTLIST>)?$/ || /^--filter-l3=ipv4$/) {
        if (args != "") fail()
        next
    }
    if (length($0) > 512 || ++count > 64) fail()
    # Numeric ranges require a separator and may omit either endpoint.
    if (/^--(in|out)-range=([ax]|[ndbsp][0-9]+[-<]|([ndbsp][0-9]+)?[-<][ndbsp][0-9]+)$/) {
        emit($0); next
    }
    if ($0 == "--payload=tls_client_hello" && !payload) {
        payload = 1; emit($0); next
    }
    if (!/^--lua-desync=/) fail()
    n = split(substr($0,14), parts, ":")
    method = parts[1]
    if (method == "circular") {
        if (payload || circular) fail()
        circular = 1
    } else {
        if (method !~ /^(fake|multisplit|multidisorder|multidisorder_legacy|fakedsplit|fakeddisorder|hostfakesplit)$/) fail()
        if (!payload) { emit("--payload=tls_client_hello"); payload = 1 }
        actions++
    }
    for (i = 2; i <= n; i++) if (!parameter(method, parts[i])) fail()
    if (method == "fake" && seen["blob"] != NR) fail()
    if (circular && method != "circular" && seen["strategy"] != NR) fail()
    gsub(/=z2p[123]?_google/, "=z2p" slot "_google")
    emit($0)
}
END {
    if (invalid || !actions) exit 1
    for (i = 1; i <= highest; i++) if (!(i in numbered)) exit 1
    print "custom" args
}

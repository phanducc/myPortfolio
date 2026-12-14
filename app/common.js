/* Tiện ích dùng chung cho /chitieu và /taisanvang (JS thuần, gắn vào window.PD) */
(function (g) {
    'use strict';

    var TZ = 'Asia/Ho_Chi_Minh';
    var nf = new Intl.NumberFormat('vi-VN');
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };

    var PD = {};

    /* ---------- Định dạng ---------- */
    PD.vnd = function (n) { return nf.format(Math.round(n)); };
    PD.signed = function (n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + nf.format(Math.round(Math.abs(n))); };
    PD.num = function (n, maxFrac) { return n.toLocaleString('vi-VN', { maximumFractionDigits: maxFrac === undefined ? 2 : maxFrac }); };
    PD.pct = function (p) { return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(1).replace('.', ',') + '%'; };
    PD.esc = function (s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    /** Thẻ <span> kèm mũi tên + dấu (không dựa vào màu đơn thuần) */
    PD.delta = function (n, suffix) {
        if (n === null || n === undefined || isNaN(n)) return '<span class="flat">—</span>';
        var cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
        var arrow = PD.icon(n > 0 ? 'arrowup' : n < 0 ? 'arrowdown' : 'flat', 'dl');
        return '<span class="' + cls + '">' + arrow + PD.signed(n) + (suffix || '') + '</span>';
    };

    PD.deltaPct = function (p) {
        var cls = p > 0 ? 'up' : p < 0 ? 'down' : 'flat';
        return '<span class="' + cls + '">' + PD.pct(p) + '</span>';
    };

    /** Nhãn tăng/giảm dạng viên thuốc: tăng = nền trắng, giảm = viền; luôn có mũi tên và dấu +/− */
    PD.pill = function (n, suffix) {
        if (n === null || n === undefined || isNaN(n)) return '<span class="pill flat">—</span>';
        var cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
        var arrow = PD.icon(n > 0 ? 'arrowup' : n < 0 ? 'arrowdown' : 'flat', 'dl');
        return '<span class="pill ' + cls + '">' + arrow + PD.signed(n) + (suffix || '') + '</span>';
    };

    /* ---------- Biểu tượng: Material Symbols (Outlined, FILL 1, Weight 700, Grade 200, Optical size 24) ----------
       Tệp SVG nằm ở /assets/icons/<tên>.svg; gắn bằng class CSS trong app.css nên không dùng style inline. */
    var ICON_FILES = {
        wallet: 'account_balance_wallet', card: 'credit_card', coins: 'savings', trend: 'trending_up', pie: 'pie_chart',
        up: 'arrow_circle_up', down: 'arrow_circle_down', gold: 'diamond', scale: 'balance', target: 'target', empty: 'inbox',
        chev: 'expand_more', add: 'add', close: 'close', logout: 'logout', login: 'login', edit: 'edit', del: 'delete',
        refresh: 'refresh', download: 'download', upload: 'upload', code: 'code', out: 'arrow_outward', mail: 'mail',
        left: 'chevron_left', right: 'chevron_right', check: 'check_circle', info: 'info',
        arrowup: 'arrow_upward', arrowdown: 'arrow_downward', flat: 'equal', to: 'arrow_forward'
    };
    /** name: khoá trong ICON_FILES; cls: lớp CSS thêm (tuỳ chọn) */
    PD.icon = function (name, cls) {
        var key = ICON_FILES[name] ? name : 'empty';
        return '<span class="ico mi mi-ic-' + key + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
    };
    /* ---------- Hiệu ứng động (tôn trọng "giảm chuyển động" của hệ điều hành) ---------- */
    PD.reduceMotion = function () { return !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches); };
    var firstAt = {};
    /** Bật lớp .fx-in (hiệu ứng vào) cho khung chứa trong khoảng 1,2 giây đầu kể từ lần vẽ đầu tiên (dữ liệu về từng đợt nên có thể vẽ vài lần liên tiếp); sau đó tắt để không lặp lại mỗi lần dữ liệu đổi */
    PD.fxFirst = function (el, key) {
        if (!el) return;
        var now = Date.now();
        if (!firstAt[key]) firstAt[key] = now;
        el.classList.toggle('fx-in', now - firstAt[key] < 1200);
    };
    var numPrev = {};
    /** Số tiền trong ô (.tile .v) chạy từ giá trị cũ (lần đầu từ 0) lên giá trị mới */
    PD.animateNums = function (root) {
        if (!root) return;
        Array.prototype.forEach.call(root.querySelectorAll('.tile .v'), function (v, i) {
            var node = v.firstChild;
            if (!node || node.nodeType !== 3) return;
            var txt = node.nodeValue.trim();
            if (!/^[\d.]+$/.test(txt)) return;
            var to = Number(txt.replace(/\./g, '')), k = (root.id || 'x') + ':' + i, from = numPrev[k] === undefined ? 0 : numPrev[k];
            numPrev[k] = to;
            if (from === to || PD.reduceMotion()) return;
            var t0 = null, dur = 750;
            node.nodeValue = PD.vnd(from);
            requestAnimationFrame(function step(ts) {
                if (t0 === null) t0 = ts;
                var p = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
                node.nodeValue = PD.vnd(from + (to - from) * e);
                if (p < 1) requestAnimationFrame(step);
            });
        });
    };
    /** Áp dụng độ rộng phần trăm từ thuộc tính data-pct qua CSSOM để tuân thủ CSP chặt */
    PD.applyWidths = function (root) {
        if (!root) return;
        Array.prototype.forEach.call(root.querySelectorAll('[data-pct]'), function (el) {
            el.style.width = el.getAttribute('data-pct') + '%';
        });
    };
    /** Gán các ô số liệu vào khung rồi chạy hiệu ứng: ô hiện lần lượt ở lần đầu, số chạy lên khi giá trị đổi */
    PD.setTiles = function (container, html, key) {
        PD.fxFirst(container, key || container.id || 'tiles');
        container.innerHTML = html;
        PD.applyWidths(container);
        PD.animateNums(container);
    };

    /** Ô số liệu: biểu tượng + nhãn, số lớn kèm ký hiệu "đ" mờ, dòng phụ.
     *  o: { label, value (html), sub, icon, cls, cur (false = không thêm "đ"), extra (html thêm bên dưới) } */
    PD.tile = function (o) {
        return '<div class="tile' + (o.cls ? ' ' + o.cls : '') + '">' +
            '<div class="lb">' + (o.icon ? '<span class="ic">' + PD.icon(o.icon) + '</span>' : '') + '<span>' + o.label + '</span></div>' +
            '<div class="v">' + o.value + (o.cur === false ? '' : '<span class="cur">đ</span>') + '</div>' +
            (o.sub ? '<div class="u">' + o.sub + '</div>' : '') + (o.extra || '') + '</div>';
    };
    /** Trạng thái trống: biểu tượng + chữ + tuỳ chọn dòng phụ và nút thao tác */
    PD.emptyHtml = function (text, opt) {
        var o = opt || {};
        return '<div class="empty"><span class="ic">' + PD.icon('empty') + '</span><span>' + PD.esc(text) + '</span>' +
            (o.sub ? '<span class="empty-sub">' + PD.esc(o.sub) + '</span>' : '') +
            (o.ctaLabel ? '<button type="button" class="btn primary small" data-empty-cta="' + PD.esc(o.ctaAction || 'add') + '">' + PD.esc(o.ctaLabel) + '</button>' : '') +
            '</div>';
    };
    PD.skeletonTiles = function (count, wideLast) {
        var h = '';
        for (var i = 0; i < count; i++) h += '<div class="sk-card" aria-hidden="true"></div>';
        if (wideLast) h += '<div class="sk-card wide" aria-hidden="true"></div>';
        return h;
    };
    PD.skeletonRows = function (cols, rows) {
        var row = '<tr class="sk-tr" aria-hidden="true">';
        for (var c = 0; c < cols; c++) row += '<td><div class="sk-cell sk-line"></div></td>';
        row += '</tr>';
        var h = '';
        for (var r = 0; r < (rows || 4); r++) h += row;
        return h;
    };
    PD.skeletonCards = function (count) {
        var h = '';
        for (var i = 0; i < (count || 3); i++) h += '<div class="sk-row" aria-hidden="true"></div>';
        return h;
    };
    PD.dow = function (date) { return ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(PD.dayMs(date)).getUTCDay()]; };

    /* ---------- Ngày (chuỗi "YYYY-MM-DD", theo giờ Việt Nam) ---------- */
    PD.today = function () {
        var p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
        var get = function (t) { return p.filter(function (x) { return x.type === t; })[0].value; };
        return get('year') + '-' + get('month') + '-' + get('day');
    };
    PD.dayMs = function (s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
    PD.msToDay = function (ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
    PD.addDays = function (s, n) { return PD.msToDay(PD.dayMs(s) + n * 86400000); };
    PD.fmtDay = function (s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };
    PD.fmtDM = function (ms) { var d = new Date(ms); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1); };
    PD.isDay = function (s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && PD.msToDay(PD.dayMs(s)) === s; };
    /** Thời điểm thật (ms) -> "dd/MM[/yyyy] [HH:mm]" theo giờ VN */
    PD.fmtStamp = function (t, withTime) {
        var o = { timeZone: TZ, day: '2-digit', month: '2-digit' };
        if (withTime) { o.year = 'numeric'; o.hour = '2-digit'; o.minute = '2-digit'; o.hour12 = false; }
        return new Intl.DateTimeFormat('vi-VN', o).format(new Date(t));
    };

    /* ---------- Ô nhập tiền: tự thêm dấu chấm ngăn cách hàng nghìn ---------- */
    PD.parseMoney = function (s) {
        var d = String(s || '').replace(/\D/g, '');
        return d === '' ? NaN : Number(d);
    };
    PD.moneyInput = function (input, onChange) {
        input.setAttribute('inputmode', 'numeric');
        input.setAttribute('autocomplete', 'off');
        input.addEventListener('input', function () {
            var d = input.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
            input.value = d === '' ? '' : nf.format(Number(d));
            if (onChange) onChange();
        });
    };
    /** "0,5" hoặc "0.5" -> 0.5; sai định dạng -> NaN */
    PD.parseDecimal = function (s) {
        var t = String(s || '').trim().replace(',', '.');
        if (!/^\d*\.?\d+$/.test(t)) return NaN;
        return Number(t);
    };

    /* ---------- Lưu trữ (localStorage của trình duyệt) ---------- */
    PD.load = function (key) {
        try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
        catch (e) { return []; }
    };
    PD.save = function (key, arr) {
        try { localStorage.setItem(key, JSON.stringify(arr)); return true; }
        catch (e) { return false; }
    };

    /** Nút Xuất / Nhập file JSON để sao lưu hoặc chuyển dữ liệu.
     *  opt: { filename, validate(item), getAll(): mảng, replaceAll(mảng): Promise } */
    PD.backup = function (root, opt) {
        root.innerHTML =
            '<div class="toolbar"><button type="button" class="btn secondary small" data-a="export">' + PD.icon('download') + 'Xuất file sao lưu</button>' +
            '<button type="button" class="btn secondary small" data-a="import">' + PD.icon('upload') + 'Nhập từ file</button>' +
            '<input type="file" accept="application/json,.json" hidden></div><p class="form-msg" aria-live="polite"></p>';
        var msg = root.querySelector('.form-msg');
        var file = root.querySelector('input[type=file]');
        var say = function (t, err) { msg.textContent = t; msg.className = 'form-msg' + (err ? ' err' : ''); };
        root.querySelector('[data-a=export]').addEventListener('click', function () {
            var blob = new Blob([JSON.stringify(opt.getAll(), null, 2)], { type: 'application/json' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = opt.filename;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
            var okTxt = 'Đã xuất file ' + opt.filename;
            say(okTxt);
            PD.toast(okTxt, 'ok');
        });
        root.querySelector('[data-a=import]').addEventListener('click', function () { file.click(); });
        file.addEventListener('change', function () {
            var f = file.files[0];
            if (!f) return;
            var r = new FileReader();
            r.onload = function () {
                var data;
                try {
                    data = JSON.parse(r.result);
                    if (!Array.isArray(data) || !data.every(opt.validate)) throw new Error('bad');
                } catch (e) { file.value = ''; say('File không hợp lệ.', true); PD.toast('File sao lưu không hợp lệ.', 'err'); return; }
                if (!confirm('Thay toàn bộ dữ liệu trên tài khoản bằng ' + data.length + ' dòng trong file?')) { file.value = ''; return; }
                say('Đang nhập…');
                opt.replaceAll(data).then(function () {
                    var okTxt = 'Đã nhập ' + data.length + ' dòng.';
                    say(okTxt);
                    PD.toast(okTxt, 'ok');
                }).catch(function (e) {
                    var errTxt = 'Nhập thất bại: ' + e.message;
                    say(errTxt, true);
                    PD.toast(errTxt, 'err');
                });
                file.value = '';
            };
            r.readAsText(f);
        });
    };

    /** Dữ liệu cũ lưu trong trình duyệt (trước khi có tài khoản): cho phép tải lên tài khoản.
     *  opt: { key, validate, col, toItem(row) -> {id,data}, exists(id) } */
    PD.legacy = function (root, opt) {
        var old = PD.load(opt.key).filter(opt.validate);
        if (!old.length) { root.hidden = true; root.innerHTML = ''; return; }
        root.hidden = false;
        root.innerHTML =
            '<h2 class="panel-title">Có dữ liệu cũ trong trình duyệt này</h2>' +
            '<p class="panel-sub">Tìm thấy ' + old.length + ' dòng lưu trên máy này từ trước khi có tài khoản. Tải lên để dùng trên mọi thiết bị' +
            (opt.exists ? ' (ngày đã có trên tài khoản sẽ được giữ nguyên, không bị ghi đè)' : '') + '.</p>' +
            '<div class="toolbar"><button type="button" class="btn primary small" data-a="up">Tải lên tài khoản</button>' +
            '<button type="button" class="btn secondary small" data-a="drop">Bỏ bản cũ</button></div>' +
            '<p class="form-msg" aria-live="polite"></p>';
        var msg = root.querySelector('.form-msg');
        var finish = function () {
            try { localStorage.setItem(opt.key + '.migrated', JSON.stringify(old)); localStorage.removeItem(opt.key); } catch (e) { /* bỏ qua */ }
            root.hidden = true;
        };
        root.querySelector('[data-a=up]').addEventListener('click', function () {
            var items = old.map(opt.toItem).filter(function (it) { return !(opt.exists && opt.exists(it.id)); });
            msg.className = 'form-msg'; msg.textContent = 'Đang tải lên…';
            PDCloud.putMany(opt.col, items).then(function () { finish(); PD.toast('Đã tải dữ liệu cũ lên tài khoản.', 'ok'); }).catch(function (e) {
                msg.className = 'form-msg err'; msg.textContent = 'Tải lên thất bại: ' + e.message;
            });
        });
        root.querySelector('[data-a=drop]').addEventListener('click', function () {
            if (confirm('Bỏ dữ liệu cũ trên máy này? (Bản sao vẫn được giữ lại trong bộ nhớ trình duyệt dưới khoá ' + opt.key + '.migrated)')) finish();
        });
    };

    /** Tải lười Chart.js chỉ khi trang thật sự cần vẽ biểu đồ */
    var chartPromise = null;
    PD.loadChart = function () {
        if (g.Chart) return Promise.resolve(g.Chart);
        if (chartPromise) return chartPromise;
        chartPromise = new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = '/app/vendor/chart.umd.js';
            s.async = true;
            s.onload = function () { resolve(g.Chart); };
            s.onerror = function (e) { chartPromise = null; reject(e); };
            document.body.appendChild(s);
        });
        return chartPromise;
    };

    function safeAvatarUrl(url) {
        if (typeof url !== 'string' || !url) return '';
        try {
            var u = new URL(url.trim());
            if (u.protocol !== 'https:') return '';
            var host = u.hostname.toLowerCase();
            var suffix = '.googleusercontent.com';
            if (host === 'googleusercontent.com' || (host.length > suffix.length && host.slice(-suffix.length) === suffix)) {
                return u.href;
            }
        } catch (e) { /* URL không hợp lệ */ }
        return '';
    }

    function fillAvatar(container, photoUrl, initial) {
        if (!container) return;
        container.textContent = '';
        var fb = document.createElement('span');
        fb.className = 'avatar-fb';
        fb.setAttribute('aria-hidden', 'true');
        fb.textContent = initial;
        container.appendChild(fb);
        if (photoUrl) {
            var img = document.createElement('img');
            img.className = 'avatar-img';
            img.alt = '';
            img.width = 44;
            img.height = 44;
            img.decoding = 'async';
            img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', function () { img.remove(); });
            img.src = photoUrl;
            container.appendChild(img);
        }
    }

    /** Cổng đăng nhập: chưa đăng nhập thì chỉ hiện khung đăng nhập.
     *  onIn(user) chạy khi đã đăng nhập (và khi đổi tài khoản), onOut() khi đăng xuất. */
    PD.auth = function (onIn, onOut) {
        var content = document.getElementById('content');
        var login = document.getElementById('login');
        var sk = document.getElementById('auth-skeleton');
        var bar = document.getElementById('auth-bar');
        var msg = login.querySelector('.form-msg');
        var btn = login.querySelector('button');
        var hideSk = function () { if (sk) sk.hidden = true; };
        var say = function (t) { msg.textContent = t || ''; msg.className = 'form-msg' + (t ? ' err' : ''); };
        PD.authFail = function (t) { hideSk(); content.hidden = true; login.hidden = false; say(t); };

        if (!g.PDCloud) {
            hideSk();
            content.hidden = true; login.hidden = false;
            btn.disabled = true;
            say('Không tải được Firebase (kiểm tra kết nối mạng rồi tải lại trang).');
            return;
        }
        btn.addEventListener('click', function () {
            say(''); btn.disabled = true;
            PDCloud.signIn().catch(function (e) {
                if (e && e.code === 'auth/popup-blocked') say('Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.');
                else if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) say('');
                else say('Đăng nhập thất bại: ' + (e && e.message || e));
            }).then(function () { btn.disabled = false; });
        });
        PDCloud.onUser(function (user) {
            hideSk();
            document.body.classList.toggle('authed', !!user);        // hiện thanh tab đáy chỉ khi đã đăng nhập
            if (user) {
                login.hidden = true; content.hidden = false;
                var mail = user.email || 'Đã đăng nhập';
                var name = (user.displayName || '').trim();
                var initial = (name || mail).charAt(0).toUpperCase();
                var photoUrl = safeAvatarUrl(user.photoURL);
                bar.classList.remove('open');
                bar.textContent = '';

                var av = document.createElement('button');
                av.type = 'button';
                av.className = 'avatar';
                av.setAttribute('aria-label', 'Tài khoản');
                av.setAttribute('aria-haspopup', 'true');
                av.setAttribute('aria-expanded', 'false');
                fillAvatar(av, photoUrl, initial);

                var menu = document.createElement('div');
                menu.className = 'auth-menu';
                var uBox = document.createElement('div');
                uBox.className = 'auth-user';
                var uPhoto = document.createElement('span');
                uPhoto.className = 'auth-photo';
                uPhoto.setAttribute('aria-hidden', 'true');
                fillAvatar(uPhoto, photoUrl, initial);
                var who = document.createElement('span');
                who.className = 'who';
                who.title = mail;
                who.textContent = mail;
                uBox.appendChild(uPhoto);
                uBox.appendChild(who);

                var outBtn = document.createElement('button');
                outBtn.type = 'button';
                outBtn.className = 'btn secondary small';
                outBtn.setAttribute('data-a', 'out');
                outBtn.innerHTML = PD.icon('logout') + 'Đăng xuất';

                menu.appendChild(uBox);
                menu.appendChild(outBtn);
                bar.appendChild(av);
                bar.appendChild(menu);

                outBtn.addEventListener('click', function () { PDCloud.signOut(); });
                av.addEventListener('click', function (e) {
                    e.stopPropagation();
                    var o = bar.classList.toggle('open');
                    av.setAttribute('aria-expanded', String(o));
                });
                onIn(user);
            } else {
                content.hidden = true; login.hidden = false; bar.innerHTML = '';
                onOut();
            }
        });
    };

    /* ---------- Biểu đồ đường (Chart.js) ---------- */
    PD.cssVar = function (name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); };

    /**
     * opt.datasets : [{ label, color, data:[{x,y,...}], stepped }]   (x = ms, y = đồng)
     * opt.xMin/xMax/xStep, opt.xFmt(ms) cho nhãn trục
     * opt.tipTitle(x), opt.tipFooter(items) tuỳ chọn
     * opt.points : true = hiện chấm cho mọi điểm (dữ liệu thưa)
     */
    PD.lineChart = function (canvas, opt) {
        var ink2 = PD.cssVar('--ink-2'), grid = PD.cssVar('--grid'), surface = PD.cssVar('--surface');
        var crosshair = {
            id: 'pdCrosshair',
            afterDatasetsDraw: function (c) {
                var a = c.tooltip && c.tooltip.getActiveElements();
                if (!a || !a.length) return;
                var x = a[0].element.x, ctx = c.ctx;
                ctx.save();
                ctx.strokeStyle = ink2; ctx.globalAlpha = 0.4; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x, c.chartArea.top); ctx.lineTo(x, c.chartArea.bottom); ctx.stroke();
                ctx.restore();
            }
        };
        var datasets = opt.datasets.map(function (d) {
            return {
                label: d.label, data: d.data,
                borderColor: d.color,
                backgroundColor: d.area ? function (ctx) {
                    var a = ctx.chart.chartArea; if (!a) return 'rgba(255,255,255,0)';
                    var gr = ctx.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom);
                    gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
                    return gr;
                } : d.color,
                fill: d.area ? 'start' : false,
                borderWidth: 2.5, borderDash: d.dash || [], tension: 0, stepped: d.stepped || false,
                pointRadius: d.pointRadius !== undefined ? d.pointRadius : (opt.points ? 4 : 0), pointHoverRadius: 6,
                pointBackgroundColor: d.color, pointBorderColor: surface, pointBorderWidth: 2,
                pointHoverBorderColor: surface, pointHoverBorderWidth: 2,
                spanGaps: true
            };
        });
        var xTicks = { color: ink2, maxRotation: 0, maxTicksLimit: 8, callback: function (v) { return opt.xFmt(v); } };
        if (opt.xStep) xTicks.stepSize = opt.xStep;
        return new g.Chart(canvas, {
            type: 'line',
            data: { datasets: datasets },
            plugins: [crosshair],
            options: {
                responsive: true, maintainAspectRatio: false, animation: PD.reduceMotion() ? false : { duration: 700, easing: 'easeOutCubic' },
                interaction: { mode: 'index', intersect: false },
                layout: { padding: { right: 12, top: 6 } },
                scales: {
                    x: { type: 'linear', min: opt.xMin, max: opt.xMax, grid: { display: false }, border: { color: grid }, ticks: xTicks },
                    y: {
                        grid: { color: grid }, border: { display: false },
                        ticks: { color: ink2, maxTicksLimit: 6, callback: function (v) { return PD.num(v / 1e6, 2); } },
                        title: { display: true, text: 'triệu đồng', color: ink2, font: { size: 11 } }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#12111a', titleColor: PD.cssVar('--ink'), bodyColor: ink2, footerColor: ink2,
                        borderColor: 'rgba(252,203,224,.35)', borderWidth: 1, padding: 10, boxPadding: 4, usePointStyle: true,
                        callbacks: {
                            title: function (items) { return opt.tipTitle(items[0].parsed.x); },
                            label: function (it) { return ' ' + it.dataset.label + ': ' + PD.vnd(it.parsed.y) + ' đ'; },
                            footer: opt.tipFooter ? function (items) { return opt.tipFooter(items); } : undefined
                        }
                    }
                }
            }
        });
    };

    /** Tháng: "2026-11" -> "Tháng 11/2026"; số ngày của tháng */
    PD.monthLabel = function (ym) { var p = ym.split('-'); return 'Tháng ' + (+p[1]) + '/' + p[0]; };
    PD.daysInMonth = function (y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

    /** Màu nền sọc chéo cho cột "chi" (phân biệt với "thu" không chỉ bằng độ sáng) */
    PD.hatch = function (color) {
        var c = document.createElement('canvas'); c.width = c.height = 8;
        var x = c.getContext('2d');
        x.strokeStyle = color; x.lineWidth = 2;
        x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
        return x.createPattern(c, 'repeat');
    };

    /**
     * Biểu đồ cột nhóm. opt.labels: nhãn trục x; opt.datasets: [{ label, color, hatch, data:[số đồng] }]
     * opt.tipTitle(i): tiêu đề tooltip theo chỉ số cột
     */
    PD.barChart = function (canvas, opt) {
        var ink2 = PD.cssVar('--ink-2'), grid = PD.cssVar('--grid');
        return new g.Chart(canvas, {
            type: 'bar',
            data: {
                labels: opt.labels,
                datasets: opt.datasets.map(function (d) {
                    return {
                        label: d.label, data: d.data,
                        backgroundColor: d.hatch ? PD.hatch(d.color) : d.color,
                        borderColor: d.color, borderWidth: 1, borderRadius: 3, maxBarThickness: 22
                    };
                })
            },
            options: {
                responsive: true, maintainAspectRatio: false, animation: PD.reduceMotion() ? false : { duration: 700, easing: 'easeOutCubic' },
                interaction: { mode: 'index', intersect: false },
                layout: { padding: { right: 8, top: 6 } },
                scales: {
                    x: { grid: { display: false }, border: { color: grid }, ticks: { color: ink2, maxRotation: 0, autoSkip: true, maxTicksLimit: 16 } },
                    y: {
                        beginAtZero: true, grid: { color: grid }, border: { display: false },
                        ticks: { color: ink2, maxTicksLimit: 6, callback: function (v) { return PD.num(v / 1e6, 2); } },
                        title: { display: true, text: 'triệu đồng', color: ink2, font: { size: 11 } }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#12111a', titleColor: PD.cssVar('--ink'), bodyColor: ink2,
                        borderColor: 'rgba(252,203,224,.35)', borderWidth: 1, padding: 10, boxPadding: 4,
                        callbacks: {
                            title: function (items) { return opt.tipTitle ? opt.tipTitle(items[0].dataIndex) : items[0].label; },
                            label: function (it) { return ' ' + it.dataset.label + ': ' + PD.vnd(it.parsed.y) + ' đ'; }
                        }
                    }
                }
            }
        });
    };

    /** Thanh điều hướng chung */
    PD.isMobile = function () { return g.matchMedia && g.matchMedia('(max-width: 720px)').matches; };

    PD.header = function (active) {
        var el = document.getElementById('app-header');
        if (!el) return;
        var pages = { chitieu: ['/chitieu/', 'Chi tiêu', 'wallet'], taisanvang: ['/taisanvang/', 'Tài sản vàng', 'gold'] };
        var tab = function (key) {
            var p = pages[key];
            return '<a href="' + p[0] + '"' + (active === key ? ' class="active" aria-current="page"' : '') + '>' + PD.icon(p[2]) + '<span>' + p[1] + '</span></a>';
        };
        var btab = function (key) {
            var p = pages[key];
            return '<a class="bn-tab' + (active === key ? ' active' : '') + '" href="' + p[0] + '"' + (active === key ? ' aria-current="page"' : '') + '>' + PD.icon(p[2]) + '<span>' + p[1] + '</span></a>';
        };
        el.className = 'app-header';
        el.innerHTML = '<div class="inner"><a class="brand" href="/" aria-label="PHAN ĐỨC. — Trang chủ"><img src="/assets/logo-80.webp" alt="" width="90" height="81"><span class="brand-name">PHAN ĐỨC.</span></a>' +
            '<span class="page-name">' + pages[active][1] + '</span>' +
            '<nav class="app-tabs" aria-label="Ứng dụng">' + tab('chitieu') + tab('taisanvang') + '</nav>' +
            '<div id="auth-bar" class="auth-bar"></div></div>';
        // Thanh tab đáy cho điện thoại; nút "+" báo cho trang mở khung nhập
        var nav = document.createElement('nav');
        nav.className = 'bottom-nav'; nav.setAttribute('aria-label', 'Điều hướng');
        nav.innerHTML = btab('chitieu') + '<button type="button" class="nav-add" aria-label="Thêm số liệu">' + PD.icon('add') + '</button>' + btab('taisanvang');
        document.body.appendChild(nav);
        nav.querySelector('.nav-add').addEventListener('click', function () { document.dispatchEvent(new CustomEvent('pd:add')); });
        // Bấm ra ngoài hoặc nhấn Escape thì đóng menu tài khoản
        function closeAuthMenu(restoreFocus) {
            var bar = document.getElementById('auth-bar');
            if (!bar || !bar.classList.contains('open')) return;
            var inside = bar.contains(document.activeElement);
            bar.classList.remove('open');
            var av = bar.querySelector('.avatar');
            if (av) {
                av.setAttribute('aria-expanded', 'false');
                if (restoreFocus && inside) av.focus({ preventScroll: true });
            }
        }
        document.addEventListener('click', function (e) {
            var bar = document.getElementById('auth-bar');
            if (bar && bar.classList.contains('open') && !bar.contains(e.target)) closeAuthMenu(false);
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeAuthMenu(true);
        });
    };

    /** Đặt độ rộng tối thiểu cho biểu đồ (px). Màn hình hẹp thì khung biểu đồ trượt ngang được và mở sẵn ở phía dữ liệu mới nhất (bên phải). */
    PD.chartWidth = function (box, px) {
        if (!px) { box.style.removeProperty('--cw'); return; }
        box.style.setProperty('--cw', px + 'px');
        var sc = box.parentNode;
        if (sc && sc.classList && sc.classList.contains('chart-scroll')) {
            var go = function () { sc.scrollLeft = sc.scrollWidth; };
            requestAnimationFrame(function () { go(); setTimeout(go, 150); });
        }
    };

    /** Thông báo ngắn ở đáy màn hình (hỗ trợ cả máy tính và điện thoại, type: ok | err | info) */
    var toastTimer = null;
    PD.toast = function (text, type) {
        var tone = type === 'err' || type === 'info' ? type : 'ok';
        var ico = tone === 'err' ? 'close' : (tone === 'info' ? 'info' : 'check');
        var t = document.getElementById('pd-toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'pd-toast';
            t.className = 'toast';
            t.setAttribute('role', 'status');
            t.setAttribute('aria-live', 'polite');
            document.body.appendChild(t);
        }
        t.innerHTML = PD.icon(ico) + '<span>' + PD.esc(text) + '</span>';
        t.className = 'toast show ' + tone;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
    };

    /** Biến một khung nhập thành khung trượt từ dưới lên trên điện thoại (máy tính: giữ nguyên, open() chỉ cuộn tới khung). */
    var sheetCount = 0;
    PD.sheet = function (sec, focusSel) {
        sec.classList.add('sheet');
        var bg = document.createElement('div'); bg.className = 'sheet-bg'; document.body.appendChild(bg);
        var x = document.createElement('button'); x.type = 'button'; x.className = 'sheet-close'; x.setAttribute('aria-label', 'Đóng'); x.innerHTML = PD.icon('close');
        sec.insertBefore(x, sec.firstChild);
        var isOpen = function () { return sec.classList.contains('open'); };
        var lastFocus = null;
        // Khi mở (điện thoại) khung là hộp thoại: có vai trò, tên, giữ Tab bên trong và trả focus về nút đã mở
        var heading = sec.querySelector('h2');
        if (heading && !heading.id) heading.id = 'sheet-title-' + (++sheetCount);
        function focusables() {
            return Array.prototype.filter.call(sec.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'), function (e) {
                return e.offsetWidth > 0 || e.offsetHeight > 0;
            });
        }
        function open() {
            if (!PD.isMobile()) { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
            lastFocus = document.activeElement;
            sec.setAttribute('role', 'dialog'); sec.setAttribute('aria-modal', 'true');
            if (heading) sec.setAttribute('aria-labelledby', heading.id);
            sec.classList.add('open'); bg.classList.add('open'); document.body.classList.add('no-scroll');
            var f = focusSel && sec.querySelector(focusSel);
            if (f) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }, 320);
        }
        function close(skipFocus) {
            sec.classList.remove('open'); bg.classList.remove('open'); document.body.classList.remove('no-scroll');
            sec.removeAttribute('role'); sec.removeAttribute('aria-modal'); sec.removeAttribute('aria-labelledby');
            if (skipFocus !== true && lastFocus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* bỏ qua */ } }
            lastFocus = null;
        }
        bg.addEventListener('click', function () { close(); }); x.addEventListener('click', function () { close(); });
        document.addEventListener('keydown', function (e) {
            if (!isOpen()) return;
            if (e.key === 'Escape') { close(); return; }
            if (e.key !== 'Tab') return;
            var f = focusables(); if (!f.length) return;
            var first = f[0], last = f[f.length - 1], a = document.activeElement;
            if (e.shiftKey && (a === first || !sec.contains(a))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (a === last || !sec.contains(a))) { e.preventDefault(); first.focus(); }
        });
        g.addEventListener('resize', function () { if (isOpen() && !PD.isMobile()) close(true); });
        return { open: open, close: close, isOpen: isOpen };
    };

    /* Vùng cuộn ngang của biểu đồ chỉ nhận Tab khi thật sự cuộn được (bàn phím cần focus để cuộn; khi không cuộn được thì không thêm điểm Tab thừa) */
    function syncScrollFocus(sc) {
        if (sc.scrollWidth > sc.clientWidth + 1) sc.setAttribute('tabindex', '0'); else sc.removeAttribute('tabindex');
    }
    function watchChartScrollers() {
        var list = document.querySelectorAll('.chart-scroll');
        if (!list.length) return;
        var ro = g.ResizeObserver ? new g.ResizeObserver(function (entries) {
            entries.forEach(function (en) { var sc = en.target.closest('.chart-scroll'); if (sc) syncScrollFocus(sc); });
        }) : null;
        Array.prototype.forEach.call(list, function (sc) {
            syncScrollFocus(sc);
            if (ro) { ro.observe(sc); if (sc.firstElementChild) ro.observe(sc.firstElementChild); }
        });
        g.addEventListener('resize', function () { Array.prototype.forEach.call(list, syncScrollFocus); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchChartScrollers); else watchChartScrollers();

    g.PD = PD;
})(window);

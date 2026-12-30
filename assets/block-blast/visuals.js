/* Material rendering is deliberately separate from board state and scoring. */
(function (root) {
    'use strict';
    const catalog = [
        ['classic', 'Классика', 'Classic', '经典', 'classic', '#a7c9ff', '#26334b'],
        ['jelly', 'Желе', 'Jelly', '果冻', 'squish', '#a8e9dd', '#203c3b'],
        ['gem', 'Кристалл', 'Crystal', '宝石', 'shatter', '#becbff', '#262d48'],
        ['melon', 'Арбуз', 'Melon', '西瓜', 'juice', '#ff525b', '#4a252e'],
        ['gold', 'Золото', 'Gold', '黄金', 'gilt', '#ffbf21', '#50361f'],
        ['wafer', 'Глазурь', 'Frosting', '糖霜', 'bake', '#ffbddc', '#493142'],
        ['brick', 'Кирпич', 'Brick', '砖墙', 'rubble', '#f46b45', '#512f2d'],
        ['pixel', 'Пиксель', 'Pixel', '像素', 'retro', '#76e4ff', '#282250'],
        ['heart', 'Сердца', 'Hearts', '爱心', 'hearts', '#ff8aaf', '#472439'],
        ['jade', 'Нефрит', 'Jade', '翡翠', 'shatter', '#7fe3c4', '#193c36'],
        ['biscuit', 'Печенье', 'Cookies', '饼干', 'bake', '#fcc66d', '#4b3329'],
        ['denim', 'Джинс', 'Denim', '牛仔布', 'soft', '#89baff', '#1e3348'],
        ['citrus', 'Цитрус', 'Citrus', '柑橘', 'juice', '#eeea50', '#384121'],
        ['lava', 'Лава', 'Lava', '熔岩', 'rubble', '#ff681e', '#411f29'],
        ['chip', 'Микрочип', 'Microchip', '芯片', 'retro', '#69ffe6', '#172e43'],
        ['wool', 'Шерсть', 'Wool', '毛线', 'soft', '#efb6d1', '#342a3e'],
        ['paint', 'Краски', 'Paint', '颜料', 'paint', '#f2b5a0', '#41302d'],
        ['cheese', 'Сыр', 'Cheese', '芝士', 'crumb', '#ffda80', '#403522'],
        ['honey', 'Мёд', 'Honey', '蜂蜜', 'honey', '#edbb65', '#3d3121'],
        ['porcelain', 'Фарфор', 'Porcelain', '青花瓷', 'porcelain', '#a8c8ff', '#25374c'],
        ['wood', 'Дерево', 'Wood', '木纹', 'wood', '#dfb58b', '#392e27'],
        ['candy', 'Леденец', 'Candy', '糖果', 'candy', '#f2b5db', '#3e2a3b'],
        ['ice', 'Лёд', 'Ice', '冰块', 'ice', '#afe8fa', '#233b46'],
        ['neon', 'Неон', 'Neon', '霓虹', 'voltage', '#6ff7ff', '#122945'],
        ['bubble', 'Пузыри', 'Bubbles', '气泡', 'foam', '#83eeff', '#183451'],
        ['sakura', 'Сакура', 'Sakura', '樱花', 'petals', '#ffa4c3', '#452435'],
        ['cosmos', 'Космос', 'Cosmos', '星空', 'comet', '#bbb0ff', '#251d51'],
    ].map(([id, ru, en, zh, effect, accent, surface]) => ({ id, name: { ru, en, zh }, effect, accent, surface }));
    const formatNumber = value => {
        const n = Number(value);
        return (Number.isFinite(n) ? Math.trunc(n) : 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
    };
    const uniqueCells = (rows, cols) => {
        const keys = new Set();
        rows.forEach(r => { for (let c = 0; c < 8; c++) keys.add(r * 8 + c); });
        cols.forEach(c => { for (let r = 0; r < 8; r++) keys.add(r * 8 + c); });
        return Array.from(keys, key => ({ r: Math.floor(key / 8), c: key % 8 }));
    };
    const particleBudget = (count, calm, lowPower) => calm ? 0 : Math.min(lowPower ? 192 : 360, count * 12);
    const materialGlow = {
        cheese: '#f8bd44', honey: '#f5a409', porcelain: '#a8c8ff', wood: '#c28d61', ice: '#8bd5ed',
        gold: '#ffbf21', melon: '#ff525b', brick: '#f46b45', jade: '#7fe3c4', biscuit: '#fcc66d', lava: '#ff681e',
    };
    const previewGlowHex = (themeId, pieceHex) => materialGlow[themeId] || pieceHex;
    // One cancellable counter; a newer score can never be overwritten by an older frame.
    function createCounter(schedule, cancel, now) {
        let frame = 0;
        return {
            stop() { cancel(frame); frame = 0; },
            run(from, to, update, immediate) {
                this.stop();
                if (immediate || from === to) { update(to); return; }
                const start = now();
                let last = from;
                const tick = time => {
                    const t = Math.max(0, Math.min(1, (time - start) / 420));
                    const next = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
                    if (next !== last) { last = next; update(next); }
                    frame = next !== to && t < 1 ? schedule(tick) : 0;
                };
                frame = schedule(tick);
            },
        };
    }
    const api = { catalog, formatNumber, uniqueCells, particleBudget, createCounter, previewGlowHex };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (!root.document) return;
    root.BBVisuals = api;
    const doc = root.document;
    const textureBase = new URL('./themes/', doc.currentScript?.src || new URL('assets/block-blast/visuals.js', doc.baseURI)).href;
    // Bumped with the textures, so a cached WebView never mixes an old texture with new palettes.
    const textureQuery = '?v=2026123102';
    const media = root.matchMedia('(prefers-reduced-motion: reduce)');
    const read = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; } };
    const write = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
    let theme = catalog.find(t => t.id === read('bb_material', 'jelly')) || catalog[1];
    let calm = read('bb_motion', 'full') === 'calm';
    let shake = read('bb_shake', 'on') !== 'off', shakeAnimation;
    const storedVolume = Number(read('bb_volume', '100'));
    let volume = Number.isFinite(storedVolume) ? Math.max(0, Math.min(100, storedVolume)) : 100;
    const lowPower = Number(navigator.hardwareConcurrency || 8) <= 4 || Number(navigator.deviceMemory || 8) <= 2;
    const active = new Map();
    let layer, feedback, feedbackTimer, picker, scorePulse;
    const renderer = root.BBMaterialMotion.create({ document: doc, textureBase, textureQuery, lowPower });
    const counter = createCounter(requestAnimationFrame, cancelAnimationFrame, () => performance.now());
    const lang = () => doc.documentElement.lang || 'ru';
    const text = (ru, en, zh) => ({ ru, en, zh })[lang()] || root.SparkLocalePacks?.[lang()]?.extras?.[ru] || ru;
    api.reduced = () => calm || media.matches || doc.body.classList.contains('lite-mode');
    api.count = (from, to, update) => counter.run(from, to, update, api.reduced() || doc.hidden);
    api.stopCounter = () => counter.stop();
    api.theme = () => theme;
    api.impactTime = () => root.BBMaterialMotion.impactTime(theme.effect);
    api.volume = () => volume;
    api.setVolume = value => {
        const wasMuted = !volume;
        volume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
        root.BBSound?.setVolume(volume);
        if (!volume) root.bbSleepAudio?.();
        if (volume && wasMuted) root.bbInitSounds?.();
        write('bb_volume', String(volume));
    };
    api.previewGlow = pieceHex => previewGlowHex(theme.id, pieceHex);
    function motion(el, frames, options) {
        const animation = el.animate(frames, options);
        active.set(animation, el);
        const finish = () => { active.delete(animation); el.remove(); };
        animation.onfinish = finish;
        animation.oncancel = finish;
        return animation;
    }
    function fxLayer() {
        const grid = doc.getElementById('bbGrid');
        if (!layer || !layer.isConnected) {
            layer = doc.createElement('div');
            layer.className = 'bb-material-fx';
            layer.setAttribute('aria-hidden', 'true');
            grid.appendChild(layer);
        }
        return layer;
    }
    api.cleanup = () => {
        counter.stop();
        root.BBSound?.stop();
        scorePulse?.cancel(); scorePulse = null;
        shakeAnimation?.cancel(); shakeAnimation = null;
        for (const [animation, el] of active) { animation.cancel(); el.remove(); }
        active.clear();
        renderer.cleanup();
        if (layer) layer.remove();
        if (feedback) feedback.remove();
        clearTimeout(feedbackTimer);
        clearLabels();
        picker?.close(true);
    };
    api.occlude = cells => renderer.occlude(cells);
    api.inspectFrame = elapsed => renderer.inspectFrame(elapsed);
    // The preview shine travels diagonally along the line instead of blinking all at once.
    api.gradient = colorClass => root.BBMaterialMotion.gradient(theme.id, Number(String(colorClass).match(/^bb-c-([1-7])$/)?.[1] || 5) - 1);
    api.preparePreClear = (cell, r, c) => {
        cell.style.setProperty('--bb-sweep-delay', (r + c) * 45 + 'ms');
        if (theme.id !== 'ice') return;
        const seed = (r * 53 + c * 97 + 17);
        cell.style.setProperty('--ice-phase', -(seed % 211) + 'ms');
        cell.style.setProperty('--ice-speed', (145 + seed % 83) + 'ms');
        cell.style.setProperty('--ice-x', ((seed % 2 ? 1 : -1) * (.5 + seed % 5 * .13)) + 'px');
        cell.style.setProperty('--ice-y', ((seed % 3 ? -1 : 1) * (.5 + seed % 7 * .08)) + 'px');
        cell.style.setProperty('--ice-angle', ((seed % 2 ? -1 : 1) * (.7 + seed % 4 * .25)) + 'deg');
    };
    function clearFeedback(grid, color, lines) {
        const hex = previewGlowHex(theme.id, root.BBMaterialMotion.palette?.(theme.id, color)?.[1] || theme.accent);
        // One composited rim fades; its shadow is static, never recalculated per frame.
        for (const el of grid.querySelectorAll('.bb-clear-rim')) { el.getAnimations().forEach(a => a.cancel()); el.remove(); }
        const rim = doc.createElement('div'); rim.className = 'bb-clear-rim'; rim.setAttribute('aria-hidden', 'true');
        rim.style.setProperty('--bb-clear-color', hex); grid.appendChild(rim);
        motion(rim, [{ opacity: .85 }, { opacity: 1, offset: .13 }, { opacity: .55, offset: .48 }, { opacity: 0 }], { duration: 620, easing: 'ease-out', fill: 'both' });
        if (!shake) return;
        const container = doc.querySelector('.bb-game-container');
        if (!container) return;
        shakeAnimation?.cancel();
        const force = Math.min(8, 5 + (lines - 1) * 1.15);
        shakeAnimation = container.animate([
            { transform: 'translate3d(0,0,0)' },
            { transform: `translate3d(${-force}px,${force * .62}px,0)`, offset: .09 },
            { transform: `translate3d(${force * .78}px,${-force * .5}px,0)`, offset: .25 },
            { transform: `translate3d(${-force * .52}px,${force * .28}px,0)`, offset: .46 },
            { transform: `translate3d(${force * .24}px,${-force * .13}px,0)`, offset: .7 },
            { transform: 'translate3d(0,0,0)' },
        ], { duration: 310, easing: 'ease-out' });
    }
    api.clearLines = (rows, cols, getCell, triggerColor = 'bb-c-5', origin = []) => {
        const cells = uniqueCells(rows, cols), grid = doc.getElementById('bbGrid');
        const color = Number(triggerColor.match(/^bb-c-([1-7])$/)?.[1] || 5) - 1;
        // One geometry read, before any writes. All fragments are cached canvas sprites.
        const size = grid.getBoundingClientRect().width, w = (size - 36) / 8;
        const snapshots = cells.map(({ r, c }) => {
            const cell = getCell(r, c);
            return { cell, r, c, color, x: 4 + c * (w + 4), y: 4 + r * (w + 4), w };
        });
        if (!api.reduced() && !doc.hidden) {
            renderer.clear(theme, snapshots, rows, cols, grid, size, origin);
            clearFeedback(grid, color, rows.length + cols.length);
        }
        for (const { cell } of snapshots) { cell.className = 'bb-cell'; cell.removeAttribute('style'); }
    };
    // The points are committed synchronously. These lights arrive as the visible counter settles.
    function collect(x, y, color, line) {
        const score = doc.getElementById('bbScore');
        if (!score || api.reduced() || doc.hidden) return;
        const rect = score.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - x, dy = rect.top + rect.height * .8 - y;
        const hue = root.BBMaterialMotion.palette(theme.id, Number(color?.slice(-1) || 5) - 1)[1];
        const count = line && !lowPower ? 3 : 1;
        const duration = line ? 342 : 275;
        const delay = line ? 86 : 32;
        for (let i = 0; i < count; i++) {
            const spark = doc.createElement('i');
            spark.className = 'bb-score-spark';
            spark.setAttribute('aria-hidden', 'true');
            spark.style.left = x + 'px'; spark.style.top = y + 'px';
            spark.style.color = hue;
            doc.body.appendChild(spark);
            const bend = (dx >= 0 ? 1 : -1) * Math.min(68, 20 + Math.abs(dy) * .17) * [1, -.65, .36][i];
            const frames = [];
            for (let j = 0; j <= 12; j++) {
                const k = j / 12, u = k * k * (2 - k), arc = 4 * u * (1 - u);
                const px = dx * u + bend * arc, py = dy * u - 16 * arc;
                const size = (.65 + arc * .62) * (i ? .68 : 1);
                frames.push({ transform: `translate3d(${px}px,${py}px,0) scale(${size})`, opacity: Math.min(1, k * 6, (1 - k) * 9) });
            }
            motion(spark, frames, { duration, delay: delay + i * 36, fill: 'both' });
        }
        scorePulse?.cancel();
        const resting = line || score.classList.contains('active-combo') ? 1.03 : 1;
        scorePulse = score.animate([
            { transform: `scale(${resting})` },
            { transform: line ? 'scale(1.16,1.12)' : 'scale(1.085)', offset: .32 },
            { transform: 'scale(.99,1.015)', offset: .67 },
            { transform: `scale(${resting})` },
        ], { delay: delay + duration - 105, duration: 310, easing: 'ease-out' });
    }
    api.placed = (cells, color) => {
        if (api.reduced() || doc.hidden || !cells.length) return;
        const grid = doc.getElementById('bbGrid').getBoundingClientRect();
        const step = (grid.width - 4) / 8;
        const x = cells.reduce((n, p) => n + p.c + .5, 0) / cells.length;
        const y = cells.reduce((n, p) => n + p.r + .5, 0) / cells.length;
        collect(grid.left + 2 + x * step, grid.top + 2 + y * step, color, false);
    };
    // One centered celebration per board. Its anchor never depends on the last cell.
    function cheer(grid, width, shout, points) {
        const node = doc.createElement('div');
        node.className = 'bb-cheer';
        node.setAttribute('role', 'status');
        const title = doc.createElement('strong'), reward = doc.createElement('span');
        const amount = '+' + formatNumber(points);
        node.setAttribute('aria-label', shout + ' ' + amount);
        title.setAttribute('aria-hidden', 'true');
        reward.setAttribute('aria-hidden', 'true');
        const chars = Array.from(shout);
        const size = width * Math.min(.155, 1.08 / chars.length);
        node.style.fontSize = size + 'px';
        reward.textContent = amount;
        node.append(title, reward);
        const calmNow = api.reduced();
        for (const [i, ch] of chars.entries()) {
            const glyph = doc.createElement('b');
            glyph.textContent = ch === ' ' ? '\u00a0' : ch;
            title.appendChild(glyph);
            if (!calmNow) {
                // A short stagger, then a soft overshoot and a two-step settle.
                glyph.animate([
                    { transform: 'translateY(.58em) scale(.5, .28) rotate(9deg)', opacity: 0 },
                    { transform: 'translateY(-.14em) scale(.97, 1.19) rotate(-2deg)', opacity: 1, offset: .37 },
                    { transform: 'translateY(.045em) scale(1.09, .90)', opacity: 1, offset: .62 },
                    { transform: 'translateY(-.024em) scale(.99, 1.04)', opacity: 1, offset: .82 },
                    { transform: 'none', opacity: 1 },
                ], { duration: 355, delay: 100 + 16 * i, easing: 'ease-out', fill: 'backwards' });
            }
        }
        grid.appendChild(node);
        if (!calmNow) {
            reward.animate([
                { opacity: 0, transform: 'translateY(.48em) scale(.55)' },
                { opacity: 1, transform: 'translateY(-.08em) scale(1.12)', offset: .53 },
                { opacity: 1, transform: 'none' },
            ], { delay: 230, duration: 280, easing: 'ease-out', fill: 'backwards' });
            for (const side of [-1, 1]) for (const i of [0, 1, 2]) {
                const star = doc.createElement('i');
                star.setAttribute('aria-hidden', 'true');
                title.appendChild(star);
                star.style.left = side < 0 ? '0%' : '100%';
                const x = side * [.18, .38, .08][i], y = [-.67, .04, .62][i];
                star.animate([
                    { opacity: 0, transform: 'translate(-50%,-50%) scale(0)' },
                    { opacity: 1, transform: 'translate(calc(-50% + ' + x + 'em), calc(-50% + ' + y + 'em)) scale(' + (i ? .82 : 1.18) + ') rotate(85deg)', offset: .45 },
                    { opacity: 0, transform: 'translate(calc(-50% + ' + x*1.35 + 'em), calc(-50% + ' + y*1.35 + 'em)) scale(0) rotate(160deg)' },
                ], { duration: 520, delay: 220 + 51*i + 31*side, fill: 'both', easing: 'ease-out' });
            }
        }
        motion(node, calmNow ? [{ opacity: 1 }, { opacity: 1, offset: .84 }, { opacity: 0 }] : [
            { transform: 'translateY(.08em) scale(.97)', easing: 'ease-out' },
            { transform: 'none', offset: .39 },
            { opacity: 1, transform: 'translateY(-.03em)', offset: .76 },
            { opacity: 1, transform: 'scale(1.035)', offset: .83, easing: 'ease-in' },
            { opacity: 0, transform: 'translateY(-.45em) scale(.82)' },
        ], { duration: 1140, fill: 'both' });
    }
    function clearLabels() {
        for (const el of doc.querySelectorAll('.bb-line-score, .bb-cheer')) {
            el.getAnimations().forEach(a => a.cancel());
            el.remove();
        }
    }
    api.lineScore = (points, cells, getCell, combo = 0, triggerColor, lines = 1) => {
        if (!points || !cells || !cells.length || doc.hidden) return;
        const rects = cells.map(p => getCell(p.r, p.c)?.getBoundingClientRect()).filter(Boolean);
        if (!rects.length) return;
        const grid = doc.getElementById('bbGrid');
        const bounds = grid.getBoundingClientRect();
        const labels = [...doc.querySelectorAll('.bb-line-score')];
        if (labels.length >= 3) { const oldest = labels[0]; oldest.getAnimations().forEach(a => a.cancel()); oldest.remove(); }
        const el = doc.createElement('div');
        el.className = 'bb-line-score';
        el.textContent = '+' + formatNumber(points);
        // The large caption stays separate from the point trail.
        const milestone = combo >= 5 && combo % 5 === 0;
        const shout = lines >= 4 ? text('Супер!', 'Super!', '太棒了！') :
            lines === 3 ? text('Три линии!', 'Triple!', '三连消！') :
            lines === 2 ? text('Две линии!', 'Double!', '双连消！') :
            milestone ? text('Браво!', 'Bravo!', '漂亮！') : '';
        const x = rects.reduce((n, b) => n + b.left + b.width / 2, 0) / rects.length;
        const y = rects.reduce((n, b) => n + b.top + b.height / 2, 0) / rects.length;
        collect(x, y, triggerColor, true);
        if (shout) {
            clearLabels();
            cheer(grid, bounds.width, shout, points);
            return;
        }
        if (grid.querySelector('.bb-cheer')) clearLabels();
        if (combo > 1) {
            const tag = doc.createElement('small');
            tag.textContent = text('Комбо', 'Combo', '连击') + ' ×' + formatNumber(combo);
            el.appendChild(tag);
        }
        el.style.left = Math.max(90, Math.min(innerWidth - 90, x)) + 'px';
        el.style.top = Math.max(bounds.top + 54, y - labels.length * 28) + 'px';
        doc.body.appendChild(el);
        const half = Math.min(innerWidth / 2 - 12, el.offsetWidth / 2 + 8);
        el.style.left = Math.max(half, Math.min(innerWidth - half, x)) + 'px';
        motion(el, api.reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [
            { opacity: 0, transform: 'translate(-50%,-12%) scale(.44)' },
            { opacity: 1, transform: 'translate(-50%,-58%) scale(1.15)', offset: .12 },
            { opacity: 1, transform: 'translate(-50%,-62%) scale(.97)', offset: .2 },
            { opacity: 1, transform: 'translate(-50%,-68%) scale(1)', offset: .28 },
            { opacity: 1, transform: 'translate(-50%,-89%) scale(1)', offset: .72 },
            { opacity: 0, transform: 'translate(-50%,-129%) scale(.86)' },
        ], { duration: api.reduced() ? 1350 : 1160, delay: api.reduced() ? 0 : 74, fill: 'both' });
    };
    api.combo = (value, animate = true) => {
        const label = doc.getElementById('bbComboLabel');
        if (!label) return;
        const name = text('Комбо', 'Combo', '连击');
        const content = value > 0 ? (value >= 1000 ? '' : name + ' ') + '×' + formatNumber(value) : name;
        if (label.textContent !== content) {
            label.textContent = content;
            label.classList.toggle('is-live', value > 0);
        }
        if (animate && !api.reduced() && value > 0) {
            label.getAnimations().forEach(a => a.cancel());
            label.animate([{ transform: 'scale(.87)' }, { transform: 'scale(1.14)', offset: .36 }, { transform: 'scale(.98)', offset: .7 }, { transform: 'scale(1)' }], { duration: 385, easing: 'ease-out' });
        }
    };
    // All clear: a rainbow sweep of the current material across the empty board, a large caption
    // and the bonus counting up. Everything is finished within ~1.5 s so play is never held up.
    api.allClear = (bonus, { rows = [], cols = [] } = {}) => {
        if (feedback) { feedback.getAnimations().forEach(a => a.cancel()); feedback.remove(); }
        clearTimeout(feedbackTimer);
        const grid = doc.getElementById('bbGrid');
        if (!grid) return;
        const calmNow = api.reduced() || doc.hidden;
        // The caption carries this move's reward; the regular line popup would only overlap it.
        clearLabels();
        feedback = doc.createElement('div');
        feedback.className = 'bb-allclear';
        feedback.setAttribute('role', 'status');
        const title = doc.createElement('strong');
        title.textContent = text('Поле чисто!', 'All clear!', '全部消除！');
        const score = doc.createElement('span');
        score.textContent = '+' + formatNumber(calmNow ? bonus : 0);
        feedback.append(title, score);
        grid.appendChild(feedback);
        if (!calmNow) {
            const size = grid.getBoundingClientRect().width, w = (size - 36) / 8, cells = [];
            const tone = root.BBMaterialMotion.monochrome(theme.id) ? () => 0 : (r, c) => (r + c) % 7;
            for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) cells.push({ r, c, color: tone(r, c), x: 4 + c * (w + 4), y: 4 + r * (w + 4), w });
            renderer.celebrate(theme, cells, rows, cols, grid, size);
            const rim = doc.createElement('div'); rim.className = 'bb-allclear-rim'; rim.setAttribute('aria-hidden', 'true'); grid.appendChild(rim);
            motion(rim, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: .8, offset: .65 }, { opacity: 0 }], { duration: 1300, delay: 200, easing: 'ease-out', fill: 'both' });
            const entrance = feedback.animate([
                { opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' },
                { opacity: 1, transform: 'translate(-50%,-50%) scale(1.08)', offset: .16 },
                { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .26 },
                { opacity: 1, transform: 'translate(-50%,-52%) scale(1)', offset: .82 },
                { opacity: 0, transform: 'translate(-50%,-60%) scale(.98)' },
            ], { duration: 1450, delay: 220, easing: 'ease-out', fill: 'both' });
            // The bonus counts up with the caption's own timeline, so it can never run ahead of the entrance.
            const count = () => {
                if (!entrance.effect || !score.isConnected || entrance.playState === 'idle') return;
                const k = Math.min(1, Math.max(0, (Number(entrance.currentTime) - 420) / 480));
                const current = '+' + formatNumber(Math.round(bonus * (1 - Math.pow(1 - k, 3))));
                if (score.textContent !== current) score.textContent = current;
                if (k < 1 && entrance.playState !== 'finished') requestAnimationFrame(count);
            };
            requestAnimationFrame(count);
        }
        const shown = feedback;
        feedbackTimer = setTimeout(() => { shown.remove(); if (feedback === shown) feedback = null; }, calmNow ? 1600 : 1700);
    };
    function selectTheme(id, persist = true) {
        theme = catalog.find(t => t.id === id) || catalog[1];
        doc.body.dataset.bbMaterial = theme.id;
        doc.body.dataset.bbMotion = calm ? 'calm' : 'full';
        doc.body.style.setProperty('--bb-texture', `url("${textureBase}${theme.id}.svg${textureQuery}")`);
        // Board cells, tray, drag ghost and canvas fragments all read one palette.
        for (let i = 0; i < 7; i++) doc.body.style.setProperty(`--bb-g${i + 1}`, root.BBMaterialMotion.gradient(theme.id, i));
        doc.body.style.setProperty('--bb-material-accent', theme.accent);
        doc.body.style.setProperty('--bb-material-surface', theme.surface);
        doc.body.style.setProperty('--bb-impact', materialGlow[theme.id] || 'currentColor');
        if (persist) renderer.prepare(theme);
        if (persist) { write('bb_material', theme.id); api.onSelect?.(); }
        doc.querySelectorAll('[data-material-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.materialChoice === theme.id)));
        const trigger = doc.getElementById('bbMaterialButton');
        if (trigger) trigger.setAttribute('aria-label', text('Настройки Блок Бласта', 'Block Blast settings', '方块消除设置'));
    }
    api.selectTheme = selectTheme;
    // Start while the session is being restored, even if the player never opens settings.
    api.enter = () => {
        const saved = read('bb_material', theme.id);
        if (saved !== theme.id || doc.body.dataset.bbMaterial !== theme.id || !doc.body.style.getPropertyValue('--bb-texture')) {
            selectTheme(saved, false);
        }
        renderer.prepare(theme);
        renderer.preload(catalog);
    };
    api.refreshLanguage = () => { selectTheme(theme.id, false); picker?.refresh(); };
    // The app supplies the Progress tab data (server bonuses, invite and channel links).
    let progressSource = null;
    api.setProgressSource = source => { progressSource = source; };
    function revealMaterial() {
        if (api.reduced() || doc.hidden || lowPower) return;
        // Reveal the chosen material once as the sheet leaves. The board has no idle animation.
        const cells = doc.querySelectorAll('#bbGrid .bb-cell.filled, #bb-screen .bb-shape-preview .bb-block');
        for (const cell of cells) {
            const r = Number(cell.dataset.r ?? cell.dataset.ri ?? 0);
            const c = Number(cell.dataset.c ?? cell.dataset.ci ?? 0);
            cell.animate([
                { transform: 'none' },
                { transform: 'scale(.91)', offset: .24 },
                { transform: 'scale(1.075)', offset: .56 },
                { transform: 'none' },
            ], { duration: 310, delay: (r + c) * 21, easing: 'ease-out' });
        }
    }
    api.openPicker = () => {
        api.enter();
        if (!picker) picker = root.BBMaterialPicker.create({ catalog, textureBase, textureQuery, gradient: root.BBMaterialMotion.gradient, getTheme: () => theme, isCalm: () => calm, isShake: () => shake, getVolume: api.volume, setVolume: api.setVolume, progress: () => progressSource,
            setShake(value) { shake = value; write('bb_shake', shake ? 'on' : 'off'); if (!shake) shakeAnimation?.cancel(); },
            setCalm(value) { calm = value; write('bb_motion', calm ? 'calm' : 'full'); doc.body.dataset.bbMotion = calm ? 'calm' : 'full'; if (calm) { renderer.cleanup(); shakeAnimation?.cancel(); } },
            selectTheme, revealMaterial, reduced: api.reduced, lang });
        picker.open();
    };
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) api.cleanup(); });
    doc.addEventListener('DOMContentLoaded', () => { selectTheme(theme.id, false); });
})(typeof window !== 'undefined' ? window : globalThis);

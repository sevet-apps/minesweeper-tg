/* Spark · «Как играть». Анимируем локальный пример, не запуская партию.
   Координаты камеры, клеток и касаний заданы в одном кадре 360 × 390. */
(function () {
    'use strict';
    if (window.SparkGuide) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const calm = () => reduce?.matches || document.body.classList.contains('lite-mode') || !Element.prototype.animate;
    const tg = window.Telegram?.WebApp;
    const haptic = kind => {
        try {
            if (localStorage.getItem('vibration') === 'false') return;
            if (kind === 'select') tg?.HapticFeedback?.selectionChanged();
            else tg?.HapticFeedback?.impactOccurred('light');
        } catch (_) {}
    };
    const lang = () => typeof currentLang === 'string' ? currentLang : 'ru';
    const UI = {
        ru: { next: 'Дальше', play: 'Играть', close: 'Закрыть', guide: 'Как играть' },
        en: { next: 'Next', play: 'Play', close: 'Close', guide: 'How to play' },
    };
    const ui = key => (UI[lang()] || UI.en)[key];
    const glide = 'cubic-bezier(.36,0,.12,1)';
    const settle = 'cubic-bezier(.22,1,.36,1)';
    const spring = 'cubic-bezier(.34,1.56,.64,1)';
    const scale = n => `scale(${n})`;
    const home = [180, 195, 1];
    // Map a point in the game to the centre of the frame. The pivot never changes.
    const pose = ([x, y, k]) => `translate3d(${180 - x * k}px,${195 - y * k}px,0) scale(${k})`;
    const project = ([x, y], [cx, cy, k]) => [180 + (x - cx) * k, 195 + (y - cy) * k];

    /* Все дорожки сцены идут по одним часам Web Animations. Между повторами
       не меняем DOM и не читаем размеры увеличенных или движущихся элементов. */
    function timeline(stage, duration, still) {
        const cam = stage.querySelector('.gd-cam');
        const tracks = [];
        let clockFrame = 0, updateClock, playing = false;
        function track(node, prop, keys) {
            const frames = keys.map(([ms, value, easing = 'linear']) => ({
                offset: ms / duration, easing, ...(prop ? { [prop]: value } : value)
            }));
            if (frames[0].offset > 0) frames.unshift({ ...frames[0], offset: 0 });
            if (frames.at(-1).offset < 1) frames.push({ ...frames.at(-1), offset: 1 });
            if (!node.animate) {
                const { offset, easing, ...styles } = frames.filter(f => f.offset * duration <= still).at(-1);
                Object.assign(node.style, styles);
                return;
            }
            const animation = node.animate(frames, { duration, iterations: Infinity, fill: 'both' });
            animation.pause();
            tracks.push(animation);
        }
        const move = (node, keys) => track(node, 'transform', keys);
        const fade = (node, keys) => track(node, 'opacity', keys);
        function camera(...keys) {
            move(cam, keys.map(([ms, view]) => [ms, pose(view), glide]));
        }
        function show(node, enter, leave, ms = 260) {
            fade(node, [[enter, 0], [enter + ms, 1], [leave, 1], [leave + ms, 0]]);
        }
        function pop(node, ms, until) {
            show(node, ms, until, 170);
            move(node, [[ms, scale(.44), spring], [ms + 375, scale(1)], [until, scale(1)], [until + 200, scale(.84)]]);
        }

        // Gram, 9.18–9.85 s (60 fps). The rim contracts with the finger.
        // A 500 ms hold matches the input threshold in initSaper.
        function touch(point, view, down, { hold = false, surface } = {}) {
            const [x, y] = project(point, view);
            const ring = document.createElement('i');
            ring.className = 'gd-touch';
            ring.style.left = x + 'px';
            ring.style.top = y + 'px';
            stage.appendChild(ring);
            const up = down + (hold ? 500 : 100);
            const motion = [
                [down - 370, .51, settle], [down - 155, 1],
                [down - 134, 1, 'cubic-bezier(.42,0,.38,1)'], [down, .53],
                [up, .53, 'cubic-bezier(.2,.52,.33,1)'], [up + 235, .87]
            ];
            move(ring, motion.map(([ms, k, ease]) => [ms, scale(k), ease]));
            fade(ring, [[down - 370, 0], [down - 205, 1], [up, 1], [up + 235, 0]]);
            if (hold) {
                ring.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="100"/></svg>';
                track(ring.firstChild.firstChild, 'strokeDashoffset', [[down, 100], [up, 0]]);
                fade(ring.firstChild, [[down, 0], [down + 55, 1], [up, 1], [up + 105, 0]]);
            }
            if (surface) {
                const sample = frostSample(surface, point, view[2]);
                ring.prepend(sample);
                move(sample, motion.map(([ms, k, ease]) => [ms, scale(1 / k), ease]));
            }
        }
        function press(node, down, ms = 100) {
            move(node, [[down - 100, scale(1), glide], [down, scale(.9)], [down + ms, scale(.9), spring], [down + ms + 275, scale(1)]]);
        }
        function clockTick() {
            if (!playing || !updateClock) return;
            updateClock((tracks[0].currentTime || 0) % duration);
            clockFrame = requestAnimationFrame(clockTick);
        }
        function pause() {
            playing = false;
            cancelAnimationFrame(clockFrame);
            for (const track of tracks) track.pause();
        }
        function reset() {
            pause();
            const time = calm() ? still : 0;
            for (const track of tracks) track.currentTime = time;
            updateClock?.(time);
        }
        function play() {
            if (calm() || playing || document.hidden) return;
            playing = true;
            for (const track of tracks) track.play();
            clockTick();
        }
        return {
            cam, move, fade, camera, show, pop, touch, press, play, pause, reset, track,
            clock(fn) { updateClock = fn; },
            destroy() { pause(); for (const track of tracks) track.cancel(); }
        };
    }

    /* Пример «Легко» — одна раскладка на все шаги. Индексы слева направо.
       У клетки 15 семь открытых соседей и только одна закрытая диагональ, 8. */
    const MINES = new Set([3, 7, 8, 19, 29]);
    const cellPoint = i => [180 + (i % 6 - 2.5) * 43, 180 + (Math.floor(i / 6) - 2.5) * 43];
    const cells = Array.from({ length: 36 }, (_, i) => i);
    const around = cells.map(i => cells.filter(j => i !== j && Math.abs(i % 6 - j % 6) <= 1 &&
        Math.abs(Math.floor(i / 6) - Math.floor(j / 6)) <= 1));
    const numbers = around.map(adjacent => adjacent.filter(i => MINES.has(i)).length);
    function firstWave(start) {
        const steps = new Map([[start, 0]]);
        for (const [i, step] of steps) {
            if (numbers[i]) continue;
            for (const j of around[i]) {
                if (!MINES.has(j) && !steps.has(j)) steps.set(j, step + 1);
            }
        }
        return steps;
    }
    const opening = firstWave(21);

    // Clone only the presentation. Neither real IDs nor click handlers belong
    // in the guide, and an example must never change the selected difficulty.
    function copyUi(source, className) {
        const node = source.cloneNode(true);
        node.classList.add(className);
        for (const child of [node, ...node.querySelectorAll('*')]) {
            for (const name of ['id', 'data-spark-onclick', 'aria-pressed', 'aria-labelledby']) child.removeAttribute(name);
            if (child.tagName === 'BUTTON') child.tabIndex = -1;
        }
        return node;
    }
    // A masked sample of just the touched surface works even in WebViews
    // without backdrop blur. Use the same colours and moving selection as the
    // scene. No pixel reads, asset loads, or per-frame layout measurements.
    function frostSample(surface, point, zoom) {
        const sample = document.createElement('span');
        sample.className = 'gd-sample';
        const paint = document.createElement('span');
        paint.className = 'gd-paint';
        const src = document.createElement('span');
        src.className = 'gd-sample-plane';
        src.style.transform = `scale(${zoom}) translate(${-point[0]}px,${-point[1]}px)`;
        const copy = surface.cloneNode(false);
        if (surface.classList.contains('gd-saper')) {
            // At these zoom levels the blur only reaches the neighbouring cells.
            for (const tile of surface.children) {
                const i = Number(tile.dataset.i);
                const [x, y] = cellPoint(i);
                if (Math.abs(x - point[0]) > 43 || Math.abs(y - point[1]) > 43) continue;
                const cell = tile.cloneNode(true);
                cell.style.gridArea = `${1 + Math.floor(i / 6)} / ${1 + i % 6}`;
                copy.appendChild(cell);
            }
        } else {
            for (const item of surface.children) {
                const includeContent = !item.classList.contains('gd-game-title');
                copy.appendChild(item.cloneNode(includeContent));
            }
        }
        src.appendChild(copy);
        paint.appendChild(src);
        sample.appendChild(paint);
        return sample;
    }
    function board(t, { last = false, flags = [], seconds = 0, start = 0, stop = Infinity, reset, mark } = {}) {
        const hud = copyUi(document.querySelector('#saperFlags').parentElement.parentElement, 'gd-hud');
        const counter = hud.firstElementChild.firstElementChild;
        const timer = hud.lastElementChild.firstElementChild;
        const count = MINES.size - flags.length;
        counter.textContent = count;
        let oldTime = -1;
        t.clock(ms => {
            const elapsed = Math.max(0, Math.min(ms, stop) - start);
            const time = elapsed === stop - start ? elapsed : Math.floor(elapsed / 32);
            if (oldTime === time) return;
            oldTime = time;
            timer.textContent = seconds === 0 && !elapsed ? '000.000' : (seconds + elapsed / 1000).toFixed(3);
        });
        t.fade(timer, [[0, .35], [210, 1], [reset, 1], [reset + 255, .35]]);
        if (mark != null) {
            const value = document.createElement('span');
            value.textContent = count - 1;
            counter.after(value);
            counter.className = value.className = 'gd-count';
            t.fade(counter, [[mark, 1], [mark + 95, 0], [reset, 0], [reset + 175, 1]]);
            t.fade(value, [[mark, 0], [mark + 95, 1], [reset, 1], [reset + 175, 0]]);
            t.move(hud.firstElementChild, [[mark, scale(1), settle], [mark + 180, scale(1.2), glide], [mark + 520, scale(1)]]);
        }
        const grid = document.createElement('div');
        grid.className = 'grid gd-saper';
        const tiles = cells.map(i => {
            const tile = document.createElement('div');
            tile.className = 'cell';
            tile.dataset.i = i;
            const open = last ? !MINES.has(i) : opening.has(i);
            if (open) {
                tile.classList.add('revealed');
                if (numbers[i]) {
                    tile.classList.add('c-' + numbers[i]);
                    tile.textContent = numbers[i];
                }
            } else if (flags.includes(i)) tile.innerHTML = ICON_FLAG;
            grid.appendChild(tile);
            return tile;
        });
        const toggle = copyUi(document.querySelector('#saper-screen .segment-control'), 'gd-toggle');
        t.cam.append(hud, grid, toggle);
        const items = toggle.querySelectorAll('.segment-item');
        items.forEach((item, i) => item.classList.toggle('active', i === 0));
        toggle.firstElementChild.style.transform = 'none';
        return { grid, tiles, toggle, items };
    }
    function uncover(t, tile, when, reset) {
        const cover = document.createElement('div');
        cover.className = 'gd-cover';
        cover.innerHTML = '<div class="cell"></div>';
        tile.appendChild(cover);
        // Only the lid moves. The number and its cell remain perfectly still.
        const shut = { opacity: 1, transform: scale(1) };
        t.track(cover, null, [
            [when - 65, shut, glide],
            [when + 30, { opacity: .98, transform: scale(.91) }, settle],
            [when + 280, { opacity: 0, transform: scale(.65) }],
            [reset, { opacity: 0, transform: scale(.92) }, glide],
            [reset + 365, shut]
        ]);
    }
    function markMine(t, tile, when, reset) {
        tile.innerHTML = ICON_FLAG;
        t.pop(tile.firstElementChild, when, reset);
    }

    function openCells(t) {
        const { tiles, grid } = board(t, { start: 1080, reset: 3970 });
        const aim = [198, 198, 1.76];
        t.camera([330, home], [945, aim], [1180, aim], [2110, home]);
        for (const [i, step] of opening) {
            const distance = Math.hypot(i % 6 - 3, Math.floor(i / 6) - 3);
            const delay = step * 73 + distance * 27;
            uncover(t, tiles[i], 1080 + delay, 4110 - delay * .56);
        }
        t.touch(cellPoint(21), aim, 1010, { surface: grid });
    }

    function readNumber(t) {
        const { grid, tiles } = board(t, { seconds: 2, reset: 5050 });
        const aim = [...cellPoint(15), 1.93];
        t.camera([260, home], [1090, aim], [3960, aim], [4950, home]);
        const rim = document.createElement('i');
        rim.className = 'gd-neighbours';
        grid.appendChild(rim);
        const focus = document.createElement('i');
        focus.className = 'gd-focus';
        tiles[15].appendChild(focus);
        t.show(focus, 610, 3980);
        t.move(tiles[15], [[780, scale(1)], [1050, scale(1.11), glide], [1480, scale(1)]]);
        t.show(rim, 1020, 3820, 355);
        const hint = document.createElement('div');
        hint.className = 'gd-hint';
        hint.innerHTML = ICON_MINE;
        tiles[8].appendChild(hint);
        t.show(hint, 1910, 3700);
        t.move(hint, [[1910, scale(.68), spring], [2370, scale(1)]]);
    }

    function holdFlag(t) {
        const { tiles, grid } = board(t, { seconds: 5, mark: 1690, reset: 4020 });
        const aim = [166, 125, 1.69];
        t.camera([220, home], [955, aim], [2010, aim], [2890, home]);
        t.touch(cellPoint(8), aim, 1190, { surface: grid, hold: true });
        t.press(tiles[8], 1190, 500);
        markMine(t, tiles[8], 1690, 3980);
    }

    function flagMode(t) {
        const { tiles, grid, toggle, items } = board(t, { seconds: 8, flags: [8], mark: 2810, reset: 6000 });
        const mode = [180, 277, 1.24];
        const aim = [141, 196, 1.68];
        t.camera([200, home], [800, mode], [1430, mode], [2300, aim], [3080, aim],
            [3890, mode], [4470, mode], [5270, home]);
        t.touch([233, 353], mode, 1030, { surface: toggle });
        t.touch(cellPoint(19), aim, 2720, { surface: grid });
        t.touch([127, 353], mode, 4140, { surface: toggle });
        t.press(items[1], 1030);
        t.press(tiles[19], 2720);
        t.press(items[0], 4140);
        markMine(t, tiles[19], 2810, 5940);
        slide(t, toggle, 'X', 0, 1, 1120, 4230);
    }

    // Same spacing and spring as #saperGlider and #saperDifficultyGlider.
    function slide(t, toggle, axis, from, to, start, end) {
        const at = i => `translate${axis}(${100 * i}%)`;
        const items = toggle.querySelectorAll('.segment-item');
        // The small colour sample under each tap follows the real glider.
        const gliders = t.cam.parentElement.querySelectorAll('.segment-glider');
        for (const glider of gliders) t.move(glider, [[start, at(from), spring],
            [start + 460, at(to)], [end, at(to), spring], [end + 460, at(from)]]);
        for (const i of [from, to]) {
            const before = i === from ? '#fff' : 'var(--ui-muted)';
            const after = i === to ? '#fff' : 'var(--ui-muted)';
            t.track(items[i], 'color', [[start, before], [start + 200, after], [end, after], [end + 200, before]]);
        }
    }

    function win(t) {
        const seconds = 17.346, stop = 1180;
        const { tiles, grid } = board(t, { last: true, flags: [...MINES], seconds, stop, reset: 4700 });
        const aim = [140, 168, 1.68];
        t.camera([235, home], [860, aim], [1220, aim], [2070, home]);
        uncover(t, tiles[13], stop, 4550);
        t.touch(cellPoint(13), aim, 1090, { surface: grid });
        const result = document.createElement('div');
        result.className = 'gd-win sr';
        result.innerHTML = `<div class="sr-title"></div><div class="sr-value"><b class="sr-num">${(seconds + stop / 1000).toFixed(3)}</b><small class="sr-unit"></small></div>`;
        result.querySelector('.sr-title').textContent = tGame('victory');
        result.querySelector('.sr-unit').textContent = tGame('sec');
        t.cam.appendChild(result);
        t.show(result, 1840, 4130, 290);
        t.move(result, [[1840, 'translateY(24px) scale(.8)', spring], [2370, 'translateY(0) scale(1)'],
            [4130, 'translateY(0) scale(1)'], [4450, 'translateY(-8px) scale(.95)']]);
        // A short, deterministic burst confined to the card. No canvas or requests.
        for (let i = 0; i < 22; i++) {
            const bit = document.createElement('i');
            bit.className = 'gd-bit';
            const x = (1 - 2 * (i % 2)) * (44 + (i * 43) % 133);
            const y = 110 + (i * 29) % 158;
            const start = 1730 + (i % 5) * 55;
            t.cam.appendChild(bit);
            t.show(bit, start, start + 1130, 210);
            t.move(bit, [[start, 'translate(0,0) rotate(0deg)', 'cubic-bezier(.14,.66,.36,1)'],
                [start + 520, `translate(${x * .79}px,${-y}px) rotate(${180 + 11 * i}deg)`, 'cubic-bezier(.4,0,.8,.42)'],
                [start + 1410, `translate(${x}px,50px) rotate(${460 + 21 * i}deg)`]]);
        }
    }
    const tGame = key => t(key);

    function difficulty(t) {
        const sheet = document.getElementById('modalSaper');
        const panel = document.createElement('div');
        panel.className = 'gd-sizes';
        const title = copyUi(sheet.querySelector('.ui-sheet-heading h2'), 'gd-game-title');
        const icon = sheet.querySelector('.jc-sheet-icon');
        if (icon) title.prepend(copyUi(icon, 'gd-icon'));
        const picker = copyUi(sheet.querySelector('.segment-control.vertical'), 'gd-picker');
        const options = picker.querySelectorAll('.segment-item');
        options.forEach((item, i) => {
            item.classList.remove('selected');
            item.classList.toggle('active', i === 1);
        });
        panel.append(title, picker);
        t.cam.appendChild(panel);
        const aim = [180, 157, 1.085];
        t.camera([230, home], [945, aim], [1910, aim], [2730, home]);
        t.touch([180, 146], aim, 1210, { surface: panel });
        t.press(options[0], 1210);
        slide(t, picker, 'Y', 1, 0, 1300, 3910);
    }

    const steps = [
        [openCells, 4560, 2670], [readNumber, 5460, 2820], [holdFlag, 4430, 3240],
        [flagMode, 6380, 3880], [win, 5110, 2950], [difficulty, 4820, 2980]
    ];
    const copy = {
        ru: [
            ['Открой первую клетку', 'Нажми на любую клетку. Первый ход безопасен, а пустые клетки рядом откроются сами.'],
            ['Где спрятана мина?', 'Цифра показывает, сколько мин рядом, даже по диагонали. Возле «1» закрыта одна клетка. В ней и мина.'],
            ['Поставь флажок', 'Зажми клетку с миной на полсекунды. Флажок защитит её от случайного нажатия.'],
            ['Флажки в одно касание', 'Выбери «Флаг» и отмечай мины коротким нажатием. Чтобы снова открывать клетки, нажми «Копать».'],
            ['Как победить', 'Открой все безопасные клетки. Если откроешь мину, проиграешь. Флажки ставить необязательно.'],
            ['Выбери сложность', 'Начни с уровня «Легко». На поле 6 × 6 всего 5 мин. У каждого размера поля свой рекорд.']
        ],
        en: [
            ['Open your first cell', 'Tap any cell. Your first move is always safe. Neighbouring empty cells open automatically.'],
            ['Where is the mine?', 'The number counts nearby mines, including diagonals. This 1 has just one covered neighbour. That’s the mine.'],
            ['Place a flag', 'Hold the cell for half a second to flag the mine. A flag keeps you from opening the cell by accident.'],
            ['Flag with a tap', 'Select Flag and tap each mine to mark it. Switch back to Dig to open cells again.'],
            ['How to win', 'Open every safe cell. Opening a mine ends the game. You don’t need to flag every mine to win.'],
            ['Choose a difficulty', 'Try Easy first. The 6 × 6 board hides 5 mines. Each board size has its own best time.']
        ]
    };

    const SHEET_OF = { saper: 'modalSaper' };
    let active = null;
    function close() {
        if (!active) return false;
        const { root, scenes, previous, clean } = active;
        active = null;
        clean();
        root.inert = true;
        root.classList.remove('show');
        for (const scene of scenes.values()) scene.pause();
        if (previous?.isConnected) previous.focus({ preventScroll: true });
        const remove = () => {
            root.remove();
            for (const scene of scenes.values()) scene.destroy();
        };
        if (calm()) remove();
        else setTimeout(remove, 510);
        return true;
    }

    function open(game) {
        if (game !== 'saper') return;
        close();
        const previous = document.activeElement;
        const pages = copy[lang()] || copy.en;
        const root = document.createElement('div');
        root.className = 'gd-overlay jc-g-saper';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', ui('guide'));
        root.innerHTML = `
            <div class="gd-sheet">
                <button class="gd-close" type="button" aria-label="${ui('close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
                <div class="gd-viewport" aria-live="polite"><div class="gd-track">${pages.map(([title, text]) => `
                    <section class="gd-card" aria-hidden="true">
                        <div class="gd-art" aria-hidden="true" inert><div class="gd-stage"><div class="gd-cam"></div></div></div>
                        <h2 class="gd-title">${title}</h2>
                        <p class="gd-text">${text}</p>
                    </section>`).join('')}
                </div></div>
                <div class="gd-dots" aria-hidden="true">${pages.map(() => '<i></i>').join('')}</div>
                <button class="gd-next" type="button"><span class="gd-fill"></span><span class="gd-next-text"></span></button>
            </div>`;
        const pattern = document.getElementById('bgPatternSaper')?.style.backgroundImage;
        if (pattern) root.style.setProperty('--gd-pattern', pattern);
        const vp = root.querySelector('.gd-viewport');
        const track = root.querySelector('.gd-track');
        const cards = [...track.children];
        const dots = root.querySelector('.gd-dots').children;
        const button = root.querySelector('.gd-next');
        const exit = root.querySelector('.gd-close');
        const art = cards[0].querySelector('.gd-art');
        const scenes = new Map();
        const last = pages.length - 1;
        let index = 0, drag = null;
        function prepare(i) {
            if (i < 0 || i > last) return;
            if (scenes.has(i)) { scenes.get(i).reset(); return; }
            const [draw, duration, still] = steps[i];
            const stage = cards[i].querySelector('.gd-stage');
            const scene = timeline(stage, duration, still);
            draw(scene);
            scenes.set(i, scene);
            scene.reset();
        }
        const updateScale = () => {
            const ratio = Math.min(art.clientWidth / 344, art.clientHeight / 390);
            root.style.setProperty('--gd-scale', ratio);
        };
        function go(i, silent = false) {
            track.classList.remove('is-dragging');
            const to = Math.max(0, Math.min(last, i));
            track.style.transform = `translate3d(${-to * 100}%,0,0)`;
            if (to === index && !silent) { scenes.get(index)?.play(); return; }
            scenes.get(index)?.pause();
            index = to;
            if (drag?.preview !== index || !scenes.has(index)) prepare(index);
            cards.forEach((card, k) => {
                card.classList.toggle('is-active', k === index);
                card.setAttribute('aria-hidden', String(k !== index));
                dots[k].classList.toggle('on', k === index);
            });
            button.lastElementChild.textContent = index === last ? ui('play') : ui('next');
            button.firstElementChild.replaceWith(button.firstElementChild.cloneNode());
            button.classList.toggle('is-filling', !calm());
            button.classList.toggle('is-ready', !!calm());
            scenes.get(index).play();
            if (!silent) haptic('select');
        }

        // Real swipes move the cards with the finger. A short drag springs back.
        function begin(x, y, id) {
            const box = vp.getBoundingClientRect();
            drag = { x, y, id, start: performance.now(), box, width: box.width, dx: 0, moved: false };
        }
        function move(x, y) {
            if (!drag) return;
            const dx = x - drag.x, dy = y - drag.y;
            if (!drag.moved) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
                if (Math.abs(dx) <= Math.abs(dy)) { drag = null; return; }
                drag.moved = true;
                track.classList.add('is-dragging');
                scenes.get(index).pause();
                if (!calm() && drag.y < drag.box.top + art.clientHeight) {
                    const ring = drag.ring = document.createElement('i');
                    ring.className = 'gd-swipe';
                    ring.appendChild(document.createElement('i')).className = 'gd-touch';
                    ring.setAttribute('aria-hidden', 'true');
                    vp.appendChild(ring);
                }
            }
            if (drag.ring) {
                drag.ring.style.transform = `translate3d(${x - drag.box.left}px,${y - drag.box.top}px,0) scale(var(--gd-scale))`;
            }
            const preview = index + (dx < 0 ? 1 : -1);
            if (preview !== drag.preview) {
                drag.preview = preview;
                prepare(preview);
            }
            const edge = (index === 0 && dx > 0) || (index === last && dx < 0);
            drag.dx = edge ? dx * .16 : dx;
            if (!calm()) track.style.transform = `translate3d(calc(${-index * 100}% + ${drag.dx}px),0,0)`;
        }
        function finish(cancel = false) {
            if (!drag) return;
            const { dx, moved, start, width, ring } = drag;
            if (!moved) { drag = null; return; }
            if (ring) {
                ring.classList.add('is-out');
                setTimeout(() => ring.remove(), 260);
            }
            const quick = performance.now() - start < 280;
            const pass = !cancel && Math.abs(dx) > Math.min(82, width * (quick ? .09 : .21));
            go(index + (pass ? (dx < 0 ? 1 : -1) : 0));
            drag = null;
        }
        vp.addEventListener('pointerdown', e => {
            if (!e.isPrimary || e.button !== 0) return;
            begin(e.clientX, e.clientY, e.pointerId);
            vp.setPointerCapture(e.pointerId);
        });
        vp.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) move(e.clientX, e.clientY); });
        vp.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) finish(); });
        vp.addEventListener('pointercancel', () => finish(true));
        vp.addEventListener('lostpointercapture', () => finish(true));
        function keydown(e) {
            if (!['Escape', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.key === 'Escape') close();
            else if (e.key === 'Tab') (document.activeElement === button ? exit : button).focus({ preventScroll: true });
            else go(index + (e.key === 'ArrowLeft' ? -1 : 1));
        }
        const visibility = () => {
            const scene = scenes.get(index);
            if (document.hidden) scene?.pause();
            else scene?.play();
        };
        const motionChanged = () => go(index, true);
        const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(updateScale) : null;
        const modal = document.getElementById(SHEET_OF[game]);
        const wasInert = modal.inert;
        active = { root, scenes, previous, clean() {
            resize?.disconnect();
            window.removeEventListener('resize', updateScale);
            window.removeEventListener('keydown', keydown, true);
            document.removeEventListener('visibilitychange', visibility);
            reduce?.removeEventListener?.('change', motionChanged);
            modal.inert = wasInert;
        } };
        exit.onclick = close;
        root.addEventListener('click', e => { if (e.target === root) close(); });
        button.onclick = () => {
            if (index < last) go(index + 1);
            else {
                close();
                if (!modal.classList.contains('visible')) openGameModal(game);
                else haptic('light');
            }
        };
        window.addEventListener('keydown', keydown, true);
        document.addEventListener('visibilitychange', visibility);
        reduce?.addEventListener?.('change', motionChanged);
        modal.inert = true;
        document.body.appendChild(root);
        updateScale();
        resize?.observe(art);
        if (!resize) window.addEventListener('resize', updateScale);
        go(0, true);
        requestAnimationFrame(() => {
            if (active?.root !== root) return;
            root.classList.add('show');
            button.focus({ preventScroll: true });
        });
        haptic('light');
    }

    function mountButtons() {
        for (const [g, id] of Object.entries(SHEET_OF)) {
            const heading = document.querySelector(`#${id} .ui-sheet-heading`);
            if (!heading || heading.querySelector('.gd-info')) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gd-info';
            b.setAttribute('aria-label', ui('guide'));
            b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".6" class="dot"/></svg>';
            b.onclick = () => open(g);
            heading.querySelector('.ui-close')?.before(b);
        }
    }
    window.SparkGuide = { open, close, has: g => !!GUIDES[g] };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountButtons);
    else mountButtons();
})();

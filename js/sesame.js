/* A small, self-contained controller for the navbar's Sesame sprite. */
const SESAME_CLASSIC_ACTIONS = ['idle', 'run', 'wave', 'jump', 'stretch', 'sleep', 'scratch', 'treat'];
const SESAME_FRAME_MS = {
    idle: 450, run: 140, wave: 220, jump: 180,
    stretch: 320, sleep: 900, scratch: 160, treat: 240,
};
// Row order on the six-column story sheet. Each pose has its own hold (ms).
const SESAME_STORIES = {
    puff: { holds: [300, 160, 100, 180, 760, 340], still: 4 },
    miss: { holds: [300, 160, 120, 140, 520, 680], still: 5 },
    tail: { holds: [300, 180, 140, 120, 180, 720], still: 5 },
    box:  { holds: [320, 180, 160, 160, 260, 820], still: 5 },
};
const SESAME_STORY_ACTIONS = Object.keys(SESAME_STORIES);
const SESAME_ACTIONS = [...SESAME_CLASSIC_ACTIONS, ...SESAME_STORY_ACTIONS];
// Each beat lasts a whole number of loops, so e.g. the missed pounce includes the paw wash.
const SESAME_ROUTINES = [
    [['sleep', 3], ['stretch', 2]],
    [['run', 4], ['miss', 1]],
    [['tail', 1], ['stretch', 1]],
    [['box', 2]],
];
const SESAME_MANUAL_HOLD_MS = 20000;
const SESAME_LABELS = {
    en: {
        cat: 'Sesame',
        actions: {
            idle: 'idle', run: 'run', wave: 'wave', jump: 'jump',
            stretch: 'stretching', sleep: 'curled up asleep',
            scratch: 'scratching the board', treat: 'licking a cat treat',
            puff: 'startled, with tail puffed up', miss: 'missing a pounce, then licking a paw',
            tail: 'trying to catch her tail and closing her paws on thin air', box: 'hiding in a box with one ear showing',
        },
        next: 'Click for the next action',
        fallback: 'animation unavailable',
    },
    zh: {
        cat: '芝麻',
        actions: {
            idle: '休息', run: '跑步', wave: '挥手', jump: '跳跃',
            stretch: '伸懒腰', sleep: '蜷着睡觉', scratch: '挠猫抓板', treat: '舔猫条',
            puff: '吓得尾巴都炸毛了', miss: '扑空了，坐下舔舔爪子',
            tail: '伸爪抓自己的尾巴，却抓了个空', box: '钻进纸箱，只露出一只耳朵',
        },
        next: '点击切换动作',
        fallback: '动画暂不可用',
    },
};

function nextAction(action, includeStories = true) {
    const actions = includeStories ? SESAME_ACTIONS : SESAME_CLASSIC_ACTIONS;
    return actions[(actions.indexOf(action) + 1) % actions.length];
}

function advancePosition(x, facing, seconds, maxX, speed = 22) {
    const limit = Math.max(0, maxX);
    if (!limit) return { x: 0, facing: facing < 0 ? -1 : 1 };
    let position = Math.min(limit, Math.max(0, x));
    let direction = facing < 0 ? -1 : 1;
    let remaining = Math.max(0, seconds) * speed;
    while (remaining > 0) {
        const room = direction > 0 ? limit - position : position;
        if (remaining <= room) {
            position += direction * remaining;
            break;
        }
        position = direction > 0 ? limit : 0;
        remaining -= room;
        direction *= -1;
    }
    return { x: position, facing: direction };
}

function frameIndex(action, elapsedMs) {
    const elapsed = Math.max(0, elapsedMs);
    const holds = SESAME_STORIES[action]?.holds;
    if (holds) {
        let time = elapsed % holds.reduce((total, hold) => total + hold, 0);
        for (let frame = 0; frame < holds.length; frame++) {
            if (time < holds[frame]) return frame;
            time -= holds[frame];
        }
    }
    const duration = SESAME_FRAME_MS[action] ?? SESAME_FRAME_MS.idle;
    return Math.floor(elapsed / duration) % 4;
}

const initializedDocuments = new WeakSet();

function initializeSesame(doc, win) {
    if (!doc || !win || initializedDocuments.has(doc)) return;
    const stage = doc.querySelector('[data-sesame-stage]');
    const cat = stage?.querySelector('[data-sesame-cat]');
    const sprite = cat?.querySelector('.sesame-sprite');
    if (!stage || !cat || !sprite) return;
    initializedDocuments.add(doc);

    const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)');
    let action = 'idle';
    let x = 0;
    let facing = 1;
    let elapsed = 0;
    let previousTime = null;
    let frameRequest = null;
    let pointerOver = false;
    let pointerActivatedFocus = false;
    let keyboardFocused = false;
    let unavailable = false;
    let storiesReady = false;
    let untilChange = 12000;
    let upcoming = null; // null: waiting or under visitor control; []: finishing the final beat
    let lastRoutine = null;
    const random = () => (win.Math ?? Math).random();

    function showAction(next) {
        action = next;
        elapsed = 0;
        updateLabels();
    }

    function advanceRoutine() {
        if (upcoming === null && action === 'idle') {
            const ready = SESAME_ROUTINES.filter(beats =>
                storiesReady || beats.every(([pose]) => !SESAME_STORIES[pose]));
            const choices = ready.length > 1 ? ready.filter(beats => beats !== lastRoutine) : ready;
            lastRoutine = choices[Math.floor(random() * choices.length)];
            upcoming = lastRoutine.slice();
        }
        if (upcoming?.length) {
            const [pose, loops] = upcoming.shift();
            const holds = SESAME_STORIES[pose]?.holds;
            const cycle = holds ? holds.reduce((sum, ms) => sum + ms, 0) : 4 * SESAME_FRAME_MS[pose];
            showAction(pose);
            untilChange = loops * cycle;
        } else {
            upcoming = null;
            showAction('idle');
            untilChange = 16000 + Math.round(random() * 12000);
        }
    }

    function maxX() {
        return Math.max(0, stage.clientWidth - cat.clientWidth);
    }

    function isPaused() {
        return !!doc.hidden || !!reducedMotion?.matches || unavailable;
    }

    function travelPaused() {
        return pointerOver || keyboardFocused;
    }

    function labels() {
        return SESAME_LABELS[doc.documentElement?.lang?.toLowerCase().startsWith('zh') ? 'zh' : 'en'];
    }

    function updateLabels() {
        const words = labels();
        cat.setAttribute('aria-label', unavailable
            ? `${words.cat}: ${words.fallback}`
            : `${words.cat}: ${words.actions[action]}. ${words.next}`);
        cat.setAttribute('title', words.cat);
        if (unavailable) {
            stage.setAttribute('aria-label', `${words.cat}: ${words.fallback}`);
            cat.textContent = `${words.cat}: ${words.fallback}`;
        }
    }

    function render() {
        const story = SESAME_STORIES[action];
        const rows = story ? SESAME_STORY_ACTIONS : SESAME_CLASSIC_ACTIONS;
        const columns = story ? story.holds.length : 4;
        cat.dataset.action = action;
        cat.dataset.sheet = story ? 'stories' : 'classic';
        cat.style.setProperty('--sesame-x', `${x}px`);
        cat.style.setProperty('--sesame-facing', String(facing));
        const row = rows.indexOf(action);
        const column = story && reducedMotion?.matches ? story.still : frameIndex(action, elapsed);
        sprite.style.backgroundPosition = `${column * 100 / (columns - 1)}% ${row * 100 / (rows.length - 1)}%`;
        if (action === 'sleep') {
            // One smooth breath per four drawn frames, on the same pause-aware clock.
            const phase = elapsed * 2 * Math.PI / (4 * SESAME_FRAME_MS.sleep);
            sprite.style.setProperty('--sesame-breath-height', (1.03 - 0.07 * Math.cos(phase)).toFixed(4));
        }
        stage.dataset.paused = String(isPaused());
    }

    function tick(time) {
        frameRequest = null;
        if (isPaused()) return;
        const visibleDelta = previousTime === null ? 0 : Math.max(0, time - previousTime);
        const delta = Math.min(100, visibleDelta);
        previousTime = time;
        elapsed += delta;
        if (action === 'run' && !travelPaused()) {
            ({ x, facing } = advancePosition(x, facing, delta / 1000, maxX()));
        }
        // Hold and rest in foreground seconds. During a scene, use the sprite's
        // capped clock so a dropped frame cannot cut its final pose short.
        untilChange -= upcoming === null ? visibleDelta : delta;
        if (untilChange <= 0) advanceRoutine();
        render();
        schedule();
    }

    function schedule() {
        if (frameRequest === null && !isPaused() && win.requestAnimationFrame) {
            frameRequest = win.requestAnimationFrame(tick);
        }
    }

    function synchronize() {
        if (isPaused()) {
            if (frameRequest !== null) win.cancelAnimationFrame?.(frameRequest);
            frameRequest = null;
            previousTime = null;
        }
        render();
        schedule();
    }

    cat.addEventListener('click', () => {
        if (unavailable) return;
        upcoming = null;
        untilChange = SESAME_MANUAL_HOLD_MS;
        showAction(nextAction(action, storiesReady));
        previousTime = null;
        synchronize();
    });
    cat.addEventListener('pointerenter', () => { pointerOver = true; synchronize(); });
    cat.addEventListener('pointerleave', () => { pointerOver = false; synchronize(); });
    cat.addEventListener('pointerdown', () => { pointerActivatedFocus = true; keyboardFocused = false; synchronize(); });
    cat.addEventListener('pointerup', () => { pointerActivatedFocus = false; });
    cat.addEventListener('pointercancel', () => { pointerActivatedFocus = false; });
    cat.addEventListener('focus', () => {
        keyboardFocused = cat.matches?.(':focus-visible') ?? !pointerActivatedFocus;
        synchronize();
    });
    cat.addEventListener('keydown', () => { keyboardFocused = true; synchronize(); });
    cat.addEventListener('blur', () => {
        pointerActivatedFocus = false;
        keyboardFocused = false;
        synchronize();
    });
    doc.addEventListener('visibilitychange', synchronize);
    if (reducedMotion?.addEventListener) reducedMotion.addEventListener('change', synchronize);
    else reducedMotion?.addListener?.(synchronize);
    if (win.MutationObserver && doc.documentElement) {
        new win.MutationObserver(updateLabels).observe(doc.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    if (win.ResizeObserver) {
        new win.ResizeObserver(() => {
            x = Math.min(x, maxX());
            render();
        }).observe(stage);
    } else {
        win.addEventListener?.('resize', () => {
            x = Math.min(x, maxX());
            render();
        });
    }
    updateLabels();
    render();
    schedule();

    if (stage.dataset.sesameImage && win.Image) {
        const image = new win.Image();
        image.onerror = () => {
            unavailable = true;
            stage.dataset.unavailable = 'true';
            cat.disabled = true;
            updateLabels();
            synchronize();
        };
        image.src = stage.dataset.sesameImage;
    }
    // Opt in only after loading: a missing, slow or broken sheet never creates
    // invisible steps in the original click cycle.
    if (stage.dataset.sesameStoriesImage && win.Image) {
        const image = new win.Image();
        image.onload = () => { storiesReady = true; };
        image.src = stage.dataset.sesameStoriesImage;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { nextAction, advancePosition, frameIndex, initializeSesame };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => initializeSesame(document, window), { once: true });
    } else {
        initializeSesame(document, window);
    }
}

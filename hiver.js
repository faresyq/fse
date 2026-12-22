// ===== HIVER : neige, yétis et musique (accueil + page /agenda/) =====
// Dépend du canvas #snow-canvas et des éléments #winter-music / #winter-music-controls.
// Fonctions globales : startSnow(), stopSnow(), startWinterMusic(), stopWinterMusic().
// ===== NEIGE + CONGÈRES + PERSONNAGE AMÉLIORÉ =====
const snowCanvas = document.getElementById('snow-canvas');
const snowCtx = snowCanvas.getContext('2d');

let W = 0, H = 0;
let flakes = [];
let pile = [];
let pileCols = 180;
let colWidth = 1;
let maxPile = 150;

let snowAnimationId = null;
let lastTime = 0;

const PAL = {
    dad: { hat: '#0284C7', hat2: '#0369A1', sc: '#DC2626', sc2: '#FCA5A5', sc3: '#B91C1C', sc4: '#7F1D1D', tubA: '#FB923C', tubB: '#C2410C', tubS: '#7C2D12', blade: '#EF4444', bladeL: '#FCA5A5', bladeS: '#7F1D1D' },
    k1: { hat: '#16A34A', hat2: '#15803D', sc: '#EAB308', sc2: '#FEF08A', sc3: '#CA8A04', sc4: '#713F12', tubA: '#34D399', tubB: '#047857', tubS: '#064E3B', blade: '#3B82F6', bladeL: '#BFDBFE', bladeS: '#1E3A8A' },
    k2: { hat: '#7C3AED', hat2: '#6D28D9', sc: '#DB2777', sc2: '#FBCFE8', sc3: '#9D174D', sc4: '#500724', tubA: '#60A5FA', tubB: '#1D4ED8', tubS: '#1E3A8A', blade: '#F59E0B', bladeL: '#FDE68A', bladeS: '#78350F' }
};
function newYeti(sc, lane, pal, cap) {
    return {
        active: false, x: -150, dir: 1, walkPhase: 0, onSnow: false, st: 'enter', t: 0, bx: 0, gap: 34,
        wheel: 0, lastBx: 0, walking: false, hands: true, ang: -0.12, bt: -0.2, crouch: 0, carry: 0,
        load: 0, loadShown: 0, scoops: 0, workX: 0, pendingLoad: 0, bitten: false, pellets: false,
        loaded: false, wait: 0, sc, lane, pal, cap
    };
}
// Le père (character) + ses deux enfants, plus petits et plus en retrait
const character = Object.assign(newYeti(1, 0, PAL.dad, 7), { nextSpawn: 3500, spawnTimer: 0 });
const kids = [newYeti(0.62, -9, PAL.k1, 5), newYeti(0.58, -17, PAL.k2, 5)];
const yetis = [character, ...kids];
let chunks = [];

let puffs = [];
let clearedMask = [];

function resizeSnowCanvas() {
    W = window.innerWidth;
    H = window.innerHeight;
    snowCanvas.width = W;
    snowCanvas.height = H;
    colWidth = W / pileCols;

    const newPile = new Array(pileCols).fill(0);
    const newMask = new Array(pileCols).fill(0);
    const oldLen = pile.length;
    for (let i = 0; i < pileCols; i++) {
        const src = Math.floor(i * oldLen / pileCols);
        newPile[i] = oldLen ? pile[src] : 0;
        if (clearedMask.length) {
            const msrc = Math.floor(i * clearedMask.length / pileCols);
            newMask[i] = clearedMask[msrc] || 0;
        }
    }
    pile = newPile;
    clearedMask = newMask;
}
// Perf : le canvas n'est alloué que quand la neige tourne, et le redimensionnement est groupé
let resizeTimer = null;
window.addEventListener('resize', () => {
    if (!snowAnimationId) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (snowCanvas.width === window.innerWidth && snowCanvas.height === window.innerHeight) return;
        resizeSnowCanvas();
        pileGradient = null;
    }, 120);
});

function createSnowflakes() {
    flakes = [];
    const count = Math.floor((W * H) / 6500);
    for (let i = 0; i < Math.min(Math.max(count, 110), 320); i++) {
        flakes.push({
            x: Math.random() * W,
            y: Math.random() * H,
            r: Math.random() * 2.9 + 1.0,
            vy: Math.random() * 1.8 + 0.8,
            vx: Math.random() * 0.8 - 0.4,
            opacity: Math.random() * 0.6 + 0.35
        });
    }
}

function pileHeightAt(x) {
    const idx = Math.max(0, Math.min(pileCols - 1, Math.floor(x / colWidth)));
    return pile[idx];
}

const kernel = [
    { d: 0, w: 1.0 },
    { d: -1, w: 0.65 },
    { d: 1, w: 0.65 },
    { d: -2, w: 0.35 },
    { d: 2, w: 0.35 },
    { d: -3, w: 0.15 },
    { d: 3, w: 0.15 }
];
let pileGradient = null;

function addSnowAt(x, amount) {
    const idx = Math.max(0, Math.min(pileCols - 1, Math.floor(x / colWidth)));
    for (const k of kernel) {
        const j = idx + k.d;
        if (j < 0 || j >= pileCols) continue;
        const cap = maxPile * (0.85 + 0.15 * Math.sin(j * 0.12));
        pile[j] = Math.min(cap, pile[j] + amount * k.w);
    }
}

function relaxPile() {
    for (let c = 1; c < pileCols - 1; c++) {
        const diffR = pile[c] - pile[c + 1];
        if (Math.abs(diffR) > 1.2) {
            const flow = diffR * 0.16;
            pile[c] -= flow;
            pile[c + 1] += flow;
        }
        const diffL = pile[c] - pile[c - 1];
        if (Math.abs(diffL) > 1.2) {
            const flow = diffL * 0.16;
            pile[c] -= flow;
            pile[c - 1] += flow;
        }
    }
}

const puffPool = [];
function spawnPuff(x, y, big) {
    const p = puffPool.pop() || {};
    p.x = x;
    p.y = y;
    p.vx = (Math.random() - 0.5) * 140;
    p.vy = -Math.random() * 110 - 30;
    p.r = big ? Math.random() * 3.5 + 2 : Math.random() * 2.6 + 1.2;
    p.life = 0.55 + Math.random() * 0.6;
    puffs.push(p);
}

function averagePile() {
    let sum = 0;
    for (let i = 0; i < pileCols; i++) sum += pile[i];
    return sum / pileCols;
}

function updateSnow(dt) {
    for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.vy * dt * 60;
        f.x += f.vx * dt * 60;

        if (f.x < -10) f.x = W + 10;
        if (f.x > W + 10) f.x = -10;

        const groundY = H - pileHeightAt(f.x);
        if (f.y >= groundY) {
            addSnowAt(f.x, 0.85 + f.r * 0.18);
            f.y = -10;
            f.x = Math.random() * W;
        }
    }

    relaxPile();

    const avg = averagePile();
    if (!yetis.some(y => y.active)) {
        character.spawnTimer += dt * 1000;
        if (character.spawnTimer >= character.nextSpawn && avg > 38) startShift(avg);
    } else {
        for (const y of yetis) if (y.active) updateYeti(y, dt);
    }

    for (let i = chunks.length - 1; i >= 0; i--) {
        const k = chunks[i];
        k.vy += 520 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        if (k.y >= k.ty) { spawnPuff(k.x, k.ty, false); chunks.splice(i, 1); }
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 210 * dt;
        if (p.life <= 0) {
            puffs[i] = puffs[puffs.length - 1];
            puffs.pop();
            if (puffPool.length < 300) puffPool.push(p);
        }
    }
}

function drawPile() {
    for (let c = 0; c < pileCols; c++) {
        if (clearedMask[c] > 0) {
            clearedMask[c] = Math.max(0, clearedMask[c] - 0.002);
        }
    }

    snowCtx.beginPath();
    snowCtx.moveTo(0, H);
    for (let c = 0; c < pileCols; c++) {
        const x = c * colWidth + colWidth / 2;
        const y = H - pile[c];
        snowCtx.lineTo(x, y);
    }
    snowCtx.lineTo(W, H);
    snowCtx.closePath();

    if (!pileGradient) {
        pileGradient = snowCtx.createLinearGradient(0, H - maxPile, 0, H);
        pileGradient.addColorStop(0, 'rgba(248, 250, 252, 0.97)');
        pileGradient.addColorStop(0.55, 'rgba(226, 232, 240, 0.95)');
        pileGradient.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
    }
    snowCtx.fillStyle = pileGradient;
    snowCtx.fill();

    snowCtx.beginPath();
    for (let c = 0; c < pileCols; c++) {
        const x = c * colWidth + colWidth / 2;
        const y = H - pile[c];
        if (c === 0) snowCtx.moveTo(x, y);
        else snowCtx.lineTo(x, y);
    }
    snowCtx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
    snowCtx.lineWidth = 2.2;
    snowCtx.lineJoin = 'round';
    snowCtx.stroke();

    snowCtx.beginPath();
    let drawing = false;
    for (let c = 0; c < pileCols; c++) {
        const x = c * colWidth + colWidth / 2;
        if (clearedMask[c] > 0.15) {
            const y = H - pile[c] + 1;
            if (!drawing) {
                snowCtx.moveTo(x, y);
                drawing = true;
            } else {
                snowCtx.lineTo(x, y);
            }
        } else {
            drawing = false;
        }
    }
    snowCtx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    snowCtx.lineWidth = 3;
    snowCtx.stroke();
}

// ===== PERSONNAGE AMÉLIORÉ (visuel uniquement, pas agrandi) =====
// ===== YÉTI : pelle + brouette (le père + ses enfants) =====
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

function setSt(c, name) {
    c.st = name; c.t = 0; c.bitten = false; c.pellets = false; c.loaded = false;
}

// Beaucoup de neige => les enfants viennent aider. Chacun travaille dans sa propre bande de l'écran.
function startShift(avg) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const bandes = Math.max(1, Math.floor(W / 340));
    const n = 1 + Math.min(avg > 85 ? 2 : (avg > 58 ? 1 : 0), bandes - 1);
    chunks.length = 0;
    character.spawnTimer = 0;
    for (let i = 0; i < n; i++) {
        const c = yetis[i], j = n - 1 - i;
        const off = 40 + j * 340 + Math.random() * 30;
        startYeti(c, dir, dir === 1 ? off : W - off, i * 2.6);
    }
}

function startYeti(c, dir, workX, wait) {
    c.dir = dir;
    c.x = dir === 1 ? -150 : W + 150;
    c.workX = workX;
    c.bx = c.x + dir * 34 * c.sc;
    c.lastBx = c.bx;
    c.load = 0; c.loadShown = 0; c.scoops = 0; c.carry = 0; c.crouch = 0; c.wheel = 0;
    c.wait = wait; c.active = true; c.walkPhase = 0;
    setSt(c, 'enter');
}

function yetiBite(c) {
    const sc = c.sc, centre = c.x + c.dir * 66 * sc;
    let area = 0;
    for (let i = 0; i < pileCols; i++) {
        const cx = i * colWidth + colWidth / 2, dx = Math.abs(cx - centre);
        if (dx > 26 * sc || pile[i] <= 0) continue;
        const f = dx <= 16 * sc ? 1 : (26 * sc - dx) / (10 * sc);
        const rem = pile[i] * f * 0.96;
        area += rem * colWidth;
        pile[i] -= rem;
        clearedMask[i] = 1;
        if (Math.random() < 0.5) spawnPuff(cx, H - pile[i] - 6, Math.random() < 0.4);
    }
    c.pendingLoad = Math.min(1.1, Math.max(0.35, area / (2200 * sc * sc))) / c.cap;
    c.bitten = true;
}

function yetiPellets(c) {
    const d = c.dir, sc = c.sc, by = H - 2 - c.lane;
    for (let i = 0; i < 9; i++) {
        chunks.push({
            x: c.x + d * (72 + Math.random() * 16) * sc, y: by - (50 - Math.random() * 6) * sc,
            vx: d * (8 + Math.random() * 30) * sc, vy: -20 + Math.random() * 30,
            r: (2 + Math.random() * 2.6) * Math.max(0.7, sc), ty: by - (30 + c.loadShown * 10) * sc
        });
    }
    c.pellets = true;
}

function updateYeti(c, dt) {
    if (c.wait > 0) { c.wait -= dt; return; }
    const d = c.dir, sc = c.sc;
    c.t += dt;
    c.walking = false;
    c.onSnow = pileHeightAt(c.x) > 8;
    switch (c.st) {
        case 'enter':
            c.x += d * 95 * dt; c.bx = c.x + d * 34 * sc; c.walking = true;
            if (d === 1 ? c.x >= c.workX : c.x <= c.workX) setSt(c, 'setup');
            break;
        case 'setup': {
            const p = Math.min(1, c.t / 0.6);
            c.bx = c.x + d * (34 + 22 * ease(p)) * sc;
            if (p >= 1) setSt(c, 'dig');
            break;
        }
        case 'dig':
            if (!c.bitten && c.t >= 0.7) yetiBite(c);
            if (c.t >= 0.85) setSt(c, 'lift');
            break;
        case 'lift':
            if (c.t >= 0.6) setSt(c, 'dump');
            break;
        case 'dump':
            if (!c.pellets && c.t >= 0.12) yetiPellets(c);
            if (!c.loaded && c.t >= 0.45) { c.load += c.pendingLoad; c.loaded = true; }
            if (c.t >= 0.7) {
                c.scoops++;
                const bord = d === 1 ? c.x > W * 0.86 : c.x < W * 0.14;
                setSt(c, c.load >= 1 || c.scoops >= 9 || bord ? 'grab' : 'step');
            }
            break;
        case 'step':
            c.x += d * (44 * sc / 0.7) * dt; c.bx = c.x + d * 56 * sc; c.walking = true;
            if (c.t >= 0.7) setSt(c, 'dig');
            break;
        case 'grab':
            c.x += d * (22 * sc / 0.6) * dt; c.walking = true;
            if (c.t >= 0.6) setSt(c, 'exit');
            break;
        case 'exit':
            c.x += d * 80 * dt; c.bx = c.x + d * 34 * sc; c.walking = true;
            if ((d === 1 && c.x > W + 150) || (d === -1 && c.x < -150)) {
                c.active = false;
                if (!yetis.some(y => y.active)) {
                    character.spawnTimer = 0;
                    character.nextSpawn = 4500 + Math.random() * 3500;
                }
            }
            break;
    }
    if (c.walking) c.walkPhase += dt * 11.5 / Math.sqrt(sc) * (c.onSnow ? 0.85 : 1.0);
    c.gap = (c.bx - c.x) * d / sc;
    c.wheel += (c.bx - c.lastBx) * d / (11 * sc);
    c.lastBx = c.bx;
    c.loadShown += (c.load - c.loadShown) * Math.min(1, dt * 5);

    // pose des bras / de la pelle
    let a = -0.12, b = -0.2, cr = 0, ca = 0;
    c.hands = false;
    const t = c.t;
    if (c.st === 'dig') {
        const p = Math.min(1, t / 0.85);
        if (p < 0.45) { const q = ease(p / 0.45); a = lerp(-0.12, 0.74, q); b = lerp(-0.2, -0.62, q); cr = lerp(0, 5, q); }
        else { const q = ease((p - 0.45) / 0.55); a = 0.74 + 0.1 * q; b = lerp(-0.62, -0.12, q); cr = lerp(5, 3, q); if (p > 0.8) ca = 1; }
    } else if (c.st === 'lift') {
        const q = ease(Math.min(1, t / 0.6)); a = lerp(0.84, -0.1, q); b = lerp(-0.12, -0.05, q); cr = lerp(3, 0, q); ca = 1;
    } else if (c.st === 'dump') {
        const p = Math.min(1, t / 0.7); a = -0.1;
        if (p < 0.5) { const q = ease(p / 0.5); b = lerp(-0.05, 0.95, q); ca = q < 0.35 ? 1 : Math.max(0, 1 - (q - 0.35) / 0.4); }
        else { b = lerp(0.95, -0.2, ease((p - 0.5) / 0.5)); }
    } else if (c.st === 'setup') {
        a = lerp(0.9, -0.12, ease(Math.min(1, t / 0.6)));
    } else if (c.st !== 'step') {
        c.hands = true;
    }
    c.ang = a; c.bt = b; c.crouch = cr; c.carry = ca;
}

function drawBarrow(c, baseY) {
    const lf = Math.max(0, c.loadShown), p = c.pal;
    const hop = c.walking ? Math.abs(Math.sin(c.walkPhase)) * 1.4 * c.sc : 0;
    const g = snowCtx;
    g.save();
    g.translate(c.bx, baseY - hop);
    g.scale(c.dir * c.sc, c.sc);
    g.fillStyle = 'rgba(2, 6, 23, 0.3)';
    g.beginPath(); g.ellipse(40, 0, 42, 5, 0, 0, Math.PI * 2); g.fill();
    g.lineCap = 'round';
    g.strokeStyle = p.tubS; g.lineWidth = 4;
    g.beginPath(); g.moveTo(26, -14); g.lineTo(24, 0); g.stroke();
    g.strokeStyle = '#92400E'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, -26); g.lineTo(30, -17); g.stroke();
    g.strokeStyle = '#B45309'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(1, -27.2); g.lineTo(29, -19); g.stroke();
    g.save(); g.translate(60, -11); g.rotate(c.wheel);
    g.fillStyle = '#1E293B'; g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#94A3B8'; g.beginPath(); g.arc(0, 0, 6.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#475569'; g.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * 6.5, Math.sin(an) * 6.5); g.stroke(); }
    g.fillStyle = '#E2E8F0'; g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill();
    g.restore();
    const tub = g.createLinearGradient(0, -41, 0, -13);
    tub.addColorStop(0, p.tubA); tub.addColorStop(1, p.tubB);
    g.fillStyle = tub; g.strokeStyle = p.tubS; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(14, -34); g.lineTo(60, -41); g.quadraticCurveTo(66, -26, 54, -15);
    g.lineTo(24, -13); g.quadraticCurveTo(14, -22, 14, -34); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.beginPath(); g.roundRect(20, -30, 28, 3, 1.5); g.fill();
    g.save(); g.translate(37, -38); g.rotate(-0.15);
    g.fillStyle = p.tubS; g.beginPath(); g.ellipse(0, 0, 22, 4.6, 0, 0, Math.PI * 2); g.fill();
    if (lf > 0.01) {
        g.fillStyle = '#F1F5F9';
        g.beginPath(); g.ellipse(0, -0.5, 5 + 17 * lf, 1.2 + 3.2 * lf, 0, 0, Math.PI * 2); g.fill();
        if (lf > 0.25) {
            const k = (lf - 0.25) / 0.75, h = k * 17, rx = 19 * (0.55 + 0.45 * k);
            const heap = g.createLinearGradient(0, -h, 0, 0);
            heap.addColorStop(0, '#FFFFFF'); heap.addColorStop(1, '#E2E8F0');
            g.fillStyle = heap;
            g.beginPath(); g.moveTo(-rx, -0.5); g.quadraticCurveTo(0, -0.5 - h * 1.9, rx, -0.5); g.closePath(); g.fill();
            g.fillStyle = '#FFFFFF';
            g.beginPath(); g.arc(-rx * 0.35, -h * 0.55, 2.2, 0, Math.PI * 2); g.arc(rx * 0.3, -h * 0.4, 1.8, 0, Math.PI * 2); g.fill();
        }
    }
    g.restore();
    // pelle rangée dans la brouette (poignée en D qui dépasse)
    if (!(c.st === 'setup' || c.st === 'dig' || c.st === 'lift' || c.st === 'dump' || c.st === 'step')) {
        g.strokeStyle = '#78350F'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(34, -37); g.lineTo(8, -56); g.stroke();
        g.lineWidth = 3;
        g.beginPath(); g.arc(5, -61, 5.5, Math.PI * 0.55, Math.PI * 2.45); g.stroke();
    }
    g.restore();
}

function drawArms(c, bodyY) {
    const g = snowCtx, sx = 16, sy = bodyY + 2, p = c.pal;
    const bras = len => {
        const gr = g.createLinearGradient(0, -6, 0, 6);
        gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#94A3B8');
        g.fillStyle = gr; g.strokeStyle = '#64748B'; g.lineWidth = 1.8;
        g.beginPath(); g.roundRect(0, -6, len, 12, 6); g.fill(); g.stroke();
        g.fillStyle = '#475569'; g.beginPath(); g.arc(len - 2, 0, 5, 0, Math.PI * 2); g.fill();
    };
    const atteindre = (x0, y0, x1, y1) => {
        g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0));
        bras(Math.hypot(x1 - x0, y1 - y0) + 2); g.restore();
    };
    if (c.hands) {
        atteindre(-14, bodyY - 3, c.gap - 1, -25);
        atteindre(sx, sy, c.gap + 4, -26);
        return;
    }
    g.save(); g.translate(sx, sy); g.rotate(c.ang);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // manche en bois + poignée en D
    g.strokeStyle = '#78350F'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(2, 0); g.lineTo(50, 0); g.stroke();
    g.strokeStyle = '#B45309'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(3, -0.9); g.lineTo(49, -0.9); g.stroke();
    g.strokeStyle = '#78350F'; g.lineWidth = 3.2;
    g.beginPath(); g.arc(1, -6, 6, Math.PI * 0.55, Math.PI * 2.45); g.stroke();
    // douille + lame (profil : fond, rebord arrière relevé, lèvre avant)
    g.save(); g.translate(48, 0); g.rotate(c.bt);
    g.fillStyle = '#475569'; g.beginPath(); g.roundRect(-2, -3.5, 9, 7, 2); g.fill();
    const lg = g.createLinearGradient(0, -11, 0, 5);
    lg.addColorStop(0, p.bladeL); lg.addColorStop(0.4, p.blade); lg.addColorStop(1, p.blade);
    g.fillStyle = lg; g.strokeStyle = p.bladeS; g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(1, -11); g.lineTo(6, -11); g.lineTo(7, -2.5); g.lineTo(29, -2.5);
    g.quadraticCurveTo(36, -4, 35, 1.5); g.lineTo(29, 5); g.lineTo(1, 5); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(9, 0); g.lineTo(28, 0); g.stroke();
    if (c.carry > 0.02) {
        const k = c.carry;
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.ellipse(18, -3.5, 11 * k + 1, 6.5 * k + 0.5, 0, Math.PI, 0); g.fill();
        g.fillStyle = '#E2E8F0';
        g.beginPath(); g.arc(13, -8 * k - 2, 2.6 * k, 0, Math.PI * 2); g.arc(23, -6 * k - 2, 2.1 * k, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // bras arrière sur la poignée, bras avant sur le manche
    g.strokeStyle = '#64748B'; g.lineWidth = 10.5;
    g.beginPath(); g.moveTo(-12, 9); g.lineTo(2, -3); g.stroke();
    g.strokeStyle = '#E2E8F0'; g.lineWidth = 7.5;
    g.beginPath(); g.moveTo(-12, 9); g.lineTo(2, -3); g.stroke();
    g.fillStyle = '#475569'; g.beginPath(); g.arc(2.5, -4, 4.5, 0, Math.PI * 2); g.fill();
    bras(28);
    g.restore();
}

function drawChunks() {
    snowCtx.fillStyle = '#FFFFFF';
    for (const k of chunks) { snowCtx.beginPath(); snowCtx.arc(k.x, k.y, k.r, 0, Math.PI * 2); snowCtx.fill(); }
}

function drawYetis() {
    // du plus lointain au plus proche : les enfants passent « derrière » leur père
    for (let i = yetis.length - 1; i >= 0; i--) if (yetis[i].active && yetis[i].wait <= 0) drawCharacter(yetis[i]);
}

function drawCharacter(c) {
    if (!c.active) return;

    const x = c.x;
    const baseY = H - 2 - c.lane;
    const phase = c.walkPhase;
    drawBarrow(c, baseY);

    // Cycle de marche
    const wk = c.walking ? 1 : 0;
    const stepL = Math.sin(phase) * wk;
    const stepR = Math.sin(phase + Math.PI) * wk;
    const liftL = Math.max(0, Math.cos(phase)) * 7 * wk;
    const liftR = Math.max(0, Math.cos(phase + Math.PI)) * 7 * wk;
    const bob = Math.abs(Math.sin(phase)) * 3.5 * wk;
    const sway = Math.sin(phase) * 0.02 * wk;
    const headBob = wk ? Math.sin(phase * 2) * 1.4 : Math.sin(performance.now() / 450) * 0.8;
    const lean = c.hands ? 0.07 : (c.st === 'dig' ? 0.09 : (wk ? -0.04 : 0.02));

    snowCtx.save();
    snowCtx.translate(x, baseY);
    snowCtx.scale(c.dir * c.sc, c.sc);

    // Ombre au sol
    snowCtx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    snowCtx.beginPath();
    snowCtx.ellipse(0, 0, 32, 7, 0, 0, Math.PI * 2);
    snowCtx.fill();

    snowCtx.rotate(lean + sway);

    // ===== JAMBES =====
    // Jambe arrière
    snowCtx.save();
    snowCtx.translate(-8 + stepR * 6, -12 - liftR * 0.55);
    const legGradBack = snowCtx.createLinearGradient(0, 0, 0, 20);
    legGradBack.addColorStop(0, '#64748B');
    legGradBack.addColorStop(1, '#475569');
    snowCtx.fillStyle = legGradBack;
    snowCtx.strokeStyle = '#334155';
    snowCtx.lineWidth = 1.4;
    snowCtx.beginPath();
    snowCtx.roundRect(-7, 0, 14, 18, 7);
    snowCtx.fill();
    snowCtx.stroke();
    snowCtx.fillStyle = '#1E293B';
    snowCtx.beginPath();
    snowCtx.ellipse(3 + stepR * 2, 17, 10, 5, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.restore();

    // Jambe avant
    snowCtx.save();
    snowCtx.translate(8 + stepL * 7, -12 - liftL * 0.65);
    const legGradFront = snowCtx.createLinearGradient(0, 0, 0, 20);
    legGradFront.addColorStop(0, '#CBD5E1');
    legGradFront.addColorStop(1, '#94A3B8');
    snowCtx.fillStyle = legGradFront;
    snowCtx.strokeStyle = '#475569';
    snowCtx.lineWidth = 1.4;
    snowCtx.beginPath();
    snowCtx.roundRect(-7, 0, 14, 18, 7);
    snowCtx.fill();
    snowCtx.stroke();
    snowCtx.fillStyle = '#0F172A';
    snowCtx.beginPath();
    snowCtx.ellipse(3 + stepL * 2, 17, 10.5, 5, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.restore();

    // ===== CORPS (fourrure dense) =====
    const bodyY = -46 - bob + c.crouch;
    const bodyGrad = snowCtx.createRadialGradient(-8, bodyY - 10, 4, 0, bodyY, 34);
    bodyGrad.addColorStop(0, '#FFFFFF');
    bodyGrad.addColorStop(0.5, '#F1F5F9');
    bodyGrad.addColorStop(0.85, '#CBD5E1');
    bodyGrad.addColorStop(1, '#94A3B8');

    snowCtx.fillStyle = bodyGrad;
    snowCtx.strokeStyle = '#64748B';
    snowCtx.lineWidth = 2;
    snowCtx.beginPath();
    snowCtx.ellipse(0, bodyY, 26, 28, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.stroke();

    // Touffes de fourrure
    snowCtx.fillStyle = '#F8FAFC';
    const tuftAngles = [-2.4, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.4];
    tuftAngles.forEach((ang, i) => {
        const fx = Math.cos(ang) * 26;
        const fy = bodyY + Math.sin(ang) * 20;
        const tuftSize = 4 + (i % 3) * 0.8;
        snowCtx.beginPath();
        snowCtx.arc(fx, fy, tuftSize, 0, Math.PI * 2);
        snowCtx.fill();
    });

    // Reflet ventre
    snowCtx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    snowCtx.beginPath();
    snowCtx.ellipse(-5, bodyY + 8, 14, 10, 0, 0, Math.PI * 2);
    snowCtx.fill();

    // ===== TÊTE =====
    const headY = bodyY - 30 + headBob;
    const headGrad = snowCtx.createRadialGradient(-3, headY - 5, 3, 4, headY, 20);
    headGrad.addColorStop(0, '#FFFFFF');
    headGrad.addColorStop(0.6, '#F1F5F9');
    headGrad.addColorStop(1, '#CBD5E1');

    snowCtx.fillStyle = headGrad;
    snowCtx.strokeStyle = '#64748B';
    snowCtx.lineWidth = 2;
    snowCtx.beginPath();
    snowCtx.ellipse(4, headY, 18, 17, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.stroke();

    // Oreilles avec intérieur rose
    snowCtx.fillStyle = '#CBD5E1';
    snowCtx.strokeStyle = '#64748B';
    snowCtx.lineWidth = 1.5;
    snowCtx.beginPath();
    snowCtx.arc(-10, headY - 11, 5.5, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.stroke();
    snowCtx.beginPath();
    snowCtx.arc(13, headY - 13, 5, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.stroke();
    snowCtx.fillStyle = '#FBCFE8';
    snowCtx.beginPath();
    snowCtx.arc(-10, headY - 11, 2.5, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.beginPath();
    snowCtx.arc(13, headY - 13, 2.2, 0, Math.PI * 2);
    snowCtx.fill();

    // Zone claire du visage
    snowCtx.fillStyle = '#F8FAFC';
    snowCtx.beginPath();
    snowCtx.ellipse(9, headY + 2, 11, 9, 0, 0, Math.PI * 2);
    snowCtx.fill();

    // Œil gauche
    snowCtx.fillStyle = '#FFFFFF';
    snowCtx.beginPath();
    snowCtx.ellipse(6, headY - 1, 3.5, 3.8, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.fillStyle = '#0F172A';
    snowCtx.beginPath();
    snowCtx.arc(6.5, headY - 1, 2.4, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.fillStyle = '#FFFFFF';
    snowCtx.beginPath();
    snowCtx.arc(7.2, headY - 1.7, 0.9, 0, Math.PI * 2);
    snowCtx.fill();

    // Œil droit
    snowCtx.fillStyle = '#FFFFFF';
    snowCtx.beginPath();
    snowCtx.ellipse(14, headY - 1, 3.5, 3.8, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.fillStyle = '#0F172A';
    snowCtx.beginPath();
    snowCtx.arc(14.5, headY - 1, 2.4, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.fillStyle = '#FFFFFF';
    snowCtx.beginPath();
    snowCtx.arc(15.2, headY - 1.7, 0.9, 0, Math.PI * 2);
    snowCtx.fill();

    // Sourcils
    snowCtx.strokeStyle = '#475569';
    snowCtx.lineWidth = 2;
    snowCtx.lineCap = 'round';
    snowCtx.beginPath();
    snowCtx.moveTo(2, headY - 6);
    snowCtx.lineTo(8, headY - 4.5);
    snowCtx.moveTo(18, headY - 6);
    snowCtx.lineTo(12, headY - 4.5);
    snowCtx.stroke();

    // Nez
    snowCtx.fillStyle = '#1E293B';
    snowCtx.beginPath();
    snowCtx.ellipse(12, headY + 4, 3.2, 2.4, 0, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.fillStyle = 'rgba(255,255,255,0.4)';
    snowCtx.beginPath();
    snowCtx.ellipse(11, headY + 3, 1.2, 0.8, 0, 0, Math.PI * 2);
    snowCtx.fill();

    // Bouche souriante
    snowCtx.strokeStyle = '#475569';
    snowCtx.lineWidth = 1.8;
    snowCtx.beginPath();
    snowCtx.arc(12, headY + 8, 4, 0.1 * Math.PI, 0.9 * Math.PI);
    snowCtx.stroke();

    // Joues roses
    snowCtx.fillStyle = 'rgba(244, 114, 182, 0.4)';
    snowCtx.beginPath();
    snowCtx.arc(3, headY + 5, 2.5, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.beginPath();
    snowCtx.arc(17, headY + 5, 2.5, 0, Math.PI * 2);
    snowCtx.fill();

    // ===== BONNET EN LAINE =====
    snowCtx.fillStyle = c.pal.hat;
    snowCtx.beginPath();
    snowCtx.arc(4, headY - 10, 16, Math.PI, 0);
    snowCtx.fill();
    snowCtx.fillStyle = c.pal.hat2;
    snowCtx.beginPath();
    snowCtx.roundRect(-12, headY - 12, 32, 6, 3);
    snowCtx.fill();
    // Pompon
    snowCtx.fillStyle = '#F8FAFC';
    snowCtx.beginPath();
    snowCtx.arc(4, headY - 26, 5, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.strokeStyle = '#CBD5E1';
    snowCtx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        snowCtx.beginPath();
        snowCtx.moveTo(4 + Math.cos(ang) * 2, headY - 26 + Math.sin(ang) * 2);
        snowCtx.lineTo(4 + Math.cos(ang) * 4.5, headY - 26 + Math.sin(ang) * 4.5);
        snowCtx.stroke();
    }

    // ===== ÉCHARPE ROUGE À RAYURES =====
    snowCtx.fillStyle = c.pal.sc;
    snowCtx.beginPath();
    snowCtx.roundRect(-16, bodyY - 16, 32, 10, 5);
    snowCtx.fill();
    snowCtx.fillStyle = c.pal.sc2;
    snowCtx.fillRect(-14, bodyY - 14, 5, 6);
    snowCtx.fillRect(-3, bodyY - 14, 5, 6);
    snowCtx.fillRect(8, bodyY - 14, 5, 6);

    // Pan qui flotte
    snowCtx.save();
    snowCtx.translate(-12, bodyY - 10);
    snowCtx.rotate(-0.3 + Math.sin(phase) * 0.15);
    snowCtx.fillStyle = c.pal.sc3;
    snowCtx.beginPath();
    snowCtx.roundRect(-9, 0, 10, 26, 5);
    snowCtx.fill();
    snowCtx.fillStyle = c.pal.sc2;
    snowCtx.fillRect(-8, 4, 8, 3);
    snowCtx.fillRect(-8, 12, 8, 3);
    snowCtx.fillRect(-8, 20, 8, 3);
    snowCtx.strokeStyle = c.pal.sc4;
    snowCtx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
        snowCtx.beginPath();
        snowCtx.moveTo(-8 + i * 2.2, 26);
        snowCtx.lineTo(-8 + i * 2.2, 30);
        snowCtx.stroke();
    }
    snowCtx.restore();

    drawArms(c, bodyY);

    snowCtx.restore();
}

// Cartes de la section Parti (« Qui sommes-nous ? », Groupe SEC, classement) :
// la neige et les yétis passent derrière pour que les textes et les chiffres restent lisibles.
let zonesNeige = null;

function drawSnow() {
    snowCtx.clearRect(0, 0, W, H);

    if (!zonesNeige) zonesNeige = document.querySelectorAll('#parti .about-card, #parti .partis-bloc');
    let masque = false;
    const rects = [];
    for (const z of zonesNeige) {
        const r = z.getBoundingClientRect();
        if (r.width && r.height && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W) rects.push(r);
    }
    if (rects.length) {
        // evenodd : on garde tout l'écran sauf l'intérieur des cartes
        snowCtx.save();
        snowCtx.beginPath();
        snowCtx.rect(0, 0, W, H);
        for (const r of rects) snowCtx.rect(r.left, r.top, r.width, r.height);
        snowCtx.clip('evenodd');
        masque = true;
    }

    snowCtx.fillStyle = '#ffffff';
    for (const f of flakes) {
        snowCtx.globalAlpha = f.opacity;
        snowCtx.beginPath();
        snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        snowCtx.fill();
    }
    snowCtx.globalAlpha = 1;

    drawPile();

    for (const p of puffs) {
        snowCtx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
        snowCtx.fillStyle = '#E2E8F0';
        snowCtx.beginPath();
        snowCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        snowCtx.fill();
    }
    snowCtx.globalAlpha = 1;

    drawYetis();
    drawChunks();

    if (masque) snowCtx.restore();
}

function loopSnow(time) {
    if (!lastTime) lastTime = time;
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;

    updateSnow(dt);
    drawSnow();

    snowAnimationId = requestAnimationFrame(loopSnow);
}

function startSnow() {
    if (!W || !H || !snowCanvas.width || !snowCanvas.height) { resizeSnowCanvas(); pileGradient = null; }
    if (!flakes.length) createSnowflakes();
    if (!pile.length) pile = new Array(pileCols).fill(0);
    if (!clearedMask.length) clearedMask = new Array(pileCols).fill(0);
    if (!snowAnimationId) {
        lastTime = 0;
        snowAnimationId = requestAnimationFrame(loopSnow);
    }
}

function stopSnow() {
    if (snowAnimationId) {
        cancelAnimationFrame(snowAnimationId);
        snowAnimationId = null;
    }
    snowCtx.clearRect(0, 0, W, H);
    flakes = [];
    pile = [];
    clearedMask = [];
    puffs = [];
    chunks.length = 0;
    yetis.forEach(y => { y.active = false; });
    character.active = false;
    character.spawnTimer = 0;
    // Perf : libère la mémoire du canvas plein écran
    snowCanvas.width = 0;
    snowCanvas.height = 0;
    pileGradient = null;
}

// Perf : met la neige en pause quand l'onglet est caché, puis la reprend au retour
let neigeEnPause = false;
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        if (snowAnimationId) {
            cancelAnimationFrame(snowAnimationId);
            snowAnimationId = null;
            neigeEnPause = true;
        }
    } else if (neigeEnPause) {
        neigeEnPause = false;
        if (document.documentElement.getAttribute('data-theme') === 'winter') startSnow();
    }
});

// ===== MUSIQUE D'HIVER (fichier local + 3 boutons) =====
(function () {
    const audio = document.getElementById('winter-music');
    const muteBtn = document.getElementById('music-mute');
    const volDownBtn = document.getElementById('music-vol-down');
    const volUpBtn = document.getElementById('music-vol-up');
    const volLabel = document.getElementById('music-vol-label');

    const state = { muted: true, volume: 0.7, wanted: false };

    function updateUI() {
        if (!muteBtn || !volLabel) return;
        if (state.muted || state.volume === 0) {
            muteBtn.textContent = '🔇';
            volLabel.textContent = 'Muet';
        } else {
            muteBtn.textContent = '🔊';
            volLabel.textContent = Math.round(state.volume * 100) + '%';
        }
    }

    function applyAudio() {
        if (!audio) return;
        audio.volume = state.volume;
        audio.muted = state.muted;
        if (!state.muted && state.wanted && audio.paused) {
            audio.play().catch(() => {});
        }
        updateUI();
    }

    function startMusic() {
        state.wanted = true;
        state.muted = true;
        if (audio) {
            audio.muted = true;
            audio.volume = state.volume;
            audio.play().catch(() => {});
        }
        updateUI();
    }

    function stopMusic() {
        state.wanted = false;
        if (!audio) return;
        audio.pause();
        try { audio.currentTime = 0; } catch (e) {}
    }

    window.startWinterMusic = startMusic;
    window.stopWinterMusic = stopMusic;

    if (muteBtn) {
        muteBtn.addEventListener('click', function () {
            state.muted = !state.muted;
            if (!state.muted && state.volume === 0) state.volume = 0.5;
            applyAudio();
        });
    }

    if (volDownBtn) {
        volDownBtn.addEventListener('click', function () {
            state.volume = Math.max(0, Math.round((state.volume - 0.1) * 10) / 10);
            if (state.volume === 0) state.muted = true;
            applyAudio();
        });
    }

    if (volUpBtn) {
        volUpBtn.addEventListener('click', function () {
            if (state.muted && state.volume === 0) {
                state.volume = 0.5;
            } else {
                state.volume = Math.min(1, Math.round((state.volume + 0.1) * 10) / 10);
            }
            state.muted = false;
            applyAudio();
        });
    }

    if (document.documentElement.getAttribute('data-theme') === 'winter') {
        startMusic();
    }

    updateUI();
})();

// ===== HIVER — YÉTIS : pelle, brouette et déneigement de chaque bande de l'écran =====
// Dépend de hiver-neige.js chargé avant (snowCtx, pile, clearedMask, solY, W, colWidth, pileCols, spawnPuff, pileHeightAt).
// Fournit à la neige : yetis, character, chunks, yetisAuTravail(), majYetis(), majApparitionYetis(),
// reinitialiserYetis(), redimensionnerYetis(), drawYetis(), drawChunks().
const SEUIL_YETIS = 13;  // hauteur moyenne (px) à partir de laquelle les yétis viennent déblayer

const PAL = {
    dad: { hat: '#0284C7', hat2: '#0369A1', sc: '#DC2626', sc2: '#FCA5A5', sc3: '#B91C1C', sc4: '#7F1D1D', tubA: '#FB923C', tubB: '#C2410C', tubS: '#7C2D12', blade: '#EF4444', bladeL: '#FCA5A5', bladeS: '#7F1D1D' },
    k1: { hat: '#16A34A', hat2: '#15803D', sc: '#EAB308', sc2: '#FEF08A', sc3: '#CA8A04', sc4: '#713F12', tubA: '#34D399', tubB: '#047857', tubS: '#064E3B', blade: '#3B82F6', bladeL: '#BFDBFE', bladeS: '#1E3A8A' },
    k2: { hat: '#7C3AED', hat2: '#6D28D9', sc: '#DB2777', sc2: '#FBCFE8', sc3: '#9D174D', sc4: '#500724', tubA: '#60A5FA', tubB: '#1D4ED8', tubS: '#1E3A8A', blade: '#F59E0B', bladeL: '#FDE68A', bladeS: '#78350F' }
};
function newYeti(sc, lane, pal, cap) {
    return {
        active: false, x: -150, dir: 1, walkPhase: 0, onSnow: false, st: 'enter', t: 0, bx: 0, gap: 34,
        wheel: 0, lastBx: 0, walking: false, hands: true, ang: -0.12, bt: -0.2, crouch: 0, carry: 0,
        load: 0, loadShown: 0, scoops: 0, workX: 0, finX: 0, maxScoops: 0, pendingLoad: 0, bitten: false, pellets: false,
        loaded: false, wait: 0, sc, lane, pal, cap
    };
}
// Le père (character) + ses deux enfants, plus petits et plus en retrait
const character = Object.assign(newYeti(1, 0, PAL.dad, 7), { nextSpawn: 3500, spawnTimer: 0 });
const kids = [newYeti(0.62, -9, PAL.k1, 5), newYeti(0.58, -17, PAL.k2, 5)];
const yetis = [character, ...kids];
let chunks = [];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
// Durées d'un coup de pelle (secondes), partagées par la machine à états et la pose des bras.
const T_SETUP = 0.45, T_DIG = 0.6, T_LIFT = 0.4, T_DUMP = 0.5, T_STEP = 0.5, T_GRAB = 0.5;

function setSt(c, name) {
    c.st = name; c.t = 0; c.bitten = false; c.pellets = false; c.loaded = false;
}

// ----- Suivi d'une équipe, appelé par la neige à chaque image -----
function yetisAuTravail() {
    return yetis.some(y => y.active);
}
function majYetis(dt) {
    for (const y of yetis) if (y.active) updateYeti(y, dt);
}
// Quand aucune équipe ne travaille (et que le camion ne passe pas) : décide de l'arrivée des yétis.
function majApparitionYetis(dt, avg, camionRoule) {
    if (camionRoule) return;
    character.spawnTimer += dt * 1000;
    if (character.spawnTimer >= character.nextSpawn && avg > SEUIL_YETIS) startShift();
}
// Fin du thème Hiver : tout le monde rentre.
function reinitialiserYetis() {
    chunks.length = 0;
    yetis.forEach(y => { y.active = false; });
    character.active = false;
    character.spawnTimer = 0;
}
// Après un redimensionnement : un yéti en plein travail garde la même portion d'écran.
function redimensionnerYetis(r) {
    yetis.forEach(y => {
        if (!y.active) return;
        y.x *= r; y.workX *= r; y.finX *= r; y.bx *= r; y.lastBx *= r;
    });
}

// Chaque yéti déblaie toute sa bande, jusqu'au bout, bords de l'écran compris : la neige ne s'accumule plus.
// Un seul yéti sur mobile, deux sur écran moyen, trois sur grand écran.
function startShift() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const souhaites = W > 1100 ? 3 : (W > 620 ? 2 : 1);
    const n = Math.max(1, Math.min(yetis.length, souhaites));
    const actifs = yetis.slice(0, n);
    const total = actifs.reduce((s, c) => s + c.sc, 0);
    // Bandes proportionnelles à la taille de chaque yéti, avec un léger chevauchement.
    let depuis = 0;
    const bandes = actifs.map(c => { const l = W * c.sc / total; const b = { c, debut: depuis, fin: depuis + l }; depuis += l; return b; });
    chunks.length = 0;
    character.spawnTimer = 0;
    let rang = 0;
    for (let i = n - 1; i >= 0; i--) { // les plus éloignés (les enfants) partent d'abord
        const b = bandes[i], c = b.c;
        const d0 = Math.max(0, b.debut - (b.debut > 0 ? 28 : 0));
        const f0 = Math.min(W, b.fin + (b.fin < W ? 28 : 0));
        const marge = 6 + Math.random() * 14;
        const workX = dir === 1 ? d0 + marge : W - d0 - marge;
        const finX = dir === 1 ? f0 : W - f0;
        startYeti(c, dir, workX, finX, rang * 2.2, Math.max(10, Math.ceil((f0 - d0) / (60 * c.sc)) + 5));
        rang++;
    }
    for (let i = n; i < yetis.length; i++) yetis[i].active = false;
}

function startYeti(c, dir, workX, finX, wait, maxScoops) {
    c.dir = dir;
    c.x = dir === 1 ? -150 : W + 150;
    c.workX = workX;
    c.finX = finX;
    c.maxScoops = maxScoops;
    c.bx = c.x + dir * 34 * c.sc;
    c.lastBx = c.bx;
    c.load = 0; c.loadShown = 0; c.scoops = 0; c.carry = 0; c.crouch = 0; c.wheel = 0;
    c.wait = wait; c.active = true; c.walkPhase = 0;
    setSt(c, 'enter');
}

function yetiBite(c) {
    const sc = c.sc, centre = c.x + c.dir * 66 * sc;
    let area = 0;
    // Premier coup de pelle près du bord de l'écran : on déblaie jusqu'au bord.
    if (c.scoops === 0 && ((c.dir === 1 && c.x < 100) || (c.dir === -1 && c.x > W - 100))) {
        const i0 = c.dir === 1 ? 0 : Math.max(0, Math.floor(centre / colWidth));
        const i1 = c.dir === 1 ? Math.min(pileCols - 1, Math.floor(centre / colWidth)) : pileCols - 1;
        for (let i = i0; i <= i1; i++) {
            if (pile[i] > 0) { area += pile[i] * colWidth; pile[i] = 0; clearedMask[i] = 1; }
        }
    }
    for (let i = 0; i < pileCols; i++) {
        const cx = i * colWidth + colWidth / 2, dx = Math.abs(cx - centre);
        if (dx > 48 * sc || pile[i] <= 0) continue;
        const f = dx <= 36 * sc ? 1 : (48 * sc - dx) / (12 * sc);
        const rem = pile[i] * f;
        area += rem * colWidth;
        pile[i] -= rem;
        if (pile[i] < 0.6) pile[i] = 0;
        clearedMask[i] = 1;
        if (Math.random() < 0.5) spawnPuff(cx, solY - pile[i] - 6, Math.random() < 0.4);
    }
    c.pendingLoad = Math.min(1.1, Math.max(0.35, area / (1000 * sc * sc))) / c.cap; // brouette bien pleine en fin de bande
    c.bitten = true;
}

function yetiPellets(c) {
    const d = c.dir, sc = c.sc, by = solY - 2 - c.lane;
    for (let i = 0; i < 9; i++) {
        chunks.push({
            x: c.x + d * (72 + Math.random() * 16) * sc, y: by - (50 - Math.random() * 6) * sc,
            vx: d * (8 + Math.random() * 30) * sc, vy: -20 + Math.random() * 30,
                            r: (2 + Math.random() * 2.6) * Math.max(0.7, sc), ty: by - (30 + Math.min(1, c.loadShown) * 10) * sc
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
            c.x += d * 110 * dt; c.bx = c.x + d * 34 * sc; c.walking = true;
            if (d === 1 ? c.x >= c.workX : c.x <= c.workX) setSt(c, 'setup');
            break;
        case 'setup': {
            const p = Math.min(1, c.t / T_SETUP);
            c.bx = c.x + d * (34 + 22 * ease(p)) * sc;
            if (p >= 1) setSt(c, 'dig');
            break;
        }
        case 'dig':
            if (!c.bitten && c.t >= T_DIG * 0.75) yetiBite(c);
            if (c.t >= T_DIG) setSt(c, 'lift');
            break;
        case 'lift':
            if (c.t >= T_LIFT) setSt(c, 'dump');
            break;
        case 'dump':
            if (!c.pellets && c.t >= T_DUMP * 0.16) yetiPellets(c);
            if (!c.loaded && c.t >= T_DUMP * 0.6) { c.load += c.pendingLoad; c.loaded = true; }
            if (c.t >= T_DUMP) {
                c.scoops++;
                const centre = c.x + d * 66 * sc;
                const fini = (d === 1 ? centre >= c.finX - 6 : centre <= c.finX + 6) || c.scoops >= c.maxScoops;
                setSt(c, fini ? 'grab' : 'step');
            }
            break;
        case 'step':
            c.x += d * (60 * sc / T_STEP) * dt; c.bx = c.x + d * 60 * sc; c.walking = true;
            if (c.t >= T_STEP) setSt(c, 'dig');
            break;
        case 'grab':
            c.x += d * (22 * sc / T_GRAB) * dt; c.walking = true;
            if (c.t >= T_GRAB) setSt(c, 'exit');
            break;
        case 'exit':
            c.x += d * 130 * dt; c.bx = c.x + d * 34 * sc; c.walking = true;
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
        const p = Math.min(1, t / T_DIG);
        if (p < 0.45) { const q = ease(p / 0.45); a = lerp(-0.12, 0.74, q); b = lerp(-0.2, -0.62, q); cr = lerp(0, 5, q); }
        else { const q = ease((p - 0.45) / 0.55); a = 0.74 + 0.1 * q; b = lerp(-0.62, -0.12, q); cr = lerp(5, 3, q); if (p > 0.8) ca = 1; }
    } else if (c.st === 'lift') {
        const q = ease(Math.min(1, t / T_LIFT)); a = lerp(0.84, -0.1, q); b = lerp(-0.12, -0.05, q); cr = lerp(3, 0, q); ca = 1;
    } else if (c.st === 'dump') {
        const p = Math.min(1, t / T_DUMP); a = -0.1;
        if (p < 0.5) { const q = ease(p / 0.5); b = lerp(-0.05, 0.95, q); ca = q < 0.35 ? 1 : Math.max(0, 1 - (q - 0.35) / 0.4); }
        else { b = lerp(0.95, -0.2, ease((p - 0.5) / 0.5)); }
    } else if (c.st === 'setup') {
        a = lerp(0.9, -0.12, ease(Math.min(1, t / T_SETUP)));
    } else if (c.st !== 'step') {
        c.hands = true;
    }
    c.ang = a; c.bt = b; c.crouch = cr; c.carry = ca;
}

function drawBarrow(c, baseY) {
    const lf = Math.max(0, Math.min(1.04, c.loadShown)), p = c.pal;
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
    const baseY = solY - 2 - c.lane;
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

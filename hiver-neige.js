// ===== HIVER — NEIGE : flocons, congère, boucle d'animation et pause d'onglet =====
// À charger en premier, avant hiver-yetis.js, hiver-camion.js et hiver-musique.js.
// Fournit aux autres fichiers : snowCtx, W, H, solY, colWidth, pileCols, pile, clearedMask, puffs,
// spawnPuff(), pileHeightAt(), startSnow(), stopSnow().
// Appelle les yétis et le camion seulement pendant l'animation, donc après leur chargement.
// Dépend du canvas #snow-canvas. Fonctions globales : startSnow(), stopSnow().
const snowCanvas = document.getElementById('snow-canvas');
const snowCtx = snowCanvas.getContext('2d');

let W = 0, H = 0;
let solY = 0;            // ligne du sol de la neige : sur mobile, elle s'arrête au-dessus du dock du bas
let margeDock = 0;       // hauteur du dock du bas (0 sur ordinateur)
let flakes = [];
let pile = [];
let pileCols = 180;
let colWidth = 1;
let maxPile = 110;       // hauteur max de la congère (px) : la neige ne doit pas gêner la lecture
let snowAnimationId = null;
let lastTime = 0;
let compteurSol = 0;

let puffs = [];
let clearedMask = [];

// Ligne du sol : sur mobile, le dock du bas reste dégagé (la neige s'empile juste au-dessus).
function hauteurDock() {
    const dock = document.querySelector('.app-tabbar');
    if (!dock) return 0;
    const r = dock.getBoundingClientRect();
    if (!r.height || getComputedStyle(dock).display === 'none') return 0;
    const marge = Math.min(Math.round(H - r.top), Math.round(r.height) + 4);
    return marge > 0 && marge < H * 0.3 ? marge : 0;
}
function majSol() {
    const m = hauteurDock();
    if (solY === H - m && m === margeDock) return false;
    margeDock = m;
    solY = H - m;
    pileGradient = null;
    return true;
}
function resizeSnowCanvas() {
    const ancienneLargeur = W;
    W = window.innerWidth;
    H = window.innerHeight;
    snowCanvas.width = W;
    snowCanvas.height = H;
    colWidth = W / pileCols;
    maxPile = W <= 900 ? 84 : 110; // congère plus basse sur mobile : le texte reste lisible
    majSol();

    const newPile = new Array(pileCols).fill(0);
    const newMask = new Array(pileCols).fill(0);
    const oldLen = pile.length;
    for (let i = 0; i < pileCols; i++) {
        const src = Math.floor(i * oldLen / pileCols);
        newPile[i] = oldLen ? Math.min(maxPile, pile[src]) : 0;
        if (clearedMask.length) {
            const msrc = Math.floor(i * clearedMask.length / pileCols);
            newMask[i] = clearedMask[msrc] || 0;
        }
    }
    pile = newPile;
    clearedMask = newMask;
    if (ancienneLargeur && ancienneLargeur !== W) redimensionnerYetis(W / ancienneLargeur);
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
    const count = Math.floor((W * H) / 8500); // moins de flocons sur grand écran : la lecture reste confortable
    const n = Math.min(Math.max(count, 110), 280);
    for (let i = 0; i < n; i++) {
        const etoile = i % 9 === 0; // quelques vrais flocons à six branches
        flakes.push({
            x: Math.random() * W,
            y: Math.random() * (solY || H),
            r: etoile ? Math.random() * 1.6 + 3.2 : Math.random() * 2.9 + 1.0,
            vy: etoile ? Math.random() * 0.5 + 0.5 : Math.random() * 1.8 + 0.8,
            vx: Math.random() * 0.8 - 0.4,
            opacity: Math.random() * 0.6 + 0.35,
            etoile,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.9,
            phase: Math.random() * 6.28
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
        f.x += (f.vx + Math.sin(f.y * 0.012 + f.phase) * 0.35) * dt * 60;
        if (f.etoile) f.rot += f.vr * dt;

        if (f.x < -10) f.x = W + 10;
        if (f.x > W + 10) f.x = -10;

        const groundY = solY - pileHeightAt(f.x);
        if (f.y >= groundY) {
            addSnowAt(f.x, 0.85 + f.r * 0.18);
            f.y = -10;
            f.x = Math.random() * W;
        }
    }

    relaxPile();

    // Chaque partie (yétis, camion) gère elle-même son rythme ; la neige les appelle à tour de rôle.
    const avg = averagePile();
    const yetiActif = yetisAuTravail();
    majCamion(dt, yetiActif, avg);
    if (yetiActif) majYetis(dt);
    else majApparitionYetis(dt, avg, camion.etat === 'passage');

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
    const S = solY;
    for (let c = 0; c < pileCols; c++) {
        if (clearedMask[c] > 0) {
            clearedMask[c] = Math.max(0, clearedMask[c] - 0.002);
        }
    }

    snowCtx.beginPath();
    snowCtx.moveTo(0, S);
    for (let c = 0; c < pileCols; c++) {
        const x = c * colWidth + colWidth / 2;
        const y = S - pile[c];
        snowCtx.lineTo(x, y);
    }
    snowCtx.lineTo(W, S);
    snowCtx.closePath();

    if (!pileGradient) {
        pileGradient = snowCtx.createLinearGradient(0, S - maxPile, 0, S);
        pileGradient.addColorStop(0, 'rgba(248, 250, 252, 0.97)');
        pileGradient.addColorStop(0.55, 'rgba(226, 232, 240, 0.95)');
        pileGradient.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
    }
    snowCtx.fillStyle = pileGradient;
    snowCtx.fill();

    snowCtx.beginPath();
    for (let c = 0; c < pileCols; c++) {
        const x = c * colWidth + colWidth / 2;
        const y = S - pile[c];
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
            const y = S - pile[c] + 1;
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

function drawSnow() {
    const t = performance.now() / 1000;
    snowCtx.clearRect(0, 0, W, H);
    if (!solY) return;

    // Rien n'est peint sous le sol : sur mobile, le dock du bas reste net.
    snowCtx.save();
    snowCtx.beginPath();
    snowCtx.rect(0, 0, W, solY);
    snowCtx.clip();

    for (const f of flakes) {
        // Les étoiles scintillent doucement.
        snowCtx.globalAlpha = f.etoile ? f.opacity * (0.78 + 0.22 * Math.sin(t * 2.2 + f.phase)) : f.opacity;
        snowCtx.fillStyle = '#ffffff';
        if (f.etoile) {
            snowCtx.save();
            snowCtx.translate(f.x, f.y);
            snowCtx.rotate(f.rot);
            snowCtx.strokeStyle = '#ffffff';
            snowCtx.lineCap = 'round';
            snowCtx.lineWidth = Math.max(0.9, f.r * 0.26);
            snowCtx.beginPath();
            for (let i = 0; i < 3; i++) {
                const a = (i / 3) * Math.PI;
                snowCtx.moveTo(-Math.cos(a) * f.r, -Math.sin(a) * f.r);
                snowCtx.lineTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
            }
            snowCtx.stroke();
            snowCtx.lineWidth = Math.max(0.7, f.r * 0.2);
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2;
                const bx = Math.cos(a) * f.r * 0.62, by = Math.sin(a) * f.r * 0.62;
                const ba = a + 0.7;
                snowCtx.beginPath();
                snowCtx.moveTo(bx, by);
                snowCtx.lineTo(bx + Math.cos(ba) * f.r * 0.32, by + Math.sin(ba) * f.r * 0.32);
                snowCtx.stroke();
            }
            snowCtx.restore();
        } else {
            snowCtx.beginPath();
            snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            snowCtx.fill();
        }
    }
    snowCtx.globalAlpha = 1;

    drawPile();
    drawYetis();
    dessinerCamion(t);
    drawChunks();

    for (const p of puffs) {
        snowCtx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
        snowCtx.fillStyle = '#E2E8F0';
        snowCtx.beginPath();
        snowCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        snowCtx.fill();
    }
    snowCtx.globalAlpha = 1;
    snowCtx.restore();
}

function loopSnow(time) {
    if (!lastTime) lastTime = time;
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;

    // De temps en temps, on revérifie la hauteur du dock (barre du navigateur, rotation...).
    if (++compteurSol >= 45) {
        compteurSol = 0;
        majSol();
    }

    updateSnow(dt);
    drawSnow();

    snowAnimationId = requestAnimationFrame(loopSnow);
}

function startSnow() {
    if (!W || !H || !snowCanvas.width || !snowCanvas.height) { resizeSnowCanvas(); pileGradient = null; }
    if (!solY) majSol();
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
    reinitialiserYetis();
    reinitialiserCamion();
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

// ===== HIVER — CAMION DÉNEIGEUR : souffleuse aspiratrice qui ramasse la neige de temps en temps =====
// Dépend de hiver-neige.js (snowCtx, pile, clearedMask, solY, W, colWidth, pileCols, spawnPuff) et hiver-yetis.js (character), chargés avant.
// Fournit à la neige : camion, majCamion(), reinitialiserCamion(), dessinerCamion().
const SEUIL_CAMION = 10; // le camion déneigeur ne sort que s'il y a un peu de neige à ramasser

// État du camion : il roule de temps en temps, quand les yétis ne sont pas là.
const camion = { etat: 'arrete', x: 0, dir: 1, vitesse: 0, roue: 0, charge: 0, graine: 0, attente: 0, delai: 0 };
const DELAI_CAMION_ARRIVEE = 38; // 1er passage : 38 à 48 s après le début de la neige
const DELAI_CAMION_SUIVANT = 75; // passages suivants : 75 à 95 s plus tard, dès que les yétis ont fini
function reinitialiserCamion() {
    camion.etat = 'arrete';
    camion.attente = 0;
    camion.charge = 0;
    camion.delai = DELAI_CAMION_ARRIVEE + Math.random() * 10;
}
reinitialiserCamion();

// Appelé par la neige à chaque image : fait avancer le camion ou décide de son prochain passage.
function majCamion(dt, yetiActif, avg) {
    if (camion.etat === 'passage') {
        updateCamion(dt);
    } else {
        camion.attente += dt;
        if (camion.attente >= camion.delai) {
            if (!yetiActif && avg > SEUIL_CAMION) demarrerCamion();
            else if (!yetiActif) camion.attente = camion.delai - 3; // on revérifie dans 3 s
        }
    }
}

function echelleCamion() {
    return W <= 480 ? 0.78 : (W <= 900 ? 0.92 : 1.08);
}
function demiCamion() {
    return 92 * echelleCamion();
}

function demarrerCamion() {
    const ech = echelleCamion();
    camion.dir = Math.random() < 0.5 ? 1 : -1;
    camion.x = camion.dir === 1 ? -(demiCamion() + 20 * ech) : W + demiCamion() + 20 * ech;
    camion.vitesse = W <= 560 ? 140 : 185;
    camion.roue = 0;
    camion.charge = 0;
    camion.graine = Math.random() * 6.28;
    camion.etat = 'passage';
    camion.attente = 0;
    character.spawnTimer = 0;
}

function updateCamion(dt) {
    const ech = echelleCamion();
    const demi = demiCamion();
    camion.x += camion.dir * camion.vitesse * dt;
    camion.roue += camion.dir * camion.vitesse * dt / (14 * ech);

    // La bouche d'aspiration est juste devant le camion ; elle avale la neige sur sa portée.
    const avant = camion.x + camion.dir * (demi + 4 * ech);
    const portee = 64 * ech;
    const z1 = avant - camion.dir * (portee + 34);
    const z2 = avant + camion.dir * portee;
    const c0 = Math.max(0, Math.floor(Math.min(z1, z2) / colWidth));
    const c1 = Math.min(pileCols - 1, Math.floor(Math.max(z1, z2) / colWidth));
    let pris = 0;
    for (let c = c0; c <= c1; c++) {
        if (pile[c] <= 0.01) continue;
        const cx = c * colWidth + colWidth / 2;
        const devant = (cx - avant) * camion.dir; // positif devant la bouche, négatif une fois dépassé
        const avantP = pile[c];
        if (devant <= 0) {
            pile[c] = 0; // derrière la bouche : la neige a été avalée
            clearedMask[c] = 1;
        } else {
            const f = Math.max(0, 1 - devant / portee);
            pile[c] = Math.max(0, pile[c] - (170 + 1000 * f * f) * dt);
            if (pile[c] < 0.6) pile[c] = 0;
            if (f > 0.55) clearedMask[c] = Math.max(clearedMask[c], 0.9);
        }
        pris += (avantP - pile[c]) * colWidth;
    }
    if (pris > 0.05) {
        camion.charge = Math.min(1, camion.charge + pris / Math.max(3200, W * 15));
        if (Math.random() < 0.55) {
            const px = avant + camion.dir * (4 + Math.random() * portee * 0.8);
            spawnPuff(px, solY - 2 - Math.random() * 18, Math.random() < 0.3);
        }
    }
    // Fin de la tournée : le camion sort de l'écran et repassera plus tard.
    if ((camion.dir === 1 && camion.x > W + demi + 70 * ech) || (camion.dir === -1 && camion.x < -demi - 70 * ech)) {
        camion.etat = 'arrete';
        camion.attente = 0;
        camion.delai = DELAI_CAMION_SUIVANT + Math.random() * 20;
    }
}

function roueCamion(g, cx, cy, r, angle) {
    g.save();
    g.translate(cx, cy);
    g.fillStyle = '#0F172A';
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#94A3B8';
    g.beginPath(); g.arc(0, 0, r * 0.52, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#475569'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.rotate(angle);
    for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        g.beginPath(); g.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16); g.lineTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48); g.stroke();
    }
    g.fillStyle = '#E2E8F0';
    g.beginPath(); g.arc(0, 0, 2.2, 0, Math.PI * 2); g.fill();
    g.restore();
}

function pointTuyau(pts, p) {
    const f = Math.max(0, Math.min(1, p)) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    const k = f - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
}

function dessinerCamion(t) {
    if (camion.etat !== 'passage') return;
    const g = snowCtx;
    const ech = echelleCamion();
    const roulis = Math.sin(camion.x * 0.045) * 0.7;
    const clignote = Math.sin(t * 10 + camion.graine) > 0;
    g.save();
    g.translate(camion.x, solY + 1);
    g.fillStyle = 'rgba(2, 6, 23, 0.32)';
    g.beginPath(); g.ellipse(0, 0, 98 * ech, 7 * ech, 0, 0, Math.PI * 2); g.fill();
    g.translate(0, roulis * ech);
    g.scale(camion.dir * ech, ech);

    // Châssis et roues (deux essieux à l'arrière, un à l'avant)
    g.fillStyle = '#1E293B';
    g.beginPath(); g.roundRect(-90, -22, 178, 14, 4); g.fill();
    roueCamion(g, -60, -14, 14, camion.roue);
    roueCamion(g, -32, -14, 14, camion.roue);
    roueCamion(g, 34, -14, 14, camion.roue);

    // Benne : fond sombre, neige ramassée qui monte, puis paroi visible
    g.fillStyle = '#334155';
    g.beginPath(); g.roundRect(-88, -72, 80, 52, 4); g.fill();
    const hNeige = 5 + camion.charge * 21;
    const ng = g.createLinearGradient(0, -72 - hNeige * 1.8, 0, -70);
    ng.addColorStop(0, '#FFFFFF'); ng.addColorStop(1, '#DBE7F2');
    g.fillStyle = ng;
    g.beginPath();
    g.moveTo(-86, -71);
    g.quadraticCurveTo(-80, -72 - hNeige * 1.7, -48, -72 - hNeige * 1.75);
    g.quadraticCurveTo(-18, -72 - hNeige * 1.5, -9, -71);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(148, 163, 184, 0.4)';
    for (let i = 0; i < 4; i++) {
        g.beginPath(); g.arc(-74 + i * 17, -74 - hNeige * (0.45 + 0.1 * (i % 2)), 1.4, 0, Math.PI * 2); g.fill();
    }
    const paroi = g.createLinearGradient(0, -70, 0, -20);
    paroi.addColorStop(0, '#F8FAFC'); paroi.addColorStop(1, '#CBD5E1');
    g.fillStyle = paroi; g.strokeStyle = '#475569'; g.lineWidth = 1.8;
    g.beginPath(); g.roundRect(-90, -70, 82, 50, 5); g.fill(); g.stroke();
    g.fillStyle = '#D6001C'; // bande rouge FSE
    g.fillRect(-86, -40, 74, 6);
    g.fillStyle = '#F87171'; // feu arrière
    g.beginPath(); g.roundRect(-93, -32, 5, 9, 2); g.fill();

    // Cabine
    const cab = g.createLinearGradient(0, -60, 0, -20);
    cab.addColorStop(0, '#FFFFFF'); cab.addColorStop(1, '#CBD5E1');
    g.fillStyle = cab; g.strokeStyle = '#475569'; g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-8, -20); g.lineTo(-8, -54); g.quadraticCurveTo(-8, -60, -2, -60);
    g.lineTo(36, -60); g.lineTo(52, -42); g.lineTo(52, -20); g.closePath();
    g.fill(); g.stroke();
    const vit = g.createLinearGradient(24, -56, 46, -40);
    vit.addColorStop(0, '#BAE6FD'); vit.addColorStop(1, '#38BDF8');
    g.fillStyle = vit; g.strokeStyle = '#334155'; g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(27, -56); g.lineTo(36, -56); g.lineTo(48, -42); g.lineTo(27, -42); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(31, -53); g.lineTo(39, -45); g.stroke();
    g.strokeStyle = '#94A3B8'; g.lineWidth = 1.3; // portière
    g.beginPath(); g.moveTo(14, -56); g.lineTo(14, -22); g.stroke();
    g.fillStyle = '#475569';
    g.beginPath(); g.roundRect(8, -43, 5, 2.2, 1); g.fill();
    g.beginPath(); g.roundRect(51, -52, 3, 8, 1.5); g.fill(); // rétroviseur
    g.save(); // phare
    g.shadowColor = 'rgba(253, 230, 138, 0.9)'; g.shadowBlur = 10;
    g.fillStyle = '#FEF3C7';
    g.beginPath(); g.roundRect(49, -32, 5, 5, 2); g.fill();
    g.restore();
    // Gyrophare orange clignotant sur le toit
    g.fillStyle = '#78350F';
    g.beginPath(); g.roundRect(4, -63, 12, 3.5, 1.5); g.fill();
    if (clignote) {
        g.fillStyle = 'rgba(251, 191, 36, 0.35)';
        g.beginPath(); g.arc(10, -68, 11, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = clignote ? '#FDE047' : '#B45309';
    g.beginPath(); g.roundRect(5.5, -72, 9, 9, 3.5); g.fill();

    // Souffleuse avant : carter, fraise qui tourne, bandes de sécurité et bouche au ras du sol
    const carter = g.createLinearGradient(0, -42, 0, -2);
    carter.addColorStop(0, '#E2E8F0'); carter.addColorStop(1, '#94A3B8');
    g.fillStyle = carter; g.strokeStyle = '#334155'; g.lineWidth = 1.8;
    g.beginPath(); g.roundRect(54, -42, 38, 38, 6); g.fill(); g.stroke();
    g.save();
    g.translate(73, -24);
    g.rotate(camion.roue * 1.6);
    g.strokeStyle = '#475569'; g.lineWidth = 2.4; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
        g.rotate(Math.PI * 2 / 3);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(5, -6, 10, -3); g.stroke();
    }
    g.fillStyle = '#1E293B';
    g.beginPath(); g.arc(0, 0, 2.6, 0, Math.PI * 2); g.fill();
    g.restore();
    g.save();
    g.beginPath(); g.roundRect(55, -11, 36, 6, 3); g.clip();
    g.fillStyle = '#FBBF24'; g.fillRect(55, -11, 36, 6);
    g.fillStyle = '#1F2937';
    for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(53 + i * 8, -5); g.lineTo(57 + i * 8, -11); g.lineTo(61 + i * 8, -11); g.lineTo(57 + i * 8, -5);
        g.closePath(); g.fill();
    }
    g.restore();
    g.fillStyle = '#1E293B'; // bouche d'aspiration
    g.beginPath();
    g.moveTo(86, -2); g.lineTo(106, -2); g.lineTo(96, -17); g.lineTo(86, -17); g.closePath();
    g.fill();
    g.fillStyle = '#F8FAFC';
    g.beginPath(); g.ellipse(96, -1.6, 7.5, 2.2, 0, 0, Math.PI * 2); g.fill();

    // Tuyau d'évacuation : du carter, au-dessus de la cabine, jusqu'au-dessus de la benne
    g.lineCap = 'round'; g.lineJoin = 'round';
    const tuyau = (dx, dy) => { // tracé du tuyau, décalé pour le reflet
        g.beginPath();
        g.moveTo(72 + dx, -42 + dy); g.lineTo(72 + dx, -70); g.quadraticCurveTo(72 + dx, -92 + dy, 50 + dx, -92 + dy);
        g.lineTo(-38 + dx, -92 + dy); g.quadraticCurveTo(-46 + dx, -92 + dy, -46 + dx, -84); g.lineTo(-46 + dx, -68);
        g.stroke();
    };
    g.strokeStyle = '#334155'; g.lineWidth = 13; tuyau(0, 0);
    g.strokeStyle = '#CBD5E1'; g.lineWidth = 9; tuyau(0, 0);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(69, -48); g.lineTo(69, -70); g.quadraticCurveTo(69, -89, 50, -89); g.lineTo(-38, -89);
    g.stroke();
    g.fillStyle = '#475569'; // collier du tuyau
    g.beginPath(); g.roundRect(63, -48, 18, 6, 2); g.fill();

    // Flux de neige aspirée : des grains montent de la bouche jusqu'à la benne
    const pts = [[97, -5], [84, -22], [72, -44], [72, -70], [64, -90], [20, -92], [-30, -92], [-45, -84], [-46, -69]];
    for (let i = 0; i < 9; i++) {
        const p = (t * 0.75 + i / 9) % 1;
        const pos = pointTuyau(pts, p);
        const alpha = p < 0.08 ? p / 0.08 : (p > 0.94 ? (1 - p) / 0.06 : 1);
        g.fillStyle = 'rgba(255, 255, 255, ' + Math.max(0, Math.min(1, alpha * 0.95)).toFixed(2) + ')';
        g.beginPath(); g.arc(pos[0], pos[1] - Math.sin(p * 14) * 1.6, 1.7 + (i % 3) * 0.7, 0, Math.PI * 2); g.fill();
    }
    g.restore();
}

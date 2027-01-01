// ===== MOTEUR DU FSE CLIP : clip vertical animé (1080 × 1920, 8 s) =====
// Comme le Wrapped : le titre arrive, l’hémicycle se remplit siège par siège, le décompte grimpe,
// le verdict tombe, puis le vote du groupe SEC s’affiche. Tout est dessiné dans le navigateur.
// Expose window.FSEClip : dimensions, durée et rendu d’une image à un instant donné.
(function () {
    'use strict';
    const A = window.FSEAssemblee;
    const LARGEUR = 1080, HAUTEUR = 1920, MARGE = 80, DUREE = 8, FPS = 30;

    function borner(v, min, max) { return Math.max(min, Math.min(max, v)); }
    function sortieDouce(t) { t = borner(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
    function sortieRessort(t) {
        t = borner(t, 0, 1);
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function police(poids, taille, famille) {
        return poids + ' ' + taille + 'px ' + (famille === 'mont' ? 'Montserrat' : 'Inter') + ', "Segoe UI", Arial, sans-serif';
    }
    function arrondi(c, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + rr, y);
        c.arcTo(x + w, y, x + w, y + h, rr);
        c.arcTo(x + w, y + h, x, y + h, rr);
        c.arcTo(x, y + h, x, y, rr);
        c.arcTo(x, y, x + w, y, rr);
        c.closePath();
    }
    function couper(c, texte, largeur) {
        const lignes = [];
        String(texte || '').split('\n').forEach(par => {
            const mots = par.trim().split(/\s+/).filter(Boolean);
            if (!mots.length) { lignes.push(''); return; }
            let ligne = '';
            mots.forEach(mot => {
                const essai = ligne ? ligne + ' ' + mot : mot;
                if (c.measureText(essai).width <= largeur) { ligne = essai; return; }
                if (ligne) { lignes.push(ligne); ligne = ''; }
                if (c.measureText(mot).width <= largeur) { ligne = mot; return; }
                // Mot plus large que la ligne (URL, identifiant collé…) : coupure caractère par caractère.
                let morceau = '';
                Array.from(mot).forEach(car => {
                    const essaiCar = morceau + car;
                    if (morceau && c.measureText(essaiCar).width > largeur) { lignes.push(morceau); morceau = car; }
                    else morceau = essaiCar;
                });
                ligne = morceau;
            });
            if (ligne) lignes.push(ligne);
        });
        while (lignes.length && lignes[lignes.length - 1] === '') lignes.pop();
        return lignes.length ? lignes : [''];
    }
    function tronquerLignes(c, lignes, largeur, maxLignes) {
        if (lignes.length <= maxLignes) return lignes;
        const garde = lignes.slice(0, maxLignes);
        let derniere = garde[maxLignes - 1];
        while (derniere.length > 1 && c.measureText(derniere + '…').width > largeur) {
            derniere = derniere.replace(/\s*\S+$/, '');
        }
        garde[maxLignes - 1] = derniere.replace(/[\s.,;:·—–-]+$/, '') + '…';
        return garde;
    }
    function pastille(c, txt, x, y, fond, encre, taille, poids, alignDroite) {
        c.font = police(poids || 800, taille, 'mont');
        const larg = c.measureText(txt).width + taille * 1.3;
        const haut = Math.round(taille * 2.05);
        const px = alignDroite ? x - larg : x;
        c.fillStyle = fond;
        arrondi(c, px, y, larg, haut, haut / 2);
        c.fill();
        c.fillStyle = encre;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(txt, px + larg / 2, y + haut / 2 + 1);
        c.textBaseline = 'alphabetic';
        c.textAlign = 'left';
        return larg;
    }

    function infosClip(s) {
        const type = s.type || 'texte';
        let badge = 'SCRUTIN';
        if (type === 'amendement') badge = 'AMENDEMENT';
        else if (type === 'motion') badge = 'MOTION DE REJET';
        else {
            const estConst = /PPLC|constitutionnelle/i.test((s.titre || '') + ' ' + ((s.texte && s.texte.titre) || ''));
            const num = s.texte && s.texte.numero ? ' n°' + s.texte.numero : '';
            badge = (estConst ? 'PPLC' : 'PPL') + num;
        }
        if (type === 'amendement') {
            const m = /n°\s*([0-9A-Za-z-]+)/i.exec((s.titre || '') + ' ' + (s.objet || ''));
            if (m) badge += ' n°' + m[1];
        }
        const contexte = type === 'amendement' ? 'Vote sur l’amendement' : type === 'motion' ? 'Vote sur la motion' : 'Vote sur l’ensemble';
        const nettoyer = txt => {
            let o = String(txt || '').trim();
            o = o.replace(/^Proposition de loi(?: constitutionnelle)?\s*(?:N°|n°)?\s*[0-9A-Za-z-]+\s*/i, '');
            o = o.replace(/^Amendement\s*(?:N°|n°)?\s*[0-9A-Za-z-]+\s*(?:de la proposition de loi\s*(?:N°|n°)?\s*[0-9A-Za-z-]+\s*)?/i, '');
            o = o.replace(/^visant\s+(?:à|a)\s+/i, '');
            if (type !== 'motion') o = o.replace(/\s*[-–—]\s*[A-Z]{1,4}\s*$/, '');
            o = o.trim();
            return o ? o.charAt(0).toUpperCase() + o.slice(1) : '';
        };
        let titre = nettoyer(s.objet);
        if (type !== 'motion' && (!titre || titre.length < 6)) {
            if (s.texte && s.texte.titre) titre = nettoyer(s.texte.titre);
        }
        if (!titre) titre = s.titre || s.objet || 'Scrutin public';
        return { badge: badge, contexte: contexte, titre: titre };
    }

    function dessinerFondClip(c, pal, t) {
        const g = c.createLinearGradient(0, 0, 0, HAUTEUR);
        g.addColorStop(0, pal.fond);
        g.addColorStop(1, pal.fond2);
        c.fillStyle = g;
        c.fillRect(0, 0, LARGEUR, HAUTEUR);
        // Halo qui respire doucement en haut à droite.
        const hx = LARGEUR * 0.84 + Math.sin(t * 0.55) * 34, hy = 210 + Math.cos(t * 0.45) * 26;
        const rg = c.createRadialGradient(hx, hy, 10, hx, hy, 620);
        rg.addColorStop(0, pal.halo);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, LARGEUR, HAUTEUR);
        // Deuxième nappe de couleur en bas, très discrète.
        const hx2 = 90 + Math.cos(t * 0.4) * 36, hy2 = HAUTEUR * 0.78 + Math.sin(t * 0.5) * 24;
        const rg2 = c.createRadialGradient(hx2, hy2, 8, hx2, hy2, 520);
        rg2.addColorStop(0, pal.halo);
        rg2.addColorStop(1, 'rgba(0,0,0,0)');
        c.save();
        c.globalAlpha = 0.7;
        c.fillStyle = rg2;
        c.fillRect(0, 0, LARGEUR, HAUTEUR);
        c.restore();
        // Petits points lumineux fixes pour éviter un fond trop plat.
        c.save();
        c.fillStyle = pal.encre2;
        for (let i = 0; i < 26; i++) {
            c.globalAlpha = 0.05 + ((i * 7) % 5) * 0.012;
            c.beginPath();
            c.arc((i * 197 + 53) % LARGEUR, (i * 311 + 97) % HAUTEUR, 2 + (i % 3), 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
    }

    function dessinerEnteteClip(c, pal, t, s, logo) {
        // Bandeau FSE en haut + barre de progression en quatre temps, façon Wrapped.
        c.fillStyle = pal.bande[0]; c.fillRect(0, 0, LARGEUR / 2, 12);
        c.fillStyle = pal.bande[1]; c.fillRect(LARGEUR / 2, 0, LARGEUR / 2, 12);
        const a0 = sortieDouce((t - 0.05) / 0.45);
        const segments = [[0, 1.15], [1.15, 4.5], [4.5, 5.85], [5.85, DUREE]];
        const gr = 10, larg = (LARGEUR - 2 * MARGE - 3 * gr) / 4, yBar = 56, hautBar = 8;
        c.save();
        c.globalAlpha = a0;
        segments.forEach((seg, i) => {
            const x = MARGE + i * (larg + gr);
            c.fillStyle = pal.filet;
            arrondi(c, x, yBar, larg, hautBar, 4); c.fill();
            const p = borner((t - seg[0]) / (seg[1] - seg[0]), 0, 1);
            if (p > 0) {
                c.fillStyle = pal.accent;
                arrondi(c, x, yBar, Math.max(hautBar, larg * p), hautBar, 4); c.fill();
            }
        });
        c.restore();

        const a1 = sortieDouce((t - 0.08) / 0.5);
        c.save();
        c.globalAlpha = a1;
        const y = 142 + (1 - a1) * -18, tLogo = 78;
        if (logo) {
            c.save();
            c.beginPath();
            c.arc(MARGE + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2);
            c.closePath();
            c.clip();
            c.drawImage(logo, MARGE, y, tLogo, tLogo);
            c.restore();
            c.strokeStyle = pal.filet; c.lineWidth = 2;
            c.beginPath(); c.arc(MARGE + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2); c.stroke();
        } else {
            c.fillStyle = pal.accent;
            c.beginPath(); c.arc(MARGE + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2); c.fill();
            c.fillStyle = pal.fond; c.font = police(900, 28, 'mont'); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillText('FSE', MARGE + tLogo / 2, y + tLogo / 2 + 2);
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        }
        c.fillStyle = pal.encre; c.font = police(900, 42, 'mont'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillText('FSE', MARGE + tLogo + 22, y + 44);
        c.fillStyle = pal.encre2; c.font = police(500, 20, 'inter');
        c.fillText('Fédération Socialiste et Écologiste', MARGE + tLogo + 22, y + 73);
        c.textAlign = 'right';
        c.fillStyle = pal.pied; c.font = police(700, 18, 'inter');
        c.fillText('SCRUTIN PUBLIC', LARGEUR - MARGE, y + 34);
        c.fillStyle = pal.encre; c.font = police(700, 23, 'inter');
        c.fillText(A.dateCourte(s.jour), LARGEUR - MARGE, y + 65);
        c.textAlign = 'left';
        c.restore();
    }

    function dessinerConfettisClip(c, pal, t) {
        const couleurs = [pal.votePour, '#F5C84B', pal.accent, '#FFFFFF'];
        c.save();
        for (let i = 0; i < 56; i++) {
            const delay = 5.0 + ((i * 37) % 55) / 100;
            if (t < delay) continue;
            const x0 = ((i * 197 + 83) % (LARGEUR + 80)) - 40;
            const vit = 230 + ((i * 53) % 180);
            const y = ((i * 127) % 420) - 60 + vit * (t - delay);
            if (y > HAUTEUR + 30) continue;
            const x = x0 + Math.sin((t - delay) * 2.2 + i) * 34;
            const rot = (t - delay) * (2.5 + (i % 5)) + i;
            c.save();
            c.translate(x, y);
            c.rotate(rot);
            c.globalAlpha = 0.85;
            c.fillStyle = couleurs[i % couleurs.length];
            arrondi(c, -7, -11, 14, 22, 3);
            c.fill();
            c.restore();
        }
        c.restore();
    }

    function dessinerTitreClip(c, pal, t, s, infos) {
        const yPill = 252;
        const aP = sortieDouce((t - 0.22) / 0.45);
        if (aP > 0) {
            c.save();
            c.globalAlpha = aP;
            pastille(c, infos.badge, MARGE - (1 - aP) * 26, yPill, pal.pastilleFond, pal.pastilleTxt, 23, 800, false);
            c.restore();
        }
        const aC = sortieDouce((t - 0.38) / 0.45);
        if (aC > 0) {
            c.save();
            c.globalAlpha = aC;
            c.fillStyle = pal.encre2;
            c.font = police(700, 23, 'inter');
            c.textAlign = 'right';
            c.fillText(infos.contexte, LARGEUR - MARGE, yPill + 32);
            c.textAlign = 'left';
            c.restore();
        }
        let tailleTitre = 52, inter = 62, maxLignes = 3;
        c.font = police(800, tailleTitre, 'mont');
        let lignes = couper(c, infos.titre, LARGEUR - 2 * MARGE);
        if (lignes.length > 3) {
            tailleTitre = 46; inter = 54; maxLignes = 4;
            c.font = police(800, tailleTitre, 'mont');
            lignes = couper(c, infos.titre, LARGEUR - 2 * MARGE);
        }
        lignes = tronquerLignes(c, lignes, LARGEUR - 2 * MARGE, maxLignes);
        const y0 = 378;
        lignes.forEach((ligne, i) => {
            const a = sortieDouce((t - 0.42 - i * 0.1) / 0.48);
            if (a <= 0) return;
            c.save();
            c.globalAlpha = a;
            c.fillStyle = pal.encre;
            c.font = police(800, tailleTitre, 'mont');
            c.textAlign = 'left';
            c.textBaseline = 'alphabetic';
            c.fillText(ligne, MARGE, y0 + i * inter + (1 - a) * 26);
            c.restore();
        });
        const yMeta = y0 + (lignes.length - 1) * inter + (tailleTitre >= 50 ? 52 : 46);
        const aM = sortieDouce((t - 0.9) / 0.4);
        if (aM > 0) {
            c.save();
            c.globalAlpha = aM;
            c.fillStyle = pal.encre2;
            c.font = police(500, 23, 'inter');
            c.textAlign = 'left';
            c.fillText('Scrutin public · ' + A.dateFr(s.jour), MARGE, yMeta);
            c.restore();
        }
    }

    function dessinerClip(c, pal, temps, options) {
        options = options || {};
        const m = options.modele;
        if (!m || !A) return false;
        const s = m.scrutinParId.get(Number(options.voteId)) || m.scrutins[0];
        if (!s) return false;
        const t = borner(Number(temps) || 0, 0, DUREE);
        const r = s.resultat || {};
        const infos = infosClip(s);
        const adopte = !!r.adopte;
        const votants = Number(r.votants) || ((Number(r.pour) || 0) + (Number(r.contre) || 0) + (Number(r.abstentions) || 0));
        const exprimes = Number(r.exprimes) || ((Number(r.pour) || 0) + (Number(r.contre) || 0));
        const inscrits = Number(r.inscrits) || Number(s.sieges) || votants;
        const requis = Number(r.requis) || 0;

        dessinerFondClip(c, pal, t);
        if (adopte && t >= 5.0) dessinerConfettisClip(c, pal, t);
        dessinerEnteteClip(c, pal, t, s, options.logo);
        dessinerTitreClip(c, pal, t, s, infos);

        // ----- Hémicycle : les sièges s’allument au fil du dépouillement -----
        const cx = LARGEUR / 2, cy = 956, echelle = 1.3, baseR = 15.4;
        const restes = {};
        (s.bulletins || []).forEach(b => {
            const sig = b.sigle || 'NI';
            if (!restes[sig]) restes[sig] = [];
            restes[sig].push(b.vote);
        });
        const effectifs = A.effectifsScrutin(s, m);
        const points = A.hemicycle(effectifs, { cx: cx, cy: cy, echelle: echelle });
        const sieges = points.map(pt => {
            const file = (pt.sigle && restes[pt.sigle]) || [];
            return { x: pt.x, y: pt.y, sigle: pt.sigle, vote: file.length ? file.shift() : null };
        });
        const totalSieges = sieges.length || 1;
        const debutSieges = 1.45, finSieges = 4.35, dureePop = 0.34;
        const aHemi = sortieDouce((t - 0.9) / 0.55);
        if (aHemi > 0) {
            c.save();
            c.globalAlpha = aHemi;
            // Arcs décoratifs très discrets derrière les sièges.
            c.strokeStyle = pal.filet;
            c.lineWidth = 2;
            [236, 192, 148, 104, 60].forEach(ray => {
                c.beginPath(); c.arc(cx, cy, ray * echelle, Math.PI, 2 * Math.PI, false); c.stroke();
            });
            sieges.forEach((sg, i) => {
                const debut = debutSieges + (i / totalSieges) * (finSieges - debutSieges);
                const p = borner((t - debut) / dureePop, 0, 1);
                if (!sg.vote) {
                    // Siège absent ou non votant : contour discret.
                    c.save();
                    c.globalAlpha = aHemi * 0.55;
                    c.strokeStyle = pal.filet;
                    c.lineWidth = 2.5;
                    c.beginPath(); c.arc(sg.x, sg.y, baseR * 0.86, 0, Math.PI * 2); c.stroke();
                    c.fillStyle = pal.absent; c.globalAlpha = aHemi * 0.38;
                    c.beginPath(); c.arc(sg.x, sg.y, baseR * 0.55, 0, Math.PI * 2); c.fill();
                    c.restore();
                    return;
                }
                if (p <= 0) {
                    // Emplacement vide avant que le vote n’arrive.
                    c.save();
                    c.globalAlpha = aHemi * 0.5;
                    c.fillStyle = pal.absent;
                    c.beginPath(); c.arc(sg.x, sg.y, baseR * 0.8, 0, Math.PI * 2); c.fill();
                    c.restore();
                    return;
                }
                const coul = sg.vote === 'pour' ? pal.votePour : sg.vote === 'contre' ? pal.voteContre : pal.voteAbst;
                const echellePop = 0.35 + 0.65 * sortieRessort(p);
                const pulseSec = (sg.sigle === 'SEC' && t >= 4.45 && t <= 5.0)
                    ? 1 + 0.16 * Math.sin(((t - 4.45) / 0.55) * Math.PI)
                    : 1;
                c.save();
                if (p < 1) {
                    c.globalAlpha = aHemi * (1 - p) * 0.75;
                    c.strokeStyle = coul;
                    c.lineWidth = 3;
                    c.beginPath(); c.arc(sg.x, sg.y, baseR * (1 + (1 - p) * 2.2), 0, Math.PI * 2); c.stroke();
                    c.restore();
                    c.save();
                }
                c.globalAlpha = aHemi;
                c.fillStyle = coul;
                c.beginPath(); c.arc(sg.x, sg.y, baseR * echellePop * pulseSec, 0, Math.PI * 2); c.fill();
                if (sg.sigle === 'SEC') {
                    c.strokeStyle = pal.fond;
                    c.lineWidth = 2.6;
                    c.beginPath(); c.arc(sg.x, sg.y, baseR * echellePop * pulseSec + 2.6, 0, Math.PI * 2); c.stroke();
                }
                c.restore();
            });
            // Onde de choc juste avant le verdict.
            if (t >= 4.42 && t <= 4.95) {
                const q = (t - 4.42) / 0.53;
                c.save();
                c.globalAlpha = (1 - q) * 0.45;
                c.strokeStyle = pal.accent;
                c.lineWidth = 4;
                c.beginPath(); c.arc(cx, cy, 60 * echelle + q * 230, Math.PI, 2 * Math.PI, false); c.stroke();
                c.restore();
            }
            c.restore();
        }

        // Compteurs : nombre de votes déjà « tombés ».
        const compteur = { pour: 0, contre: 0, abstention: 0 };
        const dernier = { pour: 0, contre: 0, abstention: 0 };
        sieges.forEach((sg, i) => {
            if (!sg.vote) return;
            const debut = debutSieges + (i / totalSieges) * (finSieges - debutSieges);
            const seuil = debut + dureePop * 0.45;
            if (t >= seuil) {
                compteur[sg.vote]++;
                if (seuil > dernier[sg.vote]) dernier[sg.vote] = seuil;
            }
        });
        const aStats = sortieDouce((t - 1.05) / 0.5);
        if (aStats > 0) {
            c.save();
            c.globalAlpha = sortieDouce((t - 1.15) / 0.45);
            c.fillStyle = pal.encre2;
            c.font = police(600, 23, 'inter');
            c.textAlign = 'center';
            c.fillText(votants + ' votants sur ' + inscrits + ' inscrits', cx, 1008);
            c.restore();
            const yCarte = 1036, hCarte = 140, grille = 18;
            const wCarte = (LARGEUR - 2 * MARGE - 2 * grille) / 3;
            const cartes = [
                { cle: 'pour', lib: 'POUR', coul: pal.votePour },
                { cle: 'contre', lib: 'CONTRE', coul: pal.voteContre },
                { cle: 'abstention', lib: 'ABSTENTION', coul: pal.voteAbst }
            ];
            cartes.forEach((ca, i) => {
                const a = sortieDouce((t - 1.05 - i * 0.08) / 0.45);
                if (a <= 0) return;
                const x = MARGE + i * (wCarte + grille);
                const y = yCarte + (1 - a) * 22;
                const n = compteur[ca.cle];
                c.save();
                c.globalAlpha = a;
                c.fillStyle = pal.carte;
                arrondi(c, x, y, wCarte, hCarte, 24); c.fill();
                c.strokeStyle = pal.carteBord; c.lineWidth = 2;
                arrondi(c, x, y, wCarte, hCarte, 24); c.stroke();
                c.fillStyle = ca.coul;
                c.beginPath(); c.arc(x + wCarte - 28, y + 28, 8, 0, Math.PI * 2); c.fill();
                const rebond = n > 0 ? 1 + 0.1 * (1 - borner((t - dernier[ca.cle]) / 0.16, 0, 1)) : 1;
                c.fillStyle = ca.coul;
                c.font = police(900, 66 * rebond, 'mont');
                c.textAlign = 'left'; c.textBaseline = 'alphabetic';
                c.fillText(String(n), x + 24, y + 84);
                c.fillStyle = pal.encre2;
                c.font = police(800, 20, 'mont');
                c.fillText(ca.lib, x + 24, y + 120);
                c.restore();
            });
        }

        // ----- Verdict : le tampon s’abat au centre -----
        const tVerdict = 4.86;
        const pV = borner((t - tVerdict) / 0.3, 0, 1);
        if (pV > 0) {
            const coulV = adopte ? pal.votePour : pal.voteContre;
            const qFlash = borner((t - tVerdict) / 0.34, 0, 1);
            if (qFlash < 1) {
                c.save();
                c.globalAlpha = (1 - qFlash) * 0.14;
                c.fillStyle = coulV;
                c.fillRect(0, 0, LARGEUR, HAUTEUR);
                c.restore();
            }
            const echelleV = 1 + (1 - sortieDouce(pV)) * 1.15;
            const rotV = (-5 + (1 - pV) * 9) * Math.PI / 180;
            const cV = { x: LARGEUR / 2, y: 1332, w: 632, h: 176, r: 28 };
            c.save();
            c.globalAlpha = borner((t - tVerdict) / 0.12, 0, 1);
            c.translate(cV.x, cV.y);
            c.rotate(rotV);
            c.scale(echelleV, echelleV);
            c.save();
            c.shadowColor = 'rgba(0,0,0,0.20)';
            c.shadowBlur = 34;
            c.shadowOffsetY = 14;
            c.fillStyle = pal.fond;
            arrondi(c, -cV.w / 2, -cV.h / 2, cV.w, cV.h, cV.r); c.fill();
            c.restore();
            c.fillStyle = pal.fond;
            arrondi(c, -cV.w / 2, -cV.h / 2, cV.w, cV.h, cV.r); c.fill();
            c.strokeStyle = coulV;
            c.lineWidth = 10;
            arrondi(c, -cV.w / 2, -cV.h / 2, cV.w, cV.h, cV.r); c.stroke();
            c.globalAlpha = 0.55;
            c.lineWidth = 2.5;
            arrondi(c, -cV.w / 2 + 15, -cV.h / 2 + 15, cV.w - 30, cV.h - 30, cV.r - 10); c.stroke();
            c.globalAlpha = 1;
            c.fillStyle = coulV;
            c.font = police(900, 106, 'mont');
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(adopte ? 'ADOPTÉ' : 'REJETÉ', 0, 6);
            c.restore();
        }

        // ----- Bandeau groupe SEC + majorité requise -----
        const sec = s.sec || {};
        const secPour = Number(sec.pour) || 0, secContre = Number(sec.contre) || 0, secAbst = Number(sec.abstention) || 0;
        const secTotal = secPour + secContre + secAbst;
        const aSec = sortieDouce((t - 5.35) / 0.5);
        if (aSec > 0 && secTotal > 0) {
            const bx = MARGE, bw = LARGEUR - 2 * MARGE, bh = 104, by = 1468 + (1 - aSec) * 26;
            c.save();
            c.globalAlpha = aSec;
            c.fillStyle = pal.secFond;
            arrondi(c, bx, by, bw, bh, 24); c.fill();
            c.fillStyle = pal.secAccent;
            c.font = police(800, 19, 'inter');
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            c.fillText('LE GROUPE SEC', bx + 28, by + 36);
            const maj = sec.majorite || (secPour > secContre && secPour > secAbst ? 'pour' : secContre > secPour && secContre > secAbst ? 'contre' : secAbst > secPour && secAbst > secContre ? 'abstention' : null);
            const majTxt = maj === 'pour' ? 'POUR' : maj === 'contre' ? 'CONTRE' : maj === 'abstention' ? 'ABSTENTION' : 'PARTAGÉ';
            c.fillStyle = pal.secAccent;
            c.font = police(700, 18, 'inter');
            c.textAlign = 'right';
            c.fillText('A VOTÉ', bx + bw - 28, by + 36);
            c.font = police(900, 36, 'mont');
            c.fillText(majTxt, bx + bw - 28, by + 80);
            c.fillStyle = pal.secTxt;
            c.textAlign = 'left';
            const detail = secPour + ' pour · ' + secContre + ' contre · ' + secAbst + (secAbst > 1 ? ' abstentions' : ' abstention');
            let taille = 29;
            c.font = police(800, taille, 'mont');
            const largeurDispo = bw - 56 - 330;
            while (taille > 21 && c.measureText(detail).width > largeurDispo) { taille--; c.font = police(800, taille, 'mont'); }
            c.fillText(detail, bx + 28, by + 80);
            c.restore();
        }
        const aMaj = sortieDouce((t - 5.55) / 0.45);
        if (aMaj > 0) {
            c.save();
            c.globalAlpha = aMaj;
            c.fillStyle = pal.encre2;
            c.font = police(600, 23, 'inter');
            c.textAlign = 'center';
            let txtMaj = exprimes + ' suffrage' + (exprimes > 1 ? 's' : '') + ' exprimé' + (exprimes > 1 ? 's' : '');
            if (requis > 0) txtMaj += ' · majorité requise : ' + requis;
            c.fillText(txtMaj, LARGEUR / 2, 1640);
            c.restore();
        }

        // ----- Pied de page -----
        const aPied = sortieDouce((t - 5.7) / 0.45);
        if (aPied > 0) {
            c.save();
            c.globalAlpha = aPied;
            c.strokeStyle = pal.filet; c.lineWidth = 2;
            c.beginPath(); c.moveTo(MARGE, 1770); c.lineTo(LARGEUR - MARGE, 1770); c.stroke();
            c.fillStyle = pal.encre; c.font = police(800, 27, 'mont');
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            c.fillText('fse.my.to/studio', MARGE, 1814);
            c.fillStyle = pal.pied; c.font = police(500, 20, 'inter');
            c.textAlign = 'right';
            c.fillText('Données publiques · L’Hémicycle', LARGEUR - MARGE, 1814);
            c.textAlign = 'left';
            c.restore();
        }

        // Légende pour « Copier le texte » et le partage.
        const detailSec = secTotal > 0
            ? 'Groupe SEC : ' + secPour + ' pour, ' + secContre + ' contre, ' + secAbst + (secAbst > 1 ? ' abstentions' : ' abstention')
            : '';
        if (typeof options.surLegende === 'function') {
            options.surLegende([
                (adopte ? 'Adopté' : 'Rejeté') + ' : ' + infos.titre + ' (' + A.dateFr(s.jour) + ')',
                'Pour ' + r.pour + ' · Contre ' + r.contre + ' · Abstention ' + r.abstentions,
                detailSec,
                'fse.my.to/studio'
            ].filter(Boolean).join(String.fromCharCode(10)));
        }
        return true;
    }

    window.FSEClip = {
        LARGEUR: LARGEUR,
        HAUTEUR: HAUTEUR,
        DUREE: DUREE,
        FPS: FPS,
        dessiner: dessinerClip
    };
})();

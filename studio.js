// ===== LE STUDIO FSE : générateur d’affiches (canvas 1080 × 1080) =====
// S’appuie sur stats-assemblee.js (window.FSEAssemblee) pour les votes et les députés.
// Aucune image n’est envoyée sur Internet : tout est dessiné dans le navigateur.
(function () {
    'use strict';
    const A = window.FSEAssemblee;
    const app = document.getElementById('studio-app');
    if (!app || !A) return;

    const W = 1080, H = 1080, M = 80;
    const canvas = document.getElementById('studio-canvas');
    const ctx = canvas.getContext('2d');
    const zoneChamps = document.getElementById('studio-champs');
    const selectTheme = document.getElementById('studio-theme');
    const zoneMessage = document.getElementById('studio-message');
    const btnTelecharger = document.getElementById('studio-telecharger');
    const btnPartager = document.getElementById('studio-partager');
    const btnCopier = document.getElementById('studio-copier');

    const CITATION_MANIFESTE = 'Les crises que nous traversons sont les effets d’un même système, le capitalisme. Abolir ce système ouvre la voie à une vie plus large, plus libre, plus sûre et plus belle.';
    const MESSAGE_TITRE = 'Le site de la FSE évolue';
    const MESSAGE_TEXTE = 'Compte, notifications, visite guidée : le site de la FSE change pour te faciliter la vie. Connecte-toi et découvre ton QG.';

    const etat = {
        modele: 'vote', theme: 'clair',
        voteId: null, deputeSlug: null,
        citationTexte: CITATION_MANIFESTE, citationAuteur: 'Le Manifeste de la FSE',
        messageTitre: MESSAGE_TITRE, messageTexte: MESSAGE_TEXTE,
        donnees: null, imageLogo: null, minuteur: null, minuteurMessage: null
    };

    const PALETTES = {
        clair: {
            fond: '#F5FAF6', fond2: '#E4F1E8', halo: 'rgba(0,150,70,0.16)',
            encre: '#0E2018', encre2: '#40584C', pied: '#51695D', filet: 'rgba(14,32,24,0.15)',
            bande: ['#D6001C', '#008233'], accent: '#D6001C',
            carte: '#FFFFFF', carteBord: 'rgba(14,32,24,0.10)',
            votePour: '#0B8A3E', voteContre: '#D6001C', voteAbst: '#B47400', absent: 'rgba(14,32,24,0.20)',
            badgeAdopteFond: '#DDF3E4', badgeAdopteTxt: '#0B5A2B',
            badgeRejeteFond: '#FBDDE1', badgeRejeteTxt: '#9E0015',
            secFond: '#0B3D24', secTxt: '#FFFFFF', secAccent: '#9BE8B6',
            guillemet: 'rgba(214,0,28,0.16)', signature: '#D6001C',
            pastilleFond: '#FBDDE1', pastilleTxt: '#9E0015'
        },
        rouge: {
            fond: '#42030B', fond2: '#120203', halo: 'rgba(255,70,90,0.30)',
            encre: '#FFFFFF', encre2: '#FFD9DD', pied: '#FFC2C9', filet: 'rgba(255,255,255,0.24)',
            bande: ['#FFFFFF', '#FFD166'], accent: '#FFD166',
            carte: 'rgba(255,255,255,0.08)', carteBord: 'rgba(255,255,255,0.22)',
            votePour: '#6FE394', voteContre: '#FF8D98', voteAbst: '#FFD166', absent: 'rgba(255,255,255,0.22)',
            badgeAdopteFond: 'rgba(111,227,148,0.20)', badgeAdopteTxt: '#B9F5CA',
            badgeRejeteFond: 'rgba(255,141,152,0.24)', badgeRejeteTxt: '#FFD0D5',
            secFond: 'rgba(255,255,255,0.10)', secTxt: '#FFFFFF', secAccent: '#FFD166',
            guillemet: 'rgba(255,255,255,0.18)', signature: '#FFD166',
            pastilleFond: 'rgba(255,255,255,0.16)', pastilleTxt: '#FFFFFF'
        }
    };

    function el(tag, cls, txt) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined && txt !== null) n.textContent = txt;
        return n;
    }
    function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }

    // ----- Utilitaires canvas -----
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
                if (c.measureText(essai).width <= largeur || !ligne) ligne = essai;
                else { lignes.push(ligne); ligne = mot; }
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
    // Dessine un texte coupé en lignes ; renvoie l’ordonnée du prochain point de départ.
    function dessiner(c, texte, x, y, largeur, interligne, maxLignes, align) {
        c.textAlign = align || 'left';
        c.textBaseline = 'alphabetic';
        let lignes = couper(c, texte, largeur);
        if (maxLignes) lignes = tronquerLignes(c, lignes, largeur, maxLignes);
        lignes.forEach(l => {
            if (l === '') y += interligne * 0.55;
            else { c.fillText(l, x, y); y += interligne; }
        });
        return y;
    }
    // Pastille arrondie ; (x, y) = coin haut gauche (ou haut droit si alignDroite). Renvoie sa largeur.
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
    function chargerImage(src) {
        return new Promise(res => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => res(null);
            img.src = src;
        });
    }
    // Couleur de texte lisible sur un fond de groupe (les couleurs vont du rouge foncé au jaune pâle).
    function contraste(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
        if (!m) return '#FFFFFF';
        const n = parseInt(m[1], 16);
        const r = (n >> 16) & 255, v = (n >> 8) & 255, b = n & 255;
        return (0.2126 * r + 0.7152 * v + 0.0722 * b) / 255 > 0.62 ? '#0E2018' : '#FFFFFF';
    }
    async function attendrePolices() {
        if (!document.fonts || !document.fonts.load) return;
        const demandes = ['900 60px Montserrat', '800 46px Montserrat', '700 30px Montserrat', '800 24px Inter', '700 24px Inter', '600 24px Inter', '500 34px Inter'];
        try { await Promise.all(demandes.map(m => document.fonts.load(m, 'FSE Éàç’«»'))); } catch (e) { /* polices système */ }
    }

    // ----- Éléments communs de l’affiche -----
    function dessinerFond(c, pal) {
        const g = c.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, pal.fond);
        g.addColorStop(1, pal.fond2);
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        const rg = c.createRadialGradient(W * 0.86, H * 0.10, 20, W * 0.86, H * 0.10, 560);
        rg.addColorStop(0, pal.halo);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, W, H);
    }
    function enTete(c, pal, texteDroite) {
        c.fillStyle = pal.bande[0];
        c.fillRect(0, 0, W / 2, 14);
        c.fillStyle = pal.bande[1];
        c.fillRect(W / 2, 0, W / 2, 14);

        const x = M, y = 58, t = 86;
        if (etat.imageLogo) {
            c.save();
            c.beginPath();
            c.arc(x + t / 2, y + t / 2, t / 2, 0, Math.PI * 2);
            c.closePath();
            c.clip();
            c.drawImage(etat.imageLogo, x, y, t, t);
            c.restore();
            c.strokeStyle = pal.filet;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x + t / 2, y + t / 2, t / 2, 0, Math.PI * 2);
            c.stroke();
        } else {
            c.fillStyle = pal.accent;
            c.beginPath();
            c.arc(x + t / 2, y + t / 2, t / 2, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = pal.fond;
            c.font = police(900, 32, 'mont');
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('FSE', x + t / 2, y + t / 2 + 2);
            c.textAlign = 'left';
            c.textBaseline = 'alphabetic';
        }
        c.fillStyle = pal.encre;
        c.font = police(900, 50, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('FSE', x + t + 26, y + 48);
        c.fillStyle = pal.encre2;
        c.font = police(500, 23, 'inter');
        c.fillText('Fédération Socialiste et Écologiste', x + t + 26, y + 82);
        if (texteDroite) {
            c.fillStyle = pal.encre2;
            c.font = police(700, 24, 'inter');
            c.textAlign = 'right';
            c.fillText(texteDroite, W - M, y + 52);
            c.textAlign = 'left';
        }
    }
    function piedDePage(c, pal, droite) {
        c.strokeStyle = pal.filet;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(M, 994);
        c.lineTo(W - M, 994);
        c.stroke();
        c.fillStyle = pal.encre;
        c.font = police(800, 30, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('fse.my.to', M, 1042);
        c.fillStyle = pal.pied;
        c.font = police(500, 24, 'inter');
        c.textAlign = 'right';
        c.fillText(droite || 'Données publiques · L’Hémicycle', W - M, 1042);
        c.textAlign = 'left';
    }

    // ----- Modèle « Résultat d’un vote » -----
    function modeleVote(c, pal) {
        const m = etat.donnees.modele;
        const s = m.scrutinParId.get(Number(etat.voteId)) || m.scrutins[0];
        if (!s) return false;
        const r = s.resultat;
        const adopte = r.adopte;
        const exprimes = r.pour + r.contre + r.abstentions;
        const inscrits = r.inscrits || s.sieges || (exprimes + 0);

        dessinerFond(c, pal);
        enTete(c, pal, A.dateCourte(s.jour));

        // Badge de résultat + nature du texte
        const yBadge = 190;
        const largBadge = pastille(c, adopte ? 'ADOPTÉ' : 'REJETÉ', M, yBadge, adopte ? pal.badgeAdopteFond : pal.badgeRejeteFond, adopte ? pal.badgeAdopteTxt : pal.badgeRejeteTxt, 26, 800, false);
        const nature = s.type === 'amendement' ? 'Amendement' : s.type === 'motion' ? 'Motion' : 'Proposition de loi';
        const natureTxt = nature + (s.type !== 'amendement' && s.texte && s.texte.numero ? ' n°' + s.texte.numero : '');
        c.fillStyle = pal.encre2;
        c.font = police(700, 25, 'inter');
        c.textBaseline = 'middle';
        c.fillText(natureTxt, M + largBadge + 20, yBadge + 27);
        c.textBaseline = 'alphabetic';

        // Titre + objet
        c.fillStyle = pal.encre;
        c.font = police(800, 46, 'mont');
        let y = dessiner(c, s.titre, M, 282, W - 2 * M, 56, 2);
        if (s.objet && s.objet !== s.titre) {
            c.fillStyle = pal.encre2;
            c.font = police(500, 25, 'inter');
            dessiner(c, s.objet, M, y + 2, W - 2 * M, 35, 2);
        }

        // Trois grands chiffres à gauche
        const T = 474;
        const lignes = [
            { n: r.pour, lib: 'POUR', coul: pal.votePour },
            { n: r.contre, lib: 'CONTRE', coul: pal.voteContre },
            { n: r.abstentions, lib: 'ABSTENTION', coul: pal.voteAbst }
        ];
        lignes.forEach((l, i) => {
            const base = T + 74 + i * 100;
            c.textAlign = 'left';
            c.textBaseline = 'alphabetic';
            c.fillStyle = l.coul;
            c.font = police(900, 74, 'mont');
            const numTxt = String(l.n);
            c.fillText(numTxt, M, base);
            const xLib = M + Math.max(c.measureText(numTxt).width, 74) + 22;
            c.fillStyle = pal.encre2;
            c.font = police(700, 23, 'inter');
            c.fillText(l.lib, xLib + 4, base - 40);
            // Barre de proportion (sur les votants)
            const largeurBarre = 196;
            const xBarre = xLib + 4, yBarre = base - 22;
            c.fillStyle = pal.filet;
            arrondi(c, xBarre, yBarre, largeurBarre, 14, 7);
            c.fill();
            const part = exprimes > 0 ? l.n / exprimes : 0;
            if (part > 0) {
                c.fillStyle = l.coul;
                arrondi(c, xBarre, yBarre, Math.max(14, largeurBarre * part), 14, 7);
                c.fill();
            }
        });

        // Hémicycle à droite : sièges placés par FSEAssemblee (A.hemicycle), groupes de gauche à droite dans
        // l'ordre politique officiel (IC, SEC, DH, LA, RPF, IRL, UM, NI). On passe les effectifs du scrutin
        // (s.groupes), pas les effectifs actuels : le 13 décembre, l'Assemblée comptait 50 sièges et le SEC 7 députés.
        const echelle = 0.86;
        const cx = 744, cy = T + 12 + 282 * echelle;
        // Votes de chaque groupe, dans l'ordre des bulletins (pour, contre, abstention, puis nom) ;
        // chaque siège de l'hémicycle consomme le vote suivant de son propre groupe.
        const restesVotes = {};
        s.bulletins.forEach(b => {
            const sig = b.sigle || 'NI';
            if (!restesVotes[sig]) restesVotes[sig] = [];
            restesVotes[sig].push(b.vote);
        });
        const effectifs = A.effectifsScrutin(s, m);
        A.hemicycle(effectifs, { cx: cx, cy: cy, echelle: echelle }).forEach(pt => {
            const file = (pt.sigle && restesVotes[pt.sigle]) || [];
            const v = file.shift();
            c.fillStyle = v === 'pour' ? pal.votePour : v === 'contre' ? pal.voteContre : v === 'abstention' ? pal.voteAbst : pal.absent;
            c.beginPath();
            c.arc(pt.x, pt.y, 10.5, 0, Math.PI * 2);
            c.fill();
        });
        c.fillStyle = pal.encre2;
        c.font = police(600, 23, 'inter');
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(exprimes + ' votants sur ' + inscrits + ' inscrits', cx, cy + 42);
        c.textAlign = 'left';

        // Bandeau du groupe SEC
        const bx = M, by = 800, bw = W - 2 * M, bh = 164;
        c.fillStyle = pal.secFond;
        arrondi(c, bx, by, bw, bh, 28);
        c.fill();
        c.fillStyle = pal.secAccent;
        c.font = police(700, 23, 'inter');
        c.textAlign = 'left';
        c.fillText('LE GROUPE SEC À CE VOTE', bx + 40, by + 50);
        c.fillStyle = pal.secTxt;
        c.font = police(800, 34, 'mont');
        c.fillText(s.sec.pour + ' pour · ' + s.sec.contre + ' contre · ' + s.sec.abstention + (s.sec.abstention > 1 ? ' abstentions' : ' abstention'), bx + 40, by + 96);
        const secTotal = s.sec.pour + s.sec.contre + s.sec.abstention;
        // Effectif du groupe SEC au moment du scrutin, déjà calculé dans `effectifs` (A.effectifsScrutin).
        const secEff = effectifs.find(g => g.sigle === 'SEC');
        const secSieges = secEff ? secEff.sieges : (((m.groupeParSigle.get('SEC') || {}).sieges) || secTotal);
        const secAbsents = Math.max(0, secSieges - secTotal);
        c.fillStyle = pal.secAccent;
        c.font = police(500, 23, 'inter');
        c.fillText(secSieges + ' députés' + (secAbsents > 0 ? ' · ' + secAbsents + (secAbsents > 1 ? ' n’ont pas voté' : ' n’a pas voté') : ' · tous ont voté'), bx + 40, by + 134);
        const maj = s.sec.majorite;
        const majTxt = maj === 'pour' ? 'POUR' : maj === 'contre' ? 'CONTRE' : maj === 'abstention' ? 'ABSTENTION' : 'PARTAGÉ';
        c.fillStyle = pal.secAccent;
        c.font = police(900, 42, 'mont');
        c.textAlign = 'right';
        c.fillText(majTxt, bx + bw - 40, by + 104);
        c.textAlign = 'left';

        piedDePage(c, pal, 'Vote public · ' + (s.texte && s.texte.numero ? 'Texte n°' + s.texte.numero : 'L’Hémicycle'));
        majLegende(
            (adopte ? 'Adopté' : 'Rejeté') + ' : ' + s.titre + ' (' + A.dateFr(s.jour) + ')\r\n' +
            'Pour ' + r.pour + ' · Contre ' + r.contre + ' · Abstention ' + r.abstentions + '\r\n' +
            'Groupe SEC : ' + s.sec.pour + ' pour, ' + s.sec.contre + ' contre, ' + s.sec.abstention + (s.sec.abstention > 1 ? ' abstentions' : ' abstention') + '\r\n' +
            'fse.my.to'
        );
        return true;
    }

    // ----- Modèle « Carte de député » -----
    function modeleDepute(c, pal) {
        const m = etat.donnees.modele;
        const d = m.deputeParSlug.get(etat.deputeSlug) || m.deputes[0];
        if (!d) return false;

        dessinerFond(c, pal);
        enTete(c, pal, m.legislature.nom);

        const cx = W / 2;
        // Halo + avatar aux initiales
        c.fillStyle = pal.filet;
        c.beginPath();
        c.arc(cx, 372, 182, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = d.couleur;
        c.beginPath();
        c.arc(cx, 372, 158, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = contraste(d.couleur);
        c.font = police(900, 128, 'mont');
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(d.initiales, cx, 380);
        c.textBaseline = 'alphabetic';

        // Nom (réduit si trop long)
        let tailleNom = 72;
        c.font = police(900, tailleNom, 'mont');
        while (c.measureText(d.nom).width > W - 2 * M && tailleNom > 40) {
            tailleNom -= 4;
            c.font = police(900, tailleNom, 'mont');
        }
        c.fillStyle = pal.encre;
        c.fillText(d.nom, cx, 620);

        // Groupe avec pastille de couleur
        const ligneGrp = d.groupe + ' — ' + d.groupeNom + (d.president ? ' · Président·e' : '');
        c.font = police(600, 29, 'inter');
        const lg = c.measureText(ligneGrp).width;
        c.textAlign = 'left';
        c.fillStyle = d.couleur;
        c.beginPath();
        c.arc(cx - lg / 2 - 20, 668, 10, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = pal.encre2;
        c.fillText(ligneGrp, cx - lg / 2, 678);

        // Statut
        c.textAlign = 'center';
        c.fillStyle = pal.pied;
        c.font = police(500, 24, 'inter');
        const statut = d.actif
            ? (d.depuis ? 'En poste depuis le ' + A.dateFr(d.depuis) : 'En poste')
            : 'N’est plus en poste';
        c.fillText(statut, cx, 718);

        // Trois tuiles de chiffres
        const tx = M, ty = 748, tw = W - 2 * M, th = 202;
        c.fillStyle = pal.carte;
        arrondi(c, tx, ty, tw, th, 30);
        c.fill();
        c.strokeStyle = pal.carteBord;
        c.lineWidth = 2;
        arrondi(c, tx, ty, tw, th, 30);
        c.stroke();

        const tuiles = [
            { v: d.participation === null ? '—' : d.participation + ' %', l: 'Participation', s: d.exprimes + (d.exprimes > 1 ? ' votes sur ' : ' vote sur ') + d.scrutinsPeriode + ' scrutins' }
        ];
        if (d.groupe === 'NI') {
            tuiles.push({ v: String(d.exprimes), l: 'Votes exprimés', s: d.nonVotes + ' scrutin' + (d.nonVotes > 1 ? 's' : '') + ' sans vote' });
        } else {
            tuiles.push({ v: d.loyaute === null ? '—' : d.loyaute + ' %', l: d.groupe === 'SEC' ? 'Loyauté au SEC' : 'Loyauté au groupe', s: d.groupe === 'SEC' ? 'ligne majoritaire du SEC' : 'ligne majoritaire du groupe' });
        }
        if (d.groupe !== 'SEC' && d.groupe !== 'NI') {
            tuiles.push({ v: d.accordSec === null ? '—' : d.accordSec + ' %', l: 'Accord avec le SEC', s: 'comme la majorité du SEC' });
        } else {
            tuiles.push({ v: String(d.textes.length), l: d.textes.length > 1 ? 'Textes déposés' : 'Texte déposé', s: 'à l’Assemblée' });
        }
        const colW = tw / 3;
        tuiles.forEach((t, i) => {
            const xc = tx + colW * i + colW / 2;
            c.textAlign = 'center';
            c.fillStyle = pal.encre;
            c.font = police(900, 58, 'mont');
            c.fillText(t.v, xc, ty + 92);
            c.fillStyle = pal.encre2;
            c.font = police(700, 23, 'inter');
            c.fillText(t.l, xc, ty + 138);
            c.fillStyle = pal.pied;
            c.font = police(500, 20, 'inter');
            c.fillText(t.s, xc, ty + 170);
            if (i > 0) {
                c.strokeStyle = pal.filet;
                c.lineWidth = 2;
                c.beginPath();
                c.moveTo(tx + colW * i, ty + 40);
                c.lineTo(tx + colW * i, ty + th - 40);
                c.stroke();
            }
        });
        c.textAlign = 'left';

        piedDePage(c, pal, m.legislature.nom + ' · L’Hémicycle');
        majLegende(
            d.nom + ' (' + d.groupe + (d.actif ? '' : ', ancien') + ')' + '\r\n' +
            (d.participation === null ? '' : 'Participation : ' + d.participation + ' % (' + d.exprimes + ' votes sur ' + d.scrutinsPeriode + ' scrutins)' + '\r\n') +
            (d.groupe !== 'NI' && d.loyaute !== null ? 'Loyauté au groupe : ' + d.loyaute + ' %' + '\r\n' : '') +
            (d.groupe !== 'SEC' && d.accordSec !== null ? 'Accord avec le SEC : ' + d.accordSec + ' %' + '\r\n' : '') +
            'fse.my.to/assemblee/#depute-' + d.slug
        );
        return true;
    }

    // ----- Modèle « Citation » -----
    function modeleCitation(c, pal) {
        dessinerFond(c, pal);
        enTete(c, pal, 'Citation');

        // Guillemet décoratif
        c.fillStyle = pal.guillemet;
        c.font = police(900, 320, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('“', M - 14, 470);

        const brut = String(etat.citationTexte || '').trim();
        if (!brut) {
            c.fillStyle = pal.pied;
            c.font = police(600, 40, 'inter');
            c.fillText('Écris ta citation dans le champ à gauche.', M, 600);
            piedDePage(c, pal);
            majLegende('');
            return true;
        }
        const texte = /^[«"“]/.test(brut) ? brut : '« ' + brut + ' »';
        const longueur = texte.length;
        const taille = longueur <= 90 ? 62 : longueur <= 160 ? 54 : longueur <= 250 ? 46 : 40;
        const interligne = Math.round(taille * 1.34);
        const largeur = W - 2 * M;
        c.font = police(800, taille, 'mont');
        c.fillStyle = pal.encre;
        c.textAlign = 'left';
        const lignes = tronquerLignes(c, couper(c, texte, largeur), largeur, Math.max(2, Math.floor(520 / interligne)));
        const hauteur = lignes.length * interligne;
        let y = 380 + Math.max(0, (500 - hauteur) / 2) + taille;
        lignes.forEach(l => {
            if (l === '') { y += interligne * 0.55; return; }
            c.fillText(l, M, y);
            y += interligne;
        });

        // Signature
        const auteur = String(etat.citationAuteur || '').trim();
        if (auteur) {
            const signature = auteur.indexOf('—') === 0 ? auteur : '— ' + auteur;
            const largeurMax = W - 2 * M;
            let tailleSignature = 36;
            c.font = police(800, tailleSignature, 'mont');
            // Une signature longue (jusqu'à 60 caractères) rétrécit pour tenir dans la marge.
            while (tailleSignature > 22 && c.measureText(signature).width > largeurMax) {
                tailleSignature -= 2;
                c.font = police(800, tailleSignature, 'mont');
            }
            c.fillStyle = pal.signature;
            c.textAlign = 'right';
            c.fillText(signature, W - M, 926);
            c.textAlign = 'left';
        }

        piedDePage(c, pal, 'Citation');
        majLegende('« ' + brut.replace(/^[«"“]\s*/, '').replace(/\s*[»"”]$/, '') + ' »' + (auteur ? ' — ' + auteur.replace(/^—\s*/, '') : '') + '\r\nfse.my.to');
        return true;
    }

    // ----- Modèle « Message » -----
    function modeleMessage(c, pal) {
        dessinerFond(c, pal);
        enTete(c, pal, 'Message');

        pastille(c, 'FSE', M, 192, pal.pastilleFond, pal.pastilleTxt, 24, 800, false);

        const titre = String(etat.messageTitre || '').trim() || 'Titre du message';
        const corps = String(etat.messageTexte || '').trim();
        const largeur = W - 2 * M;
        let tailleTitre = 60;
        c.font = police(900, tailleTitre, 'mont');
        // Titre plus compact s’il est long
        if (titre.length > 46) tailleTitre = 52;
        if (titre.length > 74) tailleTitre = 46;
        c.font = police(900, tailleTitre, 'mont');
        c.fillStyle = pal.encre;
        c.textAlign = 'left';
        let y = dessiner(c, titre, M, 318, largeur, Math.round(tailleTitre * 1.2), 3);

        // Filet de couleur
        c.fillStyle = pal.accent;
        arrondi(c, M, y + 2, 120, 10, 5);
        c.fill();
        y += 34;

        if (corps) {
            c.fillStyle = pal.encre2;
            c.font = police(500, 33, 'inter');
            const interligne = 48;
            const maxLignes = Math.max(2, Math.floor((956 - y) / interligne));
            dessiner(c, corps, M, y + 42, largeur, interligne, maxLignes);
        }

        piedDePage(c, pal, 'Message');
        majLegende(titre + '\r\n' + corps.replace(/\r?\n/g, ' ') + '\r\nfse.my.to');
        return true;
    }

    let legendeCourante = '';
    function majLegende(txt) { legendeCourante = txt || ''; }

    function rendre() {
        if (!etat.donnees) return;
        const pal = PALETTES[etat.theme] || PALETTES.clair;
        ctx.save();
        ctx.clearRect(0, 0, W, H);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        let ok = true;
        if (etat.modele === 'vote') ok = modeleVote(ctx, pal);
        else if (etat.modele === 'depute') ok = modeleDepute(ctx, pal);
        else if (etat.modele === 'citation') ok = modeleCitation(ctx, pal);
        else if (etat.modele === 'message') ok = modeleMessage(ctx, pal);
        ctx.restore();
        if (ok) {
            const resume = etat.modele === 'vote' ? 'Résultat d’un vote'
                : etat.modele === 'depute' ? 'Carte de député'
                : etat.modele === 'citation' ? 'Citation' : 'Message';
            canvas.setAttribute('aria-label', 'Aperçu de l’affiche : ' + resume);
        }
    }
    function rendreDiffere() {
        clearTimeout(etat.minuteur);
        etat.minuteur = setTimeout(rendre, 90);
    }

    function afficherMessage(txt, erreur) {
        zoneMessage.textContent = txt || '';
        zoneMessage.classList.toggle('studio-message-erreur', !!erreur);
        clearTimeout(etat.minuteurMessage);
        if (txt) etat.minuteurMessage = setTimeout(() => { zoneMessage.textContent = ''; zoneMessage.classList.remove('studio-message-erreur'); }, 5000);
    }

    // ----- Champs du formulaire -----
    function construireChamps() {
        const m = etat.donnees.modele;
        vider(zoneChamps);

        if (etat.modele === 'vote') {
            const label = el('label', 'studio-label', 'Scrutin');
            label.htmlFor = 'studio-vote';
            const select = el('select', 'ass-select studio-select');
            select.id = 'studio-vote';
            // Seuls les scrutins de la législature en cours : les effectifs des groupes et les votes
            // des députés ne sont connus que pour ceux-là (une affiche juste comme celle du 13 décembre).
            m.scrutins.forEach(s => {
                const o = el('option', '', A.dateCourte(s.jour) + ' — ' + s.titre + ' (' + (s.resultat.adopte ? 'adopté' : 'rejeté') + ')');
                o.value = String(s.id);
                select.appendChild(o);
            });
            select.value = String(etat.voteId);
            select.addEventListener('change', () => { etat.voteId = Number(select.value); rendre(); });
            const aide = el('p', 'studio-aide', 'Le résultat, le titre et le vote du groupe SEC viennent de /votes.json (données publiques de L’Hémicycle).');
            zoneChamps.append(label, select, aide);
        } else if (etat.modele === 'depute') {
            const label = el('label', 'studio-label', 'Député');
            label.htmlFor = 'studio-depute';
            const select = el('select', 'ass-select studio-select');
            select.id = 'studio-depute';
            m.deputes.forEach(d => {
                const o = el('option', '', d.nom + ' — ' + d.groupe + (d.actif ? '' : ' (ancien)'));
                o.value = d.slug;
                select.appendChild(o);
            });
            select.value = etat.deputeSlug;
            select.addEventListener('change', () => { etat.deputeSlug = select.value; rendre(); });
            const aide = el('p', 'studio-aide', 'Chiffres calculés sur les ' + m.stats.nbScrutins + ' scrutins de la ' + m.legislature.nom + '.');
            zoneChamps.append(label, select, aide);
        } else if (etat.modele === 'citation') {
            const label = el('label', 'studio-label', 'Texte de la citation');
            label.htmlFor = 'studio-citation-texte';
            const ta = el('textarea', 'ass-champ studio-textarea');
            ta.id = 'studio-citation-texte';
            ta.rows = 4;
            ta.maxLength = 300;
            ta.value = etat.citationTexte;
            ta.addEventListener('input', () => { etat.citationTexte = ta.value; rendreDiffere(); });
            const label2 = el('label', 'studio-label', 'Signature');
            label2.htmlFor = 'studio-citation-auteur';
            const inp = el('input', 'ass-champ');
            inp.type = 'text';
            inp.id = 'studio-citation-auteur';
            inp.maxLength = 60;
            inp.value = etat.citationAuteur;
            inp.addEventListener('input', () => { etat.citationAuteur = inp.value; rendreDiffere(); });
            const exemples = el('div', 'studio-exemples');
            const b1 = el('button', 'studio-exemple', 'Manifeste FSE');
            b1.type = 'button';
            b1.addEventListener('click', () => { etat.citationTexte = CITATION_MANIFESTE; etat.citationAuteur = 'Le Manifeste de la FSE'; construireChamps(); rendre(); });
            const b2 = el('button', 'studio-exemple', 'République socialiste');
            b2.type = 'button';
            b2.addEventListener('click', () => { etat.citationTexte = 'Pour une République socialiste, écologique et universelle.'; etat.citationAuteur = 'La FSE'; construireChamps(); rendre(); });
            exemples.append(b1, b2);
            zoneChamps.append(label, ta, label2, inp, exemples);
        } else {
            const label = el('label', 'studio-label', 'Titre');
            label.htmlFor = 'studio-message-titre';
            const inp = el('input', 'ass-champ');
            inp.type = 'text';
            inp.id = 'studio-message-titre';
            inp.maxLength = 90;
            inp.value = etat.messageTitre;
            inp.addEventListener('input', () => { etat.messageTitre = inp.value; rendreDiffere(); });
            const label2 = el('label', 'studio-label', 'Texte');
            label2.htmlFor = 'studio-message-texte';
            const ta = el('textarea', 'ass-champ studio-textarea');
            ta.id = 'studio-message-texte';
            ta.rows = 5;
            ta.maxLength = 480;
            ta.value = etat.messageTexte;
            ta.addEventListener('input', () => { etat.messageTexte = ta.value; rendreDiffere(); });
            const aide = el('p', 'studio-aide', 'Le texte est coupé automatiquement s’il dépasse la place disponible.');
            zoneChamps.append(label, inp, label2, ta, aide);
        }
    }

    function majOnglets() {
        document.querySelectorAll('.studio-modele').forEach(b => {
            const actif = b.dataset.modele === etat.modele;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', actif ? 'true' : 'false');
        });
    }

    // ----- Téléchargement, partage, copie -----
    function nomFichier() {
        if (etat.modele === 'depute') return 'fse-depute-' + (etat.deputeSlug || 'depute') + '.png';
        if (etat.modele === 'vote') {
            const m = etat.donnees && etat.donnees.modele;
            const s = m ? (m.scrutinParId.get(Number(etat.voteId)) || m.scrutins[0]) : null;
            const mm = s && /n°\s*([0-9A-Za-z-]+)/.exec(s.titre || '');
            const num = s ? (s.type === 'amendement' && mm ? mm[1] : (s.texte && s.texte.numero ? s.texte.numero : s.jour)) : etat.voteId;
            return 'fse-vote-' + String(num).replace(/[^0-9A-Za-z_-]+/g, '-') + '.png';
        }
        return 'fse-' + etat.modele + '.png';
    }
    function telecharger() {
        if (!etat.donnees) return;
        const nom = nomFichier();
        const lancer = href => {
            const a = document.createElement('a');
            a.href = href;
            a.download = nom;
            document.body.appendChild(a);
            a.click();
            a.remove();
        };
        if (canvas.toBlob) {
            canvas.toBlob(blob => {
                if (!blob) { afficherMessage('Impossible de créer l’image. Réessaie.', true); return; }
                const url = URL.createObjectURL(blob);
                lancer(url);
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                afficherMessage('Affiche téléchargée : ' + nom);
            }, 'image/png');
        } else {
            try { lancer(canvas.toDataURL('image/png')); afficherMessage('Affiche téléchargée : ' + nom); }
            catch (e) { afficherMessage('Impossible de créer l’image. Réessaie.', true); }
        }
    }
    function copieSecours(txt) {
        try {
            const ta = document.createElement('textarea');
            ta.value = txt;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        } catch (e) { return false; }
    }
    function copierTexte(txt) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(txt).then(() => true).catch(() => copieSecours(txt));
        }
        return Promise.resolve(copieSecours(txt));
    }
    function partager() {
        if (!etat.donnees) return;
        const legende = legendeCourante || 'fse.my.to';
        const repli = () => {
            copierTexte(legende).then(ok => afficherMessage(ok ? 'Texte de l’affiche copié. Télécharge l’image et colle les deux.' : 'Télécharge l’affiche pour la partager.'));
        };
        if (!canvas.toBlob) { repli(); return; }
        canvas.toBlob(blob => {
            const fin = async () => {
                try {
                    if (blob && navigator.canShare && navigator.share) {
                        const fichier = new File([blob], nomFichier(), { type: 'image/png' });
                        if (navigator.canShare({ files: [fichier] })) {
                            await navigator.share({ files: [fichier], title: 'FSE', text: legende });
                            afficherMessage('Affiche partagée.');
                            return;
                        }
                    }
                    if (navigator.share) {
                        await navigator.share({ title: 'FSE', text: legende, url: 'https://fse.my.to/studio/' });
                        afficherMessage('Lien partagé.');
                        return;
                    }
                    repli();
                } catch (e) {
                    if (e && e.name === 'AbortError') return;
                    repli();
                }
            };
            fin();
        }, 'image/png');
    }

    // ----- Démarrage -----
    function erreurChargement() {
        vider(zoneChamps);
        zoneChamps.appendChild(el('p', 'ass-vide', 'Impossible de charger les votes et les députés pour le moment. Vérifie ta connexion puis réessaie.'));
        const b = el('button', 'compte-btn primaire', 'Réessayer');
        b.type = 'button';
        b.addEventListener('click', () => { vider(zoneChamps); zoneChamps.appendChild(el('p', 'studio-chargement', 'Chargement des votes et des députés…')); demarrer(); });
        zoneChamps.appendChild(b);
    }

    async function demarrer() {
        try {
            const resultats = await Promise.all([A.charger(), chargerImage('/icone-192.png'), attendrePolices()]);
            const donnees = resultats[0];
            etat.donnees = donnees;
            etat.imageLogo = resultats[1];
            const m = donnees.modele;
            const params = new URLSearchParams(location.search);
            const modeleParam = params.get('modele');
            if (['vote', 'depute', 'citation', 'message'].indexOf(modeleParam) !== -1) etat.modele = modeleParam;
            const voteParam = Number(params.get('vote'));
            if (voteParam && m.scrutins.some(x => x.id === voteParam)) { etat.voteId = voteParam; if (!modeleParam && !params.get('depute')) etat.modele = 'vote'; }
            const deputeParam = params.get('depute');
            if (deputeParam && m.deputeParSlug.has(deputeParam)) { etat.deputeSlug = deputeParam; if (!modeleParam) etat.modele = 'depute'; }
            if (!etat.voteId) etat.voteId = m.scrutins.length ? m.scrutins[0].id : null;
            if (!etat.deputeSlug) etat.deputeSlug = m.deputes.length ? m.deputes[0].slug : null;
            majOnglets();
            construireChamps();
            rendre();
        } catch (e) {
            erreurChargement();
        }
    }

    // Événements
    document.querySelectorAll('.studio-modele').forEach(b => {
        b.addEventListener('click', () => {
            if (!etat.donnees || b.dataset.modele === etat.modele) return;
            etat.modele = b.dataset.modele;
            majOnglets();
            construireChamps();
            rendre();
        });
    });
    selectTheme.addEventListener('change', () => { etat.theme = selectTheme.value; rendre(); });
    btnTelecharger.addEventListener('click', telecharger);
    btnPartager.addEventListener('click', partager);
    btnCopier.addEventListener('click', () => {
        if (!legendeCourante) return;
        copierTexte(legendeCourante).then(ok => afficherMessage(ok ? 'Texte copié.' : 'Copie impossible : sélectionne le texte manuellement.', !ok));
    });

    demarrer();
})();

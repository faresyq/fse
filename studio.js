// ===== LE STUDIO FSE : générateur d’affiches (1080 × 1080, 1080 × 1350 pour « Une de journal ») et de clips verticaux (1080 × 1920) =====
// S’appuie sur stats-assemblee.js (window.FSEAssemblee) pour les votes et les députés.
// Aucune image n’est envoyée sur Internet : tout est dessiné dans le navigateur.
(function () {
    'use strict';
    const A = window.FSEAssemblee;
    const app = document.getElementById('studio-app');
    if (!app || !A) return;

    const M = 80;
    let W = 1080, H = 1080;
    const canvas = document.getElementById('studio-canvas');
    const ctx = canvas.getContext('2d');
    const zoneChamps = document.getElementById('studio-champs');
    const selectTheme = document.getElementById('studio-theme');
    const aideFormat = document.getElementById('studio-aide-format');
    const zoneMessage = document.getElementById('studio-message');
    const btnTelecharger = document.getElementById('studio-telecharger');
    const btnPartager = document.getElementById('studio-partager');
    const btnCopier = document.getElementById('studio-copier');
    const btnCopierImage = document.getElementById('studio-copier-image');
    const actionsClip = document.getElementById('studio-clip-actions');
    const btnClipEnregistrer = document.getElementById('studio-clip-enregistrer');
    const btnClipJouer = document.getElementById('studio-clip-jouer');
    const btnClipTelecharger = document.getElementById('studio-clip-telecharger');
    const zoneResultatClip = document.getElementById('studio-clip-resultat');
    const videoClip = document.getElementById('studio-clip-video');
    const infoClip = document.getElementById('studio-clip-info');

    const DUREE_CLIP = 8;
    const FPS_CLIP = 30;

    const CITATION_MANIFESTE = 'Les crises que nous traversons sont les effets d’un même système, le capitalisme. Abolir ce système ouvre la voie à une vie plus large, plus libre, plus sûre et plus belle.';
    const MESSAGE_TITRE = 'Le site de la FSE évolue';
    const MESSAGE_TEXTE = 'Compte, notifications, visite guidée : le site de la FSE change pour te faciliter la vie. Connecte-toi et découvre ton QG.';

    const etat = {
        modele: 'vote', theme: 'clair',
        voteId: null, deputeSlug: null,
        citationTexte: CITATION_MANIFESTE, citationAuteur: 'Le Manifeste de la FSE',
        messageTitre: MESSAGE_TITRE, messageTexte: MESSAGE_TEXTE,
        uneJournal: 'L’HÉMICYCLE', uneTitre: '', uneChapeau: '', uneSujet: null,
        clip: { raf: 0, debut: 0, temps: 0, lecture: false, enregistrement: false, recorder: null, flux: null, morceaux: [], url: null, blob: null, mime: '', minuterie: null },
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

    // Palettes de « Une de journal » : papier crème et encre noire, ou édition rouge.
    const PALETTES_UNE = {
        clair: {
            papier: '#F4EEDF', papier2: '#E9DECA', halo: 'rgba(255,255,255,0.5)', grain: 'rgba(70,45,20,0.055)',
            encre: '#18130E', encre2: '#4A4034', pied: '#6B5F50',
            filet: 'rgba(24,19,14,0.22)', filetFort: 'rgba(24,19,14,0.78)',
            tous: '#D6001C', bande2: '#008233', rouge: '#B10F27',
            carton: 'rgba(24,19,14,0.05)', cartonBord: 'rgba(24,19,14,0.24)',
            pour: '#0B6B3A', contre: '#B10F27', abst: '#966200', absent: 'rgba(24,19,14,0.18)',
            tamponAdopte: '#0B6B3A', tamponRejete: '#B10F27', logoFond: '#D6001C'
        },
        rouge: {
            papier: '#3B050C', papier2: '#180204', halo: 'rgba(255,70,90,0.26)', grain: 'rgba(255,255,255,0.035)',
            encre: '#FFF5EA', encre2: '#FFD8CB', pied: '#F0B8A8',
            filet: 'rgba(255,245,234,0.24)', filetFort: 'rgba(255,245,234,0.8)',
            tous: '#FFD166', bande2: '#FFF5EA', rouge: '#FFD166',
            carton: 'rgba(255,255,255,0.07)', cartonBord: 'rgba(255,255,255,0.24)',
            pour: '#8CF0B0', contre: '#FF8B97', abst: '#FFD166', absent: 'rgba(255,255,255,0.22)',
            tamponAdopte: '#8CF0B0', tamponRejete: '#FF8B97', logoFond: '#FFD166'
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
    function policeSerif(poids, taille, italique) {
        return (italique ? 'italic ' : '') + poids + ' ' + taille + 'px Georgia, "Times New Roman", "Noto Serif", serif';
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

    // Sièges de l’hémicycle colorés selon le vote de chaque député ; renvoie les effectifs du scrutin.
    function dessinerHemicycle(c, s, m, couleurs, cx, cy, echelle, rayon) {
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
            c.fillStyle = v === 'pour' ? couleurs.pour : v === 'contre' ? couleurs.contre : v === 'abstention' ? couleurs.abstention : couleurs.absent;
            c.beginPath();
            c.arc(pt.x, pt.y, rayon, 0, Math.PI * 2);
            c.fill();
        });
        return effectifs;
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
        const effectifs = dessinerHemicycle(c, s, m, { pour: pal.votePour, contre: pal.voteContre, abstention: pal.voteAbst, absent: pal.absent }, cx, cy, echelle, 10.5);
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

    // ----- Modèle « Une de journal » (1080 × 1350) -----
    function majusculeInitiale(t) {
        const s = String(t || '').trim();
        return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
    }
    function dateFrUne(v) {
        return String(A.dateFr(v) || '').replace(/^1\s+/, '1er ');
    }
    function dateCourteUne(v) {
        return String(A.dateCourte(v) || '').replace(/^1\s+/, '1er ');
    }
    function dateLongueFr(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
        if (!m) return dateFrUne(iso);
        const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
        try {
            const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
            return majusculeInitiale(s.replace(/\b1\s+(?=[a-zàâäéèêëîïôöùûüç])/i, '1er '));
        } catch (e) { return dateFrUne(iso); }
    }
    // Sujet lisible tiré de l’objet d’une proposition de loi ou du titre d’un texte.
    function sujetTexteUne(s) {
        let t = String(s.objet || (s.texte && s.texte.titre) || s.titre || '').trim();
        t = t.replace(/^Proposition de loi(?: constitutionnelle)?\s*(?:N°|n°|nº)?\s*[0-9A-Za-z-]+\s*[:.\-–—]?\s*/i, '');
        t = t.replace(/^[\s:.\-–—]+/, '');
        t = t.replace(/^(?:visant\s+(?:[àa]\s+)?|de\s+|d[’'])/i, '');
        t = t.replace(/\s+et\s+à\s+/gi, ' et ').replace(/'/g, '’');
        t = t.replace(/\s*[.;,]+$/g, '');
        return majusculeInitiale(t.replace(/^[\s:.\-–—]+/, ''));
    }
    function sujetAmendementUne(s) {
        const src = String(s.objet || '').trim();
        if (!src || /^Proposition de loi/i.test(src) || /^Motion/i.test(src)) return '';
        let t = src.replace(/^Amendement\s*(?:N°|n°|nº)?\s*[0-9A-Za-z-]+\s*(?::|—|–|-)?\s*/i, '');
        t = t.replace(/^[\(\s:—–-]+/, '').replace(/[\)\s.;,]+$/g, '');
        if (!t || /^Proposition de loi/i.test(t) || /^[Dd]e la proposition de loi/i.test(t) || t.length < 3) return '';
        return majusculeInitiale(t.replace(/'/g, '’'));
    }
    // Titre, rubrique et chapeau automatiques d’après le scrutin.
    function contenuUne(s) {
        const adopt = !!s.resultat.adopte;
        const numTexte = s.texte && s.texte.numero ? String(s.texte.numero) : '';
        const refTexte = String((s.texte && s.texte.titre) || s.objet || s.titre || '');
        const constitutionnelle = /loi constitutionnelle/i.test(refTexte + ' ' + (s.titre || ''));
        let kicker = 'SCRUTIN PUBLIC', titreAuto = '', chapeauAuto = '';
        if (s.type === 'amendement') {
            const mm = /n°\s*([0-9A-Za-z-]+)/i.exec(s.titre || '') || /n°\s*([0-9A-Za-z-]+)/i.exec(s.objet || '');
            const num = mm ? mm[1] : '';
            kicker = 'AMENDEMENT' + (num ? ' N°' + num : '');
            titreAuto = 'L’Assemblée ' + (adopt ? 'adopte' : 'rejette') + ' l’amendement' + (num ? ' n°' + num : '');
            chapeauAuto = sujetAmendementUne(s) || sujetTexteUne(s);
        } else if (s.type === 'motion') {
            const mm = /N°\s*([0-9A-Za-z-]+)/i.exec(s.titre || '') || /N°\s*([0-9A-Za-z-]+)/i.exec(s.objet || '');
            kicker = 'MOTION DE REJET PRÉALABLE' + (mm ? ' · PPL N°' + mm[1] : '');
            titreAuto = 'L’Assemblée ' + (adopt ? 'adopte' : 'rejette') + ' la motion de rejet préalable';
            let src = String(s.objet || '');
            if (!src || /^Proposition de loi/i.test(src) || /^Amendement/i.test(src)) src = String(s.titre || '');
            chapeauAuto = majusculeInitiale(src.replace(/\s+-\s+([A-Z]{2,5})\s*$/, ' ($1)').replace(/\s*[.;]+$/g, ''));
        } else if (s.type === 'texte') {
            kicker = 'SCRUTIN PUBLIC' + (numTexte ? ' · ' + (constitutionnelle ? 'PPLC' : 'PPL') + ' N°' + numTexte : '');
            titreAuto = 'L’Assemblée ' + (adopt ? 'adopte' : 'rejette') + ' la ' + (constitutionnelle ? 'proposition de loi constitutionnelle' : 'proposition de loi') + (numTexte ? ' n°' + numTexte : '');
            chapeauAuto = sujetTexteUne(s);
        } else {
            titreAuto = 'L’Assemblée ' + (adopt ? 'adopte' : 'rejette') + ' « ' + String(s.titre || 'le texte').replace(/\s*[.;]+$/g, '') + ' »';
            chapeauAuto = majusculeInitiale(String(s.objet || '').replace(/\s*[.;]+$/g, ''));
        }
        if (!chapeauAuto) chapeauAuto = majusculeInitiale(String(s.objet || s.titre || '').replace(/\s*[.;]+$/g, ''));
        return { kicker: kicker, titreAuto: titreAuto, chapeauAuto: chapeauAuto, date: dateLongueFr(s.jour) };
    }

    // ----- Une sur un texte (tous les textes, votés ou non) -----
    function statutTexteUne(t) {
        const libelle = String(t.statutLibelle || A.libelleStatut(t.statut));
        if (t.statut === 'adopted' || t.statut === 'adopted_with_amendments' || t.statut === 'adopted_referendum') return { mot: 'ADOPTÉ', libelle: libelle, genre: 'adopt' };
        if (t.statut === 'rejected_vote') return { mot: 'REJETÉ', libelle: libelle, genre: 'rejet' };
        if (t.statut === 'adjourned') return { mot: 'AJOURNÉ', libelle: libelle, genre: 'neutre' };
        if (t.statut === 'scheduled') return { mot: 'PROGRAMMÉ', libelle: libelle, genre: 'neutre' };
        return { mot: 'EN COURS', libelle: libelle, genre: 'neutre' };
    }
    function contenuTexteUne(t) {
        const pplc = t.type === 'pplc' || /loi constitutionnelle/i.test(t.titre || '');
        const typeLong = pplc ? 'Proposition de loi constitutionnelle' : 'Proposition de loi';
        const num = t.numero ? String(t.numero) : String(t.id || '');
        const statut = statutTexteUne(t);
        const sujet = sujetTexteUne({ objet: t.titre || '' });
        const titreAuto = sujet || (typeLong + (num ? ' n°' + num : ''));
        const kicker = typeLong.toUpperCase() + (num ? ' N°' + num : '') + ' · ' + statut.libelle.toUpperCase();
        const auteur = String(t.auteur || '').trim();
        const grp = t.auteurGroupe ? String(t.auteurGroupe) : '';
        let chapeauAuto = '';
        if (t.depose) chapeauAuto += 'Déposé le ' + dateFrUne(t.depose);
        if (auteur) chapeauAuto += (chapeauAuto ? ' ' : '') + 'par ' + auteur + (grp ? ' (' + grp + ')' : '');
        chapeauAuto = (chapeauAuto ? chapeauAuto + ' · ' : '') + statut.libelle + '.';
        const dateIso = String(t.vote || t.depose || '').slice(0, 10);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateLongueFr(dateIso) : '';
        return { kicker: kicker, titreAuto: titreAuto, chapeauAuto: chapeauAuto, date: date, statut: statut, typeLong: typeLong };
    }
    // Sujet choisi dans « Une de journal » : un scrutin (même ancien) ou un texte.
    // Chaque entrée garde sa mise en page : le scrutin donne la une du vote, le texte donne la fiche du texte.
    // Un texte voté figure donc deux fois : dans « Textes » (fiche) et via son scrutin dans « Scrutins » (vote).
    function resoudreSujetUne(m) {
        const cle = String(etat.uneSujet || '');
        if (cle.indexOf('texte:') === 0) {
            const id = Number(cle.slice(6));
            const t = m.textes.find(x => Number(x.id) === id);
            if (t) return { genre: 'texte', t: t };
        }
        if (cle.indexOf('vote:') === 0) {
            const s = m.scrutinParId.get(Number(cle.slice(5)));
            if (s) return { genre: 'vote', s: s };
        }
        const s = m.scrutinParId.get(Number(etat.voteId)) || m.scrutinsTous[0] || null;
        if (s) return { genre: 'vote', s: s };
        return m.textes.length ? { genre: 'texte', t: m.textes[0] } : null;
    }
    function contenuSujetUne(sujet) {
        if (!sujet) return { titreAuto: '', chapeauAuto: '' };
        return sujet.genre === 'vote' ? contenuUne(sujet.s) : contenuTexteUne(sujet.t);
    }
    function majoriteCompteUne(pour, contre, abstention) {
        const max = Math.max(pour, contre, abstention);
        if (max <= 0) return null;
        const gagnants = [pour === max ? 'pour' : null, contre === max ? 'contre' : null, abstention === max ? 'abstention' : null].filter(Boolean);
        return gagnants.length === 1 ? gagnants[0] : null;
    }
    // Total des sièges tel que dessiné dans l’hémicycle : les groupes font foi quand le champ « inscrits »
    // de la source contredit leur somme (scrutins du 8 novembre 2026).
    function inscritsUne(s, r) {
        const sieges = (s.groupes || []).reduce((n, g) => n + (Number(g.pour) || 0) + (Number(g.contre) || 0) + (Number(g.abstention) || 0) + (Number(g.absents) || 0), 0);
        return sieges || Number(r.inscrits) || 0;
    }
    function titreColonneUne(c, pal, x, y, largeur, txt) {
        c.fillStyle = pal.rouge;
        c.font = police(800, 17, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText(txt, x, y);
        c.strokeStyle = pal.filetFort;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y + 10);
        c.lineTo(x + largeur, y + 10);
        c.stroke();
    }
    function cadreCartonUne(c, pal, x, y, w, h, r) {
        c.fillStyle = pal.carton;
        arrondi(c, x, y, w, h, r);
        c.fill();
        c.strokeStyle = pal.cartonBord;
        c.lineWidth = 1.5;
        arrondi(c, x, y, w, h, r);
        c.stroke();
    }
    function piedUne(c, pal, U, edition) {
        c.strokeStyle = pal.filetFort;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(U, 1284);
        c.lineTo(W - U, 1284);
        c.stroke();
        c.fillStyle = pal.encre;
        c.font = police(800, 18, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('fse.my.to/studio', U, 1318);
        c.fillStyle = pal.pied;
        c.font = police(500, 17, 'inter');
        c.textAlign = 'right';
        c.fillText('Données publiques de L’Hémicycle · ' + edition, W - U, 1318);
        c.textAlign = 'left';
    }
    // Groupe mis en avant : le SEC quand il existe, sinon (scrutins plus anciens) le groupe qui a exprimé
    // le plus de voix, à égalité celui qui compte le plus de sièges.
    function groupeVedetteUne(s, m) {
        const groupes = s.groupes || [];
        const grpSec = groupes.find(g => g.sigle === 'SEC');
        if (grpSec) {
            const sec = s.sec || {};
            const pour = Number(sec.pour) || 0, contre = Number(sec.contre) || 0, abstention = Number(sec.abstention) || 0;
            const absents = Number(grpSec.absents) || 0;
            return {
                sigle: 'SEC', nom: ((m.groupeParSigle.get('SEC') || {}).nom || grpSec.nom || 'Socialistes, Écologistes et Communalistes'),
                pour: pour, contre: contre, abstention: abstention, absents: absents,
                total: pour + contre + abstention + absents,
                majorite: sec.majorite !== undefined ? sec.majorite : majoriteCompteUne(pour, contre, abstention)
            };
        }
        let best = null, meilleurExprimes = -1;
        groupes.forEach(g => {
            const pour = Number(g.pour) || 0, contre = Number(g.contre) || 0, abstention = Number(g.abstention) || 0, absents = Number(g.absents) || 0;
            const exprimes = pour + contre + abstention;
            const total = exprimes + absents;
            if (!best || exprimes > meilleurExprimes || (exprimes === meilleurExprimes && total > best.total)) {
                meilleurExprimes = exprimes;
                best = { sigle: g.sigle, nom: g.nom || g.sigle, pour: pour, contre: contre, abstention: abstention, absents: absents, total: total, majorite: majoriteCompteUne(pour, contre, abstention) };
            }
        });
        return best || { sigle: '', nom: '', pour: 0, contre: 0, abstention: 0, absents: 0, total: 0, majorite: null };
    }
    function dessinerTamponUne(c, mot, coul, cx, cy) {
        c.save();
        c.translate(cx, cy);
        c.rotate(-0.04);
        c.strokeStyle = coul;
        c.lineWidth = 5;
        arrondi(c, -166, -60, 332, 120, 10);
        c.stroke();
        c.lineWidth = 1.8;
        arrondi(c, -156, -50, 312, 100, 6);
        c.stroke();
        let taille = 56;
        c.font = police(900, taille, 'mont');
        while (taille > 34 && c.measureText(mot).width > 288) { taille -= 2; c.font = police(900, taille, 'mont'); }
        c.fillStyle = coul;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(mot, 0, 2);
        c.restore();
    }
    function dessinerPapier(c, pal) {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, pal.papier);
        g.addColorStop(1, pal.papier2);
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        const rg = c.createRadialGradient(W * 0.82, H * 0.06, 20, W * 0.82, H * 0.06, 760);
        rg.addColorStop(0, pal.halo);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, W, H);
        // Grain de papier déterministe : même aspect à chaque rendu.
        let graine = 20261227;
        const rnd = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
        c.fillStyle = pal.grain;
        for (let i = 0; i < 650; i++) {
            c.beginPath();
            c.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.5, 0, Math.PI * 2);
            c.fill();
        }
        // Liseré bicolore FSE en haut de la une.
        c.fillStyle = pal.tous;
        c.fillRect(0, 0, W / 2, 8);
        c.fillStyle = pal.bande2;
        c.fillRect(W / 2, 0, W / 2, 8);
    }
    function modeleUne(c, pal) {
        const m = etat.donnees.modele;
        const sujet = resoudreSujetUne(m);
        if (!sujet) return false;
        const contenu = sujet.genre === 'vote' ? contenuUne(sujet.s) : contenuTexteUne(sujet.t);
        const U = 64, L = W - 2 * U;
        const journal = (String(etat.uneJournal || '').trim() || 'L’HÉMICYCLE').toUpperCase();
        const titre = String(etat.uneTitre || '').trim() || contenu.titreAuto;
        const chapeau = String(etat.uneChapeau || '').trim() || contenu.chapeauAuto;
        const dateHaut = contenu.date.toUpperCase();
        const tagline = sujet.genre === 'texte' ? 'Le journal des textes et des votes' : 'Le journal du vote à L’Hémicycle';

        dessinerPapier(c, pal);

        // ----- Bandeau de tête : logo FSE, mention, date -----
        const lg = 46, lx = U, ly = 47;
        if (etat.imageLogo) {
            c.save();
            c.beginPath();
            c.arc(lx + lg / 2, ly + lg / 2, lg / 2, 0, Math.PI * 2);
            c.closePath();
            c.clip();
            c.drawImage(etat.imageLogo, lx, ly, lg, lg);
            c.restore();
            c.strokeStyle = pal.filetFort;
            c.lineWidth = 1.5;
            c.beginPath();
            c.arc(lx + lg / 2, ly + lg / 2, lg / 2, 0, Math.PI * 2);
            c.stroke();
        } else {
            c.fillStyle = pal.logoFond;
            c.beginPath();
            c.arc(lx + lg / 2, ly + lg / 2, lg / 2, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = pal.papier;
            c.font = police(900, 17, 'mont');
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('FSE', lx + lg / 2, ly + lg / 2 + 1);
            c.textBaseline = 'alphabetic';
            c.textAlign = 'left';
        }
        c.fillStyle = pal.encre;
        c.font = police(800, 19, 'mont');
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText('ÉDITION SPÉCIALE', lx + lg + 16, ly + 31);
        c.fillStyle = pal.encre2;
        c.font = police(700, 18, 'mont');
        c.textAlign = 'right';
        c.fillText(dateHaut, W - U, ly + 31);
        c.textAlign = 'left';
        c.strokeStyle = pal.filetFort;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(U, 104);
        c.lineTo(W - U, 104);
        c.stroke();

        // ----- Manchette (nom du journal) -----
        let tailleJournal = 108;
        c.font = policeSerif(900, tailleJournal);
        while (tailleJournal > 32 && c.measureText(journal).width > L) {
            tailleJournal -= 2;
            c.font = policeSerif(900, tailleJournal);
        }
        c.fillStyle = pal.encre;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(journal, W / 2, 212);
        c.fillStyle = pal.encre2;
        c.font = policeSerif(400, 23, true);
        c.fillText(tagline, W / 2, 250);
        c.fillStyle = pal.encre;
        c.fillRect(U, 266, L, 3);
        c.fillRect(U, 274, L, 1);

        // ----- Rubrique, grand titre, chapeau -----
        let tailleKicker = 21;
        c.font = police(800, tailleKicker, 'mont');
        while (tailleKicker > 15 && c.measureText(contenu.kicker).width > L) {
            tailleKicker -= 1;
            c.font = police(800, tailleKicker, 'mont');
        }
        c.fillStyle = pal.rouge;
        c.textAlign = 'center';
        c.fillText(contenu.kicker, W / 2, 310);

        // Taille du titre : la plus grande qui tient en 3 lignes dans l’emplacement réservé.
        const zoneTitreHaut = 330, zoneTitreHautH = 194, largeurTitre = L - 8;
        let tailleTitre = 88, lignesTitre = [];
        while (tailleTitre >= 44) {
            c.font = policeSerif(900, tailleTitre);
            lignesTitre = couper(c, titre, largeurTitre);
            const lh = Math.round(tailleTitre * 0.98);
            if (lignesTitre.length <= 3 && ((lignesTitre.length - 1) * lh + tailleTitre) <= zoneTitreHautH) break;
            tailleTitre -= 2;
        }
        c.font = policeSerif(900, tailleTitre);
        lignesTitre = tronquerLignes(c, couper(c, titre, largeurTitre), largeurTitre, 3);
        const lhTitre = Math.round(tailleTitre * 0.98);
        const hTitre = (lignesTitre.length - 1) * lhTitre + tailleTitre;
        let yTitre = zoneTitreHaut + Math.max(0, (zoneTitreHautH - hTitre) / 2) + tailleTitre * 0.82;
        c.fillStyle = pal.encre;
        c.textAlign = 'center';
        lignesTitre.forEach(l => { c.fillText(l, W / 2, yTitre); yTitre += lhTitre; });

        if (chapeau) {
            const largeurChapeau = L - 56;
            const tailleChapeau = chapeau.length > 130 ? 24 : 28;
            c.font = policeSerif(400, tailleChapeau, true);
            const lhChapeau = Math.round(tailleChapeau * 1.26);
            const lignesChapeau = tronquerLignes(c, couper(c, chapeau, largeurChapeau), largeurChapeau, 2);
            c.fillStyle = pal.encre2;
            let yChapeau = 536 + Math.max(0, (66 - ((lignesChapeau.length - 1) * lhChapeau + tailleChapeau)) / 2) + tailleChapeau * 0.82;
            lignesChapeau.forEach(l => { c.fillText(l, W / 2, yChapeau); yChapeau += lhChapeau; });
        }

        // ----- Double filet avant le bloc résultat / hémicycle -----
        c.fillStyle = pal.encre;
        c.fillRect(U, 620, L, 2);
        c.fillRect(U, 626, L, 1);

        // Un texte a sa propre mise en page (statut, auteur, résumé), qu’il ait été voté ou non.
        if (sujet.genre === 'texte') return corpsUneTexte(c, pal, m, sujet.t, contenu, journal, titre, chapeau, U, L);

        const s = sujet.s;
        const r = s.resultat;
        const adopt = !!r.adopte;
        const heroTop = 646;
        const tampon = adopt ? 'ADOPTÉ' : 'REJETÉ';
        const coulTampon = adopt ? pal.tamponAdopte : pal.tamponRejete;
        dessinerTamponUne(c, tampon, coulTampon, U + 191, heroTop + 78);

        // Trois grands chiffres sous le tampon.
        const centreG = U + 191;
        const chiffres = [
            { n: r.pour, lib: 'POUR', coul: pal.pour },
            { n: r.contre, lib: 'CONTRE', coul: pal.contre },
            { n: r.abstentions, lib: 'ABSTENTION', coul: pal.abst }
        ];
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        chiffres.forEach((ch, i) => {
            const xc = U + 64 + i * 127;
            c.fillStyle = ch.coul;
            c.font = police(900, 50, 'mont');
            c.fillText(String(ch.n), xc, heroTop + 226);
            c.fillStyle = pal.encre2;
            c.font = police(800, 15, 'mont');
            c.fillText(ch.lib, xc, heroTop + 252);
        });
        c.fillStyle = pal.encre2;
        c.font = police(600, 18, 'inter');
        c.fillText(r.votants + ' votants sur ' + inscritsUne(s, r) + ' inscrits', centreG, heroTop + 292);
        c.fillStyle = pal.pied;
        c.font = police(500, 16, 'inter');
        c.fillText('Majorité requise : ' + r.requis + ' voix', centreG, heroTop + 316);

        // Hémicycle encadré, comme la « photo » de la une.
        const carteX = U + 406, carteY = heroTop, carteW = W - U - carteX, carteH = 344;
        cadreCartonUne(c, pal, carteX, carteY, carteW, carteH, 14);
        const echelle = 0.86;
        const cx = carteX + carteW / 2, cy = carteY + 16 + 282 * echelle;
        dessinerHemicycle(c, s, m, { pour: pal.pour, contre: pal.contre, abstention: pal.abst, absent: pal.absent }, cx, cy, echelle, 10.5);
        c.fillStyle = pal.encre2;
        c.font = policeSerif(400, 21, true);
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText('Le vote siège par siège', cx, cy + 42);
        const legende = [
            { lib: 'Pour', coul: pal.pour }, { lib: 'Contre', coul: pal.contre },
            { lib: 'Abstention', coul: pal.abst }, { lib: 'Absent', coul: pal.absent }
        ];
        c.font = police(600, 15, 'inter');
        let largeurLegende = 0;
        legende.forEach(l => { l.largeur = 18 + c.measureText(l.lib).width; largeurLegende += l.largeur + 22; });
        largeurLegende -= 22;
        let xl = cx - largeurLegende / 2;
        legende.forEach(l => {
            c.fillStyle = l.coul;
            c.beginPath();
            c.arc(xl + 6, cy + 68, 6, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = pal.encre2;
            c.textAlign = 'left';
            c.fillText(l.lib, xl + 18, cy + 73);
            xl += l.largeur + 22;
        });

        // ----- Double filet + trois colonnes -----
        c.fillStyle = pal.encre;
        c.fillRect(U, 1008, L, 2);
        c.fillRect(U, 1014, L, 1);
        const colY = 1046, colW = 296, colX = [U, U + colW + 32, U + 2 * (colW + 32)];
        c.strokeStyle = pal.filet;
        c.lineWidth = 1.5;
        [U + colW + 16, U + 2 * colW + 48].forEach(xv => {
            c.beginPath();
            c.moveTo(xv, colY - 4);
            c.lineTo(xv, 1264);
            c.stroke();
        });
        // Colonne 1 : le scrutin.
        titreColonneUne(c, pal, colX[0], colY, colW, 'LE SCRUTIN');
        const totalVotants = Math.max(1, r.pour + r.contre + r.abstentions);
        const lignesCol1 = [
            { lib: 'POUR', n: r.pour, coul: pal.pour },
            { lib: 'CONTRE', n: r.contre, coul: pal.contre },
            { lib: 'ABSTENTIONS', n: r.abstentions, coul: pal.abst }
        ];
        lignesCol1.forEach((l, i) => {
            const yb = 1086 + i * 40;
            c.fillStyle = pal.encre;
            c.font = police(800, 16, 'mont');
            c.textAlign = 'left';
            c.fillText(l.lib, colX[0], yb);
            c.fillStyle = l.coul;
            c.font = police(900, 23, 'mont');
            c.textAlign = 'right';
            c.fillText(String(l.n), colX[0] + colW, yb);
            c.fillStyle = pal.filet;
            arrondi(c, colX[0], yb + 8, colW, 7, 3.5);
            c.fill();
            const part = Math.min(1, l.n / totalVotants);
            if (part > 0) {
                c.fillStyle = l.coul;
                arrondi(c, colX[0], yb + 8, Math.max(7, colW * part), 7, 3.5);
                c.fill();
            }
        });
        c.textAlign = 'left';
        c.fillStyle = pal.encre2;
        c.font = police(600, 16, 'inter');
        c.fillText(r.votants + ' votants sur ' + inscritsUne(s, r) + ' inscrits', colX[0], 1214);
        c.fillText(r.exprimes + ' suffrages exprimés', colX[0], 1236);
        c.fillStyle = pal.pied;
        c.font = police(500, 15, 'inter');
        c.fillText('Majorité requise : ' + r.requis + ' voix', colX[0], 1258);

        // Colonne 2 : le groupe mis en avant (SEC, ou groupe le plus votant pour les scrutins plus anciens).
        const vedette = groupeVedetteUne(s, m);
        titreColonneUne(c, pal, colX[1], colY, colW, 'LE GROUPE ' + (vedette.sigle || '—'));
        const vedTotal = vedette.pour + vedette.contre + vedette.abstention;
        const vedMaj = vedette.majorite === 'pour' ? 'POUR' : vedette.majorite === 'contre' ? 'CONTRE' : vedette.majorite === 'abstention' ? 'ABSTENTION' : (vedTotal ? 'PARTAGÉ' : 'N’A PAS VOTÉ');
        const vedCoul = vedette.majorite === 'pour' ? pal.pour : vedette.majorite === 'contre' ? pal.contre : vedette.majorite === 'abstention' ? pal.abst : pal.encre2;
        let tailleVed = 38;
        c.font = police(900, tailleVed, 'mont');
        while (tailleVed > 24 && c.measureText(vedMaj).width > colW) {
            tailleVed -= 2;
            c.font = police(900, tailleVed, 'mont');
        }
        c.fillStyle = vedCoul;
        c.textAlign = 'left';
        c.fillText(vedMaj, colX[1], 1106);
        c.fillStyle = pal.encre;
        c.font = police(600, 18, 'inter');
        c.fillText(vedette.pour + ' pour · ' + vedette.contre + ' contre', colX[1], 1142);
        c.fillText(vedette.abstention + (vedette.abstention > 1 ? ' abstentions' : ' abstention'), colX[1], 1166);
        c.fillStyle = pal.encre2;
        c.font = police(500, 16, 'inter');
        dessiner(c, vedette.total + (vedette.total > 1 ? ' députés' : ' député') + (vedette.absents > 0 ? ' · ' + vedette.absents + (vedette.absents > 1 ? ' n’ont pas voté' : ' n’a pas voté') : ' · tous ont voté'), colX[1], 1198, colW, 21, 1);
        if (vedette.nom) {
            c.fillStyle = pal.pied;
            c.font = police(500, 15, 'inter');
            dessiner(c, vedette.nom, colX[1], 1224, colW, 20, 2);
        }

        // Colonne 3 : le vote des groupes.
        titreColonneUne(c, pal, colX[2], colY, colW, 'LES GROUPES');
        const groupes = s.groupes || [];
        const pas = groupes.length > 1 ? Math.min(23, 172 / (groupes.length - 1)) : 0;
        groupes.forEach((g, i) => {
            const yg = 1084 + i * pas;
            const info = m.groupeParSigle.get(g.sigle) || {};
            c.fillStyle = info.couleur || pal.encre2;
            c.beginPath();
            c.arc(colX[2] + 6, yg - 5, 5.5, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = pal.encre;
            c.font = police(800, 17, 'mont');
            c.textAlign = 'left';
            c.fillText(g.sigle, colX[2] + 18, yg);
            c.fillStyle = pal.encre2;
            c.font = police(600, 15, 'inter');
            c.textAlign = 'right';
            c.fillText('P ' + g.pour + ' · C ' + g.contre + ' · A ' + g.abstention, colX[2] + colW, yg);
        });
        c.textAlign = 'left';

        // ----- Pied de page -----
        piedUne(c, pal, U, 'Édition du ' + contenu.date.charAt(0).toLowerCase() + contenu.date.slice(1));

        majLegende(
            titre + ' — ' + chapeau + '\r\n' +
            tampon + ' : ' + r.pour + ' pour, ' + r.contre + ' contre, ' + r.abstentions + (r.abstentions > 1 ? ' abstentions' : ' abstention') + ' (' + A.dateFr(s.jour) + ')\r\n' +
            'La une du journal ' + journal + ' · fse.my.to/studio'
        );
        return true;
    }

    // ----- Une sur un texte (l’en-tête est déjà dessiné par modeleUne) -----
    function corpsUneTexte(c, pal, m, t, contenu, journal, titre, chapeau, U, L) {
        const statut = contenu.statut;
        const heroTop = 646;
        const coulTampon = statut.genre === 'adopt' ? pal.tamponAdopte : statut.genre === 'rejet' ? pal.tamponRejete : pal.abst;
        dessinerTamponUne(c, statut.mot, coulTampon, U + 191, heroTop + 78);

        // Sous le tampon : numéro du texte, date de dépôt, auteur et groupe.
        const centreG = U + 191;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillStyle = pal.encre;
        c.font = police(900, 40, 'mont');
        c.fillText('N°' + (t.numero || t.id), centreG, heroTop + 224);
        c.fillStyle = pal.encre2;
        c.font = police(800, 15, 'mont');
        c.fillText('DÉPOSÉ LE ' + dateCourteUne(t.depose || '').toUpperCase(), centreG, heroTop + 250);
        c.fillStyle = pal.encre;
        c.font = police(600, 18, 'inter');
        dessiner(c, 'Auteur : ' + (String(t.auteur || '').trim() || 'Non renseigné'), centreG, heroTop + 290, 370, 22, 1, 'center');
        c.fillStyle = pal.pied;
        c.font = police(500, 16, 'inter');
        dessiner(c, t.auteurGroupe ? 'Groupe : ' + t.auteurGroupe : 'Sans groupe parlementaire', centreG, heroTop + 314, 370, 20, 1, 'center');

        // Encadré « L’essentiel » : début du résumé officiel du texte.
        const carteX = U + 406, carteY = heroTop, carteW = W - U - carteX, carteH = 344;
        cadreCartonUne(c, pal, carteX, carteY, carteW, carteH, 14);
        c.fillStyle = pal.rouge;
        c.font = police(800, 16, 'mont');
        c.textAlign = 'left';
        c.fillText('L’ESSENTIEL DU TEXTE', carteX + 26, carteY + 36);
        c.strokeStyle = pal.filetFort;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(carteX + 26, carteY + 46);
        c.lineTo(carteX + carteW - 26, carteY + 46);
        c.stroke();
        const resume = String(t.resume || '').replace(/\s+/g, ' ').trim() || 'Aucun résumé n’est disponible pour ce texte.';
        c.fillStyle = pal.encre2;
        c.font = policeSerif(400, 21);
        dessiner(c, resume, carteX + 26, carteY + 80, carteW - 52, 28, 9);

        // Double filet + deux colonnes.
        c.fillStyle = pal.encre;
        c.fillRect(U, 1008, L, 2);
        c.fillRect(U, 1014, L, 1);
        const colW = 460, colX = [U, U + colW + 32];
        c.strokeStyle = pal.filet;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(U + colW + 16, 1042);
        c.lineTo(U + colW + 16, 1264);
        c.stroke();
        // Colonne 1 : fiche du texte.
        titreColonneUne(c, pal, colX[0], 1046, colW, 'LE TEXTE');
        const voteTxt = t.vote ? 'Voté le ' + dateFrUne(t.vote) : (statut.genre !== 'neutre' ? 'Vote non renseigné' : 'Aucun scrutin enregistré');
        const lignes = [
            ['TYPE', contenu.typeLong + (t.numero ? ' n°' + t.numero : '')],
            ['STATUT', statut.libelle],
            ['DÉPÔT', t.depose ? dateFrUne(t.depose) : 'Date inconnue'],
            ['VOTE', voteTxt]
        ];
        lignes.forEach((l, i) => {
            const yl = 1088 + i * 34;
            c.fillStyle = pal.pied;
            c.font = police(800, 14, 'mont');
            c.textAlign = 'left';
            c.fillText(l[0], colX[0], yl);
            let tailleVal = 18;
            c.font = police(600, tailleVal, 'inter');
            while (tailleVal > 15 && c.measureText(l[1]).width > colW - 78) { tailleVal -= 1; c.font = police(600, tailleVal, 'inter'); }
            c.fillStyle = pal.encre;
            c.textAlign = 'right';
            c.fillText(l[1], colX[0] + colW, yl);
        });
        c.textAlign = 'left';
        c.fillStyle = pal.pied;
        c.font = police(500, 15, 'inter');
        c.fillText('Source : chambre.json · L’Hémicycle', colX[0], 1252);

        // Colonne 2 : l’auteur et son groupe.
        titreColonneUne(c, pal, colX[1], 1046, colW, 'L’AUTEUR');
        const auteur = String(t.auteur || 'Non renseigné').trim();
        let tailleAuteur = 32;
        c.font = police(800, tailleAuteur, 'mont');
        while (tailleAuteur > 20 && c.measureText(auteur).width > colW) { tailleAuteur -= 2; c.font = police(800, tailleAuteur, 'mont'); }
        c.fillStyle = pal.encre;
        c.textAlign = 'left';
        c.fillText(auteur, colX[1], 1100);
        const grp = t.auteurGroupe ? String(t.auteurGroupe) : '';
        c.fillStyle = t.couleurGroupe || pal.pied;
        c.beginPath();
        c.arc(colX[1] + 7, 1133, 7, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = pal.encre;
        c.font = police(800, 19, 'mont');
        c.fillText(grp ? 'Groupe ' + grp : 'Sans groupe parlementaire', colX[1] + 24, 1140);
        const nomGrp = grp ? ((m.groupeParSigle.get(grp) || {}).nom || '') : '';
        if (nomGrp) {
            c.fillStyle = pal.encre2;
            c.font = police(500, 16, 'inter');
            dessiner(c, nomGrp, colX[1], 1168, colW, 22, 2);
        }
        c.fillStyle = pal.pied;
        c.font = police(500, 15, 'inter');
        if (!grp) c.fillText('Texte déposé à titre individuel.', colX[1], 1244);
        else if (t.depose) c.fillText('Déposé le ' + dateFrUne(t.depose), colX[1], 1244);

        // ----- Pied de page -----
        const edition = contenu.date ? 'Édition du ' + contenu.date.charAt(0).toLowerCase() + contenu.date.slice(1) : 'Édition spéciale';
        piedUne(c, pal, U, edition);

        majLegende(
            titre + ' — ' + chapeau + '\r\n' +
            statut.libelle + ' : ' + contenu.typeLong + (t.numero ? ' n°' + t.numero : '') + (t.depose ? ' · dépôt le ' + dateFrUne(t.depose) : '') + (t.auteur ? ' · auteur : ' + t.auteur : '') + '\r\n' +
            'La une du journal ' + journal + ' · fse.my.to/studio'
        );
        return true;
    }

    // ===== FSE CLIP : clip vertical animé (1080 × 1920, 8 s) =====
    // Comme le Wrapped : le titre arrive, l’hémicycle se remplit siège par siège, le décompte grimpe,
    // le verdict tombe, puis le vote du groupe SEC s’affiche. Tout est dessiné dans le navigateur.
    function borner(v, min, max) { return Math.max(min, Math.min(max, v)); }
    function sortieDouce(t) { t = borner(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
    function sortieRessort(t) {
        t = borner(t, 0, 1);
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function identifiantScrutin(s) {
        if (!s) return '';
        const type = s.type || 'texte';
        const mm = /n°\s*([0-9A-Za-z-]+)/i.exec(s.titre || '');
        const num = type === 'amendement' && mm ? mm[1] : (s.texte && s.texte.numero ? s.texte.numero : (s.jour || s.id));
        const base = String(num || s.id || 'scrutin').replace(/[^0-9A-Za-z_-]+/g, '-');
        return (type === 'amendement' ? 'amendement-' : type === 'motion' ? 'motion-' : '') + base;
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
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, pal.fond);
        g.addColorStop(1, pal.fond2);
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        // Halo qui respire doucement en haut à droite.
        const hx = W * 0.84 + Math.sin(t * 0.55) * 34, hy = 210 + Math.cos(t * 0.45) * 26;
        const rg = c.createRadialGradient(hx, hy, 10, hx, hy, 620);
        rg.addColorStop(0, pal.halo);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, W, H);
        // Deuxième nappe de couleur en bas, très discrète.
        const hx2 = 90 + Math.cos(t * 0.4) * 36, hy2 = H * 0.78 + Math.sin(t * 0.5) * 24;
        const rg2 = c.createRadialGradient(hx2, hy2, 8, hx2, hy2, 520);
        rg2.addColorStop(0, pal.halo);
        rg2.addColorStop(1, 'rgba(0,0,0,0)');
        c.save();
        c.globalAlpha = 0.7;
        c.fillStyle = rg2;
        c.fillRect(0, 0, W, H);
        c.restore();
        // Petits points lumineux fixes pour éviter un fond trop plat.
        c.save();
        c.fillStyle = pal.encre2;
        for (let i = 0; i < 26; i++) {
            c.globalAlpha = 0.05 + ((i * 7) % 5) * 0.012;
            c.beginPath();
            c.arc((i * 197 + 53) % W, (i * 311 + 97) % H, 2 + (i % 3), 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
    }

    function dessinerEnteteClip(c, pal, t, s) {
        // Bandeau FSE en haut + barre de progression en quatre temps, façon Wrapped.
        c.fillStyle = pal.bande[0]; c.fillRect(0, 0, W / 2, 12);
        c.fillStyle = pal.bande[1]; c.fillRect(W / 2, 0, W / 2, 12);
        const a0 = sortieDouce((t - 0.05) / 0.45);
        const segments = [[0, 1.15], [1.15, 4.5], [4.5, 5.85], [5.85, DUREE_CLIP]];
        const gr = 10, larg = (W - 2 * M - 3 * gr) / 4, yBar = 56, hautBar = 8;
        c.save();
        c.globalAlpha = a0;
        segments.forEach((seg, i) => {
            const x = M + i * (larg + gr);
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
        if (etat.imageLogo) {
            c.save();
            c.beginPath();
            c.arc(M + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2);
            c.closePath();
            c.clip();
            c.drawImage(etat.imageLogo, M, y, tLogo, tLogo);
            c.restore();
            c.strokeStyle = pal.filet; c.lineWidth = 2;
            c.beginPath(); c.arc(M + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2); c.stroke();
        } else {
            c.fillStyle = pal.accent;
            c.beginPath(); c.arc(M + tLogo / 2, y + tLogo / 2, tLogo / 2, 0, Math.PI * 2); c.fill();
            c.fillStyle = pal.fond; c.font = police(900, 28, 'mont'); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillText('FSE', M + tLogo / 2, y + tLogo / 2 + 2);
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        }
        c.fillStyle = pal.encre; c.font = police(900, 42, 'mont'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillText('FSE', M + tLogo + 22, y + 44);
        c.fillStyle = pal.encre2; c.font = police(500, 20, 'inter');
        c.fillText('Fédération Socialiste et Écologiste', M + tLogo + 22, y + 73);
        c.textAlign = 'right';
        c.fillStyle = pal.pied; c.font = police(700, 18, 'inter');
        c.fillText('SCRUTIN PUBLIC', W - M, y + 34);
        c.fillStyle = pal.encre; c.font = police(700, 23, 'inter');
        c.fillText(A.dateCourte(s.jour), W - M, y + 65);
        c.textAlign = 'left';
        c.restore();
    }

    function dessinerConfettisClip(c, pal, t) {
        const couleurs = [pal.votePour, '#F5C84B', pal.accent, '#FFFFFF'];
        c.save();
        for (let i = 0; i < 56; i++) {
            const delay = 5.0 + ((i * 37) % 55) / 100;
            if (t < delay) continue;
            const x0 = ((i * 197 + 83) % (W + 80)) - 40;
            const vit = 230 + ((i * 53) % 180);
            const y = ((i * 127) % 420) - 60 + vit * (t - delay);
            if (y > H + 30) continue;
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
            pastille(c, infos.badge, M - (1 - aP) * 26, yPill, pal.pastilleFond, pal.pastilleTxt, 23, 800, false);
            c.restore();
        }
        const aC = sortieDouce((t - 0.38) / 0.45);
        if (aC > 0) {
            c.save();
            c.globalAlpha = aC;
            c.fillStyle = pal.encre2;
            c.font = police(700, 23, 'inter');
            c.textAlign = 'right';
            c.fillText(infos.contexte, W - M, yPill + 32);
            c.textAlign = 'left';
            c.restore();
        }
        let tailleTitre = 52, inter = 62, maxLignes = 3;
        c.font = police(800, tailleTitre, 'mont');
        let lignes = couper(c, infos.titre, W - 2 * M);
        if (lignes.length > 3) {
            tailleTitre = 46; inter = 54; maxLignes = 4;
            c.font = police(800, tailleTitre, 'mont');
            lignes = couper(c, infos.titre, W - 2 * M);
        }
        lignes = tronquerLignes(c, lignes, W - 2 * M, maxLignes);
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
            c.fillText(ligne, M, y0 + i * inter + (1 - a) * 26);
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
            c.fillText('Scrutin public · ' + A.dateFr(s.jour), M, yMeta);
            c.restore();
        }
    }

    function dessinerClip(c, pal, temps) {
        const m = etat.donnees && etat.donnees.modele;
        if (!m) return false;
        const s = m.scrutinParId.get(Number(etat.voteId)) || m.scrutins[0];
        if (!s) return false;
        const t = borner(Number(temps) || 0, 0, DUREE_CLIP);
        const r = s.resultat || {};
        const infos = infosClip(s);
        const adopte = !!r.adopte;
        const votants = Number(r.votants) || ((Number(r.pour) || 0) + (Number(r.contre) || 0) + (Number(r.abstentions) || 0));
        const exprimes = Number(r.exprimes) || ((Number(r.pour) || 0) + (Number(r.contre) || 0));
        const inscrits = Number(r.inscrits) || Number(s.sieges) || votants;
        const requis = Number(r.requis) || 0;

        dessinerFondClip(c, pal, t);
        if (adopte && t >= 5.0) dessinerConfettisClip(c, pal, t);
        dessinerEnteteClip(c, pal, t, s);
        dessinerTitreClip(c, pal, t, s, infos);

        // ----- Hémicycle : les sièges s’allument au fil du dépouillement -----
        const cx = W / 2, cy = 956, echelle = 1.3, baseR = 15.4;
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
            const wCarte = (W - 2 * M - 2 * grille) / 3;
            const cartes = [
                { cle: 'pour', lib: 'POUR', coul: pal.votePour },
                { cle: 'contre', lib: 'CONTRE', coul: pal.voteContre },
                { cle: 'abstention', lib: 'ABSTENTION', coul: pal.voteAbst }
            ];
            cartes.forEach((ca, i) => {
                const a = sortieDouce((t - 1.05 - i * 0.08) / 0.45);
                if (a <= 0) return;
                const x = M + i * (wCarte + grille);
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
                c.fillRect(0, 0, W, H);
                c.restore();
            }
            const echelleV = 1 + (1 - sortieDouce(pV)) * 1.15;
            const rotV = (-5 + (1 - pV) * 9) * Math.PI / 180;
            const cV = { x: W / 2, y: 1332, w: 632, h: 176, r: 28 };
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
            const bx = M, bw = W - 2 * M, bh = 104, by = 1468 + (1 - aSec) * 26;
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
            c.fillText(txtMaj, W / 2, 1640);
            c.restore();
        }

        // ----- Pied de page -----
        const aPied = sortieDouce((t - 5.7) / 0.45);
        if (aPied > 0) {
            c.save();
            c.globalAlpha = aPied;
            c.strokeStyle = pal.filet; c.lineWidth = 2;
            c.beginPath(); c.moveTo(M, 1770); c.lineTo(W - M, 1770); c.stroke();
            c.fillStyle = pal.encre; c.font = police(800, 27, 'mont');
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            c.fillText('fse.my.to/studio', M, 1814);
            c.fillStyle = pal.pied; c.font = police(500, 20, 'inter');
            c.textAlign = 'right';
            c.fillText('Données publiques · L’Hémicycle', W - M, 1814);
            c.textAlign = 'left';
            c.restore();
        }

        // Légende pour « Copier le texte » et le partage.
        const detailSec = secTotal > 0
            ? 'Groupe SEC : ' + secPour + ' pour, ' + secContre + ' contre, ' + secAbst + (secAbst > 1 ? ' abstentions' : ' abstention')
            : '';
        majLegende([
            (adopte ? 'Adopté' : 'Rejeté') + ' : ' + infos.titre + ' (' + A.dateFr(s.jour) + ')',
            'Pour ' + r.pour + ' · Contre ' + r.contre + ' · Abstention ' + r.abstentions,
            detailSec,
            'fse.my.to/studio'
        ].filter(Boolean).join(String.fromCharCode(10)));
        return true;
    }

    let legendeCourante = '';
    function majLegende(txt) { legendeCourante = txt || ''; }

    function majAideFormat() {
        const une = etat.modele === 'une';
        const clip = etat.modele === 'clip';
        if (aideFormat) aideFormat.textContent = clip
            ? 'Clip vertical 1080 × 1920 px, 8 secondes, créé dans ton navigateur. Rien n’est envoyé sur Internet.'
            : une
                ? 'Image 1080 × 1350 px, créée dans ton navigateur. Rien n’est envoyé sur Internet. Copie-la pour la coller dans Discord.'
                : 'Image 1080 × 1080 px, créée dans ton navigateur. Rien n’est envoyé sur Internet. Copie-la pour la coller dans Discord.';
        if (selectTheme && selectTheme.options.length >= 2) {
            selectTheme.options[0].textContent = une ? 'Papier journal' : 'Clair (fond papier)';
            selectTheme.options[1].textContent = une ? 'Édition rouge' : 'Rouge FSE';
        }
    }

    // ----- Contrôles du clip : aperçu, enregistrement, téléchargement -----
    function scrutinClip() {
        const m = etat.donnees && etat.donnees.modele;
        if (!m) return null;
        return m.scrutinParId.get(Number(etat.voteId)) || m.scrutins[0] || null;
    }
    function nomClipBase() {
        const s = scrutinClip();
        if (!s) return 'fse-clip';
        return 'fse-clip-' + (identifiantScrutin(s) || s.id);
    }
    function poidsLisible(octets) {
        if (octets >= 1024 * 1024) return (octets / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
        return Math.max(1, Math.round(octets / 1024)) + ' Ko';
    }
    function supportEnregistrementClip() {
        return !!(window.MediaRecorder && canvas.captureStream);
    }
    function choisirTypeClip() {
        if (!window.MediaRecorder || !window.MediaRecorder.isTypeSupported) return '';
        const candidats = [
            'video/mp4;codecs=avc1.42E01E',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        for (let i = 0; i < candidats.length; i++) {
            try { if (window.MediaRecorder.isTypeSupported(candidats[i])) return candidats[i]; } catch (e) {}
        }
        return '';
    }
    function dessinerFrameClip(t, pal) {
        if (!etat.donnees) return;
        W = 1080; H = 1920;
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        ctx.save();
        ctx.clearRect(0, 0, W, H);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        dessinerClip(ctx, pal, t);
        ctx.restore();
        etat.clip.temps = t;
    }
    function majActionsClip() {
        const estClip = etat.modele === 'clip';
        if (actionsClip) actionsClip.hidden = !estClip;
        if (btnCopierImage) btnCopierImage.hidden = estClip;
        if (btnTelecharger) btnTelecharger.textContent = estClip ? 'Télécharger l’affiche finale (PNG)' : 'Télécharger l’affiche (PNG)';
        if (btnPartager) {
            const attente = estClip && !etat.clip.blob;
            btnPartager.disabled = attente || etat.clip.enregistrement;
            btnPartager.title = attente ? 'Crée d’abord le clip avec « Créer le clip »' : '';
        }
        if (btnClipTelecharger) btnClipTelecharger.hidden = !(estClip && !!etat.clip.blob);
        if (canvas) canvas.classList.toggle('studio-canvas-clip', estClip);
    }
    function reinitialiserBoutonsClip() {
        if (btnClipEnregistrer) {
            btnClipEnregistrer.textContent = 'Créer le clip';
            btnClipEnregistrer.classList.add('primaire');
            btnClipEnregistrer.classList.remove('discret');
            btnClipEnregistrer.disabled = false;
        }
        if (btnClipTelecharger) { btnClipTelecharger.hidden = true; btnClipTelecharger.disabled = false; }
        if (btnClipJouer) { btnClipJouer.textContent = 'Lire l’aperçu'; btnClipJouer.disabled = false; }
        if (infoClip) infoClip.textContent = '';
    }
    function verrouillerStudioClip(oui) {
        document.querySelectorAll('.studio-modele').forEach(b => { b.disabled = !!oui; });
        if (selectTheme) selectTheme.disabled = !!oui;
        const selVote = document.getElementById('studio-vote-clip');
        if (selVote) selVote.disabled = !!oui;
        [btnTelecharger, btnCopier, btnCopierImage, btnClipJouer, btnClipEnregistrer, btnClipTelecharger].forEach(b => { if (b) b.disabled = !!oui; });
        if (btnPartager) btnPartager.disabled = !!oui;
        if (!oui) majActionsClip();
    }
    function mouvementReduit() {
        try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function majBoutonApercuClip() {
        const cl = etat.clip;
        if (!btnClipJouer || cl.enregistrement) return;
        btnClipJouer.textContent = cl.lecture ? 'Arrêter l’aperçu' : ((cl.temps || 0) > 0.05 ? 'Rejouer l’aperçu' : 'Lire l’aperçu');
    }
    function arreterApercuClip() {
        const cl = etat.clip;
        if (cl.raf) { cancelAnimationFrame(cl.raf); cl.raf = 0; }
        cl.lecture = false;
        majBoutonApercuClip();
    }
    function invaliderClip() {
        const cl = etat.clip;
        if (cl.enregistrement) return;
        arreterApercuClip();
        if (cl.url) {
            try {
                if (videoClip) {
                    videoClip.pause();
                    videoClip.removeAttribute('poster');
                    videoClip.removeAttribute('src');
                    if (videoClip.load) videoClip.load();
                }
                URL.revokeObjectURL(cl.url);
            } catch (e) {}
            cl.url = null;
        }
        cl.blob = null; cl.morceaux = []; cl.mime = ''; cl.temps = 0; cl.lecture = false;
        if (zoneResultatClip) zoneResultatClip.hidden = true;
        if (videoClip) videoClip.hidden = true;
        if (canvas) canvas.hidden = false;
        reinitialiserBoutonsClip();
        majActionsClip();
    }
    function lancerApercuClip() {
        if (!etat.donnees || etat.modele !== 'clip' || etat.clip.enregistrement) return;
        arreterApercuClip();
        if (canvas) canvas.hidden = false;
        if (zoneResultatClip) zoneResultatClip.hidden = true;
        const cl = etat.clip;
        cl.lecture = true;
        cl.debut = performance.now();
        cl.temps = 0;
        if (btnClipJouer) btnClipJouer.textContent = 'Arrêter l’aperçu';
        const pal = PALETTES[etat.theme] || PALETTES.clair;
        const etape = maintenant => {
            if (!cl.lecture || etat.modele !== 'clip' || cl.enregistrement) return;
            const t = Math.min(DUREE_CLIP, Math.max(0, (maintenant - cl.debut) / 1000));
            dessinerFrameClip(t, pal);
            if (t < DUREE_CLIP) {
                cl.raf = requestAnimationFrame(etape);
            } else {
                cl.raf = 0; cl.lecture = false;
                majBoutonApercuClip();
                if (videoClip && cl.blob) {
                    if (zoneResultatClip) zoneResultatClip.hidden = false;
                    if (canvas) canvas.hidden = true;
                }
            }
        };
        cl.raf = requestAnimationFrame(etape);
    }
    // Lance l’aperçu automatiquement, sauf si l’utilisateur préfère réduire les animations.
    function apercuAutoClip() {
        if (!etat.donnees || etat.modele !== 'clip' || etat.clip.enregistrement) return;
        if (mouvementReduit()) {
            etat.clip.temps = DUREE_CLIP;
            rendre();
            majBoutonApercuClip();
            return;
        }
        lancerApercuClip();
    }
    function erreurEnregistrementClip(message) {
        const cl = etat.clip;
        clearTimeout(cl.minuterie); cl.minuterie = null;
        if (cl.raf) { cancelAnimationFrame(cl.raf); cl.raf = 0; }
        if (cl.flux) { try { cl.flux.getTracks().forEach(tr => tr.stop()); } catch (e) {} cl.flux = null; }
        if (cl.recorder) {
            try { cl.recorder.onstop = null; if (cl.recorder.state !== 'inactive') cl.recorder.stop(); } catch (e) {}
            cl.recorder = null;
        }
        cl.enregistrement = false;
        cl.morceaux = [];
        verrouillerStudioClip(false);
        reinitialiserBoutonsClip();
        majActionsClip();
        afficherMessage(message, true);
    }
    function finaliserClip() {
        const cl = etat.clip;
        clearTimeout(cl.minuterie); cl.minuterie = null;
        if (cl.raf) { cancelAnimationFrame(cl.raf); cl.raf = 0; }
        const morceaux = cl.morceaux.slice(); cl.morceaux = [];
        const typeComplet = (cl.recorder && cl.recorder.mimeType) || cl.mime || 'video/webm';
        const type = typeComplet.split(';')[0] || 'video/webm';
        if (cl.flux) { try { cl.flux.getTracks().forEach(tr => tr.stop()); } catch (e) {} cl.flux = null; }
        cl.recorder = null;
        cl.enregistrement = false;
        verrouillerStudioClip(false);
        if (!morceaux.length) {
            reinitialiserBoutonsClip();
            majActionsClip();
            afficherMessage('L’enregistrement n’a rien produit. Réessaie ou télécharge l’affiche finale en PNG.', true);
            return;
        }
        const blob = new Blob(morceaux, { type: type });
        if (cl.url) { try { URL.revokeObjectURL(cl.url); } catch (e) {} }
        cl.blob = blob;
        cl.mime = type;
        cl.url = URL.createObjectURL(blob);
        // Affiche de fin en poster : la vidéo montre le verdict avant même la lecture.
        let poster = '';
        try { poster = canvas.toDataURL('image/jpeg', 0.86); } catch (e) {}
        if (videoClip) {
            if (poster) videoClip.poster = poster;
            videoClip.setAttribute('aria-label', 'Clip vidéo prêt : ' + (legendeCourante ? legendeCourante.split(String.fromCharCode(10)).slice(0, 2).join(' ; ') : 'scrutin FSE'));
            videoClip.src = cl.url;
            videoClip.hidden = false;
            try { videoClip.load(); } catch (e) {}
        }
        if (canvas) canvas.hidden = true;
        if (zoneResultatClip) zoneResultatClip.hidden = false;
        if (videoClip) { try { videoClip.focus(); } catch (e) {} }
        if (btnClipTelecharger) {
            btnClipTelecharger.hidden = false;
            btnClipTelecharger.classList.add('primaire');
            btnClipTelecharger.classList.remove('discret');
        }
        if (btnClipEnregistrer) {
            btnClipEnregistrer.textContent = 'Refaire le clip';
            btnClipEnregistrer.classList.remove('primaire');
            btnClipEnregistrer.classList.add('discret');
            btnClipEnregistrer.disabled = false;
        }
        if (btnClipJouer) { btnClipJouer.disabled = false; majBoutonApercuClip(); }
        if (infoClip) infoClip.textContent = 'Clip prêt : ' + DUREE_CLIP + ' s · 1080 × 1920 px · ' + poidsLisible(blob.size);
        majActionsClip();
        afficherMessage('Clip prêt ! Télécharge-le ou partage-le.');
    }
    function enregistrerClip() {
        if (!pretAction() || etat.modele !== 'clip') return;
        const cl = etat.clip;
        if (cl.enregistrement) return;
        if (!supportEnregistrementClip()) {
            afficherMessage('Ton navigateur ne peut pas enregistrer de vidéo. Tu peux télécharger l’affiche finale en PNG.', true);
            return;
        }
        invaliderClip();
        const pal = PALETTES[etat.theme] || PALETTES.clair;
        cl.enregistrement = true;
        verrouillerStudioClip(true);
        if (canvas) canvas.hidden = false;
        if (zoneResultatClip) zoneResultatClip.hidden = true;
        if (btnClipEnregistrer) btnClipEnregistrer.textContent = 'Création en cours…';
        dessinerFrameClip(0, pal);
        afficherMessage('Création du clip en cours… garde cet onglet ouvert (' + DUREE_CLIP + ' secondes).');
        const mime = choisirTypeClip();
        let flux = null, rec = null;
        try {
            flux = canvas.captureStream(FPS_CLIP);
            try {
                rec = mime
                    ? new MediaRecorder(flux, { mimeType: mime, videoBitsPerSecond: 5500000 })
                    : new MediaRecorder(flux, { videoBitsPerSecond: 5500000 });
            } catch (e) {
                rec = new MediaRecorder(flux);
            }
        } catch (e2) {
            try { if (flux) flux.getTracks().forEach(tr => tr.stop()); } catch (e3) {}
            cl.enregistrement = false;
            cl.recorder = null;
            cl.flux = null;
            verrouillerStudioClip(false);
            reinitialiserBoutonsClip();
            majActionsClip();
            afficherMessage('Impossible de démarrer l’enregistrement dans ce navigateur. Télécharge l’affiche finale en PNG.', true);
            return;
        }
        cl.recorder = rec;
        cl.flux = flux;
        cl.morceaux = [];
        cl.mime = rec.mimeType || mime || 'video/webm';
        rec.ondataavailable = e => { if (e.data && e.data.size) cl.morceaux.push(e.data); };
        rec.onerror = () => { erreurEnregistrementClip('L’enregistrement a échoué. Réessaie ou télécharge l’affiche finale en PNG.'); };
        rec.onstop = finaliserClip;
        try { rec.start(); } catch (e) {
            try { flux.getTracks().forEach(tr => tr.stop()); } catch (e2) {}
            cl.enregistrement = false;
            cl.recorder = null;
            cl.flux = null;
            verrouillerStudioClip(false);
            reinitialiserBoutonsClip();
            majActionsClip();
            afficherMessage('Impossible de démarrer l’enregistrement. Télécharge l’affiche finale en PNG.', true);
            return;
        }
        cl.debut = performance.now();
        cl.temps = 0;
        const etape = maintenant => {
            if (!cl.enregistrement) return;
            const t = Math.min(DUREE_CLIP, Math.max(0, (maintenant - cl.debut) / 1000));
            dessinerFrameClip(t, pal);
            if (t < DUREE_CLIP) {
                cl.raf = requestAnimationFrame(etape);
            } else {
                cl.raf = 0;
                // Petite attente sur l’image finale pour que la vidéo fasse bien 8 secondes pleines.
                setTimeout(() => {
                    if (!cl.enregistrement) return;
                    try {
                        if (rec.state !== 'inactive') rec.stop();
                    } catch (e) {
                        erreurEnregistrementClip('L’enregistrement n’a pas pu se terminer. Réessaie.');
                    }
                }, 180);
            }
        };
        cl.raf = requestAnimationFrame(etape);
        clearTimeout(cl.minuterie);
        cl.minuterie = setTimeout(() => {
            if (!cl.enregistrement) return;
            cl.temps = DUREE_CLIP;
            dessinerFrameClip(DUREE_CLIP, pal);
            try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {
                erreurEnregistrementClip('L’enregistrement n’a pas pu se terminer. Réessaie.');
            }
        }, (DUREE_CLIP + 4) * 1000);
    }
    function telechargerClip() {
        if (!pretAction() || etat.modele !== 'clip') return;
        const cl = etat.clip;
        if (!cl.blob || !cl.url) {
            afficherMessage('Crée d’abord le clip avec « Créer le clip ».', true);
            return;
        }
        const ext = /mp4/i.test(cl.mime || cl.blob.type || '') ? 'mp4' : 'webm';
        const nom = nomClipBase() + '.' + ext;
        const a = document.createElement('a');
        a.href = cl.url;
        a.download = nom;
        document.body.appendChild(a);
        a.click();
        a.remove();
        afficherMessage('Clip téléchargé : ' + nom);
    }

    function rendre() {
        if (!etat.donnees) return;
        const portrait = etat.modele === 'une';
        const estClip = etat.modele === 'clip';
        W = 1080;
        H = estClip ? 1920 : (portrait ? 1350 : 1080);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        // Format portrait pour la une, vertical pour le clip ; les autres modèles restent carrés.
        canvas.style.aspectRatio = estClip ? '9 / 16' : (portrait ? '4 / 5' : '1 / 1');
        canvas.style.maxWidth = estClip ? '360px' : (portrait ? '560px' : '');
        const pal = portrait ? (PALETTES_UNE[etat.theme] || PALETTES_UNE.clair) : (PALETTES[etat.theme] || PALETTES.clair);
        ctx.save();
        ctx.clearRect(0, 0, W, H);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        let ok = true;
        if (etat.modele === 'vote') ok = modeleVote(ctx, pal);
        else if (etat.modele === 'depute') ok = modeleDepute(ctx, pal);
        else if (etat.modele === 'citation') ok = modeleCitation(ctx, pal);
        else if (etat.modele === 'message') ok = modeleMessage(ctx, pal);
        else if (etat.modele === 'une') ok = modeleUne(ctx, pal);
        else if (etat.modele === 'clip') ok = dessinerClip(ctx, pal, etat.clip.temps || 0);
        ctx.restore();
        majAideFormat();
        majActionsClip();
        if (ok) {
            const resume = etat.modele === 'vote' ? 'Résultat d’un vote'
                : etat.modele === 'depute' ? 'Carte de député'
                : etat.modele === 'citation' ? 'Citation'
                : etat.modele === 'une' ? 'Une de journal'
                : etat.modele === 'clip' ? 'Clip animé' : 'Message';
            // Pour la une et le clip, le lecteur d’écran reçoit aussi le titre et le résultat.
            const detail = (etat.modele === 'une' || estClip) && legendeCourante ? ' — ' + legendeCourante.split(String.fromCharCode(10)).slice(0, 2).join(' ; ') : '';
            canvas.setAttribute('aria-label', (estClip ? 'Aperçu du clip animé : ' : 'Aperçu de l’affiche : ') + resume + detail);
        }
    }
    function rendreDiffere() {
        clearTimeout(etat.minuteur);
        etat.minuteur = setTimeout(() => { etat.minuteur = null; rendre(); }, 90);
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
            select.addEventListener('change', () => {
                etat.voteId = Number(select.value);
                if (!etat.uneSujet || etat.uneSujet.indexOf('vote:') === 0) etat.uneSujet = 'vote:' + etat.voteId;
                rendre();
            });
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
        } else if (etat.modele === 'une') {
            const label = el('label', 'studio-label', 'Scrutin ou texte');
            label.htmlFor = 'studio-une-vote';
            const select = el('select', 'ass-select studio-select');
            select.id = 'studio-une-vote';
            const grpVotes = document.createElement('optgroup');
            grpVotes.label = 'Scrutins (' + m.scrutinsTous.length + ')';
            m.scrutinsTous.forEach(s => {
                const o = el('option', '', A.dateCourte(s.jour) + ' — ' + s.titre + ' (' + (s.resultat.adopte ? 'adopté' : 'rejeté') + ')');
                o.value = 'vote:' + s.id;
                grpVotes.appendChild(o);
            });
            const grpTextes = document.createElement('optgroup');
            grpTextes.label = 'Textes (' + m.textes.length + ')';
            m.textes.slice().sort((a, b) => String(b.depose || '').localeCompare(String(a.depose || '')) || String(b.numero || '').localeCompare(String(a.numero || ''))).forEach(t => {
                const num = t.numero ? t.numero : t.id;
                const sujet = sujetTexteUne({ objet: t.titre || '' });
                const court = sujet.length > 68 ? sujet.slice(0, 67).replace(/\s+\S*$/, '') + '…' : sujet;
                const lib = (t.depose ? dateCourteUne(t.depose) + ' — ' : '') + (t.type === 'pplc' ? 'PPLC' : 'PPL') + ' n°' + num + (court ? ' : ' + court : '') + ' · ' + (t.statutLibelle || A.libelleStatut(t.statut));
                const o = el('option', '', lib);
                o.value = 'texte:' + t.id;
                grpTextes.appendChild(o);
            });
            select.append(grpVotes, grpTextes);
            select.value = etat.uneSujet || ('vote:' + etat.voteId);
            if (!select.value && m.scrutinsTous.length) select.value = 'vote:' + m.scrutinsTous[0].id;
            if (select.value) etat.uneSujet = select.value;

            const label2 = el('label', 'studio-label', 'Nom du journal');
            label2.htmlFor = 'studio-une-journal';
            const inpJournal = el('input', 'ass-champ');
            inpJournal.type = 'text';
            inpJournal.id = 'studio-une-journal';
            inpJournal.maxLength = 24;
            inpJournal.value = etat.uneJournal;
            inpJournal.placeholder = 'L’HÉMICYCLE';
            inpJournal.addEventListener('input', () => { etat.uneJournal = inpJournal.value; rendreDiffere(); });

            const label3 = el('label', 'studio-label', 'Titre à la une');
            label3.htmlFor = 'studio-une-titre';
            const inpTitre = el('input', 'ass-champ');
            inpTitre.type = 'text';
            inpTitre.id = 'studio-une-titre';
            inpTitre.maxLength = 140;
            inpTitre.value = etat.uneTitre;
            inpTitre.addEventListener('input', () => { etat.uneTitre = inpTitre.value; rendreDiffere(); });

            const label4 = el('label', 'studio-label', 'Chapeau');
            label4.htmlFor = 'studio-une-chapeau';
            const ta = el('textarea', 'ass-champ studio-textarea');
            ta.id = 'studio-une-chapeau';
            ta.rows = 2;
            ta.maxLength = 200;
            ta.value = etat.uneChapeau;
            ta.addEventListener('input', () => { etat.uneChapeau = ta.value; rendreDiffere(); });

            const majPlaceholders = () => {
                const a = contenuSujetUne(resoudreSujetUne(m));
                inpTitre.placeholder = a.titreAuto ? 'Automatique : ' + a.titreAuto : 'Titre automatique';
                ta.placeholder = a.chapeauAuto ? 'Automatique : ' + a.chapeauAuto : 'Chapeau automatique';
            };
            majPlaceholders();
            select.addEventListener('change', () => {
                etat.uneSujet = select.value;
                if (select.value.indexOf('vote:') === 0) {
                    const id = Number(select.value.slice(5));
                    if (m.scrutins.some(x => x.id === id)) etat.voteId = id;
                }
                // Nouveau sujet : retour au titre et au chapeau automatiques.
                etat.uneTitre = '';
                etat.uneChapeau = '';
                inpTitre.value = '';
                ta.value = '';
                majPlaceholders();
                rendre();
            });

            const exemples = el('div', 'studio-exemples');
            const bAuto = el('button', 'studio-exemple', 'Texte automatique');
            bAuto.type = 'button';
            bAuto.title = 'Efface le titre et le chapeau personnalisés';
            bAuto.addEventListener('click', () => {
                // Mise à jour sur place : le bouton garde le focus clavier.
                etat.uneTitre = '';
                etat.uneChapeau = '';
                inpTitre.value = '';
                ta.value = '';
                rendre();
            });
            exemples.append(bAuto);

            const aide = el('p', 'studio-aide', 'Choisis un scrutin (même plus ancien) ou un texte, voté ou non. Le titre et le chapeau sont écrits automatiquement depuis ce choix ; laisse un champ vide pour les garder, ou remplace-les.');
            zoneChamps.append(label, select, label2, inpJournal, label3, inpTitre, label4, ta, exemples, aide);
        } else if (etat.modele === 'clip') {
            if (!m.scrutins.some(x => x.id === Number(etat.voteId)) && m.scrutins.length) etat.voteId = m.scrutins[0].id;
            const label = el('label', 'studio-label', 'Scrutin à animer');
            label.htmlFor = 'studio-vote-clip';
            const select = el('select', 'ass-select studio-select');
            select.id = 'studio-vote-clip';
            m.scrutins.forEach(s => {
                const o = el('option', '', A.dateCourte(s.jour) + ' — ' + s.titre + ' (' + (s.resultat.adopte ? 'adopté' : 'rejeté') + ')');
                o.value = String(s.id);
                select.appendChild(o);
            });
            select.value = String(etat.voteId);
            select.addEventListener('change', () => {
                if (etat.clip.enregistrement) return;
                etat.voteId = Number(select.value);
                if (!etat.uneSujet || etat.uneSujet.indexOf('vote:') === 0) etat.uneSujet = 'vote:' + etat.voteId;
                invaliderClip();
                rendre();
                apercuAutoClip();
            });
            const aide = el('p', 'studio-aide', 'Le clip dure 8 secondes : titre, hémicycle animé siège par siège, décompte des voix, verdict et vote du groupe SEC. Tout est calculé depuis /votes.json. Garde cet onglet ouvert pendant la création.');
            zoneChamps.append(label, select, aide);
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
            b.setAttribute('aria-pressed', actif ? 'true' : 'false');
        });
    }

    // ----- Téléchargement, partage, copie -----
    function nomFichier() {
        if (etat.modele === 'depute') return 'fse-depute-' + (etat.deputeSlug || 'depute') + '.png';
        if (etat.modele === 'clip') return nomClipBase() + '-affiche.png';
        if (etat.modele === 'une') {
            const m = etat.donnees && etat.donnees.modele;
            const sujet = m ? resoudreSujetUne(m) : null;
            if (sujet && sujet.genre === 'texte') {
                return 'fse-une-texte-' + String(sujet.t.numero || sujet.t.id).replace(/[^0-9A-Za-z_-]+/g, '-') + '.png';
            }
            const s = sujet ? sujet.s : null;
            return 'fse-une-journal-' + (s && s.jour ? s.jour : 'journal') + '.png';
        }
        if (etat.modele === 'vote') {
            const m = etat.donnees && etat.donnees.modele;
            const s = m ? (m.scrutinParId.get(Number(etat.voteId)) || m.scrutins[0]) : null;
            return 'fse-vote-' + (s ? identifiantScrutin(s) : String(etat.voteId || 'scrutin')) + '.png';
        }
        return 'fse-' + etat.modele + '.png';
    }
    function pretAction() {
        if (etat.donnees) return true;
        afficherMessage('Le Studio n’a pas fini de charger. Réessaie dans un instant.', true);
        return false;
    }
    // Applique tout de suite une saisie en attente (titre, chapeau…) avant un export.
    function synchroniserRendu() {
        if (!etat.minuteur) return;
        clearTimeout(etat.minuteur);
        etat.minuteur = null;
        rendre();
    }
    function telecharger() {
        if (!pretAction()) return;
        if (etat.modele === 'clip' && !etat.clip.enregistrement) {
            arreterApercuClip();
            etat.clip.temps = DUREE_CLIP;
            dessinerFrameClip(DUREE_CLIP, PALETTES[etat.theme] || PALETTES.clair);
        }
        synchroniserRendu();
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
    function blobDepuisDataUrl(dataUrl) {
        const morceaux = String(dataUrl).split(',');
        const type = (morceaux[0].match(/^data:([^;]+)/) || [])[1] || 'image/png';
        const binaire = atob(morceaux[1] || '');
        const octets = new Uint8Array(binaire.length);
        for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
        return new Blob([octets], { type: type });
    }
    function copierImage() {
        if (!pretAction()) return;
        synchroniserRendu();
        if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') {
            afficherMessage('Ton navigateur ne peut pas copier l’image. Télécharge-la avec le bouton PNG.', true);
            return;
        }
        // Blob créé tout de suite dans le clic : Safari annule l’autorisation après un rappel asynchrone.
        let blob;
        try { blob = blobDepuisDataUrl(canvas.toDataURL('image/png')); }
        catch (e) { afficherMessage('Impossible de préparer l’image. Réessaie.', true); return; }
        try {
            navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(
                () => afficherMessage('Image copiée ! Colle-la dans Discord avec Ctrl+V (ou ⌘V).'),
                () => afficherMessage('Copie refusée par le navigateur. Autorise le presse-papiers ou télécharge l’image en PNG.', true)
            );
        } catch (e) {
            afficherMessage('Copie refusée par le navigateur. Télécharge l’image en PNG.', true);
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
        if (!pretAction()) return;
        if (etat.modele === 'clip') {
            const cl = etat.clip;
            if (!cl.blob) {
                afficherMessage('Crée d’abord le clip avec « Créer le clip ».', true);
                return;
            }
            const ext = /mp4/i.test(cl.mime || cl.blob.type || '') ? 'mp4' : 'webm';
            const fichier = new File([cl.blob], nomClipBase() + '.' + ext, { type: cl.blob.type || 'video/webm' });
            const legende = legendeCourante || 'fse.my.to/studio';
            const repli = () => {
                copierTexte(legende).then(ok => afficherMessage(ok ? 'Légende copiée. Télécharge le clip pour le partager.' : 'Télécharge le clip pour le partager.'));
            };
            if (navigator.canShare && navigator.share) {
                let partageable = false;
                try { partageable = navigator.canShare({ files: [fichier] }); } catch (e) {}
                if (partageable) {
                    navigator.share({ files: [fichier], title: 'FSE', text: legende }).then(
                        () => afficherMessage('Clip partagé.'),
                        e => { if (e && e.name === 'AbortError') return; repli(); }
                    );
                    return;
                }
            }
            repli();
            return;
        }
        synchroniserRendu();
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
            if (['vote', 'depute', 'citation', 'message', 'une', 'clip'].indexOf(modeleParam) !== -1) etat.modele = modeleParam;
            const voteParam = Number(params.get('vote'));
            if (voteParam && m.scrutins.some(x => x.id === voteParam)) {
                etat.voteId = voteParam;
                if (!modeleParam && !params.get('depute')) etat.modele = 'vote';
                etat.uneSujet = 'vote:' + voteParam;
            } else if (voteParam && modeleParam === 'une' && m.scrutinParId.has(voteParam)) {
                // Une de journal : un scrutin plus ancien peut être choisi par l’URL.
                etat.uneSujet = 'vote:' + voteParam;
            }
            const texteParam = Number(params.get('texte'));
            if (texteParam && m.textes.some(x => Number(x.id) === texteParam)) {
                etat.uneSujet = 'texte:' + texteParam;
                if (!modeleParam) etat.modele = 'une';
            }
            const deputeParam = params.get('depute');
            if (deputeParam && m.deputeParSlug.has(deputeParam)) { etat.deputeSlug = deputeParam; if (!modeleParam) etat.modele = 'depute'; }
            if (!etat.voteId) etat.voteId = m.scrutins.length ? m.scrutins[0].id : null;
            const clipParam = Number(params.get('clip'));
            if (clipParam && m.scrutins.some(x => x.id === clipParam)) { etat.voteId = clipParam; if (!modeleParam) etat.modele = 'clip'; }
            if (!etat.uneSujet) etat.uneSujet = etat.voteId ? 'vote:' + etat.voteId : '';
            if (!etat.deputeSlug) etat.deputeSlug = m.deputes.length ? m.deputes[0].slug : null;
            majOnglets();
            construireChamps();
            rendre();
            if (etat.modele === 'clip') apercuAutoClip();
        } catch (e) {
            erreurChargement();
        }
    }

    // Événements
    document.querySelectorAll('.studio-modele').forEach(b => {
        b.addEventListener('click', () => {
            if (etat.clip.enregistrement) return;
            if (!etat.donnees || b.dataset.modele === etat.modele) return;
            if (etat.modele === 'clip') arreterApercuClip();
            invaliderClip();
            etat.modele = b.dataset.modele;
            majOnglets();
            construireChamps();
            rendre();
            if (etat.modele === 'clip') apercuAutoClip();
        });
    });
    selectTheme.addEventListener('change', () => {
        etat.theme = selectTheme.value;
        if (etat.modele === 'clip' && !etat.clip.enregistrement) {
            invaliderClip();
            rendre();
            apercuAutoClip();
        } else {
            rendre();
        }
    });
    btnCopierImage.addEventListener('click', copierImage);
    btnTelecharger.addEventListener('click', telecharger);
    btnPartager.addEventListener('click', partager);
    btnCopier.addEventListener('click', () => {
        if (!pretAction()) return;
        synchroniserRendu();
        copierTexte(legendeCourante).then(ok => afficherMessage(ok ? 'Texte copié.' : 'Copie impossible : sélectionne le texte manuellement.', !ok));
    });
    if (btnClipJouer) btnClipJouer.addEventListener('click', () => {
        if (!pretAction() || etat.modele !== 'clip' || etat.clip.enregistrement) return;
        if (etat.clip.lecture) { arreterApercuClip(); return; }
        lancerApercuClip();
    });
    if (btnClipEnregistrer) btnClipEnregistrer.addEventListener('click', enregistrerClip);
    if (btnClipTelecharger) btnClipTelecharger.addEventListener('click', telechargerClip);

    demarrer();
})();

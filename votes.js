// ===== VOTES : affichage des scrutins (aperçu sur l'accueil + page /votes/) =====
// Lit /votes.json, généré par scripts/maj-votes.mjs à partir de l'API publique de L'Hémicycle.
(function () {
    const EMOJI = { pour: '✅', contre: '❌', abstention: '🟡' };
    const CLASSE_VOTE = { pour: 'pour', contre: 'contre', abstention: 'abstention' };
    const TYPES = { texte: 'Texte', amendement: 'Amendement', motion: 'Motion' };

    function el(tag, cls, txt) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined && txt !== null && txt !== '') e.textContent = txt;
        return e;
    }

    function dateFr(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        } catch (e) {
            return d.toLocaleDateString('fr-FR');
        }
    }

    // Petite barre pour / contre / abstention (segments proportionnels)
    function creerBarre(r, classes) {
        const total = (r.pour || 0) + (r.contre || 0) + (r.abstentions || 0);
        const barre = el('div', classes);
        barre.setAttribute('role', 'img');
        barre.setAttribute('aria-label', `Pour ${r.pour}, contre ${r.contre}, abstention ${r.abstentions}`);
        if (total <= 0) return barre;
        [['pour', r.pour], ['contre', r.contre], ['abstention', r.abstentions]].forEach(([cle, n]) => {
            if (n > 0) {
                const seg = el('span', cle);
                seg.style.flexGrow = String(n);
                barre.append(seg);
            }
        });
        return barre;
    }

    // Géométrie de l'arc : modèle de L'Hémicycle.
    // Rangées concentriques de 0,4 à 1 ; chaque rangée couvre 180°, du bord gauche (π) au bord droit (0) :
    // les rangées sont symétriques et leurs deux bouts sont alignés sur la même ligne horizontale.
    // Le nombre de rangées et le rayon des ronds découlent du nombre de sièges, sans chevauchement.
    function placerSieges(N) {
        const RAYON_INTERIEUR = 0.4;
        const FACTEUR_ROND = 0.8; // 0,9 chez L'Hémicycle : 0,8 laisse un peu plus d'air entre les ronds
        // Estimation du nombre de sièges qui tiennent dans nb rangées (formule de L'Hémicycle)
        function capaciteArc(nb) {
            return nb <= 1 ? 4 : (Math.PI * nb * (nb - 1) * (1 + RAYON_INTERIEUR)) / (2 * (1 - RAYON_INTERIEUR));
        }
        let rangees = 1;
        while (capaciteArc(rangees) < N && rangees < 60) rangees++;
        const rayons = rangees === 1 ? [1] : Array.from({ length: rangees }, (_, j) => RAYON_INTERIEUR + ((1 - RAYON_INTERIEUR) * j) / (rangees - 1));
        // Sièges par rangée : proportionnels au rayon, méthode du plus fort reste
        const somme = rayons.reduce((a, b) => a + b, 0);
        const exacts = rayons.map(rad => (N * rad) / somme);
        const parRangee = exacts.map(x => Math.max(1, Math.floor(x)));
        const reste = N - parRangee.reduce((a, b) => a + b, 0);
        const ordreReste = exacts.map((x, j) => ({ j, frac: x - Math.floor(x) }))
            .sort((a, b) => (b.frac - a.frac) || (b.j - a.j));
        for (let k = 0; k < reste; k++) parRangee[ordreReste[k % ordreReste.length].j]++;
        const emplacements = [];
        rayons.forEach((rad, j) => {
            const nb = parRangee[j];
            for (let k = 0; k < nb; k++) {
                const angle = nb === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (nb - 1);
                emplacements.push({ angle, j, x: rad * Math.cos(angle), y: -rad * Math.sin(angle) });
            }
        });
        // Écart minimal réel entre deux sièges (distance entre centres) : règle le rayon des ronds et des zones tactiles
        let ecartMin = Infinity;
        for (let a = 0; a < emplacements.length; a++) {
            for (let b = a + 1; b < emplacements.length; b++) {
                const d = Math.hypot(emplacements[a].x - emplacements[b].x, emplacements[a].y - emplacements[b].y);
                if (d < ecartMin) ecartMin = d;
            }
        }
        const rayon = Math.min(ecartMin / 2, 0.5) * FACTEUR_ROND;
        // De gauche à droite, puis de l'intérieur vers l'extérieur : chaque groupe forme une tranche continue de l'arc
        emplacements.sort((a, b) => (b.angle - a.angle) || (a.j - b.j));
        // Contours proportionnels au rayon du rond : mêmes proportions pour tout nombre de sièges
        const contourAbsent = rayon * 0.33;
        const contourAnneau = rayon * 0.37;
        const contourAnneauFort = rayon * 0.48; // anneau épaissi du siège choisi ou parcouru au clavier
        const marge = 1 + rayon + contourAnneauFort / 2; // demi-largeur du dessin, demi-anneau compris
        return { emplacements, rayon, ecartMin, contourAbsent, contourAnneau, contourAnneauFort, marge, hauteur: 1 + 2 * rayon + contourAnneauFort };
    }

    // Hémicycle d'un scrutin : un siège par député, dans l'arc de l'Assemblée.
    // Couleur du siège = vote (vert pour, rouge contre, gris abstention, cerne clair = n'a pas voté).
    // Les sièges du groupe SEC sont entourés d'un anneau pour repérer notre groupe.
    function creerHemicycle(scrutin) {
        const bulletins = Array.isArray(scrutin.bulletins) ? scrutin.bulletins : [];
        const groupes = Array.isArray(scrutin.groupes) ? scrutin.groupes : [];
        if (!bulletins.length || !groupes.length) return null;

        const ORDRE = { pour: 0, contre: 1, abstention: 2 };
        const LIBELLE = { pour: 'Pour', contre: 'Contre', abstention: 'Abstention' };
        // Sièges groupe par groupe (ordre de l'Assemblée) : votants triés (pour, contre, abstention, nom),
        // puis les sièges des députés qui n'ont pas pris part au vote.
        const sieges = [];
        const connus = new Set();
        groupes.forEach(g => {
            connus.add(g.sigle);
            bulletins.filter(b => b.sigle === g.sigle)
                .sort((a, b) => (ORDRE[a.vote] - ORDRE[b.vote]) || String(a.nom).localeCompare(String(b.nom), 'fr'))
                .forEach(v => sieges.push({ nom: v.nom, sigle: g.sigle, vote: v.vote }));
            const absents = Math.max(0, Number(g.absents) || 0);
            for (let i = 0; i < absents; i++) sieges.push({ nom: '', sigle: g.sigle, vote: 'absent' });
        });
        bulletins.filter(b => !connus.has(b.sigle)).forEach(v => sieges.push({ nom: v.nom, sigle: v.sigle || 'NI', vote: v.vote }));

        const N = sieges.length;
        if (N < 4) return null;

        const geo = placerSieges(N);
        const { emplacements, rayon, marge } = geo;

        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', `${(-marge).toFixed(4)} ${(-marge).toFixed(4)} ${(2 * marge).toFixed(4)} ${geo.hauteur.toFixed(4)}`);
        svg.style.setProperty('--v-contour-absent', geo.contourAbsent.toFixed(4));
        svg.style.setProperty('--v-contour-anneau', geo.contourAnneau.toFixed(4));
        svg.style.setProperty('--v-contour-anneau-fort', geo.contourAnneauFort.toFixed(4));
        svg.setAttribute('role', 'group');
        const r = scrutin.resultat || {};
        const sansVote = Math.max(0, N - ((r.pour || 0) + (r.contre || 0) + (r.abstentions || 0)));
        svg.setAttribute('aria-label', `Hémicycle : ${r.pour || 0} pour, ${r.contre || 0} contre, ${r.abstentions || 0} abstentions, ${sansVote} sièges sans vote. Flèches : parcourir les sièges.`);

        // Texte d'un siège : nom (groupe) : vote, ou siège sans nom.
        function libelleSiege(s) {
            return s.nom ? `${s.nom} (${s.sigle}) : ${LIBELLE[s.vote] || s.vote}` : `Siège ${s.sigle} : n’a pas pris part au vote`;
        }
        // Affectation des sièges aux places : de gauche à droite (angle), puis de l'intérieur vers l'extérieur,
        // pour que chaque groupe forme une tranche continue de l'arc.
        // Les ronds sont ensuite créés dans l'ordre visuel (x croissant, puis y) : les flèches du clavier
        // suivent ainsi l'écran, et l'animation se déroule de gauche à droite.
        const siegesArc = emplacements
            .map((pos, i) => ({ pos, s: sieges[i] }))
            .sort((a, b) => (a.pos.x - b.pos.x) || (a.pos.y - b.pos.y))
            .map(({ pos, s }, i) => {
                // Un rond coloré par siège, atteignable au clavier (un seul siège dans l'ordre de tabulation).
                const cercle = document.createElementNS(NS, 'circle');
                cercle.setAttribute('cx', pos.x.toFixed(4));
                cercle.setAttribute('cy', pos.y.toFixed(4));
                cercle.setAttribute('r', rayon.toFixed(4));
                cercle.setAttribute('class', 'v-siege ' + s.vote + (s.sigle === 'SEC' ? ' sec' : ''));
                cercle.style.setProperty('--d', String(i));
                cercle.setAttribute('role', 'img');
                cercle.setAttribute('aria-label', libelleSiege(s));
                cercle.setAttribute('tabindex', i === 0 ? '0' : '-1');
                svg.append(cercle);
                return { s, pos, cercle, zone: null };
            });
        // Zones tactiles invisibles, posées par-dessus les ronds : rayon = moitié de l'écart minimal entre
        // deux sièges, pour viser facilement au doigt sans jamais recouvrir le siège voisin.
        const rTouche = geo.ecartMin / 2;
        siegesArc.forEach(item => {
            const z = document.createElementNS(NS, 'circle');
            z.setAttribute('cx', item.pos.x.toFixed(4));
            z.setAttribute('cy', item.pos.y.toFixed(4));
            z.setAttribute('r', rTouche.toFixed(4));
            z.setAttribute('class', 'v-siege-zone');
            z.setAttribute('aria-hidden', 'true');
            svg.append(z);
            item.zone = z;
        });

        // Ligne d'info sous l'arc : siège survolé à la souris, qui a le focus, ou épinglé (clic, toucher, Entrée).
        const info = el('p', 'vote-arc-info');
        info.setAttribute('aria-hidden', 'true');
        const CONSIGNE = 'Touchez ou survolez un siège';
        let choisi = null; // siège épinglé
        let apercu = null; // siège survolé à la souris ou qui a le focus
        function maj() {
            siegesArc.forEach(({ cercle }, i) => {
                cercle.classList.toggle('choisi', choisi === i);
                cercle.classList.toggle('survol', apercu === i);
            });
            const i = apercu !== null ? apercu : choisi;
            info.textContent = '';
            if (i === null) {
                info.classList.add('vide');
                info.textContent = CONSIGNE;
                return;
            }
            info.classList.remove('vide');
            const s = siegesArc[i].s;
            if (s.nom) {
                // Espace insécable après le nom : « Nom (SIGLE) : Vote » reste lisible et groupé
                info.append(el('strong', '', s.nom), document.createTextNode(`\u00A0(${s.sigle}) : ${LIBELLE[s.vote] || s.vote}`));
            } else {
                info.textContent = libelleSiege(s);
            }
        }
        function montrerApercu(i) { if (apercu !== i) { apercu = i; maj(); } }
        function retirerApercu(i) { if (apercu === i) { apercu = null; maj(); } }
        function basculerChoix(i, garderFocus) {
            choisi = choisi === i ? null : i;
            if (!garderFocus) {
                apercu = null;
                const c = siegesArc[i].cercle;
                if (document.activeElement === c) c.blur();
            }
            maj();
        }
        siegesArc.forEach(({ zone, cercle }, i) => {
            zone.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') montrerApercu(i); });
            zone.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') retirerApercu(i); });
            zone.addEventListener('click', () => basculerChoix(i, false));
            cercle.addEventListener('focus', () => {
                siegesArc.forEach((autre, j) => autre.cercle.setAttribute('tabindex', j === i ? '0' : '-1'));
                montrerApercu(i);
            });
            cercle.addEventListener('blur', () => retirerApercu(i));
            cercle.addEventListener('keydown', e => {
                let cible = null;
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') cible = (i + 1) % N;
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') cible = (i - 1 + N) % N;
                else if (e.key === 'Home') cible = 0;
                else if (e.key === 'End') cible = N - 1;
                else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculerChoix(i, true); return; }
                else if (e.key === 'Escape') { choisi = null; apercu = null; maj(); return; } // le focus reste sur le siège
                if (cible !== null) { e.preventDefault(); siegesArc[cible].cercle.focus(); }
            });
        });

        const arc = el('div', 'vote-arc');
        const legende = el('div', 'vote-arc-legende');
        legende.setAttribute('aria-hidden', 'true');
        [['pour', 'Pour'], ['contre', 'Contre'], ['abstention', 'Abst.'], ['absent', 'Absent'], ['sec', 'SEC']].forEach(([classe, texte]) => {
            const item = el('span');
            item.append(el('i', classe), document.createTextNode(texte));
            legende.append(item);
        });
        maj();
        arc.append(svg, info, legende);
        return arc;
    }

    function creerCarte(scrutin, couleurs, avecDetail) {
        const r = scrutin.resultat || {};
        const carte = el('article', 'vote-card');
        carte.dataset.type = scrutin.type || 'autre';

        // En-tête : résultat, type, date
        const tete = el('div', 'vote-tete');
        tete.append(el('span', 'vote-badge ' + (r.adopte ? 'adopte' : 'rejete'), r.adopte ? 'Adopté' : 'Rejeté'));
        tete.append(el('span', 'vote-type', TYPES[scrutin.type] || scrutin.type || 'Scrutin'));
        tete.append(el('span', 'vote-date', dateFr(scrutin.date)));
        carte.append(tete);

        carte.append(el('h3', 'vote-titre', scrutin.titre));
        if (scrutin.objet) carte.append(el('p', 'vote-objet', scrutin.objet));

        // Résultats : barre et nombres à gauche, hémicycle des sièges à droite
        const corps = el('div', 'vote-corps');
        const resultats = el('div', 'vote-resultats');
        resultats.append(creerBarre(r, 'vote-barre'));
        const nombres = el('div', 'vote-nombres');
        [['p', 'Pour', r.pour], ['c', 'Contre', r.contre], ['a', 'Abstention', r.abstentions]].forEach(([cls, label, val]) => {
            const nb = el('span', 'vote-nb');
            nb.append(el('i', cls), document.createTextNode(label + ' '), el('strong', '', String(val ?? 0)));
            nombres.append(nb);
        });
        resultats.append(nombres);

        const infos = [];
        if (r.exprimes !== undefined) infos.push('Exprimés : ' + r.exprimes);
        if (r.requis !== undefined) infos.push('Voix requises : ' + r.requis);
        if (r.votants !== undefined) infos.push('Votants : ' + r.votants + (r.inscrits ? '/' + r.inscrits : ''));
        if (r.regle) infos.push(r.regle);
        if (infos.length) resultats.append(el('p', 'vote-infos', infos.join(' · ')));
        corps.append(resultats);
        const arc = creerHemicycle(scrutin);
        if (arc) corps.append(arc);
        carte.append(corps);

        // Vote du groupe SEC
        // Accueil (aperçu) : le détail du groupe SEC est replié et s'ouvre au clic.
        // Page /votes/ : le détail est visible d'emblée.
        const sec = scrutin.sec || { pour: 0, contre: 0, abstention: 0, votes: [] };
        const blocSec = el(avecDetail ? 'div' : 'details', 'vote-sec');
        const secTete = el(avecDetail ? 'div' : 'summary', 'vote-sec-tete');
        secTete.append(el('span', 'vote-sec-titre', 'Vote du groupe SEC'));
        secTete.append(el('span', 'vote-sec-resume', `Pour ${sec.pour} · Contre ${sec.contre} · Abstention ${sec.abstention}`));
        if (!avecDetail) {
            const chevron = el('span', 'vote-sec-chevron');
            chevron.setAttribute('aria-hidden', 'true');
            chevron.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
            secTete.append(chevron);
        }
        blocSec.append(secTete);
        const corpsSec = el('div', 'vote-sec-corps');
        if (Array.isArray(sec.votes) && sec.votes.length) {
            const chips = el('div', 'vote-chips');
            sec.votes.forEach(v => {
                const chip = el('span', 'vote-chip ' + (CLASSE_VOTE[v.vote] || ''));
                chip.append(el('span', 'vote-chip-emoji', EMOJI[v.vote] || ''), document.createTextNode(v.nom));
                if (v.procuration) {
                    chip.append(el('em', '', v.par ? ` (procuration de ${v.par})` : ' (procuration)'));
                }
                chips.append(chip);
            });
            corpsSec.append(chips);
        } else {
            corpsSec.append(el('p', 'vote-sec-aucun', 'Aucun député SEC n’a pris part à ce scrutin.'));
        }
        blocSec.append(corpsSec);
        if (!avecDetail) {
            // Accueil : ouverture / fermeture animée au clic (ou au clavier) sur l'en-tête
            secTete.addEventListener('click', e => {
                e.preventDefault();
                basculerSec(blocSec, !blocSec.open);
            });
        }
        carte.append(blocSec);

        // Détail par groupe (page /votes/ seulement)
        if (avecDetail && Array.isArray(scrutin.groupes) && scrutin.groupes.length) {
            const details = el('details', 'vote-detail');
            details.append(el('summary', '', 'Détail par groupe'));
            const liste = el('div', 'vote-groupes');
            scrutin.groupes.forEach(g => {
                const ligne = el('div', 'vote-groupe');
                const nom = el('span', 'vote-groupe-nom');
                const pastille = el('i', 'vote-groupe-pastille');
                if (couleurs && couleurs[g.sigle]) pastille.style.background = couleurs[g.sigle];
                nom.append(pastille, document.createTextNode(g.sigle));
                if (g.nom) nom.title = g.nom;
                const gr = { pour: g.pour, contre: g.contre, abstentions: g.abstention };
                const barre = creerBarre(gr, 'vote-groupe-barre');
                const chiffres = el('span', 'vote-groupe-chiffres', `Pour ${g.pour} · Contre ${g.contre} · Abst. ${g.abstention}`);
                ligne.append(nom, barre, chiffres);
                liste.append(ligne);
            });
            details.append(liste);
            carte.append(details);
        }

        return carte;
    }

    function message(conteneur, texte) {
        conteneur.textContent = '';
        conteneur.append(el('p', 'votes-vide', texte));
    }

    // Ouvre ou ferme le bloc « Vote du groupe SEC » en douceur : la hauteur et l'opacité
    // du détail sont animées (au lieu du saut brut), puis le détail ouvert est amené
    // à l'écran par un petit défilement doux s'il dépasse en bas de la fenêtre.
    function basculerSec(details, ouvrir) {
        const corps = details.querySelector('.vote-sec-corps');
        if (!corps) return;
        const reduit = document.documentElement.classList.contains('motion-reduced') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduit || typeof corps.animate !== 'function' || details._anim) {
            if (!details._anim) details.open = ouvrir;
            return;
        }
        details._anim = true;
        corps.style.overflow = 'hidden';
        let anim;
        if (ouvrir) {
            details.open = true;
            const h = corps.scrollHeight;
            anim = corps.animate(
                [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }],
                { duration: 300, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' }
            );
            anim.onfinish = () => {
                corps.style.overflow = '';
                details._anim = false;
                const r = details.getBoundingClientRect();
                const debord = r.bottom - (window.innerHeight - 16);
                if (debord > 4 && r.top > 60) {
                    window.scrollBy({ top: Math.min(debord, r.top - 60), behavior: 'smooth' });
                }
            };
        } else {
            const h = corps.offsetHeight;
            anim = corps.animate(
                [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
                { duration: 220, easing: 'ease' }
            );
            anim.onfinish = () => {
                details.open = false;
                corps.style.overflow = '';
                details._anim = false;
            };
        }
        anim.oncancel = () => {
            corps.style.overflow = '';
            details._anim = false;
        };
    }

    // Composition officielle du groupe SEC (groupe.json) : sert au bloc « Participation ».
    // Si le fichier ne charge pas, on se rabat sur les noms trouvés dans les votes.
    const chargerGroupe = fetch('/groupe.json')
        .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
        .catch(() => null);

    fetch('/votes.json')
        .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
        .then(async donnees => {
            const groupe = await chargerGroupe;
            const scrutins = Array.isArray(donnees.scrutins) ? donnees.scrutins : [];
            const couleurs = {};
            (donnees.groupes || []).forEach(g => { couleurs[g.sigle] = g.couleur; });

            // ----- Aperçu sur l'accueil : les 2 derniers scrutins -----
            const apercu = document.getElementById('votes-apercu');
            if (apercu) {
                apercu.textContent = '';
                if (!scrutins.length) {
                    message(apercu, 'Aucun vote publié pour le moment.');
                } else {
                    scrutins.slice(0, 2).forEach(s => apercu.append(creerCarte(s, couleurs, false)));
                }
            }

            // ----- Page /votes/ : une carte par séance, qui s'ouvre au clic -----
            const liste = document.getElementById('votes-liste');
            if (liste) {
                liste.textContent = '';
                if (!scrutins.length) {
                    message(liste, 'Aucun vote publié pour le moment.');
                    return;
                }

                // Regroupe les scrutins par séance (ils sont déjà triés du plus récent au plus ancien)
                const seances = [];
                scrutins.forEach(s => {
                    const cle = (s.date || '').slice(0, 10) + '|' + (s.seance || '');
                    let seance = seances.find(x => x.cle === cle);
                    if (!seance) {
                        seance = { cle, titre: s.seance || 'Séance', date: s.date, scrutins: [] };
                        seances.push(seance);
                    }
                    seance.scrutins.push(s);
                });

                // Bilan affiché dans l'en-tête d'une séance : nombre de scrutins, adoptés, rejetés
                function majBilan(bloc) {
                    const bilan = bloc.querySelector('.vote-seance-bilan');
                    if (!bilan) return;
                    const visibles = [...bloc.querySelectorAll('.vote-card')].filter(c => !c.hidden);
                    const nb = visibles.length;
                    const adoptes = visibles.filter(c => c.querySelector('.vote-badge.adopte')).length;
                    const rejetes = nb - adoptes;
                    bilan.textContent = '';
                    bilan.append(el('span', 'vote-seance-nb', nb + (nb > 1 ? ' scrutins' : ' scrutin')));
                    if (adoptes) bilan.append(el('span', 'vote-seance-pilule adopte', adoptes + (adoptes > 1 ? ' adoptés' : ' adopté')));
                    if (rejetes) bilan.append(el('span', 'vote-seance-pilule rejete', rejetes + (rejetes > 1 ? ' rejetés' : ' rejeté')));
                }

                seances.forEach((seance, i) => {
                    const bloc = el('details', 'vote-seance-bloc');
                    bloc.id = 'seance-' + ((seance.date || '').slice(0, 10) || i);

                    const entete = el('summary', 'vote-seance-entete');
                    entete.append(el('span', 'vote-seance-titre', seance.titre), el('span', 'vote-seance-bilan'));
                    const chevron = el('span', 'vote-seance-chevron');
                    chevron.setAttribute('aria-hidden', 'true');
                    chevron.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
                    entete.append(chevron);
                    bloc.append(entete);

                    const contenu = el('div', 'vote-seance-contenu');
                    seance.scrutins.forEach(s => contenu.append(creerCarte(s, couleurs, true)));
                    bloc.append(contenu);
                    liste.append(bloc);
                    majBilan(bloc);
                });

                const blocs = [...liste.querySelectorAll('.vote-seance-bloc')];

                // Lien direct vers une séance (« /votes/#seance-AAAA-MM-JJ », depuis la recherche) : on ouvre la séance et on y défile.
                const ouvrirSeanceHash = () => {
                    const h = decodeURIComponent((location.hash || '').slice(1));
                    if (h.indexOf('seance-') !== 0) return;
                    const cible = document.getElementById(h);
                    if (!cible || !cible.classList.contains('vote-seance-bloc')) return;
                    cible.open = true;
                    window.setTimeout(() => { try { cible.scrollIntoView({ block: 'start' }); } catch (e) {} }, 80);
                };
                ouvrirSeanceHash();
                window.addEventListener('hashchange', ouvrirSeanceHash);

                // ----- Participation des députés SEC (page /votes/ seulement) -----
                // On ne compte que les scrutins où le groupe SEC a pris part (au moins un vote SEC).
                // Un vote par procuration compte comme une participation.
                const blocPart = document.getElementById('votes-participation');
                if (blocPart) {
                    const avecSec = scrutins.filter(s => s.sec && Array.isArray(s.sec.votes) && s.sec.votes.length);
                    const total = avecSec.length;
                    const comptes = new Map();
                    const noms = new Map();
                    if (groupe && Array.isArray(groupe.membres)) {
                        groupe.membres.forEach(m => { if (m && m.nom) noms.set(m.nom, { nom: m.nom, president: !!m.president }); });
                    }
                    // Si la composition officielle du groupe est connue (groupe.json), seuls ses membres actuels
                    // sont comptés : les votes passés d'un ancien député restent dans l'historique, pas ici.
                    const membresConnus = noms.size > 0;
                    avecSec.forEach(s => {
                        const vus = new Set();
                        s.sec.votes.forEach(v => {
                            if (!v || !v.nom) return;
                            if (!noms.has(v.nom)) {
                                if (membresConnus) return;
                                noms.set(v.nom, { nom: v.nom, president: false });
                            }
                            if (vus.has(v.nom)) return;
                            vus.add(v.nom);
                            comptes.set(v.nom, (comptes.get(v.nom) || 0) + 1);
                        });
                    });
                    if (total && noms.size) {
                        const lignes = [...noms.values()]
                            .map(m => ({ nom: m.nom, president: m.president, n: comptes.get(m.nom) || 0 }))
                            .sort((a, b) => (b.n - a.n) || (Number(b.president) - Number(a.president)) || a.nom.localeCompare(b.nom, 'fr'));
                        blocPart.textContent = '';
                        const resume = el('summary', 'participation-entete');
                        resume.append(el('span', 'participation-titre', 'Participation des députés SEC'), el('span', 'participation-sous', `${total} scrutins · ${lignes.length} députés`));
                        const chevron = el('span', 'participation-chevron');
                        chevron.setAttribute('aria-hidden', 'true');
                        chevron.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
                        resume.append(chevron);
                        blocPart.append(resume);
                        const contenu = el('div', 'participation-contenu');
                        const ul = el('ul', 'participation-liste');
                        lignes.forEach(({ nom, n }) => {
                            const li = el('li', 'participation-ligne');
                            li.append(el('span', 'part-nom', nom));
                            const barre = el('span', 'part-barre');
                            const rempli = el('span', 'part-rempli');
                            rempli.style.width = Math.round((n / total) * 100) + '%';
                            barre.append(rempli);
                            li.append(barre);
                            const nb = el('span', 'part-nb');
                            nb.append(el('strong', '', `${n}/${total}`), document.createTextNode(` · ${Math.round((n / total) * 100)} %`));
                            li.append(nb);
                            ul.append(li);
                        });
                        contenu.append(ul, el('p', 'participation-note', `Calcul sur les ${total} scrutins où le groupe SEC a pris part. Un vote par procuration compte comme une participation.`));
                        blocPart.append(contenu);
                        blocPart.hidden = false;
                    }
                }

                // Une seule séance ouverte à la fois
                blocs.forEach(bloc => {
                    bloc.addEventListener('toggle', () => {
                        if (!bloc.open) return;
                        blocs.forEach(autre => { if (autre !== bloc && autre.open) autre.open = false; });
                    });
                });

                // Message si le filtre ne laisse aucun scrutin
                const vide = el('p', 'votes-vide');
                vide.hidden = true;
                liste.append(vide);

                // Filtres Tout / Textes / Amendements / Motions
                const filtres = document.getElementById('votes-filtres');
                function appliquerFiltre(type) {
                    let seancesVisibles = 0;
                    blocs.forEach(bloc => {
                        let visibles = 0;
                        bloc.querySelectorAll('.vote-card').forEach(c => {
                            const ok = type === 'tout' || c.dataset.type === type;
                            c.hidden = !ok;
                            if (ok) visibles++;
                        });
                        bloc.hidden = visibles === 0;
                        if (visibles) seancesVisibles++;
                        majBilan(bloc);
                    });
                    // Ferme tout, puis ouvre la première séance qui correspond au filtre
                    blocs.forEach(b => { b.open = false; });
                    if (type !== 'tout') {
                        const premiere = blocs.find(b => !b.hidden);
                        if (premiere) {
                            premiere.open = true;
                            premiere.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                        }
                    }
                    vide.hidden = seancesVisibles > 0;
                    vide.textContent = seancesVisibles > 0 ? '' : 'Aucun scrutin pour ce filtre.';
                }
                if (filtres) {
                    filtres.hidden = false;
                    filtres.querySelectorAll('button[data-filtre]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            filtres.querySelectorAll('button[data-filtre]').forEach(b => {
                                const actif = b === btn;
                                b.classList.toggle('actif', actif);
                                b.setAttribute('aria-pressed', String(actif));
                            });
                            appliquerFiltre(btn.dataset.filtre);
                        });
                    });
                    appliquerFiltre('tout');
                }

                // Lien direct vers une séance : /votes/#seance-2026-12-13
                if (location.hash) {
                    let cible = null;
                    try { cible = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
                    if (cible && cible.classList.contains('vote-seance-bloc')) {
                        cible.open = true;
                        setTimeout(() => cible.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
                    }
                }
            }
        })
        .catch(() => {
            const apercu = document.getElementById('votes-apercu');
            if (apercu) message(apercu, 'Les votes n’ont pas pu être chargés.');
            const liste = document.getElementById('votes-liste');
            if (liste) message(liste, 'Les votes n’ont pas pu être chargés.');
        });
})();

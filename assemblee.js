// ===== L’ASSEMBLÉE EN CHIFFRES : tableau de bord des députés =====
// S’appuie sur stats-assemblee.js (window.FSEAssemblee) et sur /votes.json + /chambre.json.
(function () {
    'use strict';
    const A = window.FSEAssemblee;
    const app = document.getElementById('assemblee-app');
    if (!app || !A) return;

    function el(tag, cls, txt) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined && txt !== null) n.textContent = txt;
        return n;
    }
    function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }

    // Nombre de députés affichés au départ dans l'onglet Députés (le reste s'affiche avec le bouton ou la recherche).
    const LIMITE_DEPUTES = 12;
    const etat = { modele: null, recherche: '', groupe: '', tri: 'assemblee', onglet: 'deputes', tout: false };

    // ----- Modale de fiche -----
    let modale = null, modaleBoite = null, modaleContenu = null, boutonFermer = null, focusAvant = null;

    function creerModale() {
        modale = el('div', 'ass-modale');
        modale.hidden = true;
        modale.setAttribute('role', 'dialog');
        modale.setAttribute('aria-modal', 'true');
        modale.setAttribute('aria-labelledby', 'ass-modale-titre');
        const fond = el('div', 'ass-modale-fond');
        modaleBoite = el('div', 'ass-modale-boite');
        boutonFermer = el('button', 'ass-modale-fermer', '×');
        boutonFermer.type = 'button';
        boutonFermer.setAttribute('aria-label', 'Fermer la fiche');
        modaleContenu = el('div', 'ass-modale-contenu');
        modaleBoite.append(boutonFermer, modaleContenu);
        modale.append(fond, modaleBoite);
        document.body.appendChild(modale);
        fond.addEventListener('click', fermerFiche);
        boutonFermer.addEventListener('click', fermerFiche);
        modale.addEventListener('keydown', ev => {
            if (ev.key === 'Escape') { ev.preventDefault(); fermerFiche(); return; }
            if (ev.key !== 'Tab') return;
            const f = modaleBoite.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
            if (!f.length) return;
            const premier = f[0], dernier = f[f.length - 1];
            if (ev.shiftKey && document.activeElement === premier) { ev.preventDefault(); dernier.focus(); }
            else if (!ev.shiftKey && document.activeElement === dernier) { ev.preventDefault(); premier.focus(); }
        });
    }

    function majHash(slug) {
        try {
            if (slug) history.replaceState(null, '', '#depute-' + slug);
            else if (location.hash.indexOf('#depute-') === 0) history.replaceState(null, '', location.pathname + location.search);
        } catch (e) { /* fichier local : on ignore */ }
    }

    function ouvrirFiche(slug, majUrl) {
        if (!etat.modele) return;
        const d = etat.modele.deputeParSlug.get(slug);
        if (!d) return;
        if (!modale) creerModale();
        if (modale.hidden) focusAvant = document.activeElement;
        vider(modaleContenu);
        modaleContenu.appendChild(contenuFiche(d, etat.modele));
        modale.hidden = false;
        document.body.classList.add('ass-modale-ouverte');
        if (majUrl !== false) majHash(slug);
        boutonFermer.focus();
    }

    function fermerFiche() {
        if (!modale || modale.hidden) return;
        modale.hidden = true;
        document.body.classList.remove('ass-modale-ouverte');
        majHash(null);
        const cible = focusAvant && document.body.contains(focusAvant) ? focusAvant : null;
        focusAvant = null;
        if (cible && typeof cible.focus === 'function') cible.focus();
    }

    function pastilleVote(vote) {
        return el('span', 'ass-vote-pilule vote-' + vote, A.LIBELLE_VOTE[vote] || vote);
    }

    function contenuFiche(d, m) {
        const frag = document.createDocumentFragment();
        const tete = el('div', 'dp-fiche-tete');
        const avatar = el('span', 'dp-fiche-avatar', d.initiales);
        avatar.style.setProperty('--g', d.couleur);
        const infos = el('div', 'dp-fiche-infos');
        const titre = el('h3', 'dp-fiche-nom', d.nom);
        titre.id = 'ass-modale-titre';
        const ligneBadges = el('div', 'dp-fiche-badges');
        const badgeGroupe = el('span', 'ass-badge-groupe');
        badgeGroupe.style.setProperty('--g', d.couleur);
        badgeGroupe.append(el('span', 'ass-badge-point'), el('span', '', d.groupeNom));
        ligneBadges.appendChild(badgeGroupe);
        if (d.president) ligneBadges.appendChild(el('span', 'ass-badge ass-badge-president', 'Président·e du groupe'));
        ligneBadges.appendChild(el('span', 'ass-badge' + (d.actif ? ' ass-badge-ok' : ''), d.actif ? 'En poste' : 'N’est plus en poste'));
        infos.append(titre, ligneBadges);
        tete.append(avatar, infos);
        frag.appendChild(tete);

        const meta = el('p', 'dp-fiche-meta');
        if (d.actif) {
            meta.textContent = 'Mandat en cours' + (d.depuis ? ' depuis le ' + A.dateFr(d.depuis) : '') + ' · ' + m.legislature.nom;
        } else {
            meta.textContent = 'A siégé pendant la ' + m.legislature.nom + (d.periodeFin ? ', jusqu’au ' + A.dateFr(d.periodeFin) : '');
        }
        frag.appendChild(meta);
        if (d.bio) frag.appendChild(el('p', 'dp-fiche-bio', d.bio));

        // Tuiles de chiffres
        const tuiles = el('div', 'ass-tuiles');
        function tuile(val, lib, sub) {
            const t = el('div', 'ass-tuile');
            t.append(el('span', 'ass-tuile-val', val), el('span', 'ass-tuile-lib', lib));
            if (sub) t.appendChild(el('span', 'ass-tuile-sub', sub));
            return t;
        }
        tuiles.appendChild(tuile(d.participation === null ? '—' : d.participation + ' %', 'Participation', d.exprimes + ' vote' + (d.exprimes > 1 ? 's' : '') + ' sur ' + d.scrutinsPeriode + ' scrutin' + (d.scrutinsPeriode > 1 ? 's' : '')));
        tuiles.appendChild(tuile(String(d.nonVotes), 'Scrutins sans vote', 'ni pour, ni contre, ni abstention'));
        if (d.groupe !== 'NI') {
            tuiles.appendChild(tuile(d.loyaute === null ? '—' : d.loyaute + ' %', 'Loyauté au groupe', 'accords avec la majorité du groupe'));
        }
        if (d.groupe !== 'SEC') {
            tuiles.appendChild(tuile(d.accordSec === null ? '—' : d.accordSec + ' %', 'Accord avec le SEC', 'accords avec la majorité du SEC'));
        }
        frag.appendChild(tuiles);

        const resume = el('div', 'ass-votes-resume');
        resume.append(
            el('span', 'ass-vote-chip vote-pour', 'Pour : ' + d.pour),
            el('span', 'ass-vote-chip vote-contre', 'Contre : ' + d.contre),
            el('span', 'ass-vote-chip vote-abstention', 'Abstention : ' + d.abstention)
        );
        frag.appendChild(resume);

        const actions = el('div', 'ass-fiche-actions');
        const creer = el('a', 'compte-btn primaire', 'Créer son affiche');
        creer.href = '/studio/?depute=' + encodeURIComponent(d.slug);
        actions.appendChild(creer);
        if (d.id) {
            const hemi = el('a', 'compte-btn discret', 'Voir sur L’Hémicycle');
            hemi.href = 'https://assemblee.hemicycle.org/deputies/' + encodeURIComponent(d.id);
            hemi.target = '_blank';
            hemi.rel = 'noopener noreferrer';
            actions.appendChild(hemi);
        }
        frag.appendChild(actions);

        if (d.textes.length) {
            frag.appendChild(el('h4', 'ass-sous-titre', 'Textes déposés'));
            const listeT = el('ul', 'ass-textes-liste');
            d.textes.forEach(t => {
                const li = el('li', 'ass-texte-ligne');
                const a = el('a', '', (t.numero ? t.numero + ' — ' : '') + t.titre);
                a.href = t.pdf || '/votes/';
                if (t.pdf) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
                li.append(a, el('span', 'ass-badge ass-statut-' + (t.statut || 'autre'), t.statutLibelle));
                listeT.appendChild(li);
            });
            frag.appendChild(listeT);
        }

        frag.appendChild(el('h4', 'ass-sous-titre', 'Ses votes' + (d.votesDetail.length ? ' (' + d.votesDetail.length + ')' : '')));
        if (!d.votesDetail.length) {
            frag.appendChild(el('p', 'ass-vide', 'Aucun vote enregistré pendant la ' + m.legislature.nom + '.'));
        } else {
            const liste = el('div', 'ass-votes-liste');
            d.votesDetail.forEach(v => {
                const ligne = el('a', 'ass-vote-ligne');
                ligne.href = '/votes/#seance-' + v.scrutin.jour;
                ligne.appendChild(el('span', 'ass-vote-date', A.dateCourte(v.scrutin.jour)));
                ligne.appendChild(pastilleVote(v.vote));
                const corps = el('span', 'ass-vote-corps');
                corps.appendChild(el('span', 'ass-vote-titre', v.scrutin.titre));
                const sous = el('span', 'ass-vote-sous');
                sous.appendChild(el('span', '', v.scrutin.resultat.adopte ? 'Adopté' : 'Rejeté'));
                if (v.avecGroupe === false) sous.appendChild(el('span', 'ass-vote-tag', 'Hors ligne du groupe'));
                else if (v.avecGroupe === true) sous.appendChild(el('span', 'ass-vote-tag ass-vote-tag-ok', 'Comme son groupe'));
                if (v.sigle !== d.groupe) sous.appendChild(el('span', 'ass-vote-tag', 'Siégeait ' + v.sigle));
                corps.appendChild(sous);
                ligne.appendChild(corps);
                liste.appendChild(ligne);
            });
            frag.appendChild(liste);
        }
        return frag;
    }

    // ----- Bandes et blocs -----
    function bandeauKpis(m) {
        const s = m.stats;
        const grille = el('div', 'ass-kpis');
        const items = [
            { v: String(s.nbDeputes), l: 'députés en poste', d: s.nbGroupes + ' groupes + ' + s.nbNonInscrits + ' non-inscrits' },
            { v: String(s.nbScrutins), l: 'scrutins', d: 'depuis le ' + A.dateFr(m.legislature.debut) },
            { v: (s.participationMoyenne === null ? '—' : s.participationMoyenne + ' %'), l: 'participation moyenne', d: 'votes exprimés sur les sièges' },
            { v: String(s.nbTextes), l: 'textes déposés', d: s.nbTextesFse + ' portés par le SEC' }
        ];
        items.forEach(it => {
            const c = el('div', 'ass-kpi');
            c.append(el('span', 'ass-kpi-valeur', it.v), el('span', 'ass-kpi-libelle', it.l), el('span', 'ass-kpi-detail', it.d));
            grille.appendChild(c);
        });
        const wrap = document.createDocumentFragment();
        wrap.appendChild(grille);
        const maj = el('p', 'ass-maj');
        maj.textContent = 'Données publiques de L’Hémicycle · ' + m.legislature.nom + ' · dernière mise à jour : ' + (A.dateFr(s.derniereDate) || '—');
        wrap.appendChild(maj);
        return wrap;
    }

    // Vrai si le texte doit être foncé sur cette couleur de fond (pastilles claires : jaune de LA, gris de NI).
    // Seuil placé entre le gris de NI (0,29) et le rouge de SEC (0,24) : les autres gardent le texte blanc de l'accueil.
    function fondClair(couleur) {
        const h = String(couleur || '').replace('#', '');
        if (!/^[0-9a-f]{6}$/i.test(h)) return false;
        const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
            .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.26;
    }

    function blocHemicycle(m) {
        const bloc = el('section', 'ass-bloc');
        const tete = el('div', 'ass-bloc-tete');
        const textes = el('div');
        textes.append(el('h2', 'ass-bloc-titre', 'L’hémicycle'), el('p', 'ass-bloc-sous', 'Clique sur une part de l’arc ou sur un groupe de la légende pour filtrer la liste des députés.'));
        tete.appendChild(textes);
        bloc.appendChild(tete);

        const NS = 'http://www.w3.org/2000/svg';
        const cadre = A.ARC_CADRE;
        const sieges = m.deputes.filter(d => d.actif);
        // Arc « camembert » de l'accueil (mêmes cotes, couleurs pleines et effets), avec tous les groupes de
        // l'Assemblée, non-inscrits compris.
        const parts = A.arcGroupes(m.groupes.map(g => ({ sigle: g.sigle, sieges: g.sieges })));
        const nbTotal = parts.reduce((n, p) => n + p.nb, 0);
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + cadre.largeur + ' ' + cadre.hauteur);
        svg.setAttribute('class', 'ass-hemi-svg');
        svg.setAttribute('role', 'group');
        svg.setAttribute('aria-label', 'Hémicycle de l’Assemblée : ' + sieges.length + ' sièges répartis en ' + m.stats.nbGroupes + ' groupes et ' + m.stats.nbNonInscrits + ' non-inscrits.');
        svg.style.filter = 'drop-shadow(0px 10px 15px rgba(0,0,0,0.15))';
        parts.forEach(sec => {
            const g = m.groupeParSigle.get(sec.sigle) || { sigle: sec.sigle, nom: sec.sigle, couleur: '#64748B' };
            const libelle = 'Groupe ' + g.sigle + ' — ' + g.nom + ' : ' + sec.nb + (sec.nb > 1 ? ' sièges' : ' siège');
            const groupe = document.createElementNS(NS, 'g');
            groupe.setAttribute('class', 'arc' + (etat.groupe === sec.sigle ? ' selected' : (etat.groupe ? ' dim' : '')));
            groupe.dataset.sigle = sec.sigle;
            groupe.setAttribute('tabindex', '0');
            groupe.setAttribute('role', 'button');
            groupe.setAttribute('aria-pressed', etat.groupe === sec.sigle ? 'true' : 'false');
            groupe.setAttribute('aria-label', libelle);
            const chemin = document.createElementNS(NS, 'path');
            chemin.setAttribute('d', sec.trace);
            chemin.setAttribute('fill', g.couleur);
            chemin.setAttribute('stroke', 'var(--bg-card)');
            chemin.setAttribute('stroke-width', '10');
            chemin.setAttribute('stroke-linejoin', 'round');
            const titre = document.createElementNS(NS, 'title');
            titre.textContent = libelle + '. Clique pour voir ses députés.';
            groupe.append(chemin, titre);
            svg.appendChild(groupe);
        });
        // Nombre de sièges au centre du demi-anneau (comme le sigle du groupe au centre de l'arc de l'accueil).
        const nbTexte = document.createElementNS(NS, 'text');
        nbTexte.setAttribute('x', String(cadre.cx));
        nbTexte.setAttribute('y', String(cadre.cy - 50));
        nbTexte.setAttribute('text-anchor', 'middle');
        nbTexte.setAttribute('class', 'ass-hemi-nb');
        nbTexte.setAttribute('aria-hidden', 'true');
        nbTexte.textContent = String(nbTotal);
        const libTexte = document.createElementNS(NS, 'text');
        libTexte.setAttribute('x', String(cadre.cx));
        libTexte.setAttribute('y', String(cadre.cy - 34));
        libTexte.setAttribute('text-anchor', 'middle');
        libTexte.setAttribute('class', 'ass-hemi-lib');
        libTexte.setAttribute('aria-hidden', 'true');
        libTexte.textContent = nbTotal > 1 ? 'sièges' : 'siège';
        svg.append(nbTexte, libTexte);
        svg.addEventListener('click', ev => {
            const cible = ev.target.closest ? ev.target.closest('.arc') : null;
            if (cible && cible.dataset.sigle) choisirGroupe(cible.dataset.sigle);
        });
        svg.addEventListener('keydown', ev => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            const cible = ev.target.closest ? ev.target.closest('.arc') : null;
            if (cible && cible.dataset.sigle) { ev.preventDefault(); choisirGroupe(cible.dataset.sigle); }
        });
        const hemi = el('div', 'ass-hemi');
        hemi.appendChild(svg);
        bloc.appendChild(hemi);

        // Légende : mêmes pastilles colorées que l'accueil, avec le sigle et le nombre de sièges.
        const legende = el('div', 'hemicycle-legend ass-arc-legende');
        m.groupes.forEach(g => {
            const b = el('div', 'legend-item' + (etat.groupe === g.sigle ? ' selected' : (etat.groupe ? ' dim' : '')), g.sigle + ' ' + g.sieges);
            b.setAttribute('role', 'button');
            b.tabIndex = 0;
            b.dataset.sigle = g.sigle;
            b.style.background = g.couleur;
            b.style.color = fondClair(g.couleur) ? '#0F172A' : '#fff';
            b.setAttribute('aria-pressed', etat.groupe === g.sigle ? 'true' : 'false');
            b.setAttribute('aria-label', 'Groupe ' + g.nom + ' : ' + g.sieges + (g.sieges > 1 ? ' sièges' : ' siège'));
            b.title = 'Voir les députés du groupe ' + g.nom;
            b.addEventListener('click', () => choisirGroupe(g.sigle));
            b.addEventListener('keydown', ev => {
                if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choisirGroupe(g.sigle); }
            });
            legende.appendChild(b);
        });
        bloc.appendChild(legende);
        return bloc;
    }

    // Applique le filtre sur un groupe sans bascule (bouton « Voir les députés du groupe » de l'onglet Groupes).
    function appliquerGroupe(sigle) {
        etat.groupe = sigle;
        etat.tout = false;
        allerOnglet('deputes');
        const select = document.getElementById('ass-filtre-groupe');
        if (select) select.value = sigle;
        rendreDeputes();
    }

    // Filtre la liste des députés sur un groupe (clic sur une part de l'arc ou la légende) ; un second clic
    // sur le même groupe retire le filtre, comme sur l'arc de l'accueil.
    function choisirGroupe(sigle) {
        if (etat.groupe === sigle) {
            etat.groupe = '';
            etat.tout = false;
            const select = document.getElementById('ass-filtre-groupe');
            if (select) select.value = '';
            rendreDeputes();
        } else {
            appliquerGroupe(sigle);
        }
    }

    // Applique un changement de recherche, de groupe ou de tri : la liste revient à quelques députés.
    function majListe(changement) {
        changement();
        etat.tout = false;
        rendreDeputes();
    }

    // Met en évidence le groupe filtré : sa part de l'arc et sa pastille grossissent, les autres pâlissent
    // (comme la sélection de l'arc de l'accueil).
    function majGroupeActif() {
        document.querySelectorAll('.ass-hemi .arc, .ass-arc-legende .legend-item').forEach(n => {
            const actif = !!etat.groupe && n.dataset.sigle === etat.groupe;
            n.classList.toggle('selected', actif);
            n.classList.toggle('dim', !!etat.groupe && !actif);
            n.setAttribute('aria-pressed', actif ? 'true' : 'false');
        });
    }

    function allerOnglet(nom) {
        etat.onglet = nom;
        document.querySelectorAll('.ass-onglet').forEach(b => {
            const actif = b.dataset.onglet === nom;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', actif ? 'true' : 'false');
        });
        ['deputes', 'classements', 'groupes'].forEach(n => {
            const p = document.getElementById('ass-panneau-' + n);
            if (p) p.hidden = n !== nom;
        });
    }

    // ----- Onglets -----
    function blocOnglets(m) {
        const nav = el('div', 'ass-onglets');
        nav.setAttribute('role', 'tablist');
        nav.setAttribute('aria-label', 'Sections de L’Assemblée en chiffres');
        [['deputes', 'Députés'], ['classements', 'Classements'], ['groupes', 'Groupes']].forEach(([id, lib]) => {
            const b = el('button', 'ass-onglet' + (id === etat.onglet ? ' actif' : ''), lib);
            b.type = 'button';
            b.id = 'ass-onglet-' + id;
            b.dataset.onglet = id;
            b.setAttribute('role', 'tab');
            b.setAttribute('aria-controls', 'ass-panneau-' + id);
            b.setAttribute('aria-selected', id === etat.onglet ? 'true' : 'false');
            b.addEventListener('click', () => allerOnglet(id));
            nav.appendChild(b);
        });
        const frag = document.createDocumentFragment();
        frag.appendChild(nav);

        const panneauDep = el('div', 'ass-panneau');
        panneauDep.id = 'ass-panneau-deputes';
        panneauDep.setAttribute('role', 'tabpanel');
        panneauDep.setAttribute('aria-labelledby', 'ass-onglet-deputes');
        panneauDep.hidden = etat.onglet !== 'deputes';
        // Barre d'outils
        const outils = el('div', 'ass-outils');
        const champ = el('input', 'ass-champ');
        champ.type = 'search';
        champ.id = 'ass-recherche';
        champ.placeholder = 'Rechercher un député…';
        champ.setAttribute('aria-label', 'Rechercher un député');
        champ.autocomplete = 'off';
        champ.addEventListener('input', () => majListe(() => { etat.recherche = champ.value; }));
        const selectG = el('select', 'ass-select');
        selectG.id = 'ass-filtre-groupe';
        selectG.setAttribute('aria-label', 'Filtrer par groupe');
        const optTous = el('option', '', 'Tous les groupes');
        optTous.value = '';
        selectG.appendChild(optTous);
        m.groupes.forEach(g => {
            const n = m.deputes.filter(d => d.groupe === g.sigle && d.actif).length;
            const o = el('option', '', g.sigle + ' — ' + g.nom + ' (' + n + ')');
            o.value = g.sigle;
            selectG.appendChild(o);
        });
        selectG.value = etat.groupe;
        selectG.addEventListener('change', () => majListe(() => { etat.groupe = selectG.value; }));
        const selectT = el('select', 'ass-select');
        selectT.id = 'ass-tri';
        selectT.setAttribute('aria-label', 'Trier les députés');
        [['assemblee', 'Ordre de l’Assemblée'], ['participation', 'Participation'], ['accord', 'Accord avec le SEC'], ['nom', 'Nom (A → Z)']].forEach(([v, lib]) => {
            const o = el('option', '', lib);
            o.value = v;
            selectT.appendChild(o);
        });
        selectT.value = etat.tri;
        selectT.addEventListener('change', () => majListe(() => { etat.tri = selectT.value; }));
        outils.append(champ, selectG, selectT);
        panneauDep.appendChild(outils);
        panneauDep.appendChild(el('p', 'ass-compte', ''));
        panneauDep.lastChild.id = 'ass-compte';
        const grille = el('div', 'dp-grille');
        grille.id = 'ass-grille';
        panneauDep.appendChild(grille);
        const zonePlus = el('div', 'ass-plus-zone');
        zonePlus.id = 'ass-plus-zone';
        panneauDep.appendChild(zonePlus);
        frag.appendChild(panneauDep);

        const panneauCl = el('div', 'ass-panneau');
        panneauCl.id = 'ass-panneau-classements';
        panneauCl.setAttribute('role', 'tabpanel');
        panneauCl.setAttribute('aria-labelledby', 'ass-onglet-classements');
        panneauCl.hidden = etat.onglet !== 'classements';
        panneauCl.appendChild(construireClassements(m));
        frag.appendChild(panneauCl);

        const panneauGr = el('div', 'ass-panneau');
        panneauGr.id = 'ass-panneau-groupes';
        panneauGr.setAttribute('role', 'tabpanel');
        panneauGr.setAttribute('aria-labelledby', 'ass-onglet-groupes');
        panneauGr.hidden = etat.onglet !== 'groupes';
        panneauGr.appendChild(construireGroupes(m));
        frag.appendChild(panneauGr);

        return frag;
    }

    // ----- Liste des députés -----
    function rendreDeputes() {
        const m = etat.modele;
        const grille = document.getElementById('ass-grille');
        if (!grille) return;
        const q = A.cleNom(etat.recherche);
        let liste = m.deputes.filter(d => {
            if (etat.groupe && d.groupe !== etat.groupe) return false;
            if (q && !A.cleNom(d.nom).includes(q)) return false;
            return true;
        });
        const tri = etat.tri;
        if (tri === 'participation') {
            liste = liste.slice().sort((a, b) => ((b.participation === null ? -1 : b.participation) - (a.participation === null ? -1 : a.participation)) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
        } else if (tri === 'accord') {
            liste = liste.slice().sort((a, b) => ((b.accordSec === null ? -1 : b.accordSec) - (a.accordSec === null ? -1 : a.accordSec)) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
        } else if (tri === 'nom') {
            liste = liste.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        }
        vider(grille);
        majGroupeActif();
        const total = m.deputes.length;
        const coupe = !etat.tout && liste.length > LIMITE_DEPUTES;
        const visibles = coupe ? liste.slice(0, LIMITE_DEPUTES) : liste;
        const compte = document.getElementById('ass-compte');
        if (compte) {
            if (!liste.length) compte.textContent = 'Aucun député trouvé';
            else if (coupe) compte.textContent = visibles.length + ' députés affichés sur ' + liste.length + (liste.length !== total ? ' trouvés (sur ' + total + ')' : '') + ' — cherche un nom ou affiche toute la liste.';
            else if (q) compte.textContent = liste.length + (liste.length > 1 ? ' députés trouvés' : ' député trouvé') + ' sur ' + total;
            else compte.textContent = liste.length + (liste.length > 1 ? ' députés affichés' : ' député affiché') + (liste.length !== total ? ' sur ' + total : '');
        }
        const zonePlus = document.getElementById('ass-plus-zone');
        if (zonePlus) {
            vider(zonePlus);
            if (liste.length > LIMITE_DEPUTES) {
                const plus = el('button', 'compte-btn discret ass-plus', etat.tout ? 'Afficher moins de députés' : 'Afficher les ' + liste.length + ' députés');
                plus.type = 'button';
                plus.id = 'ass-plus';
                plus.setAttribute('aria-expanded', etat.tout ? 'true' : 'false');
                plus.addEventListener('click', () => {
                    etat.tout = !etat.tout;
                    rendreDeputes();
                    // Le bouton est recréé : on remet le repère du clavier dessus.
                    const nouveau = document.getElementById('ass-plus');
                    if (nouveau) nouveau.focus();
                });
                zonePlus.appendChild(plus);
            }
        }
        if (!liste.length) {
            grille.appendChild(el('p', 'ass-vide', 'Aucun député ne correspond à cette recherche.'));
            return;
        }
        visibles.forEach(d => {
            const carte = el('button', 'dp-carte' + (d.actif ? '' : ' dp-carte-ancien'));
            carte.type = 'button';
            carte.dataset.slug = d.slug;
            carte.setAttribute('aria-label', 'Ouvrir la fiche de ' + d.nom);
            const av = el('span', 'dp-avatar', d.initiales);
            av.style.setProperty('--g', d.couleur);
            const infos = el('span', 'dp-infos');
            const nom = el('span', 'dp-nom', d.nom);
            if (d.president) nom.appendChild(el('span', 'dp-couronne', '★'));
            const grp = el('span', 'dp-groupe');
            grp.style.setProperty('--g', d.couleur);
            grp.append(el('span', 'ass-badge-point'), el('span', '', d.groupe + (d.actif ? '' : ' · ancien')));
            infos.append(nom, grp);
            const minis = el('span', 'dp-minis');
            const mini1 = el('span', 'dp-mini');
            mini1.append(el('span', 'dp-mini-val', d.participation === null ? '—' : d.participation + ' %'), el('span', 'dp-mini-lib', 'Participation'));
            minis.appendChild(mini1);
            if (d.groupe === 'SEC' && d.loyaute !== null) {
                const mini2 = el('span', 'dp-mini');
                mini2.append(el('span', 'dp-mini-val', d.loyaute + ' %'), el('span', 'dp-mini-lib', 'Loyauté'));
                minis.appendChild(mini2);
            } else if (d.groupe !== 'NI' && d.accordSec !== null) {
                const mini2 = el('span', 'dp-mini');
                mini2.append(el('span', 'dp-mini-val', d.accordSec + ' %'), el('span', 'dp-mini-lib', 'Accord SEC'));
                minis.appendChild(mini2);
            } else {
                const mini2 = el('span', 'dp-mini');
                mini2.append(el('span', 'dp-mini-val', String(d.exprimes)), el('span', 'dp-mini-lib', 'Votes'));
                minis.appendChild(mini2);
            }
            infos.appendChild(minis);
            carte.append(av, infos);
            carte.addEventListener('click', () => ouvrirFiche(d.slug));
            grille.appendChild(carte);
        });
    }

    // ----- Classements -----
    function carteClassement(titre, sous, note) {
        const c = el('div', 'ass-classement');
        c.appendChild(el('h3', 'ass-sous-titre', titre));
        if (sous) c.appendChild(el('p', 'ass-classement-sous', sous));
        if (note) c.appendChild(el('p', 'ass-classement-note', note));
        return c;
    }

    function ligneRang(rang, nom, sous, valeur, pct, attrs) {
        const a = el(attrs && attrs.href ? 'a' : 'button', 'ass-rang');
        if (attrs && attrs.href) a.href = attrs.href;
        else { a.type = 'button'; a.addEventListener('click', attrs.onclick); }
        if (attrs && attrs.slug) a.dataset.slug = attrs.slug;
        a.appendChild(el('span', 'ass-rang-num', String(rang)));
        const corps = el('span', 'ass-rang-corps');
        corps.appendChild(el('span', 'ass-rang-nom', nom));
        if (sous) corps.appendChild(el('span', 'ass-rang-sub', sous));
        a.appendChild(corps);
        const val = el('span', 'ass-rang-val', valeur);
        a.appendChild(val);
        if (typeof pct === 'number') {
            const barre = el('span', 'ass-rang-barre');
            const plein = el('span', 'ass-rang-plein');
            plein.style.width = Math.max(0, Math.min(100, pct)) + '%';
            if (attrs && attrs.couleur) plein.style.background = attrs.couleur;
            barre.appendChild(plein);
            a.appendChild(barre);
        }
        return a;
    }

    function construireClassements(m) {
        const frag = document.createDocumentFragment();
        const note = 'Classements calculés sur les ' + m.stats.nbScrutins + ' scrutins de la ' + m.legislature.nom + ' ; il faut au moins ' + m.classements.minVotes + ' votes exprimés pour être classé.';
        frag.appendChild(el('p', 'ass-note', note));
        const grille = el('div', 'ass-classements');

        const cPresence = carteClassement('Les plus assidus', 'Participation aux scrutins');
        m.classements.presence.slice(0, 10).forEach((d, i) => {
            cPresence.appendChild(ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.exprimes + '/' + d.scrutinsPeriode + ' scrutins', d.participation + ' %', d.participation, { onclick: () => ouvrirFiche(d.slug), slug: d.slug }));
        });
        grille.appendChild(cPresence);

        const cLoyaute = carteClassement('Les plus fidèles à leur groupe', 'Accord avec la majorité de leur groupe (hors non-inscrits)');
        m.classements.loyaute.slice(0, 10).forEach((d, i) => {
            cLoyaute.appendChild(ligneRang(i + 1, d.nom, d.groupeNom, d.loyaute + ' %', d.loyaute, { onclick: () => ouvrirFiche(d.slug), slug: d.slug, couleur: d.couleur }));
        });
        grille.appendChild(cLoyaute);

        const cSec = carteClassement('Les plus proches du SEC', 'Accord avec la majorité du groupe SEC (hors députés SEC)');
        m.classements.accordSec.slice(0, 10).forEach((d, i) => {
            cSec.appendChild(ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.exprimes + ' votes', d.accordSec + ' %', d.accordSec, { onclick: () => ouvrirFiche(d.slug), slug: d.slug, couleur: d.couleur }));
        });
        grille.appendChild(cSec);

        const cCohesion = carteClassement('Les groupes les plus unis', 'Cohésion : part du groupe qui vote comme la majorité de son groupe');
        m.classements.cohesion.forEach((g, i) => {
            cCohesion.appendChild(ligneRang(i + 1, g.sigle + ' — ' + g.nom, g.sieges + ' sièges · participation ' + (g.participation === null ? '—' : g.participation + ' %'), g.cohesion + ' %', g.cohesion, {
                couleur: g.couleur,
                onclick: () => { etat.groupe = g.sigle; etat.tout = false; allerOnglet('deputes'); const s = document.getElementById('ass-filtre-groupe'); if (s) s.value = g.sigle; rendreDeputes(); }
            }));
        });
        grille.appendChild(cCohesion);

        const cSerres = carteClassement('Les scrutins les plus serrés', 'Écart entre les pour et les contre');
        m.classements.scrutinsSerres.slice(0, 6).forEach((s, i) => {
            const marge = Math.abs(s.resultat.pour - s.resultat.contre);
            const a = ligneRang(i + 1, s.titre, A.dateCourte(s.jour) + ' · Pour ' + s.resultat.pour + ' · Contre ' + s.resultat.contre + ' · Abst. ' + s.resultat.abstentions, (s.resultat.adopte ? 'Adopté' : 'Rejeté') + ' (marge ' + marge + ')', null, { href: '/votes/#seance-' + s.jour });
            a.classList.add(s.resultat.adopte ? 'ass-rang-adopte' : 'ass-rang-rejete');
            cSerres.appendChild(a);
        });
        grille.appendChild(cSerres);

        frag.appendChild(grille);
        return frag;
    }

    // ----- Groupes -----
    function construireGroupes(m) {
        const frag = document.createDocumentFragment();
        frag.appendChild(el('p', 'ass-note', 'Chaque groupe est présidé par un député et présente ses propres textes. La cohésion n’est pas calculée pour les non-inscrits.'));
        const grille = el('div', 'ass-groupes');
        m.groupes.forEach(g => {
            const c = el('article', 'ass-groupe');
            c.style.setProperty('--g', g.couleur);
            const tete = el('div', 'ass-groupe-tete');
            const teteTxt = el('div', 'ass-groupe-tete-txt');
            teteTxt.append(el('span', 'ass-groupe-sigle-ligne', g.sigle), el('h3', 'ass-groupe-nom', g.nom));
            tete.append(el('span', 'ass-groupe-dot'), teteTxt);
            c.appendChild(tete);
            if (g.description) c.appendChild(el('p', 'ass-groupe-desc', g.description));
            const stats = el('div', 'ass-groupe-stats');
            function st(v, l) {
                const d = el('div', 'ass-groupe-stat');
                d.append(el('span', 'ass-groupe-stat-val', v), el('span', 'ass-groupe-stat-lib', l));
                return d;
            }
            stats.appendChild(st(String(g.sieges), g.sieges > 1 ? 'sièges' : 'siège'));
            stats.appendChild(st(g.president || '—', 'Président·e'));
            if (g.sigle !== 'NI') stats.appendChild(st(g.cohesion === null ? '—' : g.cohesion + ' %', 'Cohésion'));
            stats.appendChild(st(g.participation === null ? '—' : g.participation + ' %', 'Participation'));
            c.appendChild(stats);
            const btn = el('button', 'compte-btn discret', 'Voir les ' + m.deputes.filter(d => d.groupe === g.sigle && d.actif).length + ' députés du groupe');
            btn.type = 'button';
            btn.addEventListener('click', () => {
                appliquerGroupe(g.sigle);
                const cible = document.getElementById('ass-panneau-deputes');
                if (cible && cible.scrollIntoView) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
            c.appendChild(btn);
            grille.appendChild(c);
        });
        frag.appendChild(grille);

        frag.appendChild(el('h3', 'ass-sous-titre ass-titre-textes', 'Les textes déposés à l’Assemblée'));
        const liste = el('div', 'ass-textes');
        m.textes.forEach(t => {
            const li = el('article', 'ass-texte');
            li.style.setProperty('--g', t.couleurGroupe || '#64748B');
            const tete = el('div', 'ass-texte-tete');
            tete.appendChild(el('span', 'ass-texte-num', t.numero || 'Texte'));
            tete.appendChild(el('span', 'ass-badge ass-badge-groupe', t.typeLibelle));
            tete.appendChild(el('span', 'ass-badge ass-statut-' + (t.statut || 'autre'), t.statutLibelle));
            li.appendChild(tete);
            li.appendChild(el('h4', 'ass-texte-titre', t.titre));
            if (t.resume) li.appendChild(el('p', 'ass-texte-resume', t.resume));
            const pied = el('p', 'ass-texte-pied');
            const grp = el('span', 'ass-badge-groupe');
            grp.style.setProperty('--g', t.couleurGroupe || '#64748B');
            grp.append(el('span', 'ass-badge-point'), el('span', '', (t.auteurGroupe || '—')));
            pied.appendChild(grp);
            pied.appendChild(el('span', '', t.auteur ? 'Par ' + t.auteur : ''));
            if (t.depose) pied.appendChild(el('span', '', 'Déposé le ' + A.dateCourte(t.depose)));
            if (t.pdf) {
                const a = el('a', 'ass-texte-lien', 'Lire le texte (PDF)');
                a.href = t.pdf; a.target = '_blank'; a.rel = 'noopener noreferrer';
                pied.appendChild(a);
            }
            li.appendChild(pied);
            liste.appendChild(li);
        });
        frag.appendChild(liste);
        return frag;
    }

    // ----- Assemblage -----
    function construire() {
        const m = etat.modele;
        vider(app);
        app.appendChild(bandeauKpis(m));
        app.appendChild(blocHemicycle(m));
        app.appendChild(blocOnglets(m));
        const methode = el('section', 'ass-bloc ass-methode');
        methode.appendChild(el('h2', 'ass-bloc-titre', 'Comment lire ces chiffres'));
        const ul = el('ul');
        [
            'Les données viennent des fichiers publics de L’Hémicycle (votes.json pour les scrutins, chambre.json pour les groupes, les députés et les textes). Elles sont mises à jour automatiquement chaque jour.',
            'La participation compte les votes exprimés (pour, contre, abstention) sur les scrutins de la législature. Un député qui n’a pas de bulletin n’a pas voté : ce n’est pas forcément une absence officielle.',
            'La loyauté compare chaque vote à la position majoritaire du groupe au moment du scrutin. L’accord avec le SEC compare chaque vote à la position majoritaire du SEC. Les égalités ne sont pas comptées.',
            'Un groupe est cohérent quand ses membres votent comme la majorité du groupe. Les non-inscrits n’ont pas de ligne de groupe : leur cohésion n’est pas calculée.',
            'Les textes affichés sont ceux déposés à l’Assemblée. Les votes sont ceux enregistrés depuis le début de la ' + m.legislature.nom + ' (le ' + A.dateFr(m.legislature.debut) + ').'
        ].forEach(t => ul.appendChild(el('li', '', t)));
        methode.appendChild(ul);
        app.appendChild(methode);

        rendreDeputes();
        const hash = location.hash || '';
        if (hash.indexOf('#depute-') === 0) {
            const slug = decodeURIComponent(hash.slice(8));
            if (m.deputeParSlug.has(slug)) ouvrirFiche(slug, false);
        } else if (hash === '#classements' || hash === '#groupes') {
            allerOnglet(hash.slice(1));
            const panneau = document.getElementById('ass-panneau-' + hash.slice(1));
            if (panneau && panneau.scrollIntoView) panneau.scrollIntoView({ block: 'start' });
        }
    }

    function erreurChargement() {
        vider(app);
        app.appendChild(el('p', 'ass-vide', 'Impossible de charger les données de l’Assemblée pour le moment. Vérifie ta connexion puis réessaie.'));
        const b = el('button', 'compte-btn primaire', 'Réessayer');
        b.type = 'button';
        b.addEventListener('click', () => { vider(app); app.appendChild(el('p', 'votes-vide', 'Chargement des votes et des députés…')); demarrer(); });
        app.appendChild(b);
    }

    function demarrer() {
        if (!window.FSEAssemblee) { erreurChargement(); return; }
        A.charger().then(({ modele }) => {
            etat.modele = modele;
            construire();
        }).catch(erreurChargement);
    }

    window.addEventListener('hashchange', () => {
        const h = location.hash || '';
        if (h.indexOf('#depute-') === 0 && etat.modele) {
            const slug = decodeURIComponent(h.slice(8));
            if (etat.modele.deputeParSlug.has(slug)) ouvrirFiche(slug, false);
        } else if ((h === '#classements' || h === '#groupes') && etat.modele) {
            if (modale && !modale.hidden) fermerFiche();
            allerOnglet(h.slice(1));
        } else if (h === '' && modale && !modale.hidden) {
            fermerFiche();
        }
    });

    demarrer();
})();

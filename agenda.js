// ===== AGENDA : données et affichage (aperçu sur l'accueil + page Agenda) =====
// Pour ajouter un événement : copier un bloc { ... } ci-dessous, le coller au bon endroit, puis changer les valeurs.
// date : AAAA-MM-JJ · lieu, lien (un seul) ou liens (plusieurs) sont facultatifs.
// Un href qui commence par http ouvre une nouvelle fenêtre (target="_blank").
// Le statut « à venir » ou « passé » est calculé tout seul à partir de la date.
(function () {
    const EVENEMENTS = [
        {
            date: '2026-12-27',
            titre: 'Séance plénière : proposition de loi N°2026-46',
            lieu: 'L’Hémicycle (Discord)',
            description: 'Notre texte sur l’impôt plancher sur le patrimoine des foyers les plus fortunés est inscrit à l’ordre du jour.',
            liens: [
                { texte: 'Voir la séance sur L’Hémicycle', href: 'https://assemblee.hemicycle.org/seances/2026-12-27' },
                { texte: 'Lire le texte', href: '#textes' }
            ]
        },
        {
            date: '2027-01-03',
            titre: 'Élections directoriales du parti',
            description: 'Les membres de la FSE élisent leur direction.'
        },
        {
            date: '2027-01-31',
            titre: 'Élections législatives',
            description: 'Prochaines élections législatives de L’Hémicycle : renouvellement de l’Assemblée.'
        },
        {
            date: '2026-12-05',
            titre: 'Dépôt de la proposition de loi N°2026-46',
            lieu: 'Bureau de l’Assemblée',
            description: 'Texte déposé par Farès et cosigné par cinq députés du groupe SEC : un impôt plancher de 2 % pour les patrimoines de plus de 100 millions d’euros.'
        }
    ];

    // Sur la page Agenda (/agenda/), les liens vers les sections de l'accueil doivent pointer vers la racine
    const surAccueil = !!document.getElementById('manifeste');
    const lienAccueil = href => (href.startsWith('#') && !surAccueil) ? '/' + href : href;

    const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

    // Date locale à minuit pour comparer deux jours sans l'heure
    function jour(iso) {
        const [a, m, j] = iso.split('-').map(Number);
        return new Date(a, m - 1, j);
    }

    function aujourdHui() {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    }

    function joursRestants(iso) {
        return Math.round((jour(iso) - aujourdHui()) / 86400000);
    }

    function etiquette(iso) {
        const j = joursRestants(iso);
        if (j < 0) return 'Passé';
        if (j === 0) return 'Aujourd’hui';
        if (j === 1) return 'Demain';
        return 'Dans ' + j + ' jours';
    }

    function el(tag, cls, txt) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt) e.textContent = txt;
        return e;
    }

    function creerCarte(evt) {
        const passe = joursRestants(evt.date) < 0;
        const d = jour(evt.date);
        const carte = el('article', 'evt-card' + (passe ? ' passe' : ''));

        const date = el('div', 'evt-date');
        date.append(el('strong', '', String(d.getDate())), el('span', '', MOIS[d.getMonth()] + ' ' + d.getFullYear()));
        carte.append(date);

        const corps = el('div', 'evt-body');
        corps.append(el('span', 'evt-quand', etiquette(evt.date)));
        corps.append(el('h3', '', evt.titre));
        if (evt.description) corps.append(el('p', '', evt.description));
        if (evt.lieu) corps.append(el('div', 'evt-lieu', '📍 ' + evt.lieu));
        const liens = evt.liens || (evt.lien ? [evt.lien] : []);
        if (liens.length > 0) {
            const p = el('p', 'evt-lien');
            liens.forEach(l => {
                const externe = /^https?:/i.test(l.href);
                const a = el('a', '', l.texte + (externe ? ' ↗' : ' →'));
                a.href = externe ? l.href : lienAccueil(l.href);
                if (externe) {
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                }
                p.append(a);
            });
            corps.append(p);
        }
        carte.append(corps);
        return carte;
    }

    const tries = [...EVENEMENTS].sort((a, b) => a.date.localeCompare(b.date));
    const aVenir = tries.filter(e => joursRestants(e.date) >= 0);
    const passes = tries.filter(e => joursRestants(e.date) < 0).reverse();

    // Aperçu sur la page d'accueil : les 2 prochains rendez-vous
    const apercu = document.getElementById('agenda-apercu');
    if (apercu) {
        if (aVenir.length === 0) {
            apercu.append(el('p', 'agenda-vide', 'Aucune date prévue pour le moment.'));
        } else {
            aVenir.slice(0, 2).forEach(evt => apercu.append(creerCarte(evt)));
        }
    }

    // ===== BANDEAU « SÉANCE EN DIRECT » =====
    // Affiché seulement si une séance est ouverte à l'Assemblée (données de direct.json,
    // mises à jour par scripts/maj-hemicycle.mjs). Sinon, l'agenda reste normal.
    const bandeau = document.getElementById('direct-bandeau');
    if (bandeau) {
        fetch('/direct.json')
            .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
            .then(donnees => {
                const seances = (Array.isArray(donnees.seances) ? donnees.seances : [])
                    .filter(s => s && s.titre && /^https:\/\//.test(s.url || ''));
                if (!seances.length) return;
                bandeau.textContent = '';
                seances.forEach(s => {
                    const ligne = el('div', 'direct-ligne');
                    const texte = el('div', 'direct-texte');
                    const badge = el('span', 'direct-badge');
                    const point = el('span', 'direct-point');
                    point.setAttribute('aria-hidden', 'true');
                    badge.append(point, document.createTextNode('En direct'));
                    texte.append(badge, el('strong', 'direct-titre', s.titre));
                    texte.append(el('span', 'direct-aide', 'La séance est ouverte : suivez les débats et les votes.'));
                    const lien = el('a', 'direct-lien', 'Suivre la séance');
                    lien.href = s.url;
                    lien.target = '_blank';
                    lien.rel = 'noopener noreferrer';
                    lien.append(el('span', 'sr-only', ' (nouvelle fenêtre)'));
                    ligne.append(texte, lien);
                    bandeau.append(ligne);
                });
                bandeau.hidden = false;
            })
            .catch(() => { /* pas de bandeau : l'agenda reste normal */ });
    }

    // Page Agenda : tous les événements, à venir puis passés
    const liste = document.getElementById('agenda-liste');
    if (liste) {
        if (aVenir.length === 0) {
            liste.append(el('p', 'agenda-vide', 'Aucune date prévue pour le moment.'));
        } else {
            aVenir.forEach(evt => liste.append(creerCarte(evt)));
        }
        if (passes.length > 0) {
            const bloc = el('div', 'agenda-groupe');
            bloc.append(el('h2', 'agenda-groupe-titre', 'Événements passés'));
            passes.forEach(evt => bloc.append(creerCarte(evt)));
            liste.append(bloc);
        }
    }
})();

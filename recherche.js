// ===== RECHERCHE GÉNÉRALE DU SITE =====
// Loupe dans la barre de navigation (et dans le menu sur mobile) : cherche dans les pages du site,
// les annonces, les textes et la FAQ, l'agenda, les membres, les votes et les sondages.
// Tout est chargé une première fois à l'ouverture, puis la recherche filtre instantanément.
// Script autonome : il fonctionne même si le reste des scripts de comptes n'est pas chargé.
(function () {
    if (window.__fseRecherche) return;
    window.__fseRecherche = true;

    const fc = window.FSEComptes || null;
    const DUREE_CACHE = 60000;
    const MAX_PAR_GROUPE = 5;

    // ----- Pages et sections fixes du site -----
    const SECTIONS = [
        { titre: 'Accueil', texte: 'Présentation de la Fédération Socialiste et Écologiste, actualités et raccourcis.', url: '/', mots: 'accueil fse federation socialiste ecologiste home' },
        { titre: 'Les outils FSE', texte: 'Les quatre outils du site au même endroit : L’Assemblée en chiffres, Le Studio FSE, Pose ta question et Mon QG.', url: '/outils/', mots: 'outils boite a outils raccourcis assemblee chiffres studio affiche pose ta question demande qg' },
        { titre: 'Le Parti', texte: 'Qui sommes-nous, nos idées, notre projet.', url: '/#parti', mots: 'parti presentation projet valeurs histoire' },
        { titre: 'Le Bureau', texte: 'Les membres du bureau de la FSE.', url: '/#bureau', mots: 'bureau direction responsables membres' },
        { titre: 'Assemblée et groupe SEC', texte: 'L’Assemblée et le groupe Socialistes, Écologistes et Communalistes à L’Hémicycle.', url: '/#assemblee', mots: 'assemblee groupe sec hemicycle deputes parlement' },
        { titre: 'Textes', texte: 'Les textes et documents de la FSE.', url: '/#textes', mots: 'textes documents programmes' },
        { titre: 'Votes', texte: 'Les scrutins publics de L’Hémicycle, séance par séance.', url: '/votes/', mots: 'votes scrutins hemicycle seances' },
        { titre: 'L’Assemblée en chiffres', texte: 'Tableau de bord des députés de la IIIe législature : participation, cohésion des groupes, votes les plus serrés, fiches et textes.', url: '/assemblee/', mots: 'assemblee chiffres statistiques classements cohesion participation deputes fiches hemicycle' },
        { titre: 'Le Studio FSE', texte: 'Générateur d’affiches aux couleurs de la FSE : résultat d’un vote, carte de député, une de journal, citation ou message, en PNG prêt à partager.', url: '/studio/', mots: 'studio affiche image poster png partager citation message vote depute journal une presse' },
        { titre: 'Pose ta question', texte: 'Pose une question sur les votes, les députés, les groupes ou les textes : la réponse est calculée à partir des données publiques.', url: '/demande/', mots: 'pose ta question demande question reponse assistant votes deputes groupes textes' },
        { titre: 'Mon QG', texte: 'Tableau de bord personnel : sondages sans réponse, événements à venir, notifications, badges et bilan de député.', url: '/qg/', mots: 'qg tableau de bord personnel sondages agenda notifications badges bilan depute' },
        { titre: 'Agenda', texte: 'Les prochaines dates et événements de la FSE et du groupe SEC.', url: '/agenda/', mots: 'agenda evenements dates calendrier rendez-vous' },
        { titre: 'Sondages', texte: 'Les sondages internes : votes ouverts, sondages où tu as voté, ceux que tu as créés et leurs résultats.', url: '/sondages/', mots: 'sondages votes internes consultation resultats' },
        { titre: 'Wrapped 2026', texte: 'Le récap de l’année 2026 à L’Hémicycle en 15 scènes : adhérents, élections, législatures, groupes, votes, textes et Congrès FSE.', url: '/wrapped/', mots: "wrapped recapitulatif recap annuel annee 2026 bilan retour sur retrospective hemicycle congres la les du pour l'annee l’annee ton mon" },
        { titre: 'Manifeste', texte: 'Le manifeste de la FSE.', url: '/#manifeste', mots: 'manifeste programme idees' },
        { titre: 'FAQ', texte: 'Les questions fréquentes sur la FSE et le site.', url: '/#faq', mots: 'faq questions frequentes aide reponses' },
        { titre: 'Nos membres', texte: 'Les membres officiels de la FSE et du groupe SEC.', url: '/#membres', mots: 'membres officiels annuaire trombinoscope' },
        { titre: 'Annuaire des membres', texte: 'Toutes les personnes qui ont un compte sur le site, avec leur profil public.', url: '/membre/', mots: 'annuaire membres comptes profils membres inscrits' },
        { titre: 'Presse', texte: 'Espace presse et contacts médias de la FSE.', url: '/#presse', mots: 'presse medias journal communiques contact' },
        { titre: 'Mon compte', texte: 'Profil, sécurité, notifications, notifications sur le téléphone, demandes de rôle, boîte à idées et modération.', url: '/compte/', mots: 'compte profil securite mot de passe notifications demandes idees moderation role' },
        { titre: 'Discord', texte: 'Rejoindre le serveur Discord de la FSE.', url: 'https://discord.gg/Z5XBs6MRvn', mots: 'discord serveur rejoindre communaute' },
        { titre: 'Politique de confidentialité', texte: 'Données publiques et privées, accès, hébergement en Union européenne, suppression du compte.', url: '/confidentialite/', mots: 'confidentialite donnees privees rgpd vie privee' },
        { titre: 'Mentions légales', texte: 'Éditeur du site, hébergement et informations légales.', url: '/mentions-legales/', mots: 'mentions legales editeur hebergement' }
    ];

    // ----- Outils -----
    function normaliser(texte) {
        return String(texte || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function texteBrut(texte) {
        return String(texte || '').replace(/<[^>]*>/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
    }

    function extrait(texte, mots, max) {
        const propre = texteBrut(texte);
        if (propre.length <= max) return propre;
        const bas = normaliser(propre);
        let pos = -1;
        mots.forEach(m => { const p = bas.indexOf(m); if (p >= 0 && (pos < 0 || p < pos)) pos = p; });
        if (pos < 0) return propre.slice(0, max - 1).trimEnd() + '…';
        let debut = Math.max(0, pos - 40);
        if (debut > 0) { const espace = propre.indexOf(' ', debut); if (espace >= 0 && espace < pos) debut = espace + 1; }
        let fin = Math.min(propre.length, debut + max);
        if (fin < propre.length) { const espace = propre.lastIndexOf(' ', fin); if (espace > pos) fin = espace; }
        return (debut > 0 ? '… ' : '') + propre.slice(debut, fin).trim() + (fin < propre.length ? ' …' : '');
    }

    // Adresse de la section de l'accueil qui contient un texte court (d'après le début de sa clé).
    function ancreTexte(cle) {
        const k = String(cle || '');
        if (/^hero($|_)/.test(k)) return '/';
        if (/^(cta_|bouton_|accueil_)/.test(k)) return '/';
        if (/^annonces?_/.test(k)) return '/#annonces';
        if (/^sondages?_/.test(k)) return '/#sondages';
        if (/^(presentation|about_|stat_|groupe_sec|parti)/.test(k)) return '/#parti';
        if (/^bureau_/.test(k)) return '/#bureau';
        if (/^assemblee_/.test(k)) return '/#assemblee';
        if (/^(textes?_)/.test(k)) return '/#textes';
        if (/^votes?_/.test(k)) return '/#votes';
        if (/^agenda_/.test(k)) return '/#agenda';
        if (/^manifeste_/.test(k)) return '/#manifeste';
        if (/^faq_/.test(k)) return '/#faq';
        if (/^membres?_/.test(k)) return '/#membres';
        if (/^presse_/.test(k)) return '/#presse';
        if (/^(footer|pied)/.test(k)) return '/#faq';
        return '/';
    }

    // ----- Chargement de l'index (une fois, puis rafraîchi après une minute) -----
    let index = null;
    let chargement = null;
    let chargeLe = 0;

    async function construireIndex() {
        const elements = SECTIONS.map(s => ({ groupe: 'Pages du site', titre: s.titre, texte: s.texte, url: s.url, mots: s.mots || '' }));
        if (!fc) return elements;
        const taches = [];

        if (typeof fc.chargerAnnonces === 'function') {
            taches.push(Promise.resolve().then(() => fc.chargerAnnonces()).then(liste => {
                if (!Array.isArray(liste)) return;
                liste.filter(a => a && !a.brouillon).forEach(a => {
                    elements.push({
                        groupe: 'Annonces', titre: a.titre || 'Annonce', texte: a.texte || '',
                        url: '/#annonce-' + encodeURIComponent(a.id), mots: (a.titre || '') + ' annonce'
                    });
                });
            }).catch(() => {}));
        }

        if (typeof fc.chargerContenus === 'function') {
            taches.push(Promise.resolve().then(() => fc.chargerContenus()).then(liste => {
                if (!Array.isArray(liste)) return;
                liste.forEach(c => {
                    if (!c || !c.texte || !texteBrut(c.texte)) return;
                    if (c.type === 'faq') {
                        elements.push({ groupe: 'FAQ', titre: c.titre || 'Question fréquente', texte: c.texte, url: '/#faq-' + encodeURIComponent(c.id), mots: '' });
                    } else {
                        elements.push({ groupe: 'Textes et FAQ', titre: c.titre || 'Texte de l’accueil', texte: c.texte, url: ancreTexte(c.cle), mots: String(c.cle || '').replace(/_/g, ' ') });
                    }
                });
            }).catch(() => {}));
        }

        if (typeof fc.chargerEvenements === 'function') {
            taches.push(Promise.resolve().then(() => fc.chargerEvenements()).then(liste => {
                if (!Array.isArray(liste)) return;
                liste.forEach(e => {
                    if (!e || !e.titre) return;
                    let date = '';
                    try { date = new Date(e.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (err) {}
                    const texte = [date, e.lieu, e.description].filter(Boolean).join(' · ');
                    elements.push({ groupe: 'Agenda', titre: e.titre, texte, url: '/agenda/', mots: date + ' ' + (e.lieu || '') + ' evenement agenda' });
                });
            }).catch(() => {}));
        }

        if (typeof fc.chargerMembres === 'function') {
            taches.push(Promise.resolve().then(() => fc.chargerMembres()).then(liste => {
                if (!Array.isArray(liste)) return;
                liste.forEach(m => {
                    if (!m || !m.id || !m.nom) return;
                    const texte = [m.role && m.role !== 'visiteur' ? fc.LIBELLE_ROLE && fc.LIBELLE_ROLE[m.role] : '', titreFiche(m), m.bio].filter(Boolean).join(' · ');
                    const url = typeof fc.adresseProfil === 'function' ? fc.adresseProfil(m.id) : '/membre/';
                    elements.push({ groupe: 'Membres', titre: m.nom, texte, url, mots: 'membre annuaire profil ' + (m.nom || '') });
                });
            }).catch(() => {}));
        }

        // Scrutins publics de L'Hémicycle (fichier votes.json).
        taches.push(fetch('/votes.json').then(r => r.ok ? r.json() : null).then(donnees => {
            const scrutins = donnees && Array.isArray(donnees.scrutins) ? donnees.scrutins : [];
            scrutins.forEach(s => {
                if (!s || !s.titre) return;
                const texte = [s.seance, s.date, s.type].filter(Boolean).join(' · ');
                // Lien direct vers la séance du scrutin (« /votes/#seance-AAAA-MM-JJ »), sinon la page des votes.
                const jour = String(s.date || '').slice(0, 10);
                const url = /^\d{4}-\d{2}-\d{2}$/.test(jour) ? '/votes/#seance-' + jour : '/votes/';
                elements.push({ groupe: 'Votes', titre: s.titre, texte, url, mots: 'vote scrutin hemicycle ' + (s.seance || '') });
            });
        }).catch(() => {}));

        // Sondages internes : seulement pour un compte connecté (la base refuse la lecture aux visiteurs sans session).
        if (typeof fc.chargerSondages === 'function' && typeof fc.sb === 'function') {
            taches.push(Promise.resolve().then(async () => {
                const c = fc.sb();
                if (!c) return;
                let session = null;
                try { session = (await c.auth.getSession()).data.session || null; } catch (e) { session = null; }
                if (!session) return;
                const liste = await fc.chargerSondages();
                if (!Array.isArray(liste)) return;
                liste.forEach(s => {
                    if (!s || !s.question) return;
                    const options = (s.options || []).map(o => o.texte).join(', ');
                    const etat = s.clos ? 'Sondage clôturé' : 'Sondage ouvert';
                    elements.push({ groupe: 'Sondages', titre: s.question, texte: [etat, options].filter(Boolean).join(' · '), url: '/sondages/', mots: 'sondage ' + etat });
                });
            }).catch(() => {}));
        }

        await Promise.all(taches);
        return elements;
    }

    function titreFiche(m) {
        if (!m) return '';
        if (typeof m.fiche === 'string') return m.fiche;
        if (m.fiche && typeof m.fiche === 'object') return m.fiche.titre || m.fiche.nom || '';
        return '';
    }

    function chargerIndex() {
        if (index && Date.now() - chargeLe < DUREE_CACHE) return Promise.resolve(index);
        if (!chargement) {
            chargement = construireIndex()
                .then(liste => { index = liste; chargeLe = Date.now(); chargement = null; return index; })
                .catch(() => { index = SECTIONS.map(s => ({ groupe: 'Pages du site', titre: s.titre, texte: s.texte, url: s.url, mots: s.mots || '' })); chargeLe = Date.now(); chargement = null; return index; });
        }
        return chargement;
    }

    // ----- Recherche -----
    function chercher(requete) {
        const brut = normaliser(requete).trim();
        if (brut.length < 2 || !index) return [];
        const mots = brut.split(/\s+/).filter(Boolean);
        const parGroupe = new Map();
        index.forEach(e => {
            const titre = normaliser(e.titre);
            const texte = normaliser(e.texte + ' ' + (e.mots || ''));
            const dansTitre = mots.every(m => titre.includes(m));
            const dansTout = dansTitre || mots.every(m => titre.includes(m) || texte.includes(m));
            if (!dansTout) return;
            const score = (dansTitre ? 4 : 0) + (mots.some(m => titre.startsWith(m)) ? 2 : 0) + (normaliser(e.groupe) === 'pages du site' ? 1 : 0);
            if (!parGroupe.has(e.groupe)) parGroupe.set(e.groupe, []);
            parGroupe.get(e.groupe).push({ e, score });
        });
        const ordre = ['Pages du site', 'Annonces', 'Sondages', 'Textes et FAQ', 'FAQ', 'Agenda', 'Membres', 'Votes'];
        const groupes = [];
        ordre.forEach(g => {
            const liste = parGroupe.get(g);
            if (!liste || !liste.length) return;
            liste.sort((a, b) => b.score - a.score);
            groupes.push({ groupe: g, items: liste.slice(0, MAX_PAR_GROUPE), total: liste.length });
        });
        return groupes;
    }

    // ----- Interface : bouton dans la navigation + boîte de dialogue -----
    let dialogue = null, champ = null, zoneResultats = null, zoneEtat = null, minuteur = null;

    function construireDialogue() {
        dialogue = document.createElement('dialog');
        dialogue.id = 'recherche-dialogue';
        dialogue.className = 'recherche-dialogue';
        dialogue.setAttribute('aria-label', 'Rechercher sur le site');

        const tete = document.createElement('div');
        tete.className = 'recherche-tete';
        const loupe = document.createElement('span');
        loupe.className = 'recherche-loupe';
        loupe.setAttribute('aria-hidden', 'true');
        loupe.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
        champ = document.createElement('input');
        champ.type = 'search';
        champ.id = 'recherche-champ';
        champ.className = 'recherche-champ';
        champ.placeholder = 'Rechercher une annonce, un texte, la FAQ, un membre, un vote…';
        champ.setAttribute('aria-label', 'Rechercher sur le site');
        champ.autocomplete = 'off';
        champ.maxLength = 80;
        champ.setAttribute('aria-controls', 'recherche-resultats');
        const fermer = document.createElement('button');
        fermer.type = 'button';
        fermer.className = 'recherche-fermer';
        fermer.setAttribute('aria-label', 'Fermer la recherche');
        fermer.textContent = '✕';
        fermer.addEventListener('click', () => dialogue.close());
        tete.append(loupe, champ, fermer);

        zoneEtat = document.createElement('p');
        zoneEtat.className = 'recherche-etat';
        zoneEtat.id = 'recherche-etat';
        zoneEtat.setAttribute('role', 'status');

        zoneResultats = document.createElement('div');
        zoneResultats.className = 'recherche-resultats';
        zoneResultats.id = 'recherche-resultats';

        dialogue.append(tete, zoneEtat, zoneResultats);
        document.body.append(dialogue);

        champ.addEventListener('input', () => {
            window.clearTimeout(minuteur);
            minuteur = window.setTimeout(afficherResultats, 120);
        });
        champ.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const premier = zoneResultats.querySelector('a.recherche-lien');
                if (premier) premier.click();
            }
        });
        // Clic sur le fond sombre (hors de la boîte) : fermer.
        dialogue.addEventListener('click', e => {
            if (e.target === dialogue) dialogue.close();
        });
        // Un lien choisi ferme la boîte (la navigation continue normalement).
        zoneResultats.addEventListener('click', e => {
            const lien = e.target && e.target.closest ? e.target.closest('a.recherche-lien') : null;
            if (lien) dialogue.close();
        });
        dialogue.addEventListener('close', () => {
            // Si le lien visait la même page avec une ancre, on force le défilement vers la cible.
            const hash = location.hash;
            if (hash && hash.length > 1) {
                const cible = document.getElementById(decodeURIComponent(hash.slice(1)));
                if (cible && typeof cible.scrollIntoView === 'function') {
                    window.setTimeout(() => cible.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }
            }
        });
    }

    function afficherResultats() {
        if (!zoneResultats || !champ) return;
        const requete = champ.value.trim();
        zoneResultats.textContent = '';
        if (requete.length < 2) {
            zoneEtat.textContent = index ? 'Tape au moins 2 lettres pour chercher.' : 'Chargement des contenus du site…';
            return;
        }
        if (!index) {
            zoneEtat.textContent = 'Chargement des contenus du site…';
            return;
        }
        const mots = normaliser(requete).split(/\s+/).filter(Boolean);
        const groupes = chercher(requete);
        if (!groupes.length) {
            zoneEtat.textContent = 'Aucun résultat pour « ' + requete + ' ».';
            return;
        }
        zoneEtat.textContent = '';
        groupes.forEach(g => {
            const bloc = document.createElement('section');
            bloc.className = 'recherche-groupe';
            const titre = document.createElement('h3');
            titre.className = 'recherche-groupe-titre';
            titre.textContent = g.groupe + (g.total > g.items.length ? ' (les ' + g.items.length + ' premiers sur ' + g.total + ')' : '');
            const ul = document.createElement('ul');
            ul.className = 'recherche-liste';
            g.items.forEach(item => {
                const li = document.createElement('li');
                const a = document.createElement('a');
                a.className = 'recherche-lien';
                a.href = item.e.url;
                if (/^https:\/\//.test(item.e.url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
                const fort = document.createElement('strong');
                fort.className = 'recherche-item-titre';
                fort.textContent = item.e.titre;
                a.append(fort);
                const ex = extrait(item.e.texte, mots, 130);
                if (ex) {
                    const span = document.createElement('span');
                    span.className = 'recherche-item-texte';
                    span.textContent = ex;
                    a.append(span);
                }
                li.append(a);
                ul.append(li);
            });
            bloc.append(titre, ul);
            zoneResultats.append(bloc);
        });
    }

    function ouvrir() {
        if (!dialogue) construireDialogue();
        const navLinks = document.getElementById('navLinks');
        const menuToggle = document.getElementById('menuToggle');
        if (navLinks && navLinks.classList.contains('active')) {
            navLinks.classList.remove('active');
            if (menuToggle) { menuToggle.classList.remove('active'); menuToggle.setAttribute('aria-expanded', 'false'); }
        }
        if (typeof dialogue.showModal === 'function') {
            if (!dialogue.open) dialogue.showModal();
        } else {
            dialogue.setAttribute('open', '');
        }
        const etaitCharge = !!index;
        zoneEtat.textContent = etaitCharge ? 'Tape au moins 2 lettres pour chercher.' : 'Chargement des contenus du site…';
        if (champ.value.trim().length >= 2) afficherResultats();
        window.setTimeout(() => { try { champ.focus(); champ.select(); } catch (e) {} }, 30);
        chargerIndex().then(() => {
            if (!dialogue.open) return;
            if (champ.value.trim().length < 2) zoneEtat.textContent = 'Tape au moins 2 lettres pour chercher.';
            else afficherResultats();
        });
    }

    function brancherBouton() {
        const actions = document.querySelector('.nav-right-actions');
        if (actions && !document.getElementById('recherche-btn-nav')) {
            const bouton = document.createElement('button');
            bouton.type = 'button';
            bouton.id = 'recherche-btn-nav';
            bouton.className = 'recherche-btn-nav';
            bouton.setAttribute('aria-label', 'Rechercher sur le site');
            bouton.title = 'Rechercher';
            bouton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
            bouton.addEventListener('click', ouvrir);
            actions.prepend(bouton);
        }
        const navLinks = document.getElementById('navLinks');
        if (navLinks && !document.getElementById('recherche-lien-mobile')) {
            const bouton = document.createElement('button');
            bouton.type = 'button';
            bouton.id = 'recherche-lien-mobile';
            bouton.className = 'mobile-only recherche-lien-mobile';
            bouton.textContent = '🔍 Rechercher sur le site';
            bouton.addEventListener('click', ouvrir);
            const options = navLinks.querySelector('.mobile-menu-options');
            const apres = navLinks.querySelector('a[href^="https://discord.gg"]');
            if (options) navLinks.insertBefore(bouton, options);
            else if (apres) navLinks.insertBefore(bouton, apres);
            else navLinks.append(bouton);
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancherBouton);
    else brancherBouton();
})();

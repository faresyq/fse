// ===== AGENDA : données et affichage (aperçu sur l'accueil + page Agenda) =====
// Les dates sont stockées sur Supabase (table « evenements », voir comptes-commun.js).
// Si le service n'est pas configuré ou ne répond pas, l'agenda de secours ci-dessous est affiché.
// Sur la page /agenda/, les membres du bureau, le président du groupe SEC, le modérateur
// et les comptes avec la permission « agenda » peuvent ajouter une date (bouton +),
// la modifier (crayon) et la supprimer (corbeille).
// date : AAAA-MM-JJ · lieu, description et liens sont facultatifs.
// Un href qui commence par http ouvre une nouvelle fenêtre (target="_blank").
// Le statut « à venir » ou « passé » est calculé tout seul à partir de la date.
(function () {
    const EVENEMENTS_DEPART = [
        {
            date: '2026-12-27',
            titre: 'Séance plénière : proposition de loi N°2026-46',
            lieu: 'L’Hémicycle (Discord)',
            description: 'Notre texte sur l’impôt plancher sur le patrimoine des foyers les plus fortunés a été rejeté : 10 voix pour, 15 contre et 1 abstention.',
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
    // Liens acceptés : adresse http(s), chemin du site (/page) ou ancre (#section).
    const LIEN_VALIDE = /^(https?:\/\/[^\s]+|\/[^\s]*|#[^\s]+)$/i;
    const ICONES = {
        crayon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        corbeille: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>'
    };

    // État de la page : dates affichées, droit d'édition (compte connecté autorisé)
    // et présence (RSVP) : { compteurs, miennes, connecte, moiId } ou null si indisponible.
    const ETAT = { evenements: [], peutEditer: false, presences: null };
    let minuteurMessage = null;

    // Date locale à minuit pour comparer deux jours sans l'heure
    function jour(iso) {
        const [a, m, j] = iso.split('-').map(Number);
        return new Date(a, m - 1, j);
    }

    function dateValide(iso) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
        const [a, m, j] = iso.split('-').map(Number);
        const d = new Date(a, m - 1, j);
        return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j;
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

    // Icône SVG (constante du script) pour les boutons modifier / supprimer.
    function icone(nom) {
        const modele = document.createElement('span');
        modele.innerHTML = ICONES[nom] || '';
        return modele.firstElementChild || modele;
    }

    function creerCarte(evt, actions) {
        const passe = joursRestants(evt.date) < 0;
        const d = jour(evt.date);
        const carte = el('article', 'evt-card' + (passe ? ' passe' : ''));

        const date = el('div', 'evt-date');
        date.append(el('strong', '', String(d.getDate())), el('span', '', MOIS[d.getMonth()] + ' ' + d.getFullYear()));
        carte.append(date);

        const corps = el('div', 'evt-body');
        const tete = el('div', 'evt-tete');
        tete.append(el('span', 'evt-quand', etiquette(evt.date)));
        if (actions) tete.append(actions);
        corps.append(tete);
        corps.append(el('h3', '', evt.titre));
        if (evt.description) corps.append(el('p', '', evt.description));
        if (evt.lieu) corps.append(el('div', 'evt-lieu', '📍 ' + evt.lieu));
        const liens = (Array.isArray(evt.liens) ? evt.liens : (evt.lien ? [evt.lien] : []))
            .filter(l => l && typeof l.href === 'string' && LIEN_VALIDE.test(l.href));
        if (liens.length > 0) {
            const p = el('p', 'evt-lien');
            liens.forEach(l => {
                const externe = /^https?:/i.test(l.href);
                const a = el('a', '', (l.texte || l.href) + (externe ? ' ↗' : ' →'));
                a.href = externe ? l.href : lienAccueil(l.href);
                if (externe) {
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.append(el('span', 'sr-only', ' (nouvelle fenêtre)'));
                }
                p.append(a);
            });
            corps.append(p);
        }
        const presence = zonePresence(evt, passe);
        if (presence) corps.append(presence);
        carte.append(corps);
        return carte;
    }

    // ===== PRÉSENCE (RSVP) : « Je participe », « Peut-être », « Absent » =====
    // Les compteurs sont publics ; chaque compte connecté donne sa réponse (ou la retire en recliquant).
    const OPTIONS_PRESENCE = [
        { cle: 'participe', libelle: 'Je participe', court: 'Participe' },
        { cle: 'peut_etre', libelle: 'Peut-être', court: 'Peut-être' },
        { cle: 'absent', libelle: 'Absent', court: 'Absent' }
    ];

    function zonePresence(evt, passe) {
        const p = ETAT.presences;
        if (!p || !evt.id) return null;
        const tous = p.compteurs[evt.id] || { participe: 0, peut_etre: 0, absent: 0 };
        const maReponse = p.miennes[evt.id] || null;
        const nbTotal = (tous.participe || 0) + (tous.peut_etre || 0) + (tous.absent || 0);
        // Événement passé sans réponse ni compteur : on n'affiche rien.
        if (passe && nbTotal === 0 && !maReponse) return null;
        const zone = el('div', 'evt-presence');
        if (!passe && p.connecte) {
            const boutons = el('div', 'evt-presence-boutons');
            OPTIONS_PRESENCE.forEach(opt => {
                const actif = maReponse === opt.cle;
                const b = el('button', 'evt-presence-btn evt-presence-' + opt.cle + (actif ? ' active' : ''), opt.libelle);
                b.type = 'button';
                b.setAttribute('aria-pressed', String(actif));
                b.title = actif ? 'Retirer ma réponse' : 'Indiquer ma présence : ' + opt.libelle;
                b.addEventListener('click', () => repondrePresence(evt, opt.cle, actif));
                boutons.append(b);
            });
            zone.append(boutons);
        }
        const compteurs = el('p', 'evt-presence-compteurs');
        OPTIONS_PRESENCE.forEach((opt, i) => {
            const n = tous[opt.cle] || 0;
            if (i > 0) compteurs.append(document.createTextNode(' · '));
            compteurs.append(el('span', 'evt-presence-compteur evt-presence-compteur-' + opt.cle, opt.court + ' : ' + n));
        });
        zone.append(compteurs);
        if (!p.connecte && !passe) {
            const note = el('p', 'evt-presence-note');
            note.append(document.createTextNode('Connecte-toi pour indiquer ta présence. '));
            const a = el('a', '', 'Mon compte');
            a.href = '/compte/';
            note.append(a);
            zone.append(note);
        }
        return zone;
    }

    async function repondrePresence(evt, cle, actif) {
        const p = ETAT.presences;
        const fc = window.FSEComptes;
        if (!p || !p.connecte || !p.moiId || !fc) return;
        const c = fc.sb();
        if (!c) return message('Enregistrement impossible. Réessaie dans un instant.', true);
        let erreur = null;
        if (actif) {
            // Recliquer sur sa réponse la retire.
            erreur = (await c.from('evenements_presence').delete().eq('evenement_id', evt.id).eq('user_id', p.moiId)).error;
        } else {
            erreur = (await c.from('evenements_presence').upsert(
                { evenement_id: evt.id, user_id: p.moiId, reponse: cle, maj_le: new Date().toISOString() },
                { onConflict: 'evenement_id,user_id' }
            )).error;
        }
        if (erreur) return message('Enregistrement impossible. Réessaie dans un instant.', true);
        try {
            const relues = await fc.chargerPresences();
            if (relues) ETAT.presences = relues;
        } catch (e) {}
        afficher();
        message(actif
            ? 'Réponse retirée.'
            : (cle === 'participe' ? 'Présence confirmée.' : (cle === 'peut_etre' ? 'Réponse « Peut-être » enregistrée.' : 'Réponse « Absent » enregistrée.')));
    }

    // ===== DROITS : boutons crayon (modifier) et corbeille (supprimer) sur les cartes =====
    function boutonAction(nom, etiquetteAction, action) {
        const b = el('button', 'evt-action evt-action-' + nom);
        b.type = 'button';
        b.setAttribute('aria-label', etiquetteAction);
        b.title = etiquetteAction;
        b.append(icone(nom));
        b.addEventListener('click', action);
        return b;
    }

    function actionsCarte(evt) {
        const actions = el('div', 'evt-actions');
        actions.append(
            boutonAction('crayon', 'Modifier cette date', () => ouvrirFormulaire(evt)),
            boutonAction('corbeille', 'Supprimer cette date', () => supprimerEvenement(evt))
        );
        return actions;
    }

    // ===== DONNÉES STRUCTURÉES (moteurs de recherche) =====
    // Le bloc JSON-LD de la page (id « agenda-jsonld ») reprend les dates à venir chargées
    // (base de données ou agenda de secours) : il suit les ajouts, modifications et suppressions.
    function majDonneesStructurees(aVenir) {
        const script = document.getElementById('agenda-jsonld');
        if (!script) return;
        const liste = aVenir.map(evt => {
            const evenement = {
                '@context': 'https://schema.org',
                '@type': 'Event',
                name: evt.titre,
                startDate: evt.date,
                eventStatus: 'https://schema.org/EventScheduled',
                eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
                organizer: { '@type': 'Organization', name: 'Fédération Socialiste et Écologiste', url: 'https://fse.my.to/' }
            };
            if (evt.description) evenement.description = evt.description;
            const liens = Array.isArray(evt.liens) ? evt.liens : [];
            const lienExterne = liens.find(l => l && typeof l.href === 'string' && /^https?:\/\//i.test(l.href));
            if (lienExterne) {
                evenement.location = { '@type': 'VirtualLocation', url: lienExterne.href };
                evenement.url = lienExterne.href;
            } else if (evt.lieu) {
                evenement.location = { '@type': 'Place', name: evt.lieu };
            }
            return evenement;
        });
        script.textContent = JSON.stringify(liste, null, 2);
    }

    // ===== AFFICHAGE =====
    function afficher() {
        const tries = [...ETAT.evenements].sort((a, b) => String(a.date).localeCompare(String(b.date)));
        const aVenir = tries.filter(e => joursRestants(e.date) >= 0);
        const passes = tries.filter(e => joursRestants(e.date) < 0).reverse();
        const actions = evt => (ETAT.peutEditer ? actionsCarte(evt) : null);
        majDonneesStructurees(aVenir);

        // Aperçu sur la page d'accueil : les 2 prochains rendez-vous (lecture seule)
        const apercu = document.getElementById('agenda-apercu');
        if (apercu) {
            apercu.textContent = '';
            if (aVenir.length === 0) {
                apercu.append(el('p', 'agenda-vide', 'Aucune date prévue pour le moment.'));
            } else {
                aVenir.slice(0, 2).forEach(evt => apercu.append(creerCarte(evt)));
            }
        }

        // Page Agenda : tous les événements, à venir puis passés
        const liste = document.getElementById('agenda-liste');
        if (liste) {
            liste.textContent = '';
            if (aVenir.length === 0) {
                liste.append(el('p', 'agenda-vide', 'Aucune date prévue pour le moment.'));
            } else {
                aVenir.forEach(evt => liste.append(creerCarte(evt, actions(evt))));
            }
            if (passes.length > 0) {
                const bloc = el('div', 'agenda-groupe');
                bloc.append(el('h2', 'agenda-groupe-titre', 'Événements passés'));
                passes.forEach(evt => bloc.append(creerCarte(evt, actions(evt))));
                liste.append(bloc);
            }
        }

        // Bouton « Ajouter une date » : seulement pour les comptes autorisés.
        const outils = document.getElementById('agenda-outils');
        if (outils) outils.hidden = !ETAT.peutEditer;
    }

    function message(texte, estErreur) {
        const zone = document.getElementById('agenda-message');
        if (!zone) return;
        clearTimeout(minuteurMessage);
        zone.textContent = texte;
        zone.classList.toggle('est-erreur', !!estErreur);
        zone.hidden = false;
        if (!estErreur) minuteurMessage = setTimeout(() => { zone.hidden = true; }, 5000);
    }

    function messageErreur(erreur, defaut) {
        const code = (erreur && erreur.code) || '';
        const texte = (erreur && erreur.message) || '';
        if (code === '42501' || /row-level security|permission denied/i.test(texte)) {
            return 'Action réservée aux membres du bureau, au président du groupe SEC, au modérateur et aux comptes avec la permission « agenda ».';
        }
        return defaut;
    }

    // ===== ENREGISTREMENT (Supabase) =====
    async function recharger() {
        const fc = window.FSEComptes;
        if (!fc || typeof fc.chargerEvenements !== 'function') return;
        const lues = await fc.chargerEvenements();
        if (lues !== null) {
            ETAT.evenements = lues;
            afficher();
        }
    }

    async function supprimerEvenement(evt) {
        if (!ETAT.peutEditer) return;
        if (!window.confirm('Supprimer la date « ' + evt.titre + ' » ?')) return;
        const c = window.FSEComptes && window.FSEComptes.sb();
        if (!c) return message('Suppression impossible.', true);
        const { data, error } = await c.from('evenements').delete().eq('id', evt.id).select('id');
        if (error) return message(messageErreur(error, 'Suppression impossible. Réessaie dans un instant.'), true);
        if (!Array.isArray(data) || data.length === 0) {
            return message('Suppression impossible : cette date n’existe plus ou ton compte n’a pas les droits nécessaires.', true);
        }
        await recharger();
        message('Date supprimée.');
    }

    // ===== FORMULAIRE (fenêtre « Ajouter une date » / « Modifier la date ») =====
    function ajouterLigneLien(lien) {
        const zone = document.getElementById('evt-liens');
        if (!zone) return;
        const ligne = el('div', 'evt-lien-ligne');

        const texteLien = el('input', 'evt-lien-texte');
        texteLien.type = 'text';
        texteLien.maxLength = 80;
        texteLien.placeholder = 'Texte du lien (facultatif)';
        texteLien.setAttribute('aria-label', 'Texte du lien');
        texteLien.value = (lien && lien.texte) || '';

        const urlLien = el('input', 'evt-lien-url');
        urlLien.type = 'text';
        urlLien.maxLength = 500;
        urlLien.placeholder = 'https://… ou /page ou #ancre';
        urlLien.setAttribute('aria-label', 'Adresse du lien');
        urlLien.value = (lien && lien.href) || '';

        const retirer = el('button', 'evt-lien-retirer', '×');
        retirer.type = 'button';
        retirer.title = 'Retirer ce lien';
        retirer.setAttribute('aria-label', 'Retirer ce lien');
        retirer.addEventListener('click', () => {
            ligne.remove();
            if (!zone.querySelector('.evt-lien-ligne')) ajouterLigneLien();
        });

        ligne.append(texteLien, urlLien, retirer);
        zone.append(ligne);
    }

    function masquerErreurFormulaire() {
        const zone = document.getElementById('evt-erreur');
        if (zone) {
            zone.hidden = true;
            zone.textContent = '';
        }
    }

    function erreurFormulaire(texte) {
        const zone = document.getElementById('evt-erreur');
        if (!zone) return;
        zone.textContent = texte;
        zone.hidden = false;
        zone.scrollIntoView({ block: 'nearest' });
    }

    function lireFormulaire() {
        const valeur = id => {
            const champ = document.getElementById(id);
            return champ ? champ.value : '';
        };
        const titre = valeur('evt-titre').replace(/\s+/g, ' ').trim();
        const date = valeur('evt-date').trim();
        const lieu = valeur('evt-lieu').replace(/\s+/g, ' ').trim();
        const description = valeur('evt-description').replace(/\r\n/g, '\n').trim();
        if (titre.length < 3 || titre.length > 120) return { erreur: 'Le titre doit faire entre 3 et 120 caractères.' };
        if (!dateValide(date)) return { erreur: 'Choisis une date.' };
        if (lieu.length > 120) return { erreur: 'Le lieu ne doit pas dépasser 120 caractères.' };
        if (description.length > 600) return { erreur: 'La description ne doit pas dépasser 600 caractères.' };

        const liens = [];
        let erreurLien = '';
        document.querySelectorAll('#evt-liens .evt-lien-ligne').forEach(ligne => {
            const texteLien = ligne.querySelector('.evt-lien-texte').value.replace(/\s+/g, ' ').trim();
            const href = ligne.querySelector('.evt-lien-url').value.trim();
            if (!texteLien && !href) return;
            if (!href) { erreurLien = erreurLien || 'Renseigne l’adresse du lien.'; return; }
            if (!LIEN_VALIDE.test(href)) { erreurLien = erreurLien || 'Un lien doit commencer par https://, http://, / ou #.'; return; }
            if (texteLien.length > 80) { erreurLien = erreurLien || 'Le texte d’un lien ne doit pas dépasser 80 caractères.'; return; }
            liens.push({ texte: texteLien, href });
        });
        if (erreurLien) return { erreur: erreurLien };
        if (liens.length > 8) return { erreur: '8 liens au maximum par date.' };
        return { valeurs: { titre, date, lieu: lieu || null, description, liens } };
    }

    // evt = null pour une nouvelle date, sinon la date à modifier.
    function ouvrirFormulaire(evt) {
        const dialogue = document.getElementById('evt-dialog');
        if (!dialogue || !ETAT.peutEditer) return;
        const edition = !!evt;
        document.getElementById('evt-dialog-titre').textContent = edition ? 'Modifier la date' : 'Ajouter une date';
        document.getElementById('evt-titre').value = edition ? evt.titre : '';
        document.getElementById('evt-date').value = edition ? evt.date : '';
        document.getElementById('evt-lieu').value = edition && evt.lieu ? evt.lieu : '';
        document.getElementById('evt-description').value = edition && evt.description ? evt.description : '';
        masquerErreurFormulaire();

        const zoneLiens = document.getElementById('evt-liens');
        zoneLiens.textContent = '';
        const liens = edition && Array.isArray(evt.liens) ? evt.liens : [];
        if (liens.length === 0) ajouterLigneLien();
        else liens.forEach(l => ajouterLigneLien(l));

        dialogue.dataset.id = edition ? evt.id : '';
        dialogue.showModal();
        dialogue.scrollTop = 0;
        document.getElementById('evt-titre').focus();
    }

    function brancherFormulaire() {
        const dialogue = document.getElementById('evt-dialog');
        const formulaire = document.getElementById('evt-form');
        if (!dialogue || !formulaire) return;

        document.getElementById('agenda-ajouter').addEventListener('click', () => ouvrirFormulaire(null));
        document.getElementById('evt-annuler').addEventListener('click', () => dialogue.close());
        document.getElementById('evt-ajouter-lien').addEventListener('click', () => ajouterLigneLien());
        // Clic sur le fond sombre autour de la fenêtre : fermer.
        dialogue.addEventListener('click', e => { if (e.target === dialogue) dialogue.close(); });

        formulaire.addEventListener('submit', async e => {
            e.preventDefault();
            if (!ETAT.peutEditer) return;
            masquerErreurFormulaire();
            const lu = lireFormulaire();
            if (lu.erreur) return erreurFormulaire(lu.erreur);
            const c = window.FSEComptes && window.FSEComptes.sb();
            if (!c) return erreurFormulaire('Le service de l’agenda n’est pas disponible pour le moment.');

            const bouton = document.getElementById('evt-enregistrer');
            const texteBouton = bouton.textContent;
            const id = dialogue.dataset.id || '';
            bouton.disabled = true;
            bouton.textContent = 'Enregistrement…';

            let erreur = null;
            let droits = false;
            if (id) {
                const { data, error } = await c.from('evenements')
                    .update({ ...lu.valeurs, maj_le: new Date().toISOString() })
                    .eq('id', id).select('id');
                erreur = error;
                if (!error && (!Array.isArray(data) || data.length === 0)) droits = true;
            } else {
                const { error } = await c.from('evenements').insert(lu.valeurs);
                erreur = error;
            }
            bouton.disabled = false;
            bouton.textContent = texteBouton;

            if (erreur) return erreurFormulaire(messageErreur(erreur, 'Enregistrement impossible. Réessaie dans un instant.'));
            if (droits) return erreurFormulaire('Enregistrement impossible : cette date n’existe plus ou ton compte n’a pas les droits nécessaires.');
            dialogue.close();
            await recharger();
            message(id ? 'Date modifiée.' : 'Date ajoutée.');
        });
    }

    // ===== BANDEAU « SÉANCE EN DIRECT » =====
    // Affiché seulement si une séance est ouverte à l'Assemblée (données de direct.json,
    // mises à jour par scripts/maj-hemicycle.mjs). Sinon, les bandeaux restent cachés et l'agenda est normal.
    // Le bandeau du haut de l'accueil et celui de l'agenda sont remplis ensemble, puis vérifiés toutes les 2 minutes.
    const DELAI_DIRECT = 120000;
    async function chargerDirect() {
        const bandeaux = Array.from(document.querySelectorAll('.direct-bandeau'));
        if (!bandeaux.length) return;
        let seances = [];
        try {
            const rep = await fetch('/direct.json', { cache: 'no-store' });
            if (rep.ok) {
                const donnees = await rep.json();
                seances = (Array.isArray(donnees.seances) ? donnees.seances : [])
                    .filter(s => s && s.titre && /^https:\/\//.test(s.url || ''));
            }
        } catch (e) { seances = []; }
        bandeaux.forEach(bandeau => {
            bandeau.textContent = '';
            if (!seances.length) { bandeau.hidden = true; return; }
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
        });
    }
    chargerDirect();
    window.setInterval(() => { if (!document.hidden) chargerDirect(); }, DELAI_DIRECT);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) chargerDirect(); });

    // ===== DÉMARRAGE : lire les dates sur Supabase, puis les droits du compte connecté =====
    async function demarrer() {
        const fc = window.FSEComptes;
        let lues = null;
        // Hors ligne : inutile d'attendre Supabase, l'agenda de secours s'affiche tout de suite.
        if (fc && typeof fc.chargerEvenements === 'function' && navigator.onLine !== false) {
            try {
                lues = await fc.chargerEvenements();
            } catch (e) {
                lues = null;
            }
        }
        if (lues === null) {
            // Service indisponible : agendas de secours, en lecture seule.
            ETAT.evenements = EVENEMENTS_DEPART;
            ETAT.peutEditer = false;
            ETAT.presences = null;
            // Le réseau revient : on recharge les vraies dates quand elles sont disponibles.
            if (navigator.onLine === false) {
                window.addEventListener('online', () => { demarrer(); }, { once: true });
            }
        } else {
            ETAT.evenements = lues;
            try {
                const [r, pres] = await Promise.all([
                    fc.chargerMoi(),
                    typeof fc.chargerPresences === 'function' ? fc.chargerPresences().catch(() => null) : Promise.resolve(null)
                ]);
                ETAT.peutEditer = r.etat === 'connecte' && fc.peutGererAgenda(r.compte);
                ETAT.presences = pres && typeof pres === 'object' ? pres : null;
            } catch (e) {
                ETAT.peutEditer = false;
                ETAT.presences = null;
            }
        }
        afficher();
    }

    brancherFormulaire();
    demarrer();
})();

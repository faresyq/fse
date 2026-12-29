// ===== PAGE /compte/ : connexion, inscription, profil, annonces, modération =====
// Les comptes, rôles et annonces sont sur Supabase (voir comptes-commun.js). Tout le texte venant des comptes est inséré avec textContent.
(function () {
    const app = document.getElementById('compte-app');
    if (!app || !window.FSEComptes) return;

    // Aides partagées avec l'accueil (comptes-commun.js) et droits affichés dans la carte « Mon rôle ».
    const { LIBELLE_ROLE, REACTIONS, el, dateFr, dateHeureFr, adresseProfil, nomAuteur, copierTexte, estUrlAvatar, remplirAvatar, remplirTexteAvecLiens, paragraphesTexte, sb, appelFonction, chargerMoi, chargerAnnonces, PERMISSIONS, estModerateur, aPermission, peutPublierAnnonces, brancherFormulaireAnnonce, chargerNotifications, chargerDemandes, chargerIdees, chargerFiches, chargerMesEvenements, chargerJournalModeration, chargerReponsesAnnonces, zoneReponsesAnnonce, chargerReacteursAnnonce } = window.FSEComptes;
    const GERER_AGENDA = 'Gérer l’agenda : ajouter, modifier et supprimer des dates';
    const SONDAGES = 'Lancer des sondages internes et y voter';
    const DROITS = {
        visiteur: ['Écrire ta bio, modifier ton nom affiché et choisir ta photo de profil', 'Figurer dans « Nos membres »', 'Lire les annonces du groupe, y réagir et y répondre', 'Indiquer ta présence aux événements de l’agenda', 'Supprimer ton compte toi-même'],
        membre: ['Tout ce que peut faire un visiteur', 'Voter aux sondages internes quand un sondage autorise ton rôle'],
        bureau: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES],
        depute: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces'],
        president: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES],
        moderateur: ['Tout ce que peut faire un membre', 'Publier des annonces, archiver ou supprimer n’importe laquelle', 'Épingler une annonce importante', GERER_AGENDA, SONDAGES, 'Gérer les comptes : rôles, permissions, fiches et bios', 'Gérer les membres officiels, la FAQ et les textes de l’accueil', 'Réinitialiser le mot de passe d’un compte', 'Supprimer un compte']
    };
    // Droits affichés en plus quand le modérateur a coché une permission qui n'est pas déjà donnée par le rôle.
    const DROITS_PERMISSION = {
        agenda: GERER_AGENDA,
        sondages: SONDAGES,
        annonces: 'Publier des annonces du groupe, les épingler et archiver les tiennes',
        moderation: 'Gérer les comptes : rôles, permissions, fiches et bios ; membres officiels, FAQ et textes ; archiver et supprimer les annonces'
    };

    // Les rôles du site expliqués dans la carte « Mon rôle » : qui ils concernent et ce qu’ils permettent en plus.
    const ROLES_SITE = [
        { role: 'visiteur', libelle: 'Visiteur', resume: 'Compte de base, ouvert à toute personne inscrite : profil, annonces, agenda.', droits: ['Écrire ta bio, modifier ton nom affiché et choisir ta photo de profil', 'Figurer dans « Nos membres »', 'Lire les annonces du groupe, y réagir et y répondre', 'Indiquer ta présence aux événements de l’agenda', 'Demander un rôle ou une fiche au modérateur', 'Supprimer ton compte toi-même'] },
        { role: 'membre', libelle: 'Membre', resume: 'Membre de la FSE : les droits du visiteur et le vote aux sondages internes.', droits: ['Tout ce que peut faire un visiteur', 'Voter aux sondages internes quand un sondage autorise ton rôle', 'Changer ton vote tant que le sondage est ouvert'] },
        { role: 'depute', libelle: 'Député', resume: 'Député du groupe SEC : les droits du membre et la publication des annonces.', droits: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces'] },
        { role: 'bureau', libelle: 'Bureau', resume: 'Membre du bureau : annonces, agenda et sondages.', droits: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES] },
        { role: 'president', libelle: 'Président du groupe SEC', resume: 'Président du groupe SEC : les mêmes droits que le bureau (annonces, agenda et sondages).', droits: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES] },
        { role: 'moderateur', libelle: 'Modérateur', resume: 'Modérateur du site : tous les droits, dont la gestion des comptes, des textes et des idées.', droits: ['Tout ce que peut faire un membre', 'Publier des annonces, archiver ou supprimer n’importe laquelle', 'Épingler une annonce importante', GERER_AGENDA, SONDAGES, 'Gérer les comptes : rôles, permissions, fiches et bios', 'Gérer les membres officiels, la FAQ et les textes de l’accueil', 'Lire et traiter les demandes de rôle ou de fiche et les idées', 'Réinitialiser le mot de passe d’un compte', 'Supprimer un compte'] }
    ];
    const LIBELLE_STATUT_IDEE = { nouvelle: 'Nouvelle', etudiee: 'À l’étude', acceptee: 'Acceptée', refusee: 'Refusée' };

    // Connexion Discord : fournisseur OIDC personnalisé « custom:discord » configuré dans Supabase
    // (émetteur https://discord.com). Il ne demande à Discord que l'identité et les rôles du serveur
    // de l'Hémicycle (openid, identify, guilds.members.read), jamais l'adresse e-mail
    // (le fournisseur Discord intégré de Supabase ajoute toujours « email »).
    // L'adresse e-mail du compte est saisie par la personne dans « Mon compte » (carte « Adresse e-mail »)
    // après une première connexion Discord.
    const FOURNISSEUR_DISCORD = 'custom:discord';
    // Mémorisés dans l'onglet : retour d'une liaison Discord, jeton Discord déjà synchronisé.
    const CLE_LIAISON = 'fse_discord_liaison';
    const CLE_JETON = 'fse_discord_jeton';

    const ETAT = {
        compte: null, annonces: [], comptesMod: [], comptesModOk: true, fiches: [],
        reponses: {}, reponsesDispo: false,
        notifications: [], notificationsDispo: false,
        demandes: [], demandesDispo: false,
        idees: [], ideesDispo: false,
        notifsNonLuesSeulement: false,
        mesEvenements: null,
        membresOfficiels: [], membresOk: true, contenus: [], contenusOk: true,
        journal: [], journalOk: true,
        derniereConnexion: null,
        onglet: 'profil',
        sousOngletMod: 'demandes',
        demandeFormInit: false
    };

    // Messages affichés après un retour de Discord ou une erreur de synchronisation.
    const MESSAGES = {
        annule: ['Connexion Discord annulée.', 'erreur'],
        erreur: ['La connexion avec Discord a échoué. Réessaie.', 'erreur'],
        discord_erreur: ['La connexion avec Discord a échoué. Réessaie.', 'erreur'],
        jeton_absent: ['La connexion avec Discord a échoué. Réessaie.', 'erreur'],
        jeton_invalide: ['La connexion avec Discord a échoué. Réessaie.', 'erreur'],
        pas_discord: ['Ce compte n’est pas relié à Discord.', 'erreur'],
        deja_lie: ['Ce compte Discord est déjà relié à un compte du site (le tien ou un autre).', 'erreur'],
        compte_lie: ['Ton compte est déjà relié à un autre compte Discord.', 'erreur'],
        fiche_prise: ['Ta fiche « Nos membres » est déjà reliée à un autre compte du site. Demande au modérateur de la détacher, puis reconnecte-toi avec Discord.', 'erreur'],
        liaison_desactivee: ['La liaison de compte Discord n’est pas activée sur le site. Préviens le modérateur du site.', 'erreur'],
        ok: ['Connexion Discord réussie. Ton rôle et ta fiche sont à jour.', 'succes'],
        lie: ['Ton compte Discord est relié. Ton rôle et ta fiche sont à jour.', 'succes'],
        supprime: ['Ton compte a été supprimé. À bientôt !', 'succes']
    };
    const $ = (id) => document.getElementById(id);

    let minuteurProfil = null;
    let minuteurAnnonce = null;
    let minuteurMod = null;
    let minuteurMdp = null;
    let minuteurProfilCopie = null;

    function afficherErreur(node, message) {
        node.textContent = message;
        node.hidden = false;
    }

    function masquer(node) {
        if (!node) return;
        node.hidden = true;
        node.textContent = '';
    }

    function afficherSucces(node, message, minuteur) {
        node.textContent = message;
        node.hidden = false;
        if (minuteur) clearTimeout(minuteur);
        return setTimeout(() => { node.hidden = true; }, 5000);
    }

    async function avecBouton(bouton, textePendant, fn) {
        const texteAvant = bouton.textContent;
        bouton.disabled = true;
        bouton.textContent = textePendant;
        try {
            await fn();
        } finally {
            bouton.disabled = false;
            bouton.textContent = texteAvant;
        }
    }

    function afficherVue(vue) {
        $('compte-chargement').hidden = vue !== 'chargement';
        $('compte-auth').hidden = vue !== 'auth';
        $('compte-connecte').hidden = vue !== 'connecte';
        if (vue === 'chargement') $('compte-auth').hidden = $('compte-connecte').hidden = true;
    }

    // ===== Onglets de « Mon compte » =====
    const ONGLETS = ['profil', 'securite', 'contenus', 'moderation'];

    function ongletPermis(nom) {
        if (nom === 'moderation') return !!(ETAT.compte && estModerateur(ETAT.compte));
        return ['profil', 'securite', 'contenus'].includes(nom);
    }

    // Affiche un onglet : aria-selected sur le bouton, seul son panneau reste visible.
    function activerOnglet(nom, options) {
        if (!ongletPermis(nom)) nom = 'profil';
        ETAT.onglet = nom;
        document.querySelectorAll('.compte-onglet').forEach(b => {
            const actif = b.dataset.onglet === nom;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', String(actif));
            b.tabIndex = actif ? 0 : -1;
        });
        ONGLETS.forEach(n => {
            const p = $('panneau-' + n);
            if (p) p.hidden = n !== nom;
        });
        if (!options || !options.sansHash) {
            try { history.replaceState(null, '', location.pathname + '#' + nom); } catch (e) {}
        }
    }

    // Montre ou cache l'onglet « Modération » selon le rôle, puis réapplique l'onglet en cours.
    function majOngletModeration() {
        const ongletMod = $('onglet-moderation');
        const modere = !!(ETAT.compte && estModerateur(ETAT.compte));
        if (ongletMod) ongletMod.hidden = !modere;
        activerOnglet(ETAT.onglet, { sansHash: true });
    }

    function brancherOnglets() {
        const boutons = [...document.querySelectorAll('.compte-onglet')];
        boutons.forEach(b => {
            b.addEventListener('click', () => activerOnglet(b.dataset.onglet));
            b.addEventListener('keydown', e => {
                if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const visibles = boutons.filter(x => !x.hidden);
                const pos = visibles.indexOf(b);
                if (pos === -1) return;
                const suivant = e.key === 'Home' ? visibles[0]
                    : e.key === 'End' ? visibles[visibles.length - 1]
                    : visibles[(pos + (e.key === 'ArrowRight' ? 1 : -1) + visibles.length) % visibles.length];
                suivant.focus();
                activerOnglet(suivant.dataset.onglet);
            });
        });
        window.addEventListener('hashchange', () => {
            const h = (location.hash || '').replace('#', '');
            if (!h) return;
            if (h === 'notifications' || h === 'carte-notifs-tel') {
                activerOnglet('profil', { sansHash: true });
                const cible = $(h === 'notifications' ? 'carte-notifications-compte' : 'carte-notifs-tel');
                if (cible) {
                    if (cible.tagName === 'DETAILS') cible.open = true;
                    window.setTimeout(() => cible.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
                }
                return;
            }
            if (ONGLETS.includes(h)) {
                activerOnglet(h, { sansHash: true });
                if (h === 'profil') {
                    const form = $('form-profil');
                    if (form) form.scrollIntoView({ block: 'start', behavior: 'smooth' });
                }
                return;
            }
            // Ancre d’un élément de la page (par exemple #carte-idees depuis une notification d’idée).
            const onglet = ['securite', 'mot-de-passe', 'adresse-email', 'sessions'].includes(h) ? 'securite'
                : ['contenus', 'mes-annonces', 'bloc-mes-annonces', 'export'].includes(h) ? 'contenus'
                : (h === 'moderation' && estModerateur(ETAT.compte)) ? 'moderation' : 'profil';
            activerOnglet(onglet, { sansHash: true });
            const cible = document.getElementById(h) || $('panneau-' + onglet);
            if (cible && !cible.classList.contains('compte-panneau')) {
                if (cible.tagName === 'DETAILS') cible.open = true;
                window.setTimeout(() => cible.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
            }
        });
    }

    // ===== Modération : sous-onglets (un seul bloc affiché à la fois) =====
    // Affiche une section de la modération : un seul panneau reste visible, les autres sont masqués.
    function activerSousOngletMod(nom) {
        const onglets = [...document.querySelectorAll('.mod-onglet')];
        if (!onglets.length) return;
        if (!onglets.some(b => b.dataset.modOnglet === nom)) nom = onglets[0].dataset.modOnglet;
        ETAT.sousOngletMod = nom;
        onglets.forEach(b => {
            const actif = b.dataset.modOnglet === nom;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', actif ? 'true' : 'false');
            b.tabIndex = actif ? 0 : -1;
        });
        document.querySelectorAll('.mod-panneau').forEach(p => { p.hidden = p.dataset.modPanneau !== nom; });
    }

    function brancherSousOngletsMod() {
        const onglets = [...document.querySelectorAll('.mod-onglet')];
        if (!onglets.length) return;
        onglets.forEach((b, i) => {
            b.addEventListener('click', () => activerSousOngletMod(b.dataset.modOnglet));
            b.addEventListener('keydown', e => {
                if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                let j = i;
                if (e.key === 'ArrowRight') j = (i + 1) % onglets.length;
                else if (e.key === 'ArrowLeft') j = (i - 1 + onglets.length) % onglets.length;
                else if (e.key === 'Home') j = 0;
                else j = onglets.length - 1;
                onglets[j].focus();
                activerSousOngletMod(onglets[j].dataset.modOnglet);
            });
        });
        activerSousOngletMod(ETAT.sousOngletMod || 'demandes');
    }

    // Nombre d'éléments dans chaque section de la modération (petit badge à côté du nom de l'onglet).
    function majNbMod() {
        const poser = (id, nb, alerte) => {
            const n = $(id);
            if (!n) return;
            n.textContent = nb > 99 ? '99+' : String(nb);
            n.hidden = !nb;
            n.classList.toggle('alerte', !!alerte && nb > 0);
        };
        poser('mod-nb-demandes', (ETAT.demandes || []).filter(d => d.statut === 'en_attente').length, true);
        poser('mod-nb-idees', (ETAT.idees || []).filter(i => i.statut === 'nouvelle').length, true);
        poser('mod-nb-membres', (ETAT.membresOfficiels || []).length, false);
        poser('mod-nb-contenus', (ETAT.contenus || []).length, false);
        poser('mod-nb-comptes', (ETAT.comptesMod || []).length, false);
        poser('mod-nb-annonces', (ETAT.annonces || []).length, false);
        poser('mod-nb-journal', (ETAT.journal || []).length, false);
    }

    // ===== Parcours d’arrivée (localStorage, par compte) =====
    function lireParcours() {
        if (!ETAT.compte) return {};
        try {
            const brut = JSON.parse(localStorage.getItem('fse_parcours_droits_' + ETAT.compte.id) || '{}');
            return brut && typeof brut === 'object' ? brut : {};
        } catch (e) { return {}; }
    }

    function ecrireParcours(etat) {
        if (!ETAT.compte) return;
        try { localStorage.setItem('fse_parcours_droits_' + ETAT.compte.id, JSON.stringify(etat)); } catch (e) {}
    }

    function marquerParcours(cle) {
        if (!ETAT.compte) return;
        const etat = lireParcours();
        if (etat[cle]) return;
        etat[cle] = true;
        ecrireParcours(etat);
        majParcours();
    }

    function parcoursCache() {
        if (!ETAT.compte) return false;
        try { return localStorage.getItem('fse_parcours_cache_' + ETAT.compte.id) === '1'; } catch (e) { return false; }
    }

    function etapesParcours() {
        const c = ETAT.compte;
        const fait = lireParcours();
        return [
            { cle: 'bio', libelle: 'Écrire ta bio pour apparaître dans l’annuaire', fait: !!(c.bio && c.bio.trim()), action: 'Écrire ma bio', exec: () => {
                activerOnglet('profil');
                const b = $('profil-bio');
                b.scrollIntoView({ behavior: 'smooth', block: 'center' });
                try { b.focus({ preventScroll: true }); } catch (e) {}
            } },
            { cle: 'profil', libelle: 'Ouvrir ton profil public et copier son lien', fait: !!fait.profil, action: 'Ouvrir mon profil', exec: () => {
                marquerParcours('profil');
                window.open(adresseProfil(c.id), '_blank', 'noopener');
            } },
            { cle: 'notifs', libelle: 'Regarder tes notifications (cloche en bas à droite)', fait: !!fait.notifs, action: 'Ouvrir mes notifications', exec: () => {
                marquerParcours('notifs');
                const cloche = $('notif-cloche');
                if (cloche) cloche.click();
                else {
                    activerOnglet('profil');
                    const carte = $('carte-notifications-compte');
                    if (carte) carte.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            } },
            { cle: 'agenda', libelle: 'Indiquer ta présence à un événement de l’agenda', fait: !!fait.agenda || !!(ETAT.mesEvenements && ETAT.mesEvenements.length), action: 'Voir l’agenda', exec: () => {
                marquerParcours('agenda');
                location.href = '/agenda/';
            } }
        // Sans la table « notifications », l'étape de la cloche n'a pas de sens : on la retire.
        ].filter(e => e.cle !== 'notifs' || ETAT.notificationsDispo);
    }

    function majParcours() {
        const zone = $('compte-parcours');
        if (!zone || !ETAT.compte) return;
        const etapes = etapesParcours();
        const faites = etapes.filter(e => e.fait).length;
        if (parcoursCache() || faites >= etapes.length) {
            zone.hidden = true;
            zone.textContent = '';
            return;
        }
        zone.hidden = false;
        zone.textContent = '';
        const tete = el('div', 'compte-parcours-tete');
        const titre = el('strong', '', 'Bienvenue sur ton compte');
        const prog = el('span', 'compte-parcours-prog', faites + ' étape' + (faites > 1 ? 's' : '') + ' sur ' + etapes.length);
        const btnCacher = el('button', 'compte-parcours-cacher', 'Cacher');
        btnCacher.type = 'button';
        btnCacher.title = 'Cacher le parcours d’arrivée';
        btnCacher.setAttribute('aria-label', 'Cacher le parcours d’arrivée');
        btnCacher.addEventListener('click', () => {
            try { localStorage.setItem('fse_parcours_cache_' + ETAT.compte.id, '1'); } catch (e) {}
            zone.hidden = true;
        });
        tete.append(titre, prog, btnCacher);
        const barre = el('div', 'compte-parcours-barre');
        const rempli = el('span', 'compte-parcours-rempli');
        rempli.style.width = Math.round((faites / etapes.length) * 100) + '%';
        barre.append(rempli);
        const ul = el('ul', 'compte-parcours-liste');
        etapes.forEach(e => {
            const li = el('li', 'compte-parcours-etape' + (e.fait ? ' faite' : ''));
            const puce = el('span', 'compte-parcours-puce', e.fait ? '✓' : '○');
            puce.setAttribute('aria-hidden', 'true');
            li.append(puce, el('span', 'compte-parcours-texte', e.libelle));
            if (!e.fait) {
                const b = el('button', 'compte-btn discret compte-parcours-action', e.action);
                b.type = 'button';
                b.addEventListener('click', e.exec);
                li.append(b);
            }
            ul.append(li);
        });
        zone.append(tete, barre, ul);
    }

    // ===== Notifications du compte =====
    function majBtnNotifsToutLu() {
        const btn = $('btn-notifs-tout-lu');
        const nonLues = ETAT.notifications.filter(n => !n.lu).length;
        if (ETAT.notifsNonLuesSeulement && nonLues === 0) ETAT.notifsNonLuesSeulement = false;
        const filtre = $('btn-notifs-non-lues');
        if (filtre) {
            filtre.hidden = nonLues === 0;
            filtre.textContent = 'Non lues seulement (' + nonLues + ')';
            filtre.setAttribute('aria-pressed', String(!!ETAT.notifsNonLuesSeulement));
            filtre.classList.toggle('actif', !!ETAT.notifsNonLuesSeulement);
        }
        if (!btn) return;
        btn.hidden = nonLues === 0;
        btn.textContent = 'Tout marquer comme lu (' + nonLues + ')';
    }

    function remplirNotificationsCompte() {
        const carte = $('carte-notifications-compte');
        const zone = $('compte-notifications');
        if (!carte || !zone) return;
        if (!ETAT.notificationsDispo) {
            carte.hidden = true;
            zone.textContent = '';
            return;
        }
        carte.hidden = false;
        // On mémorise le dépli des anciennes notifications pour le garder après un nouveau rendu (clic, « tout marquer comme lu »…).
        const plusOuvert = !!zone.querySelector('details.notif-plus[open]');
        zone.textContent = '';
        if (!ETAT.notifications.length) {
            zone.append(el('p', 'compte-vide', 'Aucune notification pour le moment.'));
            majBtnNotifsToutLu();
            return;
        }
        const creerItem = n => {
            const item = document.createElement(n.lien ? 'a' : 'div');
            item.className = 'notif-compte-item' + (n.lu ? '' : ' non-lue');
            if (n.lien) item.href = n.lien;
            const corps = el('span', 'notif-compte-corps');
            corps.append(el('strong', '', n.titre));
            if (n.texte) corps.append(el('span', 'notif-texte', n.texte));
            corps.append(el('time', 'notif-date', dateHeureFr(n.creeLe)));
            item.append(corps);
            item.addEventListener('click', async e => {
                if (n.lu) return;
                const c = sb();
                if (!c) return;
                // Avec un lien : on attend que « lue » soit enregistrée avant d'ouvrir la page.
                if (n.lien) e.preventDefault();
                const r = await c.from('notifications').update({ lu: true }).eq('id', n.id);
                if (!r.error) {
                    n.lu = true;
                    item.classList.remove('non-lue');
                    majBtnNotifsToutLu();
                    window.dispatchEvent(new CustomEvent('fse-notifications-change'));
                }
                if (n.lien) window.location.href = n.lien;
            });
            return item;
        };
        // Filtre « Non lues seulement » : toutes les non lues sont affichées à plat.
        const nonLues = ETAT.notifications.filter(n => !n.lu);
        if (ETAT.notifsNonLuesSeulement && !nonLues.length) ETAT.notifsNonLuesSeulement = false;
        if (ETAT.notifsNonLuesSeulement) {
            nonLues.forEach(n => zone.append(creerItem(n)));
            majBtnNotifsToutLu();
            return;
        }
        // Les 4 notifications les plus récentes restent visibles ; les autres sont repliées pour garder la page courte.
        const toutes = ETAT.notifications;
        toutes.slice(0, 4).forEach(n => zone.append(creerItem(n)));
        const reste = toutes.slice(4);
        if (reste.length) {
            const plus = el('details', 'notif-plus');
            if (plusOuvert) plus.open = true;
            plus.append(el('summary', '', 'Afficher les ' + reste.length + ' autres notifications'));
            reste.forEach(n => plus.append(creerItem(n)));
            zone.append(plus);
        }
        majBtnNotifsToutLu();
    }

    $('btn-notifs-tout-lu').addEventListener('click', async () => {
        if (!ETAT.compte) return;
        const c = sb();
        if (!c) return;
        const ids = ETAT.notifications.filter(n => !n.lu).map(n => n.id);
        if (!ids.length) return;
        const btn = $('btn-notifs-tout-lu');
        btn.disabled = true;
        const r = await c.from('notifications').update({ lu: true }).in('id', ids);
        btn.disabled = false;
        if (r.error) return;
        ETAT.notifications.forEach(n => { if (ids.includes(n.id)) n.lu = true; });
        remplirNotificationsCompte();
        window.dispatchEvent(new CustomEvent('fse-notifications-change'));
    });

    const btnNotifsNonLues = $('btn-notifs-non-lues');
    if (btnNotifsNonLues) btnNotifsNonLues.addEventListener('click', () => {
        ETAT.notifsNonLuesSeulement = !ETAT.notifsNonLuesSeulement;
        remplirNotificationsCompte();
    });

    // La cloche (notifications.js) ou un autre onglet a changé les notifications : on recharge la liste.
    window.addEventListener('fse-notifications-change', async () => {
        if (!ETAT.compte || !ETAT.notificationsDispo) return;
        const lues = await chargerNotifications();
        if (Array.isArray(lues)) {
            ETAT.notifications = lues;
            remplirNotificationsCompte();
            majParcours();
        }
    });

    // ===== Sessions et appareils (appareil actuel, dernière connexion, déconnexion globale) =====
    function appareilActuel() {
        const ua = navigator.userAgent || '';
        let nav = 'Navigateur';
        let sys = '';
        if (/Edg\//.test(ua)) nav = 'Microsoft Edge';
        else if (/OPR\//.test(ua)) nav = 'Opera';
        else if (/Firefox\//.test(ua)) nav = 'Firefox';
        else if (/Chrome\//.test(ua)) nav = 'Chrome';
        else if (/Safari\//.test(ua)) nav = 'Safari';
        if (/Android/i.test(ua)) sys = 'Android';
        else if (/iPhone|iPad|iPod/i.test(ua)) sys = 'iOS / iPadOS';
        else if (/Windows/i.test(ua)) sys = 'Windows';
        else if (/Mac OS X|Macintosh/i.test(ua)) sys = 'macOS';
        else if (/Linux/i.test(ua)) sys = 'Linux';
        const tactile = (navigator.maxTouchPoints || 0) > 0;
        const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (tactile && /Macintosh/i.test(ua));
        return nav + (sys ? ' · ' + sys : '') + ' · ' + (mobile ? 'mobile / tablette' : 'ordinateur');
    }

    function remplirSessions() {
        const liste = $('sessions-info');
        if (!liste || !ETAT.compte) return;
        liste.textContent = '';
        const lignes = [
            ['Appareil actuel', appareilActuel()],
            ['Compte connecté', ETAT.compte.nom + (ETAT.compte.email ? ' (' + ETAT.compte.email + ')' : '')],
            ['Dernière connexion', ETAT.derniereConnexion ? dateHeureFr(ETAT.derniereConnexion) : 'inconnue'],
            ['Sessions', 'une session active par navigateur ; la déconnexion globale ferme aussi les autres appareils']
        ];
        lignes.forEach(([terme, valeur]) => {
            liste.append(el('dt', '', terme), el('dd', '', valeur));
        });
    }

    $('btn-deconnexion-globale').addEventListener('click', async () => {
        const c = sb();
        if (!c) return;
        if (!window.confirm('Se déconnecter de tous les appareils ? Tu devras te reconnecter ici aussi.')) return;
        const erreurZone = $('erreur-sessions');
        const succesZone = $('succes-sessions');
        masquer(erreurZone);
        masquer(succesZone);
        await avecBouton($('btn-deconnexion-globale'), 'Déconnexion…', async () => {
            let r;
            try { r = await c.auth.signOut({ scope: 'global' }); } catch (e) { r = { error: e }; }
            if (r && r.error) {
                afficherErreur(erreurZone, 'Déconnexion impossible. Réessaie dans un instant.');
                return;
            }
            reinitialiserApresDeconnexion();
            afficherVue('auth');
            appliquerDiscord();
            app.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    // ===== Rappel des événements à venir où je suis présent =====
    function remplirMesEvenements() {
        const carte = $('carte-mes-evenements');
        const zone = $('mes-evenements');
        if (!carte || !zone) return;
        if (!ETAT.mesEvenements || !ETAT.mesEvenements.length) {
            carte.hidden = true;
            zone.textContent = '';
            return;
        }
        carte.hidden = false;
        zone.textContent = '';
        const listeEvts = ETAT.mesEvenements.slice(0, 5);
        const nbEvts = $('nb-mes-evenements');
        if (nbEvts) nbEvts.textContent = String(listeEvts.length);
        listeEvts.forEach(evt => {
            const ligne = el('a', 'mes-evenement');
            ligne.href = '/agenda/';
            const corps = el('span', 'mes-evenement-corps');
            corps.append(el('strong', '', evt.titre), el('span', 'mes-evenement-date', dateFr(evt.date + 'T12:00:00') + (evt.lieu ? ' · ' + evt.lieu : '')));
            const badge = el('span', 'mes-evenement-reponse reponse-' + evt.maReponse, evt.maReponse === 'participe' ? 'Je participe' : 'Peut-être');
            ligne.append(corps, badge);
            zone.append(ligne);
        });
    }

    // ===== Demandes de rôle ou de fiche =====
    const LIBELLE_STATUT_DEMANDE = { en_attente: 'En attente', acceptee: 'Acceptée', refusee: 'Refusée' };
    function libelleDemande(d) {
        if (d.type === 'fiche') return 'Fiche « ' + d.valeur + ' »';
        return 'Rôle : ' + (LIBELLE_ROLE[d.valeur] || d.valeur);
    }

    function majTypeDemande() {
        const type = $('demande-type') ? $('demande-type').value : 'role';
        const labRole = $('demande-role-label');
        const labFiche = $('demande-fiche-label');
        if (labRole) labRole.hidden = type !== 'role';
        if (labFiche) labFiche.hidden = type !== 'fiche';
    }
    $('demande-type').addEventListener('change', majTypeDemande);

    function remplirDemandes() {
        const form = $('form-demande');
        const c = ETAT.compte;
        if (!form) return;
        remplirRoles();
        if (!c || !ETAT.demandesDispo) {
            form.hidden = true;
            return;
        }
        form.hidden = false;
        const selFiche = $('demande-fiche');
        if (selFiche) {
            const choixActuel = selFiche.value;
            selFiche.textContent = '';
            if (!ETAT.fiches.length) {
                const o = el('option', '', 'Aucune fiche disponible');
                o.value = '';
                selFiche.append(o);
            } else {
                ETAT.fiches.forEach(f => {
                    const o = el('option', '', f);
                    o.value = f;
                    selFiche.append(o);
                });
                if (choixActuel && ETAT.fiches.includes(choixActuel)) selFiche.value = choixActuel;
            }
        }
        majTypeDemande();
        const zone = $('demandes-liste');
        if (!zone) return;
        zone.textContent = '';
        const miennes = (ETAT.demandes || []).filter(d => d.userId === c.id);
        // Premier affichage : le formulaire de demande n'est ouvert que s'il n'y a encore aucune demande.
        const blocNouvelle = $('demande-nouvelle');
        if (blocNouvelle && !ETAT.demandeFormInit) {
            ETAT.demandeFormInit = true;
            blocNouvelle.open = !miennes.length;
        }
        if (!miennes.length) return;
        zone.append(el('h3', 'demandes-titre', 'Mes demandes'));
        miennes.forEach(d => {
            const item = el('div', 'demande-item statut-' + d.statut);
            const tete = el('div', 'demande-item-tete');
            tete.append(el('strong', '', libelleDemande(d)), el('span', 'demande-statut demande-statut-' + d.statut, LIBELLE_STATUT_DEMANDE[d.statut] || d.statut), el('time', 'annonce-date', dateFr(d.creeLe)));
            item.append(tete);
            if (d.message) item.append(el('p', 'demande-message', d.message));
            if (d.reponse) {
                const rep = el('p', 'demande-reponse');
                rep.append(el('strong', '', 'Réponse du modérateur : '), document.createTextNode(d.reponse));
                item.append(rep);
            }
            zone.append(item);
        });
    }

    $('form-demande').addEventListener('submit', async e => {
        e.preventDefault();
        if (!ETAT.compte || !ETAT.demandesDispo) return;
        const erreurZone = $('erreur-demande');
        const succesZone = $('succes-demande');
        masquer(erreurZone);
        masquer(succesZone);
        const type = $('demande-type').value === 'fiche' ? 'fiche' : 'role';
        const valeur = type === 'fiche' ? $('demande-fiche').value : $('demande-role').value;
        const message = $('demande-message').value.trim();
        if (!valeur) return afficherErreur(erreurZone, type === 'fiche' ? 'Aucune fiche n’est disponible pour le moment.' : 'Choisis un rôle.');
        if (valeur.length < 2 || valeur.length > 80) return afficherErreur(erreurZone, 'Choix invalide.');
        if (message.length > 400) return afficherErreur(erreurZone, 'Le message ne doit pas dépasser 400 caractères.');
        const dejaEnAttente = (ETAT.demandes || []).some(d => d.userId === ETAT.compte.id && d.statut === 'en_attente' && d.type === type && d.valeur === valeur);
        if (dejaEnAttente) return afficherErreur(erreurZone, 'Tu as déjà une demande en attente pour ' + (type === 'fiche' ? 'cette fiche' : 'ce rôle') + '.');
        await avecBouton($('btn-demande'), 'Envoi…', async () => {
            const c = sb();
            if (!c) return afficherErreur(erreurZone, 'Envoi impossible. Réessaie dans un instant.');
            const r = await c.from('demandes_roles').insert({ user_id: ETAT.compte.id, type, valeur, message });
            if (r.error) return afficherErreur(erreurZone, 'Envoi impossible. Réessaie dans un instant.');
            $('demande-message').value = '';
            succesZone.textContent = 'Demande envoyée au modérateur. Tu verras la réponse ici.';
            succesZone.hidden = false;
            const demandes = await chargerDemandes();
            if (Array.isArray(demandes)) {
                ETAT.demandes = demandes;
                ETAT.demandesDispo = true;
                remplirDemandes();
            }
        });
    });

    // ===== Comprendre les rôles et demander un rôle en un clic =====
    // Liste des rôles du site : résumé, droits détaillés et bouton « Demander ce rôle » qui pré-remplit
    // le formulaire de demande ci-dessus (type « Rôle sur le site », rôle choisi, message à compléter).
    function remplirRoles() {
        const zone = $('liste-roles');
        const c = ETAT.compte;
        if (!zone) return;
        zone.textContent = '';
        if (!c) return;
        const enAttente = (ETAT.demandes || []).filter(d => d.userId === c.id && d.statut === 'en_attente' && d.type === 'role');
        ROLES_SITE.forEach(r => {
            const carte = el('div', 'role-carte' + (r.role === c.role ? ' role-actuel' : ''));
            const tete = el('div', 'role-carte-tete');
            tete.append(el('span', 'badge-compte role-' + r.role, r.libelle));
            if (r.role === c.role) tete.append(el('span', 'role-marque', 'Ton rôle actuel'));
            const resume = el('p', 'role-resume', r.resume);
            const details = el('details', 'role-details');
            const summary = el('summary', '', 'Voir les droits');
            const ul = el('ul', 'role-droits');
            r.droits.forEach(d => ul.append(el('li', '', d)));
            details.append(summary, ul);
            carte.append(tete, resume, details);
            if (r.role !== c.role) {
                if (enAttente.some(d => d.valeur === r.role)) {
                    carte.append(el('span', 'role-demande-en-cours', 'Demande en attente'));
                } else {
                    const btn = el('button', 'compte-btn discret role-demander', 'Demander ce rôle');
                    btn.type = 'button';
                    btn.addEventListener('click', () => demanderRole(r.role));
                    carte.append(btn);
                }
            }
            zone.append(carte);
        });
    }

    function demanderRole(role) {
        const form = $('form-demande');
        const bloc = $('demande-nouvelle');
        if (!form || form.hidden) return;
        const type = $('demande-type');
        if (type) type.value = 'role';
        const sel = $('demande-role');
        if (sel) sel.value = role;
        majTypeDemande();
        if (bloc) {
            bloc.open = true;
            bloc.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        const msg = $('demande-message');
        if (msg) window.setTimeout(() => { try { msg.focus({ preventScroll: true }); } catch (e) {} }, 280);
    }

    // ===== Boîte à idées : proposer une idée et suivre ses idées =====
    function remplirIdees() {
        const carte = $('carte-idees');
        const zone = $('idees-liste');
        const c = ETAT.compte;
        if (!carte || !zone) return;
        if (!c || !ETAT.ideesDispo) {
            carte.hidden = true;
            zone.textContent = '';
            return;
        }
        carte.hidden = false;
        zone.textContent = '';
        const miennes = ETAT.idees.filter(i => i.auteurId === c.id);
        if (!miennes.length) {
            zone.append(el('p', 'compte-vide', 'Aucune idée envoyée pour le moment. Ouvre « Proposer une idée » pour commencer.'));
            return;
        }
        miennes.forEach(i => {
            const item = el('article', 'idee-item idee-item-' + i.statut);
            const tete = el('div', 'idee-item-tete');
            tete.append(el('span', 'idee-statut idee-statut-' + i.statut, LIBELLE_STATUT_IDEE[i.statut] || i.statut));
            tete.append(el('time', 'annonce-date', dateFr(i.creeLe)));
            item.append(tete, el('p', 'idee-texte', i.texte));
            if (i.reponse) {
                const rep = el('p', 'idee-reponse');
                rep.append(el('strong', '', 'Réponse du modérateur : '), document.createTextNode(i.reponse));
                item.append(rep);
            }
            const actions = el('div', 'idee-actions');
            const retirer = el('button', 'compte-btn discret idee-retirer', 'Retirer');
            retirer.type = 'button';
            retirer.addEventListener('click', async () => {
                if (!window.confirm('Retirer cette idée ?')) return;
                retirer.disabled = true;
                const sc = sb();
                const r = sc ? await sc.from('idees').delete().eq('id', i.id) : { error: true };
                retirer.disabled = false;
                if (r.error) { window.alert('Retrait impossible pour le moment.'); return; }
                ETAT.idees = ETAT.idees.filter(x => x.id !== i.id);
                remplirIdees();
                majNbMod();
                if (ETAT.compte && estModerateur(ETAT.compte)) rendreIdeesModeration();
            });
            actions.append(retirer);
            item.append(actions);
            zone.append(item);
        });
    }

    const champIdee = $('idee-texte');
    if (champIdee) {
        const compteurIdee = $('idee-compteur');
        champIdee.addEventListener('input', () => {
            if (compteurIdee) compteurIdee.textContent = String(champIdee.value.length);
        });
    }
    const formIdee = $('form-idee');
    if (formIdee) formIdee.addEventListener('submit', async e => {
        e.preventDefault();
        if (!ETAT.compte || !ETAT.ideesDispo) return;
        const erreurZone = $('erreur-idee');
        const succesZone = $('succes-idee');
        masquer(erreurZone);
        masquer(succesZone);
        const texte = champIdee ? champIdee.value.trim() : '';
        if (texte.length < 10) return afficherErreur(erreurZone, 'Écris au moins 10 caractères pour expliquer ton idée.');
        if (texte.length > 1000) return afficherErreur(erreurZone, 'L’idée ne doit pas dépasser 1000 caractères.');
        await avecBouton($('btn-idee'), 'Envoi…', async () => {
            const c = sb();
            if (!c) return afficherErreur(erreurZone, 'Envoi impossible. Réessaie dans un instant.');
            const r = await c.from('idees').insert({ auteur_id: ETAT.compte.id, texte });
            if (r.error) return afficherErreur(erreurZone, 'Envoi impossible. Réessaie dans un instant.');
            if (champIdee) champIdee.value = '';
            if ($('idee-compteur')) $('idee-compteur').textContent = '0';
            succesZone.textContent = 'Idée envoyée. Tu verras ici son statut et la réponse du modérateur.';
            succesZone.hidden = false;
            const liste = await chargerIdees();
            if (Array.isArray(liste)) {
                ETAT.idees = liste;
                ETAT.ideesDispo = true;
            }
            remplirIdees();
            majNbMod();
        });
    });

    // ===== Export de mes données (JSON côté navigateur) =====
    function telechargerJson(nomFichier, donnees) {
        const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nomFichier;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    async function exporterMesDonnees() {
        const c = sb();
        if (!c || !ETAT.compte) return null;
        const uid = ETAT.compte.id;
        const res = await Promise.allSettled([
            c.from('profils').select('id, nom, bio, fiche, cree_le, avatar_url').eq('id', uid).maybeSingle(),
            c.from('roles_site').select('role, permissions, role_manuel, role_discord, discord_nom, discord_roles').eq('user_id', uid).maybeSingle(),
            c.from('annonces').select('id, titre, texte, brouillon, epingle, archivee, cree_le').eq('auteur_id', uid).order('cree_le', { ascending: false }),
            c.from('reactions_annonces').select('annonce_id, reaction, cree_le').eq('user_id', uid),
            c.from('sondage_votes').select('sondage_id, option_id, abstention, cree_le').eq('user_id', uid),
            c.from('evenements_presence').select('evenement_id, reponse, maj_le').eq('user_id', uid),
            c.from('demandes_roles').select('id, type, valeur, message, statut, reponse, cree_le, traite_le').eq('user_id', uid).order('cree_le', { ascending: false }),
            c.from('annonce_reponses').select('id, annonce_id, texte, cree_le').eq('auteur_id', uid).order('cree_le', { ascending: false }),
            c.from('notifications').select('id, type, titre, texte, lien, lu, cree_le').eq('user_id', uid).order('cree_le', { ascending: false }),
            c.auth.getUser(),
            c.from('idees').select('id, texte, statut, reponse, cree_le, traite_le').eq('auteur_id', uid).order('cree_le', { ascending: false })
        ]);
        const donnee = i => (res[i].status === 'fulfilled' && res[i].value && !res[i].value.error) ? res[i].value.data : null;
        // Colonne « abstention » ou table « annonce_reponses » pas encore créées : on réessaie sans elles.
        let votes = donnee(4);
        if (votes === null) {
            const r = await c.from('sondage_votes').select('sondage_id, option_id, cree_le').eq('user_id', uid);
            if (!r.error) votes = r.data;
        }
        let reponses = donnee(7);
        if (reponses === null) {
            const r = await c.from('annonce_reponses').select('id, annonce_id, texte, cree_le').eq('auteur_id', uid).order('cree_le', { ascending: false });
            if (!r.error) reponses = r.data;
        }
        let profil = donnee(0);
        if (profil === null) {
            // Base pas encore mise à jour : la colonne avatar_url n'existe pas encore.
            const r = await c.from('profils').select('id, nom, bio, fiche, cree_le').eq('id', uid).maybeSingle();
            if (!r.error) profil = r.data;
        }
        const utilisateur = donnee(9);
        return {
            exporte_le: new Date().toISOString(),
            compte: {
                id: uid,
                email: (utilisateur && utilisateur.user && utilisateur.user.email) || ETAT.compte.email || '',
                cree_le: (utilisateur && utilisateur.user && utilisateur.user.created_at) || ETAT.compte.creeLe,
                derniere_connexion: (utilisateur && utilisateur.user && utilisateur.user.last_sign_in_at) || null
            },
            profil,
            role: donnee(1),
            annonces: donnee(2) || [],
            reponses_aux_annonces: reponses || [],
            reactions_aux_annonces: donnee(3) || [],
            votes_aux_sondages: votes || [],
            presences_aux_evenements: donnee(5) || [],
            demandes_de_role_ou_de_fiche: donnee(6) || [],
            notifications: donnee(8) || [],
            idees: donnee(10) || []
        };
    }

    $('btn-export-donnees').addEventListener('click', async () => {
        if (!ETAT.compte) return;
        const erreurZone = $('erreur-export');
        const succesZone = $('succes-export');
        masquer(erreurZone);
        masquer(succesZone);
        await avecBouton($('btn-export-donnees'), 'Préparation…', async () => {
            let donnees = null;
            try { donnees = await exporterMesDonnees(); } catch (e) { donnees = null; }
            if (!donnees) {
                afficherErreur(erreurZone, 'Export impossible pour le moment. Réessaie dans un instant.');
                return;
            }
            const date = new Date().toISOString().slice(0, 10);
            telechargerJson('fse-mes-donnees-' + date + '.json', donnees);
            const parts = [];
            if (donnees.annonces.length) parts.push(donnees.annonces.length + ' annonce' + (donnees.annonces.length > 1 ? 's' : ''));
            if (donnees.reponses_aux_annonces.length) parts.push(donnees.reponses_aux_annonces.length + ' réponse' + (donnees.reponses_aux_annonces.length > 1 ? 's' : ''));
            if (donnees.votes_aux_sondages.length) parts.push(donnees.votes_aux_sondages.length + ' vote' + (donnees.votes_aux_sondages.length > 1 ? 's' : '') + ' ou abstention' + (donnees.votes_aux_sondages.length > 1 ? 's' : ''));
            if (donnees.presences_aux_evenements.length) parts.push(donnees.presences_aux_evenements.length + ' présence' + (donnees.presences_aux_evenements.length > 1 ? 's' : ''));
            if (donnees.reactions_aux_annonces.length) parts.push(donnees.reactions_aux_annonces.length + ' réaction' + (donnees.reactions_aux_annonces.length > 1 ? 's' : ''));
            if (donnees.notifications && donnees.notifications.length) parts.push(donnees.notifications.length + ' notification' + (donnees.notifications.length > 1 ? 's' : ''));
            if (donnees.idees && donnees.idees.length) parts.push(donnees.idees.length + ' idée' + (donnees.idees.length > 1 ? 's' : ''));
            succesZone.textContent = 'Fichier téléchargé' + (parts.length ? ' : ' + parts.join(', ') + '.' : '.');
            succesZone.hidden = false;
        });
    });

    $('btn-copier-profil').addEventListener('click', async () => {
        if (!ETAT.compte) return;
        const url = location.origin + adresseProfil(ETAT.compte.id);
        const succes = $('succes-copie-profil');
        const ok = await copierTexte(url);
        succes.textContent = ok ? 'Lien copié : ' + url : 'Copie impossible. Le lien est : ' + url;
        succes.hidden = false;
        marquerParcours('profil');
        clearTimeout(minuteurProfilCopie);
        minuteurProfilCopie = setTimeout(() => { succes.hidden = true; }, 7000);
    });

    // Adresse de retour après une connexion ou une liaison Discord (doit être autorisée dans Supabase).
    function baseCompte() {
        return location.origin + '/compte/';
    }

    // Message d'état (erreur ou succès) en haut de la page /compte/.
    function messageDiscord(code) {
        const zone = $('message-discord');
        if (!zone) return;
        const message = MESSAGES[code] || MESSAGES.erreur;
        zone.textContent = message[0];
        zone.className = message[1] === 'succes' ? 'compte-succes' : 'compte-erreur';
        zone.hidden = false;
    }

    // Paramètres laissés dans l'adresse par le retour de Discord (#access_token=…, #error=…).
    function parametresRetour() {
        const brut = (location.hash || '').replace(/^#/, '') + '&' + (location.search || '').replace(/^\?/, '');
        const p = new URLSearchParams(brut);
        const erreur = p.get('error_description') || p.get('error_code') || p.get('error') || '';
        return { erreur, refus: /access_denied|denied|cancel/i.test(erreur) };
    }

    // Enlève de l'adresse les jetons laissés par le retour de Discord.
    function nettoyerUrl() {
        const h = location.hash || '';
        const q = location.search || '';
        const aJeton = /(access_token|refresh_token|provider_token|error|error_code)=/.test(h) || /[?&](code|error|error_code)=/.test(q);
        if (aJeton && window.history && window.history.replaceState) {
            window.history.replaceState(null, '', location.pathname + (h === '#profil' ? '#profil' : ''));
        }
    }

    function jetonDejaSynchronise(jeton) {
        try { return !!jeton && sessionStorage.getItem(CLE_JETON) === jeton.slice(-16); } catch (e) { return false; }
    }

    function marquerJeton(jeton) {
        try { if (jeton) sessionStorage.setItem(CLE_JETON, jeton.slice(-16)); } catch (e) {}
    }

    // ===== Discord : affichage des boutons et de l'état de la liaison =====
    function appliquerDiscord() {
        const c = ETAT.compte;
        // La connexion Discord est toujours proposée (fournisseur Discord de Supabase).
        const btn = $('btn-discord');
        if (btn) btn.hidden = false;
        const etat = $('liaison-etat');
        if (etat) {
            if (c && c.discordNom) {
                etat.textContent = 'Relié au compte Discord @' + c.discordNom + '. Ton rôle suit Discord, sauf s’il a été fixé à la main par le modérateur.';
            } else {
                etat.textContent = 'Aucun compte Discord relié. En le reliant, ton rôle suivra Discord (sauf rôle fixé à la main par le modérateur).';
            }
        }
        // Rôles Discord reconnus à la dernière connexion (ex. « Député », « Secrétaire du Renouveau »).
        const roles = $('liaison-roles');
        if (roles) {
            const liste = c && c.discordNom && Array.isArray(c.discordRoles) ? c.discordRoles : [];
            // Rôles non lus : compte absent du serveur de l’Hémicycle, ou lecture des rôles impossible.
            const nonLus = !!(c && c.discordNom && !c.discordRolesLus);
            roles.hidden = !liste.length && !nonLus;
            roles.classList.toggle('est-aide', nonLus && !liste.length);
            roles.textContent = liste.length ? 'Rôles Discord : ' + liste.join(', ')
                : (nonLus ? 'Rôles Discord : non lus (compte absent du serveur de l’Hémicycle, ou lecture des rôles impossible).' : '');
        }
        const btnLier = $('btn-lier-discord');
        if (btnLier) btnLier.hidden = !(c && !c.discordNom);
    }

    // ===== Chargement des données =====
    // Renvoie 'indisponible' (service absent), 'anonyme' (pas connecté) ou 'connecte'.
    async function rafraichirDonnees() {
        const r = await chargerMoi();
        if (r.etat === 'indisponible') return 'indisponible';
        if (r.etat !== 'connecte' || !r.compte) {
            ETAT.compte = null;
            ETAT.annonces = [];
            ETAT.comptesMod = [];
            ETAT.membresOfficiels = [];
            ETAT.membresOk = true;
            ETAT.contenus = [];
            ETAT.contenusOk = true;
            ETAT.idees = [];
            ETAT.ideesDispo = false;
            ETAT.notifsNonLuesSeulement = false;
            return 'anonyme';
        }
        ETAT.compte = r.compte;
        ETAT.derniereConnexion = (r.session && r.session.user && r.session.user.last_sign_in_at) || null;
        // Annonces + nouveautés de l’écosystème des comptes. Chaque lecture facultative échoue sans casser les autres.
        const res = await Promise.allSettled([
            chargerAnnonces(),
            chargerReponsesAnnonces(),
            chargerNotifications(),
            chargerDemandes(),
            chargerMesEvenements(),
            chargerFiches(),
            chargerIdees()
        ]);
        const valeur = i => (res[i].status === 'fulfilled' ? res[i].value : null);
        const annonces = valeur(0);
        ETAT.annonces = Array.isArray(annonces) ? annonces : [];
        const reponses = valeur(1);
        ETAT.reponsesDispo = !!reponses && typeof reponses === 'object';
        ETAT.reponses = ETAT.reponsesDispo ? reponses : {};
        const notifications = valeur(2);
        ETAT.notificationsDispo = Array.isArray(notifications);
        ETAT.notifications = Array.isArray(notifications) ? notifications : [];
        const demandes = valeur(3);
        ETAT.demandesDispo = Array.isArray(demandes);
        ETAT.demandes = Array.isArray(demandes) ? demandes : [];
        const evts = valeur(4);
        ETAT.mesEvenements = Array.isArray(evts) ? evts : null;
        const fiches = valeur(5);
        ETAT.fiches = Array.isArray(fiches) ? fiches : [];
        const idees = valeur(6);
        ETAT.ideesDispo = Array.isArray(idees);
        ETAT.idees = Array.isArray(idees) ? idees : [];

        ETAT.comptesMod = [];
        ETAT.comptesModOk = true;
        ETAT.membresOfficiels = [];
        ETAT.membresOk = true;
        ETAT.contenus = [];
        ETAT.contenusOk = true;
        ETAT.journal = [];
        ETAT.journalOk = true;
        if (estModerateur(ETAT.compte)) {
            const [rMod, journal] = await Promise.all([
                appelFonction('moderation', { action: 'liste' }),
                chargerJournalModeration().catch(() => null)
            ]);
            ETAT.comptesModOk = !!(rMod.ok && rMod.donnees);
            // Listes des membres officiels et des contenus : absentes si la fonction moderation n’a pas encore été redéployée.
            ETAT.membresOk = !!(rMod.ok && rMod.donnees && rMod.donnees.membresOk === true);
            ETAT.contenusOk = !!(rMod.ok && rMod.donnees && rMod.donnees.contenusOk === true);
            if (rMod.ok && rMod.donnees) {
                ETAT.comptesMod = Array.isArray(rMod.donnees.comptes) ? rMod.donnees.comptes : [];
                ETAT.membresOfficiels = Array.isArray(rMod.donnees.membres) ? rMod.donnees.membres : [];
                ETAT.contenus = Array.isArray(rMod.donnees.contenus) ? rMod.donnees.contenus : [];
                if (Array.isArray(rMod.donnees.fiches) && rMod.donnees.fiches.length) ETAT.fiches = rMod.donnees.fiches;
            }
            ETAT.journalOk = Array.isArray(journal);
            ETAT.journal = Array.isArray(journal) ? journal : [];
        }
        return 'connecte';
    }

    // ===== Tableau de bord =====
    function remplirTableauDeBord() {
        const c = ETAT.compte;
        if (!c) return;
        const role = LIBELLE_ROLE[c.role] || 'Visiteur';

        // En-tête
        const avatar = $('mon-avatar');
        avatar.className = 'compte-avatar role-' + c.role;
        remplirAvatar(avatar, c.nom, c.avatarUrl);
        const apercu = $('photo-apercu');
        if (apercu) {
            apercu.className = 'compte-avatar compte-avatar-grand role-' + c.role;
            remplirAvatar(apercu, c.nom, c.avatarUrl);
        }
        const btnPhotoSuppr = $('btn-photo-suppr');
        if (btnPhotoSuppr) btnPhotoSuppr.hidden = !c.avatarUrl;
        $('mon-nom').textContent = c.nom;
        const badgeRole = $('mon-role');
        badgeRole.className = 'badge-compte role-' + c.role;
        badgeRole.textContent = role;
        $('mon-email').textContent = c.email || '';
        $('mon-email').hidden = !c.email;
        $('mon-sep-email').hidden = !c.email;
        const puceFiche = $('mon-fiche');
        if (c.fiche) {
            puceFiche.textContent = 'Fiche : ' + c.fiche;
            puceFiche.hidden = false;
        } else {
            puceFiche.hidden = true;
            puceFiche.textContent = '';
        }
        $('mon-depuis').textContent = 'Inscrit depuis le ' + dateFr(c.creeLe);
        appliquerDiscord();

        // Formulaire de profil
        if (document.activeElement !== $('profil-nom')) $('profil-nom').value = c.nom;
        if (document.activeElement !== $('profil-bio')) $('profil-bio').value = c.bio || '';
        $('bio-compteur').textContent = String(($('profil-bio').value || '').length);

        // Bloc « Mot de passe » : e-mail à utiliser pour se connecter.
        const mdpEmail = $('mdp-email');
        if (mdpEmail) mdpEmail.textContent = c.email || 'ton adresse e-mail';
        // Compte sans adresse e-mail (créé avec Discord, adresse pas encore ajoutée) : la carte
        // « Adresse e-mail » demande l'adresse ; en attendant, pas de mot de passe ni de suppression soi-même
        // (la connexion par mot de passe demande une adresse e-mail).
        const aEmail = !!c.email;
        $('form-email').hidden = aEmail;
        if (aEmail) masquer($('erreur-email'));
        if ($('form-mot-de-passe')) {
            const champsMdp = $('form-mot-de-passe').querySelector('.mdp-champs');
            if (champsMdp) champsMdp.hidden = !aEmail;
            $('mdp-aide').hidden = !aEmail;
            $('btn-mdp').hidden = !aEmail;
            $('bloc-supprimer-compte').hidden = !aEmail;
            $('mdp-sans-email').hidden = aEmail;
            if (!aEmail) {
                $('erreur-mdp').hidden = true;
                $('succes-mdp').hidden = true;
            }
        }

        // Droits du rôle, plus les permissions accordées à la main par le modérateur.
        $('role-titre').textContent = role;
        const liste = $('liste-droits');
        liste.textContent = '';
        const droits = [...(DROITS[c.role] || DROITS.visiteur)];
        // On n'ajoute un droit que s'il n'est pas déjà donné par le rôle (même règle que aPermission).
        const roleSeul = { role: c.role, permissions: [] };
        PERMISSIONS.forEach(p => {
            if ((c.permissions || []).includes(p.cle) && !aPermission(roleSeul, p.cle)) droits.push(DROITS_PERMISSION[p.cle]);
        });
        droits.forEach(d => liste.append(el('li', '', d)));
        const nbDroits = $('nb-droits');
        if (nbDroits) nbDroits.textContent = droits.length + (droits.length > 1 ? ' droits' : ' droit');

        // Blocs réservés aux rôles et permissions
        const peutPublier = peutPublierAnnonces(c);
        const modere = estModerateur(c);
        const aMesAnnonces = ETAT.annonces.some(a => a.auteurId === c.id);
        $('bloc-redaction').hidden = !peutPublier;
        // « Mes annonces » reste visible pour un auteur qui a perdu le droit de publier : il peut supprimer les siennes.
        $('bloc-mes-annonces').hidden = !(peutPublier || aMesAnnonces);
        $('bloc-moderation').hidden = !modere;
        if (peutPublier || aMesAnnonces) rendreMesAnnonces();
        if (modere) rendreModeration();

        // Cartes de l’écosystème des comptes : profil public, notifications, événements, demandes, sessions, parcours.
        const lienProfil = $('lien-profil-public');
        if (lienProfil) lienProfil.href = adresseProfil(c.id);
        remplirNotificationsCompte();
        remplirMesEvenements();
        remplirDemandes();
        remplirIdees();
        remplirSessions();
        majOngletModeration();
        majParcours();
        // Notifications sur le téléphone : la carte se met à jour pour le compte connecté.
        if (window.FSEPush && typeof window.FSEPush.rafraichir === 'function') {
            try { window.FSEPush.rafraichir(); } catch (e) {}
        }
    }

    // ===== Cartes d'annonces =====
    function carteAnnonce(a, avecAuteur) {
        const carte = el('article', 'annonce-card' + (a.epingle && !a.brouillon ? ' epinglee' : '') + (a.brouillon ? ' brouillon' : '') + (a.archivee ? ' archivee' : ''));
        const tete = el('div', 'annonce-tete');
        if (a.brouillon) {
            tete.append(el('span', 'annonce-tag annonce-tag-brouillon', 'Brouillon'));
        } else if (a.epingle) {
            const tag = el('span', 'annonce-epingle-tag');
            const epingle = el('span', '', '📌');
            epingle.setAttribute('aria-hidden', 'true');
            tag.append(epingle, document.createTextNode(' Épinglée'));
            tete.append(tag);
        }
        if (a.archivee && !a.brouillon) tete.append(el('span', 'annonce-tag annonce-tag-archive', 'Archivée'));
        if (avecAuteur) {
            tete.append(
                nomAuteur(a.auteurId, a.auteurNom),
                el('span', 'badge-compte role-' + (a.auteurRole || 'visiteur'), LIBELLE_ROLE[a.auteurRole] || 'Visiteur'),
                el('time', 'annonce-date', dateFr(a.creeLe))
            );
        } else {
            tete.append(el('time', 'annonce-date', dateFr(a.creeLe)));
        }
        const texteAnnonce = el('p', 'annonce-texte');
        remplirTexteAvecLiens(texteAnnonce, a.texte);
        carte.append(tete, el('h3', '', a.titre), texteAnnonce);
        return carte;
    }

    function boutonSupprimerAnnonce(a, apres) {
        const bouton = el('button', 'compte-btn discret annonce-suppr', 'Supprimer');
        bouton.type = 'button';
        bouton.addEventListener('click', async () => {
            if (!window.confirm('Supprimer cette annonce ?')) return;
            bouton.disabled = true;
            const c = sb();
            const r = c ? await c.from('annonces').delete().eq('id', a.id) : { error: true };
            if (r.error) {
                bouton.disabled = false;
                window.alert('Suppression impossible.');
                return;
            }
            await apres();
        });
        return bouton;
    }

    // Épingle réservée à ceux qui peuvent publier (bureau, député, président du groupe SEC, modérateur, permission « annonces »).
    function boutonEpinglerAnnonce(a, apres) {
        const bouton = el('button', 'compte-btn discret annonce-pin' + (a.epingle ? ' actif' : ''), a.epingle ? 'Désépingler' : 'Épingler');
        bouton.type = 'button';
        bouton.setAttribute('aria-pressed', String(!!a.epingle));
        bouton.addEventListener('click', async () => {
            bouton.disabled = true;
            const c = sb();
            const r = c ? await c.rpc('epingler_annonce', { p_annonce: a.id, p_epingle: !a.epingle }) : { error: true };
            bouton.disabled = false;
            if (r.error) {
                window.alert('Épinglage impossible.');
                return;
            }
            await apres();
        });
        return bouton;
    }

    // Archive : l'auteur de l'annonce ou un modérateur.
    function boutonArchiverAnnonce(a, apres) {
        const bouton = el('button', 'compte-btn discret annonce-archive', a.archivee ? 'Désarchiver' : 'Archiver');
        bouton.type = 'button';
        bouton.title = a.archivee ? 'Remettre l’annonce dans la liste principale' : 'Ranger l’annonce dans les archives';
        bouton.addEventListener('click', async () => {
            bouton.disabled = true;
            const c = sb();
            const r = c ? await c.rpc('archiver_annonce', { p_annonce: a.id, p_archivee: !a.archivee }) : { error: true };
            bouton.disabled = false;
            if (r.error) {
                window.alert('Archivage impossible.');
                return;
            }
            await apres();
        });
        return bouton;
    }

    function boutonPublierAnnonce(a, apres) {
        const bouton = el('button', 'compte-btn primaire annonce-publier', 'Publier');
        bouton.type = 'button';
        bouton.title = 'Publier ce brouillon sur l’accueil';
        bouton.addEventListener('click', async () => {
            bouton.disabled = true;
            const c = sb();
            const r = c ? await c.from('annonces').update({ brouillon: false }).eq('id', a.id).select('id') : { error: true };
            bouton.disabled = false;
            if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
                window.alert('Publication impossible.');
                return;
            }
            await apres();
        });
        return bouton;
    }

    // Affiche un formulaire d'édition (titre + texte) à la place du contenu de la carte.
    function activerEditionAnnonce(carte, a, apres) {
        if (carte.querySelector('.annonce-edition')) return;
        const contenu = [...carte.children];
        contenu.forEach(x => { x.hidden = true; });
        const form = el('form', 'annonce-edition');
        form.noValidate = true;
        const labTitre = el('label', '', 'Titre');
        const champTitre = el('input');
        champTitre.type = 'text';
        champTitre.maxLength = 80;
        champTitre.required = true;
        champTitre.value = a.titre;
        labTitre.append(champTitre);
        const labTexte = el('label', '', 'Texte');
        const champTexte = el('textarea');
        champTexte.rows = 4;
        champTexte.maxLength = 600;
        champTexte.required = true;
        champTexte.value = a.texte;
        labTexte.append(champTexte);
        const zoneErreur = el('p', 'compte-erreur');
        zoneErreur.setAttribute('role', 'alert');
        zoneErreur.hidden = true;
        const actions = el('div', 'annonce-edition-actions');
        const btnOk = el('button', 'compte-btn primaire', 'Enregistrer');
        btnOk.type = 'submit';
        const btnAnnuler = el('button', 'compte-btn discret', 'Annuler');
        btnAnnuler.type = 'button';
        actions.append(btnOk, btnAnnuler);
        form.append(labTitre, labTexte, zoneErreur, actions);
        carte.append(form);
        const fermerEdition = () => {
            form.remove();
            contenu.forEach(x => { x.hidden = false; });
        };
        btnAnnuler.addEventListener('click', fermerEdition);
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const titre = champTitre.value.trim();
            const texte = champTexte.value.trim();
            if (titre.length < 3 || titre.length > 80) { zoneErreur.textContent = 'Le titre doit faire entre 3 et 80 caractères.'; zoneErreur.hidden = false; return; }
            if (texte.length < 3 || texte.length > 600) { zoneErreur.textContent = 'Le texte doit faire entre 3 et 600 caractères.'; zoneErreur.hidden = false; return; }
            btnOk.disabled = true;
            const c = sb();
            const r = c ? await c.from('annonces').update({ titre, texte }).eq('id', a.id).select('id') : { error: true };
            btnOk.disabled = false;
            if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
                zoneErreur.textContent = 'Enregistrement impossible.';
                zoneErreur.hidden = false;
                return;
            }
            await apres();
        });
    }

    // Liste « qui a réagi », chargée au premier clic (auteur de l’annonce ou modérateur).
    function zoneReacteursCompte(a) {
        const details = el('details', 'annonce-reacteurs');
        const summary = el('summary', '', 'Voir qui a réagi');
        const contenu = el('div', 'annonce-reacteurs-liste');
        details.append(summary, contenu);
        let charge = false;
        details.addEventListener('toggle', async () => {
            if (!details.open || charge) return;
            charge = true;
            contenu.textContent = 'Chargement…';
            const liste = await chargerReacteursAnnonce(a.id);
            contenu.textContent = '';
            if (!Array.isArray(liste)) {
                charge = false;
                contenu.append(el('p', 'annonce-reacteurs-vide', 'Liste des réacteurs indisponible pour le moment.'));
                return;
            }
            if (!liste.length) {
                contenu.append(el('p', 'annonce-reacteurs-vide', 'Personne n’a encore réagi.'));
                return;
            }
            const parReaction = {};
            liste.forEach(x => {
                if (!parReaction[x.reaction]) parReaction[x.reaction] = [];
                parReaction[x.reaction].push(x.nom);
            });
            REACTIONS.forEach(r => {
                if (!parReaction[r.cle]) return;
                const ligne = el('p', 'annonce-reacteurs-ligne');
                const emoji = el('span', '', r.emoji + ' ' + r.libelle + ' : ');
                emoji.setAttribute('aria-hidden', 'true');
                ligne.append(emoji, document.createTextNode(parReaction[r.cle].join(', ')));
                contenu.append(ligne);
            });
        });
        return details;
    }

    // Rouvre une annonce repliée de « Mes annonces » après une action (épingler, archiver, réponse, modification…).
    function rouvrirMonAnnonce(id) {
        const carte = [...document.querySelectorAll('#mes-annonces details.annonce-replie')].find(x => x.dataset.id === id);
        if (!carte) return;
        carte.open = true;
        try { carte.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }

    function rendreMesAnnonces() {
        const zone = $('mes-annonces');
        if (!zone || !ETAT.compte) return;
        zone.textContent = '';
        const peutPublier = peutPublierAnnonces(ETAT.compte);
        const miennes = ETAT.annonces.filter(a => a.auteurId === ETAT.compte.id);
        if (!miennes.length) {
            zone.append(el('p', 'compte-vide', 'Tu n’as encore publié aucune annonce.'));
            return;
        }
        miennes.forEach(a => {
            // Carte repliée : titre, statut et date sur une ligne ; le texte, les actions et les réponses s'ouvrent au clic.
            const carte = el('details', 'annonce-card annonce-replie' + (a.epingle && !a.brouillon ? ' epinglee' : '') + (a.brouillon ? ' brouillon' : '') + (a.archivee ? ' archivee' : ''));
            carte.dataset.id = a.id;
            const resume = el('summary', '');
            if (a.brouillon) {
                resume.append(el('span', 'annonce-tag annonce-tag-brouillon', 'Brouillon'));
            } else if (a.epingle) {
                const tag = el('span', 'annonce-epingle-tag');
                const epingle = el('span', '', '📌');
                epingle.setAttribute('aria-hidden', 'true');
                tag.append(epingle, document.createTextNode(' Épinglée'));
                resume.append(tag);
            }
            if (a.archivee && !a.brouillon) resume.append(el('span', 'annonce-tag annonce-tag-archive', 'Archivée'));
            resume.append(el('span', 'annonce-replie-titre', a.titre), el('time', 'annonce-date', dateFr(a.creeLe)));
            const corps = el('div', 'annonce-replie-corps');
            const texteAnnonce = el('p', 'annonce-texte');
            remplirTexteAvecLiens(texteAnnonce, a.texte);
            corps.append(texteAnnonce);

            const actions = el('div', 'annonce-actions');
            // Publier, épingler, archiver et modifier demandent le droit de publier (même règle côté base).
            // Supprimer ses propres annonces reste possible à tout auteur.
            const apresAction = async () => { await rafraichirEtRemplir(); rouvrirMonAnnonce(a.id); };
            if (peutPublier) {
                if (a.brouillon) {
                    actions.append(boutonPublierAnnonce(a, apresAction));
                } else {
                    actions.append(boutonEpinglerAnnonce(a, apresAction));
                    actions.append(boutonArchiverAnnonce(a, apresAction));
                }
                const btnEditer = el('button', 'compte-btn discret annonce-editer', 'Modifier');
                btnEditer.type = 'button';
                btnEditer.addEventListener('click', () => activerEditionAnnonce(carte, a, apresAction));
                actions.append(btnEditer);
            }
            actions.append(boutonSupprimerAnnonce(a, rafraichirEtRemplir));
            corps.append(actions);
            // Auteur de l’annonce : liste des membres qui ont réagi (fonction reacteurs_annonce).
            corps.append(zoneReacteursCompte(a));
            // Réponses reçues et formulaire pour répondre.
            if (ETAT.reponsesDispo) {
                const listeRep = ETAT.reponses[a.id] || [];
                corps.append(zoneReponsesAnnonce({
                    annonceId: a.id,
                    reponses: listeRep,
                    connecte: true,
                    peutSupprimer: r => !!(ETAT.compte && (r.auteurId === ETAT.compte.id || estModerateur(ETAT.compte))),
                    onEnvoyer: async texte => {
                        const c = sb();
                        if (!c || !ETAT.compte) return false;
                        const r = await c.from('annonce_reponses').insert({ annonce_id: a.id, auteur_id: ETAT.compte.id, texte });
                        if (r.error) return false;
                        await rafraichirEtRemplir();
                        rouvrirMonAnnonce(a.id);
                        return true;
                    },
                    onSupprimer: async rep => {
                        const c = sb();
                        if (!c) return false;
                        const r = await c.from('annonce_reponses').delete().eq('id', rep.id);
                        if (r.error) return false;
                        await rafraichirEtRemplir();
                        rouvrirMonAnnonce(a.id);
                        return true;
                    }
                }));
            }
            carte.append(resume, corps);
            zone.append(carte);
        });
    }

    async function rafraichirEtRemplir() {
        const etat = await rafraichirDonnees();
        if (etat === 'connecte') remplirTableauDeBord();
        else afficherVue('auth');
    }

    // ===== Modération =====
    function messageMod(texte, estErreur) {
        let zone = $('mod-message-global');
        if (!zone) {
            zone = el('p', 'compte-succes', '');
            zone.id = 'mod-message-global';
            zone.hidden = true;
            const bloc = $('bloc-moderation');
            if (!bloc) return;
            bloc.insertBefore(zone, bloc.children[1] || null);
        }
        clearTimeout(minuteurMod);
        zone.setAttribute('role', estErreur ? 'alert' : 'status');
        zone.classList.toggle('est-erreur', !!estErreur);
        if (estErreur) {
            zone.textContent = texte;
            zone.hidden = false;
        } else {
            minuteurMod = afficherSucces(zone, texte, minuteurMod);
        }
        // Le message est collant en tête du bloc (CSS) : il reste visible pendant qu'on modifie plus bas, sans faire sauter la page.
    }

    // Texte d'erreur renvoyé par une Edge Function ({ erreur, message }).
    function erreurFonction(r, defaut) {
        const d = r && r.donnees;
        if (d && typeof d.message === 'string' && d.message) return d.message;
        if (r && r.statut === 401) return 'Ta session a expiré. Reconnecte-toi.';
        return defaut;
    }

    // Rouvre un bloc replié de la modération (texte, FAQ, compte, membre officiel) après un enregistrement
    // et le ramène à l'écran sans faire sauter la page.
    function rouvrirBlocMod(selecteur, id) {
        const bloc = [...document.querySelectorAll(selecteur)].find(x => x.dataset.id === id);
        if (!bloc) return;
        const groupe = bloc.closest('details.mod-groupe');
        if (groupe) groupe.open = true;
        bloc.open = true;
        try { bloc.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }

    function rendreModeration() {
        const zone = $('moderation-comptes');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.comptesModOk) {
            zone.append(el('p', 'compte-vide', 'Lecture des comptes impossible pour le moment. Recharge la page ou reconnecte-toi.'));
        } else if (!ETAT.comptesMod.length) {
            zone.append(el('p', 'compte-vide', 'Aucun compte pour le moment.'));
        }
        ETAT.comptesMod.forEach(c => {
            const bloc = el('details', 'mod-compte mod-compte-replie');
            bloc.dataset.id = c.id;

            // En-tête replié : nom, rôle, e-mail, Discord. Un clic ouvre la fiche complète du compte.
            const resume = el('summary', '');
            resume.append(el('strong', '', c.nom), el('span', 'badge-compte role-' + c.role, LIBELLE_ROLE[c.role] || c.role));
            if (c.email) resume.append(el('span', 'mod-email', c.email));
            if (c.discordNom) {
                const rolesDiscord = Array.isArray(c.discordRoles) ? c.discordRoles : [];
                resume.append(el('span', 'mod-discord', 'Discord : @' + c.discordNom + (rolesDiscord.length ? ' · ' + rolesDiscord.join(', ') : '')));
            }
            if (Array.isArray(c.permissions) && c.permissions.length) {
                resume.append(el('span', 'mod-email', 'Droits en plus : ' + c.permissions.map(p => (PERMISSIONS.find(x => x.cle === p) || {}).libelle || p).join(', ')));
            }
            if (ETAT.compte && c.id === ETAT.compte.id) resume.append(el('span', 'mod-moi', 'toi'));
            const btnSupprimer = el('button', 'compte-btn danger mod-btn-gauche', 'Supprimer le compte');
            btnSupprimer.type = 'button';
            const corps = el('div', 'mod-compte-corps');
            bloc.append(resume);

            const champs = el('div', 'mod-champs');

            // Permissions accordées à la main, en plus des droits du rôle.
            const permsCochees = Array.isArray(c.permissions) ? c.permissions : [];
            const blocPerms = el('fieldset', 'mod-perms');
            blocPerms.append(el('legend', '', 'Droits en plus du rôle'));
            blocPerms.append(el('p', 'compte-indice', 'Le rôle donne déjà certains droits. Coche des droits en plus pour ce compte (exemple : « Agenda » pour un secrétaire de séance).'));
            const casesPerms = el('div', 'mod-perms-cases');
            PERMISSIONS.forEach(p => {
                const lab = el('label', 'mod-perms-case');
                const casePerm = el('input');
                casePerm.type = 'checkbox';
                casePerm.value = p.cle;
                casePerm.checked = permsCochees.includes(p.cle);
                lab.append(casePerm, document.createTextNode(p.libelle));
                casesPerms.append(lab);
            });
            blocPerms.append(casesPerms);

            // Rôle : « Automatique » suit Discord ; un rôle choisi à la main reste en place.
            const labRole = el('label', '', 'Rôle');
            const selRole = el('select');
            const choixRoles = [
                { valeur: 'auto', libelle: 'Automatique (selon Discord)' },
                { valeur: 'visiteur', libelle: LIBELLE_ROLE.visiteur },
                { valeur: 'membre', libelle: LIBELLE_ROLE.membre },
                { valeur: 'bureau', libelle: LIBELLE_ROLE.bureau },
                { valeur: 'depute', libelle: LIBELLE_ROLE.depute },
                { valeur: 'president', libelle: LIBELLE_ROLE.president },
                { valeur: 'moderateur', libelle: LIBELLE_ROLE.moderateur }
            ];
            const roleChoisi = (!c.roleManuel && c.roleDiscord && c.role === c.roleDiscord) ? 'auto' : c.role;
            choixRoles.forEach(ch => {
                const option = el('option', '', ch.libelle);
                option.value = ch.valeur;
                if (ch.valeur === roleChoisi) option.selected = true;
                selRole.append(option);
            });
            labRole.append(selRole);

            const labFiche = el('label', '', 'Fiche « Nos membres »');
            const selFiche = el('select');
            const optAucune = el('option', '', 'Aucune (membre du site)');
            optAucune.value = '';
            selFiche.append(optAucune);
            ETAT.fiches.forEach(f => {
                const option = el('option', '', f);
                option.value = f;
                if (c.fiche === f) option.selected = true;
                selFiche.append(option);
            });
            labFiche.append(selFiche);

            const labBio = el('label', 'mod-bio-bloc', 'Bio');
            const zoneBio = el('textarea');
            zoneBio.rows = 3;
            zoneBio.maxLength = 400;
            zoneBio.value = c.bio || '';
            const compteur = el('span', 'compte-indice', (c.bio || '').length + ' / 400 caractères');
            zoneBio.addEventListener('input', () => { compteur.textContent = zoneBio.value.length + ' / 400 caractères'; });
            labBio.append(zoneBio, compteur);

            champs.append(labRole, labFiche, blocPerms, labBio);

            // Zone qui affiche le mot de passe temporaire après une réinitialisation.
            const zoneMdp = el('p', 'mod-mdp');
            zoneMdp.hidden = true;

            const actions = el('div', 'mod-actions');
            const btnMdp = el('button', 'compte-btn discret', 'Réinitialiser le mot de passe');
            btnMdp.type = 'button';
            // Sans adresse e-mail (compte Discord qui n'a pas encore ajouté la sienne), un mot de passe ne permet pas de se connecter : bouton inutile.
            if (!c.email) btnMdp.hidden = true;
            const btnEnregistrer = el('button', 'compte-btn primaire', 'Enregistrer');
            btnEnregistrer.type = 'button';
            actions.append(btnMdp, btnEnregistrer);

            btnMdp.addEventListener('click', async () => {
                if (!window.confirm('Donner un nouveau mot de passe à « ' + c.nom + ' » ? Son ancien mot de passe ne marchera plus.')) return;
                btnMdp.disabled = true;
                const r = await appelFonction('moderation', { action: 'mot_de_passe', userId: c.id });
                btnMdp.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Réinitialisation impossible.'), true);
                const mdp = r.donnees && r.donnees.motDePasse;
                if (!mdp) return messageMod('Réinitialisation impossible.', true);
                zoneMdp.textContent = '';
                zoneMdp.append(
                    el('strong', '', 'Nouveau mot de passe : '),
                    el('code', 'mod-mdp-code', mdp),
                    el('span', '', ' À donner à ' + c.nom + (c.email ? ' avec son e-mail ' + c.email : '') + '. Cette personne pourra le changer dans « Mon compte », bloc « Mot de passe ». L’ancien mot de passe ne marche plus.')
                );
                zoneMdp.hidden = false;
                zoneMdp.scrollIntoView({ block: 'nearest' });
            });

            btnEnregistrer.addEventListener('click', async () => {
                btnEnregistrer.disabled = true;
                const permissions = [...blocPerms.querySelectorAll('input[type="checkbox"]:checked')].map(x => x.value);
                const r = await appelFonction('moderation', {
                    action: 'maj',
                    userId: c.id,
                    role: selRole.value,
                    permissions,
                    fiche: selFiche.value || null,
                    bio: zoneBio.value
                });
                btnEnregistrer.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Enregistrement impossible.'), true);
                await rafraichirEtRemplir();
                rouvrirBlocMod('#moderation-comptes details.mod-compte-replie', c.id);
                messageMod('Compte « ' + c.nom + ' » enregistré.');
            });

            btnSupprimer.addEventListener('click', async () => {
                const moi = ETAT.compte && ETAT.compte.id === c.id;
                if (!window.confirm('Supprimer définitivement le compte « ' + c.nom + ' » ?')) return;
                btnSupprimer.disabled = true;
                const r = await appelFonction('moderation', { action: 'supprimer', userId: c.id });
                btnSupprimer.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Suppression impossible.'), true);
                if (moi) {
                    const cl = sb();
                    if (cl) await cl.auth.signOut();
                    ETAT.compte = null;
                    ETAT.annonces = [];
                    ETAT.comptesMod = [];
                    $('form-profil').reset();
                    $('form-email').reset();
                    $('form-mot-de-passe').reset();
                    masquer($('erreur-email'));
                    masquer($('erreur-suppression'));
                    afficherVue('auth');
                    appliquerDiscord();
                    return;
                }
                await rafraichirEtRemplir();
                messageMod('Compte « ' + c.nom + ' » supprimé.');
            });

            actions.prepend(btnSupprimer);
            corps.append(champs, actions, zoneMdp);
            bloc.append(corps);
            zone.append(bloc);
        });

        // Toutes les annonces (suppression par le modérateur)
        const zoneAnnonces = $('moderation-annonces');
        if (zoneAnnonces) {
            zoneAnnonces.textContent = '';
            if (!ETAT.annonces.length) {
                zoneAnnonces.append(el('p', 'compte-vide', 'Aucune annonce.'));
            }
            ETAT.annonces.forEach(a => {
                const carte = carteAnnonce(a, true);
                const actions = el('div', 'annonce-actions');
                if (!a.brouillon) {
                    // Épingle : ceux qui peuvent publier ; archive : l'auteur ou un modérateur (la fonction serveur applique la même règle).
                    if (peutPublierAnnonces(ETAT.compte)) {
                        actions.append(boutonEpinglerAnnonce(a, async () => { await rafraichirEtRemplir(); messageMod(a.epingle ? 'Annonce désépinglée.' : 'Annonce épinglée.'); }));
                    }
                    actions.append(boutonArchiverAnnonce(a, async () => { await rafraichirEtRemplir(); messageMod(a.archivee ? 'Annonce désarchivée.' : 'Annonce archivée.'); }));
                }
                actions.append(boutonSupprimerAnnonce(a, async () => { await rafraichirEtRemplir(); messageMod('Annonce supprimée.'); }));
                carte.append(actions);
                zoneAnnonces.append(carte);
            });
        }

        rendreDemandesModeration();
        rendreIdeesModeration();
        rendreMembresModeration();
        rendreContenusModeration();
        rendreJournalModeration();
        majNbMod();
    }

    // ===== Modération : membres officiels (Bureau et « Nos membres ») =====
    function lireEntier(valeur, defaut) {
        const n = parseInt(String(valeur).trim(), 10);
        return Number.isFinite(n) && n >= 0 && n <= 9999 ? n : defaut;
    }

    // Champs d'une carte officielle (création ou modification).
    function champsMembre(m) {
        const champs = el('div', 'mod-champs');
        const ajouter = (libelle, valeur, options) => {
            const o = options || {};
            const lab = el('label', o.large ? 'mod-champ-large' : '', libelle);
            let champ;
            if (o.select) {
                champ = el('select');
                o.select.forEach(choix => {
                    const option = el('option', '', choix.libelle);
                    option.value = choix.valeur;
                    if (choix.valeur === valeur) option.selected = true;
                    champ.append(option);
                });
            } else if (o.zone) {
                champ = el('textarea');
                champ.rows = o.rows || 3;
                if (o.max) champ.maxLength = o.max;
                champ.value = valeur || '';
            } else {
                champ = el('input');
                champ.type = 'text';
                if (o.max) champ.maxLength = o.max;
                champ.value = valeur || '';
            }
            if (o.placeholder) champ.placeholder = o.placeholder;
            lab.append(champ);
            champs.append(lab);
            return champ;
        };
        const nom = ajouter('Nom affiché', m.nom, { max: 40 });
        const badge = ajouter('Badge (rôle court)', m.badge, { max: 30, placeholder: 'Exemple : Député' });
        const titre = ajouter('Rôle détaillé (modale)', m.titre, { max: 80, large: true });
        const fiche = ajouter('Fiche « Nos membres » reliée (facultative)', m.fiche || '', { max: 40, placeholder: 'Exemple : Manfoo' });
        const style = ajouter('Style du badge', m.style || 'normal', { select: [
            { valeur: 'normal', libelle: 'Normal (rouge clair)' },
            { valeur: 'bureau', libelle: 'Bureau (vert)' },
            { valeur: 'president', libelle: 'Président du groupe SEC (rouge)' }
        ] });
        const ordre = ajouter('Ordre d’affichage', String(m.ordre === undefined ? 0 : m.ordre), { max: 4 });
        ordre.inputMode = 'numeric';
        const depuis = ajouter('Date « depuis » (Bureau seulement)', m.depuis || '', { max: 30, placeholder: 'Exemple : 4 nov. 2026' });
        const photoUrl = ajouter('Adresse de la photo (https://, facultative)', m.photoUrl || '', { max: 500, large: true, placeholder: 'https://…' });
        const description = ajouter('Description (modale)', m.description, { zone: true, rows: 3, max: 400, large: true });
        const cases = el('div', 'mod-cases mod-champ-large');
        const labBureau = el('label', 'compte-case');
        const caseBureau = el('input');
        caseBureau.type = 'checkbox';
        caseBureau.checked = !!m.estBureau;
        labBureau.append(caseBureau, document.createTextNode('Membre du Bureau (section « Le Bureau »)'));
        const labActif = el('label', 'compte-case');
        const caseActif = el('input');
        caseActif.type = 'checkbox';
        caseActif.checked = m.actif === undefined ? true : !!m.actif;
        labActif.append(caseActif, document.createTextNode('Visible sur le site (décoche pour masquer)'));
        cases.append(labBureau, labActif);
        champs.append(cases);
        return {
            champs,
            lire: () => ({
                nom: nom.value,
                fiche: fiche.value.trim() || null,
                badge: badge.value,
                titre: titre.value,
                description: description.value,
                style: style.value,
                photoUrl: photoUrl.value.trim(),
                estBureau: caseBureau.checked,
                actif: caseActif.checked,
                depuis: depuis.value,
                ordre: lireEntier(ordre.value, 0)
            })
        };
    }

    function rendreMembresModeration() {
        const zone = $('moderation-membres');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.membresOk) {
            zone.append(el('p', 'compte-vide', 'Liste des membres officiels indisponible. Vérifie que la fonction « moderation » a été redéployée et que le script beta/supabase/schema.sql a été relancé dans Supabase.'));
            return;
        }
        const liste = ETAT.membresOfficiels || [];
        if (!liste.length) zone.append(el('p', 'compte-vide', 'Aucune carte enregistrée : la section « Le Bureau » est masquée et « Nos membres » n’affiche que les membres du site. Ajoute une carte ci-dessous.'));
        liste.forEach(m => {
            const bloc = el('details', 'mod-compte mod-compte-replie');
            bloc.dataset.id = m.id;
            // En-tête replié : nom, badge, statut. Un clic ouvre la fiche complète du membre.
            const resume = el('summary', '');
            resume.append(el('strong', '', m.nom), el('span', 'badge-compte role-' + (m.estBureau ? 'bureau' : 'membre'), m.badge || 'Membre'));
            if (m.estBureau) resume.append(el('span', 'mod-moi', 'Bureau'));
            if (!m.actif) resume.append(el('span', 'mod-email', 'Masqué'));
            resume.append(el('span', 'mod-email', 'Ordre ' + (Number(m.ordre) || 0) + (m.fiche ? ' · Fiche : ' + m.fiche : ' · sans fiche')));
            bloc.append(resume);

            const btnSupprimer = el('button', 'compte-btn danger mod-btn-gauche', 'Retirer');
            btnSupprimer.type = 'button';
            const corps = el('div', 'mod-compte-corps');

            const formulaire = champsMembre(m);
            const actions = el('div', 'mod-actions');
            const btnEnregistrer = el('button', 'compte-btn primaire', 'Enregistrer');
            btnEnregistrer.type = 'button';
            actions.append(btnSupprimer, btnEnregistrer);

            btnEnregistrer.addEventListener('click', async () => {
                btnEnregistrer.disabled = true;
                const valeurs = formulaire.lire();
                const r = await appelFonction('moderation', Object.assign({ action: 'membre_maj', id: m.id }, valeurs));
                btnEnregistrer.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Enregistrement impossible.'), true);
                await rafraichirEtRemplir();
                rouvrirBlocMod('#moderation-membres details.mod-compte-replie', m.id);
                messageMod('Membre officiel « ' + (valeurs.nom || m.nom) + ' » enregistré.');
            });

            btnSupprimer.addEventListener('click', async () => {
                if (!window.confirm('Retirer « ' + m.nom + ' » des membres officiels ?' + (m.estBureau ? ' Sa carte du Bureau sera aussi retirée du site.' : ''))) return;
                btnSupprimer.disabled = true;
                const r = await appelFonction('moderation', { action: 'membre_supprimer', id: m.id });
                btnSupprimer.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Suppression impossible.'), true);
                await rafraichirEtRemplir();
                messageMod('Membre officiel « ' + m.nom + ' » retiré.');
            });

            corps.append(formulaire.champs, actions);
            bloc.append(corps);
            zone.append(bloc);
        });

        // Ajout d'un membre officiel
        const details = el('details', 'mod-ajout');
        details.append(el('summary', '', '+ Ajouter un membre officiel'));
        const ordreSuivant = liste.length ? Math.max(...liste.map(x => Number(x.ordre) || 0)) + 1 : 1;
        const formulaireAjout = champsMembre({ nom: '', badge: 'Membre', style: 'normal', ordre: ordreSuivant, actif: true });
        const btnAjouter = el('button', 'compte-btn primaire', 'Ajouter');
        btnAjouter.type = 'button';
        btnAjouter.addEventListener('click', async () => {
            btnAjouter.disabled = true;
            const valeurs = formulaireAjout.lire();
            const r = await appelFonction('moderation', Object.assign({ action: 'membre_creer' }, valeurs));
            btnAjouter.disabled = false;
            if (!r.ok) return messageMod(erreurFonction(r, 'Ajout impossible.'), true);
            await rafraichirEtRemplir();
            messageMod('Membre officiel « ' + (valeurs.nom || '') + ' » ajouté.');
        });
        details.append(formulaireAjout.champs, btnAjouter);
        zone.append(details);
    }

    // ===== Modération : FAQ et textes de l'accueil (table contenus) =====
    // Libellé d'un contenu dans « Modération » : la question, ou le titre admin du texte.
    function libelleContenu(c) {
        return c.titre || c.cle || (c.type === 'faq' ? 'Question' : 'Texte');
    }

    // Aperçu du rendu sur le site : un paragraphe par bloc, adresses http(s) cliquables.
    function apercuContenu(texte, zone) {
        zone.textContent = '';
        const morceaux = paragraphesTexte(texte);
        if (!morceaux.length) {
            zone.append(el('p', 'mod-apercu-vide', 'Aperçu vide.'));
            return;
        }
        morceaux.forEach(t => {
            const p = el('p');
            // *mot* : dans un titre de section, le mot entre astérisques est mis en couleur sur le site.
            t.split(/(\*[^*]+\*)/).forEach(m => {
                if (!m) return;
                if (m.length > 2 && m[0] === '*' && m[m.length - 1] === '*') p.append(el('strong', '', m.slice(1, -1)));
                else remplirTexteAvecLiens(p, m);
            });
            zone.append(p);
        });
    }

    // Carte d'un contenu : question fréquente (modifiable, supprimable) ou texte de l'accueil (sans suppression).
    // Le bloc est toujours dans un <details> replié : le résumé du bloc sert d'en-tête.
    function carteContenu(c, nouveau) {
        const estFaq = c.type === 'faq';
        const estNouveau = !!nouveau;
        const bloc = el('div', 'mod-compte');

        const champs = el('div', 'mod-champs');
        const labTitre = el('label', 'mod-champ-large', estFaq ? 'Question' : 'Libellé dans « Modération » (réservé aux modérateurs)');
        const champTitre = el('input');
        champTitre.type = 'text';
        champTitre.maxLength = 200;
        champTitre.value = c.titre || '';
        labTitre.append(champTitre);

        const labTexte = el('label', 'mod-champ-large', 'Texte (une ligne vide sépare deux paragraphes)');
        const champTexte = el('textarea');
        champTexte.rows = estFaq ? 4 : 3;
        champTexte.maxLength = 4000;
        champTexte.value = c.texte || '';
        const compteur = el('span', 'compte-indice', (c.texte || '').length + ' / 4000 caractères');
        champTexte.addEventListener('input', () => { compteur.textContent = champTexte.value.length + ' / 4000 caractères'; });
        labTexte.append(champTexte, compteur);
        champs.append(labTitre, labTexte);

        let champIcone = null, champOrdre = null;
        if (estFaq) {
            const labIcone = el('label', '', 'Icône (emoji, facultative)');
            champIcone = el('input');
            champIcone.type = 'text';
            champIcone.maxLength = 12;
            champIcone.value = c.icone || '';
            labIcone.append(champIcone);
            const labOrdre = el('label', '', 'Ordre d’affichage');
            champOrdre = el('input');
            champOrdre.type = 'text';
            champOrdre.maxLength = 4;
            champOrdre.inputMode = 'numeric';
            champOrdre.value = String(c.ordre === undefined ? 0 : c.ordre);
            labOrdre.append(champOrdre);
            champs.append(labIcone, labOrdre);
        }

        const cases = el('div', 'mod-cases mod-champ-large');
        const labBrouillon = el('label', 'compte-case');
        const caseBrouillon = el('input');
        caseBrouillon.type = 'checkbox';
        caseBrouillon.checked = !!c.brouillon;
        labBrouillon.append(caseBrouillon, document.createTextNode('Brouillon (caché sur le site)')) ;
        cases.append(labBrouillon);
        champs.append(cases);

        const apercu = el('div', 'mod-apercu');
        apercu.append(el('span', 'mod-apercu-titre', 'Aperçu sur le site'));
        const apercuZone = el('div', 'mod-apercu-zone');
        apercu.append(apercuZone);
        apercuContenu(c.texte, apercuZone);
        champTexte.addEventListener('input', () => apercuContenu(champTexte.value, apercuZone));

        const actions = el('div', 'mod-actions');
        const btnEnregistrer = el('button', 'compte-btn primaire', estNouveau ? 'Ajouter' : 'Enregistrer');
        btnEnregistrer.type = 'button';
        actions.append(btnEnregistrer);
        let btnSupprimer = null;
        if (estFaq && !estNouveau) {
            btnSupprimer = el('button', 'compte-btn danger', 'Supprimer');
            btnSupprimer.type = 'button';
            actions.append(btnSupprimer);
        }

        btnEnregistrer.addEventListener('click', async () => {
            btnEnregistrer.disabled = true;
            const corps = {
                action: estNouveau ? 'contenu_creer' : 'contenu_maj',
                titre: champTitre.value,
                texte: champTexte.value,
                brouillon: caseBrouillon.checked
            };
            if (!estNouveau) corps.id = c.id;
            if (estFaq) {
                corps.icone = champIcone.value;
                corps.ordre = lireEntier(champOrdre.value, Number(c.ordre) || 0);
            }
            const r = await appelFonction('moderation', corps);
            btnEnregistrer.disabled = false;
            if (!r.ok) return messageMod(erreurFonction(r, 'Enregistrement impossible.'), true);
            await rafraichirEtRemplir();
            if (!estNouveau) rouvrirBlocMod('#moderation-contenus details.mod-texte', c.id);
            messageMod(estNouveau ? 'Question fréquente ajoutée.' : (estFaq ? 'Question fréquente enregistrée.' : 'Texte enregistré.'));
        });

        if (btnSupprimer) {
            btnSupprimer.addEventListener('click', async () => {
                if (!window.confirm('Supprimer la question « ' + c.titre + ' » ?')) return;
                btnSupprimer.disabled = true;
                const r = await appelFonction('moderation', { action: 'contenu_supprimer', id: c.id });
                btnSupprimer.disabled = false;
                if (!r.ok) return messageMod(erreurFonction(r, 'Suppression impossible.'), true);
                await rafraichirEtRemplir();
                messageMod('Question fréquente supprimée.');
            });
        }

        bloc.append(champs, apercu, actions);
        return bloc;
    }

    // Texte comparable pour la recherche : minuscules et sans accents.
    function texteSansAccents(texte) {
        return String(texte || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    // Regroupement des textes de l'accueil par zone de la page (d'après le début de la clé).
    const GROUPES_TEXTES = [
        { test: /^hero($|_)/, libelle: 'Accueil (haut de page)' },
        { test: /^(presentation|about_titre|stat_|groupe_sec)/, libelle: 'Présentation et chiffres clés' },
        { test: /^bureau_/, libelle: 'Section « Le Bureau »' },
        { test: /^assemblee_/, libelle: 'Section « Assemblée »' },
        { test: /^textes_/, libelle: 'Section « Textes déposés »' },
        { test: /^votes_/, libelle: 'Section « Votes »' },
        { test: /^agenda_/, libelle: 'Section « Agenda »' },
        { test: /^manifeste_/, libelle: 'Section « Manifeste »' },
        { test: /^faq_/, libelle: 'Section « FAQ »' },
        { test: /^membres_/, libelle: 'Section « Membres »' },
        { test: /^presse_/, libelle: 'Section « Presse »' },
        { test: /^(annonces|sondages)_/, libelle: 'Annonces et sondages' },
        { test: /^cta_/, libelle: 'Bas de page' }
    ];
    function groupeTexte(c) {
        const cle = String(c.cle || '');
        const groupe = GROUPES_TEXTES.find(g => g.test.test(cle));
        return groupe ? groupe.libelle : 'Autres textes';
    }

    // Bloc replié d'un texte ou d'une question FAQ : résumé (libellé, pastille, extrait) et fiche complète.
    function blocContenuReplie(c) {
        const details = el('details', 'mod-texte');
        details.dataset.id = c.id || '';
        const resume = el('summary', '');
        resume.append(el('strong', '', libelleContenu(c)));
        if (c.brouillon) resume.append(el('span', 'mod-moi', 'Brouillon'));
        const extrait = paragraphesTexte(c.texte).join(' ');
        if (extrait) resume.append(el('span', 'mod-texte-extrait', extrait.length > 90 ? extrait.slice(0, 90) + '…' : extrait));
        details.append(resume, carteContenu(c, false));
        return details;
    }

    function rendreContenusModeration() {
        const zone = $('moderation-contenus');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.contenusOk) {
            zone.append(el('p', 'compte-vide', 'Liste de la FAQ et des textes indisponible. Vérifie que la fonction « moderation » a été redéployée et que le script beta/supabase/schema.sql a été relancé dans Supabase.'));
            return;
        }
        const liste = ETAT.contenus || [];
        const textes = liste.filter(c => c.type === 'texte');
        const faq = liste.filter(c => c.type === 'faq');

        // --- Textes de l'accueil : recherche + groupes repliés par zone de la page ---
        zone.append(el('h4', 'mod-contenus-titre', 'Textes de l’accueil (' + textes.length + ')'));
        if (!textes.length) {
            zone.append(el('p', 'compte-vide', 'Aucun texte enregistré.'));
        } else {
            const barre = el('div', 'mod-recherche');
            const champRecherche = el('input');
            champRecherche.type = 'search';
            champRecherche.placeholder = 'Rechercher un texte (libellé ou contenu)';
            champRecherche.setAttribute('aria-label', 'Rechercher un texte de l’accueil');
            barre.append(champRecherche);
            zone.append(barre);
            const aucun = el('p', 'compte-vide', 'Aucun texte ne correspond à la recherche.');
            aucun.hidden = true;
            zone.append(aucun);

            const groupes = new Map();
            textes.forEach(c => {
                const nom = groupeTexte(c);
                if (!groupes.has(nom)) groupes.set(nom, []);
                groupes.get(nom).push(c);
            });
            const ordre = GROUPES_TEXTES.map(g => g.libelle).concat(['Autres textes']);
            const blocsGroupes = [];
            ordre.forEach(nom => {
                const items = groupes.get(nom);
                if (!items || !items.length) return;
                const groupe = el('details', 'mod-groupe');
                groupe.dataset.groupe = nom;
                const resume = el('summary', '');
                resume.append(el('strong', '', nom), el('span', 'mod-groupe-nb', items.length + (items.length > 1 ? ' textes' : ' texte')));
                groupe.append(resume);
                items.forEach(c => {
                    const bloc = blocContenuReplie(c);
                    bloc.dataset.recherche = texteSansAccents(libelleContenu(c) + ' ' + c.cle + ' ' + c.texte);
                    groupe.append(bloc);
                });
                blocsGroupes.push(groupe);
                zone.append(groupe);
            });

            // Recherche : ouvre les groupes qui contiennent un résultat et masque les autres textes.
            champRecherche.addEventListener('input', () => {
                const q = texteSansAccents(champRecherche.value.trim());
                let total = 0;
                blocsGroupes.forEach(groupe => {
                    let visibles = 0;
                    groupe.querySelectorAll('details.mod-texte').forEach(bloc => {
                        const trouve = !q || bloc.dataset.recherche.indexOf(q) !== -1;
                        bloc.hidden = !trouve;
                        if (!trouve) bloc.open = false;
                        if (trouve) visibles++;
                    });
                    groupe.hidden = !visibles;
                    groupe.open = !!q && visibles > 0;
                    const nb = groupe.querySelector('.mod-groupe-nb');
                    if (nb) nb.textContent = visibles + (visibles > 1 ? ' textes' : ' texte');
                    total += visibles;
                });
                aucun.hidden = total > 0;
            });
        }

        // --- Questions fréquentes : blocs repliés + ajout ---
        zone.append(el('h4', 'mod-contenus-titre', 'Questions fréquentes (' + faq.length + ')'));
        if (!faq.length) zone.append(el('p', 'compte-vide', 'Aucune question fréquente : la section FAQ est masquée sur le site.'));
        faq.forEach(c => zone.append(blocContenuReplie(c)));

        const details = el('details', 'mod-ajout');
        details.append(el('summary', '', '+ Ajouter une question fréquente'));
        const ordreSuivant = faq.length ? Math.max(...faq.map(x => Number(x.ordre) || 0)) + 1 : 1;
        details.append(carteContenu({ type: 'faq', titre: '', texte: '', icone: '', ordre: ordreSuivant, brouillon: false }, true));
        zone.append(details);
    }

    // ===== Modération : demandes de rôle ou de fiche =====
    function nomCompte(id) {
        const c = (ETAT.comptesMod || []).find(x => x.id === id);
        return c ? c.nom : 'Compte inconnu';
    }

    function rendreDemandesModeration() {
        const zone = $('moderation-demandes');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.demandesDispo) {
            zone.append(el('p', 'compte-vide', 'Lecture des demandes impossible pour le moment.'));
            return;
        }
        const demandes = ETAT.demandes || [];
        if (!demandes.length) {
            zone.append(el('p', 'compte-vide', 'Aucune demande pour le moment.'));
            return;
        }
        const enAttente = demandes.filter(d => d.statut === 'en_attente');
        const traitees = demandes.filter(d => d.statut !== 'en_attente');
        if (!enAttente.length) zone.append(el('p', 'compte-vide', 'Aucune demande en attente.'));
        enAttente.forEach(d => zone.append(carteDemandeModeration(d)));
        if (traitees.length) {
            const details = el('details', 'demandes-traitees');
            details.append(el('summary', '', 'Demandes traitées (' + traitees.length + ')'));
            traitees.forEach(d => details.append(carteDemandeModeration(d)));
            zone.append(details);
        }
    }

    function carteDemandeModeration(d) {
        const cible = (ETAT.comptesMod || []).find(x => x.id === d.userId);
        const bloc = el('div', 'mod-demande statut-' + d.statut);
        const tete = el('div', 'mod-demande-tete');
        tete.append(el('strong', '', cible ? cible.nom : 'Compte inconnu'), el('span', 'badge-compte role-' + (cible ? cible.role : 'visiteur'), cible ? (LIBELLE_ROLE[cible.role] || cible.role) : 'Visiteur'));
        if (cible && cible.fiche) tete.append(el('span', 'compte-puce-fiche', 'Fiche : ' + cible.fiche));
        if (cible && cible.email) tete.append(el('span', 'mod-email', cible.email));
        tete.append(el('time', 'annonce-date', dateFr(d.creeLe)));
        bloc.append(tete);
        const actuel = cible
            ? (d.type === 'fiche' ? (cible.fiche ? 'fiche « ' + cible.fiche + ' »' : 'aucune fiche') : 'rôle ' + (LIBELLE_ROLE[cible.role] || cible.role))
            : 'inconnu';
        const objet = el('p', 'mod-demande-objet');
        objet.append(el('strong', '', 'Demande : '), document.createTextNode(libelleDemande(d) + ' — actuellement ' + actuel));
        bloc.append(objet);
        if (d.message) bloc.append(el('p', 'demande-message', d.message));
        if (d.statut === 'en_attente') {
            const labelRep = el('label', '', 'Réponse au membre (facultative)');
            const champRep = el('input');
            champRep.type = 'text';
            champRep.maxLength = 300;
            champRep.placeholder = 'Ex. : C’est fait, bienvenue au bureau !';
            labelRep.append(champRep);
            const actions = el('div', 'mod-actions');
            const btnAccepter = el('button', 'compte-btn primaire', 'Accepter et appliquer');
            btnAccepter.type = 'button';
            const btnRefuser = el('button', 'compte-btn danger', 'Refuser');
            btnRefuser.type = 'button';
            actions.append(btnAccepter, btnRefuser);
            const zoneErreur = el('p', 'compte-erreur');
            zoneErreur.hidden = true;
            zoneErreur.setAttribute('role', 'alert');

            async function traiter(statut) {
                if (!cible) {
                    zoneErreur.textContent = 'Ce compte n’existe plus dans la liste de modération.';
                    zoneErreur.hidden = false;
                    return;
                }
                const reponse = champRep.value.trim();
                if (reponse.length > 300) {
                    zoneErreur.textContent = 'La réponse ne doit pas dépasser 300 caractères.';
                    zoneErreur.hidden = false;
                    return;
                }
                if (statut === 'acceptee') {
                    if (d.type === 'fiche' && !ETAT.fiches.includes(d.valeur)) {
                        zoneErreur.textContent = 'La fiche « ' + d.valeur + ' » n’existe plus. Refuse la demande ou crée la fiche d’abord.';
                        zoneErreur.hidden = false;
                        return;
                    }
                    if (d.type === 'fiche' && ETAT.comptesMod.some(x => x.id !== cible.id && x.fiche === d.valeur)) {
                        zoneErreur.textContent = 'La fiche « ' + d.valeur + ' » est déjà reliée à un autre compte.';
                        zoneErreur.hidden = false;
                        return;
                    }
                }
                btnAccepter.disabled = true;
                btnRefuser.disabled = true;
                const c = sb();
                if (!c) {
                    btnAccepter.disabled = false;
                    btnRefuser.disabled = false;
                    zoneErreur.textContent = 'Action impossible pour le moment.';
                    zoneErreur.hidden = false;
                    return;
                }
                if (statut === 'acceptee') {
                    // La fonction serveur « moderation » applique le rôle ou la fiche et garde les permissions.
                    const corps = { action: 'maj', userId: cible.id, permissions: Array.isArray(cible.permissions) ? cible.permissions : [] };
                    if (d.type === 'fiche') {
                        corps.fiche = d.valeur;
                        // On préserve le mode automatique Discord du rôle.
                        corps.role = (!cible.roleManuel && cible.roleDiscord && cible.role === cible.roleDiscord) ? 'auto' : cible.role;
                    } else {
                        corps.role = d.valeur;
                    }
                    const r = await appelFonction('moderation', corps);
                    if (!r.ok) {
                        btnAccepter.disabled = false;
                        btnRefuser.disabled = false;
                        zoneErreur.textContent = erreurFonction(r, 'Application impossible. Réessaie dans un instant.');
                        zoneErreur.hidden = false;
                        return;
                    }
                }
                const rMaj = await c.from('demandes_roles').update({
                    statut,
                    reponse: reponse || null,
                    traite_par: ETAT.compte.id,
                    traite_le: new Date().toISOString()
                }).eq('id', d.id).select('id');
                if (rMaj.error || !Array.isArray(rMaj.data) || !rMaj.data.length) {
                    btnAccepter.disabled = false;
                    btnRefuser.disabled = false;
                    zoneErreur.textContent = statut === 'acceptee'
                        ? 'Le rôle ou la fiche a été appliqué, mais la demande n’a pas pu être mise à jour. Recharge la page.'
                        : 'Mise à jour impossible. Réessaie dans un instant.';
                    zoneErreur.hidden = false;
                    return;
                }
                await rafraichirEtRemplir();
                messageMod(statut === 'acceptee' ? 'Demande acceptée et appliquée.' : 'Demande refusée.');
            }

            btnAccepter.addEventListener('click', () => traiter('acceptee'));
            btnRefuser.addEventListener('click', () => traiter('refusee'));
            bloc.append(labelRep, actions, zoneErreur);
        } else {
            const info = el('p', 'demande-reponse');
            info.append(el('strong', '', (LIBELLE_STATUT_DEMANDE[d.statut] || d.statut) + (d.traiteLe ? ' le ' + dateFr(d.traiteLe) : '') + (d.reponse ? ' — réponse : ' : '.')));
            if (d.reponse) info.append(document.createTextNode(d.reponse));
            bloc.append(info);
        }
        return bloc;
    }

    // ===== Modération : journal =====
    const ACTIONS_JOURNAL = {
        compte_modifie: 'Compte modifié', compte_supprime: 'Compte supprimé',
        membre_officiel_cree: 'Membre officiel ajouté', membre_officiel_modifie: 'Membre officiel modifié', membre_officiel_supprime: 'Membre officiel retiré',
        contenu_cree: 'FAQ ajoutée', contenu_modifie: 'Contenu modifié', contenu_supprime: 'FAQ supprimée'
    };
    function resumeJournal(j) {
        const d = j.details && typeof j.details === 'object' ? j.details : {};
        const morceaux = [];
        if (d.role && typeof d.role === 'object') morceaux.push('rôle : ' + (LIBELLE_ROLE[d.role.avant] || d.role.avant) + ' → ' + (LIBELLE_ROLE[d.role.apres] || d.role.apres));
        if (d.permissions && typeof d.permissions === 'object') {
            const apres = Array.isArray(d.permissions.apres) ? d.permissions.apres : [];
            morceaux.push('droits : ' + (apres.length ? apres.join(', ') : 'aucun droit en plus'));
        }
        if (d.fiche && typeof d.fiche === 'object') morceaux.push('fiche : ' + (d.fiche.avant || 'aucune') + ' → ' + (d.fiche.apres || 'aucune'));
        if (d.bio) morceaux.push('bio modifiée');
        if (d.mot_de_passe === 'reinitialise') morceaux.push('mot de passe réinitialisé');
        // Membres officiels et contenus : l'ancien et le nouveau contenu sont gardés dans details.avant / details.apres.
        const apresBloc = d.apres && typeof d.apres === 'object' ? d.apres : null;
        const avantBloc = d.avant && typeof d.avant === 'object' ? d.avant : null;
        const nomMembre = (apresBloc && apresBloc.nom) || (avantBloc && avantBloc.nom);
        if (nomMembre) {
            morceaux.push('membre : ' + nomMembre + (apresBloc && apresBloc.est_bureau ? ' (Bureau)' : ''));
            if (apresBloc) morceaux.push(apresBloc.actif === false ? 'masqué sur le site' : 'visible sur le site');
        } else {
            const titreContenu = (apresBloc && apresBloc.titre) || (avantBloc && avantBloc.titre);
            if (titreContenu) {
                morceaux.push((d.type === 'faq' ? 'question : ' : 'texte : ') + titreContenu);
                if (apresBloc) morceaux.push(apresBloc.brouillon ? 'brouillon' : 'publié');
            }
        }
        return morceaux.join(' · ');
    }
    // ===== Modération : boîte à idées =====
    // Les idées nouvelles sont ouvertes en haut ; les idées traitées sont repliées.
    // Chaque idée : statut, réponse visible par l’auteur, enregistrement et suppression.
    function rendreIdeesModeration() {
        const zone = $('moderation-idees');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.ideesDispo) {
            zone.append(el('p', 'compte-vide', 'Boîte à idées indisponible : relance le script SQL du site (table idees).'));
            return;
        }
        if (!ETAT.idees.length) {
            zone.append(el('p', 'compte-vide', 'Aucune idée envoyée pour le moment.'));
            return;
        }
        const creerCarte = i => {
            const repliee = i.statut !== 'nouvelle';
            const bloc = el(repliee ? 'details' : 'article', 'mod-idee' + (repliee ? ' mod-idee-repliee' : ''));
            bloc.dataset.id = i.id;
            const tete = el(repliee ? 'summary' : 'div', 'mod-idee-tete');
            tete.append(el('span', 'idee-statut idee-statut-' + i.statut, LIBELLE_STATUT_IDEE[i.statut] || i.statut));
            tete.append(el('strong', 'mod-idee-auteur', i.auteurId ? nomCompte(i.auteurId) : 'Auteur supprimé'));
            tete.append(el('time', 'annonce-date', dateHeureFr(i.creeLe)));
            const corps = el('div', 'mod-idee-corps');
            corps.append(el('p', 'idee-texte', i.texte));
            const champs = el('div', 'mod-idee-champs');
            const labStatut = document.createElement('label');
            labStatut.append(document.createTextNode('Statut '));
            const sel = el('select', 'mod-idee-statut');
            [['nouvelle', 'Nouvelle'], ['etudiee', 'À l’étude'], ['acceptee', 'Acceptée'], ['refusee', 'Refusée']].forEach(([v, l]) => {
                const o = el('option', '', l);
                o.value = v;
                sel.append(o);
            });
            sel.value = LIBELLE_STATUT_IDEE[i.statut] ? i.statut : 'nouvelle';
            labStatut.append(sel);
            const labRep = document.createElement('label');
            labRep.append(document.createTextNode('Réponse (facultative, visible par l’auteur)'));
            const rep = el('textarea', 'mod-idee-reponse');
            rep.rows = 2;
            rep.maxLength = 600;
            rep.placeholder = 'Explique la décision ou donne une suite à l’idée…';
            rep.value = i.reponse || '';
            labRep.append(rep);
            champs.append(labStatut, labRep);
            const actions = el('div', 'mod-idee-actions');
            const btnEnr = el('button', 'compte-btn primaire', 'Enregistrer');
            btnEnr.type = 'button';
            btnEnr.addEventListener('click', async () => {
                const texteRep = rep.value.trim();
                if (texteRep.length > 600) return messageMod('La réponse ne doit pas dépasser 600 caractères.', true);
                const statut = sel.value;
                const c = sb();
                if (!c) return messageMod('Enregistrement impossible.', true);
                btnEnr.disabled = true;
                const r = await c.from('idees').update({
                    statut,
                    reponse: texteRep || null,
                    traite_par: ETAT.compte ? ETAT.compte.id : null,
                    traite_le: new Date().toISOString()
                }).eq('id', i.id);
                btnEnr.disabled = false;
                if (r.error) return messageMod('Enregistrement impossible : relance le script SQL du site (table idees).', true);
                await rafraichirEtRemplir();
                if (statut !== 'nouvelle') rouvrirBlocMod('#moderation-idees details.mod-idee-repliee', i.id);
                messageMod('Idée enregistrée.');
            });
            const btnSuppr = el('button', 'compte-btn discret', 'Supprimer');
            btnSuppr.type = 'button';
            btnSuppr.addEventListener('click', async () => {
                if (!window.confirm('Supprimer définitivement cette idée ?')) return;
                const c = sb();
                if (!c) return messageMod('Suppression impossible.', true);
                btnSuppr.disabled = true;
                const r = await c.from('idees').delete().eq('id', i.id);
                btnSuppr.disabled = false;
                if (r.error) return messageMod('Suppression impossible : relance le script SQL du site (table idees).', true);
                await rafraichirEtRemplir();
                messageMod('Idée supprimée.');
            });
            actions.append(btnEnr, btnSuppr);
            corps.append(champs, actions);
            bloc.append(tete, corps);
            return bloc;
        };
        ETAT.idees.filter(i => i.statut === 'nouvelle').forEach(i => zone.append(creerCarte(i)));
        const traitees = ETAT.idees.filter(i => i.statut !== 'nouvelle');
        if (traitees.length) {
            zone.append(el('h4', 'mod-idees-titre', 'Idées traitées (' + traitees.length + ')'));
            traitees.forEach(i => zone.append(creerCarte(i)));
        }
    }

    function rendreJournalModeration() {
        const zone = $('journal-moderation');
        if (!zone) return;
        zone.textContent = '';
        if (!ETAT.journalOk) {
            zone.append(el('p', 'compte-vide', 'Lecture du journal impossible pour le moment.'));
            return;
        }
        if (!ETAT.journal.length) {
            zone.append(el('p', 'compte-vide', 'Aucune action enregistrée pour le moment.'));
            return;
        }
        const ul = el('ul', 'journal-liste');
        ETAT.journal.forEach(j => {
            const li = el('li', 'journal-item');
            const tete = el('div', 'journal-tete');
            tete.append(el('strong', '', ACTIONS_JOURNAL[j.action] || j.action), el('time', 'annonce-date', dateHeureFr(j.creeLe)));
            li.append(tete);
            // La cible n'est un compte que si elle correspond à un compte encore existant (sinon : membre officiel ou contenu).
            const cibleConnue = j.cible && (ETAT.comptesMod || []).some(x => x.id === j.cible);
            if (cibleConnue) li.append(el('p', 'journal-cible', 'Compte : ' + nomCompte(j.cible)));
            const resume = resumeJournal(j);
            if (resume) li.append(el('p', 'journal-details', resume));
            ul.append(li);
        });
        zone.append(ul);
    }

    // ===== Messages d'erreur de Supabase Auth =====
    function codeErreur(error) {
        return (error && (error.code || error.error_code || error.name)) || '';
    }

    function messageAuth(error, contexte) {
        const code = codeErreur(error);
        const texte = (error && error.message) || '';
        if (code === 'invalid_credentials' || /invalid login credentials/i.test(texte)) return 'E-mail ou mot de passe incorrect.';
        if (code === 'email_not_confirmed' || /email not confirmed/i.test(texte)) return 'Confirme d’abord ton adresse e-mail : ouvre le lien reçu par e-mail, puis reconnecte-toi.';
        if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already been registered/i.test(texte)) return 'Un compte existe déjà avec cet e-mail.';
        if (code === 'weak_password' || /password should be/i.test(texte)) return 'Le mot de passe doit faire au moins 8 caractères.';
        if (code === 'email_address_invalid' || /invalid email|unable to validate email/i.test(texte)) return 'Adresse e-mail invalide.';
        if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit/i.test(texte)) return 'Trop de tentatives. Réessaie dans quelques minutes.';
        if (code === 'signup_disabled') return 'La création de compte est désactivée pour le moment.';
        return contexte === 'inscription' ? 'Création impossible.' : 'Connexion impossible.';
    }

    // ===== Événements : connexion Discord =====
    $('btn-discord').addEventListener('click', async () => {
        const c = sb();
        if (!c) return afficherErreur($('message-discord'), 'Le service de comptes n’est pas disponible pour le moment.');
        try { sessionStorage.removeItem(CLE_LIAISON); } catch (e) {}
        masquer($('message-discord'));
        const { error } = await c.auth.signInWithOAuth({
            provider: FOURNISSEUR_DISCORD,
            options: { redirectTo: baseCompte() }
        });
        if (error) messageDiscord('erreur');
    });

    // ===== Événements : relier Discord à un compte existant =====
    $('btn-lier-discord').addEventListener('click', async () => {
        const c = sb();
        if (!c) return;
        try { sessionStorage.setItem(CLE_LIAISON, '1'); } catch (e) {}
        const { error } = await c.auth.linkIdentity({
            provider: FOURNISSEUR_DISCORD,
            options: { redirectTo: baseCompte() }
        });
        if (!error) return;
        try { sessionStorage.removeItem(CLE_LIAISON); } catch (e) {}
        const code = codeErreur(error);
        const texte = (error && error.message) || '';
        if (code === 'manual_linking_disabled' || /manual linking/i.test(texte)) return messageDiscord('liaison_desactivee');
        if (code === 'identity_already_exists' || code === 'user_already_exists' || /already/i.test(texte)) return messageDiscord('deja_lie');
        messageDiscord('erreur');
    });

    // ===== Événements : connexion / inscription =====
    $('form-connexion').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-connexion');
        const email = $('connexion-email').value.trim();
        const motDePasse = $('connexion-mdp').value;
        if (!email || !motDePasse) return afficherErreur(zoneErreur, 'Renseigne ton e-mail et ton mot de passe.');
        await avecBouton($('btn-connexion'), 'Connexion…', async () => {
            const c = sb();
            if (!c) return afficherErreur(zoneErreur, 'Le service de comptes n’est pas disponible pour le moment.');
            masquer(zoneErreur);
            const { error } = await c.auth.signInWithPassword({ email, password: motDePasse });
            if (error) return afficherErreur(zoneErreur, messageAuth(error, 'connexion'));
            $('form-connexion').reset();
            const etat = await rafraichirDonnees();
            if (etat !== 'connecte') return afficherVue(etat === 'indisponible' ? 'chargement' : 'auth');
            afficherVue('connecte');
            remplirTableauDeBord();
            app.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    $('form-inscription').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-inscription');
        const zoneSucces = $('succes-inscription');
        const nom = $('inscription-nom').value.trim();
        const email = $('inscription-email').value.trim();
        const motDePasse = $('inscription-mdp').value;
        if (nom.length < 2 || nom.length > 30) return afficherErreur(zoneErreur, 'Le nom affiché doit faire entre 2 et 30 caractères.');
        if (!email) return afficherErreur(zoneErreur, 'Renseigne une adresse e-mail.');
        if (motDePasse.length < 8) return afficherErreur(zoneErreur, 'Le mot de passe doit faire au moins 8 caractères.');
        await avecBouton($('btn-inscription'), 'Création…', async () => {
            const c = sb();
            if (!c) return afficherErreur(zoneErreur, 'Le service de comptes n’est pas disponible pour le moment.');
            masquer(zoneErreur);
            masquer(zoneSucces);
            const { data, error } = await c.auth.signUp({
                email,
                password: motDePasse,
                options: { data: { nom }, emailRedirectTo: baseCompte() }
            });
            if (error) return afficherErreur(zoneErreur, messageAuth(error, 'inscription'));
            $('form-inscription').reset();
            if (data && data.session) {
                // Confirmation d'e-mail désactivée : le compte est connecté tout de suite.
                const etat = await rafraichirDonnees();
                if (etat === 'connecte') {
                    afficherVue('connecte');
                    remplirTableauDeBord();
                    app.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    $('profil-bio').focus({ preventScroll: true });
                }
                return;
            }
            // Un e-mail de confirmation est envoyé par Supabase.
            zoneSucces.textContent = 'Compte créé. Ouvre l’e-mail envoyé à ' + email + ' et clique sur le lien de confirmation, puis reviens te connecter.';
            zoneSucces.hidden = false;
        });
    });

    // ===== Événements : déconnexion =====
    // Remet la page dans l’état « non connecté » (utilisé par la déconnexion simple, globale et la suppression du compte).
    function reinitialiserApresDeconnexion() {
        try {
            sessionStorage.removeItem(CLE_JETON);
            sessionStorage.removeItem(CLE_LIAISON);
        } catch (e) {}
        ETAT.compte = null;
        ETAT.annonces = [];
        ETAT.reponses = {};
        ETAT.reponsesDispo = false;
        ETAT.notifications = [];
        ETAT.notificationsDispo = false;
        ETAT.demandes = [];
        ETAT.demandesDispo = false;
        ETAT.mesEvenements = null;
        ETAT.comptesMod = [];
        ETAT.journal = [];
        ETAT.derniereConnexion = null;
        ETAT.onglet = 'profil';
        ETAT.demandeFormInit = false;
        $('form-profil').reset();
        $('form-email').reset();
        $('form-mot-de-passe').reset();
        masquer($('erreur-email'));
        masquer($('erreur-mdp'));
        masquer($('succes-mdp'));
        masquer($('erreur-suppression'));
        const parcours = $('compte-parcours');
        if (parcours) {
            parcours.hidden = true;
            parcours.textContent = '';
        }
    }

    $('btn-deconnexion').addEventListener('click', async () => {
        const c = sb();
        if (c) await c.auth.signOut();
        reinitialiserApresDeconnexion();
        masquer($('message-discord'));
        afficherVue('auth');
        appliquerDiscord();
        app.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // ===== Événements : profil (nom + bio) =====
    $('profil-bio').addEventListener('input', () => {
        $('bio-compteur').textContent = String($('profil-bio').value.length);
    });

    // ===== Photo de profil (Supabase Storage, bucket public « avatars », dossier <identifiant>/) =====
    const PHOTO_TAILLE_MAX = 2 * 1024 * 1024;      // 2 Mo dans le bucket
    const PHOTO_SOURCE_MAX = 15 * 1024 * 1024;     // 15 Mo pour une image à redimensionner
    const PHOTO_COTE = 512;                        // côté maxi après redimensionnement
    const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    let minuteurPhoto = null;

    function extensionPhoto(type) {
        if (type === 'image/webp') return 'webp';
        if (type === 'image/png') return 'png';
        if (type === 'image/gif') return 'gif';
        return 'jpg';
    }

    // Redimensionne une image (côté maxi 512 px) et la convertit en WebP (ou JPEG si WebP impossible).
    async function redimensionnerPhoto(fichier) {
        let source;
        let largeur, hauteur;
        if (typeof createImageBitmap === 'function') {
            try {
                source = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
            } catch (e) {
                source = await createImageBitmap(fichier);
            }
            largeur = source.width;
            hauteur = source.height;
        } else {
            const url = URL.createObjectURL(fichier);
            try {
                source = await new Promise((resoudre, rejeter) => {
                    const img = new Image();
                    img.onload = () => resoudre(img);
                    img.onerror = () => rejeter(new Error('image'));
                    img.src = url;
                });
            } finally {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            largeur = source.naturalWidth;
            hauteur = source.naturalHeight;
        }
        if (!largeur || !hauteur) throw new Error('image');
        const echelle = Math.min(1, PHOTO_COTE / Math.max(largeur, hauteur));
        const l = Math.max(1, Math.round(largeur * echelle));
        const h = Math.max(1, Math.round(hauteur * echelle));
        const toile = document.createElement('canvas');
        toile.width = l;
        toile.height = h;
        const ctx = toile.getContext('2d');
        ctx.drawImage(source, 0, 0, l, h);
        if (source && typeof source.close === 'function') source.close();

        const convertir = (type, qualite) => new Promise(resoudre => {
            try { toile.toBlob(resoudre, type, qualite); } catch (e) { resoudre(null); }
        });
        let blob = await convertir('image/webp', 0.9);
        if (!blob || blob.type !== 'image/webp') blob = await convertir('image/jpeg', 0.9);
        if (!blob) throw new Error('image');
        // Trop lourd malgré le redimensionnement (rare) : on baisse la qualité.
        let qualite = 0.8;
        while (blob.size > PHOTO_TAILLE_MAX && qualite >= 0.5) {
            const moindre = await convertir(blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg', qualite);
            if (!moindre) break;
            blob = moindre;
            qualite -= 0.15;
        }
        return blob;
    }

    // Efface les fichiers de photo du compte (dossier <identifiant>/), sauf « saufNom » s'il est fourni.
    async function nettoyerPhotos(c, uid, saufNom) {
        try {
            const liste = await c.storage.from('avatars').list(uid);
            if (liste.error || !Array.isArray(liste.data)) return;
            const chemins = liste.data
                .filter(o => o && o.name && o.name !== saufNom)
                .map(o => uid + '/' + o.name);
            if (chemins.length) await c.storage.from('avatars').remove(chemins);
        } catch (e) {}
    }

    // Envoie la photo dans le bucket « avatars » puis enregistre son adresse dans le profil.
    // Le fichier porte un nom versionné : l'ancienne photo reste intacte tant que la base n'est pas mise à jour.
    async function enregistrerPhoto(c, compte, blob, ext) {
        const version = Date.now();
        const nom = 'avatar-' + version + '.' + ext;
        const chemin = compte.id + '/' + nom;
        const envoi = await c.storage.from('avatars').upload(chemin, blob, {
            contentType: blob.type || 'image/webp',
            cacheControl: '3600'
        });
        if (envoi.error) return { erreur: envoi.error };
        const publique = c.storage.from('avatars').getPublicUrl(chemin);
        const url = publique && publique.data && publique.data.publicUrl ? publique.data.publicUrl + '?v=' + version : '';
        if (!url || !estUrlAvatar(url)) {
            try { await c.storage.from('avatars').remove([chemin]); } catch (e) {}
            return { erreur: { message: 'adresse' } };
        }
        const { data: modifie, error } = await c.from('profils').update({ avatar_url: url }).eq('id', compte.id).select('id');
        if (error || !modifie || !modifie.length) {
            // La base n'a pas changé : on retire seulement le nouveau fichier, l'ancienne photo reste valable.
            try { await c.storage.from('avatars').remove([chemin]); } catch (e) {}
            return { erreur: error || { message: 'profil' } };
        }
        // Enregistrement réussi : on efface les anciennes photos du dossier.
        await nettoyerPhotos(c, compte.id, nom);
        return { url };
    }

    function messageErreurPhoto(erreur) {
        const texte = (erreur && (erreur.message || erreur.error)) || '';
        if (/bucket|row-level security|permission|policy/i.test(texte)) return 'L’envoi de la photo est indisponible pour le moment. Réessaie plus tard.';
        if (/too large|payload|exceeded|maximum/i.test(texte)) return 'La photo ne doit pas dépasser 2 Mo.';
        return 'Enregistrement de la photo impossible. Réessaie dans un instant.';
    }

    $('btn-photo').addEventListener('click', () => $('photo-fichier').click());

    $('photo-fichier').addEventListener('change', async () => {
        const champ = $('photo-fichier');
        const fichier = champ.files && champ.files[0];
        if (!fichier || !ETAT.compte) return;
        const zoneErreur = $('erreur-photo');
        const zoneSucces = $('succes-photo');
        masquer(zoneErreur);
        masquer(zoneSucces);
        champ.value = '';
        if (!PHOTO_TYPES.includes(fichier.type)) {
            return afficherErreur(zoneErreur, 'Format non reconnu. Choisis une image PNG, JPG, WebP ou GIF.');
        }
        const estGif = fichier.type === 'image/gif';
        if (estGif && fichier.size > PHOTO_TAILLE_MAX) {
            return afficherErreur(zoneErreur, 'Pour un GIF animé, la taille maximale est de 2 Mo.');
        }
        if (!estGif && fichier.size > PHOTO_SOURCE_MAX) {
            return afficherErreur(zoneErreur, 'L’image est trop lourde (15 Mo maximum).');
        }
        const bouton = $('btn-photo');
        await avecBouton(bouton, 'Envoi…', async () => {
            const c = sb();
            if (!c) return afficherErreur(zoneErreur, 'Enregistrement de la photo impossible. Réessaie dans un instant.');
            let blob = fichier;
            try {
                if (!estGif) blob = await redimensionnerPhoto(fichier);
            } catch (e) {
                return afficherErreur(zoneErreur, 'Impossible de lire cette image. Essaie une autre photo.');
            }
            if (!blob || blob.size > PHOTO_TAILLE_MAX) {
                return afficherErreur(zoneErreur, 'La photo dépasse 2 Mo après préparation. Choisis une image plus petite.');
            }
            const r = await enregistrerPhoto(c, ETAT.compte, blob, estGif ? 'gif' : extensionPhoto(blob.type));
            if (r.erreur) {
                const texte = (r.erreur && r.erreur.message) || '';
                if (/jwt|token|session/i.test(texte)) {
                    const etat = await rafraichirDonnees();
                    if (etat !== 'connecte') { afficherVue('auth'); return afficherErreur($('erreur-connexion'), 'Ta session a expiré. Reconnecte-toi.'); }
                }
                return afficherErreur(zoneErreur, messageErreurPhoto(r.erreur));
            }
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') remplirTableauDeBord();
            minuteurPhoto = afficherSucces(zoneSucces, 'Photo enregistrée. Elle s’affiche sur ton profil, dans « Mon compte » et dans « Nos membres ».', minuteurPhoto);
        });
    });

    $('btn-photo-suppr').addEventListener('click', async () => {
        if (!ETAT.compte) return;
        const zoneErreur = $('erreur-photo');
        const zoneSucces = $('succes-photo');
        masquer(zoneErreur);
        masquer(zoneSucces);
        if (!window.confirm('Retirer ta photo de profil ?')) return;
        const bouton = $('btn-photo-suppr');
        await avecBouton(bouton, 'Suppression…', async () => {
            const c = sb();
            if (!c) return afficherErreur(zoneErreur, 'Suppression de la photo impossible. Réessaie dans un instant.');
            const { data: modifie, error } = await c.from('profils').update({ avatar_url: null }).eq('id', ETAT.compte.id).select('id');
            if (error || !modifie || !modifie.length) {
                return afficherErreur(zoneErreur, 'Suppression de la photo impossible. Réessaie dans un instant.');
            }
            await nettoyerPhotos(c, ETAT.compte.id);
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') remplirTableauDeBord();
            minuteurPhoto = afficherSucces(zoneSucces, 'Photo retirée. Les initiales s’affichent à la place.', minuteurPhoto);
        });
    });

    $('form-profil').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-profil');
        const zoneSucces = $('succes-profil');
        masquer(zoneErreur);
        masquer(zoneSucces);
        const nom = $('profil-nom').value.trim();
        const bio = $('profil-bio').value.trim();
        if (nom.length < 2 || nom.length > 30) return afficherErreur(zoneErreur, 'Le nom affiché doit faire entre 2 et 30 caractères.');
        if (bio.length > 400) return afficherErreur(zoneErreur, 'La bio ne doit pas dépasser 400 caractères.');
        await avecBouton($('btn-profil'), 'Enregistrement…', async () => {
            const c = sb();
            if (!c || !ETAT.compte) return afficherErreur(zoneErreur, 'Enregistrement impossible.');
            // Nom déjà pris par un autre compte ?
            const motif = nom.replace(/[\\%_]/g, '\\$&');
            const { data: pris, error: errPris } = await c.from('profils').select('id').ilike('nom', motif).neq('id', ETAT.compte.id).limit(1);
            if (errPris) return afficherErreur(zoneErreur, 'Enregistrement impossible.');
            if (pris && pris.length) return afficherErreur(zoneErreur, 'Ce nom affiché est déjà pris. Choisis-en un autre.');
            const { data: modifie, error } = await c.from('profils').update({ nom, bio }).eq('id', ETAT.compte.id).select('id');
            if (error || !modifie || !modifie.length) {
                const r = await rafraichirDonnees();
                if (r !== 'connecte' || error && /jwt|token|session/i.test(error.message || '')) { afficherVue('auth'); return afficherErreur($('erreur-connexion'), 'Ta session a expiré. Reconnecte-toi.'); }
                return afficherErreur(zoneErreur, 'Enregistrement impossible.');
            }
            // On recharge aussi la liste de modération : sinon le formulaire de modération garderait l'ancienne bio.
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') remplirTableauDeBord();
            minuteurProfil = afficherSucces(zoneSucces, 'Profil enregistré. Il est visible dans « Nos membres » sur l’accueil.', minuteurProfil);
        });
    });

    // ===== Événements : mot de passe (se connecter aussi avec son e-mail, en plus de Discord) =====
    $('form-mot-de-passe').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-mdp');
        const zoneSucces = $('succes-mdp');
        masquer(zoneErreur);
        masquer(zoneSucces);
        const mdp = $('mdp-nouveau').value;
        const confirmation = $('mdp-confirmer').value;
        if (mdp.length < 8 || mdp.length > 100) return afficherErreur(zoneErreur, 'Le mot de passe doit faire entre 8 et 100 caractères.');
        if (mdp !== confirmation) return afficherErreur(zoneErreur, 'Les deux mots de passe ne sont pas identiques.');
        await avecBouton($('btn-mdp'), 'Enregistrement…', async () => {
            const c = sb();
            if (!c) return afficherErreur(zoneErreur, 'Enregistrement impossible.');
            const { error } = await c.auth.updateUser({ password: mdp });
            if (error) {
                const code = codeErreur(error);
                const texte = (error && error.message) || '';
                if (code === 'same_password' || /different from the old password/i.test(texte)) return afficherErreur(zoneErreur, 'Choisis un mot de passe différent de l’ancien.');
                if (code === 'weak_password' || /password should be at least/i.test(texte)) return afficherErreur(zoneErreur, 'Le mot de passe doit faire au moins 8 caractères.');
                if (code === 'reauthentication_needed') return afficherErreur(zoneErreur, 'Reconnecte-toi, puis réessaie de définir ton mot de passe.');
                if (code === 'over_request_rate_limit' || /rate limit/i.test(texte)) return afficherErreur(zoneErreur, 'Trop de tentatives. Réessaie dans quelques minutes.');
                const etat = await rafraichirDonnees();
                if (etat !== 'connecte') {
                    afficherVue('auth');
                    return afficherErreur($('erreur-connexion'), 'Ta session a expiré. Reconnecte-toi.');
                }
                return afficherErreur(zoneErreur, 'Enregistrement impossible.');
            }
            $('form-mot-de-passe').reset();
            const email = ETAT.compte && ETAT.compte.email;
            minuteurMdp = afficherSucces(zoneSucces, 'Mot de passe enregistré.' + (email
                ? ' Tu peux maintenant te connecter avec ' + email + ' et ce mot de passe.'
                : ' Tu peux maintenant te connecter avec ton e-mail et ce mot de passe.'), minuteurMdp);
        });
    });

    // ===== Événements : ajouter une adresse e-mail (compte créé avec Discord, sans adresse) =====
    // Discord ne transmet pas l'adresse e-mail : la personne la saisit ici. La fonction serveur
    // « moderation » (action « ajouter_email ») l'enregistre, confirmée, comme à l'inscription.
    $('form-email').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-email');
        masquer(zoneErreur);
        const email = $('email-nouvelle').value.trim();
        if (!email) return afficherErreur(zoneErreur, 'Renseigne une adresse e-mail.');
        await avecBouton($('btn-email'), 'Enregistrement…', async () => {
            const r = await appelFonction('moderation', { action: 'ajouter_email', email });
            if (!r.ok) {
                const code = (r.donnees && r.donnees.erreur) || '';
                if (code === 'email_invalide') return afficherErreur(zoneErreur, 'Adresse e-mail invalide.');
                if (code === 'email_pris') return afficherErreur(zoneErreur, 'Un compte existe déjà avec cet e-mail.');
                if (code === 'email_deja_present') {
                    // Adresse déjà enregistrée (autre onglet…) : on met juste l'affichage à jour.
                    const etat = await rafraichirDonnees();
                    if (etat === 'connecte') remplirTableauDeBord();
                    return;
                }
                const etat = await rafraichirDonnees();
                if (etat !== 'connecte') {
                    afficherVue('auth');
                    return afficherErreur($('erreur-connexion'), 'Ta session a expiré. Reconnecte-toi.');
                }
                return afficherErreur(zoneErreur, erreurFonction(r, 'Enregistrement impossible.'));
            }
            $('form-email').reset();
            // La session garde l'ancien profil en mémoire : on la recharge pour afficher l'adresse e-mail.
            const c = sb();
            if (c) { try { await c.auth.refreshSession(); } catch (err) {} }
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') {
                if (!ETAT.compte.email && r.donnees && r.donnees.email) ETAT.compte.email = r.donnees.email;
                remplirTableauDeBord();
                minuteurMdp = afficherSucces($('succes-mdp'), 'Adresse e-mail enregistrée. Tu peux maintenant définir un mot de passe.', minuteurMdp);
            }
        });
    });

    // ===== Événements : supprimer son propre compte (membre, avec confirmation et mot de passe) =====
    // Entrée dans le champ « mot de passe pour confirmer » = clic sur « Supprimer mon compte »
    // (et non l'envoi du formulaire « Mot de passe » qui l'entoure).
    $('sup-mdp').addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault();
            $('btn-supprimer-compte').click();
        }
    });
    $('btn-supprimer-compte').addEventListener('click', async () => {
        const zoneErreur = $('erreur-suppression');
        masquer(zoneErreur);
        if (!ETAT.compte) return;
        const mdp = $('sup-mdp').value;
        if (!mdp) return afficherErreur(zoneErreur, 'Entre ton mot de passe pour confirmer la suppression.');
        if (!window.confirm('Supprimer définitivement ton compte « ' + ETAT.compte.nom + ' » ? Cette action est irréversible.')) return;
        await avecBouton($('btn-supprimer-compte'), 'Suppression…', async () => {
            const r = await appelFonction('moderation', { action: 'supprimer_moi', motDePasse: mdp });
            if (!r.ok) {
                const code = (r.donnees && r.donnees.erreur) || '';
                if (code === 'mot_de_passe_incorrect') return afficherErreur(zoneErreur, 'Mot de passe incorrect. Vérifie-le et réessaie.');
                if (code === 'mot_de_passe_requis') return afficherErreur(zoneErreur, 'Entre ton mot de passe pour confirmer la suppression.');
                if (code === 'sans_email') return afficherErreur(zoneErreur, 'Ton compte n’a pas encore d’adresse e-mail : ajoute-la dans « Mon compte » avant de supprimer ton compte.');
                if (code === 'dernier_moderateur') return afficherErreur(zoneErreur, 'Tu es le seul modérateur : le site a besoin d’au moins un modérateur.');
                const etat = await rafraichirDonnees();
                if (etat !== 'connecte') {
                    afficherVue('auth');
                    return afficherErreur($('erreur-connexion'), 'Ta session a expiré. Reconnecte-toi.');
                }
                return afficherErreur(zoneErreur, erreurFonction(r, 'Suppression impossible.'));
            }
            // Compte supprimé : on déconnecte le navigateur et on revient à l'écran de connexion.
            const c = sb();
            if (c) { try { await c.auth.signOut(); } catch (e) {} }
            reinitialiserApresDeconnexion();
            afficherVue('auth');
            appliquerDiscord();
            messageDiscord('supprime');
            app.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    // ===== Événements : publier une annonce (bureau, député, président du groupe SEC, modérateur ou permission « annonces ») =====
    // Même formulaire que sur l'accueil : la logique commune est dans brancherFormulaireAnnonce (comptes-commun.js).
    brancherFormulaireAnnonce({
        ids: {
            form: 'form-annonce',
            titre: 'annonce-titre',
            texte: 'annonce-texte',
            brouillon: 'annonce-brouillon',
            bouton: 'btn-annonce',
            erreur: 'erreur-annonce',
            succes: 'succes-annonce'
        },
        compte: () => ETAT.compte,
        pendant: { brouillon: 'Enregistrement…', publie: 'Publication…' },
        messages: {
            impossible: 'Publication impossible.',
            brouillon: 'Brouillon enregistré. Publie-le depuis « Mes annonces » quand tu es prêt.',
            publie: 'Annonce publiée. Elle apparaît sur l’accueil, dans « Annonces ».'
        },
        echec: async () => {
            const etat = await rafraichirDonnees();
            if (etat !== 'connecte') { afficherVue('auth'); return; }
            afficherErreur($('erreur-annonce'), 'Publication impossible.');
        },
        succes: async ({ message }) => {
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') remplirTableauDeBord();
            minuteurAnnonce = afficherSucces($('succes-annonce'), message, minuteurAnnonce);
        }
    });

    // ===== Liens avec le parcours d’arrivée et les onglets =====
    const lienProfilPublic = $('lien-profil-public');
    if (lienProfilPublic) lienProfilPublic.addEventListener('click', () => marquerParcours('profil'));
    document.addEventListener('click', e => {
        if (e.target && e.target.closest && e.target.closest('#notif-cloche')) marquerParcours('notifs');
    });
    brancherOnglets();
    brancherSousOngletsMod();

    // ===== Démarrage =====
    (async function demarrer() {
        afficherVue('chargement');
        const c = sb();
        if (!c) {
            const zone = $('compte-chargement');
            zone.hidden = false;
            zone.textContent = 'Le service de comptes n’est pas disponible pour le moment. Réessaie plus tard.';
            return;
        }

        const retour = parametresRetour();
        let message = '';
        if (retour.erreur) message = retour.refus ? 'annule' : 'erreur';

        // Session en cours (et retour éventuel de Discord).
        let r = await chargerMoi();
        if (r.etat === 'indisponible') {
            const zone = $('compte-chargement');
            zone.hidden = false;
            zone.textContent = 'Le service de comptes n’est pas disponible pour le moment. Réessaie plus tard.';
            return;
        }

        let liaison = false;
        try {
            liaison = sessionStorage.getItem(CLE_LIAISON) === '1';
            sessionStorage.removeItem(CLE_LIAISON);
        } catch (e) {}

        const session = r.session;
        const jeton = session ? (session.provider_token || '') : '';
        if (session && jeton && !jetonDejaSynchronise(jeton)) {
            // Connexion (ou liaison) Discord : on demande au serveur de lire les rôles Discord
            // et de mettre à jour la fiche et le rôle du site.
            const res = await appelFonction('sync-discord', { providerToken: jeton });
            marquerJeton(jeton);
            if (!res.ok) {
                const code = (res.donnees && res.donnees.erreur) || 'erreur';
                if (['fiche_prise', 'deja_lie', 'compte_lie', 'pas_discord', 'jeton_invalide'].includes(code)) {
                    // Ce compte Discord ne peut pas être relié à ce compte du site : on déconnecte.
                    await c.auth.signOut();
                    try { sessionStorage.removeItem(CLE_JETON); } catch (e) {}
                    afficherVue('auth');
                    appliquerDiscord();
                    messageDiscord(code);
                    nettoyerUrl();
                    return;
                }
                message = MESSAGES[code] && code !== 'ok' && code !== 'lie' ? code : 'erreur';
            } else {
                message = liaison ? 'lie' : 'ok';
            }
        }
        nettoyerUrl();

        const etat = await rafraichirDonnees();
        if (etat !== 'connecte') {
            afficherVue('auth');
            appliquerDiscord();
            if (message) messageDiscord(message);
            return;
        }
        afficherVue('connecte');
        remplirTableauDeBord();
        if (message) messageDiscord(message);
        // Onglet à ouvrir selon l’ancre de l’adresse (#profil, #securite, #contenus, #moderation…).
        const hash = (location.hash || '').replace('#', '');
        let ongletDepart = 'profil';
        if (['securite', 'mot-de-passe', 'adresse-email', 'sessions'].includes(hash)) ongletDepart = 'securite';
        else if (['contenus', 'mes-annonces', 'bloc-mes-annonces', 'export'].includes(hash)) ongletDepart = 'contenus';
        else if (hash === 'moderation' && estModerateur(ETAT.compte)) ongletDepart = 'moderation';
        activerOnglet(ongletDepart, { sansHash: true });
        if (hash === 'profil') {
            $('form-profil').scrollIntoView({ block: 'start', behavior: 'smooth' });
            try { $('profil-nom').focus({ preventScroll: true }); } catch (e) {}
        } else if (hash === 'notifications' || hash === 'carte-notifs-tel') {
            const cible = $(hash === 'notifications' ? 'carte-notifications-compte' : 'carte-notifs-tel');
            if (cible) {
                if (cible.tagName === 'DETAILS') cible.open = true;
                setTimeout(() => cible.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
            }
        } else if (hash) {
            // Ancre d’un élément de la page (par exemple #carte-idees après une notification d’idée).
            const cible = document.getElementById(hash) || (ongletDepart !== 'profil' ? $('panneau-' + ongletDepart) : null);
            if (cible && !cible.classList.contains('compte-panneau')) {
                setTimeout(() => cible.scrollIntoView({ block: 'start', behavior: 'smooth' }), ongletDepart !== 'profil' ? 60 : 200);
            }
        }
    })();
})();

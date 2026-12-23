// ===== PAGE /compte/ : connexion, inscription, profil, annonces, modération =====
// Les comptes, rôles et annonces sont sur Supabase (voir comptes-commun.js). Tout le texte venant des comptes est inséré avec textContent.
(function () {
    const app = document.getElementById('compte-app');
    if (!app || !window.FSEComptes) return;

    // Aides partagées avec l'accueil (comptes-commun.js) et droits affichés dans la carte « Mon rôle ».
    const { LIBELLE_ROLE, el, dateFr, initiales, remplirTexteAvecLiens, sb, appelFonction, chargerMoi, chargerAnnonces, PERMISSIONS, estModerateur, aPermission, peutPublierAnnonces } = window.FSEComptes;
    const GERER_AGENDA = 'Gérer l’agenda : ajouter, modifier et supprimer des dates';
    const SONDAGES = 'Lancer des sondages internes et y voter';
    const DROITS = {
        membre: ['Écrire ta bio et modifier ton nom affiché', 'Figurer dans « Nos membres »', 'Lire les annonces du groupe et y réagir', 'Voter aux sondages internes quand un sondage autorise ton rôle', 'Supprimer ton compte toi-même'],
        bureau: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES],
        depute: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces'],
        president: ['Tout ce que peut faire un membre', 'Publier des annonces du groupe', 'Épingler une annonce importante', 'Archiver ou supprimer tes propres annonces', GERER_AGENDA, SONDAGES],
        moderateur: ['Tout ce que peut faire un membre', 'Publier des annonces, archiver ou supprimer n’importe laquelle', 'Épingler une annonce importante', GERER_AGENDA, SONDAGES, 'Gérer les comptes : rôles, permissions, fiches et bios', 'Réinitialiser le mot de passe d’un compte', 'Supprimer un compte']
    };
    // Droits affichés en plus quand le modérateur a coché une permission qui n'est pas déjà donnée par le rôle.
    const DROITS_PERMISSION = {
        agenda: GERER_AGENDA,
        sondages: SONDAGES,
        annonces: 'Publier des annonces du groupe, les épingler et archiver les tiennes',
        moderation: 'Gérer les comptes : rôles, permissions, fiches et bios ; archiver et supprimer les annonces'
    };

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

    const ETAT = { compte: null, annonces: [], comptesMod: [], comptesModOk: true, fiches: [] };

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
            return 'anonyme';
        }
        ETAT.compte = r.compte;
        const annonces = await chargerAnnonces();
        ETAT.annonces = Array.isArray(annonces) ? annonces : [];
        ETAT.fiches = [];
        ETAT.comptesMod = [];
        ETAT.comptesModOk = true;
        if (estModerateur(ETAT.compte)) {
            const rMod = await appelFonction('moderation', { action: 'liste' });
            ETAT.comptesModOk = !!(rMod.ok && rMod.donnees);
            if (rMod.ok && rMod.donnees) {
                ETAT.comptesMod = Array.isArray(rMod.donnees.comptes) ? rMod.donnees.comptes : [];
                if (Array.isArray(rMod.donnees.fiches)) ETAT.fiches = rMod.donnees.fiches;
            }
        }
        return 'connecte';
    }

    // ===== Tableau de bord =====
    function remplirTableauDeBord() {
        const c = ETAT.compte;
        if (!c) return;
        const role = LIBELLE_ROLE[c.role] || 'Membre';

        // En-tête
        const avatar = $('mon-avatar');
        avatar.textContent = initiales(c.nom);
        avatar.className = 'compte-avatar role-' + c.role;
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
        $('mon-depuis').textContent = 'Membre depuis le ' + dateFr(c.creeLe);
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
        const droits = [...(DROITS[c.role] || DROITS.membre)];
        // On n'ajoute un droit que s'il n'est pas déjà donné par le rôle (même règle que aPermission).
        const roleSeul = { role: c.role, permissions: [] };
        PERMISSIONS.forEach(p => {
            if ((c.permissions || []).includes(p.cle) && !aPermission(roleSeul, p.cle)) droits.push(DROITS_PERMISSION[p.cle]);
        });
        droits.forEach(d => liste.append(el('li', '', d)));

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
                el('strong', '', a.auteurNom || 'Compte supprimé'),
                el('span', 'badge-compte role-' + (a.auteurRole || 'membre'), LIBELLE_ROLE[a.auteurRole] || 'Membre'),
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
            const carte = carteAnnonce(a, false);
            const actions = el('div', 'annonce-actions');
            // Publier, épingler, archiver et modifier demandent le droit de publier (même règle côté base).
            // Supprimer ses propres annonces reste possible à tout auteur.
            if (peutPublier) {
                if (a.brouillon) {
                    actions.append(boutonPublierAnnonce(a, rafraichirEtRemplir));
                } else {
                    actions.append(boutonEpinglerAnnonce(a, rafraichirEtRemplir));
                    actions.append(boutonArchiverAnnonce(a, rafraichirEtRemplir));
                }
                const btnEditer = el('button', 'compte-btn discret annonce-editer', 'Modifier');
                btnEditer.type = 'button';
                btnEditer.addEventListener('click', () => activerEditionAnnonce(carte, a, rafraichirEtRemplir));
                actions.append(btnEditer);
            }
            actions.append(boutonSupprimerAnnonce(a, rafraichirEtRemplir));
            carte.append(actions);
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
            zone.setAttribute('role', 'status');
            zone.hidden = true;
            $('bloc-moderation').insertBefore(zone, $('moderation-comptes'));
        }
        clearTimeout(minuteurMod);
        zone.classList.toggle('est-erreur', !!estErreur);
        if (estErreur) {
            zone.textContent = texte;
            zone.hidden = false;
        } else {
            minuteurMod = afficherSucces(zone, texte, minuteurMod);
        }
    }

    // Texte d'erreur renvoyé par une Edge Function ({ erreur, message }).
    function erreurFonction(r, defaut) {
        const d = r && r.donnees;
        if (d && typeof d.message === 'string' && d.message) return d.message;
        if (r && r.statut === 401) return 'Ta session a expiré. Reconnecte-toi.';
        return defaut;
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
            const bloc = el('div', 'mod-compte');
            bloc.dataset.id = c.id;

            const tete = el('div', 'mod-compte-tete');
            tete.append(el('strong', '', c.nom), el('span', 'badge-compte role-' + c.role, LIBELLE_ROLE[c.role] || c.role));
            if (c.email) tete.append(el('span', 'mod-email', c.email));
            if (c.discordNom) {
                const rolesDiscord = Array.isArray(c.discordRoles) ? c.discordRoles : [];
                tete.append(el('span', 'mod-discord', 'Discord : @' + c.discordNom + (rolesDiscord.length ? ' · ' + rolesDiscord.join(', ') : '')));
            }
            if (ETAT.compte && c.id === ETAT.compte.id) tete.append(el('span', 'mod-moi', 'toi'));
            const btnSupprimer = el('button', 'compte-btn danger', 'Supprimer le compte');
            btnSupprimer.type = 'button';
            tete.append(btnSupprimer);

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
            const btnMdp = el('button', 'compte-btn discret mod-btn-mdp', 'Réinitialiser le mot de passe');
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

            bloc.append(tete, champs, actions, zoneMdp);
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
    $('btn-deconnexion').addEventListener('click', async () => {
        const c = sb();
        if (c) await c.auth.signOut();
        try {
            sessionStorage.removeItem(CLE_JETON);
            sessionStorage.removeItem(CLE_LIAISON);
        } catch (e) {}
        ETAT.compte = null;
        ETAT.annonces = [];
        ETAT.comptesMod = [];
        $('form-profil').reset();
        $('form-email').reset();
        $('form-mot-de-passe').reset();
        masquer($('erreur-email'));
        masquer($('erreur-mdp'));
        masquer($('succes-mdp'));
        masquer($('erreur-suppression'));
        masquer($('message-discord'));
        afficherVue('auth');
        appliquerDiscord();
        app.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // ===== Événements : profil (nom + bio) =====
    $('profil-bio').addEventListener('input', () => {
        $('bio-compteur').textContent = String($('profil-bio').value.length);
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
            if (window.history && window.history.replaceState) window.history.replaceState(null, '', '/compte/');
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
            try {
                sessionStorage.removeItem(CLE_JETON);
                sessionStorage.removeItem(CLE_LIAISON);
            } catch (e) {}
            ETAT.compte = null;
            ETAT.annonces = [];
            ETAT.comptesMod = [];
            $('form-profil').reset();
            $('form-email').reset();
            $('form-mot-de-passe').reset();
            masquer($('erreur-email'));
            masquer(zoneErreur);
            masquer($('erreur-mdp'));
            masquer($('succes-mdp'));
            afficherVue('auth');
            appliquerDiscord();
            messageDiscord('supprime');
            app.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    // ===== Événements : publier une annonce (bureau, député, président du groupe SEC, modérateur ou permission « annonces ») =====
    // Le bouton dit « Enregistrer le brouillon » quand la case brouillon est cochée.
    function majLibelleAnnonce() {
        const caseBrouillon = $('annonce-brouillon');
        const bouton = $('btn-annonce');
        if (caseBrouillon && bouton) bouton.textContent = caseBrouillon.checked ? 'Enregistrer le brouillon' : 'Publier l’annonce';
    }
    $('annonce-brouillon').addEventListener('change', majLibelleAnnonce);

    $('form-annonce').addEventListener('submit', async e => {
        e.preventDefault();
        const zoneErreur = $('erreur-annonce');
        const zoneSucces = $('succes-annonce');
        masquer(zoneErreur);
        masquer(zoneSucces);
        const titre = $('annonce-titre').value.trim();
        const texte = $('annonce-texte').value.trim();
        if (titre.length < 3 || titre.length > 80) return afficherErreur(zoneErreur, 'Le titre doit faire entre 3 et 80 caractères.');
        if (texte.length < 3 || texte.length > 600) return afficherErreur(zoneErreur, 'Le texte doit faire entre 3 et 600 caractères.');
        const brouillon = !!($('annonce-brouillon') && $('annonce-brouillon').checked);
        await avecBouton($('btn-annonce'), brouillon ? 'Enregistrement…' : 'Publication…', async () => {
            const c = sb();
            if (!c || !ETAT.compte) return afficherErreur(zoneErreur, 'Publication impossible.');
            const { error } = await c.from('annonces').insert({ auteur_id: ETAT.compte.id, titre, texte, brouillon });
            if (error) {
                if (error.code === '42501' || /row-level security/i.test(error.message || '')) {
                    return afficherErreur(zoneErreur, 'Ton rôle ne permet pas de publier une annonce.');
                }
                const etat = await rafraichirDonnees();
                if (etat !== 'connecte') { afficherVue('auth'); return; }
                return afficherErreur(zoneErreur, 'Publication impossible.');
            }
            $('form-annonce').reset();
            const etat = await rafraichirDonnees();
            if (etat === 'connecte') remplirTableauDeBord();
            minuteurAnnonce = afficherSucces(zoneSucces, brouillon
                ? 'Brouillon enregistré. Publie-le depuis « Mes annonces » quand tu es prêt.'
                : 'Annonce publiée. Elle apparaît sur l’accueil, dans « Annonces du groupe ».', minuteurAnnonce);
        });
        // Après le finally d'avecBouton (qui remet le texte d'avant l'envoi) : le libellé suit la case décochée.
        majLibelleAnnonce();
    });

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
        if (location.hash === '#profil') {
            $('form-profil').scrollIntoView({ block: 'start', behavior: 'smooth' });
            try { $('profil-nom').focus({ preventScroll: true }); } catch (e) {}
        }
    })();
})();

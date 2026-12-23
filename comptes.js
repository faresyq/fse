// ===== COMPTES : profils dans « Nos membres » et annonces du groupe (accueil) =====
// Lit les comptes et les annonces sur Supabase (voir comptes-commun.js et config-supabase.js).
// Sans configuration Supabase (site statique seul), le script s'arrête sans rien changer à la page.
(function () {
    const grille = document.querySelector('#membres .membres-grid');
    if (!grille || !window.FSEComptes) return;

    // Aides partagées avec la page /compte/ (comptes-commun.js).
    const { LIBELLE_ROLE, el, dateFr, initiales, sb, chargerMembres, chargerAnnonces, chargerReactions, chargerSondages, chargerMoi, peutParticiperSondages } = window.FSEComptes;
    let monCompte = null;

    // ----- Fenêtre de profil (on réutilise la modale existante #memberModal) -----
    function obtenirExtra() {
        let extra = document.getElementById('modalCompte');
        if (!extra) {
            const desc = document.getElementById('modalDesc');
            if (!desc) return null;
            extra = el('div', 'modal-compte');
            extra.id = 'modalCompte';
            extra.hidden = true;
            desc.parentElement.insertBefore(extra, desc.nextSibling);
        }
        return extra;
    }

    function viderExtra() {
        const extra = document.getElementById('modalCompte');
        if (extra) {
            extra.hidden = true;
            extra.textContent = '';
        }
        const desc = document.getElementById('modalDesc');
        if (desc) desc.classList.remove('a-bio');
    }

    function ouvrirProfil(compte, carte) {
        if (typeof window.openModal !== 'function') return;
        viderExtra();
        const badge = carte ? carte.querySelector('.role-badge') : null;
        const roleOfficiel = compte.fiche && badge ? badge.textContent.trim() : '';
        const roleSite = LIBELLE_ROLE[compte.role] || 'Membre';
        // On n'écrit pas deux fois le même rôle (ex. « Député » sur la fiche et « Député » sur le site).
        const memeRole = roleOfficiel && roleOfficiel.toLowerCase() === roleSite.toLowerCase();
        const roleAffiche = !roleOfficiel ? roleSite : (memeRole ? roleSite : roleOfficiel + ' · ' + roleSite);
        const description = compte.bio ? compte.bio : 'Ce membre n’a pas encore écrit de bio.';
        window.openModal(compte.nom, roleAffiche, description, carte || null);

        const desc = document.getElementById('modalDesc');
        if (desc && compte.bio) desc.classList.add('a-bio');
        const extra = obtenirExtra();
        if (!extra) return;
        extra.hidden = false;
        extra.textContent = '';
        extra.append(el('p', 'modal-compte-ligne', 'Compte du site · Membre depuis le ' + dateFr(compte.creeLe)));
        if (monCompte && monCompte.id === compte.id) {
            const lien = el('a', 'modal-compte-lien', 'Modifier ma bio');
            lien.href = '/compte/#profil';
            extra.append(lien);
        }
    }

    // Carte d'un membre du site (compte sans fiche officielle)
    function carteCompte(compte) {
        const carte = el('div', 'membre-mini compte-site');
        carte.setAttribute('role', 'button');
        carte.setAttribute('tabindex', '0');
        const avatar = el('div', 'avatar avatar-init');
        if (compte.role === 'moderateur' || compte.role === 'president') avatar.classList.add('president');
        else if (compte.role === 'bureau' || compte.role === 'depute') avatar.classList.add('bureau');
        avatar.textContent = initiales(compte.nom);
        carte.append(avatar, el('h4', '', compte.nom), el('div', 'badge-compte role-' + compte.role, LIBELLE_ROLE[compte.role] || 'Membre'));
        carte.addEventListener('click', () => ouvrirProfil(compte, carte));
        carte.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                ouvrirProfil(compte, carte);
            }
        });
        return carte;
    }

    // ----- Annonces du groupe (section #annonces sur l'accueil) -----
    // Réactions : une par compte et par annonce. Les compteurs sont publics, pas les auteurs.
    const REACTIONS = [
        { cle: 'ok', emoji: '✅', libelle: 'D’accord' },
        { cle: 'bravo', emoji: '👏', libelle: 'Bravo' },
        { cle: 'soutien', emoji: '❤️', libelle: 'Soutien' },
        { cle: 'question', emoji: '❓', libelle: 'Question' }
    ];
    let annoncesListe = [];
    let etatReactions = { compte: {}, miennes: {} };

    // Le bureau, les députés, le président du groupe SEC et le modérateur peuvent publier une annonce (et donc l'épingler).
    function peutPublier() {
        return !!(monCompte && ['bureau', 'depute', 'president', 'moderateur'].includes(monCompte.role));
    }

    function trierAnnonces() {
        annoncesListe.sort((a, b) => (Number(!!b.epingle) - Number(!!a.epingle)) || String(b.creeLe).localeCompare(String(a.creeLe)));
    }

    function zoneReactions(a) {
        const compte = etatReactions.compte[a.id] || {};
        const mienne = etatReactions.miennes[a.id] || null;
        const zone = el('div', 'annonce-reactions');
        REACTIONS.forEach(r => {
            const nb = compte[r.cle] || 0;
            const active = mienne === r.cle;
            if (monCompte) {
                // Compte connecté : les 4 réactions sont cliquables.
                const bouton = el('button', 'reaction-chip' + (active ? ' active' : ''));
                bouton.type = 'button';
                bouton.setAttribute('aria-pressed', String(active));
                bouton.title = active ? 'Retirer ma réaction : ' + r.libelle : 'Réagir : ' + r.libelle;
                bouton.setAttribute('aria-label', r.libelle + ' : ' + nb);
                const emoji = el('span', 'reaction-emoji', r.emoji);
                emoji.setAttribute('aria-hidden', 'true');
                bouton.append(emoji, el('span', 'reaction-nb', String(nb)));
                bouton.addEventListener('click', () => reagirAnnonce(a.id, r.cle, active));
                zone.append(bouton);
            } else if (nb > 0) {
                // Visiteur : seulement les compteurs des réactions déjà données.
                const puce = el('span', 'reaction-chip passive');
                puce.title = r.libelle;
                const emoji = el('span', 'reaction-emoji', r.emoji);
                emoji.setAttribute('aria-hidden', 'true');
                puce.append(emoji, el('span', 'reaction-nb', String(nb)));
                zone.append(puce);
            }
        });
        return zone;
    }

    async function reagirAnnonce(annonceId, cle, active) {
        if (!monCompte) return;
        const c = sb();
        if (!c) return;
        const r = active
            ? await c.from('reactions_annonces').delete().eq('annonce_id', annonceId).eq('user_id', monCompte.id)
            : await c.from('reactions_annonces').upsert({ annonce_id: annonceId, user_id: monCompte.id, reaction: cle }, { onConflict: 'annonce_id,user_id' });
        if (r.error) {
            window.alert('Réaction impossible. Réessaie dans un instant.');
            return;
        }
        const relues = await chargerReactions();
        if (relues) etatReactions = relues;
        afficherAnnonces();
    }

    function boutonEpingler(a) {
        const bouton = el('button', 'compte-btn discret annonce-pin' + (a.epingle ? ' actif' : ''));
        bouton.type = 'button';
        bouton.setAttribute('aria-pressed', String(!!a.epingle));
        bouton.title = a.epingle ? 'Retirer l’épingle : l’annonce reprend sa place' : 'Épingler : l’annonce reste en haut de la liste';
        const epingle = el('span', '', '📌');
        epingle.setAttribute('aria-hidden', 'true');
        bouton.append(epingle, document.createTextNode(' ' + (a.epingle ? 'Désépingler' : 'Épingler')));
        bouton.addEventListener('click', async () => {
            bouton.disabled = true;
            const c = sb();
            const r = c ? await c.from('annonces').update({ epingle: !a.epingle }).eq('id', a.id).select('id') : { error: true };
            bouton.disabled = false;
            if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
                window.alert('Épinglage impossible.');
                return;
            }
            a.epingle = !a.epingle;
            trierAnnonces();
            afficherAnnonces();
        });
        return bouton;
    }

    function afficherAnnonces() {
        const section = document.getElementById('annonces');
        const zone = document.getElementById('annonces-liste');
        if (!section || !zone) return;
        zone.textContent = '';
        // La section reste visible pour ceux qui peuvent publier, même sans annonce (message + accès au formulaire).
        if (!annoncesListe.length && !peutPublier()) {
            section.hidden = true;
            return;
        }
        section.hidden = false;
        if (!annoncesListe.length) {
            zone.append(el('p', 'compte-vide annonces-vide', 'Aucune annonce pour le moment. Publie la première avec « Publier une annonce ».'));
        }
        annoncesListe.forEach(a => {
            const carte = el('article', 'annonce-card' + (a.epingle ? ' epinglee' : ''));
            const tete = el('div', 'annonce-tete');
            if (a.epingle) {
                const tag = el('span', 'annonce-epingle-tag');
                const epingle = el('span', '', '📌');
                epingle.setAttribute('aria-hidden', 'true');
                tag.append(epingle, document.createTextNode(' Épinglée'));
                tete.append(tag);
            }
            tete.append(
                el('strong', '', a.auteurNom || 'Compte supprimé'),
                el('span', 'badge-compte role-' + (a.auteurRole || 'membre'), LIBELLE_ROLE[a.auteurRole] || 'Membre'),
                el('time', 'annonce-date', dateFr(a.creeLe))
            );
            carte.append(tete, el('h3', '', a.titre), el('p', 'annonce-texte', a.texte));

            const reactions = zoneReactions(a);
            if (reactions.childNodes.length) carte.append(reactions);

            const actions = el('div', 'annonce-actions');
            if (peutPublier()) actions.append(boutonEpingler(a));
            const peutSupprimer = monCompte && (monCompte.id === a.auteurId || monCompte.role === 'moderateur');
            if (peutSupprimer) {
                const bouton = el('button', 'compte-btn discret annonce-suppr', 'Supprimer');
                bouton.type = 'button';
                bouton.addEventListener('click', async () => {
                    if (!window.confirm('Supprimer cette annonce ?')) return;
                    bouton.disabled = true;
                    const c = sb();
                    const r = c ? await c.from('annonces').delete().eq('id', a.id) : { error: true };
                    bouton.disabled = false;
                    if (!r.error) {
                        annoncesListe = annoncesListe.filter(x => x.id !== a.id);
                        afficherAnnonces();
                    } else {
                        window.alert('Suppression impossible.');
                    }
                });
                actions.append(bouton);
            }
            if (actions.childNodes.length) carte.append(actions);
            zone.append(carte);
        });
    }

    // ----- Actions rapides de l'accueil : publier une annonce, créer un sondage -----
    // Visibles seulement pour les comptes qui en ont le droit ; la base applique les mêmes règles.
    function cacher(zone) {
        if (!zone) return;
        zone.hidden = true;
        zone.textContent = '';
    }

    function montrerErreur(zone, texte) {
        if (!zone) return;
        zone.textContent = texte;
        zone.hidden = false;
    }

    let minuteurAccueil = null;
    function messageAccueil(texte, estErreur) {
        const zone = document.getElementById('message-accueil');
        if (!zone) return;
        zone.classList.toggle('est-erreur', !!estErreur);
        clearTimeout(minuteurAccueil);
        zone.textContent = texte;
        zone.hidden = false;
        if (!estErreur) minuteurAccueil = setTimeout(() => { zone.hidden = true; }, 6000);
    }

    function brancherAnnonceAccueil() {
        const form = document.getElementById('panneau-accueil-annonce');
        if (!form) return;
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (!monCompte || !peutPublier()) return;
            const zoneErreur = document.getElementById('erreur-accueil-annonce');
            cacher(zoneErreur);
            const titre = document.getElementById('accueil-annonce-titre').value.trim();
            const texte = document.getElementById('accueil-annonce-texte').value.trim();
            if (titre.length < 3 || titre.length > 80) return montrerErreur(zoneErreur, 'Le titre doit faire entre 3 et 80 caractères.');
            if (texte.length < 3 || texte.length > 600) return montrerErreur(zoneErreur, 'Le texte doit faire entre 3 et 600 caractères.');
            const bouton = document.getElementById('btn-accueil-publier');
            bouton.disabled = true;
            const c = sb();
            const { error } = c ? await c.from('annonces').insert({ auteur_id: monCompte.id, titre, texte }) : { error: true };
            bouton.disabled = false;
            if (error) {
                const refus = error.code === '42501' || /row-level security|permission denied/i.test(error.message || '');
                return montrerErreur(zoneErreur, refus ? 'Seuls les membres du bureau, les députés, le président du groupe SEC et les modérateurs peuvent publier une annonce.' : 'Publication impossible. Réessaie dans un instant.');
            }
            form.reset();
            form.hidden = true;
            document.getElementById('btn-accueil-annonce').setAttribute('aria-expanded', 'false');
            try {
                const [relues, reactions] = await Promise.all([chargerAnnonces(), chargerReactions()]);
                if (Array.isArray(relues)) annoncesListe = relues;
                if (reactions) etatReactions = reactions;
                if (Array.isArray(relues)) afficherAnnonces();
            } catch (err) {}
            messageAccueil('Annonce publiée. Elle apparaît dans « Annonces du groupe ».');
        });
    }

    // ----- Sondages internes (bureau, président du groupe SEC, modérateur) -----
    const SONDAGE_MIN_OPTIONS = 2;
    const SONDAGE_MAX_OPTIONS = 10;
    let sondages = [];
    let sondagesOk = true;
    let minuteurSondage = null;

    function messageSondage(texte, estErreur) {
        const zone = document.getElementById('message-sondage');
        if (!zone) return;
        zone.classList.toggle('est-erreur', !!estErreur);
        clearTimeout(minuteurSondage);
        zone.textContent = texte;
        zone.hidden = false;
        if (!estErreur) minuteurSondage = setTimeout(() => { zone.hidden = true; }, 6000);
    }

    function erreurSondage(erreur, defaut) {
        const code = (erreur && erreur.code) || '';
        if (code === '42501' || /row-level security|permission denied/i.test((erreur && erreur.message) || '')) {
            return 'Action réservée au bureau, au directeur du parti, au président du groupe SEC et au modérateur.';
        }
        return defaut;
    }

    function majBoutonsOptionsSondage() {
        const zone = document.getElementById('accueil-sondage-options');
        if (!zone) return;
        const lignes = zone.querySelectorAll('.sondage-option-ligne');
        lignes.forEach(l => {
            const retirer = l.querySelector('.sondage-option-retirer');
            if (retirer) retirer.hidden = lignes.length <= SONDAGE_MIN_OPTIONS;
        });
        const ajouter = document.getElementById('accueil-sondage-ajouter');
        if (ajouter) ajouter.hidden = lignes.length >= SONDAGE_MAX_OPTIONS;
    }

    function ajouterOptionSondage(valeur) {
        const zone = document.getElementById('accueil-sondage-options');
        if (!zone || zone.querySelectorAll('.sondage-option-ligne').length >= SONDAGE_MAX_OPTIONS) return;
        const ligne = el('div', 'sondage-option-ligne');
        const champ = el('input', 'sondage-option-champ');
        champ.type = 'text';
        champ.maxLength = 120;
        champ.placeholder = 'Option ' + (zone.querySelectorAll('.sondage-option-ligne').length + 1);
        champ.setAttribute('aria-label', 'Texte de l’option');
        champ.value = valeur || '';
        const retirer = el('button', 'sondage-option-retirer', '×');
        retirer.type = 'button';
        retirer.title = 'Retirer cette option';
        retirer.setAttribute('aria-label', 'Retirer cette option');
        retirer.addEventListener('click', () => {
            if (zone.querySelectorAll('.sondage-option-ligne').length <= SONDAGE_MIN_OPTIONS) return;
            ligne.remove();
            majBoutonsOptionsSondage();
        });
        ligne.append(champ, retirer);
        zone.append(ligne);
        majBoutonsOptionsSondage();
    }

    // Sans liste : garde les options actuelles (ou en crée deux vides). Avec une liste : remplace par ce modèle.
    function preparerOptionsSondage(liste) {
        const zone = document.getElementById('accueil-sondage-options');
        if (!zone) return;
        if (Array.isArray(liste)) {
            zone.textContent = '';
            liste.forEach(v => ajouterOptionSondage(v));
        } else if (!zone.querySelector('.sondage-option-ligne')) {
            ajouterOptionSondage();
            ajouterOptionSondage();
        }
        majBoutonsOptionsSondage();
    }

    function rendreSondages() {
        const section = document.getElementById('sondages');
        const zone = document.getElementById('sondages-liste');
        if (!section || !zone) return;
        if (!peutParticiperSondages(monCompte)) {
            section.hidden = true;
            return;
        }
        section.hidden = false;
        zone.textContent = '';
        if (!sondagesOk) {
            zone.append(el('p', 'compte-vide', 'Lecture des sondages impossible pour le moment. Recharge la page ou reconnecte-toi.'));
            return;
        }
        if (!sondages.length) {
            zone.append(el('p', 'compte-vide', 'Aucun sondage pour le moment. Utilise « Créer un sondage » ci-dessus pour lancer le premier.'));
            return;
        }
        sondages.forEach(s => zone.append(carteSondage(s)));
    }

    function carteSondage(s) {
        const carte = el('article', 'sondage-card' + (s.clos ? ' clos' : ''));
        const tete = el('div', 'sondage-tete');
        tete.append(el('h4', 'sondage-question', s.question), el('span', 'sondage-etat' + (s.clos ? ' est-clos' : ''), s.clos ? 'Clôturé' : 'Ouvert'));
        carte.append(tete);

        const liste = el('div', 'sondage-options');
        s.options.forEach(o => {
            const choisie = s.monChoix === o.id;
            const bouton = el('button', 'sondage-option' + (choisie ? ' choisie' : ''));
            bouton.type = 'button';
            bouton.disabled = s.clos || choisie;
            bouton.setAttribute('aria-pressed', String(choisie));
            bouton.title = s.clos ? 'Sondage clôturé' : (choisie ? 'Ton vote' : 'Voter pour cette option');
            const pourcent = s.total > 0 ? Math.round((o.voix / s.total) * 100) : 0;
            const haut = el('span', 'sondage-option-haut');
            haut.append(el('span', 'sondage-option-libelle', o.texte), el('span', 'sondage-option-nb', o.voix + ' voix · ' + pourcent + ' %'));
            const barre = el('span', 'sondage-option-barre');
            const rempli = el('span', 'sondage-option-rempli');
            rempli.style.width = pourcent + '%';
            barre.append(rempli);
            bouton.append(haut, barre);
            if (!s.clos && !choisie) bouton.addEventListener('click', () => voterSondage(s, o.id));
            liste.append(bouton);
        });
        carte.append(liste);

        const pied = el('div', 'sondage-pied');
        pied.append(el('span', 'sondage-total', s.total === 0 ? 'Aucun vote' : s.total + (s.total > 1 ? ' votants' : ' votant')));
        const actions = el('div', 'sondage-actions');
        const btnEtat = el('button', 'compte-btn discret', s.clos ? 'Rouvrir' : 'Clôturer');
        btnEtat.type = 'button';
        btnEtat.addEventListener('click', () => basculerClotureSondage(s, btnEtat));
        const btnSupprimer = el('button', 'compte-btn danger', 'Supprimer');
        btnSupprimer.type = 'button';
        btnSupprimer.addEventListener('click', () => supprimerSondage(s, btnSupprimer));
        actions.append(btnEtat, btnSupprimer);
        pied.append(actions);
        carte.append(pied);
        return carte;
    }

    async function rechargerSondages() {
        let lus = null;
        try {
            lus = await chargerSondages();
        } catch (e) {
            lus = null;
        }
        if (Array.isArray(lus)) {
            sondages = lus;
            sondagesOk = true;
        } else {
            sondagesOk = false;
        }
        rendreSondages();
    }

    async function voterSondage(s, optionId) {
        if (!monCompte) return;
        const c = sb();
        if (!c) return;
        const r = await c.from('sondage_votes').upsert(
            { sondage_id: s.id, option_id: optionId, user_id: monCompte.id },
            { onConflict: 'sondage_id,user_id' }
        );
        if (r.error) return messageSondage(erreurSondage(r.error, 'Vote impossible. Réessaie dans un instant.'), true);
        await rechargerSondages();
        messageSondage('Vote enregistré.');
    }

    async function basculerClotureSondage(s, bouton) {
        bouton.disabled = true;
        const c = sb();
        const r = c ? await c.from('sondages').update({ clos: !s.clos }).eq('id', s.id).select('id') : { error: true };
        bouton.disabled = false;
        if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
            return messageSondage(erreurSondage(r.error, 'Modification impossible. Réessaie dans un instant.'), true);
        }
        await rechargerSondages();
        messageSondage(s.clos ? 'Sondage rouvert.' : 'Sondage clôturé.');
    }

    async function supprimerSondage(s, bouton) {
        if (!window.confirm('Supprimer le sondage « ' + s.question + ' » et tous ses votes ?')) return;
        bouton.disabled = true;
        const c = sb();
        const r = c ? await c.from('sondages').delete().eq('id', s.id).select('id') : { error: true };
        bouton.disabled = false;
        if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
            return messageSondage(erreurSondage(r.error, 'Suppression impossible. Réessaie dans un instant.'), true);
        }
        await rechargerSondages();
        messageSondage('Sondage supprimé.');
    }

    function brancherSondageAccueil() {
        const form = document.getElementById('panneau-accueil-sondage');
        if (!form) return;
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (!monCompte || !peutParticiperSondages(monCompte)) return;
            const zoneErreur = document.getElementById('erreur-accueil-sondage');
            cacher(zoneErreur);
            const question = document.getElementById('accueil-sondage-question').value.replace(/\s+/g, ' ').trim();
            if (question.length < 5 || question.length > 200) return montrerErreur(zoneErreur, 'La question doit faire entre 5 et 200 caractères.');
            const options = [...document.querySelectorAll('#accueil-sondage-options .sondage-option-champ')]
                .map(champ => champ.value.replace(/\s+/g, ' ').trim())
                .filter(Boolean);
            if (options.length < SONDAGE_MIN_OPTIONS) return montrerErreur(zoneErreur, 'Ajoute au moins deux options.');
            if (options.length > SONDAGE_MAX_OPTIONS) return montrerErreur(zoneErreur, SONDAGE_MAX_OPTIONS + ' options au maximum.');
            if (options.some(o => o.length > 120)) return montrerErreur(zoneErreur, 'Une option ne doit pas dépasser 120 caractères.');
            if (new Set(options.map(o => o.toLowerCase())).size !== options.length) return montrerErreur(zoneErreur, 'Deux options ont le même texte.');
            const bouton = document.getElementById('btn-accueil-sondage-lancer');
            bouton.disabled = true;
            const c = sb();
            if (!c) { bouton.disabled = false; return montrerErreur(zoneErreur, 'Lancement impossible.'); }
            const { data, error } = await c.from('sondages').insert({ question, cree_par: monCompte.id }).select('id').single();
            if (error || !data || !data.id) {
                bouton.disabled = false;
                return montrerErreur(zoneErreur, erreurSondage(error, 'Lancement impossible. Réessaie dans un instant.'));
            }
            const { error: errOptions } = await c.from('sondage_options').insert(
                options.map((texte, i) => ({ sondage_id: data.id, texte, ordre: i }))
            );
            bouton.disabled = false;
            if (errOptions) {
                // Sondage sans options : on l'efface pour ne pas laisser de trace incomplète.
                await c.from('sondages').delete().eq('id', data.id);
                return montrerErreur(zoneErreur, erreurSondage(errOptions, 'Lancement impossible. Réessaie dans un instant.'));
            }
            form.reset();
            document.getElementById('accueil-sondage-options').textContent = '';
            preparerOptionsSondage();
            form.hidden = true;
            document.getElementById('btn-accueil-sondage').setAttribute('aria-expanded', 'false');
            await rechargerSondages();
            messageSondage('Sondage lancé.');
            const section = document.getElementById('sondages');
            if (section && !section.hidden) {
                try { section.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { section.scrollIntoView(); }
            }
        });
    }

    function preparerActionsAccueil() {
        const strip = document.getElementById('accueil-actions');
        if (!strip) return;
        const peutAnn = peutPublier();
        const peutSond = peutParticiperSondages(monCompte);
        strip.hidden = !(peutAnn || peutSond);
        if (!peutAnn && !peutSond) return;

        const bAnnonce = document.getElementById('btn-accueil-annonce');
        const bSondage = document.getElementById('btn-accueil-sondage');
        const pAnnonce = document.getElementById('panneau-accueil-annonce');
        const pSondage = document.getElementById('panneau-accueil-sondage');
        bAnnonce.hidden = !peutAnn;
        bSondage.hidden = !peutSond;
        const aide = document.getElementById('accueil-actions-aide');
        if (aide) {
            aide.textContent = peutAnn && peutSond
                ? 'Publie une annonce ou lance un sondage sans quitter l’accueil.'
                : (peutAnn ? 'Publie une annonce sans quitter l’accueil.' : 'Lance un sondage interne sans quitter l’accueil.');
        }

        function basculer(panneau, autrePanneau, bouton, autreBouton, focusId) {
            const ouvrir = panneau.hidden;
            panneau.hidden = !ouvrir;
            autrePanneau.hidden = true;
            bouton.setAttribute('aria-expanded', String(ouvrir));
            autreBouton.setAttribute('aria-expanded', 'false');
            if (ouvrir) {
                const champ = document.getElementById(focusId);
                if (champ) { try { champ.focus({ preventScroll: false }); } catch (e) {} }
            }
        }
        function fermer(panneau, bouton) {
            panneau.hidden = true;
            bouton.setAttribute('aria-expanded', 'false');
        }

        bAnnonce.addEventListener('click', () => basculer(pAnnonce, pSondage, bAnnonce, bSondage, 'accueil-annonce-titre'));
        bSondage.addEventListener('click', () => {
            preparerOptionsSondage();
            basculer(pSondage, pAnnonce, bSondage, bAnnonce, 'accueil-sondage-question');
        });
        document.getElementById('btn-accueil-annonce-annuler').addEventListener('click', () => fermer(pAnnonce, bAnnonce));
        document.getElementById('btn-accueil-sondage-annuler').addEventListener('click', () => fermer(pSondage, bSondage));
        if (peutAnn) brancherAnnonceAccueil();
        if (peutSond) {
            document.getElementById('accueil-sondage-ajouter').addEventListener('click', () => ajouterOptionSondage());
            document.querySelectorAll('#accueil-sondage-modeles .sondage-modele').forEach(modele => {
                modele.addEventListener('click', () => {
                    preparerOptionsSondage(String(modele.getAttribute('data-options') || '').split('|').filter(Boolean));
                    const premier = document.querySelector('#accueil-sondage-options .sondage-option-champ');
                    if (premier) { try { premier.focus(); } catch (e) {} }
                });
            });
            brancherSondageAccueil();
            rendreSondages();
        }
    }

    // Un clic sur une carte de membre officielle : on vide l'extra de la modale.
    // Si la fiche est reliée à un compte, on ouvre notre propre vue (capture : avant le onclick natif).
    grille.addEventListener('click', e => {
        const carte = e.target.closest ? e.target.closest('.membre-mini') : null;
        viderExtra();
        if (carte && carte._compte) {
            e.preventDefault();
            e.stopPropagation();
            ouvrirProfil(carte._compte, carte);
        }
    }, true);
    // Les cartes du Bureau utilisent la modale native : on nettoie l'extra avant.
    document.addEventListener('click', e => {
        if (e.target.closest && e.target.closest('.bureau-mini')) viderExtra();
    }, true);

    // ----- Chargement -----
    (async function init() {
        if (!sb()) return; // Supabase non configuré : la page reste telle quelle
        let comptes = null, annonces = null, moi = null, reactions = null;
        try {
            [comptes, annonces, moi, reactions] = await Promise.all([chargerMembres(), chargerAnnonces(), chargerMoi(), chargerReactions()]);
        } catch (e) {
            return;
        }
        if (!Array.isArray(comptes)) return; // service indisponible : la page reste telle quelle
        monCompte = moi && moi.etat === 'connecte' ? moi.compte : null;

        // Boutons « Mon compte » de la barre de navigation (ordinateur et mobile)
        if (monCompte) {
            const titreCompte = 'Mon compte : ' + monCompte.nom + ' (' + (LIBELLE_ROLE[monCompte.role] || 'Membre') + ')';
            ['lienCompte', 'lienCompteBarre'].forEach(id => {
                const lien = document.getElementById(id);
                if (!lien) return;
                lien.classList.add('connecte');
                lien.title = titreCompte;
                lien.setAttribute('aria-label', titreCompte);
            });
            const lienMobile = document.getElementById('lienCompteMobile');
            if (lienMobile) lienMobile.textContent = 'Mon compte · ' + monCompte.nom;
        }

        // Sondages internes : chargés seulement pour les comptes autorisés (bureau, président du groupe SEC, modérateur).
        if (peutParticiperSondages(monCompte)) {
            try {
                const lus = await chargerSondages();
                sondagesOk = Array.isArray(lus);
                sondages = Array.isArray(lus) ? lus : [];
            } catch (e) {
                sondagesOk = false;
            }
        }
        preparerActionsAccueil();

        // Fiches officielles reliées à un compte
        grille.querySelectorAll('.membre-mini[data-fiche]').forEach(carte => {
            const fiche = carte.getAttribute('data-fiche');
            const compte = comptes.find(c => c.fiche === fiche);
            if (compte) {
                carte._compte = compte;
                carte.classList.add('a-un-compte');
                carte.title = 'Compte relié : ' + compte.nom;
            }
        });

        // Barre d'appel à l'action sous la grille officielle : pour les visiteurs seulement
        // (un compte connecté passe par le bouton « Mon compte » de la barre de navigation).
        let apres = grille;
        if (!monCompte) {
            const barre = el('div', 'membres-bar');
            const texteBarre = el('div', 'membres-bar-texte');
            texteBarre.append(
                el('strong', '', 'Toi aussi, rejoins « Nos membres »'),
                el('span', '', 'Crée ton compte, écris ta bio et découvre les rôles du site.')
            );
            const lienBarre = el('a', 'compte-btn primaire', 'Créer mon compte');
            lienBarre.href = '/compte/';
            barre.append(texteBarre, lienBarre);
            grille.parentElement.insertBefore(barre, grille.nextSibling);
            apres = barre;
        }

        // Membres du site (comptes sans fiche officielle)
        const libres = comptes.filter(c => !c.fiche);
        if (libres.length) {
            const bloc = el('div', 'membres-site');
            bloc.id = 'membres-site';
            const grilleSite = el('div', 'membres-grid');
            libres.forEach(c => grilleSite.append(carteCompte(c)));
            bloc.append(el('h3', 'membres-site-titre', 'Membres du site'), grilleSite);
            grille.parentElement.insertBefore(bloc, apres.nextSibling);
            apres = bloc;
        }

        if (Array.isArray(annonces)) {
            annoncesListe = annonces;
            if (reactions) etatReactions = reactions;
            afficherAnnonces();
        }
    })();
})();

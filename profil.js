// ===== PAGE /profil/ : profil public d'un membre =====
// Adresse : /profil/?id=<identifiant> (ou /profil/?nom=<nom>, ou /profil/<nom> redirigé par 404.html).
// Affiche la photo, le rôle, la fiche, les rôles Discord, la bio et les annonces publiées du membre.
// Les données viennent de Supabase (vue profils_publics, annonces).
(function () {
    const section = document.getElementById('profil-page');
    if (!section || !window.FSEComptes) return;

    const {
        LIBELLE_ROLE, REACTIONS, el, dateFr, adresseProfil, estUrlAvatar, remplirAvatar, copierTexte, remplirTexteAvecLiens, sb,
        chargerProfilPublic, chargerProfilPublicParNom, chargerAnnonces, chargerReactions, chargerReponsesAnnonces,
        zoneReponsesAnnonce, chargerMoi, estModerateur, tableDisponible
    } = window.FSEComptes;

    const zoneChargement = document.getElementById('profil-chargement');
    const vueProfil = document.getElementById('profil-vue');
    const zoneProfil = document.getElementById('profil-contenu');
    const blocErreur = document.getElementById('profil-erreur');
    const blocErreurTitre = document.getElementById('profil-erreur-titre');
    const blocErreurTexte = document.getElementById('profil-erreur-texte');
    const titrePage = document.getElementById('profil-titre');
    const sousTitrePage = document.getElementById('profil-sous-titre');

    const params = new URLSearchParams(location.search);
    const idDemande = (params.get('id') || '').trim();
    const nomDemande = (params.get('nom') || '').trim();
    const MOTIF_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let monCompte = null;
    let reactions = { compte: {}, miennes: {} };
    let reponsesDispo = false;
    let reponses = {};
    let profilAffiche = null;
    let annoncesProfil = [];
    let zoneAnnoncesProfil = null;
    let zoneListeAnnonces = null;
    let zoneStatsProfil = null;
    let presidentGroupe = null; // nom du président du groupe SEC (groupe.json), chargé une seule fois

    // Président du groupe SEC : même source que l'accueil et l'annuaire (groupe.json).
    async function chargerPresidentGroupe() {
        if (presidentGroupe !== null) return presidentGroupe;
        try {
            const rep = await fetch('/groupe.json');
            const d = rep.ok ? await rep.json() : {};
            presidentGroupe = typeof d.president === 'string' ? d.president.trim() : '';
        } catch (e) { presidentGroupe = ''; }
        return presidentGroupe;
    }

    function normaliserNom(texte) {
        return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function estPresidentGroupe(p) {
        return !!(p && p.fiche && presidentGroupe && normaliserNom(p.fiche) === normaliserNom(presidentGroupe));
    }

    function afficherErreur(titre, message) {
        if (zoneChargement) zoneChargement.hidden = true;
        if (vueProfil) vueProfil.hidden = true;
        if (blocErreurTitre && titre) blocErreurTitre.textContent = titre;
        if (blocErreurTexte) blocErreurTexte.textContent = message;
        if (blocErreur) blocErreur.hidden = false;
    }

    function majCanonique(id) {
        const lien = document.querySelector('link[rel="canonical"]');
        if (lien) lien.href = 'https://fse.my.to/profil/?id=' + encodeURIComponent(id);
    }

    // ===== Résumé d'activité : annonces, réactions et réponses reçues =====
    function accorde(nombre, singulier, pluriel) {
        return nombre > 1 ? pluriel : singulier;
    }

    function majStatsProfil(zone, annonces) {
        if (!zone) return;
        let reactionsRecues = 0;
        let reponsesRecues = 0;
        annonces.forEach(a => {
            const compte = (reactions.compte && reactions.compte[a.id]) || {};
            Object.keys(compte).forEach(cle => { reactionsRecues += Number(compte[cle]) || 0; });
            reponsesRecues += (reponses[a.id] || []).length;
        });
        const stats = [
            [annonces.length, 'annonce publiée', 'annonces publiées'],
            [reactionsRecues, 'réaction reçue', 'réactions reçues'],
            [reponsesRecues, 'réponse reçue', 'réponses reçues']
        ];
        zone.textContent = '';
        stats.forEach(([nombre, singulier, pluriel]) => {
            const puce = el('span', 'profil-stat');
            puce.append(el('strong', '', String(nombre)), document.createTextNode(' ' + accorde(nombre, singulier, pluriel)));
            zone.append(puce);
        });
        zone.hidden = false;
    }

    // ===== Partage du profil =====
    let minuteurPartage = null;

    function direPartage(zone, texte, erreur) {
        if (!zone) return;
        zone.textContent = texte;
        zone.classList.toggle('est-erreur', !!erreur);
        zone.hidden = false;
        clearTimeout(minuteurPartage);
        minuteurPartage = setTimeout(() => { zone.hidden = true; }, 7000);
    }

    // Feuille de partage du téléphone ou du navigateur si elle existe ; sinon copie du lien.
    async function partagerProfil(p, zoneEtat) {
        const url = location.origin + adresseProfil(p.id);
        const titre = p.nom + ' — Profil — FSE';
        const texte = 'Le profil de ' + p.nom + ' sur le site de la FSE';
        if (navigator.share) {
            try {
                await navigator.share({ title: titre, text: texte, url });
                return;
            } catch (e) {
                if (e && e.name === 'AbortError') return; // partage annulé par la personne
            }
        }
        const ok = await copierTexte(url);
        direPartage(zoneEtat, ok ? 'Lien du profil copié.' : 'Copie impossible. Le lien est : ' + url, !ok);
    }

    // ===== Visionneuse de la photo de profil =====
    function ouvrirVisionneuse(p) {
        const dialogue = document.getElementById('profil-visionneuse');
        const img = document.getElementById('profil-visionneuse-img');
        if (!dialogue || !img) return;
        img.src = p.avatarUrl;
        img.alt = 'Photo de profil de ' + p.nom;
        if (typeof dialogue.showModal === 'function') {
            if (!dialogue.open) dialogue.showModal();
        } else {
            window.open(p.avatarUrl, '_blank', 'noopener');
        }
    }

    function brancherVisionneuse() {
        const dialogue = document.getElementById('profil-visionneuse');
        if (!dialogue) return;
        const img = document.getElementById('profil-visionneuse-img');
        const fermer = document.getElementById('profil-visionneuse-fermer');
        if (fermer) fermer.addEventListener('click', () => dialogue.close());
        dialogue.addEventListener('click', e => {
            if (e.target === dialogue) dialogue.close();
        });
        dialogue.addEventListener('close', () => {
            if (img) img.removeAttribute('src');
        });
    }

    // ===== Annonces publiées par le membre =====
    function afficherAnnoncesProfil() {
        if (!zoneListeAnnonces || !profilAffiche) return;
        zoneListeAnnonces.textContent = '';
        if (!annoncesProfil.length) {
            zoneListeAnnonces.append(el('p', 'compte-vide', 'Aucune annonce publiée pour le moment.'));
        } else {
            annoncesProfil.forEach(a => zoneListeAnnonces.append(carteAnnoncePublique(a)));
        }
        majStatsProfil(zoneStatsProfil, annoncesProfil);
    }

    function carteAnnoncePublique(a) {
        const p = profilAffiche;
        const carte = el('article', 'annonce-card' + (a.epingle ? ' epinglee' : ''));
        carte.id = 'annonce-' + a.id;
        const tete = el('div', 'annonce-tete');
        tete.append(
            el('strong', '', a.auteurNom || p.nom),
            el('span', 'badge-compte role-' + (a.auteurRole || p.role), LIBELLE_ROLE[a.auteurRole || p.role] || 'Visiteur'),
            el('time', 'annonce-date', dateFr(a.creeLe))
        );
        const texte = el('p', 'annonce-texte');
        remplirTexteAvecLiens(texte, a.texte);
        carte.append(tete, el('h3', '', a.titre), texte);

        const compte = (reactions.compte && reactions.compte[a.id]) || {};
        const zoneR = el('div', 'annonce-reactions');
        REACTIONS.forEach(r => {
            const nb = compte[r.cle] || 0;
            if (!nb) return;
            const puce = el('span', 'reaction-chip passive');
            puce.title = r.libelle;
            const emoji = el('span', 'reaction-emoji', r.emoji);
            emoji.setAttribute('aria-hidden', 'true');
            puce.append(emoji, el('span', 'reaction-nb', String(nb)));
            zoneR.append(puce);
        });
        if (zoneR.childNodes.length) carte.append(zoneR);

        const listeRep = reponsesDispo ? (reponses[a.id] || []) : [];
        if (reponsesDispo) {
            const zone = zoneReponsesAnnonce({
                annonceId: a.id,
                reponses: listeRep,
                connecte: !!monCompte,
                peutSupprimer: r => !!(monCompte && (r.auteurId === monCompte.id || estModerateur(monCompte))),
                onEnvoyer: async texte => {
                    if (!monCompte) return false;
                    const c = sb();
                    if (!c) return false;
                    const r = await c.from('annonce_reponses').insert({ annonce_id: a.id, auteur_id: monCompte.id, texte });
                    if (r.error) return false;
                    await rechargerReponses();
                    afficherAnnoncesProfil();
                    return true;
                },
                onSupprimer: async rep => {
                    const c = sb();
                    if (!c) return false;
                    const r = await c.from('annonce_reponses').delete().eq('id', rep.id);
                    if (r.error) return false;
                    await rechargerReponses();
                    afficherAnnoncesProfil();
                    return true;
                }
            });
            if (monCompte || listeRep.length) carte.append(zone);
        }
        return carte;
    }

    async function rechargerReponses() {
        if (!reponsesDispo) return;
        const lues = await chargerReponsesAnnonces();
        if (lues) reponses = lues;
    }

    // ===== Affichage du profil =====
    async function afficherProfilId(id) {
        const r = await chargerProfilPublic(id);
        await afficherProfil(r);
    }

    async function afficherProfil(r) {
        if (r.etat === 'indisponible') {
            afficherErreur('Profil indisponible', 'Le service des comptes ne répond pas pour le moment. Réessaie plus tard.');
            return;
        }
        if (r.etat === 'introuvable') {
            if (titrePage) titrePage.textContent = 'Profil introuvable';
            if (sousTitrePage) sousTitrePage.textContent = 'Ce membre n’existe pas ou son compte a été supprimé.';
            afficherErreur('Profil introuvable', 'Aucun membre ne correspond à cette adresse. Consulte l’annuaire pour trouver la bonne personne.');
            return;
        }
        const p = r.profil;
        profilAffiche = p;
        await chargerPresidentGroupe();
        // Adresse canonique : /profil/?id=<identifiant> (même après /profil/<nom> ou /profil/?nom=<nom>).
        if (idDemande !== p.id) {
            try { history.replaceState(null, '', '/profil/?id=' + encodeURIComponent(p.id)); } catch (e) {}
        }
        majCanonique(p.id);

        document.title = p.nom + ' — Profil — FSE | Fédération Socialiste et Écologiste';
        const ogTitre = document.querySelector('meta[property="og:title"]');
        if (ogTitre) ogTitre.setAttribute('content', p.nom + ' — Profil — FSE');
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute('content', 'Profil public de ' + p.nom + ' sur le site de la Fédération Socialiste et Écologiste (FSE) : photo, rôle, bio et annonces publiées.');

        const presidentDuGroupe = estPresidentGroupe(p) && p.role !== 'president';
        const roleTxt = LIBELLE_ROLE[p.role] || 'Visiteur';
        if (titrePage) titrePage.textContent = p.nom;
        if (sousTitrePage) sousTitrePage.textContent = (presidentDuGroupe ? 'Président du groupe SEC · ' : '') + roleTxt + ' · Inscrit depuis le ' + dateFr(p.creeLe);

        zoneProfil.textContent = '';
        const carte = el('article', 'compte-carte profil-carte');
        const entete = el('div', 'profil-entete');
        const avatar = el('div', 'compte-avatar compte-avatar-grand role-' + p.role);
        avatar.setAttribute('aria-hidden', 'true');
        remplirAvatar(avatar, p.nom, p.avatarUrl);
        if (estUrlAvatar(p.avatarUrl)) {
            const boutonAvatar = el('button', 'profil-avatar-btn');
            boutonAvatar.type = 'button';
            boutonAvatar.title = 'Agrandir la photo';
            boutonAvatar.setAttribute('aria-label', 'Agrandir la photo de profil de ' + p.nom);
            boutonAvatar.append(avatar);
            const imgAvatar = avatar.querySelector('img');
            if (imgAvatar) {
                // Photo indisponible : l'avatar retombe sur les initiales, sans agrandissement.
                imgAvatar.addEventListener('error', () => {
                    if (boutonAvatar.parentNode) boutonAvatar.replaceWith(avatar);
                }, { once: true });
            }
            boutonAvatar.addEventListener('click', () => ouvrirVisionneuse(p));
            entete.append(boutonAvatar);
        } else {
            entete.append(avatar);
        }
        const infos = el('div', 'profil-infos');
        infos.append(el('h2', '', p.nom));
        const meta = el('div', 'compte-meta');
        meta.append(el('span', 'badge-compte role-' + p.role, roleTxt));
        if (presidentDuGroupe) meta.append(el('span', 'badge-compte role-president', 'Président du groupe SEC'));
        if (p.fiche) meta.append(el('span', 'compte-puce-fiche', 'Fiche : ' + p.fiche));
        meta.append(el('span', '', 'Inscrit depuis le ' + dateFr(p.creeLe)));
        infos.append(meta);
        if (p.rolesDiscord.length) {
            const tags = el('div', 'profil-tags');
            p.rolesDiscord.forEach(rd => tags.append(el('span', 'profil-tag', rd)));
            infos.append(tags);
        }
        entete.append(infos);
        carte.append(entete);
        carte.append(el('h3', '', 'Bio'));
        const bio = el('p', 'annonce-texte');
        if (p.bio) remplirTexteAvecLiens(bio, p.bio);
        else bio.textContent = 'Ce membre n’a pas encore écrit de bio.';
        carte.append(bio);
        zoneStatsProfil = el('div', 'profil-stats');
        zoneStatsProfil.hidden = true;
        carte.append(zoneStatsProfil);
        const actions = el('div', 'profil-actions');
        const retour = el('a', 'compte-btn discret', '← Tous les membres');
        retour.href = '/membre/';
        const etatPartage = el('p', 'compte-succes profil-partage-etat');
        etatPartage.setAttribute('role', 'status');
        etatPartage.hidden = true;
        const partager = el('button', 'compte-btn discret', 'Partager');
        partager.type = 'button';
        partager.title = 'Partager le lien de ce profil';
        partager.addEventListener('click', () => partagerProfil(p, etatPartage));
        actions.append(retour, partager);
        if (monCompte && monCompte.id === p.id) {
            const modif = el('a', 'compte-btn primaire', 'Modifier mon profil');
            modif.href = '/compte/#profil';
            actions.append(modif);
            const compte = el('a', 'compte-btn discret', 'Mon compte');
            compte.href = '/compte/';
            actions.append(compte);
        }
        carte.append(actions, etatPartage);
        zoneProfil.append(carte);

        zoneAnnoncesProfil = el('div', 'profil-annonces');
        zoneAnnoncesProfil.append(el('h3', 'profil-section-titre', 'Annonces publiées'));
        zoneListeAnnonces = el('div', 'profil-annonces-liste');
        zoneAnnoncesProfil.append(zoneListeAnnonces);
        zoneProfil.append(zoneAnnoncesProfil);
        const annonces = await chargerAnnonces();
        if (!Array.isArray(annonces)) {
            annoncesProfil = [];
            zoneListeAnnonces.append(el('p', 'compte-vide', 'Lecture des annonces impossible pour le moment.'));
        } else {
            annoncesProfil = annonces.filter(a => a.auteurId === p.id && !a.brouillon && !a.archivee);
            afficherAnnoncesProfil();
        }
        if (zoneChargement) zoneChargement.hidden = true;
        vueProfil.hidden = false;
    }

    // ===== Démarrage =====
    (async function init() {
        brancherVisionneuse();
        if (!idDemande && !nomDemande) {
            location.replace('/membre/');
            return;
        }
        const c = sb();
        if (!c) {
            afficherErreur('Comptes indisponibles', 'Le service des comptes n’est pas disponible pour le moment. Réessaie plus tard.');
            return;
        }
        let moi = null;
        try { moi = await chargerMoi(); } catch (e) { moi = null; }
        monCompte = moi && moi.etat === 'connecte' ? moi.compte : null;

        const [dispoRep, luesReact] = await Promise.all([
            tableDisponible('annonce_reponses'),
            chargerReactions()
        ]);
        const luesRep = dispoRep ? await chargerReponsesAnnonces() : null;
        reponsesDispo = !!dispoRep && luesRep !== null;
        reponses = luesRep || {};
        if (luesReact) reactions = luesReact;

        if (idDemande) {
            if (!MOTIF_UUID.test(idDemande)) {
                // Identifiant qui n'a pas la forme d'un compte : inutile d'interroger la base.
                if (titrePage) titrePage.textContent = 'Profil introuvable';
                if (sousTitrePage) sousTitrePage.textContent = 'Ce membre n’existe pas ou son compte a été supprimé.';
                afficherErreur('Profil introuvable', 'Aucun membre ne correspond à cette adresse. Consulte l’annuaire pour trouver la bonne personne.');
                return;
            }
            await afficherProfilId(idDemande);
            return;
        }
        const r = await chargerProfilPublicParNom(nomDemande);
        if (r.etat === 'ok') {
            // Le nom correspond à un membre : l'adresse devient /profil/?id=…
            const p = r.profil;
            try { history.replaceState(null, '', '/profil/?id=' + encodeURIComponent(p.id)); } catch (e) {}
            await afficherProfil(r);
            return;
        }
        if (r.etat === 'indisponible') {
            afficherErreur('Profil indisponible', 'Le service des comptes ne répond pas pour le moment. Réessaie plus tard.');
            return;
        }
        // Profil introuvable par le nom : même message que pour un identifiant inconnu.
        if (titrePage) titrePage.textContent = 'Profil introuvable';
        if (sousTitrePage) sousTitrePage.textContent = 'Ce membre n’existe pas ou son compte a été supprimé.';
        afficherErreur('Profil introuvable', 'Aucun membre ne correspond à cette adresse. Consulte l’annuaire pour trouver la bonne personne.');
    })();
})();

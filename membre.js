// ===== PAGE /membre/ : annuaire des membres et profil public =====
// Sans paramètre : annuaire de tous les comptes du site (recherche par nom ou bio, filtre par rôle, tri).
// Avec ?id=<identifiant> : profil public d'un membre (rôle, fiche, rôles Discord, bio, annonces publiées
// avec leurs réponses). Les données viennent de Supabase (vue profils_publics, annonces).
(function () {
    const section = document.getElementById('membres-page');
    if (!section || !window.FSEComptes) return;

    const {
        LIBELLE_ROLE, REACTIONS, el, dateFr, initiales, remplirTexteAvecLiens, sb,
        chargerMembres, chargerProfilPublic, chargerAnnonces, chargerReactions, chargerReponsesAnnonces,
        zoneReponsesAnnonce, chargerMoi, estModerateur, tableDisponible
    } = window.FSEComptes;

    const zoneChargement = document.getElementById('membres-chargement');
    const vueAnnuaire = document.getElementById('annuaire-vue');
    const vueProfil = document.getElementById('profil-vue');
    const zoneProfil = document.getElementById('profil-contenu');
    const blocErreur = document.getElementById('membres-erreur');
    const blocErreurTexte = document.getElementById('membres-erreur-texte');
    const titrePage = document.getElementById('membres-titre');
    const sousTitrePage = document.getElementById('membres-sous-titre');

    const params = new URLSearchParams(location.search);
    const idDemande = (params.get('id') || '').trim();
    let monCompte = null;
    let membres = [];
    let reactions = { compte: {}, miennes: {} };
    let reponsesDispo = false;
    let reponses = {};
    let profilAffiche = null;
    let annoncesProfil = [];
    let zoneAnnoncesProfil = null;

    function normaliser(texte) {
        return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function afficherErreur(titre, message) {
        if (zoneChargement) zoneChargement.hidden = true;
        if (blocErreurTexte) blocErreurTexte.textContent = message;
        if (blocErreur) {
            const h = blocErreur.querySelector('h2');
            if (h && titre) h.textContent = titre;
            blocErreur.hidden = false;
        }
    }

    // ===== Annuaire =====
    function carteMembre(m) {
        const carte = el('a', 'membre-mini compte-site membre-lien');
        carte.href = '/membre/?id=' + encodeURIComponent(m.id);
        const avatar = el('div', 'avatar avatar-init');
        if (m.role === 'moderateur' || m.role === 'president') avatar.classList.add('president');
        else if (m.role === 'bureau' || m.role === 'depute') avatar.classList.add('bureau');
        avatar.textContent = initiales(m.nom);
        avatar.setAttribute('aria-hidden', 'true');
        carte.append(avatar, el('h4', '', m.nom), el('div', 'badge-compte role-' + (m.role || 'visiteur'), LIBELLE_ROLE[m.role] || 'Visiteur'));
        if (m.fiche) carte.append(el('span', 'membre-fiche', 'Fiche : ' + m.fiche));
        if (m.bio) {
            const bio = m.bio.length > 110 ? m.bio.slice(0, 107).replace(/\s+\S*$/, '') + '…' : m.bio;
            carte.append(el('p', 'membre-bio-courte', bio));
        }
        carte.append(el('span', 'membre-depuis', 'Inscrit depuis le ' + dateFr(m.creeLe)));
        return carte;
    }

    function initialiserAnnuaire() {
        const champRecherche = document.getElementById('annuaire-recherche');
        const selRole = document.getElementById('annuaire-role');
        const selTri = document.getElementById('annuaire-tri');
        const grille = document.getElementById('annuaire-grille');
        const compteur = document.getElementById('annuaire-compteur');
        const vide = document.getElementById('annuaire-vide');

        function filtrerTrier() {
            const q = normaliser(champRecherche.value).trim();
            const role = selRole.value;
            const tri = selTri.value;
            let liste = membres.filter(m => {
                if (role && role !== 'tous') {
                    if (role === 'fiche') { if (!m.fiche) return false; }
                    else if ((m.role || 'visiteur') !== role) return false;
                }
                if (q && !normaliser([m.nom, m.bio || '', m.fiche || ''].join(' ')).includes(q)) return false;
                return true;
            });
            if (tri === 'recent') liste = liste.slice().sort((a, b) => String(b.creeLe).localeCompare(String(a.creeLe)));
            else if (tri === 'nom') liste = liste.slice().sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr', { sensitivity: 'base' }));
            else liste = liste.slice().sort((a, b) => String(a.creeLe).localeCompare(String(b.creeLe)));
            grille.textContent = '';
            compteur.textContent = liste.length + (liste.length > 1 ? ' membres' : ' membre') + (liste.length !== membres.length ? ' sur ' + membres.length : '');
            vide.hidden = liste.length > 0;
            if (!liste.length) {
                vide.textContent = 'Aucun membre ne correspond à ta recherche.';
                return;
            }
            liste.forEach(m => grille.append(carteMembre(m)));
        }

        champRecherche.addEventListener('input', filtrerTrier);
        selRole.addEventListener('change', filtrerTrier);
        selTri.addEventListener('change', filtrerTrier);
        filtrerTrier();
    }

    // ===== Profil public =====
    function afficherAnnoncesProfil() {
        if (!zoneAnnoncesProfil || !profilAffiche) return;
        zoneAnnoncesProfil.textContent = '';
        if (!annoncesProfil.length) {
            zoneAnnoncesProfil.append(el('p', 'compte-vide', 'Aucune annonce publiée pour le moment.'));
            return;
        }
        annoncesProfil.forEach(a => zoneAnnoncesProfil.append(carteAnnoncePublique(a)));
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

    async function afficherProfil(id) {
        const r = await chargerProfilPublic(id);
        if (r.etat === 'indisponible') {
            afficherErreur('Profil indisponible', 'Le service des comptes ne répond pas pour le moment. Réessaie plus tard.');
            return;
        }
        if (r.etat === 'introuvable') {
            titrePage.textContent = 'Profil introuvable';
            sousTitrePage.textContent = 'Ce membre n’existe pas ou son compte a été supprimé.';
            afficherErreur('Profil introuvable', 'Aucun membre ne correspond à cette adresse. Consulte l’annuaire pour trouver la bonne personne.');
            const retour = document.createElement('a');
            retour.className = 'compte-btn primaire';
            retour.href = '/membre/';
            retour.textContent = '← Voir l’annuaire des membres';
            blocErreur.append(retour);
            return;
        }
        const p = r.profil;
        profilAffiche = p;
        document.title = p.nom + ' — Membres — FSE | Fédération Socialiste et Écologiste';
        titrePage.textContent = p.nom;
        const roleTxt = LIBELLE_ROLE[p.role] || 'Visiteur';
        sousTitrePage.textContent = roleTxt + ' · Inscrit depuis le ' + dateFr(p.creeLe);

        zoneProfil.textContent = '';
        const carte = el('article', 'compte-carte profil-carte');
        const entete = el('div', 'profil-entete');
        const avatar = el('div', 'compte-avatar role-' + p.role);
        avatar.textContent = initiales(p.nom);
        avatar.setAttribute('aria-hidden', 'true');
        const infos = el('div', 'profil-infos');
        infos.append(el('h2', '', p.nom));
        const meta = el('div', 'compte-meta');
        meta.append(el('span', 'badge-compte role-' + p.role, roleTxt));
        if (p.fiche) meta.append(el('span', 'compte-puce-fiche', 'Fiche : ' + p.fiche));
        meta.append(el('span', '', 'Inscrit depuis le ' + dateFr(p.creeLe)));
        infos.append(meta);
        if (p.rolesDiscord.length) {
            const tags = el('div', 'profil-tags');
            p.rolesDiscord.forEach(rd => tags.append(el('span', 'profil-tag', rd)));
            infos.append(tags);
        }
        entete.append(avatar, infos);
        carte.append(entete);
        carte.append(el('h3', '', 'Bio'));
        const bio = el('p', 'annonce-texte');
        if (p.bio) remplirTexteAvecLiens(bio, p.bio);
        else bio.textContent = 'Ce membre n’a pas encore écrit de bio.';
        carte.append(bio);
        const actions = el('div', 'profil-actions');
        const retour = el('a', 'compte-btn discret', '← Tous les membres');
        retour.href = '/membre/';
        actions.append(retour);
        if (monCompte && monCompte.id === p.id) {
            const modif = el('a', 'compte-btn primaire', 'Modifier mon profil');
            modif.href = '/compte/#profil';
            actions.append(modif);
        }
        carte.append(actions);
        zoneProfil.append(carte);

        zoneAnnoncesProfil = el('div', 'profil-annonces');
        zoneAnnoncesProfil.append(el('h3', 'profil-section-titre', 'Annonces publiées'));
        zoneProfil.append(zoneAnnoncesProfil);
        const annonces = await chargerAnnonces();
        if (!Array.isArray(annonces)) {
            annoncesProfil = [];
            zoneAnnoncesProfil.append(el('p', 'compte-vide', 'Lecture des annonces impossible pour le moment.'));
        } else {
            annoncesProfil = annonces.filter(a => a.auteurId === p.id && !a.brouillon && !a.archivee);
            afficherAnnoncesProfil();
        }
        if (zoneChargement) zoneChargement.hidden = true;
        vueProfil.hidden = false;
    }

    // ===== Démarrage =====
    (async function init() {
        const c = sb();
        if (!c) {
            afficherErreur('Comptes indisponibles', 'Le service des comptes n’est pas disponible pour le moment. Réessaie plus tard.');
            return;
        }
        let moi = null;
        try { moi = await chargerMoi(); } catch (e) { moi = null; }
        monCompte = moi && moi.etat === 'connecte' ? moi.compte : null;

        if (idDemande) {
            const [dispoRep, luesReact] = await Promise.all([
                tableDisponible('annonce_reponses'),
                chargerReactions()
            ]);
            const luesRep = dispoRep ? await chargerReponsesAnnonces() : null;
            reponsesDispo = !!dispoRep && luesRep !== null;
            reponses = luesRep || {};
            if (luesReact) reactions = luesReact;
            await afficherProfil(idDemande);
            return;
        }

        titrePage.textContent = 'Membres du site';
        sousTitrePage.textContent = 'Recherche un membre, filtre par rôle et découvre les profils de la FSE.';
        const lus = await chargerMembres();
        if (!Array.isArray(lus)) {
            afficherErreur('Annuaire indisponible', 'L’annuaire des membres ne répond pas pour le moment. Réessaie plus tard.');
            return;
        }
        membres = lus;
        if (zoneChargement) zoneChargement.hidden = true;
        vueAnnuaire.hidden = false;
        initialiserAnnuaire();
    })();
})();

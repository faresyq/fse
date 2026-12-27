// ===== PAGE /membre/ : annuaire des membres =====
// Annuaire de tous les comptes du site (recherche par nom, bio ou fiche, filtre par rôle, tri).
// Chaque carte mène à la page de profil public (/profil/?id=…).
// Les anciennes adresses /membre/?id=… sont redirigées vers /profil/?id=….
(function () {
    const section = document.getElementById('membres-page');
    if (!section || !window.FSEComptes) return;

    const { LIBELLE_ROLE, el, dateFr, remplirAvatar, chargerMembres } = window.FSEComptes;

    const params = new URLSearchParams(location.search);
    const idDemande = (params.get('id') || '').trim();
    if (idDemande) {
        location.replace('/profil/?id=' + encodeURIComponent(idDemande));
        return;
    }

    const zoneChargement = document.getElementById('membres-chargement');
    const vueAnnuaire = document.getElementById('annuaire-vue');
    const blocErreur = document.getElementById('membres-erreur');
    const blocErreurTexte = document.getElementById('membres-erreur-texte');
    const titrePage = document.getElementById('membres-titre');
    const sousTitrePage = document.getElementById('membres-sous-titre');
    let membres = [];
    let presidentGroupe = '';

    function normaliser(texte) {
        return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    // Président du groupe SEC (groupe.json, mis à jour automatiquement par l'action GitHub).
    async function chargerPresidentGroupe() {
        try {
            const rep = await fetch('/groupe.json');
            if (!rep.ok) return '';
            const d = await rep.json();
            return typeof d.president === 'string' ? d.president.trim() : '';
        } catch (e) { return ''; }
    }

    function estPresidentGroupe(m) {
        return !!(m && m.fiche && presidentGroupe && normaliser(m.fiche) === normaliser(presidentGroupe));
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
        carte.href = '/profil/?id=' + encodeURIComponent(m.id);
        const avatar = el('div', 'avatar avatar-init');
        if (m.role === 'moderateur' || m.role === 'president') avatar.classList.add('president');
        else if (m.role === 'bureau' || m.role === 'depute') avatar.classList.add('bureau');
        remplirAvatar(avatar, m.nom, m.avatarUrl);
        avatar.setAttribute('aria-hidden', 'true');
        carte.append(avatar, el('h4', '', m.nom), el('div', 'badge-compte role-' + (m.role || 'visiteur'), LIBELLE_ROLE[m.role] || 'Visiteur'));
        if (estPresidentGroupe(m) && m.role !== 'president') carte.append(el('span', 'badge-compte role-president', 'Président du groupe SEC'));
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
                    else if (role === 'president') { if ((m.role || 'visiteur') !== 'president' && !estPresidentGroupe(m)) return false; }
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

    // ===== Démarrage =====
    (async function init() {
        const [lus, president] = await Promise.all([chargerMembres(), chargerPresidentGroupe()]);
        if (!Array.isArray(lus)) {
            afficherErreur('Annuaire indisponible', 'L’annuaire des membres ne répond pas pour le moment. Réessaie plus tard.');
            return;
        }
        membres = lus;
        presidentGroupe = president;
        if (titrePage) titrePage.textContent = 'Membres du site';
        if (sousTitrePage) sousTitrePage.textContent = 'Recherche un membre, filtre par rôle et découvre les profils de la FSE.';
        if (zoneChargement) zoneChargement.hidden = true;
        vueAnnuaire.hidden = false;
        initialiserAnnuaire();
    })();
})();

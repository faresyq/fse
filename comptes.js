// ===== COMPTES : profils dans « Nos membres » et annonces du groupe (accueil) =====
// Lit les comptes et les annonces sur Supabase (voir comptes-commun.js et config-supabase.js).
// Sans configuration Supabase (site statique seul), le script s'arrête sans rien changer à la page.
(function () {
    const grille = document.querySelector('#membres .membres-grid');
    if (!grille || !window.FSEComptes) return;

    // Aides partagées avec la page /compte/ (comptes-commun.js).
    const { LIBELLE_ROLE, el, dateFr, initiales, sb, chargerMembres, chargerAnnonces, chargerReactions, chargerMoi } = window.FSEComptes;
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
        if (compte.role === 'moderateur') avatar.classList.add('president');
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

    // Le bureau, les députés et le modérateur peuvent épingler une annonce (même règle que la publication).
    function peutEpingler() {
        return !!(monCompte && ['bureau', 'depute', 'moderateur'].includes(monCompte.role));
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
        if (!annoncesListe.length) {
            section.hidden = true;
            return;
        }
        section.hidden = false;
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
            if (peutEpingler()) actions.append(boutonEpingler(a));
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

        // Bouton « Mon compte » de la barre de navigation
        const lien = document.getElementById('lienCompte');
        if (lien && monCompte) {
            lien.classList.add('connecte');
            lien.title = 'Mon compte : ' + monCompte.nom + ' (' + (LIBELLE_ROLE[monCompte.role] || 'Membre') + ')';
            lien.setAttribute('aria-label', lien.title);
            const lienMobile = document.getElementById('lienCompteMobile');
            if (lienMobile) lienMobile.textContent = 'Mon compte · ' + monCompte.nom;
        }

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
        // (un compte connecté passe par l'icône « Mon compte » de la barre de navigation).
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

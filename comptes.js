// ===== COMPTES : profils dans « Nos membres » et annonces du groupe (accueil) =====
// Lit les comptes et les annonces sur Supabase (voir comptes-commun.js et config-supabase.js).
// Sans configuration Supabase (site statique seul), le script s'arrête sans rien changer à la page.
(function () {
    const grille = document.querySelector('#membres .membres-grid');
    if (!grille || !window.FSEComptes) return;

    // Aides partagées avec la page /compte/ (comptes-commun.js).
    const { LIBELLE_ROLE, REACTIONS, el, dateFr, dateHeureFr, adresseProfil, nomAuteur, remplirAvatar, remplirTexteAvecLiens, paragraphesTexte, sb, chargerMembres, chargerAnnonces, chargerReactions, chargerSondages, chargerMoi, estModerateur, peutParticiperSondages, peutPublierAnnonces, brancherFormulaireAnnonce, chargerReponsesAnnonces, zoneReponsesAnnonce, chargerMembresOfficiels, chargerContenus, chargerParticipationSondages, chargerReacteursAnnonce } = window.FSEComptes;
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
            // Sous le bouton « Voir le profil » (lui-même sous la description).
            const blocProfil = document.getElementById('modalProfil');
            const apres = blocProfil && blocProfil.parentElement === desc.parentElement ? blocProfil.nextSibling : desc.nextSibling;
            desc.parentElement.insertBefore(extra, apres);
        }
        return extra;
    }

    function viderExtra() {
        const extra = document.getElementById('modalCompte');
        if (extra) {
            extra.hidden = true;
            extra.textContent = '';
        }
        const blocProfil = document.getElementById('modalProfil');
        if (blocProfil) blocProfil.hidden = true;
        const lienProfil = document.getElementById('modalProfilLien');
        if (lienProfil) lienProfil.removeAttribute('href');
        const desc = document.getElementById('modalDesc');
        if (desc) desc.classList.remove('a-bio');
    }

    // Bouton « Voir le profil » de la modale : proposé pour chaque compte du site, avec ou sans bio.
    function afficherLienProfil(compte) {
        const blocProfil = document.getElementById('modalProfil');
        const lienProfil = document.getElementById('modalProfilLien');
        if (!blocProfil || !lienProfil) return;
        lienProfil.href = adresseProfil(compte.id);
        lienProfil.setAttribute('aria-label', 'Voir le profil de ' + compte.nom);
        blocProfil.hidden = false;
    }

    // Ligne « Compte du site » et, pour son propre compte, le lien « Modifier ma bio ».
    function afficherInfosCompte(compte) {
        const extra = obtenirExtra();
        if (!extra) return;
        extra.hidden = false;
        extra.textContent = '';
        extra.append(el('p', 'modal-compte-ligne', 'Compte du site · Inscrit depuis le ' + dateFr(compte.creeLe)));
        if (monCompte && monCompte.id === compte.id) {
            const lien = el('a', 'modal-compte-lien', 'Modifier ma bio');
            lien.href = '/compte/#profil';
            extra.append(lien);
        }
    }

    function ouvrirProfil(compte, carte) {
        if (typeof window.openModal !== 'function') return;
        viderExtra();
        const badge = carte ? carte.querySelector('.role-badge') : null;
        const roleOfficiel = compte.fiche && badge ? badge.textContent.trim() : '';
        const roleSite = LIBELLE_ROLE[compte.role] || 'Visiteur';
        // On n'écrit pas deux fois le même rôle (ex. « Député » sur la fiche et « Député » sur le site).
        const memeRole = roleOfficiel && roleOfficiel.toLowerCase() === roleSite.toLowerCase();
        const roleAffiche = !roleOfficiel ? roleSite : (memeRole ? roleSite : roleOfficiel + ' · ' + roleSite);
        const description = compte.bio ? compte.bio : 'Ce membre n’a pas encore écrit de bio.';
        window.openModal(compte.nom, roleAffiche, description, carte || null);

        const desc = document.getElementById('modalDesc');
        if (desc && compte.bio) desc.classList.add('a-bio');
        afficherLienProfil(compte);
        afficherInfosCompte(compte);
    }

    // Photo de profil : remplace l'image d'une carte de membre officielle (l'ancienne image revient si la photo ne charge pas).
    function appliquerAvatarCarte(carte, compte) {
        const av = carte.querySelector('.avatar');
        if (!av || !compte.avatarUrl) return;
        const ancien = av.innerHTML;
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.addEventListener('error', () => { av.innerHTML = ancien; }, { once: true });
        img.src = compte.avatarUrl;
        av.textContent = '';
        av.append(img);
    }

    // Photo de profil : même photo sur le siège du député dans l'hémicycle (si la fiche a un siège).
    function appliquerAvatarSiege(carte, compte) {
        const titre = carte.querySelector('h4');
        const nom = titre ? titre.textContent.trim() : '';
        if (!nom) return;
        const siege = [...document.querySelectorAll('.seat')].find(s => String(s.dataset.name || '').trim() === nom);
        const zone = siege ? siege.querySelector('.seat-pic') : null;
        if (!zone) return;
        const ancien = zone.innerHTML;
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.addEventListener('error', () => {
            // Si la photo échoue, on remet l'image Discord de la carte (l'ancien contenu du siège peut être vide).
            const repli = carte.querySelector('.avatar img');
            const repliSrc = repli ? repli.getAttribute('src') : '';
            if (repliSrc) {
                const image = document.createElement('img');
                image.alt = '';
                image.decoding = 'async';
                image.src = repliSrc;
                zone.textContent = '';
                zone.append(image);
            } else if (ancien) {
                zone.innerHTML = ancien;
            }
        }, { once: true });
        img.src = compte.avatarUrl;
        zone.textContent = '';
        zone.append(img);
    }

    // Carte d'un membre du site (compte sans fiche officielle)
    function carteCompte(compte) {
        const carte = el('div', 'membre-mini compte-site');
        carte.setAttribute('role', 'button');
        carte.setAttribute('tabindex', '0');
        const avatar = el('div', 'avatar avatar-init');
        if (compte.role === 'moderateur' || compte.role === 'president') avatar.classList.add('president');
        else if (compte.role === 'bureau' || compte.role === 'depute') avatar.classList.add('bureau');
        remplirAvatar(avatar, compte.nom, compte.avatarUrl);
        carte.append(avatar, el('h4', '', compte.nom), el('div', 'badge-compte role-' + compte.role, LIBELLE_ROLE[compte.role] || 'Visiteur'));
        carte.addEventListener('click', () => ouvrirProfil(compte, carte));
        carte.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                ouvrirProfil(compte, carte);
            }
        });
        return carte;
    }

    // ----- Annonces (section #annonces sur l'accueil) -----
    // Réactions : une par compte et par annonce. Les compteurs sont publics ; l’auteur de l’annonce
    // et les modérateurs peuvent voir qui a réagi (fonction reacteurs_annonce côté base).
    let annoncesListe = [];
    let etatReactions = { compte: {}, miennes: {} };
    let filtreAnnonces = '';
    let montrerArchives = false;
    // Réponses aux annonces : reponsesAnnonces[annonceId] = liste. Désactivées tant que la table n’existe pas.
    let reponsesAnnonces = {};
    let reponsesDispo = false;

    // Le bureau, les députés, le président du groupe SEC, les modérateurs
    // et les comptes avec la permission « annonces » peuvent publier une annonce (et donc l'épingler).
    function peutPublier() {
        return peutPublierAnnonces(monCompte);
    }

    function normaliserTexte(texte) {
        return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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

    // Liste « qui a réagi » : réservée à l’auteur de l’annonce et aux modérateurs, chargée au clic.
    function zoneReacteurs(a) {
        if (!monCompte || !(monCompte.id === a.auteurId || estModerateur(monCompte))) return null;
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

    // ----- Réponses aux annonces -----
    async function rechargerReponsesAnnonces() {
        const lues = await chargerReponsesAnnonces();
        if (lues) {
            reponsesAnnonces = lues;
            reponsesDispo = true;
        } else {
            reponsesDispo = false;
        }
    }

    async function envoyerReponseAnnonce(annonceId, texte) {
        if (!monCompte) return false;
        const c = sb();
        if (!c) return false;
        const r = await c.from('annonce_reponses').insert({ annonce_id: annonceId, auteur_id: monCompte.id, texte });
        if (r.error) return false;
        await rechargerReponsesAnnonces();
        afficherAnnonces();
        return true;
    }

    async function supprimerReponseAnnonce(rep) {
        const c = sb();
        if (!c) return false;
        const r = await c.from('annonce_reponses').delete().eq('id', rep.id);
        if (r.error) return false;
        await rechargerReponsesAnnonces();
        afficherAnnonces();
        return true;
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
            const r = c ? await c.rpc('epingler_annonce', { p_annonce: a.id, p_epingle: !a.epingle }) : { error: true };
            bouton.disabled = false;
            if (r.error) {
                window.alert('Épinglage impossible.');
                return;
            }
            a.epingle = !a.epingle;
            trierAnnonces();
            afficherAnnonces();
        });
        return bouton;
    }

    function boutonArchiver(a) {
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
            a.archivee = !a.archivee;
            afficherAnnonces();
        });
        return bouton;
    }

    function brancherOutilsAnnonces() {
        const recherche = document.getElementById('annonces-recherche');
        if (recherche && !recherche.dataset.branche) {
            recherche.dataset.branche = '1';
            recherche.addEventListener('input', () => {
                filtreAnnonces = recherche.value;
                afficherAnnonces();
            });
        }
        const btnArchives = document.getElementById('annonces-archives-btn');
        if (btnArchives && !btnArchives.dataset.branche) {
            btnArchives.dataset.branche = '1';
            btnArchives.addEventListener('click', () => {
                montrerArchives = !montrerArchives;
                afficherAnnonces();
            });
        }
    }

    // Les annonces publiées au-delà de ce nombre sont repliées sous « Voir les annonces plus anciennes ».
    const MAX_ANNONCES_VISIBLES = 3;
    let annoncesPlusOuvert = false;
    let hashAnnonceBranche = false;

    function afficherAnnonces() {
        const section = document.getElementById('annonces');
        const zone = document.getElementById('annonces-liste');
        if (!section || !zone) return;
        brancherOutilsAnnonces();
        // Seules les annonces publiées sont sur l'accueil ; les brouillons restent dans « Mon compte ».
        // Les archives sont retirées de la liste principale et affichées à la demande.
        const publiees = annoncesListe.filter(a => !a.brouillon);
        const archives = publiees.filter(a => a.archivee);
        const principales = publiees.filter(a => !a.archivee);
        // La section ne s'affiche que s'il y a au moins une annonce publiée (active ou archivée).
        zone.textContent = '';
        if (!publiees.length) {
            section.hidden = true;
            return;
        }
        section.hidden = false;
        if (!archives.length) montrerArchives = false;
        const outils = document.getElementById('annonces-outils');
        if (outils) outils.hidden = false;
        const btnArchives = document.getElementById('annonces-archives-btn');
        if (btnArchives) {
            btnArchives.hidden = archives.length === 0;
            btnArchives.textContent = montrerArchives ? 'Masquer les archives (' + archives.length + ')' : 'Afficher les archives (' + archives.length + ')';
            btnArchives.setAttribute('aria-pressed', String(montrerArchives));
        }
        const base = montrerArchives ? archives : principales;
        const filtre = normaliserTexte(filtreAnnonces).trim();
        const visibles = filtre
            ? base.filter(a => normaliserTexte(a.titre + ' ' + a.texte).includes(filtre))
            : base;
        if (!visibles.length) {
            // Liste sans résultat : soit la recherche ne trouve rien, soit toutes les annonces sont archivées.
            const message = filtre
                ? 'Aucune annonce ne correspond à ta recherche.'
                : 'Aucune annonce pour le moment. Les anciennes annonces sont dans les archives.';
            zone.append(el('p', 'compte-vide annonces-vide', message));
            return;
        }
        const creerCarte = a => {
            const carte = el('article', 'annonce-card' + (a.epingle ? ' epinglee' : '') + (a.archivee ? ' archivee' : ''));
            carte.id = 'annonce-' + a.id;
            const tete = el('div', 'annonce-tete');
            if (a.epingle) {
                const tag = el('span', 'annonce-epingle-tag');
                const epingle = el('span', '', '📌');
                epingle.setAttribute('aria-hidden', 'true');
                tag.append(epingle, document.createTextNode(' Épinglée'));
                tete.append(tag);
            }
            if (a.archivee) tete.append(el('span', 'annonce-tag annonce-tag-archive', 'Archivée'));
            tete.append(
                nomAuteur(a.auteurId, a.auteurNom),
                el('span', 'badge-compte role-' + (a.auteurRole || 'visiteur'), LIBELLE_ROLE[a.auteurRole] || 'Visiteur'),
                el('time', 'annonce-date', dateFr(a.creeLe))
            );
            const texteAnnonce = el('p', 'annonce-texte');
            remplirTexteAvecLiens(texteAnnonce, a.texte);
            carte.append(tete, el('h3', '', a.titre), texteAnnonce);

            const reactions = zoneReactions(a);
            if (reactions.childNodes.length) carte.append(reactions);
            const reacteurs = zoneReacteurs(a);
            if (reacteurs) carte.append(reacteurs);

            const actions = el('div', 'annonce-actions');
            if (peutPublier()) actions.append(boutonEpingler(a));
            const peutArchiver = monCompte && ((monCompte.id === a.auteurId && peutPublier()) || estModerateur(monCompte));
            if (peutArchiver) actions.append(boutonArchiver(a));
            const peutSupprimer = monCompte && (monCompte.id === a.auteurId || estModerateur(monCompte));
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
                        delete reponsesAnnonces[a.id];
                        afficherAnnonces();
                    } else {
                        window.alert('Suppression impossible.');
                    }
                });
                actions.append(bouton);
            }
            if (actions.childNodes.length) carte.append(actions);

            // Réponses : lecture publique, ajout pour les comptes connectés.
            if (reponsesDispo) {
                const listeRep = reponsesAnnonces[a.id] || [];
                const zoneRep = zoneReponsesAnnonce({
                    annonceId: a.id,
                    reponses: listeRep,
                    connecte: !!monCompte,
                    peutSupprimer: r => !!(monCompte && (r.auteurId === monCompte.id || estModerateur(monCompte))),
                    onEnvoyer: async texte => envoyerReponseAnnonce(a.id, texte),
                    onSupprimer: async rep => supprimerReponseAnnonce(rep)
                });
                if (monCompte || listeRep.length) carte.append(zoneRep);
            }
            return carte;
        };
        const cartes = visibles.map(creerCarte);
        // Repli : hors recherche et hors archives, les annonces au-delà des 3 plus récentes sont rangées
        // dans un bloc « Voir les annonces plus anciennes » (ouvert si le lien vise une de ces annonces).
        const ancre = (location.hash.match(/^#annonce-(.+)$/) || [])[1];
        const replier = !filtre && !montrerArchives && cartes.length > MAX_ANNONCES_VISIBLES;
        const defilerVers = cible => { if (cible) window.setTimeout(() => { try { cible.scrollIntoView({ block: 'start' }); } catch (e) {} }, 120); };
        if (!replier) {
            cartes.forEach(c => zone.append(c));
            if (ancre) defilerVers(cartes.find(c => c.id === 'annonce-' + ancre));
            return;
        }
        const recentes = cartes.slice(0, MAX_ANNONCES_VISIBLES);
        const anciennes = cartes.slice(MAX_ANNONCES_VISIBLES);
        const viseAncienne = !!ancre && anciennes.some(c => c.id === 'annonce-' + ancre);
        const bloc = el('details', 'annonces-plus');
        bloc.id = 'annonces-plus';
        if (annoncesPlusOuvert || viseAncienne) bloc.open = true;
        const resume = el('summary', 'annonces-plus-resume');
        const majResume = () => {
            resume.textContent = bloc.open
                ? 'Masquer les annonces plus anciennes'
                : 'Voir les annonces plus anciennes (' + anciennes.length + ')';
        };
        majResume();
        bloc.addEventListener('toggle', () => { annoncesPlusOuvert = bloc.open; majResume(); });
        const listePlus = el('div', 'annonces-plus-liste');
        anciennes.forEach(c => listePlus.append(c));
        bloc.append(resume, listePlus);
        recentes.forEach(c => zone.append(c));
        zone.append(bloc);
        if (viseAncienne) defilerVers(anciennes.find(c => c.id === 'annonce-' + ancre));
        // Un lien vers une annonce repliée (recherche, notification) ouvre le bloc et fait défiler jusqu'à elle.
        if (!hashAnnonceBranche) {
            hashAnnonceBranche = true;
            window.addEventListener('hashchange', () => {
                const m = location.hash.match(/^#annonce-(.+)$/);
                if (!m) return;
                const cible = document.getElementById('annonce-' + m[1]);
                const plus = document.getElementById('annonces-plus');
                if (cible && plus && plus.contains(cible)) {
                    plus.open = true;
                    cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        }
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
        brancherFormulaireAnnonce({
            ids: {
                form: 'panneau-accueil-annonce',
                titre: 'accueil-annonce-titre',
                texte: 'accueil-annonce-texte',
                brouillon: 'accueil-annonce-brouillon',
                bouton: 'btn-accueil-publier',
                erreur: 'erreur-accueil-annonce'
            },
            autorise: () => !!(monCompte && peutPublier()),
            compte: () => monCompte,
            messages: {
                impossible: 'Publication impossible. Réessaie dans un instant.',
                brouillon: 'Brouillon enregistré. Retrouve-le dans « Mon compte » pour le modifier ou le publier.',
                publie: 'Annonce publiée. Elle apparaît dans « Annonces ».'
            },
            succes: async ({ message }) => {
                form.hidden = true;
                document.getElementById('btn-accueil-annonce').setAttribute('aria-expanded', 'false');
                try {
                    const [relues, reactions] = await Promise.all([chargerAnnonces(), chargerReactions()]);
                    if (Array.isArray(relues)) annoncesListe = relues;
                    if (reactions) etatReactions = reactions;
                    if (Array.isArray(relues)) afficherAnnonces();
                } catch (err) {}
                messageAccueil(message);
            }
        });
    }

    // ----- Sondages (bureau, président du groupe SEC, modérateur, permission « sondages ») -----
    const SONDAGE_MIN_OPTIONS = 2;
    const SONDAGE_MAX_OPTIONS = 10;
    let sondages = [];
    let sondagesOk = true;
    let participationOk = false;
    let participationSondages = {};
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
            return 'Action non autorisée : ton rôle ne permet pas cette action, ou le sondage est clôturé.';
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
        const peutGerer = peutParticiperSondages(monCompte);
        if (!sondagesOk) {
            if (!peutGerer) { section.hidden = true; return; }
            section.hidden = false;
            zone.textContent = '';
            zone.append(el('p', 'compte-vide', 'Lecture des sondages impossible pour le moment. Recharge la page ou reconnecte-toi.'));
            return;
        }
        // La section ne s'affiche que s'il y a au moins un sondage à montrer (la base ne renvoie que ceux visibles par le rôle).
        if (!sondages.length) {
            section.hidden = true;
            zone.textContent = '';
            return;
        }
        section.hidden = false;
        zone.textContent = '';
        sondages.forEach(s => zone.append(carteSondage(s)));
    }

    function carteSondage(s) {
        const peutGerer = peutParticiperSondages(monCompte);
        const monRole = monCompte ? monCompte.role : '';
        const peutVoter = peutGerer || s.rolesVote.includes(monRole);
        const carte = el('article', 'sondage-card' + (s.clos ? ' clos' : '') + (s.resultatsVisibles ? '' : ' resultats-caches'));
        const tete = el('div', 'sondage-tete');
        tete.append(el('h4', 'sondage-question', s.question), el('span', 'sondage-etat' + (s.clos ? ' est-clos' : ''), s.clos ? 'Clôturé' : 'Ouvert'));
        if (!s.clos && s.clotureLe) tete.append(el('span', 'sondage-finet', 'Se termine le ' + dateHeureFr(s.clotureLe)));
        carte.append(tete);

        // Rôles autorisés à voter (le bureau, le président du groupe SEC et le modérateur voient toujours le sondage).
        const qui = s.rolesVote.map(r => LIBELLE_ROLE[r] || r).join(', ');
        const infos = [];
        if (qui) infos.push('Votent : ' + qui);
        if (!s.resultatsVisibles) infos.push('Résultats affichés à la clôture');
        if (infos.length) carte.append(el('p', 'sondage-meta', infos.join(' · ')));

        const liste = el('div', 'sondage-options');
        s.options.forEach(o => {
            const choisie = s.monChoix === o.id;
            const bouton = el('button', 'sondage-option' + (choisie ? ' choisie' : ''));
            bouton.type = 'button';
            bouton.disabled = s.clos || choisie || !peutVoter;
            bouton.setAttribute('aria-pressed', String(choisie));
            bouton.title = s.clos ? 'Sondage clôturé' : (!peutVoter ? 'Ton rôle ne peut pas voter à ce sondage' : (choisie ? 'Ton vote' : 'Voter pour cette option'));
            const haut = el('span', 'sondage-option-haut');
            haut.append(el('span', 'sondage-option-libelle', o.texte));
            if (s.resultatsVisibles) {
                const pourcent = s.total > 0 ? Math.round((o.voix / s.total) * 100) : 0;
                const droite = el('span', 'sondage-option-droite');
                droite.append(el('span', 'sondage-option-nb', o.voix + ' voix · ' + pourcent + ' %'));
                if (choisie) droite.append(el('span', 'sondage-option-monvote', '✓ Ton vote'));
                haut.append(droite);
                const barre = el('span', 'sondage-option-barre');
                const rempli = el('span', 'sondage-option-rempli');
                rempli.style.width = pourcent + '%';
                barre.append(rempli);
                bouton.append(haut, barre);
            } else {
                if (choisie) haut.append(el('span', 'sondage-option-monvote', '✓ Ton vote'));
                bouton.append(haut);
            }
            if (!s.clos && !choisie && peutVoter) bouton.addEventListener('click', () => voterSondage(s, o.id));
            liste.append(bouton);
        });
        carte.append(liste);

        // Abstention : un bouton à part, comme une option sans texte. Cliquer dessus remplace le vote.
        if (peutVoter) {
            const zoneAbst = el('div', 'sondage-abstention-zone');
            const btnAbst = el('button', 'sondage-abstention' + (s.monAbstention ? ' choisie' : ''), s.monAbstention ? '✓ Tu t’abstiens' : 'Je m’abstiens');
            btnAbst.type = 'button';
            btnAbst.disabled = s.clos || s.monAbstention;
            btnAbst.setAttribute('aria-pressed', String(s.monAbstention));
            btnAbst.title = s.clos ? 'Sondage clôturé' : (s.monAbstention ? 'Ton choix actuel : abstention' : 'S’abstenir (sans voter pour une option)');
            if (!s.clos && !s.monAbstention) btnAbst.addEventListener('click', () => voterSondage(s, null, true));
            zoneAbst.append(btnAbst);
            if (s.monChoix !== null || s.monAbstention) {
                zoneAbst.append(el('span', 'sondage-abstention-aide', 'Tu peux changer ton choix tant que le sondage est ouvert.'));
            }
            carte.append(zoneAbst);
        }

        const pied = el('div', 'sondage-pied');
        const totalTexte = !s.resultatsVisibles
            ? 'Résultats masqués jusqu’à la clôture'
            : (s.total === 0 ? 'Aucun vote' : s.total + (s.total > 1 ? ' votants' : ' votant'));
        pied.append(el('span', 'sondage-total', totalTexte));
        // Participation : votants (abstentions comprises) sur éligibles, avec le détail par rôle.
        const part = participationOk ? participationSondages[s.id] : null;
        if (s.resultatsVisibles && part && part.eligibles > 0) {
            const taux = Math.min(100, Math.round((part.votants / part.eligibles) * 100));
            const exprimes = Math.max(0, part.votants - part.abstentions);
            const zonePart = el('div', 'sondage-participation');
            zonePart.append(el('span', 'sondage-participation-taux', 'Participation : ' + taux + ' %'));
            zonePart.append(el('span', 'sondage-participation-detail',
                part.votants + (part.votants > 1 ? ' participants' : ' participant') + ' sur ' + part.eligibles + ' éligible' + (part.eligibles > 1 ? 's' : '') +
                ' · ' + exprimes + ' vote' + (exprimes > 1 ? 's' : '') + (part.abstentions ? ' · ' + part.abstentions + ' abstention' + (part.abstentions > 1 ? 's' : '') : '')));
            const rolesPart = (part.roles || []).filter(r => r.eligibles > 0);
            if (rolesPart.length > 1) {
                const details = el('details', 'sondage-participation-details');
                details.append(el('summary', '', 'Détail par rôle'));
                const ul = el('ul', 'sondage-participation-roles');
                rolesPart.forEach(r => {
                    const pct = Math.min(100, Math.round((r.votants / r.eligibles) * 100));
                    const expr = Math.max(0, r.votants - r.abstentions);
                    ul.append(el('li', '', (LIBELLE_ROLE[r.role] || r.role) + ' : ' + r.votants + ' sur ' + r.eligibles + ' (' + pct + ' %) · ' + expr + ' vote' + (expr > 1 ? 's' : '') + (r.abstentions ? ' · ' + r.abstentions + ' abstention' + (r.abstentions > 1 ? 's' : '') : '')));
                });
                details.append(ul);
                zonePart.append(details);
            }
            pied.append(zonePart);
        }
        if (peutGerer) {
            const actions = el('div', 'sondage-actions');
            const btnEtat = el('button', 'compte-btn discret', s.clos ? 'Rouvrir' : 'Clôturer');
            btnEtat.type = 'button';
            btnEtat.addEventListener('click', () => basculerClotureSondage(s, btnEtat));
            const btnSupprimer = el('button', 'compte-btn danger', 'Supprimer');
            btnSupprimer.type = 'button';
            btnSupprimer.addEventListener('click', () => supprimerSondage(s, btnSupprimer));
            actions.append(btnEtat, btnSupprimer);
            pied.append(actions);
        }
        carte.append(pied);
        return carte;
    }

    // Charge les sondages et leur participation (la vue de participation est facultative).
    async function chargerSondagesComplet() {
        let lus = null, part = null;
        try {
            [lus, part] = await Promise.all([
                chargerSondages(),
                chargerParticipationSondages().catch(() => null)
            ]);
        } catch (e) {
            lus = null;
        }
        if (Array.isArray(lus)) {
            sondages = lus;
            sondagesOk = true;
        } else {
            sondagesOk = false;
        }
        participationOk = !!part && typeof part === 'object';
        participationSondages = participationOk ? part : {};
        rendreSondages();
    }

    async function rechargerSondages() {
        await chargerSondagesComplet();
    }

    // optionId = null et abstention = true : le compte s’abstient (aucune option choisie).
    async function voterSondage(s, optionId, abstention) {
        if (!monCompte) return;
        const c = sb();
        if (!c) return;
        const estAbstention = !!abstention;
        const ligne = estAbstention
            ? { sondage_id: s.id, option_id: null, user_id: monCompte.id, abstention: true }
            : { sondage_id: s.id, option_id: optionId, user_id: monCompte.id, abstention: false };
        const r = await c.from('sondage_votes').upsert(ligne, { onConflict: 'sondage_id,user_id' });
        if (r.error) {
            const msg = (r.error && r.error.message) || '';
            // Base pas encore mise à jour : on réessaie sans la colonne « abstention » pour un vote normal.
            if (!estAbstention && /abstention/i.test(msg)) {
                const r2 = await c.from('sondage_votes').upsert(
                    { sondage_id: s.id, option_id: optionId, user_id: monCompte.id },
                    { onConflict: 'sondage_id,user_id' }
                );
                if (!r2.error) {
                    await rechargerSondages();
                    messageSondage('Vote enregistré.');
                    return;
                }
                return messageSondage(erreurSondage(r2.error, 'Vote impossible. Réessaie dans un instant.'), true);
            }
            if (estAbstention && /abstention|not-null|null value/i.test(msg)) {
                return messageSondage('L’abstention n’est pas encore disponible. Réessaie plus tard.', true);
            }
            return messageSondage(erreurSondage(r.error, 'Vote impossible. Réessaie dans un instant.'), true);
        }
        await rechargerSondages();
        messageSondage(estAbstention ? 'Abstention enregistrée.' : 'Vote enregistré.');
    }

    async function basculerClotureSondage(s, bouton) {
        bouton.disabled = true;
        const c = sb();
        // Rouvrir : si la date de clôture automatique est déjà passée, on l'efface pour que le sondage rouvre vraiment.
        const modif = s.clos ? { clos: false, ...(s.cloturePassee ? { cloture_le: null } : {}) } : { clos: true };
        const r = c ? await c.from('sondages').update(modif).eq('id', s.id).select('id') : { error: true };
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
        // Après la suppression du dernier sondage, la section est cachée : le message s'affiche dans le bandeau visible de l'accueil.
        const section = document.getElementById('sondages');
        if (section && section.hidden) messageAccueil('Sondage supprimé.');
        else messageSondage('Sondage supprimé.');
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
            const rolesChoisis = [...document.querySelectorAll('#accueil-sondage-roles input[type="checkbox"]:checked')].map(c => c.value);
            if (!rolesChoisis.length) return montrerErreur(zoneErreur, 'Choisis au moins un rôle autorisé à voter.');
            const champCloture = document.getElementById('accueil-sondage-cloture');
            let clotureLe = null;
            if (champCloture && champCloture.value) {
                const d = new Date(champCloture.value);
                if (isNaN(d)) return montrerErreur(zoneErreur, 'Date de clôture invalide.');
                if (d.getTime() <= Date.now()) return montrerErreur(zoneErreur, 'La date de clôture doit être dans le futur.');
                clotureLe = d.toISOString();
            }
            const caseResultats = document.getElementById('accueil-sondage-resultats');
            const resultatsAvant = caseResultats ? caseResultats.checked : true;
            const bouton = document.getElementById('btn-accueil-sondage-lancer');
            bouton.disabled = true;
            const c = sb();
            if (!c) { bouton.disabled = false; return montrerErreur(zoneErreur, 'Lancement impossible.'); }
            const { data, error } = await c.from('sondages').insert({
                question,
                cree_par: monCompte.id,
                roles_vote: rolesChoisis,
                cloture_le: clotureLe,
                resultats_avant_cloture: resultatsAvant
            }).select('id').single();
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
        const peutAnn = peutPublier();
        const peutSond = peutParticiperSondages(monCompte);
        if (strip) {
            strip.hidden = !(peutAnn || peutSond);
        }
        if (strip && (peutAnn || peutSond)) {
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
                // Bouton « Tous les rôles » : coche toutes les cases, puis les décoche au clic suivant.
                const btnTousRoles = document.getElementById('accueil-sondage-tous-roles');
                if (btnTousRoles) {
                    const casesRoles = [...document.querySelectorAll('#accueil-sondage-roles input[type="checkbox"]')];
                    const majBoutonRoles = () => {
                        const toutes = casesRoles.length > 0 && casesRoles.every(c => c.checked);
                        btnTousRoles.textContent = toutes ? 'Tout décocher' : 'Tous les rôles';
                        btnTousRoles.setAttribute('aria-pressed', String(toutes));
                    };
                    casesRoles.forEach(c => c.addEventListener('change', majBoutonRoles));
                    btnTousRoles.addEventListener('click', () => {
                        const toutes = casesRoles.every(c => c.checked);
                        casesRoles.forEach(c => { c.checked = !toutes; });
                        majBoutonRoles();
                    });
                    majBoutonRoles();
                }
                document.querySelectorAll('#accueil-sondage-modeles .sondage-modele').forEach(modele => {
                    modele.addEventListener('click', () => {
                        preparerOptionsSondage(String(modele.getAttribute('data-options') || '').split('|').filter(Boolean));
                        const premier = document.querySelector('#accueil-sondage-options .sondage-option-champ');
                        if (premier) { try { premier.focus(); } catch (e) {} }
                    });
                });
                brancherSondageAccueil();
            }
        }
        rendreSondages();
    }

    // ----- Bureau, membres officiels, FAQ et textes venant de la base (tables membres_officiels et contenus) -----
    // Sans table (ou sans ligne), le HTML statique de la page reste affiché tel quel.
    function rendreBureauOfficiel(officiels) {
        const section = document.getElementById('bureau');
        const strip = document.querySelector('#bureau .bureau-strip');
        if (!strip) return;
        const bureau = officiels.filter(m => m.estBureau);
        strip.textContent = '';
        if (!bureau.length) {
            // Plus aucun membre du Bureau : la section est masquée sur le site.
            if (section) section.hidden = true;
            return;
        }
        bureau.forEach(m => {
            const carte = el('div', 'bureau-mini');
            if (m.fiche) carte.setAttribute('data-fiche', m.fiche);
            carte.setAttribute('role', 'button');
            carte.setAttribute('tabindex', '0');
            carte.append(el('div', 'role', m.badge || m.titre || 'Membre du Bureau'), el('div', 'name', m.nom));
            if (m.depuis) carte.append(el('div', 'date', m.depuis));
            carte.addEventListener('click', () => {
                if (typeof window.openModal === 'function') window.openModal(m.nom, m.titre || m.badge, m.description, carte);
            });
            carte.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    carte.click();
                }
            });
            strip.append(carte);
        });
    }

    function rendreMembresOfficiels(officiels) {
        grille.textContent = '';
        if (!officiels.length) {
            grille.append(el('p', 'compte-vide membres-vide', 'Aucun membre officiel pour le moment.'));
            return;
        }
        officiels.forEach(m => {
            const carte = el('div', 'membre-mini');
            if (m.fiche) carte.setAttribute('data-fiche', m.fiche);
            carte.setAttribute('role', 'button');
            carte.setAttribute('tabindex', '0');
            const avatar = el('div', 'avatar');
            if (m.style === 'bureau' || m.style === 'president') avatar.classList.add(m.style);
            remplirAvatar(avatar, m.nom, m.photoUrl);
            const badge = el('div', 'role-badge' + (m.style === 'bureau' || m.style === 'president' ? ' ' + m.style : ''), m.badge || 'Membre');
            carte.append(avatar, el('h4', '', m.nom), badge);
            carte.addEventListener('click', () => {
                if (typeof window.openModal === 'function') window.openModal(m.nom, m.titre || m.badge, m.description, carte);
            });
            carte.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    carte.click();
                }
            });
            grille.append(carte);
        });
    }

    // Remplace un texte court de l'accueil (accroche, titres, sous-titres, badges, libellés, liens, citation)
    // par le texte publié. Les adresses http(s) deviennent des liens ; tout le reste est inséré comme texte simple (jamais de HTML).
    function remplirTexteContenu(cible, texte) {
        if (!cible) return;
        const morceaux = paragraphesTexte(texte);
        if (!morceaux.length) return;
        if (cible.tagName === 'DIV') {
            cible.textContent = '';
            morceaux.forEach(t => {
                const p = el('p');
                remplirTexteAvecLiens(p, t);
                cible.append(p);
            });
            return;
        }
        if (cible.tagName === 'H2') {
            remplirTitreContenu(cible, morceaux.join(' '));
            return;
        }
        if (cible.tagName !== 'P') {
            // Badge, petit titre ou lien : le texte reste dans l'élément, sur une seule ligne.
            cible.textContent = morceaux.join(' ');
            return;
        }
        const parent = cible.parentElement;
        [...parent.querySelectorAll('[data-contenu-suite]')].forEach(n => n.remove());
        cible.textContent = '';
        remplirTexteAvecLiens(cible, morceaux[0]);
        let apres = cible;
        morceaux.slice(1).forEach(t => {
            // Le paragraphe ajouté reprend la classe et le style du paragraphe d'origine (sous-titre, texte de présentation…).
            const p = el('p', cible.className);
            if (cible.getAttribute('style')) p.setAttribute('style', cible.getAttribute('style'));
            p.setAttribute('data-contenu-suite', '1');
            remplirTexteAvecLiens(p, t);
            apres.after(p);
            apres = p;
        });
    }

    // Titre de section : le mot entre deux astérisques (*Bureau*) devient un <span> mis en couleur par le CSS.
    // Tout le reste est inséré comme texte simple (jamais de HTML).
    function remplirTitreContenu(cible, ligne) {
        cible.textContent = '';
        ligne.split(/(\*[^*]+\*)/).forEach(morceau => {
            if (!morceau) return;
            if (morceau.length > 2 && morceau[0] === '*' && morceau[morceau.length - 1] === '*') {
                cible.append(el('span', '', morceau.slice(1, -1)));
            } else {
                cible.append(document.createTextNode(morceau));
            }
        });
    }

    function rendreTextesContenus(contenus) {
        const cibles = [...document.querySelectorAll('[data-contenu]')];
        contenus.filter(c => c.type === 'texte' && c.cle).forEach(c => {
            if (!String(c.texte || '').trim()) return;
            // Une même clé peut piloter plusieurs éléments de la page.
            cibles.filter(n => n.getAttribute('data-contenu') === c.cle).forEach(n => remplirTexteContenu(n, c.texte));
        });
    }

    function rendreFaq(contenus) {
        const faq = contenus.filter(c => c.type === 'faq' && String(c.titre || '').trim());
        const section = document.querySelector('#faq');
        const grilleFaq = section ? section.querySelector('.projet-grid') : null;
        if (!grilleFaq) return;
        grilleFaq.textContent = '';
        const ld = document.getElementById('faq-jsonld');
        if (!faq.length) {
            // Plus aucune question publiée : la section et ses données pour les moteurs de recherche disparaissent.
            if (section) section.hidden = true;
            if (ld) ld.remove();
            return;
        }
        faq.forEach((q, i) => {
            const carte = el('div', 'projet-card');
            carte.id = 'faq-' + q.id;
            const tete = el('div', 'projet-header');
            tete.setAttribute('role', 'button');
            tete.setAttribute('tabindex', '0');
            tete.setAttribute('aria-expanded', 'false');
            const titreWrap = el('div', 'projet-title-wrap');
            titreWrap.append(el('span', 'projet-num', 'Q' + (i + 1)));
            if (q.icone) titreWrap.append(el('span', 'projet-ico', q.icone));
            titreWrap.append(el('span', 'projet-title-text', q.titre));
            const fleche = el('span', 'icon', '▼');
            fleche.setAttribute('aria-hidden', 'true');
            tete.append(titreWrap, fleche);
            const corpsWrap = el('div', 'projet-body-wrap');
            const corps = el('div', 'projet-body');
            paragraphesTexte(q.texte).forEach(t => {
                const p = el('p');
                remplirTexteAvecLiens(p, t);
                corps.append(p);
            });
            corpsWrap.append(corps);
            carte.append(tete, corpsWrap);
            const basculer = () => {
                const actif = carte.classList.toggle('active');
                tete.setAttribute('aria-expanded', actif ? 'true' : 'false');
            };
            tete.addEventListener('click', basculer);
            tete.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    basculer();
                }
            });
            grilleFaq.append(carte);
        });
        // Questions fréquentes pour les moteurs de recherche (JSON-LD), avec les textes publiés.
        if (ld) {
            try {
                const donnees = JSON.parse(ld.textContent);
                donnees.mainEntity = faq.map(q => ({
                    '@type': 'Question',
                    name: q.titre,
                    acceptedAnswer: { '@type': 'Answer', text: paragraphesTexte(q.texte).join(' ') }
                }));
                ld.textContent = JSON.stringify(donnees, null, 4);
            } catch (e) {}
        }
        // Lien direct vers une question (recherche) : on l'ouvre et on y défile une fois la FAQ affichée.
        if (/^#faq-/.test(location.hash)) window.setTimeout(ouvrirQuestionFaqHash, 80);
    }

    // Lien direct « /#faq-<id> » (résultat de recherche) : ouvre la question repliée et fait défiler jusqu'à elle.
    function ouvrirQuestionFaqHash() {
        const h = decodeURIComponent((location.hash || '').slice(1));
        if (!h || h.indexOf('faq-') !== 0) return;
        const cible = document.getElementById(h);
        if (!cible || !cible.classList.contains('projet-card')) return;
        const tete = cible.querySelector('.projet-header');
        if (tete && !cible.classList.contains('active')) tete.click();
        window.setTimeout(() => { try { cible.scrollIntoView({ block: 'start' }); } catch (e) {} }, 80);
    }
    window.addEventListener('hashchange', ouvrirQuestionFaqHash);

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
        let comptes = null, annonces = null, moi = null, reactions = null, reponses = null, officiels = null, contenus = null;
        try {
            [comptes, annonces, moi, reactions, reponses, officiels, contenus] = await Promise.all([
                chargerMembres(), chargerAnnonces(), chargerMoi(), chargerReactions(),
                chargerReponsesAnnonces().catch(() => null),
                chargerMembresOfficiels().catch(() => null),
                chargerContenus().catch(() => null)
            ]);
        } catch (e) {
            return;
        }
        if (!Array.isArray(comptes)) return; // service indisponible : la page reste telle quelle
        monCompte = moi && moi.etat === 'connecte' ? moi.compte : null;
        reponsesDispo = reponses !== null;
        reponsesAnnonces = reponses || {};

        // Cartes du Bureau et de « Nos membres », FAQ et textes éditables depuis « Mon compte → Modération ».
        if (Array.isArray(officiels)) {
            rendreBureauOfficiel(officiels);
            rendreMembresOfficiels(officiels);
        }
        if (Array.isArray(contenus)) {
            rendreFaq(contenus);
            rendreTextesContenus(contenus);
        }

        // Boutons « Mon compte » de la barre de navigation (ordinateur et mobile)
        if (monCompte) {
            const titreCompte = 'Mon compte : ' + monCompte.nom + ' (' + (LIBELLE_ROLE[monCompte.role] || 'Visiteur') + ')';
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

        // Sondages : chargés pour tout compte connecté. La base ne renvoie que ceux visibles
        // par son rôle (roles_vote), ou tous s'il peut gérer les sondages.
        if (monCompte) {
            try {
                const part = await Promise.all([
                    chargerSondages(),
                    chargerParticipationSondages().catch(() => null)
                ]);
                const lus = part[0];
                sondagesOk = Array.isArray(lus);
                sondages = Array.isArray(lus) ? lus : [];
                participationOk = !!part[1] && typeof part[1] === 'object';
                participationSondages = participationOk ? part[1] : {};
            } catch (e) {
                sondagesOk = false;
            }
        }
        preparerActionsAccueil();

        // Lien vers l’annuaire complet des membres (page /membre/).
        const enteteMembres = document.querySelector('#membres .section-header');
        if (enteteMembres && !document.getElementById('lien-annuaire')) {
            const lienAnnuaire = el('a', 'compte-btn primaire membres-annuaire-lien', 'Voir tous les profils');
            lienAnnuaire.id = 'lien-annuaire';
            lienAnnuaire.href = '/membre/';
            enteteMembres.append(lienAnnuaire);
        }

        // Fiches officielles reliées à un compte
        grille.querySelectorAll('.membre-mini[data-fiche]').forEach(carte => {
            const fiche = carte.getAttribute('data-fiche');
            const compte = comptes.find(c => c.fiche === fiche);
            if (compte) {
                carte._compte = compte;
                carte.classList.add('a-un-compte');
                carte.title = 'Compte relié : ' + compte.nom;
                // Photo de profil du compte : elle remplace l'image Discord sur la carte et sur le siège de l'hémicycle.
                if (compte.avatarUrl) {
                    appliquerAvatarCarte(carte, compte);
                    appliquerAvatarSiege(carte, compte);
                }
            }
        });

        // Cartes du Bureau reliées à un compte : le bouton « Voir le profil » et les infos du compte
        // s'ajoutent à leur modale native (le onclick de la carte ouvre d'abord la modale).
        document.querySelectorAll('.bureau-mini[data-fiche]').forEach(carte => {
            const compte = comptes.find(c => c.fiche === carte.getAttribute('data-fiche'));
            if (!compte) return;
            carte.title = 'Compte relié : ' + compte.nom;
            carte.addEventListener('click', () => {
                afficherLienProfil(compte);
                afficherInfosCompte(compte);
            });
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
            // Lien profond /#annonce-<id> (depuis une notification ou une réponse).
            if (/^#annonce-/.test(location.hash)) {
                const cible = document.getElementById(location.hash.slice(1));
                if (cible) {
                    setTimeout(() => {
                        try { cible.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { cible.scrollIntoView(); }
                        cible.classList.add('annonce-cible');
                    }, 80);
                }
            }
        }
    })();
})();

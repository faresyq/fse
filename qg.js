// ===== MON QG : tableau de bord personnel =====
// S’appuie sur comptes-commun.js (window.FSEComptes) pour les données du compte connecté
// (sondages, agenda, notifications, annonces) et sur stats-assemblee.js pour le bilan de député.
(function () {
    'use strict';
    const app = document.getElementById('qg-app');
    const FC = window.FSEComptes;
    const A = window.FSEAssemblee;
    if (!app) return;

    function el(tag, cls, txt) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined && txt !== null) n.textContent = txt;
        return n;
    }
    function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function p(txt, cls) { return el('p', cls || 'qg-texte', txt); }
    function lien(href, cls, txt) {
        const a = el('a', cls || 'qg-lien', txt || '');
        a.href = href;
        return a;
    }
    function sur(fn) { return Promise.resolve().then(fn).catch(() => null); }

    if (!FC || !A) {
        vider(app);
        app.appendChild(p('Le QG ne peut pas se charger pour le moment.', 'votes-vide'));
        return;
    }

    function dateJour(iso) { return A.dateFr(String(iso || '').slice(0, 10)); }

    function lienInterne(u) {
        if (typeof u !== 'string' || !u) return null;
        if (u.charAt(0) === '/' && u.charAt(1) !== '/') return u;
        try {
            const url = new URL(u, location.origin);
            if (url.origin === location.origin) return url.pathname + url.search + url.hash;
        } catch (e) { /* lien ignoré */ }
        return null;
    }

    function trouverDepute(compte, modele) {
        const fiche = compte && compte.fiche;
        if (!fiche || !modele) return null;
        const k = A.cleNom(fiche);
        return modele.deputes.find(d => A.cleNom(d.nom) === k) || null;
    }

    // ----- Badges -----
    function badgesDe(ctx) {
        const s = ctx.sondages || [];
        const ouverts = s.filter(x => !x.clos);
        const aVoter = ouverts.filter(x => !x.monChoix && !x.monAbstention);
        const aRepondu = s.some(x => x.monChoix || x.monAbstention);
        const miennes = (ctx.presences && ctx.presences.miennes) || {};
        const evs = (ctx.evenements || []).filter(e => String(e.date || '').slice(0, 10) >= A.aujourdHuiIso());
        const sansReponse = evs.filter(e => !miennes[e.id]);
        const maPresence = evs.filter(e => miennes[e.id] === 'participe' || miennes[e.id] === 'peut_etre');
        const d = ctx.depute;
        return [
            {
                emoji: '🗳️', nom: 'Voix militante', ok: aRepondu,
                desc: ctx.sondages === null ? 'Sondages indisponibles pour le moment.'
                    : aRepondu ? 'A voté à au moins un sondage interne.' : 'Voter à un sondage interne ouvert.',
                vers: '/sondages/', lienTxt: 'Voir les sondages'
            },
            {
                emoji: '🎯', nom: 'Sans faute', ok: ctx.sondages !== null && s.length > 0 && aVoter.length === 0,
                desc: ctx.sondages === null ? 'Sondages indisponibles pour le moment.'
                    : !s.length ? 'Aucun sondage pour le moment.'
                    : aVoter.length === 0 ? 'A voté à tous ses sondages ouverts.'
                    : aVoter.length + ' sondage' + (aVoter.length > 1 ? 's' : '') + ' ouvert' + (aVoter.length > 1 ? 's' : '') + ' sans réponse.',
                vers: '/sondages/', lienTxt: 'Voter'
            },
            {
                emoji: '📅', nom: 'Toujours là', ok: ctx.evenements !== null && evs.length > 0 && sansReponse.length === 0,
                desc: ctx.evenements === null ? 'Agenda indisponible pour le moment.'
                    : !evs.length ? 'Aucun événement à venir.'
                    : sansReponse.length === 0 ? 'A répondu pour tous les événements à venir.'
                    : sansReponse.length + ' événement' + (sansReponse.length > 1 ? 's' : '') + ' à venir sans réponse.',
                vers: '/agenda/', lienTxt: 'Voir l’agenda'
            },
            {
                emoji: '🙋', nom: 'Sur le terrain', ok: maPresence.length > 0,
                desc: ctx.evenements === null ? 'Agenda indisponible pour le moment.'
                    : maPresence.length > 0 ? 'A annoncé sa présence à ' + maPresence.length + ' événement' + (maPresence.length > 1 ? 's' : '') + '.'
                    : 'Répondre « Présent·e » ou « Peut-être » à un événement.',
                vers: '/agenda/', lienTxt: 'Voir l’agenda'
            },
            // Les deux badges de député : mêmes règles que sur le profil public (stats-assemblee.js).
            ...A.badgesDepute(d)
        ];
    }

    // ----- Cartes « À faire » -----
    function carteAction(opts) {
        const c = el('article', 'qg-carte');
        const tete = el('div', 'qg-carte-tete');
        tete.appendChild(el('span', 'qg-carte-ico', opts.icone));
        tete.appendChild(el('h3', 'qg-carte-titre', opts.titre));
        c.appendChild(tete);
        if (opts.indispo) {
            c.appendChild(p('Indisponible pour le moment.', 'qg-carte-indispo'));
            return c;
        }
        if (typeof opts.nombre === 'number') {
            const n = el('p', 'qg-carte-nombre');
            n.appendChild(el('strong', '', String(opts.nombre)));
            n.appendChild(el('span', 'qg-carte-lib', opts.libelle || ''));
            c.appendChild(n);
        }
        if (opts.items && opts.items.length) {
            const liste = el('div', 'qg-carte-liste');
            opts.items.forEach(it => {
                const item = it.href ? lien(it.href, 'qg-carte-item') : el('div', 'qg-carte-item');
                item.appendChild(el('span', 'qg-carte-item-titre', it.titre));
                if (it.sous) item.appendChild(el('span', 'qg-carte-item-sous', it.sous));
                liste.appendChild(item);
            });
            c.appendChild(liste);
        } else if (opts.vide) {
            c.appendChild(p(opts.vide, 'qg-carte-vide'));
        }
        if (opts.liens && opts.liens.length) {
            const pied = el('div', 'qg-carte-pied');
            opts.liens.forEach(l => {
                let a;
                if (l.bouton) {
                    a = el('button', 'qg-carte-lien', l.txt);
                    a.type = 'button';
                    a.addEventListener('click', l.action);
                } else {
                    a = lien(l.href, 'qg-carte-lien', l.txt);
                }
                pied.appendChild(a);
            });
            c.appendChild(pied);
        }
        return c;
    }

    // ----- Derniers votes du SEC (public) -----
    function sectionVotesSec(modele, depute) {
        const sec = el('section', 'qg-section');
        const tete = el('div', 'qg-tete-section');
        tete.append(el('h2', 'qg-titre-section', 'Les derniers votes du SEC'), lien('/votes/', 'qg-lien-section', 'Tous les votes →'));
        sec.appendChild(tete);
        const liste = el('div', 'qg-votes');
        modele.scrutins.slice(0, 3).forEach(s => {
            const a = lien('/votes/#seance-' + s.jour, 'qg-vote');
            a.appendChild(el('span', 'qg-vote-date', A.dateCourte(s.jour)));
            const corps = el('span', 'qg-vote-corps');
            corps.appendChild(el('span', 'qg-vote-titre', s.titre));
            const sous = el('span', 'qg-vote-sous');
            sous.appendChild(el('span', '', 'SEC : ' + s.sec.pour + ' pour · ' + s.sec.contre + ' contre · ' + s.sec.abstention + ' abst.'));
            sous.appendChild(el('span', '', 'Total : ' + s.resultat.pour + ' pour · ' + s.resultat.contre + ' contre'));
            if (depute) {
                const v = depute.votesDetail.find(x => x.scrutin.id === s.id);
                if (v) sous.appendChild(el('span', 'ass-vote-pilule vote-' + v.vote, 'Ton vote : ' + A.LIBELLE_VOTE[v.vote]));
            }
            corps.appendChild(sous);
            a.appendChild(corps);
            a.appendChild(el('span', 'ass-badge ' + (s.resultat.adopte ? 'ass-statut-adopted' : 'ass-statut-rejected_vote'), s.resultat.adopte ? 'Adopté' : 'Rejeté'));
            liste.appendChild(a);
        });
        sec.appendChild(liste);
        return sec;
    }

    // ----- Bilan de député -----
    function sectionBilan(d, modele) {
        const sec = el('section', 'qg-section');
        const tete = el('div', 'qg-tete-section');
        tete.append(el('h2', 'qg-titre-section', 'Ton bilan de député'), lien('/assemblee/', 'qg-lien-section', 'L’Assemblée en chiffres →'));
        sec.appendChild(tete);
        const carte = el('div', 'qg-bilan');

        const entete = el('div', 'qg-bilan-tete');
        const av = el('span', 'dp-fiche-avatar', d.initiales);
        av.style.setProperty('--g', d.couleur);
        const infos = el('div', 'qg-bilan-infos');
        infos.appendChild(el('h3', 'qg-bilan-nom', d.nom));
        const grp = el('span', 'ass-badge-groupe');
        grp.style.setProperty('--g', d.couleur);
        grp.append(el('span', 'ass-badge-point'), el('span', '', d.groupeNom + (d.president ? ' · Président·e' : '')));
        infos.appendChild(grp);
        if (!d.actif) infos.appendChild(el('span', 'ass-badge', 'N’est plus en poste'));
        entete.append(av, infos);
        carte.appendChild(entete);

        // Mêmes tuiles et rangs que sur le profil public (stats-assemblee.js).
        const bilan = A.bilanDepute(d, modele);
        const tuiles = el('div', 'ass-tuiles');
        bilan.tuiles.forEach(t => {
            const tuile = el('div', 'ass-tuile');
            tuile.append(el('span', 'ass-tuile-val', t.val), el('span', 'ass-tuile-lib', t.lib));
            if (t.sub) tuile.appendChild(el('span', 'ass-tuile-sub', t.sub));
            tuiles.appendChild(tuile);
        });
        carte.appendChild(tuiles);

        if (bilan.rangs.length) carte.appendChild(p('Classements : ' + bilan.rangs.join(' · ') + '.', 'qg-bilan-rangs'));

        const actions = el('div', 'qg-bilan-actions');
        actions.appendChild(lien('/assemblee/#depute-' + d.slug, 'compte-btn primaire', 'Ma fiche publique'));
        actions.appendChild(lien('/studio/?depute=' + d.slug, 'compte-btn discret', 'Créer mon affiche'));
        if (d.id) {
            const a = lien('https://assemblee.hemicycle.org/deputes/' + encodeURIComponent(d.id), 'compte-btn discret', 'Voir sur L’Hémicycle');
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            actions.appendChild(a);
        }
        carte.appendChild(actions);
        sec.appendChild(carte);
        return sec;
    }

    // ----- État non connecté / indisponible -----
    function rendreAnonyme(info, modele) {
        vider(app);
        const invite = el('div', 'qg-invite');
        invite.appendChild(el('h2', 'qg-invite-titre', 'Ton QG t’attend'));
        invite.appendChild(p(info === 'indisponible'
            ? 'Le service de compte est momentanément indisponible. Reviens un peu plus tard pour retrouver ton QG personnalisé.'
            : 'Connecte-toi pour retrouver ce qui t’attend : sondages sans réponse, événements à venir, notifications, annonces et, si tu es député, ton bilan à l’Assemblée.'));
        if (info !== 'indisponible') {
            const actions = el('div', 'qg-invite-actions');
            actions.appendChild(lien('/compte/', 'compte-btn primaire', 'Se connecter ou créer mon compte'));
            actions.appendChild(lien('/assemblee/', 'compte-btn discret', 'Découvrir l’Assemblée en chiffres'));
            invite.appendChild(actions);
        }
        app.appendChild(invite);

        const apercu = el('div', 'qg-apercu');
        [
            ['🗳️', 'Sondages', 'Les sondages ouverts où tu n’as pas encore voté.'],
            ['📅', 'Agenda', 'Les événements à venir où tu n’as pas encore répondu.'],
            ['🔔', 'Notifications', 'Tes notifications non lues.'],
            ['🏛️', 'Bilan de député', 'Participation, loyauté et accord avec le SEC, calculés depuis les votes publics.'],
            ['🏅', 'Badges', 'Voix militante, Sans faute, Toujours là… tes badges de militant·e.'],
            ['📣', 'Annonces', 'Les dernières annonces publiées par le bureau et la modération.']
        ].forEach(([ico, titre, desc]) => {
            const c = el('div', 'qg-apercu-item');
            c.appendChild(el('span', 'qg-apercu-ico', ico));
            c.appendChild(el('span', 'qg-apercu-titre', titre));
            c.appendChild(el('span', 'qg-apercu-desc', desc));
            apercu.appendChild(c);
        });
        app.appendChild(apercu);

        if (modele) app.appendChild(sectionVotesSec(modele, null));
    }

    // ----- État connecté -----
    function rendreConnecte(ctx) {
        vider(app);
        const compte = ctx.compte;
        const modele = ctx.modele;

        // En-tête
        const tete = el('div', 'qg-tete');
        const avatar = el('span', 'qg-avatar');
        FC.remplirAvatar(avatar, compte.nom, compte.avatarUrl);
        const infos = el('div', 'qg-tete-infos');
        const bonjour = el('h2', 'qg-bonjour');
        bonjour.append(document.createTextNode('Bonjour, '), el('span', '', compte.nom));
        const ligneRole = el('div', 'qg-role-ligne');
        ligneRole.appendChild(el('span', 'badge-compte role-' + (compte.role || 'visiteur') + ' qg-role', FC.LIBELLE_ROLE[compte.role] || compte.role || 'Membre'));
        if (compte.fiche) ligneRole.appendChild(el('span', 'qg-fiche', 'Fiche officielle : ' + compte.fiche));
        infos.append(bonjour, ligneRole);
        if (compte.role === 'visiteur') {
            infos.appendChild(p('Ton compte est un compte visiteur : demande le rôle Membre depuis Mon compte pour voter aux sondages.', 'qg-avertissement'));
        }
        tete.append(avatar, infos);
        const actionsTete = el('div', 'qg-tete-actions');
        actionsTete.appendChild(lien('/compte/', 'compte-btn discret', 'Mon compte'));
        if (compte.id) actionsTete.appendChild(lien(FC.adresseProfil(compte.id), 'compte-btn discret', 'Mon profil public'));
        tete.appendChild(actionsTete);
        app.appendChild(tete);

        // À faire
        const aFaire = el('section', 'qg-section');
        aFaire.appendChild(el('h2', 'qg-titre-section', 'À faire'));
        const grille = el('div', 'qg-grille');

        const miennes = (ctx.presences && ctx.presences.miennes) || {};
        const evs = (ctx.evenements || []).filter(e => String(e.date || '').slice(0, 10) >= A.aujourdHuiIso());
        const evsSansReponse = evs.filter(e => !miennes[e.id]);
        const evsPresents = evs.filter(e => miennes[e.id] === 'participe' || miennes[e.id] === 'peut_etre');

        if (ctx.sondages === null) {
            grille.appendChild(carteAction({ icone: '📊', titre: 'Sondages', indispo: true }));
        } else {
            const ouverts = ctx.sondages.filter(s => !s.clos);
            const aVoter = ouverts.filter(s => !s.monChoix && !s.monAbstention);
            grille.appendChild(carteAction({
                icone: '📊', titre: 'Sondages',
                nombre: aVoter.length,
                libelle: aVoter.length > 1 ? 'sondages ouverts sans réponse' : (aVoter.length === 1 ? 'sondage ouvert sans réponse' : (ouverts.length ? 'tout est voté' : 'sondage ouvert')),
                items: aVoter.slice(0, 3).map(s => ({ titre: s.question, sous: s.clotureLe ? 'Se termine le ' + FC.dateHeureFr(s.clotureLe) : 'Ouvert', href: '/sondages/' })),
                vide: ouverts.length ? 'Tu as répondu à tous les sondages ouverts ✓' : 'Aucun sondage ouvert pour le moment.',
                liens: [{ href: '/sondages/', txt: 'Voir les sondages' }]
            }));
        }

        if (ctx.evenements === null) {
            grille.appendChild(carteAction({ icone: '📅', titre: 'Agenda', indispo: true }));
        } else {
            grille.appendChild(carteAction({
                icone: '📅', titre: 'Agenda',
                nombre: evsSansReponse.length,
                libelle: evsSansReponse.length > 1 ? 'événements à venir sans réponse' : (evsSansReponse.length === 1 ? 'événement à venir sans réponse' : (evs.length ? 'tout est répondu' : 'événement à venir')),
                items: evsSansReponse.slice(0, 3).map(e => ({ titre: e.titre, sous: dateJour(e.date) + (e.lieu ? ' · ' + e.lieu : ''), href: '/agenda/' })),
                vide: evs.length ? 'Tu as répondu pour tous les événements à venir ✓' : 'Aucun événement à venir pour le moment.',
                liens: [{ href: '/agenda/', txt: 'Voir l’agenda' }]
            }));
        }

        if (ctx.notifications === null) {
            grille.appendChild(carteAction({ icone: '🔔', titre: 'Notifications', indispo: true }));
        } else {
            const nonLues = ctx.notifications.filter(n => !n.lu);
            grille.appendChild(carteAction({
                icone: '🔔', titre: 'Notifications',
                nombre: nonLues.length,
                libelle: nonLues.length > 1 ? 'notifications non lues' : (nonLues.length === 1 ? 'notification non lue' : 'tout est lu'),
                items: nonLues.slice(0, 3).map(n => ({ titre: n.titre, sous: FC.dateHeureFr(n.creeLe), href: lienInterne(n.lien) })),
                vide: 'Tu es à jour ✓',
                liens: [
                    { txt: 'Ouvrir la cloche', bouton: true, action: () => { const b = document.getElementById('notif-cloche'); if (b) b.click(); else location.href = '/compte/#notifications'; } },
                    { href: '/compte/#notifications', txt: 'Tout voir' }
                ]
            }));
        }
        aFaire.appendChild(grille);

        if (evsPresents.length) {
            const bloc = el('div', 'qg-presences');
            bloc.appendChild(el('h3', 'qg-sous-titre', 'Tes prochaines présences'));
            evsPresents.slice(0, 3).forEach(e => {
                const row = lien('/agenda/', 'qg-presence');
                row.appendChild(el('span', 'qg-presence-date', dateJour(e.date)));
                row.appendChild(el('span', 'qg-presence-titre', e.titre));
                row.appendChild(el('span', 'ass-badge ' + (miennes[e.id] === 'participe' ? 'ass-statut-adopted' : ''), miennes[e.id] === 'participe' ? 'Présent·e' : 'Peut-être'));
                bloc.appendChild(row);
            });
            aFaire.appendChild(bloc);
        }
        app.appendChild(aFaire);

        // Bilan de député
        if (ctx.depute && modele) app.appendChild(sectionBilan(ctx.depute, modele));

        // Badges
        const badges = badgesDe(ctx);
        const nbOk = badges.filter(b => b.ok).length;
        const secBadges = el('section', 'qg-section');
        const teteB = el('div', 'qg-tete-section');
        teteB.append(el('h2', 'qg-titre-section', 'Badges'), el('span', 'qg-compteur', nbOk + ' sur ' + badges.length + ' obtenus'));
        secBadges.appendChild(teteB);
        const grilleB = el('div', 'qg-badges');
        badges.forEach(b => {
            const c = el('div', 'qg-badge' + (b.ok ? ' qg-badge-ok' : ''));
            const haut = el('div', 'qg-badge-haut');
            haut.appendChild(el('span', 'qg-badge-ico', b.emoji));
            haut.appendChild(el('span', 'qg-badge-nom', b.nom));
            if (b.ok) haut.appendChild(el('span', 'qg-badge-valide', '✓ Obtenu'));
            c.appendChild(haut);
            c.appendChild(p(b.desc, 'qg-badge-desc'));
            c.appendChild(lien(b.vers, 'qg-badge-lien', b.lienTxt + ' →'));
            grilleB.appendChild(c);
        });
        secBadges.appendChild(grilleB);
        app.appendChild(secBadges);

        // Dernières annonces
        const annonces = (ctx.annonces || []).filter(a => a && !a.brouillon && !a.archivee);
        if (annonces.length) {
            const sec = el('section', 'qg-section');
            const teteA = el('div', 'qg-tete-section');
            teteA.append(el('h2', 'qg-titre-section', 'Dernières annonces'), lien('/#annonces', 'qg-lien-section', 'Toutes les annonces →'));
            sec.appendChild(teteA);
            annonces.slice(0, 2).forEach(a => {
                const art = el('article', 'qg-annonce');
                art.appendChild(el('h3', 'qg-annonce-titre', a.titre || 'Annonce'));
                const extrait = String(a.texte || '').replace(/\s+/g, ' ').trim();
                if (extrait) art.appendChild(p(extrait.length > 260 ? extrait.slice(0, 257).replace(/\s+\S*$/, '') + '…' : extrait, 'qg-annonce-texte'));
                art.appendChild(p((a.auteurNom ? 'Par ' + a.auteurNom + ' · ' : '') + FC.dateHeureFr(a.creeLe), 'qg-annonce-meta'));
                sec.appendChild(art);
            });
            app.appendChild(sec);
        }

        // Derniers votes du SEC
        if (modele) app.appendChild(sectionVotesSec(modele, ctx.depute));

        if (modele && !ctx.depute) {
            const noteD = el('p', 'qg-note');
            noteD.append(document.createTextNode('Député·e ? Pour afficher ton bilan à l’Assemblée dans ton QG, ta fiche officielle doit être reliée à ton compte. '), lien('/compte/', 'qg-lien-inline', 'Mon compte'));
            app.appendChild(noteD);
        }
        app.appendChild(p('Ton QG lit uniquement tes données de compte (sondages, agenda, notifications) et les données publiques de l’Assemblée.', 'qg-maj'));
    }

    // ----- Démarrage -----
    async function demarrer() {
        if (typeof FC.sb !== 'function' || !FC.sb()) {
            rendreAnonyme('indisponible', null);
            return;
        }
        const moi = await sur(() => FC.chargerMoi());
        if (!moi || moi.etat === 'indisponible') {
            const modele = await sur(() => A.charger().then(r => r.modele));
            rendreAnonyme('indisponible', modele);
            return;
        }
        if (moi.etat !== 'connecte' || !moi.compte) {
            const modele = await sur(() => A.charger().then(r => r.modele));
            rendreAnonyme('anonyme', modele);
            return;
        }
        const res = await Promise.all([
            sur(() => FC.chargerSondages()),
            sur(() => FC.chargerEvenements()),
            sur(() => FC.chargerPresences()),
            sur(() => FC.chargerNotifications(40)),
            sur(() => FC.chargerAnnonces()),
            sur(() => A.charger().then(r => r.modele))
        ]);
        const ctx = {
            compte: moi.compte,
            sondages: res[0], evenements: res[1], presences: res[2],
            notifications: res[3], annonces: res[4], modele: res[5],
            depute: null
        };
        ctx.depute = trouverDepute(moi.compte, ctx.modele);
        rendreConnecte(ctx);
    }

    demarrer();
})();

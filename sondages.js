// ===== PAGE /sondages/ : tous les sondages internes =====
// Filtres : tous, ouverts, où j'ai voté, créés par moi. Vote, changement de vote et abstention,
// résultats (barres, total, participation), clôture / réouverture / suppression pour les comptes qui gèrent les sondages.
// La base applique les mêmes règles : chacun ne voit que les sondages autorisés pour son rôle.
(function () {
    const fc = window.FSEComptes;
    const liste = document.getElementById('sondages-page-liste');
    if (!fc || !liste) return;
    const { el, dateHeureFr, sb, LIBELLE_ROLE, chargerMoi, chargerSondages, chargerParticipationSondages, peutParticiperSondages } = fc;

    let monCompte = null;
    let sondages = [];
    let participationOk = false;
    let participationSondages = {};
    let filtre = 'tous';
    let minuteur = null;

    const FILTRES = ['tous', 'ouverts', 'votes', 'crees'];
    const LIBELLES_FILTRES = { tous: 'Tous', ouverts: 'Ouverts', votes: 'Où j’ai voté', crees: 'Créés par moi' };

    function message(texte, estErreur) {
        const zone = document.getElementById('message-sondages');
        if (!zone) return;
        zone.classList.toggle('est-erreur', !!estErreur);
        clearTimeout(minuteur);
        zone.textContent = texte;
        zone.hidden = false;
        if (!estErreur) minuteur = setTimeout(() => { zone.hidden = true; }, 6000);
    }

    function erreurLisible(erreur, defaut) {
        const code = (erreur && erreur.code) || '';
        if (code === '42501' || /row-level security|permission denied/i.test((erreur && erreur.message) || '')) {
            return 'Action non autorisée : ton rôle ne permet pas cette action, ou le sondage est clôturé.';
        }
        return defaut;
    }

    function filtrer(s) {
        if (filtre === 'ouverts') return !s.clos;
        if (filtre === 'votes') return !!(s.monChoix || s.monAbstention);
        if (filtre === 'crees') return !!(monCompte && s.creePar === monCompte.id);
        return true;
    }

    function majFiltres() {
        const barre = document.getElementById('sondages-filtres');
        if (!barre) return;
        const compte = f => {
            if (f === 'tous') return sondages.length;
            if (f === 'ouverts') return sondages.filter(s => !s.clos).length;
            if (f === 'votes') return sondages.filter(s => s.monChoix || s.monAbstention).length;
            return sondages.filter(s => monCompte && s.creePar === monCompte.id).length;
        };
        barre.querySelectorAll('button[data-filtre]').forEach(b => {
            const f = b.dataset.filtre;
            const actif = f === filtre;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-pressed', String(actif));
            b.textContent = LIBELLES_FILTRES[f] + ' (' + compte(f) + ')';
        });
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

        const qui = s.rolesVote.map(r => LIBELLE_ROLE[r] || r).join(', ');
        const infos = [];
        if (qui) infos.push('Votent : ' + qui);
        if (monCompte && s.creePar === monCompte.id) infos.push('Créé par toi');
        if (!s.resultatsVisibles) infos.push('Résultats affichés à la clôture');
        if (infos.length) carte.append(el('p', 'sondage-meta', infos.join(' · ')));

        const options = el('div', 'sondage-options');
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
            if (!s.clos && !choisie && peutVoter) bouton.addEventListener('click', () => voter(s, o.id, false, bouton));
            options.append(bouton);
        });
        carte.append(options);

        if (peutVoter) {
            const zoneAbst = el('div', 'sondage-abstention-zone');
            const btnAbst = el('button', 'sondage-abstention' + (s.monAbstention ? ' choisie' : ''), s.monAbstention ? '✓ Tu t’abstiens' : 'Je m’abstiens');
            btnAbst.type = 'button';
            btnAbst.disabled = s.clos || s.monAbstention;
            btnAbst.setAttribute('aria-pressed', String(s.monAbstention));
            btnAbst.title = s.clos ? 'Sondage clôturé' : (s.monAbstention ? 'Ton choix actuel : abstention' : 'S’abstenir (sans voter pour une option)');
            if (!s.clos && !s.monAbstention) btnAbst.addEventListener('click', () => voter(s, null, true, btnAbst));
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
            btnEtat.addEventListener('click', () => basculerCloture(s, btnEtat));
            const btnSupprimer = el('button', 'compte-btn danger', 'Supprimer');
            btnSupprimer.type = 'button';
            btnSupprimer.addEventListener('click', () => supprimer(s, btnSupprimer));
            actions.append(btnEtat, btnSupprimer);
            pied.append(actions);
        }
        carte.append(pied);
        return carte;
    }

    function rendre() {
        if (!monCompte) return;
        majFiltres();
        liste.textContent = '';
        const visibles = sondages.filter(filtrer);
        if (!sondages.length) {
            const peutGerer = peutParticiperSondages(monCompte);
            const p = el('p', 'compte-vide', peutGerer ? 'Aucun sondage pour le moment.' : 'Aucun sondage n’est ouvert à ton rôle pour le moment.');
            if (peutGerer) p.append(document.createTextNode(' Tu peux en créer un depuis l’accueil, bouton « Créer un sondage ».'));
            liste.append(p);
            return;
        }
        if (!visibles.length) {
            const textes = {
                ouverts: 'Aucun sondage ouvert en ce moment.',
                votes: 'Tu n’as voté à aucun sondage pour le moment.',
                crees: 'Tu n’as créé aucun sondage pour le moment.'
            };
            liste.append(el('p', 'compte-vide', textes[filtre] || 'Aucun sondage à afficher.'));
            return;
        }
        visibles.forEach(s => liste.append(carteSondage(s)));
    }

    async function chargerTout() {
        let lus = null, part = null;
        try {
            [lus, part] = await Promise.all([
                chargerSondages(),
                chargerParticipationSondages().catch(() => null)
            ]);
        } catch (e) { lus = null; }
        if (!Array.isArray(lus)) {
            liste.textContent = '';
            liste.append(el('p', 'compte-vide', 'Lecture des sondages impossible pour le moment. Recharge la page ou reconnecte-toi.'));
            return false;
        }
        sondages = lus;
        participationOk = !!part && typeof part === 'object';
        participationSondages = participationOk ? part : {};
        rendre();
        return true;
    }

    async function voter(s, optionId, abstention, bouton) {
        if (!monCompte) return;
        const c = sb();
        if (!c) return;
        if (bouton) bouton.disabled = true;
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
                if (bouton) bouton.disabled = false;
                if (!r2.error) {
                    await chargerTout();
                    message('Vote enregistré.');
                    return;
                }
                return message(erreurLisible(r2.error, 'Vote impossible. Réessaie dans un instant.'), true);
            }
            if (bouton) bouton.disabled = false;
            if (estAbstention && /abstention|not-null|null value/i.test(msg)) {
                return message('L’abstention n’est pas encore disponible. Réessaie plus tard.', true);
            }
            return message(erreurLisible(r.error, 'Vote impossible. Réessaie dans un instant.'), true);
        }
        await chargerTout();
        message(estAbstention ? 'Abstention enregistrée.' : 'Vote enregistré.');
    }

    async function basculerCloture(s, bouton) {
        bouton.disabled = true;
        const c = sb();
        // Rouvrir : si la date de clôture automatique est déjà passée, on l'efface pour que le sondage rouvre vraiment.
        const modif = s.clos ? { clos: false, ...(s.cloturePassee ? { cloture_le: null } : {}) } : { clos: true };
        const r = c ? await c.from('sondages').update(modif).eq('id', s.id).select('id') : { error: true };
        bouton.disabled = false;
        if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
            return message(erreurLisible(r.error, 'Modification impossible. Réessaie dans un instant.'), true);
        }
        await chargerTout();
        message(s.clos ? 'Sondage rouvert.' : 'Sondage clôturé.');
    }

    async function supprimer(s, bouton) {
        if (!window.confirm('Supprimer le sondage « ' + s.question + ' » et tous ses votes ?')) return;
        bouton.disabled = true;
        const c = sb();
        const r = c ? await c.from('sondages').delete().eq('id', s.id).select('id') : { error: true };
        bouton.disabled = false;
        if (r.error || !Array.isArray(r.data) || r.data.length === 0) {
            return message(erreurLisible(r.error, 'Suppression impossible. Réessaie dans un instant.'), true);
        }
        await chargerTout();
        message('Sondage supprimé.');
    }

    function brancherFiltres() {
        const barre = document.getElementById('sondages-filtres');
        if (!barre) return;
        barre.querySelectorAll('button[data-filtre]').forEach(b => {
            b.addEventListener('click', () => {
                const f = b.dataset.filtre;
                if (!FILTRES.includes(f)) return;
                filtre = f;
                rendre();
            });
        });
    }

    async function demarrer() {
        brancherFiltres();
        let r = null;
        try { r = await chargerMoi(); } catch (e) { r = null; }
        if (!r || r.etat === 'indisponible') {
            liste.textContent = '';
            liste.append(el('p', 'compte-vide', 'Sondages indisponibles pour le moment. Réessaie dans un instant.'));
            return;
        }
        if (r.etat !== 'connecte' || !r.compte) {
            liste.textContent = '';
            const carte = el('div', 'sondages-connexion');
            carte.append(el('p', 'compte-vide', 'Les sondages internes sont réservés aux comptes connectés. Connecte-toi pour voter et voir les résultats.'));
            const lien = el('a', 'compte-btn primaire', 'Se connecter');
            lien.href = '/compte/';
            carte.append(lien);
            liste.append(carte);
            return;
        }
        monCompte = r.compte;
        const barre = document.getElementById('sondages-filtres');
        if (barre) barre.hidden = false;
        await chargerTout();
    }

    demarrer();
})();

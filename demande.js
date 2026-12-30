// ===== POSE TA QUESTION : réponses chiffrées, sans IA =====
// Comprend des questions en français (votes, députés, groupes, textes, agenda, classements), le vote d’un groupe,
// les absents, la comparaison de deux députés, le vote d’un député contre son groupe, l’auteur ou le résumé d’un texte,
// les amendements et motions, les scrutins d’un mois, le Bureau et les organes du parti (organigramme de l’API
// publique), les adhérents, le classement des partis et le Congrès, etc.
// La réponse est calculée à partir de /votes.json, /chambre.json, /parti.json et de l’agenda public.
(function () {
    'use strict';
    const A = window.FSEAssemblee;
    const form = document.getElementById('demande-form');
    const champ = document.getElementById('demande-champ');
    const zone = document.getElementById('demande-reponse');
    const zoneExemples = document.getElementById('demande-exemples');
    const note = document.getElementById('demande-note');
    const barre = document.querySelector('nav');
    if (!form || !champ || !zone || !A) return;

    let modele = null;
    let parti = null;
    let evenements; // undefined : pas encore chargés ; null : indisponibles

    const EXEMPLES = [
        'Qui est TryptoBuball ?',
        'Qui est le Premier secrétaire ?',
        'Quels sont les membres du bureau ?',
        'Quelles sont les fonctions de Lay ?',
        'Quel est le classement des partis ?',
        'Quand a lieu le prochain congrès ?',
        'Comment a voté Farès sur l’impôt plancher ?',
        'Qui a voté contre le texte 2026-46 ?',
        'Quels députés sont les plus assidus ?',
        'Quel groupe est le plus uni ?',
        'Qui est le plus proche du SEC ?',
        'Quels textes le SEC a-t-il déposés ?',
        'Quelles sont les prochaines dates ?',
        'Comment a voté le groupe SEC sur l’impôt plancher ?',
        'Qui s’abstient le plus ?',
        'Qui vote le plus contre ?',
        'Que sais-tu faire ?'
    ];
    const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
    const MOIS_AFFICHE = { janvier: 'janvier', fevrier: 'février', mars: 'mars', avril: 'avril', mai: 'mai', juin: 'juin', juillet: 'juillet', aout: 'août', septembre: 'septembre', octobre: 'octobre', novembre: 'novembre', decembre: 'décembre' };
    // Mots courants sans rapport avec un sujet de texte, communs aux deux listes ci-dessous.
    const MOTS_VIDES = ['textes', 'texte', 'proposition', 'propositions', 'loi', 'lois', 'ppl', 'pplc', 'qui', 'quoi', 'que', 'quels', 'quelles', 'combien', 'sont', 'ete', 'ont', 'fait', 'faire', 'dit', 'parle', 'parler', 'parlent', 'depose', 'deposer', 'deposes', 'deposees', 'sur', 'dans', 'pour', 'avec', 'les', 'des', 'une', 'aux', 'par', 'ses', 'leur', 'leurs', 'assemblee', 'depute', 'deputes', 'groupe', 'dernier', 'derniere', 'derniers', 'dernieres', 'recent', 'recents', 'plus', 'moins', 'tous', 'toutes', 'donne', 'moi', 'sujet', 'propos', 'fse'];
    // Mots à ignorer : pour retrouver un texte précis (MOTS_ARRET_TEXTE) ou pour filtrer une liste de textes (MOTS_ARRET_LISTE).
    const MOTS_ARRET_TEXTE = new Set(MOTS_VIDES.concat(['constitutionnelle', 'quel', 'quelle', 'comment', 'pourquoi', 'quand', 'est', 'dire', 'resume', 'resumer', 'explique', 'expliquer', 'presente', 'presenter', 'contenu', 'objet', 'auteur', 'propose', 'proposer', 'redige', 'rediger', 'ecrit', 'ecrire', 'deposee', 'depot', 'porte', 'porter', 'contre', 'sans', 'son', 'sa', 'cette', 'cet', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'groupes', 'president', 'vote', 'voter', 'votes', 'scrutin', 'scrutins', 'tout', 'toute', 'montre', 'dis', 'veux', 'voudrais', 'savoir', 'peux', 'peut', 'numero', 'num', 'sec', 'ic', 'dh', 'la', 'rpf', 'irl', 'um', 'ni']));
    const MOTS_ARRET_LISTE = new Set(MOTS_VIDES.concat(['adoptes', 'adopte', 'adoptees', 'rejetes', 'rejete', 'rejetees', 'ajournes', 'ajourne', 'ajournees', 'cours', 'ces', 'liste', 'recentes', 'recente', 'premiers', 'premieres', 'anciens', 'anciennes', 'nouveaux', 'nouvelles', 'recemment', 'vieux', 'concerne', 'concernent', 'correspond', 'correspondent', 'traitent', 'traite', 'disent']));

    function el(tag, cls, txt) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined && txt !== null) n.textContent = txt;
        return n;
    }
    function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function p(txt, cls) { return el('p', cls || 'demande-texte', txt); }
    function lien(href, txt, cls) {
        const a = el('a', cls || 'demande-lien', txt || '');
        a.href = href;
        return a;
    }
    function carte(titre) {
        const c = el('article', 'demande-carte');
        c.appendChild(el('h2', 'demande-titre', titre));
        zone.appendChild(c);
        return c;
    }
    function blocLiens(liens) {
        const d = el('div', 'demande-liens');
        liens.filter(Boolean).forEach(l => d.appendChild(l));
        return d;
    }
    // Liens vers la page des votes et les chiffres de l’Assemblée.
    function liensVotesAssemblee() {
        return [lien('/votes/', 'Tous les votes'), lien('/assemblee/', 'L’Assemblée en chiffres')];
    }
    function statutBadge(adopte) {
        return el('span', 'ass-badge ' + (adopte ? 'ass-statut-adopted' : 'ass-statut-rejected_vote'), adopte ? 'Adopté' : 'Rejeté');
    }

    // ----- Éléments réutilisables -----
    // Badge de groupe : pastille colorée + sigle (ou un autre texte).
    function badgeGroupe(couleur, sigle, texte) {
        const b = el('span', 'ass-badge-groupe');
        b.style.setProperty('--g', couleur);
        b.append(el('span', 'ass-badge-point'), el('span', '', texte === undefined ? sigle : texte));
        return b;
    }

    function blocDepute(d) {
        const div = el('div', 'demande-depute');
        div.appendChild(lien('/assemblee/#depute-' + d.slug, d.nom, 'demande-depute-nom'));
        div.appendChild(badgeGroupe(d.couleur, d.groupe, d.groupeNom));
        if (d.president) div.appendChild(el('span', 'ass-badge', 'Président·e du groupe'));
        if (!d.actif) div.appendChild(el('span', 'ass-badge', 'N’est plus en poste'));
        return div;
    }

    function blocChiffresDepute(d) {
        const div = el('div', 'demande-chiffres');
        function chip(val, lib) {
            const c = el('span', 'demande-chiffre');
            c.append(el('strong', '', val), el('span', '', lib));
            return c;
        }
        div.appendChild(chip(d.participation === null ? '—' : d.participation + ' %', 'Participation (' + d.exprimes + '/' + d.scrutinsPeriode + ')'));
        if (d.groupe !== 'NI') div.appendChild(chip(d.loyaute === null ? '—' : d.loyaute + ' %', 'Loyauté au groupe'));
        if (d.groupe !== 'SEC') div.appendChild(chip(d.accordSec === null ? '—' : d.accordSec + ' %', 'Accord avec le SEC'));
        div.appendChild(chip(String(d.textes.length), d.textes.length > 1 ? 'Textes déposés' : 'Texte déposé'));
        return div;
    }

    function ligneVoteDepute(v, d) {
        const ligne = el('div', 'demande-vote-ligne');
        const tete = el('div', 'demande-vote-tete');
        tete.appendChild(el('span', 'demande-vote-date', A.dateCourte(v.scrutin.jour)));
        tete.appendChild(el('span', 'demande-vote vote-' + v.vote, A.LIBELLE_VOTE[v.vote]));
        tete.appendChild(lien('/votes/#seance-' + v.scrutin.jour, v.scrutin.titre, 'demande-vote-titre'));
        ligne.appendChild(tete);
        const sous = el('div', 'demande-vote-sous');
        sous.appendChild(el('span', '', v.scrutin.resultat.adopte ? 'Adopté' : 'Rejeté'));
        sous.appendChild(el('span', '', 'Résultat : ' + v.scrutin.resultat.pour + ' pour · ' + v.scrutin.resultat.contre + ' contre · ' + v.scrutin.resultat.abstentions + ' abst.'));
        if (d.groupe !== 'NI' && v.majoriteGroupe) sous.appendChild(el('span', '', 'Groupe ' + d.groupe + ' : ' + A.LIBELLE_VOTE[v.majoriteGroupe].toLowerCase()));
        if (v.avecGroupe === false) sous.appendChild(el('span', 'ass-vote-tag', 'Hors ligne du groupe'));
        ligne.appendChild(sous);
        return ligne;
    }

    function ligneContexteScrutin(s) {
        const div = el('div', 'demande-contexte');
        const tete = el('div', 'demande-contexte-tete');
        tete.appendChild(el('span', 'demande-contexte-date', A.dateCourte(s.jour)));
        tete.appendChild(statutBadge(s.resultat.adopte));
        tete.appendChild(lien('/votes/#seance-' + s.jour, s.titre, 'demande-contexte-titre'));
        div.appendChild(tete);
        if (s.objet) div.appendChild(el('p', 'demande-contexte-objet', s.objet));
        const nums = el('div', 'demande-nums');
        nums.appendChild(el('span', 'demande-num vote-pour', 'Pour ' + s.resultat.pour));
        nums.appendChild(el('span', 'demande-num vote-contre', 'Contre ' + s.resultat.contre));
        nums.appendChild(el('span', 'demande-num vote-abstention', 'Abstention ' + s.resultat.abstentions));
        nums.appendChild(el('span', 'demande-num', 'SEC : ' + s.sec.pour + ' pour · ' + s.sec.contre + ' contre · ' + s.sec.abstention + ' abst.'));
        div.appendChild(nums);
        return div;
    }

    // Sigle de groupe cité dans la question. « LA » et « NI » sont aussi des mots français courants :
    // ils ne comptent que s’ils sont écrits en majuscules.
    function sigleCiteDans(question, qn) {
        const ambigu = { LA: true, NI: true };
        const brut = String(question || '');
        return modele.groupes.map(g => g.sigle).find(sig => {
            const s = String(sig || '');
            if (!s) return false;
            if (ambigu[s.toUpperCase()]) return new RegExp('(^|[^A-Za-z0-9])' + s + '([^A-Za-z0-9]|$)').test(brut);
            return new RegExp('\\b' + s.toLowerCase() + '\\b').test(qn);
        }) || null;
    }

    function nomsParGroupe(bulletins) {
        // Regroupe des bulletins par sigle, dans l’ordre des groupes de l’Assemblée.
        const parSigle = new Map();
        bulletins.forEach(b => {
            if (!parSigle.has(b.sigle)) parSigle.set(b.sigle, []);
            parSigle.get(b.sigle).push(b.nom);
        });
        const ordre = modele.groupes.map(g => g.sigle);
        const sortie = [];
        ordre.forEach(sig => { if (parSigle.has(sig)) sortie.push({ sigle: sig, noms: parSigle.get(sig).slice().sort((a, b) => a.localeCompare(b, 'fr')) }); parSigle.delete(sig); });
        parSigle.forEach((noms, sig) => sortie.push({ sigle: sig, noms: noms.slice().sort((a, b) => a.localeCompare(b, 'fr')) }));
        return sortie;
    }

    function blocRepartition(bulletins) {
        const groupes = el('div', 'demande-repartition');
        nomsParGroupe(bulletins).forEach(g => {
            const gInfo = modele.groupeParSigle.get(g.sigle) || { nom: g.sigle, couleur: '#64748B' };
            const ligne = el('div', 'demande-repartition-ligne');
            ligne.append(badgeGroupe(gInfo.couleur, g.sigle), el('span', 'demande-repartition-noms', g.noms.join(', ')));
            groupes.appendChild(ligne);
        });
        return groupes;
    }

    // ----- Petits utilitaires pour les questions élargies -----
    // Mots de la question, sans accents ni ponctuation (« n’a pas voté » → « n a pas vote »).
    function motsDe(q) { return A.normaliser(q).replace(/[^a-z0-9]+/g, ' ').trim(); }
    function deputesClassables() {
        const min = modele.classements.minVotes;
        return modele.deputes.filter(d => d.actif && d.exprimes >= min);
    }
    // Ligne de classement : rang, nom (lien vers la fiche si slug, ou nœud .demande-rang-nom), sous-titre, valeur.
    function ligneRang(rang, nom, sous, val, opts) {
        const o = opts || {};
        const row = o.lien ? lien(o.lien, '', 'demande-rang demande-rang-lien') : el('div', 'demande-rang');
        if (o.num !== false) row.appendChild(el('span', 'demande-rang-num', String(rang)));
        const corps = el('span', 'demande-rang-corps');
        corps.appendChild(o.slug ? lien('/assemblee/#depute-' + o.slug, nom, 'demande-rang-nom') : (nom instanceof Node ? nom : el('span', 'demande-rang-nom', nom)));
        if (sous) corps.appendChild(el('span', 'demande-rang-sub', sous));
        row.appendChild(corps);
        if (val !== undefined && val !== null) row.appendChild(el('span', 'demande-rang-val', val));
        return row;
    }
    // Ligne cliquable vers un scrutin (avec le détail du groupe SEC si demandé).
    function ligneScrutin(s, avecSec) {
        const sous = A.dateCourte(s.jour) + ' · Pour ' + s.resultat.pour + ' · Contre ' + s.resultat.contre + ' · Abst. ' + s.resultat.abstentions + (avecSec ? ' · SEC : ' + s.sec.pour + ' pour, ' + s.sec.contre + ' contre, ' + s.sec.abstention + ' abst.' : '');
        return ligneRang('', s.titre, sous, s.resultat.adopte ? 'Adopté' : 'Rejeté', { lien: '/votes/#seance-' + s.jour, num: false });
    }
    // Grand nombre en tête de carte : « 12 textes adoptés ».
    function grandNombre(val, txt) {
        const phrase = el('p', 'demande-grand-nombre');
        phrase.append(el('strong', '', String(val)), document.createTextNode(txt));
        return phrase;
    }
    // En-tête d’un texte : numéro, statut et groupe de l’auteur.
    function teteTexte(t, numeroToujours) {
        const tete = el('div', 'demande-texte-tete');
        if (t.numero || numeroToujours) tete.appendChild(el('span', 'demande-texte-num', t.numero || 'Texte'));
        tete.appendChild(el('span', 'ass-badge ass-statut-' + (t.statut || 'autre'), t.statutLibelle));
        if (t.auteurGroupe) tete.appendChild(badgeGroupe(t.couleurGroupe, t.auteurGroupe));
        return tete;
    }
    // Bloc « vote » (Pour / Contre / Abstention) : titre coloré et liste des députés.
    function blocVote(pos, bulletins, garderVide) {
        if (!bulletins.length && !garderVide) return null;
        const bloc = el('div', 'demande-repartition-bloc');
        const t = el('h3', 'demande-repartition-titre');
        t.append(el('span', 'demande-vote vote-' + pos, A.LIBELLE_VOTE[pos]), el('span', '', ' — ' + bulletins.length + (bulletins.length > 1 ? ' députés' : ' député')));
        bloc.appendChild(t);
        if (bulletins.length) bloc.appendChild(blocRepartition(bulletins));
        return bloc;
    }
    // Carte de classement : titre, lignes (nœuds), paragraphes facultatifs avant / après, liens.
    function carteClassement(o) {
        const c = carte(o.titre);
        if (o.avant) c.appendChild(p(o.avant, 'demande-petit'));
        o.lignes.filter(Boolean).forEach(l => c.appendChild(l));
        if (o.apres) c.appendChild(p(o.apres, 'demande-petit'));
        c.appendChild(blocLiens(o.liens));
        return true;
    }
    // Carte « député + chiffres » : carteDepute() pose le titre et le badge, finDepute() ajoute les chiffres clés (s’ils ne sont pas déjà là) et les liens.
    function carteDepute(titre, d) {
        const c = carte(titre);
        c.appendChild(blocDepute(d));
        return c;
    }
    function finDepute(c, d, liens) {
        if (!c.querySelector('.demande-chiffres')) c.appendChild(blocChiffresDepute(d));
        c.appendChild(blocLiens(liens || [lien('/assemblee/#depute-' + d.slug, 'Sa fiche complète'), lien('/votes/', 'Tous les votes')]));
        return true;
    }
    // Mots de la question assez longs pour désigner un texte (hors mots courants et, si demandé, hors nombres).
    function motsCles(texte, arret, sansChiffres) {
        return texte.split(/[^a-z0-9]+/).filter(m => m.length >= 4 && !arret.has(m) && !(sansChiffres && /^\d+$/.test(m)));
    }
    // Carte « Quel scrutin ? » quand aucun scrutin n’est reconnu dans la question.
    function carteScrutinInconnu(titre, exemple) {
        const c = carte(titre);
        c.appendChild(p('Je n’ai pas reconnu le scrutin dont tu parles. Précise le titre ou le numéro du texte. Voici les scrutins les plus récents :'));
        const liste = el('div', 'demande-liste-scrutins');
        modele.scrutins.slice(0, 5).forEach(s => {
            const a = lien('/votes/#seance-' + s.jour, '', 'demande-scrutin-lien');
            a.append(el('span', '', A.dateCourte(s.jour) + ' · ' + s.titre), statutBadge(s.resultat.adopte));
            liste.appendChild(a);
        });
        c.appendChild(liste);
        c.appendChild(p('Exemple : « ' + exemple + ' »', 'demande-petit'));
        return c;
    }

    // ----- Agenda public (Supabase, lecture seule) -----
    function chargerEvenementsPublics() {
        if (evenements !== undefined) return Promise.resolve(evenements);
        const cfg = window.FSE_SUPABASE;
        if (!cfg || !cfg.url || !cfg.key) { evenements = null; return Promise.resolve(null); }
        return fetch(cfg.url + '/rest/v1/evenements?select=id,date,titre,lieu&order=date.asc', {
            headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, Accept: 'application/json' }
        }).then(rep => rep.ok ? rep.json() : null).then(data => {
            evenements = Array.isArray(data) ? data : null;
            return evenements;
        }).catch(() => { evenements = null; return null; });
    }

    // ----- Intentions -----
    function reponseAide(titre) {
        const c = carte(titre || 'Ce que je sais faire');
        c.appendChild(p('Pose ta question en français : je réponds avec les données publiques du site (scrutins de L’Hémicycle, députés, groupes, textes, agenda) et du parti (Bureau, organes, adhérents, classement des partis). Je ne devine pas : si je ne sais pas, je le dis.'));
        const ul = el('ul', 'demande-aide-liste');
        [
            'Le Bureau, les dirigeants et les organes : « Qui est Tripto ? », « Qui est le Premier secrétaire ? », « Qui sont les membres du bureau ? », « Qui est au secrétariat national ? », « Quel est le rôle du Conseil national ? », « Qui préside le Conseil national ? », « Quels sont les organes de la FSE ? »',
            'Le parti : « Quel est le classement des partis ? », « Quel est le rang de la FSE ? », « Quels sont les statuts de la FSE ? », « Que signifie FSE ? », « Combien de députés compte la FSE ? », « Quand a lieu le prochain congrès ? », « Qui sont les candidats au congrès ? »',
            'Le vote d’un député : « Comment a voté Farès sur l’impôt plancher ? » — et ses chiffres : « Combien de fois Farès a-t-il voté contre ? », « Quels votes Farès a-t-il manqués ? », « Farès a-t-il voté contre son groupe ? »',
            'Qui a voté pour, contre ou s’est abstenu, et qui a manqué le vote : « Qui a voté contre le texte 2026-46 ? », « Qui a manqué le vote sur le texte 2026-46 ? », « Quels députés du groupe SEC ont voté pour ? »',
            'Le vote d’un groupe : « Comment a voté le groupe SEC sur l’impôt plancher ? », « Quel groupe a voté contre le texte 2026-46 ? », « Qui sont les membres du groupe de Farès ? »',
            'Comparer deux députés : « Farès et Kagami ont-ils voté pareil ? »',
            'Le résultat d’un scrutin : « Résultat du vote PPL 2026-45 », « Les amendements rejetés », « Les scrutins de décembre », « Quel est le prochain scrutin ? »',
            'Les textes : liste, dernier texte, auteur ou résumé : « Qui a déposé le texte 2026-46 ? », « Que dit le texte 2026-46 ? », « Les derniers textes déposés »',
            'Les classements : assiduité (plus ou moins), loyauté, cohésion des groupes, accord avec le SEC, abstentions, votes contre, votes pour, textes déposés, scrutins les plus serrés',
            'Les députés : fiche, groupe, « Qui est le plus proche de Farès ? », « Quels députés ne sont plus en poste ? »',
            'Les chiffres de l’Assemblée : « Combien de scrutins ont été adoptés ? », « Combien de textes ont été adoptés ? », « Quel groupe a le plus de sièges ? »',
            'Les groupes, les adhérents de la FSE et les prochaines dates de l’agenda'
        ].forEach(t => ul.appendChild(el('li', '', t)));
        c.appendChild(ul);
        c.appendChild(blocLiens([lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/votes/', 'Tous les votes'), lien('/agenda/', 'Agenda')]));
    }

    function intentionQuiAVote(q, qn) {
        const mq = motsDe(q);
        if (!/\b(qui|quels|quelles|combien|liste|donne|montre)\b/.test(mq) || !/\b(vot\w*|absti(ent|ennent)|absten\w*)\b/.test(mq)) return false;
        // « Quels groupes ont voté pour … ? » : c’est le vote des groupes, pas la liste des députés.
        if (/\b(quel|quels|quelles)\s+groupes?\b/.test(mq) || /\bgroupes? (ont|a) vote/.test(mq)) return false;
        // « Quels députés ont voté contre leur groupe ? », « … contre le groupe SEC ? » : classements, pas un scrutin précis.
        if (/\b(contre (son|leur) groupe|contre la ligne|hors ligne|rebelle\w*|dissident\w*)\b/.test(mq) && !/\b\d{4}\s*[-–]\s*\d{1,3}\b/.test(q)) return false;
        if (/\bcontre (le |la )?(groupe )?sec\b/.test(mq) && !/\b\d{4}\s*[-–]\s*\d{1,3}\b/.test(q)) return false;
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        if (!trouves.length) {
            // « Combien de fois Farès a-t-il voté contre ? » : question sur un député, pas sur un scrutin.
            if (A.deputesDeLaQuestion(modele, q).length) return false;
            carteScrutinInconnu('Quel scrutin ?', 'Qui a voté pour le texte 2026-46 ?');
            return true;
        }
        const s = trouves[0].scrutin;
        let position = null;
        if (/\b(absti(ent|ennent)|absten\w*)\b/.test(mq) || /\babstention|\babstenu/.test(qn)) position = 'abstention';
        else if (/\bcontre\b/.test(mq)) position = 'contre';
        else if (/\bpour\b/.test(mq)) position = 'pour';
        // Groupe précisé dans la question : « Quels députés du groupe SEC ont voté pour ? »
        const sigle = sigleCiteDans(q, qn);
        const gFiltre = sigle ? modele.groupeParSigle.get(sigle) : null;

        const c = carte((position ? 'Qui a voté ' + A.LIBELLE_VOTE[position].toLowerCase() + ' ?' : 'Qui a voté sur ce scrutin ?') + (gFiltre ? ' — groupe ' + gFiltre.sigle : ''));
        c.appendChild(ligneContexteScrutin(s));
        const base = gFiltre ? s.bulletins.filter(b => b.sigle === gFiltre.sigle) : s.bulletins;
        const total = base.length;
        const surTotal = gFiltre ? ' sur ' + total + ' votant' + (total > 1 ? 's' : '') + ' du groupe ' + gFiltre.sigle : ' sur ' + total + ' votants';

        if (position) {
            const bs = base.filter(b => b.vote === position);
            c.appendChild(grandNombre(bs.length, (bs.length > 1 ? ' députés' : ' député') + surTotal));
            if (bs.length) c.appendChild(blocRepartition(bs));
            else c.appendChild(p('Aucun député' + (gFiltre ? ' du groupe ' + gFiltre.sigle : '') + ' n’a voté ' + A.LIBELLE_VOTE[position].toLowerCase() + ' sur ce scrutin.'));
        } else {
            c.appendChild(p('Il y a eu ' + total + ' votant' + (total > 1 ? 's' : '') + (gFiltre ? ' du groupe ' + gFiltre.sigle : '') + '. Voici la répartition' + (gFiltre ? '' : ', groupe par groupe') + ' :', 'demande-petit'));
            ['pour', 'contre', 'abstention'].forEach(pos => c.appendChild(blocVote(pos, base.filter(b => b.vote === pos), true)));
        }
        c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/assemblee/', 'Fiches des députés')]));
        return true;
    }

    function intentionVoteDepute(q, qn) {
        const deputes = A.deputesDeLaQuestion(modele, q);
        if (!deputes.length) return false;
        const mq = motsDe(q);
        const d = deputes[0];
        // « Farès a-t-il voté contre son groupe ? » : votes où le député a voté contre la majorité de son groupe.
        if (/\b(contre son groupe|contre leur groupe|contre le groupe|contre l avis|hors ligne|rebelle\w*|dissident\w*|contre la ligne)\b/.test(mq)) {
            const c = carteDepute(d.nom + ' contre son groupe', d);
            if (d.groupe === 'NI') {
                c.appendChild(p(d.nom + ' est non-inscrit·e : il n’a pas de groupe, donc pas de ligne à suivre.'));
            } else {
                const hors = d.votesDetail.filter(v => v.avecGroupe === false);
                c.appendChild(grandNombre(hors.length, hors.length > 1 ? ' votes contre la ligne de son groupe' : ' vote contre la ligne de son groupe'));
                if (hors.length) {
                    c.appendChild(p(d.nom + ' (' + d.groupe + ') a voté contre la majorité de son groupe dans ' + hors.length + ' de ses ' + d.exprimes + ' votes exprimés' + (d.loyaute === null ? '' : ' (' + d.loyaute + ' % de loyauté)') + '. Les votes où le groupe était partagé ne sont pas comptés.', 'demande-petit'));
                    hors.slice(0, 5).forEach(v => c.appendChild(ligneVoteDepute(v, d)));
                } else {
                    c.appendChild(p('Aucun vote contre la ligne de son groupe enregistré pour le moment.', 'demande-petit'));
                }
            }
            return finDepute(c, d);
        }
        if (!/\bvot/.test(qn)) return false;
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        // « Quels votes Farès a-t-il manqués ? » : scrutins de sa période sans bulletin à son nom.
        if (!trouves.length && /\b(manqu\w*|rate\w*|absences?|absent\w*)\b/.test(mq)) {
            const debut = d.periodeDebut, fin = d.periodeFin;
            const periodes = modele.scrutins.filter(s => (!debut || s.jour >= debut) && (!fin || s.jour <= fin));
            const faits = new Set(d.votesDetail.map(v => v.scrutin.id));
            const manques = periodes.filter(s => !faits.has(s.id));
            const c = carteDepute('Les votes manqués par ' + d.nom, d);
            c.appendChild(grandNombre(manques.length, manques.length > 1 ? ' scrutins sans vote' : ' scrutin sans vote'));
            if (manques.length) {
                c.appendChild(p(d.nom + ' n’a pas de vote enregistré sur ces scrutins de sa période (' + d.exprimes + ' vote' + (d.exprimes > 1 ? 's' : '') + ' exprimé' + (d.exprimes > 1 ? 's' : '') + ' sur ' + d.scrutinsPeriode + ' scrutins).', 'demande-petit'));
                manques.slice(0, 6).forEach(s => c.appendChild(ligneScrutin(s)));
                if (manques.length > 6) c.appendChild(p('Seuls les 6 premiers sont affichés.', 'demande-petit'));
            } else {
                c.appendChild(p('Aucun vote manqué sur sa période.', 'demande-petit'));
            }
            return finDepute(c, d);
        }
        // « Est-ce que Farès a voté comme son groupe ? » : pas de scrutin précis, on répond sur la loyauté.
        const surLigne = !trouves.length && /\b(comme son groupe|comme le groupe|avec son groupe|loya\w*|fidele\w*|sa ligne)\b/.test(qn);
        const c = carteDepute(surLigne ? d.nom + ' et son groupe' : 'Comment a voté ' + d.nom + ' ?', d);
        const lignes = [];
        trouves.forEach(t => {
            const v = d.votesDetail.find(x => x.scrutin.id === t.scrutin.id);
            if (v) lignes.push(v);
        });
        if (trouves.length && lignes.length) {
            lignes.slice(0, 3).forEach(v => c.appendChild(ligneVoteDepute(v, d)));
            const ids = new Set(lignes.map(v => v.scrutin.id));
            trouves.slice(0, 4).forEach(t => {
                if (ids.has(t.scrutin.id)) return;
                if (!d.periodeDebut || t.scrutin.jour >= d.periodeDebut) {
                    c.appendChild(p('Sur « ' + t.scrutin.titre + ' » (' + A.dateCourte(t.scrutin.jour) + '), ' + d.nom + ' n’a pas de vote enregistré.', 'demande-petit'));
                }
            });
        } else if (trouves.length) {
            c.appendChild(p('Sur « ' + trouves[0].scrutin.titre + ' » (' + A.dateCourte(trouves[0].scrutin.jour) + '), ' + d.nom + ' n’a pas de vote enregistré.'));
            if (d.votesDetail.length) {
                c.appendChild(el('h3', 'demande-sous-titre', 'Ses derniers votes'));
                d.votesDetail.slice(0, 5).forEach(v => c.appendChild(ligneVoteDepute(v, d)));
            }
        } else if (surLigne) {
            if (d.groupe === 'NI') {
                c.appendChild(p(d.nom + ' est non-inscrit·e à l’Assemblée : il n’a pas de ligne de groupe, sa loyauté n’est donc pas calculée.'));
            } else {
                const ok = d.votesDetail.filter(v => v.avecGroupe === true).length;
                const tot = d.votesDetail.filter(v => v.avecGroupe !== null).length;
                c.appendChild(grandNombre(d.loyaute === null ? '—' : d.loyaute + ' %', ' de votes comme la majorité de son groupe'));
                if (tot) c.appendChild(p(d.nom + ' (' + d.groupe + ') a voté comme la majorité de son groupe dans ' + ok + ' de ses ' + tot + ' vote' + (tot > 1 ? 's' : '') + ' exprimés. Les votes où le groupe était partagé ne sont pas comptés.', 'demande-petit'));
                else c.appendChild(p('Aucun vote exploitable pour calculer sa loyauté pour le moment.', 'demande-petit'));
            }
        } else {
            c.appendChild(p('Voici son bilan sur la ' + modele.legislature.nom + ' et ses derniers votes. Précise un scrutin (titre ou numéro de texte) pour connaître son vote exact.', 'demande-petit'));
            d.votesDetail.slice(0, 5).forEach(v => c.appendChild(ligneVoteDepute(v, d)));
            if (!d.votesDetail.length) c.appendChild(p('Aucun vote enregistré pour l’instant.'));
        }
        return finDepute(c, d, [lien('/assemblee/#depute-' + d.slug, 'Sa fiche complète'), lien('/studio/?depute=' + d.slug, 'Créer son affiche')]);
    }

    function intentionDepute(q, qn) {
        const deputes = A.deputesDeLaQuestion(modele, q);
        if (!deputes.length) return false;
        const d = deputes[0];
        const c = carteDepute('Qui est ' + d.nom + ' ?', d);
        if (d.bio) c.appendChild(p(d.bio));
        if (!d.actif) c.appendChild(p('N’est plus en poste' + (d.periodeFin ? ' (dernier vote le ' + A.dateFr(d.periodeFin) + ')' : '') + '.', 'demande-petit'));
        else if (d.depuis) c.appendChild(p('En poste depuis le ' + A.dateFr(d.depuis) + '.', 'demande-petit'));
        c.appendChild(blocChiffresDepute(d));
        if (d.textes.length) {
            c.appendChild(p('Texte déposé : ' + d.textes.map(t => (t.numero ? t.numero + ' — ' : '') + t.titre + ' (' + t.statutLibelle.toLowerCase() + ')').join(' ; ') + '.'));
        }
        if (d.votesDetail.length) {
            c.appendChild(el('h3', 'demande-sous-titre', 'Ses derniers votes'));
            d.votesDetail.slice(0, 3).forEach(v => c.appendChild(ligneVoteDepute(v, d)));
        }
        return finDepute(c, d, [lien('/assemblee/#depute-' + d.slug, 'Sa fiche complète'), lien('/studio/?depute=' + d.slug, 'Créer son affiche')]);
    }

    function intentionClassement(q, qn) {
        const mq = motsDe(q);
        const trouvesQ = A.scrutinsDeLaQuestion(modele, q);
        const scrutinPrecis = trouvesQ.length && (trouvesQ[0].score >= 2 || /\b\d{4}\s*[-–]\s*\d{1,3}\b/.test(q));

        // Scrutins adoptés / rejetés : « Combien de scrutins ont été adoptés ? », « taux d’adoption »
        if (/\b(combien|taux|pourcentage|part|nombre)\b/.test(mq) && /\b(scrutins?|votes?)\b/.test(mq) && /\b(adopt\w*|rejet\w*)\b/.test(mq) && !/\b(qui|quel|quelle|quels|quelles|depute\w*|groupe\w*|texte\w*)\b/.test(mq)) {
            const adoptes = modele.scrutins.filter(s => s.resultat.adopte).length;
            const rejetes = modele.scrutins.length - adoptes;
            return carteClassement({
                titre: 'Les scrutins adoptés et rejetés',
                lignes: [grandNombre(A.pourcent(adoptes, modele.scrutins.length) + ' %', ' d’adoption'), p(adoptes + ' scrutins adoptés et ' + rejetes + ' rejetés sur les ' + modele.stats.nbScrutins + ' scrutins de la ' + modele.legislature.nom + ' depuis le ' + A.dateFr(modele.legislature.debut) + '.', 'demande-petit')],
                liens: liensVotesAssemblee()
            });
        }

        // Textes en chiffres : « Combien de textes ont été adoptés ? »
        if (/\bcombien\b/.test(mq) && /\b(textes?|propositions?|lois?|ppl|pplc)\b/.test(mq) && !/\b(sec|fse)\b/.test(mq) && !sigleCiteDans(q, qn) && !A.deputesDeLaQuestion(modele, q).length && !scrutinPrecis && !/\bvot\w*\b/.test(mq)) {
            const t = modele.textes;
            const adoptes = t.filter(x => /^adopted/.test(x.statut || '')).length;
            const rejetes = t.filter(x => x.statut === 'rejected_vote').length;
            const ajournes = t.filter(x => x.statut === 'adjourned').length;
            const enCours = t.filter(x => x.statut === 'published').length;
            const demande = /\badopt\w*/.test(mq) ? [adoptes, 'texte adopté', 'textes adoptés'] : /\brejet\w*/.test(mq) ? [rejetes, 'texte rejeté', 'textes rejetés'] : /\bajourn\w*/.test(mq) ? [ajournes, 'texte ajourné', 'textes ajournés'] : /\ben cours\b/.test(mq) ? [enCours, 'texte en cours', 'textes en cours'] : [t.length, 'texte déposé', 'textes déposés'];
            return carteClassement({
                titre: 'Les textes en chiffres',
                lignes: [grandNombre(demande[0], ' ' + (demande[0] > 1 ? demande[2] : demande[1])), p('Sur ' + t.length + ' textes enregistrés dans la ' + modele.legislature.nom + ' : ' + adoptes + ' adoptés, ' + rejetes + ' rejetés, ' + ajournes + (ajournes > 1 ? ' ajournés' : ' ajourné') + ' et ' + enCours + ' en cours d’examen.', 'demande-petit')],
                liens: [lien('/assemblee/#groupes', 'Tous les textes'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }

        // Taille des groupes : « Quel groupe a le plus de sièges ? »
        if (/\bgroupes?\b/.test(mq) && /\b(plus grand|plus gros|plus petit|plus nombreux|plus de sieges|moins de sieges)\b/.test(mq)) {
            const ordre = modele.groupes.filter(g => g.sigle !== 'NI').slice().sort((a, b) => (b.sieges - a.sieges) || a.sigle.localeCompare(b.sigle));
            return carteClassement({
                titre: 'Les groupes du plus grand au plus petit',
                lignes: ordre.map((g, i) => ligneRang(i + 1, g.sigle + ' — ' + g.nom, g.president ? 'Président·e : ' + g.president : 'Sans président·e', g.sieges + ' sièges')),
                apres: 'Les ' + modele.stats.nbNonInscrits + ' députés non-inscrits ne forment pas un groupe parlementaire.',
                liens: [lien('/assemblee/#groupes', 'Voir les groupes'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }

        // Proche d’un député : « Qui est le plus proche de Farès ? », « Qui a voté comme Farès sur le texte 2026-45 ? »
        const deputesQ = A.deputesDeLaQuestion(modele, q);
        if (deputesQ.length === 1 && !/\b(sec|fse)\b/.test(mq) && !/\b(comme (son|le|leur) groupe|avec son groupe|comme (sa|la|leur) majorite)\b/.test(mq) && /\b(proche?s?|comme|semblables?|ressembl\w*|suit|suivent|aligne\w*|accord|pareil)\b/.test(mq)) {
            const x = deputesQ[0];
            if (trouvesQ.length && /\bvot\w*\b/.test(mq)) {
                const s = trouvesQ[0].scrutin;
                const vx = x.votesDetail.find(v => v.scrutin.id === s.id);
                if (vx) {
                    const meme = s.bulletins.filter(b => b.vote === vx.vote && A.cleNom(b.nom) !== A.cleNom(x.nom));
                    const c = carte('Qui a voté comme ' + x.nom + ' sur ce scrutin ?');
                    c.appendChild(ligneContexteScrutin(s));
                    c.appendChild(grandNombre(meme.length, (meme.length > 1 ? ' députés ont voté ' : ' député a voté ') + A.LIBELLE_VOTE[vx.vote].toLowerCase() + ' comme ' + x.nom));
                    if (meme.length) c.appendChild(blocRepartition(meme));
                    c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/assemblee/#depute-' + x.slug, 'Sa fiche complète')]));
                    return true;
                }
            }
            const votesX = new Map(x.votesDetail.map(v => [v.scrutin.id, v.vote]));
            const minCommuns = Math.min(5, Math.max(1, x.votesDetail.length));
            const classes = modele.deputes.filter(d => d.actif && d.slug !== x.slug).map(d => {
                let communs = 0, memes = 0;
                d.votesDetail.forEach(v => { if (votesX.has(v.scrutin.id)) { communs++; if (votesX.get(v.scrutin.id) === v.vote) memes++; } });
                return { d, communs, memes, taux: communs ? Math.round((memes / communs) * 100) : -1 };
            }).filter(r => r.communs >= minCommuns && r.communs > 0).sort((a, b) => (b.taux - a.taux) || (b.communs - a.communs) || a.d.nom.localeCompare(b.d.nom, 'fr'));
            return carteClassement({
                titre: 'Les députés les plus proches de ' + x.nom,
                avant: 'Part des votes communs où le député a voté comme ' + x.nom + ', sur la ' + modele.legislature.nom + '. Seuls les députés en poste avec au moins ' + minCommuns + ' vote' + (minCommuns > 1 ? 's' : '') + ' commun' + (minCommuns > 1 ? 's' : '') + ' sont classés.',
                lignes: [!classes.length ? p('Pas assez de votes communs pour établir un classement pour le moment.') : null].concat(classes.slice(0, 8).map((r, i) => ligneRang(i + 1, r.d.nom, r.d.groupeNom + ' · ' + r.memes + ' votes identiques sur ' + r.communs, r.taux + ' %', { slug: r.d.slug }))),
                liens: [lien('/assemblee/#depute-' + x.slug, 'La fiche de ' + x.nom), lien('/assemblee/#classements', 'Tous les classements')]
            });
        }

        // Députés qui votent le plus contre leur groupe
        if (/\b(contre (son|leur) groupe|hors ligne|rebelle\w*|dissident\w*|contre la ligne)\b/.test(mq) && !deputesQ.length && /\b(plus|moins|souvent|classement|qui|quels|quelles|combien|deputes?)\b/.test(mq)) {
            const liste = deputesClassables().filter(d => d.groupe !== 'NI').map(d => ({ d, hors: d.votesDetail.filter(v => v.avecGroupe === false).length })).sort((a, b) => (b.hors - a.hors) || (b.d.exprimes - a.d.exprimes) || a.d.nom.localeCompare(b.d.nom, 'fr'));
            const avec = liste.filter(x => x.hors > 0);
            return carteClassement({
                titre: 'Les députés qui votent le plus contre leur groupe',
                avant: 'Nombre de votes où le député a voté contre la majorité de son groupe, sur la ' + modele.legislature.nom + '. Les votes où le groupe était partagé ne comptent pas. Les non-inscrits ne sont pas classés.',
                lignes: [!avec.length ? p('Aucun député n’a voté contre son groupe pour le moment.') : null].concat(avec.slice(0, 8).map((x, i) => ligneRang(i + 1, x.d.nom, x.d.groupeNom + ' · ' + x.d.exprimes + ' votes exprimés · ' + (x.d.loyaute === null ? '—' : x.d.loyaute + ' % de loyauté'), x.hors + (x.hors > 1 ? ' votes' : ' vote'), { slug: x.d.slug }))),
                liens: [lien('/assemblee/#classements', 'Tous les classements'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }

        // « Qui s’abstient le plus ? », « Qui vote le plus contre ? », « Qui manque le plus de votes ? »
        if (!scrutinPrecis && !/\b(sec|fse)\b/.test(mq) && !/\bcontre (son|leur) groupe\b/.test(mq)) {
            const plus = /\bplus\b/.test(mq), moins = /\bmoins\b/.test(mq);
            let pos = null;
            if (plus || moins) {
                if (/\b(absti(ent|ennent)|absten\w*)\b/.test(mq)) pos = { champ: 'abstention', titre: 's’abstiennent', un: 'abstention' };
                else if (/\b(absences?|absent\w*|manqu\w*|rat\w*)\b/.test(mq)) pos = { champ: 'nonVotes', titre: 'manquent', un: 'vote manqué' };
                else if (/\bcontre\b/.test(mq) && /\bvot\w*\b/.test(mq)) pos = { champ: 'contre', titre: 'votent contre', un: 'vote contre' };
                else if (/\bpour\b/.test(mq) && /\bvot\w*\b/.test(mq)) pos = { champ: 'pour', titre: 'votent pour', un: 'vote pour' };
            }
            if (pos) {
                const valeur = d => pos.champ === 'nonVotes' ? (d.scrutinsPeriode ? A.pourcent(d.nonVotes, d.scrutinsPeriode) : -1) : A.pourcent(d[pos.champ], d.exprimes);
                const tri = deputesClassables().filter(d => valeur(d) >= 0).sort((a, b) => (valeur(b) - valeur(a)) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
                const liste = moins ? tri.slice().reverse() : tri;
                return carteClassement({
                    titre: pos.champ === 'nonVotes' ? 'Ceux qui manquent ' + (moins ? 'le moins' : 'le plus') + ' de votes' : 'Ceux qui ' + pos.titre + ' ' + (moins ? 'le moins' : 'le plus'),
                    avant: 'Classement des députés en poste avec au moins ' + modele.classements.minVotes + ' votes exprimés, sur la ' + modele.legislature.nom + '. Part des ' + (pos.champ === 'nonVotes' ? 'scrutins de la période sans vote' : 'votes exprimés') + '.',
                    lignes: liste.slice(0, 8).map((d, i) => {
                        const sub = pos.champ === 'nonVotes'
                            ? d.groupeNom + ' · ' + d.nonVotes + ' vote' + (d.nonVotes > 1 ? 's' : '') + ' manqué' + (d.nonVotes > 1 ? 's' : '') + ' sur ' + d.scrutinsPeriode + ' scrutins'
                            : d.groupeNom + ' · ' + d[pos.champ] + ' ' + pos.un + (d[pos.champ] > 1 ? 's' : '') + ' sur ' + d.exprimes + ' votes exprimés';
                        return ligneRang(i + 1, d.nom, sub, valeur(d) + ' %', { slug: d.slug });
                    }),
                    liens: [lien('/assemblee/#classements', 'Tous les classements'), lien('/assemblee/', 'L’Assemblée en chiffres')]
                });
            }
        }

        // Participation des groupes : « Quel groupe participe le plus ? », « Quelle est la participation du groupe SEC ? »
        if (/\bgroupes?\b/.test(mq) && /\b(participe\w*|participation|assidu\w*|presence)\b/.test(mq)) {
            const liste = modele.groupes.filter(g => g.sigle !== 'NI' && g.participation !== null).slice().sort((a, b) => (b.participation - a.participation) || (b.sieges - a.sieges) || a.sigle.localeCompare(b.sigle));
            const sigleG = sigleCiteDans(q, qn);
            const gQ = sigleG ? modele.groupeParSigle.get(sigleG) : null;
            if (gQ) {
                const rang = liste.findIndex(g => g.sigle === gQ.sigle) + 1;
                return carteClassement({
                    titre: 'La participation du groupe ' + gQ.sigle,
                    lignes: [grandNombre(gQ.participation === null ? '—' : gQ.participation + ' %', ' de participation'), p(gQ.sigle + ' — ' + gQ.nom + ' : ' + gQ.sieges + ' sièges, cohésion ' + (gQ.cohesion === null ? '—' : gQ.cohesion + ' %') + (rang ? ', ' + rang + (rang === 1 ? 'er' : 'e') + ' groupe sur ' + liste.length + ' pour la participation' : '') + '. Part moyenne des sièges du groupe qui votent (pour, contre ou abstention), sur les ' + modele.stats.nbScrutins + ' scrutins de la ' + modele.legislature.nom + '.', 'demande-petit')],
                    liens: [lien('/assemblee/#groupes', 'Voir les groupes'), lien('/assemblee/#classements', 'Tous les classements')]
                });
            }
            const moins = /\bmoins\b/.test(mq), plus = /\bplus\b/.test(mq);
            const final = moins ? liste.slice().reverse() : liste;
            return carteClassement({
                titre: moins ? 'Les groupes qui participent le moins' : plus ? 'Les groupes qui participent le plus' : 'La participation des groupes',
                avant: 'Participation : part moyenne des sièges du groupe qui votent (pour, contre ou abstention), sur les ' + modele.stats.nbScrutins + ' scrutins de la ' + modele.legislature.nom + '.',
                lignes: final.map((g, i) => ligneRang(i + 1, g.sigle + ' — ' + g.nom, g.sieges + ' sièges · cohésion ' + (g.cohesion === null ? '—' : g.cohesion + ' %'), g.participation + ' %')),
                liens: [lien('/assemblee/#groupes', 'Voir les groupes'), lien('/assemblee/#classements', 'Tous les classements')]
            });
        }

        // Nombre de scrutins
        const combienScrutins = /\bcombien\b/.test(mq) && !deputesQ.length && !/\b(comme (son|le|leur) groupe|avec son groupe)\b/.test(mq) && (/\bscrutins?\b/.test(mq) || (/\bvotes?\b/.test(mq) && !/\b(texte|textes|ppl|pplc|amendement|pour|contre|abstention)\b/.test(mq)));
        if (combienScrutins) {
            return carteClassement({
                titre: 'Combien de scrutins à l’Assemblée ?',
                lignes: [grandNombre(modele.stats.nbScrutins, ' scrutins depuis le ' + A.dateFr(modele.legislature.debut)), p('Dernier scrutin enregistré : ' + A.dateFr(modele.stats.derniereDate) + ', sur les données publiques de L’Hémicycle.', 'demande-petit')],
                liens: [lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/votes/', 'Tous les votes')]
            });
        }
        // Participation moyenne de l'Assemblée
        if (/\b(moyenne|moyen)\b/.test(qn) && /\b(participation|particip\w*|assiduit\w*)\b/.test(qn)) {
            const exprTotal = modele.scrutins.reduce((n, s) => n + s.votants, 0);
            const siegesTotal = modele.scrutins.reduce((n, s) => n + s.sieges, 0);
            return carteClassement({
                titre: 'La participation moyenne à l’Assemblée',
                lignes: [grandNombre(modele.stats.participationMoyenne === null ? '—' : modele.stats.participationMoyenne + ' %', ' de participation moyenne'), p('Votes exprimés (pour, contre ou abstention) rapportés aux sièges, sur les ' + modele.stats.nbScrutins + ' scrutins de la ' + modele.legislature.nom + ' : ' + exprTotal + ' votes pour ' + siegesTotal + ' sièges.', 'demande-petit')],
                liens: [lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/assemblee/#classements', 'Classement des députés')]
            });
        }
        // Assiduité / participation (classement individuel), les plus ou les moins assidus
        const motAssidu = /\b(assidu\w*|assiduite|presence|participation|particip\w*|serieux|serieuse?s?)\b/.test(mq);
        const votePlus = /\bplus\b.*\b(vote|votent|participe\w*)\b/.test(mq) || /\b(vote(nt)?|participe(nt)?) le plus\b/.test(mq) || /\b(moins vote|vote le moins|moins participe)\b/.test(mq);
        const deputeSeul = deputesQ.length > 0 && !/\b(plus|moins|classement|tous|toutes|quels|quelles)\b/.test(mq);
        if (!deputeSeul && (motAssidu || (!scrutinPrecis && votePlus))) {
            const inverse = /\b(moins|pires?|faibles?|derniers?|dernieres?)\b/.test(mq);
            const source = modele.classements.presence;
            const liste = inverse ? source.slice(-Math.min(8, source.length)).reverse() : source.slice(0, 8);
            return carteClassement({
                titre: inverse ? 'Les députés les moins assidus' : 'Les députés les plus assidus',
                avant: 'Participation : part des scrutins de la ' + modele.legislature.nom + ' où le député a voté (pour, contre ou abstention). Seuls les députés en poste avec au moins ' + modele.classements.minVotes + ' votes exprimés sont classés.',
                lignes: liste.map((d, i) => ligneRang(i + 1, d.nom, d.groupe + ' · ' + d.exprimes + ' votes sur ' + d.scrutinsPeriode + ' scrutins', d.participation + ' %', { slug: d.slug })),
                liens: [lien('/assemblee/#classements', 'Tous les classements'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }

        // Députés qui déposent le plus de textes
        if (/\b(textes?|propositions?|lois?)\b/.test(mq) && /\b(plus|moins)\b/.test(mq) && /\b(depute\w*|depose\w*|propose\w*|redige\w*|ecrit\w*|auteur\w*)\b/.test(mq)) {
            const avec = modele.deputes.filter(d => d.actif && d.textes.length > 0).slice().sort((a, b) => (b.textes.length - a.textes.length) || a.nom.localeCompare(b.nom, 'fr'));
            return carteClassement({
                titre: 'Les députés qui déposent le plus de textes',
                avant: 'Nombre de textes déposés à l’Assemblée, sur les ' + modele.textes.length + ' textes enregistrés dans la ' + modele.legislature.nom + '.',
                lignes: [!avec.length ? p('Aucun député n’a de texte déposé enregistré pour le moment.') : null].concat(avec.slice(0, 8).map((d, i) => ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.textes.map(t => t.numero || t.titre).slice(0, 3).join(', '), d.textes.length + (d.textes.length > 1 ? ' textes' : ' texte'), { slug: d.slug }))),
                liens: [lien('/assemblee/#groupes', 'Tous les textes'), lien('/assemblee/#classements', 'Tous les classements')]
            });
        }
        // Loyauté au groupe
        if (/\b(loya\w*|fidele\w*|fidelite)\b/.test(qn) && !/\bsec\b/.test(qn)) {
            return carteClassement({
                titre: 'Les députés les plus fidèles à leur groupe',
                avant: 'Loyauté : part des votes où le député vote comme la majorité de son groupe, sur les ' + modele.stats.nbScrutins + ' scrutins de la législature. Les non-inscrits ne sont pas classés.',
                lignes: modele.classements.loyaute.slice(0, 8).map((d, i) => ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.exprimes + ' votes', d.loyaute + ' %', { slug: d.slug })),
                liens: [lien('/assemblee/#classements', 'Tous les classements')]
            });
        }
        // Cohésion des groupes
        if (/\b(uni|unie|unis|unies|unite|cohesion|coherent\w*|soude\w*|solidaires?|disciplines?)\b/.test(qn)) {
            return carteClassement({
                titre: 'Les groupes les plus unis',
                avant: 'Cohésion : part moyenne des membres d’un groupe qui votent comme la majorité de leur groupe, sur les ' + modele.stats.nbScrutins + ' scrutins de la législature. Les non-inscrits ne sont pas classés.',
                lignes: modele.classements.cohesion.map((g, i) => ligneRang(i + 1, g.sigle + ' — ' + g.nom, g.sieges + ' sièges · participation ' + (g.participation === null ? '—' : g.participation + ' %'), g.cohesion + ' %')),
                liens: [lien('/assemblee/#groupes', 'Voir les groupes'), lien('/assemblee/#classements', 'Tous les classements')]
            });
        }
        // Accord avec le SEC
        // « Quels députés ont voté contre le groupe SEC ? » : les moins alignés sur la majorité du SEC.
        if (/\bcontre (le |la )?(groupe )?sec\b/.test(mq) && !deputesQ.length && !scrutinPrecis) {
            const liste = modele.classements.accordSec.slice().reverse();
            return carteClassement({
                titre: 'Les députés qui votent le plus contre le SEC',
                avant: 'Part des votes où le député a voté contre la majorité du groupe SEC, sur les ' + modele.stats.nbScrutins + ' scrutins de la ' + modele.legislature.nom + '. Députés hors SEC avec au moins ' + modele.classements.minVotes + ' votes exprimés.',
                lignes: [!liste.length ? p('Aucun vote du groupe SEC à comparer pour le moment.') : null].concat(liste.slice(0, 8).map((d, i) => ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.exprimes + ' votes', (100 - d.accordSec) + ' %', { slug: d.slug }))),
                liens: [lien('/assemblee/#classements', 'Tous les classements'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }
        if (/\b(proches?|accord|accords|aligne\w*|fidele\w*)\b/.test(qn) && /\bsec\b/.test(qn)) {
            return carteClassement({
                titre: 'Les députés les plus proches du SEC',
                avant: 'Accord avec le SEC : part des votes où le député vote comme la majorité du groupe SEC. Les députés du SEC ne sont pas comptés.',
                lignes: modele.classements.accordSec.slice(0, 8).map((d, i) => ligneRang(i + 1, d.nom, d.groupeNom + ' · ' + d.exprimes + ' votes', d.accordSec + ' %', { slug: d.slug })),
                liens: [lien('/assemblee/#classements', 'Tous les classements')]
            });
        }
        // Scrutins les plus serrés
        if (/\b(serres?|serrees?|ecarts?|tendus?|marge)\b/.test(qn)) {
            return carteClassement({
                titre: 'Les scrutins les plus serrés',
                avant: 'Écart entre les voix pour et les voix contre, sur les ' + modele.stats.nbScrutins + ' scrutins de la législature.',
                lignes: modele.classements.scrutinsSerres.slice(0, 6).map((s, i) => ligneRang(i + 1, s.titre, A.dateCourte(s.jour) + ' · Pour ' + s.resultat.pour + ' · Contre ' + s.resultat.contre + ' · Abst. ' + s.resultat.abstentions, (s.resultat.adopte ? 'Adopté' : 'Rejeté') + ' · marge ' + Math.abs(s.resultat.pour - s.resultat.contre), { lien: '/votes/#seance-' + s.jour })),
                liens: [lien('/assemblee/#classements', 'Tous les classements'), lien('/votes/', 'Tous les votes')]
            });
        }
        // Derniers scrutins
        if (/\b(derniers?|dernieres?|recents?|recentes?)\b/.test(qn) && /\b(votes?|scrutins?)\b/.test(qn)) {
            return carteClassement({
                titre: 'Les derniers scrutins',
                lignes: modele.scrutins.slice(0, 6).map(s => ligneScrutin(s, true)),
                liens: liensVotesAssemblee()
            });
        }
        return false;
    }

    // Scrutins d’un mois : « Quels votes en décembre 2026 ? », « Combien de scrutins en décembre ? »
    function intentionScrutinsMois(q, qn) {
        const mq = motsDe(q);
        const mois = mq.split(' ').find(t => MOIS[t]);
        if (!mois) return false;
        if (!/\b(scrutins?|votes?|vot\w*)\b/.test(mq)) return false;
        if (/\b(quel depute|quels deputes|prochain\w*|a venir|aura lieu|prochaine)\b/.test(mq)) return false;
        if (/\d{4}\s*[-–]\s*\d{1,3}/.test(q)) return false; // numéro précis d’un scrutin ou d’un texte
        // On retire l’année de la question : « 2026 » seul ne doit pas désigner un scrutin précis.
        const trouves = A.scrutinsDeLaQuestion(modele, mq.replace(/\b20\d{2}\b/g, ' '));
        if (trouves.length && trouves[0].score >= 2) return false;
        const anneeQ = (mq.match(/\b(20\d{2})\b/) || [])[1];
        const refDate = modele.stats.derniereDate ? String(modele.stats.derniereDate).slice(0, 10) : A.aujourdHuiIso();
        const annee = anneeQ || refDate.slice(0, 4);
        const prefixe = annee + '-' + (MOIS[mois] < 10 ? '0' : '') + MOIS[mois];
        const liste = modele.scrutins.filter(s => String(s.jour || '').startsWith(prefixe));
        const nomMois = MOIS_AFFICHE[mois];
        return carteClassement({
            titre: /\bcombien\b/.test(mq) ? 'Combien de scrutins en ' + nomMois + ' ' + annee + ' ?' : 'Les scrutins de ' + nomMois + ' ' + annee,
            lignes: liste.length
                ? [grandNombre(liste.length, liste.length > 1 ? ' scrutins en ' + nomMois + ' ' + annee : ' scrutin en ' + nomMois + ' ' + annee)].concat(liste.slice(0, 10).map(s => ligneScrutin(s)))
                : [p('Aucun scrutin enregistré en ' + nomMois + ' ' + annee + ' sur la ' + modele.legislature.nom + '.' + (modele.legislature.debut ? ' Les scrutins de la législature enregistrés ici commencent le ' + A.dateFr(modele.legislature.debut) + '.' : ''))],
            apres: liste.length > 10 ? 'Seuls les 10 premiers sont affichés.' : null,
            liens: liensVotesAssemblee()
        });
    }

    // Absents : « Qui a manqué le vote sur le texte 2026-46 ? », « Qui n’a pas voté le texte 2026-46 ? »
    function intentionAbsents(q, qn) {
        const mq = motsDe(q);
        if (!/\b(absents?|absente?s?|absences?|manque\w*|manquent|pas pris part|n a pas vote|n ont pas vote|ne se sont pas deplaces?)\b/.test(mq)) return false;
        if (/\b(plus|moins|souvent)\b/.test(mq)) return false;
        if (/\b(pour|contre|abstention|abstenu\w*)\b/.test(mq) && !/\b(absents?|absences?|manque\w*|pas pris part)\b/.test(mq)) return false;
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        if (!trouves.length) {
            carteScrutinInconnu('Quel scrutin ?', 'Qui a manqué le vote sur le texte 2026-46 ?');
            return true;
        }
        const s = trouves[0].scrutin;
        const c = carte('Qui a manqué le vote ?');
        c.appendChild(ligneContexteScrutin(s));
        const absents = modele.deputes.filter(d => d.actif && !s.parCle.has(A.cleNom(d.nom)));
        c.appendChild(grandNombre(absents.length, (absents.length > 1 ? ' députés sans bulletin' : ' député sans bulletin') + ' sur ' + modele.stats.nbDeputes + ' en poste'));
        if (absents.length) {
            c.appendChild(blocRepartition(absents.map(d => ({ nom: d.nom, sigle: d.groupe }))));
            c.appendChild(p('Ces députés n’ont pas de vote enregistré sur ce scrutin (absents, excusés ou bulletin non publié).', 'demande-petit'));
        } else {
            c.appendChild(p('Tous les députés en poste ont un bulletin sur ce scrutin.'));
        }
        c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/assemblee/', 'Fiches des députés')]));
        return true;
    }

    // Comparer deux députés : « Farès et Kagami ont-ils voté pareil ? »
    function intentionComparer(q, qn) {
        const deputes = A.deputesDeLaQuestion(modele, q);
        if (deputes.length < 2) return false;
        const a = deputes[0], b = deputes[1];
        const c = carte(a.nom + ' et ' + b.nom);
        c.appendChild(blocDepute(a));
        c.appendChild(blocDepute(b));
        const va = new Map(a.votesDetail.map(v => [v.scrutin.id, v.vote]));
        let communs = b.votesDetail.filter(v => va.has(v.scrutin.id));
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        if (trouves.length) {
            const ids = new Set(trouves.map(t => t.scrutin.id));
            const restreints = communs.filter(v => ids.has(v.scrutin.id));
            if (restreints.length) communs = restreints;
        }
        if (!communs.length) {
            c.appendChild(p(a.nom + ' et ' + b.nom + ' n’ont pas de vote commun enregistré' + (trouves.length ? ' sur ce scrutin.' : '.')));
        } else {
            const identiques = communs.filter(v => va.get(v.scrutin.id) === v.vote);
            const taux = Math.round((identiques.length / communs.length) * 100);
            c.appendChild(grandNombre(taux + ' %', ' de votes identiques'));
            c.appendChild(p(a.nom + ' et ' + b.nom + ' ont voté pareil sur ' + identiques.length + ' de leurs ' + communs.length + ' vote' + (communs.length > 1 ? 's' : '') + ' commun' + (communs.length > 1 ? 's' : '') + ' sur la ' + modele.legislature.nom + '.', 'demande-petit'));
            const differents = communs.filter(v => va.get(v.scrutin.id) !== v.vote);
            if (differents.length) {
                c.appendChild(el('h3', 'demande-sous-titre', 'Là où ils ont voté différemment'));
                differents.slice(0, 4).forEach(v => {
                    const ligne = el('div', 'demande-vote-ligne');
                    const tete = el('div', 'demande-vote-tete');
                    tete.appendChild(el('span', 'demande-vote-date', A.dateCourte(v.scrutin.jour)));
                    tete.appendChild(lien('/votes/#seance-' + v.scrutin.jour, v.scrutin.titre, 'demande-vote-titre'));
                    ligne.appendChild(tete);
                    const sous = el('div', 'demande-vote-sous');
                    sous.appendChild(el('span', 'demande-vote vote-' + va.get(v.scrutin.id), a.nom + ' : ' + A.LIBELLE_VOTE[va.get(v.scrutin.id)]));
                    sous.appendChild(el('span', 'demande-vote vote-' + v.vote, b.nom + ' : ' + A.LIBELLE_VOTE[v.vote]));
                    ligne.appendChild(sous);
                    c.appendChild(ligne);
                });
                if (differents.length > 4) c.appendChild(p('Seuls les 4 premiers votes différents sont affichés (' + differents.length + ' au total).', 'demande-petit'));
            } else {
                c.appendChild(p('Ils ont toujours voté pareil sur leurs votes communs.', 'demande-petit'));
            }
        }
        c.appendChild(blocLiens([lien('/assemblee/#depute-' + a.slug, 'La fiche de ' + a.nom), lien('/assemblee/#depute-' + b.slug, 'La fiche de ' + b.nom)]));
        return true;
    }

    // Comptes d’un député : « Combien de fois Farès a-t-il voté contre ? », « Combien de votes a-t-il manqués ? »
    function intentionComptesDepute(q, qn) {
        const deputes = A.deputesDeLaQuestion(modele, q);
        if (!deputes.length) return false;
        const mq = motsDe(q);
        if (!/\bcombien\b/.test(mq)) return false;
        if (!/\b(vot\w*|fois|exprim\w*|pour|contre|abstention\w*|abstenu\w*|absent\w*|manqu\w*|rat\w*|participe\w*|participation)\b/.test(mq)) return false;
        if (/\b(comme son groupe|comme le groupe|contre son groupe|contre le groupe|contre l avis|hors ligne|rebelle\w*|dissident\w*|contre la ligne|loya\w*|fidele\w*|textes?|propositions?)\b/.test(mq)) return false;
        const d = deputes[0];
        let pos = null;
        if (/\b(abstention\w*|abstenu\w*)\b/.test(mq)) pos = 'abstention';
        else if (/\b(absent\w*|manqu\w*|rat\w*)\b/.test(mq)) pos = 'absent';
        else if (/\bcontre\b/.test(mq)) pos = 'contre';
        else if (/\bpour\b/.test(mq)) pos = 'pour';
        const noms = { pour: 'votes pour', contre: 'votes contre', abstention: 'abstentions', absent: 'votes manqués' };
        const vals = { pour: d.pour, contre: d.contre, abstention: d.abstention, absent: d.nonVotes };
        const c = carteDepute(pos ? 'Les ' + noms[pos] + ' de ' + d.nom : 'Les votes de ' + d.nom + ' en chiffres', d);
        const depuis = d.periodeDebut ? ' depuis le ' + A.dateFr(d.periodeDebut) : '';
        if (pos === 'absent') {
            c.appendChild(grandNombre(d.nonVotes, d.nonVotes === 0 ? ' vote manqué' : d.nonVotes > 1 ? ' scrutins sans vote' : ' scrutin sans vote'));
            c.appendChild(p(d.nom + ' n’a pas voté sur ' + d.nonVotes + ' des ' + d.scrutinsPeriode + ' scrutins de sa période' + depuis + ' (' + (d.participation === null ? '—' : d.participation + ' %') + ' de participation).', 'demande-petit'));
        } else if (pos) {
            c.appendChild(grandNombre(vals[pos], pos === 'abstention' ? (vals[pos] > 1 ? ' abstentions' : ' abstention') : (' ' + noms[pos])));
            const part = d.exprimes ? Math.round((vals[pos] / d.exprimes) * 100) : 0;
            const verbe = pos === 'pour' ? 'voté pour' : pos === 'contre' ? 'voté contre' : 'choisi l’abstention';
            c.appendChild(p(d.nom + ' a ' + verbe + ' ' + vals[pos] + ' fois sur ' + d.exprimes + ' vote' + (d.exprimes > 1 ? 's' : '') + ' exprimé' + (d.exprimes > 1 ? 's' : '') + ' (' + part + ' %), sur ' + d.scrutinsPeriode + ' scrutins' + depuis + '.', 'demande-petit'));
        } else {
            c.appendChild(grandNombre(d.exprimes, ' votes exprimés sur ' + d.scrutinsPeriode + ' scrutins'));
            c.appendChild(p(d.nom + ' a voté ' + d.pour + ' fois pour, ' + d.contre + ' fois contre et ' + d.abstention + ' fois en s’abstenant (' + (d.participation === null ? '—' : d.participation + ' %') + ' de participation)' + depuis + '.', 'demande-petit'));
        }
        return finDepute(c, d);
    }

    // Vote d’un groupe sur un scrutin : « Comment a voté le groupe SEC sur l’impôt plancher ? », « Quel groupe a voté contre le texte 2026-46 ? »
    function intentionVoteGroupe(q, qn) {
        const mq = motsDe(q);
        if (!/\bvot\w*\b/.test(mq)) return false;
        const sigle = sigleCiteDans(q, qn);
        const nomGroupe = modele.groupes.find(g => A.normaliser(g.nom).split(/[^a-z0-9]+/).some(m => m.length >= 5 && qn.includes(m)));
        if (!/\bgroupes?\b/.test(mq) && !sigle && !nomGroupe) return false;
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        if (!trouves.length) return false;
        const s = trouves[0].scrutin;
        const g = sigle ? modele.groupeParSigle.get(sigle) : nomGroupe;
        let pos = null;
        if (/\b(abstention\w*|abstenu\w*)\b/.test(mq)) pos = 'abstention';
        else if (/\bcontre\b/.test(mq)) pos = 'contre';
        else if (/\bpour\b/.test(mq)) pos = 'pour';
        if (!g) {
            // « Quel groupe a voté contre … ? » : position de chaque groupe sur ce scrutin.
            const c = carte(pos ? 'Quels groupes ont voté ' + A.LIBELLE_VOTE[pos].toLowerCase() + ' ?' : 'Le vote des groupes sur ce scrutin');
            c.appendChild(ligneContexteScrutin(s));
            const lignes = [];
            modele.groupes.forEach(gr => {
                const compte = s.compteGroupe[gr.sigle];
                if (!compte) return;
                const total = compte.pour + compte.contre + compte.abstention;
                if (!total) return;
                lignes.push({ gr, compte, position: s.positions[gr.sigle] || null });
            });
            const retenus = pos ? lignes.filter(l => l.position === pos) : lignes;
            c.appendChild(p(retenus.length + (retenus.length > 1 ? ' groupes sur ' + lignes.length : ' groupe sur ' + lignes.length) + (pos ? ' ont voté majoritairement ' + A.LIBELLE_VOTE[pos].toLowerCase() : ' se sont exprimés') + ' sur ce scrutin.', 'demande-petit'));
            retenus.forEach(l => {
                const nom = el('span', 'demande-rang-nom');
                nom.append(badgeGroupe(l.gr.couleur, l.gr.sigle), document.createTextNode(' ' + l.gr.nom));
                c.appendChild(ligneRang('', nom, l.compte.pour + ' pour · ' + l.compte.contre + ' contre · ' + l.compte.abstention + ' abst.', l.position ? A.LIBELLE_VOTE[l.position] : 'Partagé', { num: false }));
            });
            if (!retenus.length) c.appendChild(p(pos ? 'Aucun groupe n’a voté majoritairement ' + A.LIBELLE_VOTE[pos].toLowerCase() + ' sur ce scrutin.' : 'Aucun vote de groupe enregistré sur ce scrutin.'));
            c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/assemblee/', 'L’Assemblée en chiffres')]));
            return true;
        }
        // Un groupe précis
        const compte = s.compteGroupe[g.sigle] || { pour: 0, contre: 0, abstention: 0 };
        const total = compte.pour + compte.contre + compte.abstention;
        const position = total ? (s.positions[g.sigle] || null) : null;
        const c = carte('Le vote du groupe ' + g.sigle);
        c.appendChild(ligneContexteScrutin(s));
        if (!total) {
            c.appendChild(p('Aucun député du groupe ' + g.sigle + ' n’a de vote enregistré sur ce scrutin.'));
        } else {
            c.appendChild(position
                ? grandNombre(A.LIBELLE_VOTE[position], ' — position majoritaire du groupe ' + g.sigle)
                : grandNombre('Partagé', ' — le groupe ' + g.sigle + ' n’avait pas de majorité claire'));
            if (pos) {
                const ok = position === pos;
                c.appendChild(p(ok
                    ? 'Oui : la majorité du groupe ' + g.sigle + ' a voté ' + A.LIBELLE_VOTE[pos].toLowerCase() + ' (' + compte[pos] + ' sur ' + total + ' votes exprimés).'
                    : 'Non : la majorité du groupe ' + g.sigle + ' n’a pas voté ' + A.LIBELLE_VOTE[pos].toLowerCase() + (position ? ' (elle a voté ' + A.LIBELLE_VOTE[position].toLowerCase() + ')' : ' (le groupe était partagé)') + '.', 'demande-petit'));
            }
            ['pour', 'contre', 'abstention'].forEach(pv => {
                const bloc = blocVote(pv, s.bulletins.filter(b => b.sigle === g.sigle && b.vote === pv), false);
                if (bloc) c.appendChild(bloc);
            });
        }
        c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/assemblee/#groupes', 'Voir les groupes')]));
        return true;
    }

    // Députés qui ne sont plus en poste : « Quels députés ne sont plus en poste ? », « Qui a quitté l’Assemblée ? »
    function intentionAnciens(q, qn) {
        const mq = motsDe(q);
        if (!/\b(plus en poste|quitte\w*|quittent|anciens?|anciennes?|demission\w*|remplace\w*|ne sont plus|n est plus)\b/.test(mq)) return false;
        if (!/\b(deputes?|deputee?s?|assemblee|elus?|elues?|sieges?|poste|postes|groupes?)\b/.test(mq)) return false;
        const anciens = modele.deputes.filter(d => !d.actif);
        const c = carte(anciens.length > 1 ? 'Les députés qui ne sont plus en poste' : 'Le député qui n’est plus en poste');
        if (!anciens.length) {
            c.appendChild(p('Tous les députés enregistrés dans chambre.json sont en poste. Aucun ancien député pour le moment.'));
        } else {
            anciens.forEach(d => {
                const g = modele.groupeParSigle.get(d.groupe) || { nom: d.groupe };
                const infos = ['N’est plus en poste', 'groupe ' + d.groupe + ' (' + g.nom + ')'];
                if (d.exprimes) infos.push(d.exprimes + ' vote' + (d.exprimes > 1 ? 's' : '') + ' enregistré' + (d.exprimes > 1 ? 's' : ''));
                if (d.periodeFin) infos.push('dernier vote le ' + A.dateCourte(d.periodeFin));
                c.appendChild(ligneRang('', d.nom, infos.join(' · '), null, { lien: '/assemblee/#depute-' + d.slug, num: false }));
            });
            c.appendChild(p('Ces députés ne figurent plus dans la liste des députés en poste de chambre.json. Leur fiche reste accessible dans « L’Assemblée en chiffres ».', 'demande-petit'));
        }
        c.appendChild(blocLiens([lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/votes/', 'Tous les votes')]));
        return true;
    }

    // Prochain scrutin : « Quel est le prochain scrutin ? »
    function intentionProchainScrutin(q, qn) {
        const mq = motsDe(q);
        if (!/\bprochain\w*\b/.test(mq) || !/\b(scrutins?|votes?)\b/.test(mq)) return false;
        return carteClassement({
            titre: 'Les prochains scrutins',
            lignes: [p('Les scrutins ne sont pas annoncés à l’avance sur le site : ils sont publiés après la séance, à partir des données publiques de L’Hémicycle. Voici les derniers votes enregistrés :')].concat(modele.scrutins.slice(0, 3).map(s => ligneScrutin(s))),
            liens: [lien('/votes/', 'Tous les votes'), lien('/agenda/', 'Voir l’agenda des prochaines dates')]
        });
    }

    // Retrouve les textes cités dans la question : par leur numéro (« 2026-46 », « n°46 ») ou par les mots du titre ou du résumé.
    function textesDeLaQuestion(q) {
        const mq = motsDe(q);
        const mots = motsCles(mq, MOTS_ARRET_TEXTE, true);
        const mNum = String(q).match(/(\d{4})\s*[-–]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/);
        const mCourt = !mNum && String(q).match(/\bn\s*[°o]\s*(\d{1,3})\b/i);
        const citeLong = mNum ? mNum[1] + mNum[2] : '';
        const citeCourt = mCourt ? mCourt[1] : '';
        const res = [];
        modele.textes.forEach(t => {
            let score = 0;
            const numCle = A.cleNom(t.numero || '');
            if (citeLong && numCle === citeLong) score += 5;
            else if (citeCourt && numCle.endsWith(citeCourt)) score += 5;
            const txt = A.normaliser([t.titre, t.resume].filter(Boolean).join(' '));
            mots.forEach(m => { if (txt.includes(m)) score++; });
            if (score > 0) res.push({ texte: t, score });
        });
        return res.sort((a, b) => (b.score - a.score) || String(b.texte.depose || '').localeCompare(String(a.texte.depose || '')));
    }

    // Un texte précis : auteur, résumé, dates et scrutin lié.
    function intentionTextePrecis(q, qn) {
        const mq = motsDe(q);
        const trouves = textesDeLaQuestion(q);
        if (!trouves.length) return false;
        const t = trouves[0].texte;
        const numeroCite = /\b\d{4}\s*[-–]\s*\d{1,3}\b|\bn\s*[°o]\s*\d{1,3}\b/i.test(q);
        const motTexte = /\b(textes?|propositions?|lois?|ppl|pplc)\b/.test(mq);
        const score = trouves[0].score;
        if (!(numeroCite || score >= 2 || (motTexte && score >= 1))) return false;
        const demandeAuteur = /\b(qui|auteur|propose\w*|redige\w*|ecrit|ecrite|depose\w*|porte\w*)\b/.test(mq);
        const demandeContenu = /\b(resume\w*|que dit|de quoi parle\w*|parl\w*|c est quoi|qu est ce que|explique\w*|presente\w*|contenu|objet)\b/.test(mq);
        const listeDemandee = /\b(quels|quelles|combien|liste|tous|toutes)\b/.test(mq);
        if (listeDemandee && !numeroCite && !/\bqui\b/.test(mq)) return false;
        if (!numeroCite && !demandeAuteur && !demandeContenu) return false;
        // « Le texte 2026-46 a-t-il été adopté ? », « Qui a voté le texte 2026-46 ? » : ce sont les questions de vote.
        if (!demandeAuteur && /\b(adopte\w*|rejete\w*|resultat\w*|scrutin\w*|vote|voter|votes)\b/.test(mq)) return false;
        const dAuteur = t.auteur ? modele.deputeParCle.get(A.cleNom(t.auteur)) : null;
        const c = carte(demandeAuteur && t.auteur ? 'Le texte ' + (t.numero || '') + ' a été déposé par ' + t.auteur : 'Le texte ' + (t.numero || ''));
        c.appendChild(teteTexte(t, false));
        c.appendChild(el('div', 'demande-texte-titre', t.titre));
        const dates = [t.depose ? 'déposé le ' + A.dateFr(t.depose) : '', t.vote ? 'voté le ' + A.dateFr(t.vote) : ''].filter(Boolean).join(' · ');
        if (dAuteur) {
            c.appendChild(blocDepute(dAuteur));
            if (dates) c.appendChild(p(dates.charAt(0).toUpperCase() + dates.slice(1) + '.', 'demande-petit'));
        } else if (t.auteur) {
            c.appendChild(p('Déposé par ' + t.auteur + (t.auteurGroupe ? ' (groupe ' + t.auteurGroupe + ')' : '') + (dates ? ' · ' + dates : '') + '.'));
        } else if (dates) {
            c.appendChild(p(dates.charAt(0).toUpperCase() + dates.slice(1) + '.', 'demande-petit'));
        }
        if (t.resume) {
            const max = 600;
            let extrait = t.resume.trim();
            if (extrait.length > max) {
                const coupe = extrait.slice(0, max);
                const fin = Math.max(coupe.lastIndexOf('. '), coupe.lastIndexOf('.\n'), coupe.lastIndexOf(' '));
                extrait = (fin > 300 ? coupe.slice(0, fin) : coupe).trim() + '…';
            }
            c.appendChild(el('h3', 'demande-sous-titre', 'Le résumé du texte'));
            c.appendChild(p(extrait));
        }
        const lies = modele.scrutins.filter(s => s.texte && t.numero && A.cleNom(s.texte.numero || '') === A.cleNom(t.numero)).slice(0, 3);
        if (lies.length) {
            c.appendChild(el('h3', 'demande-sous-titre', lies.length > 1 ? 'Les scrutins sur ce texte' : 'Le scrutin sur ce texte'));
            lies.forEach(s => c.appendChild(ligneContexteScrutin(s)));
        }
        const liens = [lien('/assemblee/#groupes', 'Tous les textes')];
        if (t.pdf) { const a = lien(t.pdf, 'Lire le texte (PDF)'); a.target = '_blank'; a.rel = 'noopener noreferrer'; liens.push(a); }
        if (dAuteur) liens.push(lien('/assemblee/#depute-' + dAuteur.slug, 'Sa fiche complète'));
        c.appendChild(blocLiens(liens));
        return true;
    }

    // Amendements et motions : « Quels amendements ont été rejetés ? », « Les motions de rejet »
    function intentionScrutinsType(q, qn) {
        const mq = motsDe(q);
        let type = null, libelle = '';
        if (/\bamendements?\b/.test(mq)) { type = 'amendement'; libelle = 'amendements'; }
        else if (/\bmotions?\b/.test(mq)) { type = 'motion'; libelle = 'motions'; }
        else return false;
        if (/\b\d{4}\s*[-–]\s*\d{1,3}\s*[-–]\s*\d{1,3}\b/.test(q)) return false; // numéro précis d’amendement : carte du scrutin
        if (!/\b(scrutins?|votes?|vot\w*|adopt\w*|rejet\w*|resultat\w*|quels?|quelles?|combien|liste|ont ete)\b/.test(mq)) return false;
        let filtre = null, titre;
        if (/\brejet\w*/.test(mq)) { filtre = false; titre = type === 'motion' ? 'Les motions rejetées' : 'Les amendements rejetés'; }
        else if (/\badopt\w*/.test(mq)) { filtre = true; titre = type === 'motion' ? 'Les motions adoptées' : 'Les amendements adoptés'; }
        else titre = type === 'motion' ? 'Les motions de rejet' : 'Les amendements votés';
        const liste = modele.scrutins.filter(s => s.type === type && (filtre === null || s.resultat.adopte === filtre));
        return carteClassement({
            titre,
            avant: liste.length + (liste.length > 1 ? ' scrutins' : ' scrutin') + ' sur ' + modele.stats.nbScrutins + ' dans la ' + modele.legislature.nom + '.',
            lignes: [!liste.length ? p('Aucun résultat pour cette catégorie.') : null].concat(liste.slice(0, 10).map(s => ligneScrutin(s))),
            apres: liste.length > 10 ? 'Seuls les 10 premiers sont affichés.' : null,
            liens: liensVotesAssemblee()
        });
    }

    function intentionTextes(q, qn) {
        if (!/\b(textes?|propositions?|pplc?|lois?|deposers?|deposes?|deposees?|adoptes?|adoptees?|rejetes?|rejetees?|ajournes?|ajournees?|en cours)\b/.test(qn)) return false;
        let liste = modele.textes.slice();
        let titre = 'Les textes déposés à l’Assemblée';
        let statut = null;
        if (/\brejet/.test(qn)) statut = 'rejected_vote';
        else if (/\bajourn/.test(qn)) statut = 'adjourned';
        else if (/\badopt/.test(qn)) statut = 'adopted';
        else if (/\ben cours|\bexamin|\ben discussion|\bactuellement/.test(qn)) statut = 'published';
        if (statut === 'adopted') { liste = liste.filter(t => /^adopted/.test(t.statut || '')); titre = 'Les textes adoptés'; }
        else if (statut === 'rejected_vote') { liste = liste.filter(t => t.statut === 'rejected_vote'); titre = 'Les textes rejetés'; }
        else if (statut === 'adjourned') { liste = liste.filter(t => t.statut === 'adjourned'); titre = 'Les textes ajournés'; }
        else if (statut === 'published') { liste = liste.filter(t => t.statut === 'published'); titre = 'Les textes en cours d’examen'; }

        // « Les derniers textes déposés », « Les premiers textes déposés »
        const mq = motsDe(q);
        let trie = false;
        if (!statut && !/\b(votes?|scrutins?)\b/.test(mq)) {
            if (/\b(derniers?|dernieres?|recents?|recentes?|recemment|nouveaux|nouveau)\b/.test(mq)) {
                liste = liste.slice().sort((a, b) => String(b.depose || '').localeCompare(String(a.depose || '')));
                titre = 'Les derniers textes déposés';
                trie = true;
            } else if (/\b(plus anciens?|premiers?|plus vieux)\b/.test(mq)) {
                liste = liste.slice().sort((a, b) => String(a.depose || '').localeCompare(String(b.depose || '')));
                titre = 'Les premiers textes déposés';
                trie = true;
            }
        }

        const sigleCite = sigleCiteDans(q, qn);
        if (sigleCite) {
            liste = liste.filter(t => t.auteurGroupe === sigleCite);
            titre += ' — groupe ' + sigleCite;
        } else if (/\bfse\b/.test(qn)) {
            // La FSE siège à l’Assemblée dans le groupe SEC.
            liste = liste.filter(t => t.auteurGroupe === 'SEC');
            titre = 'Les textes déposés par le groupe SEC (FSE)';
        } else {
            const deputes = A.deputesDeLaQuestion(modele, q);
            if (deputes.length) {
                const k = A.cleNom(deputes[0].nom);
                liste = liste.filter(t => t.auteur && A.cleNom(t.auteur) === k);
                titre = 'Les textes de ' + deputes[0].nom;
            } else {
                const mots = motsCles(qn, MOTS_ARRET_LISTE, false);
                if (mots.length && !trie) {
                    const filtres = liste.filter(t => {
                        const txt = A.normaliser([t.titre, t.resume, t.numero, t.auteur].filter(Boolean).join(' '));
                        return mots.some(m => txt.includes(m));
                    });
                    if (filtres.length) { liste = filtres; titre = 'Les textes qui correspondent à ta question'; }
                }
            }
        }

        const c = carte(titre);
        c.appendChild(p(liste.length + (liste.length > 1 ? ' textes' : ' texte') + ' sur ' + modele.textes.length + ' au total.', 'demande-petit'));
        if (!liste.length) c.appendChild(p('Aucun texte ne correspond. Essaie sans filtre : « Quels textes ont été adoptés ? » ou « Quels textes le SEC a-t-il déposés ? ».'));
        liste.slice(0, 8).forEach(t => {
            const item = el('div', 'demande-texte-item');
            item.appendChild(teteTexte(t, true));
            item.appendChild(el('div', 'demande-texte-titre', t.titre));
            const infos = [t.auteur ? 'Par ' + t.auteur : '', t.depose ? 'déposé le ' + A.dateCourte(t.depose) : '', t.vote ? 'voté le ' + A.dateCourte(t.vote) : ''].filter(Boolean).join(' · ');
            if (infos) item.appendChild(p(infos, 'demande-petit'));
            c.appendChild(item);
        });
        if (liste.length > 8) c.appendChild(p('Seuls les 8 premiers textes sont affichés. La liste complète est dans « L’Assemblée en chiffres », onglet Groupes.', 'demande-petit'));
        c.appendChild(blocLiens([lien('/assemblee/#groupes', 'Tous les textes'), lien('/assemblee/#groupes', 'L’Assemblée en chiffres')]));
        return true;
    }

    function intentionAgenda(q, qn) {
        if (!/\b(agenda|prochain\w*|evenements?|rendez-vous|rdv|elections?|election|calendrier|dates?|seances?)\b/.test(qn)) return false;
        const c = carte('Les prochaines dates');
        c.appendChild(p('Chargement de l’agenda…', 'demande-petit'));
        chargerEvenementsPublics().then(evs => {
            vider(c);
            c.appendChild(el('h2', 'demande-titre', 'Les prochaines dates'));
            if (!evs) {
                c.appendChild(p('Je ne peux pas charger l’agenda pour le moment. Retrouve toutes les dates sur la page Agenda.'));
            } else {
                const aVenir = evs.filter(e => String(e.date || '').slice(0, 10) >= A.aujourdHuiIso());
                if (!aVenir.length) c.appendChild(p('Aucune date à venir n’est annoncée pour le moment.'));
                aVenir.slice(0, 6).forEach(e => {
                    const row = el('div', 'demande-event');
                    row.appendChild(el('span', 'demande-event-date', A.dateFr(String(e.date || '').slice(0, 10))));
                    const corps = el('div', 'demande-event-corps');
                    corps.appendChild(el('strong', 'demande-event-titre', e.titre || 'Événement'));
                    if (e.lieu) corps.appendChild(el('span', 'demande-event-lieu', e.lieu));
                    row.appendChild(corps);
                    c.appendChild(row);
                });
            }
            c.appendChild(blocLiens([lien('/agenda/', 'Voir l’agenda et répondre présent'), lien('/sondages/', 'Voir les sondages')]));
        });
        return true;
    }

    // ----- Organigramme, dirigeants et parti (parti.json, API publique de L’Hémicycle) -----
    // Clé de comparaison d’un nom : minuscules, sans accents, y remplacé par i (« Trypto » et « Tripto » donnent la même clé).
    function clePersonne(texte) {
        return A.normaliser(texte).replace(/y/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
    }
    function organesDuParti() {
        return (parti && Array.isArray(parti.organes) ? parti.organes : []).filter(o => o && o.kind !== 'adherents');
    }
    // Nom lisible d’un poste : accents rétablis, et nom long du Renouveau raccourci.
    function libellePoste(nom) {
        return String(nom || '').replace(/Secretaire/g, 'Secrétaire').replace(/\s+au sein du parti.*$/i, '').trim();
    }
    function titulairesDuParti() {
        const out = [];
        organesDuParti().forEach(o => (o.postes || []).forEach(p => (p.titulaires || []).forEach(t => {
            out.push({
                nom: t.nom,
                depuis: t.depuis || null,
                fin: t.fin || null,
                depute: !!t.depute,
                groupe: t.groupe || null,
                poste: libellePoste(p.nom),
                directeur: !!p.directeur,
                organe: o.nom,
                organeDescription: o.description || ''
            });
        })));
        return out;
    }
    // Personnes de l’organigramme citées dans la question : nom complet, mot du nom, ou début du pseudo (« Tripto »).
    function personnesDeLaQuestion(mq) {
        const qc = mq.replace(/y/g, 'i');
        const qs = qc.replace(/ /g, '');
        const motsQ = qc.split(' ');
        const scores = {};
        titulairesDuParti().forEach(o => {
            const n = clePersonne(o.nom);
            const ns = n.replace(/ /g, '');
            const mots = n.split(' ').filter(Boolean);
            let score = 0;
            // Nom compact : mot entier pour les noms courts (« Lay », « Tomc »), inclusion pour les pseudos longs (« TryptoBuball »).
            if ((ns.length >= 6 && qs.includes(ns)) || (ns.length >= 3 && motsQ.includes(ns))) score = 100 + ns.length;
            if (!score) {
                mots.forEach(m => {
                    if (m.length >= 3 && motsQ.includes(m)) score = Math.max(score, 50 + m.length);
                    else if (m.length >= 5) {
                        const debut = motsQ.find(x => x.length >= 5 && m.startsWith(x));
                        if (debut) score = Math.max(score, 40 + debut.length);
                    }
                });
            }
            if (score > 0) scores[o.nom] = Math.max(scores[o.nom] || 0, score);
        });
        return Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
    }
    // Carte d’une personne de l’organigramme : réponse directe (« TryptoBuball est Premier secrétaire (directeur) de la FSE »), puis détails.
    function cartePersonneParti(nom, postes, titre, mq) {
        const c = carte(titre);
        const libelles = postes.map(o => o.poste + (o.directeur && !/directeur/i.test(o.poste) ? ' (directeur)' : ''));
        const phrase = el('p', 'demande-texte');
        phrase.appendChild(el('strong', '', nom));
        phrase.append(document.createTextNode(' est ' + libelles.join(' et ') + ' de la FSE.'));
        c.appendChild(phrase);
        const lignes = el('ul', 'demande-aide-liste');
        postes.forEach((o, i) => {
            const details = [];
            if (o.organe) details.push('au sein du ' + o.organe);
            if (o.depuis) details.push('en poste depuis le ' + A.dateFr(o.depuis));
            if (o.fin) details.push('mandat jusqu’au ' + A.dateFr(o.fin));
            lignes.appendChild(el('li', '', libelles[i] + (details.length ? ' — ' + details.join(', ') : '')));
        });
        c.appendChild(lignes);
        if (postes[0].organeDescription) c.appendChild(p(postes[0].organe + ' : ' + postes[0].organeDescription, 'demande-petit'));
        const estDepute = postes.some(o => o.depute);
        const grp = (postes.find(o => o.depute && o.groupe) || {}).groupe;
        if (estDepute) c.appendChild(p(nom + ' siège aussi à l’Assemblée' + (grp ? ', au groupe ' + grp : '') + '.', 'demande-petit'));
        else if (/\b(vot\w*|scrutins?|assemblee|depute\w*|sieges?|elus?)\b/.test(mq)) c.appendChild(p('Pas de mandat de député : ' + nom + ' n’a donc pas de vote à l’Assemblée.', 'demande-petit'));
        const liens = [lien('/#bureau', 'Voir le Bureau'), lien('/#membres', 'Voir les membres')];
        const dep = modele.deputes.find(d => A.cleNom(d.nom) === A.cleNom(nom));
        if (dep) liens.unshift(lien('/assemblee/#depute-' + dep.slug, 'Sa fiche de député'));
        c.appendChild(blocLiens(liens));
        return true;
    }
    function intentionOrganigramme(q, qn) {
        const organes = organesDuParti();
        if (!organes.length) return false;
        const mq = motsDe(q);
        const deputesQ = A.deputesDeLaQuestion(modele, q);
        const liensBureau = () => blocLiens([lien('/#bureau', 'Voir le Bureau'), lien('/#membres', 'Voir les membres')]);

        // 1) Une personne de l’organigramme est citée : « Qui est Tripto ? », « Quel est le rôle de Lay ? »
        const noms = personnesDeLaQuestion(mq);
        if (noms.length) {
            const nom = noms[0];
            const postes = titulairesDuParti().filter(o => o.nom === nom);
            const estDepute = deputesQ.some(d => A.cleNom(d.nom) === A.cleNom(nom)) || postes.some(o => o.depute);
            const motRole = /\b(role|fonction|fonctions|mission|missions|responsable|charge|bureau|organigramme|dirige|mandat)\b/.test(mq) || /\b(quel|quelle|quels|quelles) postes?\b/.test(mq) || /\bpostes? (de|du|d)\b/.test(mq);
            if (estDepute && !motRole) return false; // la fiche du député répond
            const titre = /^(quel|quelle|que |qu est|quelles|quels)/.test(mq) ? 'Le rôle de ' + nom : 'Qui est ' + nom + ' ?';
            return cartePersonneParti(nom, postes, titre, mq);
        }

        // 2) Un organe précis : Conseil national, Haute autorité, Secrétariat national
        const organeTrouve = (() => {
            if (/\bconseil national\b/.test(mq)) return organes.find(o => /conseil national/i.test(A.normaliser(o.nom)));
            if (/\bhaute autorite\b/.test(mq)) return organes.find(o => /haute autorit/i.test(A.normaliser(o.nom)));
            if (/\bsecretariat national\b/.test(mq) || /\bsecretaires? nationaux?\b/.test(mq) || /\bsecretaires? nationales?\b/.test(mq)) return organes.find(o => /secretariat/i.test(A.normaliser(o.nom)));
            return null;
        })();
        if (organeTrouve) {
            const o = organeTrouve;
            const postes = o.postes || [];
            const titulaires = postes.reduce((n, p) => n + (p.titulaires || []).length, 0);
            const sieges = postes.reduce((n, p) => n + (Number(p.sieges) || 0), 0);
            const dir = titulairesDuParti().find(x => x.directeur);
            if (/\bcombien\b/.test(mq)) {
                const compte = postes.length > 1 ? postes.length + ' postes' : sieges + (sieges > 1 ? ' sièges' : ' siège');
                const morceaux = compte.split(' ');
                const c = carte(o.nom + ' en chiffres');
                c.appendChild(grandNombre(morceaux[0], ' ' + morceaux.slice(1).join(' ')));
                c.appendChild(p(o.nom + ' : ' + compte + (postes.length > 1 ? ', dont ' + titulaires + ' pourvus' : (titulaires ? ', ' + titulaires + ' pourvus' : ', aucun titulaire renseigné pour le moment')) + '.', 'demande-texte'));
                if (o.description) c.appendChild(p(o.description, 'demande-petit'));
                c.appendChild(liensBureau());
                return true;
            }
            const c = carte(o.nom);
            if (o.description) c.appendChild(p(o.description));
            if (/conseil national/i.test(A.normaliser(o.nom)) && dir) c.appendChild(p('Il est présidé par ' + dir.nom + ', ' + libellePoste(dir.poste) + '.', 'demande-petit'));
            const ul = el('ul', 'demande-aide-liste');
            postes.forEach(p => {
                const nomsPoste = (p.titulaires || []).map(t => t.nom);
                ul.appendChild(el('li', '', libellePoste(p.nom) + ' : ' + (nomsPoste.length ? nomsPoste.join(', ') : (p.sieges > 1 ? p.sieges + ' sièges non pourvus pour le moment' : 'poste non pourvu pour le moment'))));
            });
            c.appendChild(ul);
            c.appendChild(liensBureau());
            return true;
        }

        // 3) La liste des organes : « Quels sont les organes de la FSE ? »
        if (/\borganes?\b/.test(mq) && !/\borganigramme\b/.test(mq) && /\b(fse|parti|federation|quels|quelles|sont|liste)\b/.test(mq)) {
            const c = carte('Les organes de la FSE');
            c.appendChild(p('La FSE s’organise autour de ' + organes.length + ' organes (données publiques de L’Hémicycle) :'));
            const ul = el('ul', 'demande-aide-liste');
            organes.forEach(o => {
                const n = (o.postes || []).reduce((k, p) => k + (p.titulaires || []).length, 0);
                ul.appendChild(el('li', '', o.nom + (o.description ? ' — ' + o.description : '') + (n ? '' : ' (aucun membre renseigné pour le moment)')));
            });
            c.appendChild(ul);
            c.appendChild(liensBureau());
            return true;
        }

        // 4) Un poste précis sans nom de personne : « Qui est le Premier secrétaire ? », « Qui dirige la FSE ? »
        const postesTous = [];
        organes.forEach(o => (o.postes || []).forEach(p => postesTous.push(Object.assign({}, p, { organe: o }))));
        // Un poste du parti sans son nom (« Qui est le directeur ? », « Qui est le chef ? ») : on écarte les questions sur l’Assemblée ou un groupe.
        const horsParti = /\b(groupes?|sec|assemblee|deputes?|textes?|scrutins?|votes?|amendements?)\b/.test(mq);
        const posteTrouve = (() => {
            if (horsParti || /\b(dirigeants|dirigeantes|membres|postes|organes|equipe|bureau)\b/.test(mq)) return null;
            if (/\badjoint\w*\b/.test(mq)) return postesTous.find(p => /adjoint/i.test(p.slug));
            if (/\b(secretaire general|secretaire-general)\b/.test(mq)) return postesTous.find(p => /secretaire-general/i.test(p.slug));
            if (/\brenouveau\b/.test(mq)) return postesTous.find(p => /renouveau/i.test(p.slug));
            if (/\b(relations exterieures|exterieur\w*)\b/.test(mq)) return postesTous.find(p => /relations-exterieures/i.test(p.slug));
            if (/\bpremier\w* secretaire\b/.test(mq) && !/\badjoint\w*\b/.test(mq)) return postesTous.find(p => p.directeur);
            if (/\b(directeur\w*|dirige\w*|dirigeant\w*|chef\w*|patron\w*|tete|numero 1|responsable|commande\w*|preside\w*|president\w*)\b/.test(mq)) return postesTous.find(p => p.directeur);
            return null;
        })();
        if (posteTrouve) {
            const pst = posteTrouve;
            const lib = libellePoste(pst.nom) + (pst.directeur && !/directeur/i.test(pst.nom) ? ' (directeur)' : '');
            const tit = (pst.titulaires || [])[0];
            if (tit) {
                return cartePersonneParti(tit.nom, [{
                    nom: tit.nom, depuis: tit.depuis, fin: tit.fin, depute: tit.depute, groupe: tit.groupe,
                    poste: lib, directeur: false, organe: pst.organe.nom, organeDescription: pst.organe.description || ''
                }], 'Le ' + lib + ' de la FSE', mq);
            }
            const c = carte('Le poste de ' + lib);
            c.appendChild(p('Personne n’occupe ce poste pour le moment : ' + (pst.sieges > 1 ? pst.sieges + ' sièges sont vacants.' : 'le siège est vacant.')));
            if (pst.organe.description) c.appendChild(p(pst.organe.nom + ' : ' + pst.organe.description, 'demande-petit'));
            c.appendChild(liensBureau());
            return true;
        }

        // 5) Le Bureau, les dirigeants ou l’organigramme en entier
        const motBureau = /\b(bureau|dirigeants?|dirigeantes?|direction|equipe dirigeante|organigramme)\b/.test(mq);
        if (motBureau && !/\b(assemblee|groupes?|deputes?|textes?|scrutins?|votes?)\b/.test(mq) && /\b(fse|parti|federation|bureau|dirigeants?|organigramme)\b/.test(mq)) {
            if (/\bcombien\b/.test(mq)) {
                const sn = organes.find(o => /secretariat/i.test(A.normaliser(o.nom)));
                const postesSN = sn ? (sn.postes || []) : [];
                const nomsTit = [];
                postesSN.forEach(p => (p.titulaires || []).forEach(t => { if (nomsTit.indexOf(t.nom) < 0) nomsTit.push(t.nom); }));
                const c = carte('Combien de personnes au Bureau ?');
                c.appendChild(grandNombre(nomsTit.length, nomsTit.length > 1 ? ' personnes au Bureau de la FSE' : ' personne au Bureau de la FSE'));
                c.appendChild(p('Le Secrétariat national (le Bureau) compte ' + postesSN.length + ' postes, dont ' + nomsTit.length + ' pourvus : ' + nomsTit.join(', ') + '.', 'demande-texte'));
                c.appendChild(liensBureau());
                return true;
            }
            const complet = /organigramme/.test(mq);
            const c = carte(complet ? 'L’organigramme de la FSE' : 'Le Bureau de la FSE');
            const choisis = complet ? organes : organes.filter(o => /secretariat/i.test(A.normaliser(o.nom)));
            choisis.forEach(o => {
                const postes = o.postes || [];
                if (!postes.length) return;
                c.appendChild(el('h3', 'demande-sous-titre', o.nom));
                if (o.description) c.appendChild(p(o.description, 'demande-petit'));
                const ul = el('ul', 'demande-aide-liste');
                postes.forEach(p => {
                    const nomsPoste = (p.titulaires || []).map(t => t.nom);
                    ul.appendChild(el('li', '', libellePoste(p.nom) + ' : ' + (nomsPoste.length ? nomsPoste.join(', ') : (p.sieges > 1 ? p.sieges + ' sièges non pourvus' : 'poste non pourvu'))));
                });
                c.appendChild(ul);
            });
            if (!complet) {
                const autres = organes.filter(o => choisis.indexOf(o) < 0).map(o => o.nom);
                if (autres.length) c.appendChild(p('Autres organes de la FSE : ' + autres.join(', ') + '. Demande « l’organigramme de la FSE » pour tout voir.', 'demande-petit'));
            }
            c.appendChild(liensBureau());
            return true;
        }
        return false;
    }

    // Classement des partis, statuts, Congrès et nom du parti (parti.json, API publique de L’Hémicycle)
    function intentionParti(q, qn) {
        if (!parti) return false;
        const mq = motsDe(q);
        const classe = (Array.isArray(parti.classement) ? parti.classement.slice() : []).filter(x => x && typeof x.adherents === 'number').sort((a, b) => b.adherents - a.adherents);
        const sigleParti = String(parti.sigle || 'FSE').toUpperCase();
        const rangFse = classe.findIndex(x => String(x.sigle || '').toUpperCase() === sigleParti);
        const parleParti = /\b(fse|parti|partis|federation|politiques?)\b/.test(mq);
        const liensParti = () => blocLiens([lien('/#parti', 'Le parti FSE'), lien(parti.page || '/#parti', 'Page officielle du parti')]);

        // Statuts : « Quels sont les statuts de la FSE ? », « Où lire les statuts ? »
        if (/\bstatuts?\b/.test(mq) && !/\b(textes?|scrutins?|votes?|deputes?|groupes?|amendements?)\b/.test(mq) && !A.deputesDeLaQuestion(modele, q).length && !personnesDeLaQuestion(mq).length) {
            const st = parti.statuts || {};
            const c = carte('Les statuts de la FSE');
            c.appendChild(p('Les statuts de la ' + (parti.nom || 'Fédération Socialiste et Ecologiste') + ' sont publics' + (st.nom ? ' : « ' + st.nom + ' »' : '') + (typeof st.octets === 'number' ? ' (' + Math.round(st.octets / 1024) + ' Ko)' : '') + '.'));
            c.appendChild(p('Ils fixent le fonctionnement du parti : Congrès, Premier secrétaire, Conseil national, Haute autorité et adhésion.', 'demande-petit'));
            c.appendChild(blocLiens([lien(st.url || parti.page || '/#parti', 'Lire les statuts (PDF)'), lien('/#parti', 'Le parti FSE')]));
            return true;
        }

        // Nom complet et signification du sigle : « Que signifie FSE ? »
        if (/\b(nom complet|nom officiel|signifie|signification|sigle|veut dire|s appele)\b/.test(mq) && parleParti) {
            return carteClassement({
                titre: 'Le nom de la FSE',
                lignes: [p(sigleParti + ' signifie « ' + (parti.nom || 'Fédération Socialiste et Ecologiste') + ' ».', 'demande-texte'), p('C’est le nom officiel du parti dans les données publiques de L’Hémicycle.', 'demande-petit')],
                liens: [lien('/#parti', 'Le parti FSE'), lien(parti.page || '/#parti', 'Page officielle du parti')]
            });
        }

        // Nombre de partis référencés : « Combien de partis sont référencés ? »
        if (/\bcombien\b/.test(mq) && /\b(partis?|politiques?)\b/.test(mq) && !/\b(adherents?|membres?|deputes?)\b/.test(mq) && !/\b(premier|dernier)\b/.test(mq)) {
            return carteClassement({
                titre: 'Combien de partis référencés ?',
                lignes: [grandNombre(classe.length, classe.length > 1 ? ' partis référencés sur L’Hémicycle' : ' parti référencé sur L’Hémicycle')].concat(classe.length ? [p(classe.map(x => x.sigle || x.nom).join(', ') + '.', 'demande-petit')] : []),
                liens: [lien('/#parti', 'Le parti FSE'), lien(parti.page || '/#parti', 'Page officielle du parti')]
            });
        }

        // Députés du parti : « Combien de députés compte la FSE ? »
        if (/\bcombien\b/.test(mq) && /\bdeputes?\b/.test(mq) && /\b(fse|parti|federation)\b/.test(mq) && !/\b(assemblee|groupe|sec)\b/.test(mq)) {
            if (typeof parti.deputes !== 'number') return false;
            return carteClassement({
                titre: 'Les députés de la FSE',
                lignes: [grandNombre(parti.deputes, parti.deputes > 1 ? ' députés FSE' : ' député FSE'), p('Députés rattachés au parti FSE dans les données publiques de L’Hémicycle.', 'demande-petit')],
                liens: [lien('/#parti', 'Le parti FSE'), lien('/assemblee/', 'L’Assemblée en chiffres')]
            });
        }

        // Le premier ou le dernier parti du classement
        const dernierParti = /\b(dernier|derniere|plus petit)\b/.test(mq);
        const premierParti = /\b(premier|premiere|plus grand|plus gros)\b/.test(mq);
        if (classe.length && /\bpartis?\b/.test(mq) && (dernierParti || premierParti) && /\b(adherents?|combien|membres?|poids|classement)\b/.test(mq)) {
            const x = dernierParti ? classe[classe.length - 1] : classe[0];
            return carteClassement({
                titre: dernierParti ? 'Le dernier parti du classement' : 'Le premier parti du classement',
                lignes: [grandNombre(x.adherents, ' adhérents'), p((x.nom || x.sigle) + (x.sigle ? ' (' + x.sigle + ')' : '') + (dernierParti ? ' est le dernier parti' : ' est le premier parti') + ' par nombre d’adhérents sur L’Hémicycle (' + classe.length + ' partis référencés).', 'demande-texte')],
                liens: [lien('/#parti', 'Le parti FSE'), lien(parti.page || '/#parti', 'Page officielle du parti')]
            });
        }

        // Classement complet des partis : « Quel est le classement des partis ? »
        if (classe.length && !/\bcombien\b/.test(mq) && ((/\bclassement\b/.test(mq) && /\bpartis?\b/.test(mq) && !/\brang\b/.test(mq)) || (/\bpartis?\b/.test(mq) && /\b(quels|quelles|liste|tous|toutes|sont|politiques?|referenc\w*|existent?)\b/.test(mq) && !/\bplus\b|\bmoins\b|\bpremier\b|\bdernier\b/.test(mq)))) {
            const c = carte('Le classement des partis');
            c.appendChild(p('Classement des partis par nombre d’adhérents sur L’Hémicycle (' + classe.length + ' partis référencés) :', 'demande-petit'));
            classe.forEach((x, i) => c.appendChild(ligneRang(i + 1, x.nom || x.sigle, x.sigle || '', x.adherents + ' adhérents')));
            if (rangFse >= 0) c.appendChild(p('La FSE est ' + (rangFse === 0 ? 'première' : (rangFse + 1) + 'e') + ' avec ' + classe[rangFse].adherents + ' adhérents.', 'demande-petit'));
            c.appendChild(liensParti());
            return true;
        }

        // Rang de la FSE : « Quel est le rang de la FSE ? »
        if (/\b(rang|place|position)\b/.test(mq) && parleParti && rangFse >= 0) {
            return carteClassement({
                titre: 'Le rang de la FSE',
                lignes: [grandNombre((rangFse + 1) + (rangFse === 0 ? 'er' : 'e'), ' parti par nombre d’adhérents'), p('La FSE est ' + (rangFse + 1) + (rangFse === 0 ? 're' : 'e') + ' sur ' + classe.length + ' partis référencés sur L’Hémicycle, avec ' + classe[rangFse].adherents + ' adhérents.', 'demande-texte')],
                liens: [lien('/#parti', 'Le parti FSE'), lien(parti.page || '/#parti', 'Page officielle du parti')]
            });
        }

        // Prochain Congrès / prochaine élection du parti
        const cg = parti.congres;
        if (cg && cg.vote && (/\bcongres\b/.test(mq) || /\b(parti|fse|federation)\b/.test(mq)) && /\b(congres|elections?|prochain\w*|prochaine?s?|lieu|quand|date|candidats?)\b/.test(mq) && !/\b(assemblee|groupes?|deputes?|textes?|dernier\w*)\b/.test(mq)) {
            const candidats = (Array.isArray(cg.candidats) ? cg.candidats : []).filter(Boolean);
            if (/\bcandidats?\b/.test(mq)) {
                if (!candidats.length) return false;
                return carteClassement({
                    titre: 'Les candidats au Congrès de la FSE',
                    lignes: [p(candidats.length + ' candidats sont enregistrés pour l’élection du ' + (cg.poste || 'Premier secrétaire') + ' : ' + candidats.join(', ') + '.', 'demande-texte'), p('Clôture des candidatures : ' + (cg.candidaturesFin ? 'le ' + A.dateFr(cg.candidaturesFin) : 'non renseignée') + '. Vote : le ' + A.dateFr(cg.vote) + '.', 'demande-petit')],
                    liens: [lien('/#parti', 'Le parti FSE'), lien('/agenda/', 'L’agenda')]
                });
            }
            return carteClassement({
                titre: 'Le prochain Congrès de la FSE',
                lignes: [grandNombre(A.dateFr(cg.vote), ''), p('Le Congrès de la FSE pour l’élection du ' + (cg.poste || 'Premier secrétaire') + ' est prévu le ' + A.dateFr(cg.vote) + (cg.candidaturesFin ? ', avec une clôture des candidatures le ' + A.dateFr(cg.candidaturesFin) : '') + '.', 'demande-texte'), cg.statut === 'candidatures' ? p('Statut : les candidatures sont ouvertes.', 'demande-petit') : null].filter(Boolean),
                liens: [lien('/#parti', 'Le parti FSE'), lien('/#bureau', 'Le Bureau')]
            });
        }
        return false;
    }

    // Ancienneté : « Qui est le doyen de l’Assemblée ? », « Quel député est en poste depuis le plus longtemps ? »
    function intentionAnciennete(q, qn) {
        const mq = motsDe(q);
        if (!/\b(doyen|doyenne|ancien|ancienne|anciennete|plus longtemps)\b/.test(mq)) return false;
        if (!/\b(deputes?|assemblee|siege|elus?|poste)\b/.test(mq)) return false;
        if (/\b(moins|recemment|nouveau|nouvelle|partis?|groupe|president|sec)\b/.test(mq)) return false;
        if (/\b(ne sont plus|plus en poste|anciens? (deputes?|membres?))\b/.test(mq)) return false;
        const actifs = modele.deputes.filter(d => d.actif && d.depuis);
        if (!actifs.length) return false;
        const minDate = actifs.reduce((m, d) => (d.depuis < m ? d.depuis : m), actifs[0].depuis);
        const elus = actifs.filter(d => d.depuis === minDate).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        const c = carte(/doyen/.test(mq) ? 'Le doyen de l’Assemblée' : 'En poste depuis le plus longtemps');
        if (elus.length > 3) {
            c.appendChild(grandNombre(elus.length, ' députés en poste depuis le ' + A.dateFr(minDate)));
            c.appendChild(p('La législature a commencé le ' + A.dateFr(minDate) + ' : tous les députés actuels sont entrés en poste ce jour-là, il n’y a donc pas de doyen plus ancien que les autres.', 'demande-texte'));
        } else {
            c.appendChild(grandNombre(elus.length, elus.length > 1 ? ' députés en poste depuis le ' + A.dateFr(minDate) : ' député en poste depuis le ' + A.dateFr(minDate)));
            elus.forEach((d, i) => c.appendChild(ligneRang(i + 1, d.nom, d.groupeNom || d.groupe, 'depuis le ' + A.dateFr(d.depuis), { slug: d.slug })));
        }
        c.appendChild(p('Données de L’Hémicycle sur les députés en poste.', 'demande-petit'));
        c.appendChild(blocLiens([lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/#membres', 'Les membres')]));
        return true;
    }

    function intentionGroupe(q, qn) {
        const mq = motsDe(q);
        const mots = /\b(groupes?|bureau|adherents?|militants?|preside\w*|president\w*|membres?|deputes?|sieges?|elus?)\b/.test(mq);
        const sigleCite = sigleCiteDans(q, qn);
        const nomGroupe = modele.groupes.find(g => A.normaliser(g.nom).split(/[^a-z0-9]+/).some(m => m.length >= 5 && qn.includes(m)));
        const deputesQ = A.deputesDeLaQuestion(modele, q);
        if (!mots && !sigleCite && !nomGroupe) return false;

        // Adhérents du parti
        if (/\b(adherents?|militants?|parti)\b/.test(qn) && !sigleCite && !nomGroupe) {
            const c = carte('Les adhérents de la FSE');
            if (!parti || typeof parti.adherents !== 'number') {
                c.appendChild(p('Je n’ai pas les chiffres des adhérents pour le moment.'));
            } else {
                const classe = (Array.isArray(parti.classement) ? parti.classement.slice() : []).filter(x => x && typeof x.adherents === 'number').sort((a, b) => b.adherents - a.adherents);
                const rang = classe.findIndex(x => String(x.sigle || '').toUpperCase() === 'FSE');
                c.appendChild(grandNombre(parti.adherents, ' adhérents à la FSE'));
                if (rang >= 0) c.appendChild(p('La FSE est ' + (rang === 0 ? 'le premier parti' : (rang + 1) + 'e parti') + ' par nombre d’adhérents sur ' + classe.length + ' partis référencés sur L’Hémicycle.'));
                if (classe.length) {
                    c.appendChild(el('h3', 'demande-sous-titre', 'Classement des partis'));
                    classe.slice(0, 5).forEach((x, i) => c.appendChild(ligneRang(i + 1, x.nom || x.sigle, x.sigle || '', x.adherents + ' adhérents')));
                }
            }
            c.appendChild(blocLiens([lien('/#parti', 'Le parti FSE'), lien('/#bureau', 'Le Bureau')]));
            return true;
        }

        // Question sur un député (« Quel est le groupe de Farès ? », « Farès est-il président ? ») : la fiche du député répond,
        // sauf si on demande la liste des membres (« Qui sont les membres du groupe de Farès ? »).
        if (deputesQ.length && !sigleCite && !nomGroupe && !/\b(membres?|qui sont|liste)\b/.test(mq)) return false;

        // Un groupe précis
        const g = sigleCite ? modele.groupeParSigle.get(sigleCite) : (nomGroupe || (deputesQ.length ? modele.groupeParSigle.get(deputesQ[0].groupe) : null));
        if (g) {
            const c = carte('Le groupe ' + g.sigle);
            const tete = el('div', 'demande-groupe-tete');
            tete.appendChild(badgeGroupe(g.couleur, g.sigle, g.sigle + ' — ' + g.nom));
            c.appendChild(tete);
            if (g.description) c.appendChild(p(g.description));
            const faits = el('ul', 'demande-aide-liste');
            faits.appendChild(el('li', '', g.sieges + (g.sieges > 1 ? ' sièges à l’Assemblée' : ' siège à l’Assemblée')));
            faits.appendChild(el('li', '', 'Président·e du groupe : ' + (g.president || 'non renseigné')));
            if (g.sigle !== 'NI') {
                faits.appendChild(el('li', '', 'Cohésion : ' + (g.cohesion === null ? '—' : g.cohesion + ' %') + ' · participation : ' + (g.participation === null ? '—' : g.participation + ' %')));
            }
            const membres = modele.deputes.filter(d => d.groupe === g.sigle && d.actif);
            faits.appendChild(el('li', '', 'Membres : ' + (membres.length ? membres.map(d => d.nom).join(', ') : '—')));
            c.appendChild(faits);
            c.appendChild(blocLiens([lien('/assemblee/#groupes', 'Voir les groupes'), lien('/assemblee/', 'L’Assemblée en chiffres')]));
            return true;
        }

        // Question sur un président ou un bureau sans groupe cité : pas de données, on ne répond pas à côté.
        if (/\b(president\w*|preside\w*|bureau|directeur\w*)\b/.test(mq) && !/\bgroupes?\b/.test(mq) && !sigleCite) return false;

        // Combien de députés / les groupes en général
        const parGroupe = !/\bcombien\b/.test(qn) || /\bgroupes?\b/.test(qn);
        const lignes = parGroupe ? modele.groupes.map(gr => ligneRang('', gr.sigle + ' — ' + gr.nom, (gr.president ? 'Président·e : ' + gr.president + ' · ' : '') + gr.sieges + ' sièges', null, { num: false })) : [];
        return carteClassement({
            titre: /\bcombien\b/.test(qn) ? (/\bgroupes?\b/.test(qn) ? 'Combien de groupes à l’Assemblée ?' : 'Combien de députés à l’Assemblée ?') : 'Les groupes de l’Assemblée',
            lignes: [grandNombre(modele.stats.nbDeputes, ' députés en poste'), p(modele.stats.nbGroupes + ' groupes politiques et ' + modele.stats.nbNonInscrits + ' députés non-inscrits, répartis sur ' + modele.stats.nbScrutins + ' scrutins depuis le ' + A.dateFr(modele.legislature.debut) + '.', 'demande-petit')].concat(lignes),
            liens: [lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/assemblee/#groupes', 'Détail des groupes')]
        });
    }

    function intentionScrutin(q) {
        const trouves = A.scrutinsDeLaQuestion(modele, q);
        if (!trouves.length) return false;
        const s = trouves[0].scrutin;
        const c = carte(s.resultat.adopte ? 'Ce scrutin a été adopté' : 'Ce scrutin a été rejeté');
        c.appendChild(ligneContexteScrutin(s));
        c.appendChild(p(s.votants + ' votants sur ' + s.sieges + ' sièges · ' + s.exprimes + ' suffrages exprimés · ' + s.bulletins.length + ' bulletins nominatifs.', 'demande-petit'));
        if (trouves.length > 1) {
            c.appendChild(el('h3', 'demande-sous-titre', 'Autres scrutins liés'));
            const liste = el('div', 'demande-liste-scrutins');
            trouves.slice(1, 5).forEach(t => {
                const a = lien('/votes/#seance-' + t.scrutin.jour, '', 'demande-scrutin-lien');
                a.append(el('span', '', A.dateCourte(t.scrutin.jour) + ' · ' + t.scrutin.titre), statutBadge(t.scrutin.resultat.adopte));
                liste.appendChild(a);
            });
            c.appendChild(liste);
        }
        c.appendChild(blocLiens([lien('/votes/#seance-' + s.jour, 'Voir le scrutin dans les votes'), lien('/studio/?vote=' + s.id, 'Créer une affiche de ce vote'), lien('/assemblee/', 'L’Assemblée en chiffres')]));
        return true;
    }

    // ----- Aiguillage -----
    function repondre(question) {
        if (!modele) return;
        const q = String(question || '').trim();
        vider(zone);
        // Les suggestions laissent la place à la réponse, juste sous la question.
        zoneExemples.hidden = !!q;
        if (!q) { reponseAide('Pose ta question'); return; }
        const qn = A.normaliser(q);
        const mq = motsDe(q);

        const rappel = el('p', 'demande-rappel');
        rappel.append(el('span', 'demande-rappel-label', 'Ta question'), document.createTextNode(' « ' + q + ' »'));
        zone.appendChild(rappel);

        if (/^(bonjour|salut|bonsoir|coucou|hello|hey|yo)\b/.test(mq) && mq.split(' ').length <= 4) {
            const c = carte('Bonjour !');
            c.appendChild(p('Pose-moi une question sur les votes, les députés, les groupes, les textes, le Bureau du parti ou l’agenda de l’Assemblée. Tape par exemple « Que sais-tu faire ? » pour voir tout ce que je comprends.'));
            return;
        }
        if (/^(merci|merci beaucoup|thanks|super merci)\b/.test(mq) && mq.split(' ').length <= 4) {
            const c = carte('Avec plaisir !');
            c.appendChild(p('Si tu as une autre question sur l’Assemblée, pose-la : je réponds avec les chiffres publics du site.'));
            return;
        }
        if (/\b(qui es tu|tu es qui|presente toi)\b/.test(mq) && mq.split(' ').length <= 6) {
            const c = carte('Moi ? Je suis Pose ta question');
            c.appendChild(p('Je réponds en français à tes questions sur l’Assemblée (votes, députés, groupes, textes) et sur le parti FSE (Bureau, dirigeants, organes, adhérents, classement des partis). Tout est calculé dans ton navigateur avec les données publiques de L’Hémicycle, sans IA.'));
            c.appendChild(p('Tape « Que sais-tu faire ? » pour voir les exemples de questions.', 'demande-petit'));
            c.appendChild(blocLiens([lien('/#bureau', 'Le Bureau de la FSE'), lien('/assemblee/', 'L’Assemblée en chiffres')]));
            return;
        }
        if ((/\b(aide|aidez|comment ca marche|que sais tu|que peux tu|que faire|mode d emploi|comment ca fonctionne|quoi demander|que puis je demander|questions? (puis je|peux tu|possibles?|a poser))\b/.test(mq) && mq.split(' ').length <= 10) || /\bquelles? questions?\b/.test(mq)) {
            reponseAide();
            return;
        }
        if (intentionOrganigramme(q, qn)) return;
        if (intentionParti(q, qn)) return;
        if (intentionAnciennete(q, qn)) return;
        if (intentionScrutinsMois(q, qn)) return;
        if (intentionComptesDepute(q, qn)) return;
        if (intentionClassement(q, qn)) return;
        if (intentionAbsents(q, qn)) return;
        if (intentionQuiAVote(q, qn)) return;
        if (intentionComparer(q, qn)) return;
        if (intentionVoteGroupe(q, qn)) return;
        if (intentionVoteDepute(q, qn)) return;
        if (intentionAnciens(q, qn)) return;
        if (intentionProchainScrutin(q, qn)) return;
        if (intentionAgenda(q, qn)) return;

        const trouves = A.scrutinsDeLaQuestion(modele, q);
        const fort = trouves.length && (trouves[0].score >= 2 || /\b(votes?|scrutins?|resultats?|adopte|rejete)\b/.test(qn));
        // « Quels textes parlent de l’impôt plancher ? » : liste des textes qui correspondent au sujet.
        if (/\b(textes|propositions|lois)\b/.test(mq) && /\b(parl\w*|sujet|propos|concerne\w*|correspond\w*|trait\w*|disent|dit)\b/.test(mq) && !/\b\d{4}\s*[-–]\s*\d{1,3}\b/.test(q) && intentionTextes(q, qn)) return;
        if (intentionTextePrecis(q, qn)) return;
        if (fort && intentionScrutin(q)) return;
        if (intentionScrutinsType(q, qn)) return;
        if (intentionTextes(q, qn)) return;
        if (intentionGroupe(q, qn)) return;
        if (intentionDepute(q, qn)) return;
        if (trouves.length && intentionScrutin(q)) return;

        const c = carte('Je n’ai pas la réponse');
        c.appendChild(p('Je n’ai pas trouvé de donnée qui correspond à ta question. Je comprends les questions sur les votes, les députés, les groupes, les textes, les classements, le Bureau et le parti, et l’agenda. Essaie par exemple :'));
        const ul = el('ul', 'demande-aide-liste');
        EXEMPLES.slice(0, 6).forEach(ex => ul.appendChild(el('li', '', ex)));
        c.appendChild(ul);
        c.appendChild(p('Tape « aide » ou « Que sais-tu faire ? » pour voir tout ce que je comprends.', 'demande-petit'));
        c.appendChild(blocLiens([lien('/assemblee/', 'L’Assemblée en chiffres'), lien('/votes/', 'Tous les votes')]));
    }

    function lancer(q) {
        if (!modele) return;
        repondre(q);
        if (!String(q || '').trim()) return;
        // Si le début de la réponse est caché par la barre du haut ou trop bas dans la fenêtre, on remonte la question.
        const r = zone.getBoundingClientRect();
        const haut = barre ? barre.getBoundingClientRect().bottom : 0;
        if (r.top < haut || r.top > window.innerHeight - 140) form.scrollIntoView({ block: 'start' });
    }

    function init() {
        EXEMPLES.forEach(ex => {
            const b = el('button', 'demande-exemple', ex);
            b.type = 'button';
            b.addEventListener('click', () => { champ.value = ex; try { history.replaceState(null, '', '?q=' + encodeURIComponent(ex)); } catch (e) {} lancer(ex); zone.focus({ preventScroll: true }); });
            zoneExemples.appendChild(b);
        });
        form.addEventListener('submit', ev => {
            ev.preventDefault();
            const q = champ.value.trim();
            if (!q) { champ.focus(); return; }
            try { history.replaceState(null, '', '?q=' + encodeURIComponent(q)); } catch (e) {}
            lancer(q);
        });
        Promise.all([
            A.charger(),
            fetch('/parti.json').then(r => r.ok ? r.json() : null).catch(() => null)
        ]).then(([donnees, donneesParti]) => {
            modele = donnees.modele;
            parti = donneesParti;
            if (note && modele.stats.derniereDate) {
                note.textContent = 'Réponses calculées dans ton navigateur, sans IA ni service extérieur, à partir des données publiques de L’Hémicycle. Dernier scrutin enregistré : ' + A.dateFr(modele.stats.derniereDate) + '.';
            }
            const qParam = new URLSearchParams(location.search).get('q');
            if (qParam) { champ.value = qParam; lancer(qParam); }
            else { vider(zone); reponseAide('Pose ta question'); }
        }).catch(() => {
            vider(zone);
            const c = el('article', 'demande-carte');
            c.appendChild(el('h2', 'demande-titre', 'Chargement impossible'));
            c.appendChild(p('Je ne peux pas charger les données de l’Assemblée pour le moment. Vérifie ta connexion puis recharge la page.'));
            zone.appendChild(c);
        });
    }

    init();
})();

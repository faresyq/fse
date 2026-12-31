// ===== ASSEMBLÉE : lecture des données publiques et calculs partagés =====
// Lit /votes.json (scrutins et bulletins nominatifs) et /chambre.json (groupes, députés, textes).
// Utilisé par /assemblee/ (tableau de bord), /studio/ (affiches), /demande/ (réponses)
// et /qg/ (bilan du député). Aucun autre accès réseau : tout vient des fichiers publics du site.
window.FSEAssemblee = (function () {
    const LIBELLE_VOTE = { pour: 'Pour', contre: 'Contre', abstention: 'Abstention' };
    const STATUTS_TEXTES = {
        published: 'En cours',
        adopted: 'Adopté',
        adopted_with_amendments: 'Adopté (amendé)',
        adopted_referendum: 'Adopté (référendum)',
        rejected_vote: 'Rejeté',
        scheduled: 'Programmé',
        adjourned: 'Ajourné'
    };
    const TYPES_TEXTES = { ppl: 'Proposition de loi', pplc: 'Proposition de loi constitutionnelle' };

    function normaliser(texte) {
        return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    // Clé de comparaison des noms : sans accents, sans espaces ni ponctuation.
    // « Ur lover R.zd ✗0 » (L'Hémicycle) et « Ur lover R.zd X0 » (fiche du site) donnent la même clé.
    function cleNom(texte) {
        return normaliser(texte).replace(/[^a-z0-9]/g, '');
    }

    function slug(texte) {
        return cleNom(texte) || 'depute';
    }

    function initiales(nom) {
        return String(nom || '').trim().split(/\s+/).map(m => m[0]).join('').slice(0, 2).toUpperCase() || '?';
    }

    // Une date sans heure (« 2027-01-31 ») est lue à midi pour éviter tout décalage de fuseau horaire.
    function versDate(iso) {
        if (!iso) return null;
        const s = String(iso);
        const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T12:00:00' : s);
        return isNaN(d) ? null : d;
    }

    function dateFr(iso) {
        const d = versDate(iso);
        if (!d) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        } catch (e) {
            return d.toLocaleDateString('fr-FR');
        }
    }

    function dateCourte(iso) {
        const d = versDate(iso);
        if (!d) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
        } catch (e) {
            return dateFr(iso);
        }
    }

    function aujourdHuiIso() {
        const d = new Date();
        const p = n => (n < 10 ? '0' : '') + n;
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    function pourcent(n, total) {
        return total > 0 ? Math.round((n / total) * 100) : 0;
    }

    function libelleStatut(statut) {
        if (!statut) return 'Statut inconnu';
        return STATUTS_TEXTES[statut] || statut.charAt(0).toUpperCase() + statut.slice(1).replace(/_/g, ' ');
    }

    function libelleType(type) {
        return TYPES_TEXTES[type] || String(type || 'Texte').toUpperCase();
    }

    // Position majoritaire d'un groupe (ou d'un scrutin) : null en cas d'égalité ou sans vote exprimé.
    function majorite(compte) {
        const entrees = [['pour', compte.pour || 0], ['contre', compte.contre || 0], ['abstention', compte.abstention || 0]];
        const max = Math.max(...entrees.map(e => e[1]));
        if (max <= 0) return null;
        const gagnants = entrees.filter(e => e[1] === max);
        return gagnants.length === 1 ? gagnants[0][0] : null;
    }

    // Calcule tous les chiffres de l'Assemblée à partir des deux fichiers.
    function analyser(votes, chambre) {
        const bruts = Array.isArray(votes && votes.scrutins) ? votes.scrutins : [];
        const scrutinsTous = bruts.map(s => {
            const r = s.resultat || {};
            const bulletins = (Array.isArray(s.bulletins) ? s.bulletins : [])
                .filter(b => b && b.nom && LIBELLE_VOTE[b.vote])
                .map(b => ({ nom: b.nom, sigle: b.sigle || 'NI', vote: b.vote }));
            const compteGroupe = {};
            const parCle = new Map();
            bulletins.forEach(b => {
                const sig = b.sigle || 'NI';
                if (!compteGroupe[sig]) compteGroupe[sig] = { pour: 0, contre: 0, abstention: 0 };
                compteGroupe[sig][b.vote]++;
                parCle.set(cleNom(b.nom), b);
            });
            const positions = {};
            Object.keys(compteGroupe).forEach(sig => { positions[sig] = majorite(compteGroupe[sig]); });
            const listingGroupes = Array.isArray(s.groupes) ? s.groupes : [];
            const sieges = listingGroupes.reduce((n, g) => n + (Number(g.pour) || 0) + (Number(g.contre) || 0) + (Number(g.abstention) || 0) + (Number(g.absents) || 0), 0);
            const secBrut = s.sec || {};
            const secCompte = { pour: Number(secBrut.pour) || 0, contre: Number(secBrut.contre) || 0, abstention: Number(secBrut.abstention) || 0 };
            return {
                id: s.id,
                date: s.date || null,
                jour: String(s.date || '').slice(0, 10),
                titre: s.titre || 'Scrutin',
                objet: s.objet || '',
                type: s.type || 'autre',
                seance: s.seance || '',
                texte: s.texte || null,
                resultat: {
                    pour: Number(r.pour) || 0,
                    contre: Number(r.contre) || 0,
                    abstentions: Number(r.abstentions) || 0,
                    exprimes: Number(r.exprimes) || 0,
                    votants: Number(r.votants) || 0,
                    requis: Number(r.requis) || 0,
                    adopte: !!r.adopte,
                    regle: r.regle || '',
                    inscrits: Number(r.inscrits) || sieges || bulletins.length
                },
                groupes: listingGroupes,
                compteGroupe,
                positions,
                bulletins,
                parCle,
                sec: { ...secCompte, votes: Array.isArray(secBrut.votes) ? secBrut.votes : [], majorite: majorite(secCompte) },
                votants: (Number(r.pour) || 0) + (Number(r.contre) || 0) + (Number(r.abstentions) || 0),
                exprimes: Number(r.exprimes) || ((Number(r.pour) || 0) + (Number(r.contre) || 0)),
                sieges: sieges || bulletins.length
            };
        }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

        // Début de la législature : date de mandat la plus fréquente parmi les députés en poste.
        const parDate = new Map();
        ((chambre && chambre.deputes) || []).forEach(d => {
            const j = String(d.depuis || '').slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(j)) parDate.set(j, (parDate.get(j) || 0) + 1);
        });
        let debutLegislature = null, meilleur = 0;
        parDate.forEach((n, j) => { if (n > meilleur || (n === meilleur && debutLegislature && j > debutLegislature)) { meilleur = n; debutLegislature = j; } });
        const scrutins = debutLegislature ? scrutinsTous.filter(s => s.jour >= debutLegislature) : scrutinsTous.slice();

        // ----- Groupes -----
        const groupesBruts = Array.isArray(chambre && chambre.groupes) ? chambre.groupes : [];
        const couleurParSigle = {};
        groupesBruts.forEach(g => { couleurParSigle[g.sigle] = g.couleur || '#64748B'; });
        const groupes = groupesBruts.map(g => {
            let cohSomme = 0, cohNb = 0, exprTotal = 0, siegesTotal = 0, avecVotes = 0;
            scrutins.forEach(s => {
                const c = s.compteGroupe[g.sigle];
                const sg = s.groupes.find(x => x.sigle === g.sigle);
                if (sg) {
                    exprTotal += (Number(sg.pour) || 0) + (Number(sg.contre) || 0) + (Number(sg.abstention) || 0);
                    siegesTotal += (Number(sg.pour) || 0) + (Number(sg.contre) || 0) + (Number(sg.abstention) || 0) + (Number(sg.absents) || 0);
                }
                if (!c) return;
                const total = c.pour + c.contre + c.abstention;
                if (!total) return;
                avecVotes++;
                cohSomme += (Math.max(c.pour, c.contre, c.abstention) / total) * 100;
                cohNb++;
            });
            return {
                id: g.id,
                sigle: g.sigle,
                nom: g.nom || g.sigle,
                couleur: g.couleur || '#64748B',
                description: g.description || '',
                president: g.president || null,
                sieges: Number(g.sieges) || 0,
                cohesion: cohNb ? Math.round(cohSomme / cohNb) : null,
                participation: siegesTotal ? pourcent(exprTotal, siegesTotal) : null,
                scrutinsAvecVotes: avecVotes
            };
        });
        const groupeParSigle = new Map(groupes.map(g => [g.sigle, g]));
        // Ordre politique officiel des groupes (gauche → droite), donné par l'API dans votes.json (groupes[].ordre).
        const ordreGroupes = new Map();
        ((votes && votes.groupes) || []).forEach(g => {
            const sig = String((g && g.sigle) || '').toUpperCase();
            if (sig && Number.isFinite(Number(g.ordre))) ordreGroupes.set(sig, Number(g.ordre));
        });

        // ----- Députés : ceux en poste + ceux qui ont voté pendant la législature sans être en poste aujourd'hui -----
        const actuels = Array.isArray(chambre && chambre.deputes) ? chambre.deputes : [];
        const deputes = actuels.map(d => ({
            id: d.id ?? null,
            nom: d.nom,
            slug: slug(d.nom),
            groupe: d.groupe || 'NI',
            president: !!d.president,
            bio: d.bio || '',
            depuis: d.depuis || null,
            actif: d.actif !== false,
            initiales: d.initiales || initiales(d.nom),
            textes: []
        }));
        const clesActuelles = new Set(deputes.map(d => cleNom(d.nom)));
        const anciens = new Map();
        scrutins.slice().reverse().forEach(s => {
            s.bulletins.forEach(b => {
                const k = cleNom(b.nom);
                if (!k || clesActuelles.has(k)) return;
                if (!anciens.has(k)) {
                    anciens.set(k, {
                        id: null, nom: b.nom, slug: slug(b.nom), groupe: b.sigle || 'NI', president: false,
                        bio: '', depuis: debutLegislature, actif: false, initiales: initiales(b.nom), textes: []
                    });
                }
                anciens.get(k).groupe = b.sigle || 'NI';
            });
        });
        anciens.forEach((d, k) => { if (!clesActuelles.has(k)) deputes.push(d); });
        // Slugs uniques pour les liens directs (#depute-<slug>)
        const slugsVus = new Set();
        deputes.forEach(d => {
            let s = d.slug, n = 2;
            while (slugsVus.has(s)) s = d.slug + '-' + (n++);
            d.slug = s;
            slugsVus.add(s);
        });

        const textes = (Array.isArray(chambre && chambre.textes) ? chambre.textes : []).map(t => ({
            ...t,
            pdf: t.pdf ? (/^https?:/i.test(t.pdf) ? t.pdf : 'https://assemblee.hemicycle.org' + t.pdf) : null,
            statutLibelle: libelleStatut(t.statut),
            typeLibelle: libelleType(t.type),
            couleurGroupe: couleurParSigle[t.auteurGroupe] || '#64748B'
        }));

        // Votes de chaque député pendant la législature + statistiques
        const votesParCle = new Map();
        scrutins.forEach(s => {
            s.bulletins.forEach(b => {
                const k = cleNom(b.nom);
                if (!votesParCle.has(k)) votesParCle.set(k, []);
                votesParCle.get(k).push({ s, vote: b.vote, sigle: b.sigle || 'NI' });
            });
        });

        deputes.forEach(d => {
            const k = cleNom(d.nom);
            const bulletins = (votesParCle.get(k) || []).slice().sort((a, b) => String(a.s.date || '').localeCompare(String(b.s.date || '')));
            const premier = bulletins.length ? bulletins[0].s.jour : null;
            const dernier = bulletins.length ? bulletins[bulletins.length - 1].s.jour : null;
            const debut = (d.depuis && /^\d{4}-\d{2}-\d{2}$/.test(d.depuis) && d.depuis > (debutLegislature || '')) ? d.depuis : (debutLegislature || premier);
            const fin = d.actif ? null : dernier;
            const periode = scrutins.filter(s => (!debut || s.jour >= debut) && (!fin || s.jour <= fin));

            let loyOk = 0, loyTotal = 0, secOk = 0, secTotal = 0;
            let nPour = 0, nContre = 0, nAbst = 0;
            const detail = bulletins.map(x => {
                if (x.vote === 'pour') nPour++;
                else if (x.vote === 'contre') nContre++;
                else if (x.vote === 'abstention') nAbst++;
                const posGroupe = x.s.positions[x.sigle] || null;
                const posSec = x.s.sec.majorite || null;
                const avecGroupe = posGroupe ? x.vote === posGroupe : null;
                const avecSec = posSec ? x.vote === posSec : null;
                if (avecGroupe !== null) { loyTotal++; if (avecGroupe) loyOk++; }
                if (avecSec !== null) { secTotal++; if (avecSec) secOk++; }
                return {
                    scrutin: x.s,
                    vote: x.vote,
                    sigle: x.sigle,
                    majoriteGroupe: posGroupe,
                    majoriteSec: posSec,
                    avecGroupe,
                    avecSec
                };
            }).reverse();

            const exprimes = bulletins.length;
            d.periodeDebut = debut || null;
            d.periodeFin = fin || (scrutins.length ? scrutins[0].jour : null);
            d.scrutinsPeriode = periode.length;
            d.exprimes = exprimes;
            d.pour = nPour;
            d.contre = nContre;
            d.abstention = nAbst;
            d.nonVotes = Math.max(0, periode.length - exprimes);
            d.participation = periode.length ? pourcent(exprimes, periode.length) : null;
            d.loyaute = (d.groupe !== 'NI' && loyTotal) ? pourcent(loyOk, loyTotal) : null;
            d.accordSec = secTotal ? pourcent(secOk, secTotal) : null;
            d.votesDetail = detail;
            d.couleur = couleurParSigle[d.groupe] || '#64748B';
            d.groupeNom = (groupeParSigle.get(d.groupe) || {}).nom || d.groupe;
            d.textes = textes.filter(t => t.auteur && cleNom(t.auteur) === k);
        });

        // Les députés en poste d'abord (ordre des groupes puis nom), les anciens à la fin
        const deputesTries = deputes.slice().sort((a, b) => {
            if (a.actif !== b.actif) return a.actif ? -1 : 1;
            const ga = groupes.findIndex(g => g.sigle === a.groupe);
            const gb = groupes.findIndex(g => g.sigle === b.groupe);
            return (ga - gb) || (Number(b.president) - Number(a.president)) || a.nom.localeCompare(b.nom, 'fr');
        });

        // ----- Classements -----
        const MIN_VOTES = 5;
        const classables = deputesTries.filter(d => d.actif && d.exprimes >= MIN_VOTES);
        const classementPresence = classables.slice()
            .sort((a, b) => (b.participation - a.participation) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
        const classementLoyaute = classables.filter(d => d.groupe !== 'NI' && d.loyaute !== null).slice()
            .sort((a, b) => (b.loyaute - a.loyaute) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
        const classementAccordSec = classables.filter(d => d.groupe !== 'SEC' && d.accordSec !== null).slice()
            .sort((a, b) => (b.accordSec - a.accordSec) || (b.exprimes - a.exprimes) || a.nom.localeCompare(b.nom, 'fr'));
        const classementCohesion = groupes.filter(g => g.sigle !== 'NI' && g.cohesion !== null).slice()
            .sort((a, b) => (b.cohesion - a.cohesion) || (b.sieges - a.sieges) || a.sigle.localeCompare(b.sigle));
        const scrutinsSerres = scrutins.slice()
            .sort((a, b) => (Math.abs(a.resultat.pour - a.resultat.contre) - Math.abs(b.resultat.pour - b.resultat.contre)) || String(b.date || '').localeCompare(String(a.date || '')));

        // ----- Chiffres clés de la législature -----
        const exprTotal = scrutins.reduce((n, s) => n + s.votants, 0);
        const siegesTotal = scrutins.reduce((n, s) => n + s.sieges, 0);
        const nonInscrits = groupes.filter(g => g.sigle === 'NI').reduce((n, g) => n + g.sieges, 0);
        const stats = {
            nbDeputes: actuels.length,
            nbGroupes: groupes.filter(g => g.sigle !== 'NI').length,
            nbNonInscrits: nonInscrits,
            nbScrutins: scrutins.length,
            nbTextes: textes.length,
            nbTextesFse: textes.filter(t => t.auteurGroupe === 'SEC').length,
            participationMoyenne: siegesTotal ? pourcent(exprTotal, siegesTotal) : null,
            deputesAyantVote: deputesTries.filter(d => d.actif && d.exprimes > 0).length,
            derniereDate: scrutins.length ? scrutins[0].date : null
        };

        const deputeParSlug = new Map(deputesTries.map(d => [d.slug, d]));
        const deputeParCle = new Map(deputesTries.map(d => [cleNom(d.nom), d]));
        const scrutinParId = new Map(scrutinsTous.map(s => [s.id, s]));

        return {
            source: { votes: (votes && votes.genere) || null, chambre: (chambre && chambre.genere) || null },
            legislature: { nom: (chambre && chambre.legislature) || 'Assemblée', debut: debutLegislature },
            scrutins,
            scrutinsTous,
            scrutinsSerres,
            groupes,
            groupeParSigle,
            ordreGroupes,
            deputes: deputesTries,
            deputeParSlug,
            deputeParCle,
            textes,
            scrutinParId,
            classements: {
                minVotes: MIN_VOTES,
                presence: classementPresence,
                loyaute: classementLoyaute,
                accordSec: classementAccordSec,
                cohesion: classementCohesion,
                scrutinsSerres
            },
            stats,
            libelleStatut,
            libelleType
        };
    }

    let chargement = null;

    // Charge votes.json + chambre.json (une seule fois par page) et renvoie { votes, chambre, modele }.
    function charger() {
        if (chargement) return chargement;
        const lire = url => fetch(url).then(rep => {
            if (!rep.ok) throw new Error('HTTP ' + rep.status + ' ' + url);
            return rep.json();
        });
        chargement = Promise.all([lire('/votes.json'), lire('/chambre.json')])
            .then(([votes, chambre]) => ({ votes, chambre, modele: analyser(votes, chambre) }))
            .catch(e => { chargement = null; throw e; });
        return chargement;
    }

    // Retrouve les députés cités dans un texte (nom complet ou morceau de nom d'au moins 3 lettres).
    function deputesDeLaQuestion(modele, question) {
        const q = normaliser(question);
        const qCle = cleNom(question);
        const trouves = [];
        modele.deputes.forEach(d => {
            const nom = normaliser(d.nom);
            const cle = cleNom(d.nom);
            if (!cle || cle.length < 3) return;
            let ok = cle.length >= 4 && qCle.includes(cle);
            if (!ok) {
                // Morceaux du nom (prénom ou pseudo) : « fares », « spaghetti », « xaltoy »…
                ok = nom.split(/[^a-z0-9]+/).filter(m => m.length >= 3).some(m => new RegExp('(^|[^a-z0-9])' + m + '([^a-z0-9]|$)').test(q));
            }
            if (ok) trouves.push({ depute: d, longueur: cle.length });
        });
        return trouves.sort((a, b) => b.longueur - a.longueur).map(x => x.depute);
    }

    // Retrouve les scrutins qui correspondent aux mots de la question (titre, objet, numéro de texte, séance).
    function scrutinsDeLaQuestion(modele, question, liste) {
        const q = normaliser(question);
        const arret = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et', 'ou', 'sur', 'pour', 'contre', 'dans', 'par', 'avec', 'qui', 'que', 'quoi', 'comment', 'combien', 'quel', 'quelle', 'quels', 'quelles', 'est', 'sont', 'a', 'ont', 'ete', 'voter', 'vote', 'votes', 'scrutin', 'scrutins', 'texte', 'textes', 'loi', 'proposition', 'proposition', 'ppl', 'resultat', 'resultats', 'dernier', 'derniers', 'derniere', 'dernieres', 'assemblée', 'assemblee', 'deputes', 'depute', 'groupe', 'sec', 'fse', 'hemicycle', 'sur', 'lui', 'elle', 'ils', 'elles', 'son', 'sa', 'ses', 'ce', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'pas', 'plus', 'moins', 'tres', 'bien', 'tout', 'tous', 'toute', 'toutes', 'fait', 'faire', 'quelqu', 'quels', 'donne', 'donner', 'montre', 'montrer', 'dis', 'dire', 'savoir', 'veux', 'voudrais']);
        const mots = q.split(/[^a-z0-9]+/).filter(m => m.length >= 3 && !arret.has(m));
        const source = Array.isArray(liste) ? liste : modele.scrutinsTous;
        const resultats = [];
        source.forEach(s => {
            const texte = normaliser([s.titre, s.objet, s.seance, s.texte && s.texte.numero, s.texte && s.texte.titre, s.jour, s.type].filter(Boolean).join(' '));
            const texteCle = cleNom(texte);
            let score = 0;
            const motsTrouves = [];
            mots.forEach(m => {
                if (texteCle.includes(m.replace(/[^a-z0-9]/g, '')) && m.replace(/[^a-z0-9]/g, '').length >= 3) {
                    score++;
                    motsTrouves.push(m);
                }
            });
            // Numéro de texte cité (« 2026-46 », « 202646 », « n°46 »)
            const num = s.texte && s.texte.numero ? String(s.texte.numero) : '';
            if (num) {
                const numCle = cleNom(num);
                const qNum = question.match(/(?:n\s*[°o]\s*|num[eé]ro\s*)?(\d{4}\s*[-–]\s*\d{1,3})/i) || question.match(/\bn\s*[°o]\s*(\d{1,3})\b/i);
                if (qNum) {
                    const cite = cleNom(qNum[0]);
                    if (cite && (numCle === cite || numCle.endsWith(cite))) { score += 3; motsTrouves.push(num); }
                }
                if (cleNom(question).includes(numCle)) score += 3;
            }
            if (mots.length && score > 0) resultats.push({ scrutin: s, score, motsTrouves });
        });
        return resultats.sort((a, b) => (b.score - a.score) || String(b.scrutin.date || '').localeCompare(String(a.scrutin.date || '')));
    }

    // ----- Hémicycle : calcul des sièges partagé par /assemblee/ (SVG) et /studio/ (affiche) -----
    // Rayons des cinq rangs, du plus extérieur au plus proche du centre (en unités du dessin).
    const RANGS_HEMICYCLE = [236, 192, 148, 104, 60];

    // Effectifs des groupes au moment d'un scrutin (s.groupes), avec repli sur les effectifs actuels du modèle.
    // Renvoie [{ sigle, sieges }] triés de gauche à droite selon l'ordre politique officiel de l'API
    // (votes.json, groupes[].ordre) ; un groupe sans ordre connu garde son ordre d'arrivée, et NI passe en dernier.
    function effectifsScrutin(scrutin, modele) {
        const source = scrutin && Array.isArray(scrutin.groupes) && scrutin.groupes.length
            ? scrutin.groupes
            : (((modele && modele.groupes) || []).map(g => ({ sigle: g.sigle, sieges: g.sieges })));
        const ordre = (modele && modele.ordreGroupes) || new Map();
        return source.map((g, i) => {
            const cle = String(g.sigle || '').toUpperCase();
            return {
                sigle: g.sigle,
                sieges: g.sieges !== undefined
                    ? (Number(g.sieges) || 0)
                    : (Number(g.pour) || 0) + (Number(g.contre) || 0) + (Number(g.abstention) || 0) + (Number(g.absents) || 0),
                rang: ordre.has(cle) ? ordre.get(cle) : (cle === 'NI' ? 900 : 500 + i),
                i: i
            };
        }).sort((a, b) => (a.rang - b.rang) || (a.i - b.i)).map(x => ({ sigle: x.sigle, sieges: x.sieges }));
    }

    // Sièges de l'hémicycle : positions (x, y) des sièges, de gauche à droite sur tout l'arc.
    // Les groupes se succèdent de gauche à droite dans l'ordre de `effectifs` (ordre politique officiel de
    // l'API : IC, SEC, DH, LA, RPF, IRL, UM, puis NI) : chaque groupe occupe une part continue de l'arc,
    // sur tous les rangs (comme sur le site de L'Hémicycle).
    // `effectifs` : liste [{ sigle, sieges }] dans l'ordre des groupes (chaque siège reçoit le sigle de son groupe).
    // `options` : cx, cy (centre du demi-cercle) et echelle (le tableau de bord utilise 1, l'affiche du Studio 0,86).
    function hemicycle(effectifs, options) {
        const o = options || {};
        const cx = Number(o.cx) || 0;
        const cy = Number(o.cy) || 0;
        const echelle = o.echelle === undefined ? 1 : (Number(o.echelle) || 0);
        const groupes = (Array.isArray(effectifs) ? effectifs : []).map(g => ({
            sigle: g && g.sigle !== undefined ? g.sigle : null,
            sieges: Math.max(0, Math.floor(Number(g && g.sieges) || 0))
        }));
        const total = groupes.reduce((n, g) => n + g.sieges, 0);
        if (!total) return [];
        const totalPoids = RANGS_HEMICYCLE.reduce((a, b) => a + b, 0);
        const compte = RANGS_HEMICYCLE.map(r => Math.max(1, Math.round(total * r / totalPoids)));
        let diff = total - compte.reduce((a, b) => a + b, 0), k = 0;
        while (diff !== 0 && k < 100) {
            const i = k % RANGS_HEMICYCLE.length;
            if (diff > 0) { compte[i]++; diff--; }
            else if (compte[i] > 1) { compte[i]--; diff++; }
            k++;
        }
        // Positions de tous les sièges, avec leur angle (π à gauche, 0 à droite).
        const bruts = [];
        RANGS_HEMICYCLE.forEach((r, ri) => {
            const n = compte[ri];
            for (let j = 0; j < n && bruts.length < total; j++) {
                const angle = Math.PI - (Math.PI * (j + 0.5) / n);
                bruts.push({
                    angle: angle,
                    rayon: r,
                    x: cx + r * echelle * Math.cos(angle),
                    y: cy - r * echelle * Math.sin(angle)
                });
            }
        });
        // Tri de gauche à droite sur tout l'arc : chaque groupe prend les sièges suivants, tous rangs confondus.
        bruts.sort((a, b) => (b.angle - a.angle) || (b.rayon - a.rayon));
        const sieges = bruts.map(b => ({ x: b.x, y: b.y, sigle: null }));
        let idx = 0;
        groupes.forEach(g => {
            for (let i = 0; i < g.sieges && idx < sieges.length; i++, idx++) sieges[idx].sigle = g.sigle;
        });
        return sieges;
    }

    // ----- Arc « camembert » du tableau de bord (/assemblee/) -----
    // Reprend l'arc de l'accueil (« Répartition par groupe ») : mêmes cotes (dessin 600×350, centre 300/350,
    // rayons 280 et 140), une part continue par groupe, de gauche à droite dans l'ordre de la liste.
    // `effectifs` : liste [{ sigle, sieges }] ; `options` : cx, cy, exterieur, interieur (par défaut ARC_CADRE).
    // Renvoie [{ sigle, nb, trace }] : `trace` est le contour SVG de la part (secteur du demi-anneau).
    // ARC_CADRE donne aussi le cadre du dessin (largeur, hauteur) et le centre, pour tracer le SVG et son texte.
    const ARC_CADRE = { largeur: 600, hauteur: 350, cx: 300, cy: 350, exterieur: 280, interieur: 140 };

    function arcGroupes(effectifs, options) {
        const o = options || {};
        const cx = o.cx === undefined ? ARC_CADRE.cx : Number(o.cx) || 0;
        const cy = o.cy === undefined ? ARC_CADRE.cy : Number(o.cy) || 0;
        const re = o.exterieur === undefined ? ARC_CADRE.exterieur : Number(o.exterieur) || 0;
        const ri = o.interieur === undefined ? ARC_CADRE.interieur : Number(o.interieur) || 0;
        const groupes = (Array.isArray(effectifs) ? effectifs : []).map(g => ({
            sigle: g && g.sigle !== undefined && g.sigle !== null ? String(g.sigle) : 'NI',
            sieges: Math.max(0, Math.floor(Number(g && g.sieges) || 0))
        }));
        const total = groupes.reduce((n, g) => n + g.sieges, 0);
        const parts = [];
        if (!total || re <= 0 || ri <= 0 || ri >= re) return parts;
        const grace = n => Math.round(n * 100) / 100;
        let angle = -Math.PI;
        groupes.forEach(g => {
            if (!g.sieges) return;
            const fin = angle + Math.PI * g.sieges / total;
            const grand = (fin - angle) > Math.PI ? 1 : 0;
            const a = { x: cx + re * Math.cos(angle), y: cy + re * Math.sin(angle) };
            const b = { x: cx + re * Math.cos(fin), y: cy + re * Math.sin(fin) };
            const c = { x: cx + ri * Math.cos(fin), y: cy + ri * Math.sin(fin) };
            const d = { x: cx + ri * Math.cos(angle), y: cy + ri * Math.sin(angle) };
            parts.push({
                sigle: g.sigle,
                nb: g.sieges,
                trace: 'M ' + grace(a.x) + ' ' + grace(a.y)
                    + ' A ' + grace(re) + ' ' + grace(re) + ' 0 ' + grand + ' 1 ' + grace(b.x) + ' ' + grace(b.y)
                    + ' L ' + grace(c.x) + ' ' + grace(c.y)
                    + ' A ' + grace(ri) + ' ' + grace(ri) + ' 0 ' + grand + ' 0 ' + grace(d.x) + ' ' + grace(d.y) + ' Z'
            });
            angle = fin;
        });
        return parts;
    }

    // ----- Bilan de député et badges : règles partagées par /qg/ et le profil public (/profil/) -----
    const SEUIL_ASSIDUITE = 80;
    const SEUIL_LOYALTE = 90;

    // Tuiles du bilan d'un député et rang aux classements (participation, accord avec le SEC).
    // Renvoie { tuiles: [{ val, lib, sub }], rangs: [texte] }.
    function bilanDepute(d, modele) {
        const tuiles = [];
        if (!d) return { tuiles, rangs: [] };
        tuiles.push({
            val: d.participation === null ? '—' : d.participation + ' %', lib: 'Participation',
            sub: d.exprimes + ' vote' + (d.exprimes > 1 ? 's' : '') + ' sur ' + d.scrutinsPeriode + ' scrutin' + (d.scrutinsPeriode > 1 ? 's' : '')
        });
        tuiles.push({ val: String(d.nonVotes), lib: 'Scrutins sans vote', sub: 'ni pour, ni contre, ni abstention' });
        if (d.groupe !== 'NI') tuiles.push({ val: d.loyaute === null ? '—' : d.loyaute + ' %', lib: 'Loyauté au groupe', sub: 'comme la majorité du groupe' });
        if (d.groupe !== 'SEC') tuiles.push({ val: d.accordSec === null ? '—' : d.accordSec + ' %', lib: 'Accord avec le SEC', sub: 'comme la majorité du SEC' });
        const rangs = [];
        const classements = (modele && modele.classements) || {};
        const presence = Array.isArray(classements.presence) ? classements.presence : [];
        const accord = Array.isArray(classements.accordSec) ? classements.accordSec : [];
        const iP = presence.findIndex(x => x.slug === d.slug);
        if (iP >= 0) rangs.push((iP + 1) + (iP === 0 ? 'er' : 'e') + ' sur ' + presence.length + ' pour la participation');
        const iS = accord.findIndex(x => x.slug === d.slug);
        if (iS >= 0) rangs.push((iS + 1) + (iS === 0 ? 'er' : 'e') + ' sur ' + accord.length + ' pour l’accord avec le SEC');
        return { tuiles, rangs };
    }

    // Badges de député : { ok, emoji, nom, desc, vers, lienTxt }.
    // Le QG affiche les deux (obtenus ou non) ; le profil public n'affiche que ceux qui sont obtenus.
    function badgesDepute(d) {
        return [
            {
                emoji: '🏛️', nom: 'Assidu·e à l’Assemblée',
                ok: !!(d && d.actif && d.participation !== null && d.participation >= SEUIL_ASSIDUITE),
                desc: !d ? 'Réservé aux députés dont la fiche officielle est reliée au compte.'
                    : d.participation === null ? 'Aucune donnée de participation pour le moment.'
                    : 'Voter à au moins ' + SEUIL_ASSIDUITE + ' % des scrutins (actuellement ' + d.participation + ' %).',
                vers: d ? '/assemblee/#depute-' + d.slug : '/assemblee/', lienTxt: 'Voir l’Assemblée en chiffres'
            },
            {
                emoji: '🤝', nom: 'Fidèle à sa ligne',
                ok: !!(d && d.groupe !== 'NI' && d.loyaute !== null && d.loyaute >= SEUIL_LOYALTE),
                desc: !d ? 'Réservé aux députés dont la fiche officielle est reliée au compte.'
                    : d.groupe === 'NI' ? 'Les non-inscrits n’ont pas de ligne de groupe.'
                    : 'Voter comme son groupe dans au moins ' + SEUIL_LOYALTE + ' % des cas (actuellement ' + (d.loyaute === null ? '—' : d.loyaute + ' %') + ').',
                vers: d ? '/assemblee/#depute-' + d.slug : '/assemblee/', lienTxt: 'Voir l’Assemblée en chiffres'
            }
        ];
    }

    return { LIBELLE_VOTE, normaliser, cleNom, slug, initiales, dateFr, dateCourte, aujourdHuiIso, pourcent, libelleStatut, libelleType, analyser, charger, deputesDeLaQuestion, scrutinsDeLaQuestion, effectifsScrutin, hemicycle, arcGroupes, ARC_CADRE, SEUIL_ASSIDUITE, SEUIL_LOYALTE, bilanDepute, badgesDepute };
})();

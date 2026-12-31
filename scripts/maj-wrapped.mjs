// ===== PRÉPARE wrapped.json : LE RÉCAP DE L'ANNÉE 2026 DE LA FSE =====
// Usage : node scripts/maj-wrapped.mjs
// Lit les API publiques de L'Hémicycle (Assemblée et Parti) et les fichiers locaux
// votes.json et chambre.json, puis écrit wrapped.json à la racine du site.
// Le fichier sert à la page /wrapped/ (récap « story » de l'année).
// Il n'est réécrit que si les données ont changé (la date de génération n'est pas comparée).
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const API_ASSEMBLEE = 'https://assemblee.hemicycle.org/api/v1';
const API_PARTI = 'https://parti.hemicycle.org/api/v1/public';
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = path.join(RACINE, 'wrapped.json');
const ANNEE = 2026;

async function api(url) {
    const rep = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'FSE-site (maj-wrapped)' }
    });
    if (!rep.ok) throw new Error(`HTTP ${rep.status} sur ${url}`);
    return rep.json();
}

const propre = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const jour = t => (t ? String(t).slice(0, 10) : null);
const arrondi = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateFr = iso => {
    if (!iso) return '';
    const [a, m, j] = iso.split('-').map(Number);
    return `${j} ${MOIS[m - 1]} ${a}`;
};

// N'écrit le fichier que si les données ont changé (la date de génération n'est pas comparée)
async function enregistrer(donnees) {
    let ancien = null;
    try { ancien = JSON.parse(await readFile(FICHIER, 'utf8')); } catch (e) {}
    let ancienSansDate = '';
    if (ancien && typeof ancien === 'object') {
        const { genere, ...reste } = ancien;
        ancienSansDate = JSON.stringify(reste);
    }
    if (ancienSansDate === JSON.stringify(donnees)) {
        console.log('wrapped.json : aucun changement.');
        return;
    }
    await writeFile(FICHIER, JSON.stringify({ ...donnees, genere: new Date().toISOString() }, null, 2) + '\n');
    console.log('wrapped.json écrit.');
}

// Nom lisible d'un président de groupe (certains comptes sont anonymisés par l'API)
const presidentLisible = t => {
    const nom = propre(t);
    return nom && !/^Utilisateur anonymis/i.test(nom) ? nom : null;
};

async function main() {
    const votes = JSON.parse(await readFile(path.join(RACINE, 'votes.json'), 'utf8'));
    const chambre = JSON.parse(await readFile(path.join(RACINE, 'chambre.json'), 'utf8'));

    // ----- Lecture des API publiques -----
    const [legislaturesBrutes, repBills, repElections, repPartis] = await Promise.all([
        api(`${API_ASSEMBLEE}/legislatures-publiques`),
        api(`${API_ASSEMBLEE}/bills?limit=50&page=1`),
        api(`${API_ASSEMBLEE}/elections`),
        api(`${API_PARTI}/partis`)
    ]);
    const legislatures = (Array.isArray(legislaturesBrutes) ? legislaturesBrutes : []).slice().sort((a, b) => String(a.startsOn).localeCompare(String(b.startsOn)));
    const bills = (repBills.data && repBills.data.data) || [];
    const elections = (Array.isArray(repElections.data) ? repElections.data : []);
    const partisBruts = (Array.isArray(repPartis.data) ? repPartis.data : []);

    const [groupesParLeg, partisDetail, electionLegBrute] = await Promise.all([
        Promise.all(legislatures.map(l => api(`${API_ASSEMBLEE}/groups?legislature=${l.id}`))),
        Promise.all(partisBruts.map(p => api(`${API_PARTI}/partis/${p.slug}`))),
        (async () => {
            const cible = elections.find(e => /l[ée]gislatives/i.test(e.title || '') && e.resultsPublished) || elections[0];
            if (!cible) return null;
            return api(`${API_ASSEMBLEE}/elections/${cible.slug}`);
        })()
    ]);
    const partis = partisDetail.map(r => (r && r.data) || r).filter(Boolean);
    const groupesApi = new Map();
    legislatures.forEach((l, i) => {
        const g = Array.isArray(groupesParLeg[i]) ? groupesParLeg[i] : [];
        groupesApi.set(l.id, g);
    });

    // ================================================================
    // 1. LA FSE (parti, adhérents, députés, congrès)
    // ================================================================
    const fseParti = partis.find(p => p.slug === 'federation-socialiste-et-ecologiste') || partis.find(p => p.acronym === 'FSE');
    if (!fseParti) throw new Error('Parti FSE introuvable dans l’API Parti');

    const classement = partis
        .filter(p => Number.isFinite(p.memberCount))
        .map(p => ({
            sigle: propre(p.acronym),
            nom: propre(p.name),
            adherents: p.memberCount,
            couleur: propre(p.color) || null,
            nous: p.slug === fseParti.slug
        }))
        .sort((a, b) => (b.adherents - a.adherents) || a.sigle.localeCompare(b.sigle));
    const totalAdherents = classement.reduce((n, p) => n + p.adherents, 0);
    const rangFse = classement.findIndex(p => p.nous) + 1;

    const groupeLeg4 = groupesApi.get(4) || [];
    const groupeSecApi = groupeLeg4.find(g => String(g.acronym).toUpperCase() === 'SEC');
    const groupeSecChambre = (chambre.groupes || []).find(g => g.sigle === 'SEC');
    const membresSec = groupeSecApi ? (groupeSecApi.members || []) : [];
    const idsFse = new Set((fseParti.deputies || []).map(d => d.assembleeUserId));
    const membresFseAuSec = membresSec.filter(m => idsFse.has(m.id)).length;

    // Répartition des députés FSE dans les groupes de la IIIe législature
    const repartitionDeputes = [];
    for (const g of groupeLeg4) {
        const n = (g.members || []).filter(m => idsFse.has(m.id)).length;
        if (n > 0) repartitionDeputes.push({ sigle: propre(g.acronym), nom: propre(g.name), couleur: propre(g.color) || '#929292', n });
    }
    // Les députés FSE sans groupe (non-inscrits) ne figurent dans aucun groupe de l'API : on les compte à part
    const idsDansGroupes = new Set();
    for (const g of groupeLeg4) for (const m of (g.members || [])) idsDansGroupes.add(m.id);
    const sansGroupe = [...idsFse].filter(id => !idsDansGroupes.has(id)).length;
    if (sansGroupe > 0) repartitionDeputes.push({ sigle: 'NI', nom: 'Non inscrit', couleur: '#929292', n: sansGroupe });

    const posteDirection = (fseParti.organigram || [])
        .flatMap(o => o.posts || [])
        .find(p => p.isDirector);
    const premierSecretaire = posteDirection && posteDirection.holders && posteDirection.holders[0] && posteDirection.holders[0].user
        ? propre(posteDirection.holders[0].user.username)
        : null;

    // Élection directoriale de la FSE (celle de novembre 2026, close et gagnée)
    const electionsFse = (fseParti.elections || []).filter(e => e.status === 'clos' && e.results && (e.results.winners || []).length);
    const electionFseBrute = electionsFse.slice().sort((a, b) => String(a.closedAt).localeCompare(String(b.closedAt)))[0] || null;

    // ================================================================
    // 2. LES ÉLECTIONS DIRECTRORIALES DE TOUS LES PARTIS (novembre 2026)
    // ================================================================
    const scrutinsDirectoriaux = [];
    for (const p of partis) {
        for (const e of (p.elections || [])) {
            if (e.status !== 'clos' || !e.results) continue;
            const r = e.results;
            const exprimes = Number(r.cast) || 0;
            const bulletins = Number.isFinite(r.ballots) ? r.ballots : exprimes + (Number(r.blank) || 0);
            const blancs = Number.isFinite(r.blank) ? r.blank : Math.max(0, bulletins - exprimes);
            const candidats = (Array.isArray(r.options) ? r.options : [])
                .map(o => ({
                    nom: propre(o.label),
                    voix: Number(o.votes) || 0,
                    part: exprimes ? arrondi(100 * (Number(o.votes) || 0) / exprimes, 1) : 0,
                    elu: Array.isArray(r.winners) && r.winners.includes(o.id)
                }))
                .sort((a, b) => b.voix - a.voix || a.nom.localeCompare(b.nom, 'fr'));
            const elus = candidats.filter(c => c.elu);
            scrutinsDirectoriaux.push({
                parti: propre(p.acronym),
                nomParti: propre(p.name),
                couleur: propre(p.color) || '#888888',
                scrutinId: e.id,
                titre: propre(e.title),
                date: jour(e.closedAt),
                tour: e.round || 1,
                type: /partielle/i.test(e.title || '') ? 'partielle' : 'generale',
                electeurs: Number.isFinite(e.electorsCount) ? e.electorsCount : null,
                bulletins,
                exprimes,
                blancs,
                taux: e.electorsCount ? arrondi(100 * bulletins / e.electorsCount, 1) : null,
                candidats,
                elu: elus.map(c => c.nom).join(', ') || null,
                voixElu: elus.reduce((n, c) => n + c.voix, 0),
                secondTour: (e.round || 1) > 1
            });
        }
    }
    scrutinsDirectoriaux.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.scrutinId - b.scrutinId);

    // Une carte par parti : le scrutin gagnant principal, et le complément (2e tour ou partielle)
    const partisOrdre = partisBruts.map(p => propre(p.acronym));
    const parParti = partisOrdre.map(sigle => {
        const liste = scrutinsDirectoriaux.filter(s => s.parti === sigle);
        if (!liste.length) return null;
        const gagnants = liste.filter(s => s.elu);
        const principal = gagnants.find(s => s.type === 'generale' && !s.secondTour)
            || gagnants.find(s => s.type === 'generale')
            || gagnants[0]
            || liste[0];
        let complement = null;
        const partielle = gagnants.find(s => s.type === 'partielle');
        if (principal.secondTour) {
            const premierTour = liste.find(s => s.type === 'generale' && !s.secondTour);
            if (premierTour && premierTour.candidats.length >= 2) {
                const exaequo = premierTour.candidats[0].voix === premierTour.candidats[1].voix;
                complement = `1er tour : ${premierTour.candidats[0].voix}/${premierTour.exprimes}${exaequo ? ' (ex æquo)' : ''}`;
            }
        } else if (partielle) {
            complement = `partielle : ${partielle.elu} (${partielle.voixElu}/${partielle.exprimes})`;
        }
        const p = liste[0];
        return {
            parti: p.parti,
            nomParti: p.nomParti,
            couleur: p.couleur,
            elu: principal.elu,
            voix: principal.voixElu,
            exprimes: principal.exprimes,
            tour: principal.tour,
            secondTour: principal.secondTour,
            type: principal.type,
            date: principal.date,
            complement
        };
    }).filter(Boolean);

    const duelsUneVoix = scrutinsDirectoriaux
        .filter(s => s.elu && s.candidats.length >= 2)
        .map(s => ({
            parti: s.parti,
            nomParti: s.nomParti,
            couleur: s.couleur,
            gagnant: s.elu,
            voixGagnant: s.candidats[0].voix,
            perdant: s.candidats[1].nom,
            voixPerdant: s.candidats[1].voix,
            marge: s.candidats[0].voix - s.candidats[1].voix,
            secondTour: s.secondTour
        }))
        .filter(d => d.marge === 1);
    const unanimes = scrutinsDirectoriaux
        .filter(s => s.elu && s.candidats.some(c => c.elu && c.part === 100))
        .map(s => ({
            parti: s.parti,
            elu: s.elu,
            voix: s.voixElu,
            exprimes: s.exprimes,
            blancs: s.blancs,
            type: s.type
        }));
    const datesDirectoriales = [...new Set(scrutinsDirectoriaux.map(s => s.date))].sort();

    // ================================================================
    // 3. LES ÉLECTIONS LÉGISLATIVES DU 29 NOVEMBRE 2026
    // ================================================================
    const detailElection = electionLegBrute && (electionLegBrute.data || electionLegBrute);
    let legislatives = null;
    if (detailElection && detailElection.results) {
        const r = detailElection.results;
        const listesDetail = Array.isArray(detailElection.lists) ? detailElection.lists : [];
        const listes = (Array.isArray(r.lists) ? r.lists : []).map(lr => {
            const ld = listesDetail.find(x => x.id === lr.id) || {};
            const tete = ld.head && (ld.head.username || (ld.head.user && ld.head.user.username)) ? propre(ld.head.username || ld.head.user.username) : null;
            return {
                nom: propre(lr.name),
                sigle: propre(lr.acronym) || null,
                couleur: propre(lr.color) || '#888888',
                votes: lr.votes,
                pourcent: lr.percent,
                sieges: lr.seats,
                elus: lr.elected,
                vacants: lr.vacantSeats || 0,
                candidats: Array.isArray(ld.candidates) ? ld.candidates.length : 0,
                tete
            };
        });
        // Députés FSE actuels qui figuraient sur une liste
        const listeFse = listesDetail
            .map(ld => ({
                nom: propre(ld.name),
                elusFse: (ld.candidates || []).filter(c => c.elected && idsFse.has(c.user && c.user.id)).map(c => propre(c.user.username))
            }))
            .filter(x => x.elusFse.length);
        const tirages = (Array.isArray(r.draws) ? r.draws : []).map(d => ({
            listes: (d.lists || []).map(propre),
            gagnant: propre(d.winner)
        }));
        legislatives = {
            titre: propre(detailElection.title),
            date: jour(detailElection.proclaimedAt || detailElection.votingClosesAt),
            seats: r.seats,
            voters: r.voters,
            blank: r.blank,
            expressed: r.expressed,
            candidatsTotal: listesDetail.reduce((n, l) => n + (l.candidates ? l.candidates.length : 0), 0),
            elusTotal: r.lists ? r.lists.reduce((n, l) => n + (l.elected || 0), 0) : null,
            siegesVacants: r.lists ? r.lists.reduce((n, l) => n + (l.vacantSeats || 0), 0) : null,
            listes,
            tirage: tirages[0] || null,
            elusFse: listeFse[0] || null
        };
    }

    // ================================================================
    // 4. LES TROIS LÉGISLATURES ET LEURS GROUPES
    // ================================================================
    const scrutins = votes.scrutins || [];
    const dansLegislature = (s, l) => {
        const d = jour(s.date);
        const debut = l.startsOn || l.debut;
        const fin = l.endsOn || l.fin;
        return d && debut && fin && d >= debut && d <= fin;
    };

    const legislaturesRésumé = legislatures.map(l => {
        const groupesBruts = groupesApi.get(l.id) || [];
        let groupes = [];
        let autres = [];
        let note = '';
        let total = 0;

        if (l.isActive) {
            // IIIe législature : composition actuelle (chambre.json, groupes dans l'ordre officiel)
            groupes = (chambre.groupes || []).map(g => {
                const apiG = groupesBruts.find(x => String(x.acronym).toUpperCase() === g.sigle);
                return {
                    sigle: g.sigle,
                    nom: g.nom,
                    couleur: g.couleur || '#929292',
                    sieges: g.sieges,
                    president: presidentLisible(g.president) || (apiG && apiG.leader ? presidentLisible(apiG.leader.username) : null)
                };
            });
            total = groupes.reduce((n, g) => n + g.sieges, 0);
            note = `Composition actuelle (${total} députés en poste).`;
        } else {
            const scrutinsLeg = scrutins.filter(s => dansLegislature(s, l));
            if (scrutinsLeg.length) {
                // IIe législature : sièges aux derniers scrutins publiés (snapshots complets et cohérents)
                const derniereDate = scrutinsLeg.map(s => jour(s.date)).sort().pop();
                const derniers = scrutinsLeg.filter(s => jour(s.date) === derniereDate);
                const parSigle = new Map();
                for (const s of derniers) {
                    for (const g of s.groupes || []) {
                        const totalG = (g.pour || 0) + (g.contre || 0) + (g.abstention || 0) + (g.absents || 0);
                        if (totalG > 0) parSigle.set(g.sigle, totalG);
                    }
                }
                // Ordre officiel des groupes de la législature (API), non-inscrits en dernier
                const ordre = groupesBruts.slice().sort((a, b) => (Number(a.displayOrder) || 9999) - (Number(b.displayOrder) || 9999));
                for (const g of ordre) {
                    const sigle = propre(g.acronym);
                    if (!parSigle.has(sigle)) continue;
                    groupes.push({
                        sigle,
                        nom: propre(g.name),
                        couleur: propre(g.color) || '#929292',
                        sieges: parSigle.get(sigle),
                        president: g.leader ? presidentLisible(g.leader.username) : null
                    });
                }
                total = groupes.reduce((n, g) => n + g.sieges, 0);
                // Groupes présents dans la législature mais absents des derniers scrutins (créés ou disparus en cours de route)
                for (const g of ordre) {
                    const sigle = propre(g.acronym);
                    if (sigle === 'NI' || groupes.some(x => x.sigle === sigle)) continue;
                    const apparitions = scrutinsLeg
                        .map(s => ({ date: jour(s.date), g: (s.groupes || []).find(x => x.sigle === sigle) }))
                        .filter(x => x.g && ((x.g.pour || 0) + (x.g.contre || 0) + (x.g.abstention || 0) + (x.g.absents || 0)) > 0);
                    if (apparitions.length) {
                        const derniere = apparitions.map(a => a.date).sort().pop();
                        const sg = apparitions.find(a => a.date === derniere).g;
                        const nb = (sg.pour || 0) + (sg.contre || 0) + (sg.abstention || 0) + (sg.absents || 0);
                        autres.push({ sigle, nom: propre(g.name), couleur: propre(g.color) || '#929292', sieges: nb, quand: `derniers sièges au ${dateFr(derniere)}` });
                    } else if ((g.members || []).length) {
                        autres.push({ sigle, nom: propre(g.name), couleur: propre(g.color) || '#929292', sieges: g.members.length, quand: `créé le ${dateFr(jour(g.createdAt))}` });
                    }
                }
                note = `Aux scrutins du ${dateFr(derniereDate)} (${total} sièges).`;
            } else {
                // Ire législature : composition publiée par l'API (aucun scrutin publié en ligne)
                const ordre = groupesBruts.slice().sort((a, b) => (Number(a.displayOrder) || 9999) - (Number(b.displayOrder) || 9999));
                groupes = ordre.map(g => ({
                    sigle: propre(g.acronym),
                    nom: propre(g.name),
                    couleur: propre(g.color) || '#929292',
                    sieges: Array.isArray(g.members) && g.members.length ? g.members.length : (Number(g.memberCount) || 0),
                    president: g.leader ? presidentLisible(g.leader.username) : null
                }));
                total = groupes.reduce((n, g) => n + g.sieges, 0);
                note = `Composition publiée par l’API de L’Hémicycle (${total} membres, dont ${groupes.find(g => g.sigle === 'NI')?.sieges || 0} non-inscrits).`;
            }
        }

        const nbTextes = bills.filter(b => b.legislatureId === l.id).length;
        const nbScrutins = scrutins.filter(s => dansLegislature(s, l)).length;
        return {
            id: l.id,
            nom: propre(l.name),
            slug: propre(l.slug),
            debut: jour(l.startsOn),
            fin: jour(l.endsOn),
            active: !!l.isActive,
            description: propre(l.description),
            groupes,
            autres,
            total,
            nbGroupes: groupes.filter(g => g.sigle !== 'NI').length,
            nbNonInscrits: (groupes.find(g => g.sigle === 'NI') || {}).sieges || 0,
            nbTextes,
            nbScrutins,
            note
        };
    });

    const legIII = legislaturesRésumé.find(l => l.active) || legislaturesRésumé[legislaturesRésumé.length - 1];

    // ================================================================
    // 5. LES VOTES DE L'ANNÉE
    // ================================================================
    const res = s => s.resultat || {};
    const totalScrutins = scrutins.length;
    const adoptes = scrutins.filter(s => res(s).adopte).length;
    const rejetes = totalScrutins - adoptes;
    const bulletins = scrutins.reduce((n, s) => n + (res(s).votants || 0), 0);
    const totalPour = scrutins.reduce((n, s) => n + (res(s).pour || 0), 0);
    const totalContre = scrutins.reduce((n, s) => n + (res(s).contre || 0), 0);
    const totalAbst = scrutins.reduce((n, s) => n + (res(s).abstentions || 0), 0);
    const taux = scrutins.filter(s => res(s).inscrits).map(s => (res(s).votants || 0) / res(s).inscrits);
    const participationMoyenne = taux.length ? arrondi(100 * taux.reduce((a, b) => a + b, 0) / taux.length, 1) : null;
    const parType = {};
    for (const s of scrutins) parType[s.type] = (parType[s.type] || 0) + 1;
    const datesVotes = scrutins.map(s => jour(s.date)).filter(Boolean).sort();

    const ficheScrutin = s => ({
        id: s.id,
        date: jour(s.date),
        titre: propre(s.titre),
        objet: propre(s.objet),
        type: s.type,
        texte: s.texte ? { id: s.texte.id, numero: propre(s.texte.numero), titre: propre(s.texte.titre) } : null,
        pour: res(s).pour || 0,
        contre: res(s).contre || 0,
        abstentions: res(s).abstentions || 0,
        votants: res(s).votants || 0,
        inscrits: res(s).inscrits ?? null,
        exprimes: res(s).exprimes ?? null,
        adopte: !!res(s).adopte,
        groupes: (s.groupes || []).map(g => ({
            sigle: g.sigle,
            nom: g.nom,
            pour: g.pour || 0,
            contre: g.contre || 0,
            abstention: g.abstention || 0,
            absents: g.absents || 0
        }))
    });

    const exprimesScrutin = s => res(s).exprimes ?? ((res(s).pour || 0) + (res(s).contre || 0) + (res(s).abstentions || 0));
    const triSerres = (a, b) => (Math.abs((res(a).pour || 0) - (res(a).contre || 0)) - Math.abs((res(b).pour || 0) - (res(b).contre || 0)))
        || (exprimesScrutin(b) - exprimesScrutin(a))
        || String(a.date).localeCompare(String(b.date)) || a.id - b.id;
    const plusSerres = scrutins
        .filter(s => ((res(s).pour || 0) + (res(s).contre || 0)) > 0)
        .slice()
        .sort(triSerres)
        .slice(0, 3)
        .map(ficheScrutin);
    const plusNet = scrutins.slice().sort((a, b) => (Math.max(res(b).pour || 0, res(b).contre || 0) - Math.max(res(a).pour || 0, res(a).contre || 0)) || a.id - b.id)[0];
    const plusParticipatif = scrutins.slice().sort((a, b) => ((res(b).votants || 0) - (res(a).votants || 0)) || a.id - b.id)[0];
    const scrutinLePlusSerre = scrutins.length ? scrutins.slice().sort(triSerres)[0] : null;

    // Scrutins par texte (les plus disputés)
    const parTexte = new Map();
    for (const s of scrutins) {
        if (!s.texte || !s.texte.numero) continue;
        const cle = s.texte.numero;
        if (!parTexte.has(cle)) parTexte.set(cle, { numero: cle, titre: propre(s.texte.titre), nbScrutins: 0, dates: new Set() });
        const entree = parTexte.get(cle);
        entree.nbScrutins++;
        entree.dates.add(jour(s.date));
    }
    const plusDisputes = [...parTexte.values()]
        .map(x => ({ ...x, dates: [...x.dates].sort() }))
        .sort((a, b) => b.nbScrutins - a.nbScrutins || a.numero.localeCompare(b.numero))
        .slice(0, 3);

    // Cohésion et participation de chaque groupe sur tous les scrutins publiés
    const statsGroupes = new Map();
    for (const s of scrutins) {
        for (const g of s.groupes || []) {
            const sigle = g.sigle;
            const p = g.pour || 0, c = g.contre || 0, a = g.abstention || 0, ab = g.absents || 0;
            const exprimes = p + c + a;
            const total = exprimes + ab;
            if (!exprimes) continue;
            if (!statsGroupes.has(sigle)) statsGroupes.set(sigle, { sigle, n: 0, cohesion: [], participation: [], parfaites: 0, pour: 0, contre: 0, abstention: 0, absents: 0 });
            const st = statsGroupes.get(sigle);
            st.n++;
            const coh = Math.max(p, c, a) / exprimes;
            st.cohesion.push(coh);
            if (coh === 1) st.parfaites++;
            st.participation.push(exprimes / total);
            st.pour += p; st.contre += c; st.abstention += a; st.absents += ab;
        }
    }
    const statsGroupesListe = [...statsGroupes.values()].map(st => ({
        sigle: st.sigle,
        scrutins: st.n,
        cohesion: arrondi(100 * st.cohesion.reduce((x, y) => x + y, 0) / st.cohesion.length, 1),
        parfaites: st.parfaites,
        participation: arrondi(100 * st.participation.reduce((x, y) => x + y, 0) / st.participation.length, 1),
        pour: st.pour,
        contre: st.contre,
        abstention: st.abstention,
        absents: st.absents
    })).sort((a, b) => b.cohesion - a.cohesion || a.sigle.localeCompare(b.sigle));

    const classementCohesion = statsGroupesListe.slice().sort((a, b) => b.cohesion - a.cohesion || a.sigle.localeCompare(b.sigle));
    const classementParticipation = statsGroupesListe.slice().sort((a, b) => b.participation - a.participation || a.sigle.localeCompare(b.sigle));
    const secStats = statsGroupesListe.find(g => g.sigle === 'SEC') || null;

    // Scrutins clés du SEC (votes sur l'ensemble des PPL 2026-45 et 2026-46)
    const scrutinsClesSec = [33, 37].map(id => {
        const s = scrutins.find(x => x.id === id) || scrutins.find(x => x.texte && x.texte.numero === (id === 33 ? '2026-45' : '2026-46') && x.type === 'texte');
        return s ? ficheScrutin(s) : null;
    }).filter(Boolean);

    const votesRésumé = {
        total: totalScrutins,
        adoptes,
        rejetes,
        parType,
        bulletins,
        pour: totalPour,
        contre: totalContre,
        abstentions: totalAbst,
        votantsMoyen: totalScrutins ? Math.round(bulletins / totalScrutins) : 0,
        votantsMin: scrutins.length ? Math.min(...scrutins.map(s => res(s).votants || 0)) : 0,
        votantsMax: scrutins.length ? Math.max(...scrutins.map(s => res(s).votants || 0)) : 0,
        participationMoyenne,
        periode: { debut: datesVotes[0] || null, fin: datesVotes[datesVotes.length - 1] || null },
        parLegislature: legislaturesRésumé.map(l => ({ id: l.id, nom: l.nom, n: scrutins.filter(s => dansLegislature(s, l)).length })),
        plusSerres,
        plusNet: plusNet ? ficheScrutin(plusNet) : null,
        plusParticipatif: plusParticipatif ? ficheScrutin(plusParticipatif) : null,
        scrutinLePlusSerre: scrutinLePlusSerre ? ficheScrutin(scrutinLePlusSerre) : null,
        plusDisputes,
        nbASerres: scrutins.filter(s => Math.abs((res(s).pour || 0) - (res(s).contre || 0)) === 1 && (res(s).pour || 0) + (res(s).contre || 0) > 0).length,
        statsGroupes: statsGroupesListe,
        sec: secStats ? {
            ...secStats,
            rangCohesion: classementCohesion.findIndex(g => g.sigle === 'SEC') + 1,
            rangParticipation: classementParticipation.findIndex(g => g.sigle === 'SEC') + 1,
            premierCohesion: classementCohesion[0] ? { sigle: classementCohesion[0].sigle, valeur: classementCohesion[0].cohesion } : null,
            premierParticipation: classementParticipation[0] ? { sigle: classementParticipation[0].sigle, valeur: classementParticipation[0].participation } : null,
            votesCles: scrutinsClesSec
        } : null
    };

    // ================================================================
    // 6. LES TEXTES DE L'ANNÉE
    // ================================================================
    const STATUTS = {
        adopted: { libelle: 'Adopté', groupe: 'adopte' },
        adopted_with_amendments: { libelle: 'Adopté avec amendements', groupe: 'adopte' },
        adopted_referendum: { libelle: 'Adopté par référendum', groupe: 'adopte' },
        rejected_vote: { libelle: 'Rejeté', groupe: 'rejete' },
        published: { libelle: 'En cours', groupe: 'encours' },
        adjourned: { libelle: 'Ajourné', groupe: 'ajourne' }
    };
    const texteStatut = s => STATUTS[s] || { libelle: propre(s) || 'Inconnu', groupe: 'autre' };
    const nbParStatut = {};
    const detailStatuts = {};
    for (const b of bills) {
        const st = texteStatut(b.status).groupe;
        nbParStatut[st] = (nbParStatut[st] || 0) + 1;
        detailStatuts[b.status] = (detailStatuts[b.status] || 0) + 1;
    }
    const textesFse = bills
        .filter(b => b.mainAuthor && b.mainAuthor.parliamentaryGroup && String(b.mainAuthor.parliamentaryGroup.acronym).toUpperCase() === 'SEC')
        .map(b => ({
            numero: propre(b.officialNumber),
            titre: propre(b.title),
            auteur: propre(b.mainAuthor.username),
            statut: propre(b.status),
            statutLibelle: texteStatut(b.status).libelle,
            date: jour(b.submittedAt),
            vote: jour(b.votedAt)
        }))
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

    const textesRésumé = {
        total: bills.length,
        adoptes: (nbParStatut.adopte || 0),
        rejetes: (nbParStatut.rejete || 0),
        enCours: (nbParStatut.encours || 0),
        ajournes: (nbParStatut.ajourne || 0),
        parStatut: nbParStatut,
        detailStatuts,
        parLegislature: legislaturesRésumé.map(l => ({ id: l.id, nom: l.nom, n: bills.filter(b => b.legislatureId === l.id).length })),
        fse: textesFse,
        plusDisputes
    };

    // ================================================================
    // 7. CONGRÈS FSE DE JANVIER 2027 (élections en cours)
    // ================================================================
    const dir = fseParti.director || {};
    const elDir = dir.election || {};
    const enCours = Array.isArray(fseParti.currentElections) ? fseParti.currentElections : [];
    const congrès = {
        statut: propre(elDir.status) || null,
        candidaturesFin: jour(elDir.candidacyClosesAt),
        vote: jour(elDir.voteAt),
        ouverture: jour(elDir.voteAt) ? `${jour(elDir.voteAt)}` : null,
        electeurs: enCours[0] && Number.isFinite(enCours[0].electorsCount) ? enCours[0].electorsCount : null,
        candidats: (Array.isArray(dir.candidates) ? dir.candidates : [])
            .map(c => propre((c && c.user && c.user.username) || (c && c.label) || ''))
            .filter(Boolean),
        postes: enCours.map(e => {
            const m = String(e.title || '').match(/:\s*(.+?)(?:\s*\(premier tour\))?\s*$/);
            return {
                titre: m ? propre(m[1]) : propre(e.title),
                sieges: e.seats,
                statut: propre(e.status),
                candidaturesFin: jour(e.candidacyEndsAt),
                vote: jour(e.opensAt),
                electeurs: Number.isFinite(e.electorsCount) ? e.electorsCount : null,
                methode: propre(e.method) || null
            };
        }).sort((a, b) => (a.titre === 'Premier secrétaire' ? -1 : b.titre === 'Premier secrétaire' ? 1 : b.sieges - a.sieges))
    };

    // ================================================================
    // 8. DATE D'ARRÊTÉ ET ÉCRITURE
    // ================================================================
    // Date d'arrêté de l'édition 2026 : 31 décembre 2026, dernier jour de l'année couverte.
    // Le retrait d'une candidature au Congrès, ce jour-là, n'est daté dans aucun champ de l'API.
    const arret = '2026-12-31';

    await enregistrer({
        source: {
            assemblee: 'https://assemblee.hemicycle.org',
            parti: 'https://parti.hemicycle.org',
            methode: 'API publiques de L’Hémicycle + votes.json + chambre.json'
        },
        annee: ANNEE,
        arret,
        arretFr: dateFr(arret),
        fse: {
            nom: propre(fseParti.name),
            sigle: propre(fseParti.acronym),
            couleur: propre(fseParti.color) || '#ff3549',
            adherents: fseParti.memberCount,
            rang: rangFse,
            nbPartis: classement.length,
            totalAdherents,
            part: totalAdherents ? arrondi(100 * fseParti.memberCount / totalAdherents, 1) : null,
            classement,
            deputes: (fseParti.deputies || []).length,
            groupe: {
                sigle: 'SEC',
                nom: propre((groupeSecChambre && groupeSecChambre.nom) || (groupeSecApi && groupeSecApi.name) || 'Socialistes, Écologistes et Communalistes'),
                couleur: propre((groupeSecChambre && groupeSecChambre.couleur) || (groupeSecApi && groupeSecApi.color) || '#f24545'),
                sieges: (groupeSecChambre && groupeSecChambre.sieges) || 0,
                president: presidentLisible(groupeSecChambre && groupeSecChambre.president) || (groupeSecApi && groupeSecApi.leader ? presidentLisible(groupeSecApi.leader.username) : null),
                membresFse: membresFseAuSec
            },
            repartitionDeputes,
            premierSecretaire,
            electionDirectoriale: electionFseBrute ? (() => {
                const s = scrutinsDirectoriaux.find(x => x.scrutinId === electionFseBrute.id) || null;
                if (!s) return null;
                return {
                    scrutinId: s.scrutinId,
                    titre: s.titre,
                    date: s.date,
                    electeurs: s.electeurs,
                    bulletins: s.bulletins,
                    exprimes: s.exprimes,
                    blancs: s.blancs,
                    taux: s.taux,
                    elu: s.elu,
                    voix: s.voixElu,
                    part: s.exprimes ? arrondi(100 * s.voixElu / s.exprimes, 1) : null,
                    candidats: s.candidats
                };
            })() : null,
            congres: congrès
        },
        electionsDirectoriales: {
            nbPartis: parParti.length,
            nbScrutins: scrutinsDirectoriaux.length,
            nbDates: datesDirectoriales.length,
            dates: datesDirectoriales,
            totalBulletins: scrutinsDirectoriaux.reduce((n, s) => n + s.bulletins, 0),
            parParti,
            duelsUneVoix,
            unanimes,
            tous: scrutinsDirectoriaux
        },
        legislatives,
        legislatures: legislaturesRésumé,
        legIII,
        votes: votesRésumé,
        textes: textesRésumé
    });
}

main().catch(e => { console.error('Échec :', e.message); process.exit(1); });

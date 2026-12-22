// ===== MET À JOUR votes.json DEPUIS L'API PUBLIQUE DE L'HÉMICYCLE =====
// Usage : node scripts/maj-votes.mjs
// Lit l'API (sans clé), garde les scrutins publiés, agrège les votes par groupe
// et écrit votes.json à la racine du site. Si rien n'a changé, le fichier n'est pas réécrit.
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = 'https://assemblee.hemicycle.org/api/v1';
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = path.join(RACINE, 'votes.json');

async function api(chemin) {
    const rep = await fetch(BASE + chemin, {
        headers: { Accept: 'application/json', 'User-Agent': 'FSE-site (maj-votes)' }
    });
    if (!rep.ok) throw new Error(`HTTP ${rep.status} sur ${chemin}`);
    return rep.json();
}

const propre = t => String(t ?? '').replace(/\s+/g, ' ').trim();

// Découpe un titre d'API du type « Titre court : détail » en { titre, objet }
function decouper(titre, repli) {
    const t = propre(titre);
    const i = t.indexOf(' : ');
    if (i === -1) return { titre: t || repli, objet: '' };
    return { titre: t.slice(0, i).trim(), objet: t.slice(i + 3).trim() };
}

function typeScrutin(scope) {
    if (scope === 'bill') return 'texte';
    if (scope === 'amendment') return 'amendement';
    if (scope === 'motion') return 'motion';
    return scope || 'autre';
}

function sigleTexte(bill) {
    if (!bill) return 'PPL';
    if (bill.type === 'pplc') return 'PPLC';
    if (bill.type === 'ppl') return 'PPL';
    return String(bill.type || 'PPL').toUpperCase();
}

// Transforme un scrutin de l'API en objet compact pour le site
function decrire(poll, bill, groupesBruts) {
    const r = poll.result || {};
    const c = r.counts || {};
    const ballots = Array.isArray(r.ballots) ? r.ballots : [];
    const groupes = Array.isArray(groupesBruts) ? groupesBruts : [];

    const secGroupe = groupes.find(g => String(g.acronym).toUpperCase() === 'SEC');
    const idSec = secGroupe ? secGroupe.id : null;

    // Comptes par groupe (pour, contre, abstention) + sièges des députés qui n'ont pas pris part au vote
    const comptes = new Map();
    for (const g of groupes) comptes.set(g.id, { id: g.id, sigle: g.acronym, nom: g.name, pour: 0, contre: 0, abstention: 0, absents: 0 });
    const inconnus = { id: null, sigle: 'NI', nom: 'Non inscrits', pour: 0, contre: 0, abstention: 0, absents: 0 };
    const sec = { pour: 0, contre: 0, abstention: 0, votes: [] };

    // Hémicycle : nombre de sièges par groupe, votants compris (nonVoting = n'ont pas voté)
    if (Array.isArray(r.byGroup)) {
        for (const bg of r.byGroup) {
            const ligne = comptes.get(bg.parliamentaryGroupId) || (bg.parliamentaryGroupId == null ? inconnus : null);
            if (ligne) ligne.absents = Math.max(0, Number(bg.nonVoting) || 0);
        }
    }

    const ordre = { pour: 0, contre: 1, abstention: 2 };
    const bulletins = [];
    for (const b of ballots) {
        const cle = b.value === 'yes' ? 'pour' : b.value === 'no' ? 'contre' : b.value === 'abstain' ? 'abstention' : null;
        if (!cle) continue;
        const ligne = comptes.get(b.parliamentaryGroupId) || inconnus;
        ligne[cle]++;
        bulletins.push({ nom: propre(b.username), sigle: ligne.sigle, vote: cle });
        if (idSec && b.parliamentaryGroupId === idSec) {
            sec[cle]++;
            sec.votes.push({
                nom: b.username,
                vote: cle,
                procuration: !!b.byProxy,
                par: b.byProxy ? (b.castByUsername || null) : null
            });
        }
    }
    // Ordre des votes du SEC : pour, contre, abstention, puis ordre alphabétique
    sec.votes.sort((a, b) => (ordre[a.vote] - ordre[b.vote]) || a.nom.localeCompare(b.nom, 'fr'));
    // Bulletins de toute l'Assemblée, triés (groupe, vote, nom) pour un JSON stable d'un jour à l'autre
    const ordreGroupe = new Map([...comptes.values()].map((g, i) => [g.sigle, i]));
    bulletins.sort((a, b) => ((ordreGroupe.get(a.sigle) ?? 99) - (ordreGroupe.get(b.sigle) ?? 99))
        || (ordre[a.vote] - ordre[b.vote])
        || String(a.nom).localeCompare(String(b.nom), 'fr'));

    // Titre lisible
    const numero = bill ? bill.officialNumber : null;
    const type = typeScrutin(poll.scope);
    const titreBill = bill ? propre(bill.title) : '';
    let titre, objet;
    if (type === 'texte') {
        titre = `Vote sur l’ensemble — ${sigleTexte(bill)} n°${numero}`;
        objet = titreBill;
    } else {
        const d = decouper(poll.title, titreBill);
        titre = d.titre;
        objet = d.objet && d.objet.toLowerCase() !== d.titre.toLowerCase() ? d.objet : titreBill;
    }

    const listeGroupes = [...comptes.values()];
    if (inconnus.pour + inconnus.contre + inconnus.abstention + inconnus.absents > 0) listeGroupes.push(inconnus);

    return {
        id: poll.id,
        date: poll.publishedAt || poll.closedAt || poll.openedAt || null,
        // « Séance plénière du 08 novembre 2026 » → « du 8 novembre 2026 »
        seance: propre(poll.sitting && poll.sitting.title).replace(/^Séance plénière du 0(\d)/, 'Séance plénière du $1'),
        type,
        titre,
        objet,
        texte: bill ? { id: bill.id, numero: bill.officialNumber, titre: titreBill } : null,
        resultat: {
            pour: c.yes || 0,
            contre: c.no || 0,
            abstentions: c.abstain || 0,
            votants: r.votesCast ?? poll.votesCast ?? 0,
            inscrits: poll.entitledCount ?? null,
            exprimes: r.expressed ?? 0,
            requis: r.required ?? 0,
            adopte: !!r.adopted,
            regle: propre(r.majorityLabel)
        },
        groupes: listeGroupes,
        bulletins,
        sec
    };
}

async function main() {
    console.log('Lecture de la liste des textes…');
    const textes = [];
    for (let page = 1; page <= 20; page++) {
        const rep = await api(`/bills?limit=50&page=${page}`);
        const donnees = rep.data || {};
        textes.push(...(donnees.data || []));
        if (!donnees.meta || page >= (donnees.meta.lastPage || 1)) break;
    }
    console.log(`${textes.length} textes trouvés.`);

    const parId = new Map(textes.map(b => [b.id, b]));
    const scrutins = new Map();
    let groupesGlobaux = [];

    for (const b of textes) {
        let rep;
        try {
            rep = await api(`/sittings/published-polls?billId=${b.id}`);
        } catch (e) {
            console.warn(`- texte ${b.id} : ${e.message} (ignoré)`);
            continue;
        }
        const data = rep.data || {};
        const polls = Array.isArray(data.polls) ? data.polls : [];
        if (Array.isArray(data.groups) && data.groups.length && !groupesGlobaux.length) {
            groupesGlobaux = data.groups
                .map(g => ({ id: g.id, sigle: g.acronym, nom: g.name, couleur: g.color, ordre: g.displayOrder ?? 99 }))
                .sort((a, b) => a.ordre - b.ordre);
        }
        for (const p of polls) {
            if (p.status !== 'published' || !p.result) continue;
            const bill = parId.get(p.billId) || b;
            scrutins.set(p.id, decrire(p, bill, Array.isArray(data.groups) ? data.groups : []));
        }
    }

    const liste = [...scrutins.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    if (!liste.length) {
        console.error('Aucun scrutin récupéré : votes.json n’est pas modifié.');
        process.exit(1);
    }

    const nouveau = { source: 'https://assemblee.hemicycle.org', genere: new Date().toISOString(), groupes: groupesGlobaux, scrutins: liste };

    // N'écrit que si les données ont changé (évite les commits inutiles de l'action GitHub)
    let ancien = null;
    try { ancien = JSON.parse(await readFile(FICHIER, 'utf8')); } catch (e) {}
    const sansDate = o => JSON.stringify({ groupes: o.groupes, scrutins: o.scrutins });
    if (ancien && sansDate(ancien) === sansDate(nouveau)) {
        console.log(`Aucun changement (${liste.length} scrutins déjà à jour).`);
        return;
    }

    await writeFile(FICHIER, JSON.stringify(nouveau, null, 2) + '\n');
    console.log(`votes.json écrit : ${liste.length} scrutins, ${groupesGlobaux.length} groupes.`);
}

main().catch(e => { console.error('Échec :', e.message); process.exit(1); });

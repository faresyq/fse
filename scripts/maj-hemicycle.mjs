// ===== MET À JOUR parti.json, groupe.json ET direct.json DEPUIS LES API PUBLIQUES DE L'HÉMICYCLE =====
// Usage : node scripts/maj-hemicycle.mjs
// - parti.json  : chiffres et liens officiels du parti, classement des partis par adhérents, organigramme
//                 (organes, postes, titulaires) et prochain Congrès (site Parti).
// - groupe.json : composition officielle du groupe SEC à l'Assemblée (membres, président, lien).
// - direct.json : séances ouvertes en direct à l'Assemblée (bandeau « En direct » de l'agenda).
// Un fichier n'est réécrit que si son contenu a changé (évite les commits inutiles de l'action GitHub).
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SLUG = 'federation-socialiste-et-ecologiste';
const PAGE_PARTI = `https://parti.hemicycle.org/partis/${SLUG}`;
const API_PARTI = `https://parti.hemicycle.org/api/v1/public/partis/${SLUG}`;
const STATUTS = `https://parti.hemicycle.org/api/v1/public/partis/${SLUG}/statuts.pdf`;
const API_PARTIS = 'https://parti.hemicycle.org/api/v1/public/partis';
const API_GROUPES = 'https://assemblee.hemicycle.org/api/v1/groups';
const API_DIRECT = 'https://assemblee.hemicycle.org/api/v1/sittings/public/live';
const ASSEMBLEE = 'https://assemblee.hemicycle.org';

// Anciens membres du groupe SEC qui ne sont plus députés : ignorés tant que l'API de L'Hémicycle les liste encore.
const ANCIENS_MEMBRES = new Set(['Farmer']);

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function api(url) {
    const rep = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'FSE-site (maj-hemicycle)' }
    });
    if (!rep.ok) throw new Error(`HTTP ${rep.status} sur ${url}`);
    return rep.json();
}

const propre = t => String(t ?? '').replace(/\s+/g, ' ').trim();

// N'écrit le fichier que si les données ont changé (la date de génération n'est pas comparée)
async function enregistrer(nom, donnees) {
    const fichier = path.join(RACINE, nom);
    let ancien = null;
    try { ancien = JSON.parse(await readFile(fichier, 'utf8')); } catch (e) {}
    let ancienSansDate = '';
    if (ancien && typeof ancien === 'object') {
        const { genere, ...reste } = ancien;
        ancienSansDate = JSON.stringify(reste);
    }
    if (ancienSansDate === JSON.stringify(donnees)) {
        console.log(`${nom} : aucun changement.`);
        return;
    }
    await writeFile(fichier, JSON.stringify({ ...donnees, genere: new Date().toISOString() }, null, 2) + '\n');
    console.log(`${nom} écrit.`);
}

// Chiffres du parti : adhérents, députés, page officielle, statuts, classement des partis et organigramme
async function majParti() {
    const rep = await api(API_PARTI);
    const p = rep.data || rep;
    const pdf = p.statutesPdf || p.statutsPdf || {};
    const adherents = Number.isFinite(p.memberCount) ? p.memberCount : null;
    const deputes = Array.isArray(p.deputies) ? p.deputies.length : null;

    // Classement des partis par nombre d'adhérents (du plus grand au plus petit)
    const liste = await api(API_PARTIS);
    const bruts = Array.isArray(liste) ? liste : (Array.isArray(liste.data) ? liste.data : []);
    const classement = bruts
        .filter(x => x && Number.isFinite(x.memberCount))
        .map(x => ({
            sigle: propre(x.acronym),
            nom: propre(x.name),
            adherents: x.memberCount,
            couleur: propre(x.color) || null,
            nous: x.slug === SLUG
        }))
        .sort((a, b) => (b.adherents - a.adherents) || a.sigle.localeCompare(b.sigle));

    // Organigramme du parti : organes, postes et titulaires (usernames publics)
    const jour = t => (t ? String(t).slice(0, 10) : null);
    const organes = (Array.isArray(p.organigram) ? p.organigram.slice() : [])
        .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0))
        .map(o => ({
            nom: propre(o.name),
            kind: propre(o.kind) || 'organe',
            description: propre(o.description),
            postes: (Array.isArray(o.posts) ? o.posts.slice() : [])
                .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0))
                .map(x => ({
                    nom: propre(x.name),
                    slug: propre(x.slug),
                    directeur: !!x.isDirector,
                    sieges: Number.isFinite(x.seats) ? x.seats : 1,
                    titulaires: (Array.isArray(x.holders) ? x.holders : [])
                        .filter(h => h && h.user && h.user.username)
                        .map(h => ({
                            nom: propre(h.user.username),
                            depuis: jour(h.startedAt),
                            fin: jour(h.endsAt),
                            depute: !!h.user.isCurrentDeputy,
                            groupe: h.user.parliamentaryGroup && h.user.parliamentaryGroup.acronym ? propre(h.user.parliamentaryGroup.acronym) : null
                        }))
                }))
        }));

    // Prochain Congrès / prochaine élection du parti (Premier secrétaire)
    const dir = p.director || {};
    const el = dir.election;
    const congres = el ? {
        poste: propre(dir.congress && dir.congress.postName) || 'Premier secrétaire',
        statut: propre(el.status) || null,
        candidaturesFin: jour(el.candidacyClosesAt),
        vote: jour(el.voteAt),
        candidats: (Array.isArray(dir.candidates) ? dir.candidates : [])
            .map(c => propre((c && c.user && c.user.username) || (c && c.label) || ''))
            .filter(Boolean)
    } : null;

    await enregistrer('parti.json', {
        source: PAGE_PARTI,
        nom: propre(p.name),
        sigle: propre(p.acronym),
        adherents,
        deputes,
        page: PAGE_PARTI,
        statuts: {
            nom: propre(pdf.name) || 'Statuts',
            octets: Number.isFinite(pdf.size) ? pdf.size : null,
            url: STATUTS
        },
        classement,
        organes,
        congres: congres
    });
}

// Composition officielle du groupe SEC à l'Assemblée : membres, président, lien de la page du groupe
async function majGroupe() {
    const rep = await api(API_GROUPES);
    const liste = Array.isArray(rep) ? rep : (Array.isArray(rep.data) ? rep.data : []);
    const g = liste.find(x => String((x && x.acronym) || '').toUpperCase() === 'SEC');
    if (!g || !g.publicUuid) throw new Error('groupe SEC introuvable');
    const idPresident = g.leader ? g.leader.id : null;
    const membres = (Array.isArray(g.members) ? g.members : [])
        .filter(m => m && m.id !== undefined && propre(m.username))
        .filter(m => !ANCIENS_MEMBRES.has(propre(m.username)))
        .map(m => ({
            nom: propre(m.username),
            url: `${ASSEMBLEE}/deputes/${m.id}`,
            president: idPresident !== null && m.id === idPresident
        }))
        .sort((a, b) => (Number(b.president) - Number(a.president)) || a.nom.localeCompare(b.nom, 'fr'));
    // Sans chef élu (ou si le chef listé par l'API n'est plus député), le groupe n'a pas de président.
    const president = membres.find(m => m.president);
    await enregistrer('groupe.json', {
        source: `${ASSEMBLEE}/groupes/${g.publicUuid}`,
        nom: propre(g.name),
        sigle: propre(g.acronym),
        nb: membres.length,
        president: president ? president.nom : null,
        page: `${ASSEMBLEE}/groupes/${g.publicUuid}`,
        membres
    });
}

// Séances ouvertes en direct : titre et lien pour suivre la séance
async function majDirect() {
    const rep = await api(API_DIRECT);
    const brutes = Array.isArray(rep.data) ? rep.data : (Array.isArray(rep.data && rep.data.data) ? rep.data.data : []);
    const seances = brutes
        .filter(s => s && s.publicUuid)
        .map(s => ({
            titre: propre(s.title) || 'Séance en direct',
            url: `${ASSEMBLEE}/conference/${s.publicUuid}`
        }));
    await enregistrer('direct.json', {
        source: `${ASSEMBLEE}/seances`,
        seances
    });
}

async function main() {
    let echecs = 0;
    try { await majParti(); } catch (e) { echecs++; console.error('Parti : échec —', e.message); }
    try { await majGroupe(); } catch (e) { echecs++; console.error('Groupe SEC : échec —', e.message); }
    try { await majDirect(); } catch (e) { echecs++; console.error('Séance en direct : échec —', e.message); }
    if (echecs === 3) {
        console.error('Aucune donnée récupérée : les fichiers ne sont pas modifiés.');
        process.exit(1);
    }
}

main().catch(e => { console.error('Échec :', e.message); process.exit(1); });

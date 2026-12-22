// ===== MET À JOUR parti.json ET direct.json DEPUIS LES API PUBLIQUES DE L'HÉMICYCLE =====
// Usage : node scripts/maj-hemicycle.mjs
// - parti.json  : chiffres et liens officiels du parti (site Parti).
// - direct.json : séances ouvertes en direct à l'Assemblée (bandeau « En direct » de l'agenda).
// Un fichier n'est réécrit que si son contenu a changé (évite les commits inutiles de l'action GitHub).
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SLUG = 'federation-socialiste-et-ecologiste';
const PAGE_PARTI = `https://parti.hemicycle.org/partis/${SLUG}`;
const API_PARTI = `https://parti.hemicycle.org/api/v1/public/partis/${SLUG}`;
const STATUTS = `https://parti.hemicycle.org/api/v1/public/partis/${SLUG}/statuts.pdf`;
const API_DIRECT = 'https://assemblee.hemicycle.org/api/v1/sittings/public/live';
const ASSEMBLEE = 'https://assemblee.hemicycle.org';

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

// Chiffres du parti : adhérents, députés, page officielle et statuts
async function majParti() {
    const rep = await api(API_PARTI);
    const p = rep.data || rep;
    const pdf = p.statutesPdf || p.statutsPdf || {};
    const adherents = Number.isFinite(p.memberCount) ? p.memberCount : null;
    const deputes = Array.isArray(p.deputies) ? p.deputies.length : null;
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
        }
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
    try { await majDirect(); } catch (e) { echecs++; console.error('Séance en direct : échec —', e.message); }
    if (echecs === 2) {
        console.error('Aucune donnée récupérée : les fichiers ne sont pas modifiés.');
        process.exit(1);
    }
}

main().catch(e => { console.error('Échec :', e.message); process.exit(1); });

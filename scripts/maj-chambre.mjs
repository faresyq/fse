// ===== MET À JOUR chambre.json DEPUIS LES API PUBLIQUES DE L'HÉMICYCLE =====
// Usage : node scripts/maj-chambre.mjs
// - groupes : composition de l'Assemblée (sièges, président, description, membres) ;
// - deputes : fiche publique de chaque député en poste (groupe, photo, bio, début de mandat) ;
// - textes  : liste des textes de la législature (auteur, statut, dates, PDF).
// Sert aux pages « L'Assemblée en chiffres », « Le Studio FSE » et « Pose ta question ».
// Le fichier n'est réécrit que si son contenu a changé (évite les commits inutiles de l'action GitHub).
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = 'https://assemblee.hemicycle.org/api/v1';
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = path.join(RACINE, 'chambre.json');

async function api(chemin) {
    const rep = await fetch(BASE + chemin, {
        headers: { Accept: 'application/json', 'User-Agent': 'FSE-site (maj-chambre)' }
    });
    if (!rep.ok) throw new Error(`HTTP ${rep.status} sur ${chemin}`);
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

// Exécute une tâche asynchrone sur chaque élément, avec au plus `limite` requêtes en même temps
async function parLots(liste, limite, tache) {
    const resultats = new Array(liste.length);
    let curseur = 0;
    async function ouvrier() {
        while (curseur < liste.length) {
            const i = curseur++;
            resultats[i] = await tache(liste[i], i);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limite, liste.length) }, ouvrier));
    return resultats;
}

async function main() {
    // ----- Groupes et députés en poste -----
    const repGroupes = await api('/groups');
    const bruts = Array.isArray(repGroupes) ? repGroupes : (Array.isArray(repGroupes.data) ? repGroupes.data : []);
    const actifs = bruts
        .filter(g => g && !g.archivedAt && propre(g.acronym))
        .sort((a, b) => (Number(a.displayOrder) || 99) - (Number(b.displayOrder) || 99) || String(a.acronym).localeCompare(String(b.acronym)));

    let legislature = '';
    const groupes = [];
    const membres = [];
    for (const g of actifs) {
        if (!legislature && g.legislature && g.legislature.name) legislature = propre(g.legislature.name);
        const listeMembres = Array.isArray(g.members) ? g.members.filter(m => m && m.id !== undefined && propre(m.username)) : [];
        const sigle = propre(g.acronym);
        groupes.push({
            id: g.id,
            sigle,
            nom: propre(g.name) || sigle,
            couleur: propre(g.color) || null,
            description: propre(g.description) || '',
            president: g.leader && propre(g.leader.username) ? propre(g.leader.username) : null,
            sieges: listeMembres.length || Number(g.memberCount) || 0,
            membres: listeMembres.map(m => ({ id: m.id, nom: propre(m.username), president: !!m.isGroupLeader }))
        });
        listeMembres.forEach(m => {
            membres.push({ id: m.id, nom: propre(m.username), groupe: sigle, groupeId: g.id, president: !!m.isGroupLeader });
        });
    }

    // Fiche publique de chaque député (photo, bio, début de mandat) : une requête par député
    const fiches = await parLots(membres, 5, async m => {
        try {
            const rep = await api('/deputies/' + encodeURIComponent(m.id));
            const d = (rep && rep.data) || rep || {};
            return {
                photo: propre(d.photoUrl) || null,
                bio: String(d.biography || '').trim() || '',
                depuis: d.mandateStartDate ? String(d.mandateStartDate).slice(0, 10) : null,
                initiales: propre(d.initials) || null,
                actif: d.isCurrentDeputy === undefined ? true : !!d.isCurrentDeputy,
                infoOk: true
            };
        } catch (e) {
            return { infoOk: false };
        }
    });

    const deputes = membres.map((m, i) => {
        const f = fiches[i] || {};
        return {
            id: m.id,
            nom: m.nom,
            groupe: m.groupe,
            groupeId: m.groupeId,
            president: m.president,
            photo: f.photo || null,
            bio: f.bio || '',
            depuis: f.depuis || null,
            initiales: f.initiales || null,
            actif: f.actif !== false
        };
    });
    // Ordre : groupe (ordre de l'Assemblée), président du groupe d'abord, puis ordre alphabétique
    const ordreGroupe = new Map(groupes.map((g, i) => [g.sigle, i]));
    deputes.sort((a, b) => (ordreGroupe.get(a.groupe) - ordreGroupe.get(b.groupe))
        || (Number(b.president) - Number(a.president))
        || a.nom.localeCompare(b.nom, 'fr'));

    // ----- Textes de la législature -----
    const textes = [];
    for (let page = 1; page <= 20; page++) {
        const rep = await api(`/bills?limit=50&page=${page}`);
        const donnees = (rep && rep.data) || {};
        const liste = Array.isArray(donnees.data) ? donnees.data : [];
        textes.push(...liste);
        if (!donnees.meta || page >= (donnees.meta.lastPage || 1)) break;
    }
    const textesCompacts = textes
        .filter(b => b && b.id !== undefined)
        .map(b => {
            const auteur = b.mainAuthor || {};
            const groupeAuteur = auteur.parliamentaryGroup || {};
            return {
                id: b.id,
                numero: propre(b.officialNumber) || null,
                titre: propre(b.title),
                resume: propre(b.summary),
                type: propre(b.type) || 'ppl',
                statut: propre(b.status) || 'inconnu',
                auteur: propre(auteur.username) || null,
                auteurId: auteur.id ?? null,
                auteurGroupe: propre(groupeAuteur.acronym) || null,
                depose: b.submittedAt ? String(b.submittedAt).slice(0, 10) : null,
                vote: b.votedAt ? String(b.votedAt).slice(0, 10) : null,
                pdf: propre(b.publishedFileUrl) || propre(b.finalFileUrl) || propre(b.originalFileUrl) || null
            };
        })
        .filter(t => t.titre)
        .sort((a, b) => String(b.depose || '').localeCompare(String(a.depose || '')) || String(a.numero || '').localeCompare(String(b.numero || '')));

    if (!deputes.length) throw new Error('Aucun député récupéré');

    await enregistrer('chambre.json', {
        source: 'https://assemblee.hemicycle.org',
        legislature: legislature || 'Assemblée',
        groupes,
        deputes,
        textes: textesCompacts
    });
}

main().catch(e => { console.error('Échec :', e.message); process.exit(1); });

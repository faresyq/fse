// ===== Aides communes aux pages « comptes » (accueil + /compte/) =====
// Partagées par comptes.js et compte.js. Les comptes, les rôles et les annonces sont stockés sur Supabase
// (voir config-supabase.js). La clé utilisée ici est la clé publiable : elle ne donne que les droits
// permis par la sécurité par ligne de la base (RLS). La clé secrète reste côté serveur (Edge Functions).
// Sans configuration ou sans la bibliothèque Supabase, sb() renvoie null et les scripts ne changent rien à la page.
window.FSEComptes = (function () {
    const LIBELLE_ROLE = { membre: 'Membre', bureau: 'Bureau', depute: 'Député', moderateur: 'Modérateur' };

    function el(tag, cls, txt) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined && txt !== null && txt !== '') e.textContent = txt;
        return e;
    }

    function dateFr(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        } catch (e) {
            return d.toLocaleDateString('fr-FR');
        }
    }

    function initiales(nom) {
        return String(nom || '').trim().split(/\s+/).map(m => m[0]).join('').slice(0, 2).toUpperCase() || '?';
    }

    // ===== Client Supabase (un seul pour toute la page) =====
    let client = null;
    function sb() {
        if (client) return client;
        const cfg = window.FSE_SUPABASE;
        if (!window.supabase || !cfg || !cfg.url || !cfg.key) return null;
        try {
            client = window.supabase.createClient(cfg.url, cfg.key, {
                auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
            });
        } catch (e) {
            client = null;
        }
        return client;
    }

    // Appelle une Edge Function (sync-discord, moderation) avec la session en cours.
    // Renvoie { ok, statut, donnees } ; donnees = { erreur, message } en cas de refus.
    async function appelFonction(nom, corps) {
        const c = sb();
        if (!c) return { ok: false, statut: 0, donnees: null };
        try {
            const { data, error } = await c.functions.invoke(nom, { body: corps });
            if (error) {
                let donnees = null;
                try { donnees = await error.context.json(); } catch (e) {}
                return { ok: false, statut: (error.context && error.context.status) || 0, donnees };
            }
            return { ok: true, statut: 200, donnees: data };
        } catch (e) {
            return { ok: false, statut: 0, donnees: null };
        }
    }

    // ===== Lectures publiques =====
    // Profil public : id, nom, bio, role, fiche, creeLe (vue profils_publics).
    const versPublic = (l) => ({ id: l.id, nom: l.nom, bio: l.bio || '', role: l.role || 'membre', fiche: l.fiche || null, creeLe: l.cree_le });

    // Tous les membres du site (une ligne par compte). Renvoie null si le service est indisponible.
    async function chargerMembres() {
        const c = sb();
        if (!c) return null;
        const { data, error } = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role').order('cree_le', { ascending: true });
        if (error || !Array.isArray(data)) return null;
        return data.map(versPublic);
    }

    // Annonces du groupe, de la plus récente à la plus ancienne, avec le nom et le rôle de l'auteur.
    async function chargerAnnonces() {
        const c = sb();
        if (!c) return null;
        const [rA, rP] = await Promise.all([
            c.from('annonces').select('id, titre, texte, auteur_id, cree_le').order('cree_le', { ascending: false }),
            c.from('profils_publics').select('id, nom, role')
        ]);
        if (rA.error || rP.error || !Array.isArray(rA.data)) return null;
        const auteurs = new Map((rP.data || []).map(p => [p.id, p]));
        return rA.data.map(a => {
            const auteur = a.auteur_id ? auteurs.get(a.auteur_id) : null;
            return {
                id: a.id,
                titre: a.titre,
                texte: a.texte,
                creeLe: a.cree_le,
                auteurId: a.auteur_id,
                auteurNom: auteur ? auteur.nom : 'Compte supprimé',
                auteurRole: auteur ? (auteur.role || 'membre') : 'membre'
            };
        });
    }

    // Agenda : dates publiées, de la plus ancienne à la plus récente. Renvoie null si le service est indisponible.
    async function chargerEvenements() {
        const c = sb();
        if (!c) return null;
        const { data, error } = await c.from('evenements').select('id, date, titre, lieu, description, liens').order('date', { ascending: true });
        if (error || !Array.isArray(data)) return null;
        return data.map(e => ({
            id: e.id,
            date: e.date,
            titre: e.titre,
            lieu: e.lieu || '',
            description: e.description || '',
            liens: (Array.isArray(e.liens) ? e.liens : []).filter(l => l && typeof l.href === 'string')
        }));
    }

    // ===== Permissions =====
    // Agenda : les membres du bureau, le modérateur et le président du groupe SEC (fiche « Farmer »)
    // peuvent ajouter, modifier et supprimer une date. La base de données applique la même règle.
    const FICHE_PRESIDENT_GROUPE = 'Farmer';
    function peutGererAgenda(compte) {
        if (!compte) return false;
        return compte.role === 'bureau' || compte.role === 'moderateur' || compte.fiche === FICHE_PRESIDENT_GROUPE;
    }

    // ===== Mon compte =====
    // etat : 'indisponible' (pas de configuration / bibliothèque), 'anonyme' (pas connecté) ou 'connecte'.
    async function chargerMoi() {
        const c = sb();
        if (!c) return { etat: 'indisponible', compte: null, session: null };
        let session = null;
        try {
            session = (await c.auth.getSession()).data.session || null;
        } catch (e) {
            session = null;
        }
        if (!session || !session.user) return { etat: 'anonyme', compte: null, session: null };
        const uid = session.user.id;
        const [p, r] = await Promise.all([
            c.from('profils').select('id, nom, bio, fiche, cree_le').eq('id', uid).maybeSingle(),
            c.from('roles_site').select('role, role_manuel, role_discord, discord_nom, discord_roles, discord_roles_lus').eq('user_id', uid).maybeSingle()
        ]);
        if (p.error || !p.data) return { etat: 'anonyme', compte: null, session: null };
        const roleLigne = r.data || {};
        return {
            etat: 'connecte',
            session,
            compte: {
                id: p.data.id,
                nom: p.data.nom,
                bio: p.data.bio || '',
                fiche: p.data.fiche || null,
                creeLe: p.data.cree_le,
                role: roleLigne.role || 'membre',
                roleManuel: !!roleLigne.role_manuel,
                roleDiscord: roleLigne.role_discord || null,
                email: session.user.email || '',
                discordNom: roleLigne.discord_nom || null,
                discordRoles: Array.isArray(roleLigne.discord_roles) ? roleLigne.discord_roles : [],
                discordRolesLus: !!roleLigne.discord_roles_lus
            }
        };
    }

    return { LIBELLE_ROLE, el, dateFr, initiales, sb, appelFonction, chargerMembres, chargerAnnonces, chargerEvenements, chargerMoi, FICHE_PRESIDENT_GROUPE, peutGererAgenda };
})();

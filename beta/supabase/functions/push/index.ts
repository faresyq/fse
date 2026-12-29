// Edge Function « push » — notifications sur le téléphone (Web Push).
//
// Entrée (POST JSON) :
//   { action: 'cle' }                        → renvoie la clé publique VAPID du site (compte connecté)
//   { action: 'test' }                       → envoie une notification de test aux appareils du compte connecté
//   { action: 'notifier', notification_id }  → envoie une notification interne sur les appareils du destinataire
//                                              (appelée par le déclencheur de la base, sans jeton de compte)
//
// Réglages (secrets de la fonction, dans Supabase → Edge Functions → Secrets) :
//   VAPID_PUBLIC_KEY   clé publique VAPID (générée avec : npx web-push generate-vapid-keys)
//   VAPID_PRIVATE_KEY  clé privée VAPID (garde-la secrète)
//   VAPID_SUJET        adresse de contact : mailto:ton-adresse@exemple.org (ou https://fse.my.to)
// Sans ces secrets, la fonction répond « non_configure » et le site indique que les notifications ne sont pas prêtes.
//
// La fonction utilise la clé secrète de service (SUPABASE_SERVICE_ROLE_KEY, fournie automatiquement par Supabase)
// pour lire les abonnements et les notifications. Elle n'expose jamais la clé privée VAPID.
// Les abonnements refusés définitivement par le navigateur (404 ou 410) sont supprimés.
// Les types que la personne a décochés dans « Mon compte » (table push_preferences) ne sont pas envoyés.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const ENTETES_CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...ENTETES_CORS, 'Content-Type': 'application/json' },
  });
const erreur = (statut: number, code: string, message: string) => json({ erreur: code, message }, statut);
const estUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function reglagesVapid(): { publique: string; privee: string; sujet: string } | null {
  const publique = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const privee = (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  const sujet = (Deno.env.get('VAPID_SUJET') || 'https://fse.my.to').trim();
  if (!publique || !privee) return null;
  return { publique, privee, sujet };
}

// Prépare les clés VAPID pour web-push. Renvoie null si elles sont acceptées, sinon un message d'erreur lisible.
function preparerVapid(vapid: { publique: string; privee: string; sujet: string }): string | null {
  try {
    webpush.setVapidDetails(vapid.sujet, vapid.publique, vapid.privee);
    return null;
  } catch (e: unknown) {
    console.error('push : clés VAPID refusées :', e instanceof Error ? e.message : String(e));
    return 'Clés VAPID refusées par le serveur. Vérifie VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY et VAPID_SUJET dans les secrets de la fonction.';
  }
}

// Envoie une charge JSON à une liste d'abonnements. Renvoie le nombre d'envois réussis.
// Les abonnements morts (404 ou 410) sont retirés de la table.
async function envoyer(admin: any, abonnements: any[], charge: Record<string, unknown>): Promise<number> {
  let reussis = 0;
  const aSupprimer: string[] = [];
  for (const a of abonnements) {
    const abonnement = { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } };
    try {
      await webpush.sendNotification(abonnement, JSON.stringify(charge), { TTL: 3600, urgency: 'normal' });
      reussis++;
    } catch (e: any) {
      const statut = Number(e?.statusCode || e?.status || 0);
      if (statut === 404 || statut === 410) aSupprimer.push(a.id);
      else console.warn('push : envoi impossible :', e instanceof Error ? e.message : String(e));
    }
  }
  if (aSupprimer.length) {
    const { error } = await admin.from('push_abonnements').delete().in('id', aSupprimer);
    if (error) console.warn('push : nettoyage des abonnements impossible :', error.message);
  }
  return reussis;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: ENTETES_CORS });
  if (req.method !== 'POST') return erreur(405, 'methode', 'Méthode non autorisée.');

  let corps: Record<string, unknown>;
  try {
    const lu = await req.json();
    if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('données');
    corps = lu as Record<string, unknown>;
  } catch {
    return erreur(400, 'donnees_invalides', 'Données invalides.');
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  );

  // ----- Envoyer une notification réelle (appelée par le déclencheur de la base) -----
  if (corps.action === 'notifier') {
    if (!estUuid(corps.notification_id)) return erreur(400, 'notification_invalide', 'Notification invalide.');
    const vapid = reglagesVapid();
    if (!vapid) return erreur(503, 'non_configure', 'Notifications sur le téléphone non configurées.');
    const { data: notif, error: errNotif } = await admin
      .from('notifications')
      .select('id, user_id, type, titre, texte, lien, push_envoye_le')
      .eq('id', corps.notification_id)
      .maybeSingle();
    if (errNotif) {
      console.error('push : lecture de la notification impossible :', errNotif.message);
      return erreur(500, 'serveur', 'Lecture impossible.');
    }
    if (!notif || notif.push_envoye_le) return json({ ok: true, deja_envoyee: true });

    // Préférences du compte : ne pas envoyer les types que la personne a décochés dans « Mon compte ».
    // Si la table n'existe pas encore (script SQL pas relancé), on envoie comme avant.
    let typesDesactives: string[] = [];
    const { data: prefs, error: errPrefs } = await admin
      .from('push_preferences')
      .select('types_desactives')
      .eq('user_id', notif.user_id)
      .maybeSingle();
    if (errPrefs) {
      console.warn('push : lecture des préférences impossible :', errPrefs.message);
    } else if (prefs && Array.isArray(prefs.types_desactives)) {
      typesDesactives = prefs.types_desactives;
    }
    if (typesDesactives.includes(notif.type)) {
      const { error: errIgnore } = await admin
        .from('notifications')
        .update({ push_envoye_le: new Date().toISOString() })
        .eq('id', notif.id);
      if (errIgnore) console.warn('push : marquage de la notification impossible :', errIgnore.message);
      return json({ ok: true, ignore: true });
    }

    const { data: abonnements, error: errAbos } = await admin
      .from('push_abonnements')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', notif.user_id);
    if (errAbos) {
      console.error('push : lecture des abonnements impossible :', errAbos.message);
      return erreur(500, 'serveur', 'Lecture impossible.');
    }
    const erreurVapid = preparerVapid(vapid);
    if (erreurVapid) return erreur(503, 'vapid_invalide', erreurVapid);
    let envoyees = 0;
    if (Array.isArray(abonnements) && abonnements.length) {
      envoyees = await envoyer(admin, abonnements, {
        titre: notif.titre || 'FSE',
        texte: notif.texte || '',
        lien: notif.lien || '/compte/#notifications',
        tag: 'fse-' + notif.id,
      });
    }
    const { error: errMaj } = await admin
      .from('notifications')
      .update({ push_envoye_le: new Date().toISOString() })
      .eq('id', notif.id);
    if (errMaj) console.warn('push : marquage de la notification impossible :', errMaj.message);
    return json({ ok: true, envoyees });
  }

  // ----- Actions réservées à un compte connecté -----
  const jeton = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: donneesSession, error: errSession } = jeton
    ? await admin.auth.getUser(jeton)
    : { data: null, error: true as any };
  const userId = donneesSession?.user?.id;
  if (errSession || !userId) return erreur(401, 'connexion_requise', 'Connexion requise.');

  // ----- Clé publique VAPID (pour abonner le téléphone) -----
  if (corps.action === 'cle') {
    const vapid = reglagesVapid();
    return json({ ok: true, configure: !!vapid, cle: vapid ? vapid.publique : '' });
  }

  // ----- Notification de test sur les appareils du compte -----
  if (corps.action === 'test') {
    const vapid = reglagesVapid();
    if (!vapid) return erreur(503, 'non_configure', 'Notifications sur le téléphone non configurées.');
    const { data: abonnements, error: errAbos } = await admin
      .from('push_abonnements')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId);
    if (errAbos) {
      console.error('push : lecture des abonnements impossible :', errAbos.message);
      return erreur(500, 'serveur', 'Lecture impossible.');
    }
    if (!Array.isArray(abonnements) || !abonnements.length) {
      return erreur(400, 'aucun_abonnement', 'Aucun appareil abonné.');
    }
    const erreurVapid = preparerVapid(vapid);
    if (erreurVapid) return erreur(503, 'vapid_invalide', erreurVapid);
    const envoyees = await envoyer(admin, abonnements, {
      titre: 'FSE — notification de test',
      texte: 'Les notifications sur le téléphone fonctionnent. Tu recevras ici les annonces, mentions, réponses et sondages.',
      lien: '/compte/#carte-notifs-tel',
      tag: 'fse-test',
    });
    if (!envoyees) return erreur(502, 'envoi_impossible', 'Le service de notification a refusé l’envoi. Vérifie les clés VAPID, puis désactive et réactive les notifications sur cet appareil.');
    return json({ ok: true, envoyees });
  }

  return erreur(400, 'action_inconnue', 'Action inconnue.');
});

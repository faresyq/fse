import { Svix } from "svix";
import { pathToFileURL } from "node:url";

const APP_UID = "fse-site";

let client;

function getClient() {
  const apiKey = process.env.SVIX_API_KEY;
  if (!apiKey) {
    throw new Error("SVIX_API_KEY est absent de l'environnement.");
  }
  client ??= new Svix(apiKey);
  return client;
}

/**
 * Envoie un evenement du site en webhook signe (Standard Webhooks)
 * via Svix. Svix gere les signatures, les retries et les logs.
 *
 * @param {string} eventType Nom de l'evenement, ex. "site.updated".
 * @param {object} payload Donnees JSON envoyees aux endpoints clients.
 * @param {{ idempotencyKey?: string }} [options]
 */
export async function sendEvent(eventType, payload, options = {}) {
  const svix = getClient();
  const app = await svix.application.getOrCreate({ name: "FSE", uid: APP_UID });
  const message = await svix.message.create(
    app.id,
    { eventType, payload },
    { idempotencyKey: options.idempotencyKey }
  );
  return { messageId: message.id, appId: app.id };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const [eventType = "site.updated", rawPayload = "{}"] = process.argv.slice(2);
  let payload;
  try {
    payload = JSON.parse(rawPayload);
  } catch {
    console.error("Le payload doit etre un JSON valide.");
    process.exit(1);
  }
  sendEvent(eventType, payload)
    .then(({ messageId }) => console.log(`Webhook envoye (message ${messageId}).`))
    .catch((err) => {
      console.error(`Echec de l'envoi : ${err.message}`);
      process.exit(1);
    });
}

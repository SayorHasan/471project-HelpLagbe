import mongoose from "mongoose";
import * as webpush from "web-push";
const subscription = new mongoose.Schema({
  endpoint: { type:String, required:true, unique:true },
  owner: { type:mongoose.Schema.Types.ObjectId, required:true, index:true },
  keys: { p256dh:String, auth:String },
});
export const Subscription = mongoose.model("PushSubscription", subscription);
export const enabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
export function validSubscription({ endpoint, keys } = {}) {
  try {
    const url = new URL(endpoint);
    return typeof endpoint === "string" && endpoint.length <= 2048 && url.protocol === "https:" &&
      !url.port && !url.username && !url.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(url.hostname) &&
      typeof keys?.p256dh === "string" && /^[\w-]{87}$/.test(keys.p256dh) &&
      typeof keys.auth === "string" && /^[\w-]{22}$/.test(keys.auth);
  } catch { return false; }
}

export async function sendPush(ids) {
  if (!enabled()) return;
  const records = await Subscription.find({ owner: { $in: ids } }).lean();
  for (const record of records) {
    try {
      await webpush.sendNotification(record, JSON.stringify({ title:"HelpLagbe", body:"You have a new workspace notification." }), {
        timeout: 5000, TTL: 600, vapidDetails: { subject:process.env.VAPID_SUBJECT,
          publicKey:process.env.VAPID_PUBLIC_KEY, privateKey:process.env.VAPID_PRIVATE_KEY },
      });
    } catch (error) {
      if ([404,410].includes(error.statusCode)) await Subscription.deleteOne({ _id:record._id });
      else console.warn("Push delivery failed", error.statusCode || "configuration");
    }
  }
}

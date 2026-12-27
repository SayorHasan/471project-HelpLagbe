import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { protect } from "../middleware/authMiddleware.js";
import { Subscription, enabled, validSubscription } from "../services/push.js";
const router = Router();
router.use(protect);
router.get("/", (_,res) => res.json({ key: enabled() ? process.env.VAPID_PUBLIC_KEY : null }));
router.use(rateLimit({ windowMs:60000, limit:15 }));
router.put("/", async (req,res) => {
  if (!enabled() || !req.body || !validSubscription(req.body)) return res.sendStatus(400);
  const { endpoint, keys } = req.body;
  await Subscription.updateOne({ endpoint }, { $set:{ owner:req.user._id, keys:{ auth:keys.auth,p256dh:keys.p256dh } } }, { upsert:true });
  res.sendStatus(204);
});
router.delete("/", async (req,res) => {
  if (typeof req.body?.endpoint !== "string") return res.sendStatus(400);
  await Subscription.deleteOne({ owner:req.user._id, endpoint:req.body.endpoint });
  res.sendStatus(204);
});
export default router;

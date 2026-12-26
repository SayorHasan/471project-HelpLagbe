import express from "express";
import { rateLimit } from "express-rate-limit";
import User from "../models/User.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(protect, authorizeRoles("customer", "provider"));

function numberOf(user) {
  const digits = String(user.phone || "").replace(/[ ()-]/g, "");
  return /^(?:\+?88)?01[3-9]\d{8}$/.test(digits) ? "+88" + digits.slice(-11) : "";
}

function configured() {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env;
  return Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_VERIFY_SERVICE_SID);
}

async function verify(path, body) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_VERIFY_SERVICE_SID: service } = process.env;
  const response = await fetch("https://verify.twilio.com/v2/Services/" + encodeURIComponent(service) + "/" + path, {
    method: "POST", body: new URLSearchParams(body), signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64") },
  });
  if (!response.ok) throw new Error("SMS verification unavailable");
  return response.json();
}

router.get("/", async (req, res) => {
  const user = await User.findById(req.user._id).select("phone +phoneProof");
  const number = numberOf(user);
  res.json({ configured: configured(), phone: number,
    verified: Boolean(number && user.phoneProof?.verifiedAt && user.phoneProof.number === number) });
});

router.post("/", rateLimit({ windowMs: 600000, limit: 15 }), async (req, res) => {
  const user = await User.findById(req.user._id).select("phone +phoneProof");
  const number = numberOf(user);
  if (!number) return res.status(400).json({ message: "Save a valid Bangladesh mobile number first." });
  if (!configured()) return res.status(503).json({ message: "SMS verification is not configured." });
  if (user.phoneProof?.verifiedAt && user.phoneProof.number === number)
    return res.json({ verified: true });
  const filter = { _id: user._id, phone: user.phone };
  const code = req.body?.code;
  try {
    if (req.body?.action === "send") {
      const sentAt = new Date();
      const locked = await User.updateOne({ ...filter,
        $nor: [{ "phoneProof.sentAt": { $gt: new Date(Date.now() - 60000) } }],
      }, { $set: { phoneProof: { number, sentAt } } });
      if (!locked.matchedCount) return res.status(429).json({ message: "Wait a minute before requesting another code." });
      const result = await verify("Verifications", { To: number, Channel: "sms" });
      if (!result.sid || result.to !== number) throw new Error();
      await User.updateOne({ ...filter, "phoneProof.sentAt": sentAt }, { $set: { "phoneProof.sid": result.sid } });
      return res.json({ sent: true });
    }
    if (user.phoneProof?.number !== number || !user.phoneProof.sid ||
        typeof code !== "string" || !/^\d{4,10}$/.test(code))
      return res.status(400).json({ message: "Request a code for your saved number first." });
    const result = await verify("VerificationCheck", { VerificationSid: user.phoneProof.sid, Code: code });
    if (result.status !== "approved" || result.to !== number)
      return res.status(400).json({ message: "Incorrect or expired code." });
    const saved = await User.updateOne({ ...filter, "phoneProof.sid": user.phoneProof.sid },
      { $set: { "phoneProof.verifiedAt": new Date() }, $unset: { "phoneProof.sid": 1 } });
    if (!saved.matchedCount) return res.status(409).json({ message: "Number changed. Please try again." });
    return res.json({ verified: true });
  } catch {
    return res.status(502).json({ message: "SMS check failed. Check the code or request another in a minute." });
  }
});
export default router;

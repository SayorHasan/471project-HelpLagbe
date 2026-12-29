import mongoose from "mongoose";
import User from "../models/User.js";
import Quotation from "../models/Quotation.js";
import { bookOffer } from "../controllers/bookingController.js";
import { Config } from "./catalogue.js";

export const Coupon = mongoose.model("Coupon", new mongoose.Schema({
  code: { type:String, unique:true, required:true },
  percent:Number, limit:Number, used:{ type:Number, default:0 },
  expiresAt:Date, enabled:{type:Boolean,default:true},
}, { timestamps:true }));

export function reject(message, statusCode = 409) {
  throw Object.assign(new Error(message), { statusCode });
}

export async function instantTerms({ providerId, category, tier, code }, session) {
  if (!mongoose.isObjectIdOrHexString(providerId) || typeof category !== "string" ||
      typeof tier !== "string" || (code && (typeof code !== "string" || !/^[A-Z0-9-]{3,24}$/.test(code)))) {
    reject("Invalid package or coupon.", 400);
  }
  const config = await Config.findOne({key:"main"}).session(session || null).lean();
  if (config?.maintenance || config?.instantEnabled === false) reject("Instant booking is paused.");
  const provider = await User.findOne({_id:providerId,role:"provider",isActive:true,providerVerification:"approved"})
    .select("servicePackages").session(session || null).lean();
  const pack = provider?.servicePackages?.find(p => p.category === category && p.tier === tier);
  if (!pack?.instant) reject("This package requires a quotation.");
  let discount = 0;
  if (code) {
    if (config?.couponsEnabled === false || !pack.discountCap) reject("Coupons are unavailable for this package.");
    const eligible = {code,enabled:true,expiresAt:{$gt:new Date()},percent:{$lte:pack.discountCap},
      $expr:{$lt:["$used","$limit"]}};
    const coupon = session
      ? await Coupon.findOneAndUpdate(eligible,{$inc:{used:1}},{session})
      : await Coupon.findOne(eligible);
    if (!coupon) reject("Coupon expired, exhausted or not valid for this package.");
    discount = Math.floor(pack.price * coupon.percent / 100);
    if (!discount) reject("This coupon gives less than one taka off.");
  }
  return {pack, price:pack.price-discount, pricing:{packagePrice:pack.price,discount,coupon:code || "",tier}};
}

export async function instantBooking(request, body, user, session) {
  const { pack, price, pricing } = await instantTerms({
    providerId:request.targetProvider, category:request.category, tier:body.packageTier, code:body.coupon,
  },session);
  if (pack.price !== request.budget || pack.minutes !== request.estimatedDurationMinutes ||
      pack.scope !== request.description || price !== body.expectedPrice ||
      (pack.warrantyDays || 0) !== body.expectedWarranty) reject("Package changed. Review its price, scope and warranty again.");
  const [quote] = await Quotation.create([{
    request:request._id,provider:request.targetProvider,price,proposal:pack.scope,
    estimatedDurationMinutes:pack.minutes,warrantyDays:pack.warrantyDays || 0,
  }],{session});
  return bookOffer({user,requestId:request._id,quotationId:quote._id,session,pricing});
}

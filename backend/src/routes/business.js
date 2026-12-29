import { Router } from "express";
import mongoose from "mongoose";
import { DateTime } from "luxon";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { requireAccess } from "../utils/adminAccess.js";
import { Config, invalidateCatalogue } from "../services/catalogue.js";
import { Coupon, instantTerms, reject } from "../services/instant.js";
import AdminAuditLog from "../models/AdminAuditLog.js";
import Booking from "../models/Booking.js";
import ServiceRequest from "../models/ServiceRequest.js";
import Availability from "../models/Availability.js";
import Review from "../models/Review.js";
import { getProviderBusyBookings } from "../utils/providerAvailability.js";
import { conflicts } from "../utils/jobFit.js";
import checkProviderAvailability from "../utils/checkProviderAvailability.js";
import { createBookingAlerts, publishAlerts } from "../services/bookingJourney.js";
import { emitToUsers } from "../realtime.js";

const router = Router();
const Expense = mongoose.model("Expense", new mongoose.Schema({
  owner:mongoose.Schema.Types.ObjectId, date:String, category:String, amount:Number, note:String,
}).index({owner:1,date:-1}));
const controls = [authorizeRoles("admin"), requireAccess("controls")];
const day = () => DateTime.now().setZone("Asia/Dhaka");
const validId = mongoose.isObjectIdOrHexString;
const text = (value,max) => typeof value === "string" && value.trim().length && value.length <= max;
router.use(protect, (req,res,next) => { res.set("Cache-Control","private, no-store"); next(); });

router.post("/preview", authorizeRoles("customer"), async (req,res) => {
  const {price,pricing,pack} = await instantTerms(req.body || {});
  res.json({price,pricing,warranty:pack.warrantyDays || 0});
});

router.get("/controls", ...controls, async (req,res) => {
  const config = await Config.findOne({key:"main"}).lean();
  res.json({config, coupons:await Coupon.find().sort({createdAt:-1}).lean()});
});

router.patch("/controls", ...controls, async (req,res) => {
  const {key,value,version} = req.body || {};
  if (!["maintenance","instantEnabled","couponsEnabled"].includes(key) ||
      typeof value !== "boolean" || !Number.isInteger(version)) reject("Invalid switch.",400);
  await mongoose.connection.transaction(async session => {
    const updated = await Config.findOneAndUpdate({key:"main",version},
      {$set:{[key]:value},$inc:{version:1}},{session});
    if (!updated) reject("Settings changed. Refresh first.");
    await audit(req,session,updated._id,"platform.switch",key+" = "+value);
  });
  invalidateCatalogue();
  res.json({success:true});
});

function audit(req,session,targetId,action,reason) {
  return AdminAuditLog.create([{actorId:req.user._id,targetId,targetType:"operations",action,reason}],{session});
}

router.post("/coupons", ...controls, async (req,res) => {
  const {code,percent,limit,expires} = req.body || {};
  const end = typeof expires === "string" && DateTime.fromISO(expires,{zone:"Asia/Dhaka"}).endOf("day");
  if (typeof code !== "string" || !/^[A-Z0-9-]{3,24}$/.test(code) ||
      !Number.isInteger(percent) || percent<1 || percent>50 || !Number.isInteger(limit) ||
      limit<1 || limit>100000 || !end?.isValid || end<=day()) reject("Check coupon terms and expiry.",400);
  try {
    await mongoose.connection.transaction(async session => {
      const [coupon] = await Coupon.create([{code,percent,limit,expiresAt:end.toJSDate()}],{session});
      await audit(req,session,coupon._id,"coupon.created",code+" "+percent+"%");
    });
  } catch (error) {
    if (error.code === 11000) reject("This coupon code is already in use.");
    throw error;
  }
  res.status(201).json({success:true});
});

router.patch("/coupons/:id", ...controls, async (req,res) => {
  const {enabled} = req.body || {};
  if (typeof enabled !== "boolean" || !validId(req.params.id)) reject("Invalid coupon.",400);
  await mongoose.connection.transaction(async session => {
    const coupon = await Coupon.findByIdAndUpdate(req.params.id,{$set:{enabled}},{session});
    if (!coupon) reject("Coupon unavailable.",404);
    await audit(req,session,coupon._id,"coupon.updated",coupon.code+" enabled = "+enabled);
  });
  res.json({success:true});
});

router.get("/executive", ...controls, async (req,res) => {
  const since = day().startOf("day").minus({days:29}).toJSDate();
  const [requests,customers,receipts] = await Promise.all([
    ServiceRequest.aggregate([{$match:{createdAt:{$gte:since}}},{$group:{_id:"$status",n:{$sum:1}}}]),
    Booking.aggregate([{$match:{status:"completed",createdAt:{$gte:since}}},
      {$group:{_id:"$customer",jobs:{$sum:1}}},
      {$group:{_id:null,total:{$sum:1},repeat:{$sum:{$cond:[{$gt:["$jobs",1]},1,0]}}}}]),
    Booking.aggregate([{$match:{status:"completed",paymentStatus:"paid","refund.status":{$ne:"refunded"}}},
      {$match:{$expr:{$gte:[{$ifNull:["$paymentPaidAt",{$ifNull:["$cashConfirmedAt","$startTime"]}]},since]}}},
      {$group:{_id:null,received:{$sum:{$ifNull:["$paymentAmount","$agreedPrice"]}},savings:{$sum:"$pricing.discount"}}}]),
  ]);
  res.json({requests:requests.reduce((n,r)=>n+r.n,0), hired:requests.find(r=>r._id==="hired")?.n || 0,
    customers:customers[0]?.total || 0, repeat:customers[0]?.repeat || 0,
    received:receipts[0]?.received || 0, savings:receipts[0]?.savings || 0});
});

router.get("/search", authorizeRoles("customer","provider"), async (req,res) => {
  const q = req.query.q;
  if (!text(q,90) || q.trim().length<2) reject("Enter at least two characters.",400);
  const pattern = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i");
  const {role,_id} = req.user;
  const ids = validId(q) ? [{_id:q}] : [];
  const jobs = await Booking.find({[role]:_id,$or:[...ids,{jobTitle:pattern},{jobCategory:pattern},{serviceArea:pattern}]})
    .sort({createdAt:-1}).limit(10).select("jobTitle status").lean();
  const rows = jobs.map(job=>({id:job._id,label:job.jobTitle,status:job.status,path:"/"+role+"/bookings/"+job._id}));
  if (role==="customer") {
    const requests = await ServiceRequest.find({customer:_id,$or:[...ids,{requestId:pattern},{title:pattern},{category:pattern}]})
      .sort({createdAt:-1}).limit(8).select("title status booking").lean();
    for (const r of requests) rows.push({id:r._id,label:"Request · "+r.title,status:r.status,
      path:r.booking?"/customer/bookings/"+r.booking:"/customer/requests/"+r._id+"/quotations"});
  }
  res.json({rows});
});

router.get("/records", authorizeRoles("customer","provider"), async (req,res) => {
  const provider = req.user.role==="provider";
  const owner = req.user._id;
  const fields = "jobTitle jobCategory serviceArea startTime status paymentStatus paymentAmount agreedPrice refund.status warrantyUntil revisit paymentPaidAt cashConfirmedAt";
  const jobs = await Booking.find({[req.user.role]:owner})
    .select(fields+(provider?" +payout":" serviceAddress")).populate(provider?"customer":"provider","name")
    .sort({startTime:-1}).lean();
  if (!provider) return res.json({jobs});
  const [rating] = await Review.aggregate([{$match:{provider:owner}},
    {$group:{_id:null,average:{$avg:"$rating"},reviews:{$sum:1}}}]);
  const expenses = await Expense.find({owner}).sort({date:-1}).lean();
  res.json({jobs,expenses,rating,approved:req.user.providerVerification==="approved",
    skills:req.user.skills, categories:req.user.serviceCategories,years:req.user.experienceYears});
});

router.post("/expenses", authorizeRoles("provider"), async (req,res) => {
  const {category,date,amount,note=""} = req.body || {};
  if (!["Materials","Transport","Tools","Other"].includes(category) ||
      typeof date!=="string" || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !DateTime.fromISO(date).isValid || date>day().toISODate() ||
      !Number.isSafeInteger(amount) || amount<1 || amount>10000000 ||
      typeof note!=="string" || note.length>150) reject("Check expense date, type and whole taka amount.",400);
  await Expense.create({owner:req.user._id,date,category,amount,note});
  res.status(201).json({success:true});
});
router.delete("/expenses/:id", authorizeRoles("provider"), async (req,res) => {
  if (!validId(req.params.id) || !(await Expense.deleteOne({_id:req.params.id,owner:req.user._id})).deletedCount)
    reject("Expense not found.",404);
  res.json({success:true});
});

router.post("/revisit/:id", authorizeRoles("customer","provider"), async (req,res) => {
  if (!validId(req.params.id)) reject("Invalid booking.",400);
  const {action,issue,start,response} = req.body || {};
  const customer = req.user.role === "customer";
  const notices = await mongoose.connection.transaction(async session => {
    const job = await Booking.findOne({_id:req.params.id,[req.user.role]:req.user._id,status:"completed"}).session(session);
    if (!job) reject("Completed booking not found.",404);
    const visit = job.revisit;
    if (customer && action==="request" && (!visit || visit.status==="declined")) {
      const time = typeof start==="string" && DateTime.fromISO(start,{zone:"Asia/Dhaka"});
      if (!text(issue,500) || !time?.isValid || time<=day() || !(job.warrantyUntil>=time.toJSDate()))
        reject("Describe the issue and choose a future time within warranty.",400);
      job.revisit = {status:"requested",issue,startTime:time.toJSDate(),endTime:time.plus({hours:1}).toJSDate(),requestedAt:new Date()};
    } else if (!customer && visit?.status==="requested" && action==="approve") {
      if (req.user.providerVerification!=="approved" || visit.startTime<=new Date()) reject("Approval or a new time is required.");
      const schedule = await Availability.findOne({provider:job.provider}).session(session);
      if (!schedule || !schedule.online || !checkProviderAvailability(schedule,visit.startTime,visit.endTime).available ||
        conflicts(schedule,await getProviderBusyBookings([job.provider],session),visit.startTime,visit.endTime))
        reject("Time unavailable. Decline with an alternative time.");
      await Availability.updateOne({_id:schedule._id},{$push:{revisitSlots:{booking:job._id,startTime:visit.startTime,endTime:visit.endTime}},
        $inc:{bookingVersion:1}},{session});
      visit.status="scheduled";
    } else if (!customer && visit?.status==="requested" && action==="decline" && text(response,300)) {
      visit.status="declined";
      visit.response=response;
    } else if (customer && action==="complete" && visit?.status==="scheduled" && visit.startTime<=new Date()) {
      visit.status="completed";
    } else reject("That revisit action is unavailable.");
    await job.save({session});
    return createBookingAlerts({
      id: job.id, customer: job.customer, provider: job.provider,
      jobTitle: job.jobTitle, startTime: job.revisit.startTime, agreedPrice: 0,
    }, "Warranty revisit " + job.revisit.status, session);
  });
  publishAlerts(notices);
  emitToUsers(notices.map(n=>n.recipient),"booking:updated",{bookingId:req.params.id});
  res.json({success:true});
});
router.use((err,req,res,next) => {
  if (err.statusCode && err.statusCode<500) return res.status(err.statusCode).json({message:err.message});
  next(err);
});
export default router;

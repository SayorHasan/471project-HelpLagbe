import { Router } from "express";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Complaint from "../models/Complaint.js";
import Review from "../models/Review.js";
import CustomerReview from "../models/CustomerReview.js";
import Quotation from "../models/Quotation.js";
import ServiceRequest from "../models/ServiceRequest.js";
import AdminAuditLog from "../models/AdminAuditLog.js";
import { can, requireAccess, adminLevel } from "../utils/adminAccess.js";
import Availability from "../models/Availability.js";
import { connectedProviders, disconnectUserSockets } from "../realtime.js";

const router = Router();
const isId = mongoose.isObjectIdOrHexString;
const size = 20;
const summary = "jobTitle jobCategory status agreedPrice paymentStatus paymentMethod paymentAmount startTime createdAt";
const person = "name email phone role adminLevel providerVerification isActive createdAt";
const cases = "subject status createdAt booking category slaDueAt";
router.use(rateLimit({ limit:120, windowMs:60000, keyGenerator:req => String(req.user._id) }));
router.use((req,res,next) => {
  res.set("Cache-Control","no-store");
  const page = Number(req.query.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 10000) return res.sendStatus(400);
  req.offset = (page-1)*size;
  next();
});

router.patch("/users/:id/access",requireAccess("roles"), async (req,res) => {
  const { level, reason } = req.body || {};
  if (!isId(req.params.id) || String(req.user._id) === req.params.id.toLowerCase() ||
    !["super","support","operations","finance"].includes(level) ||
    typeof reason !== "string" || reason.trim().length < 5 || reason.length > 500)
    return res.status(400).json({message:"Choose another admin and give a reason of 5–500 characters."});
  const changed = await mongoose.connection.transaction(async session => {
    const target = await User.findOne({_id:req.params.id,role:"admin"}).session(session);
    if (!target || adminLevel(target) === level) return false;
    const metadata = {from:adminLevel(target),to:level};
    await User.updateOne({_id:target._id},{$set:{adminLevel:level},$inc:{tokenVersion:1},
      $push:{lifecycleHistory:{action:"role_changed",actorId:req.user._id,reason:reason.trim(),metadata}}},{session});
    await AdminAuditLog.create([{actorId:req.user._id,action:"admin.access_changed",targetType:"user",
      targetId:target._id,reason:reason.trim(),metadata}],{session});
    return true;
  });
  if (!changed) return res.status(409).json({message:"Choose an existing admin and a different access level."});
  disconnectUserSockets(req.params.id);
  res.sendStatus(204);
});

router.get("/search", async (req,res) => {
  const { q } = req.query;
  if (typeof q !== "string" || q.trim().length < 2 || q.length > 100) return res.sendStatus(400);
  const term = q.trim();
  const pattern = new RegExp(term.replace(/[.*+?^$()|[\]\\]/g,"\\$&"),"i");
  const ids = isId(term) ? [{_id:term}] : [];
  const users = can(req.user,"users") ? await User.find({$or:[...ids,{name:pattern},{email:pattern},{phone:pattern}]})
    .select(person).sort({_id:-1}).skip(req.offset).limit(size+1).lean() : [];
  const matches = [...ids,{jobTitle:pattern},{jobCategory:pattern}];
  if (can(req.user,"finance")) matches.push({localTransaction:term},{stripePaymentIntentId:term},
    {stripeCheckoutSessionId:term},{"refund.reference":term},{"payout.reference":term});
  if (isId(term)) matches.push({request:term},{quotation:term});
  const [jobs,requests,complaints] = await Promise.all([
    Booking.find({$or:matches}).select(summary).sort({_id:-1}).skip(req.offset).limit(size+1).lean(),
    can(req.user,"requests") ? ServiceRequest.find({$or:[...ids,{requestId:pattern},{title:pattern}]})
      .select("requestId title area status preferredStart customer booking").sort({_id:-1}).skip(req.offset).limit(size+1).lean() : [],
    can(req.user,"cases") ? Complaint.find({$or:[...ids,{subject:pattern}]})
      .select(cases).sort({_id:-1}).skip(req.offset).limit(size+1).lean() : [],
  ]);
  res.json({users:users.slice(0,size),jobs:jobs.slice(0,size),requests:requests.slice(0,size),
    complaints:complaints.slice(0,size),more:[users,jobs,requests,complaints].some(rows => rows.length>size)});
});

router.get("/users/:id",requireAccess("users"),async (req,res) => {
  if (!isId(req.params.id)) return res.sendStatus(400);
  const user = await User.findById(req.params.id).select(person+" emailVerified serviceAreas serviceCategories lifecycleHistory").lean();
  if (!user) return res.sendStatus(404);
  const id = user._id;
  const involved = {$or:[{customer:id},{provider:id}]};
  const queue = {$or:[{complainant:id},{againstUser:id}]};
  const pageOf = query => query.sort({createdAt:-1,_id:-1}).skip(req.offset).limit(size+1).lean();
  const [jobs,complaints,received,given,totals] = await Promise.all([
    pageOf(Booking.find(involved).select(summary+" paymentPaidAt refund.status")),
    pageOf(Complaint.find(queue).select(cases+" againstUser complainant")),
    pageOf(Review.find(involved).select("customer provider booking rating comment createdAt")),
    pageOf(CustomerReview.find(involved).select("customer provider booking rating comment createdAt")),
    Booking.aggregate([{ $match:involved },{ $group:{_id:null,count:{$sum:1},
      completed:{$sum:{$cond:[{$eq:["$status","completed"]},1,0]}},
      paid:{$sum:{$cond:[{$and:[{$eq:["$paymentStatus","paid"]},{$ne:["$refund.status","refunded"]}]},
        {$ifNull:["$paymentAmount","$agreedPrice"]},0]}}} }]),
  ]);
  const more = [jobs,complaints,received,given].some(list => list.length>size);
  res.json({user,totals:totals[0]||{},more,jobs:jobs.slice(0,size),complaints:complaints.slice(0,size),
    reviews:[...received.slice(0,size).map(r=>({...r,by:"Customer"})),...given.slice(0,size).map(r=>({...r,by:"Provider"}))]});
});

router.get("/bookings/:id",requireAccess("bookings"),async (req,res) => {
  if (!isId(req.params.id)) return res.sendStatus(400);
  const investigate = can(req.user,"cases");
  const finance = can(req.user,"finance");
  const job = await Booking.findById(req.params.id).select(summary+" customer provider request quotation endTime statusHistory cancelledAt onTheWayAt arrivedAt workSubmittedAt paymentPaidAt cashConfirmedAt earlyStartRequest reschedule scheduleLog warrantyUntil refund +payout"+
    (finance ? " stripePaymentIntentId stripeCheckoutSessionId localTransaction" : "")+
    (investigate ? " cancellationReason completionNotes beforeImages afterImages serviceArea jobDescription" : ""))
    .populate("customer provider","name").lean();
  if (!job) return res.sendStatus(404);
  const [request,offers,complaints,reviews,feedback,checks] = await Promise.all([
    ServiceRequest.findById(job.request).select("requestId createdAt statusHistory"+(investigate?" referenceImages":"")).lean(),
    Quotation.find(finance && !investigate ? {_id:job.quotation} : {request:job.request})
      .select("price status offers createdAt provider statusHistory"+(investigate?" proposal":"")).populate("provider","name").lean(),
    investigate ? Complaint.find({booking:job._id}).select(cases+" description timeline resolvedAt resolutionOutcome").lean():[],
    investigate ? Review.find({booking:job._id}).select("rating comment createdAt").lean():[],
    investigate ? CustomerReview.find({booking:job._id}).select("rating comment createdAt").lean():[],
    finance ? AdminAuditLog.find({targetType:"booking",targetId:job._id}).select("timestamp reason").lean():[],
  ]);
  const events = [];
  function add(at,title,detail) { if(at) events.push({at,title,detail}); }
  add(request?.createdAt,"Request posted",request?.requestId);
  for (const item of offers) {
    add(item.createdAt,"Quote from "+(item.provider?.name || "provider"),"৳"+(item.offers?.[0]?.price ?? item.price));
    for (const offer of item.offers?.slice(1)||[]) add(offer.createdAt,"Revised offer","৳"+offer.price);
  }
  add(job.createdAt,"Booking confirmed","৳"+job.agreedPrice);
  for (const step of [...(request?.statusHistory||[]),...(job.statusHistory||[]),...offers.flatMap(o=>o.statusHistory||[])]) {
    const actor = ["customer","provider"].find(role=>job[role]?._id.equals(step.changedBy));
    add(step.changedAt,step.status.replaceAll("-"," "),actor ? actor+" · "+job[actor].name : undefined);
  }
  for (const entry of job.scheduleLog||[]) add(entry.at,"Reschedule · "+entry.action,
    entry.actor+" · "+new Date(entry.start).toLocaleString("en-GB",{ timeZone:"Asia/Dhaka" })+" Dhaka");
  add(job.earlyStartRequest?.requestedAt,"Early start requested");
  add(job.earlyStartRequest?.respondedAt,"Early start · "+job.earlyStartRequest?.status);
  add(job.onTheWayAt,"On the way");
  add(job.arrivedAt,"Provider arrived");
  add(job.workSubmittedAt,"Work submitted",job.completionNotes);
  add(job.cancelledAt,"Booking cancelled",job.cancellationReason);
  add(job.paymentPaidAt || job.cashConfirmedAt,"Payment received",job.paymentMethod);
  for (const [name,item] of [["Refund",job.refund],["Withdrawal",job.payout]]) {
    add(item?.requestedAt,name+" requested");
    add(item?.decidedAt,name+" decision",item?.status==="refunded"?"approved":item?.status);
    add(item?.completedAt,name+" completed");
  }
  for(const c of complaints) {
    add(c.createdAt,"Complaint opened",c.subject);
    for(const item of c.timeline||[]) add(item.createdAt,"Complaint · "+item.status,item.note);
    add(c.resolvedAt,"Complaint closed",c.resolutionOutcome);
  }
  if (!investigate) for (const item of offers) delete item.offers;
  for(const item of [...reviews,...feedback]) add(item.createdAt,"Review · "+item.rating+"/5",item.comment);
  for(const check of checks) add(check.timestamp,"Payment review",check.reason);
  if (!finance) { delete job.payout; if(job.refund) job.refund={status:job.refund.status}; }
  const timeline = [...new Map(events.map(e=>[JSON.stringify(e),e])).values()].sort((a,b)=>a.at-b.at);
  res.json({job,request,offers,complaints,timeline});
});

function queues(now,hours) {
  const paid = {paymentStatus:"paid"};
  const jobs = "jobTitle agreedPrice paymentStatus paymentMethod paymentAmount createdAt updatedAt";
  return {
    overdue:["cases", Complaint, [{ $match:{status:{$in:["open","in-review"]},slaDueAt:{$lt:now}} }], cases, {slaDueAt:1}],
    verification:["providers",User,[{$match:{role:"provider",providerVerification:"pending",isActive:true}}],person],
    unmatched:["requests",ServiceRequest,[
      {$match:{status:"active",preferredStart:{$gt:now},createdAt:{$lte:new Date(+now-hours*3600000)}}},
      {$lookup:{from:Quotation.collection.name,localField:"_id",foreignField:"request",pipeline:[{$limit:1},{$project:{_id:1}}],as:"quotes"}},
      {$match:{"quotes.0":{$exists:false}}},
    ],"requestId title category area preferredStart createdAt customer urgent targetProvider",{preferredStart:1}],
    discrepancies:["finance",Booking,[
      {$match:paid},{$lookup:{from:AdminAuditLog.collection.name,localField:"_id",foreignField:"targetId",
        pipeline:[{$match:{action:"payment.reconciled"}},{$sort:{timestamp:-1,_id:-1}},{$limit:1}],as:"checks"}},
      {$match:{$or:[
        {"checks.0.metadata.matched":false},
        {paymentAmount:null},{$expr:{$ne:["$agreedPrice","$paymentAmount"]}},
        {paymentMethod:"cash",cashReceiptStatus:{$ne:"received"}},
        {paymentMethod:"sslcommerz",localTransaction:null},
        {paymentMethod:"card",stripePaymentIntentId:null,stripeCheckoutSessionId:null},
        {paymentMethod:null},
      ]}},
    ],jobs],
    refunds:["finance",Booking,[{$match:{"refund.status":{$in:["requested","approved"]}}}],jobs+" refund.status"],
    withdrawals:["finance",Booking,[{$match:{"payout.status":"requested"}}],jobs],
    appeals:["providers",User,[
      {$match:{role:{$in:["customer","provider"]},isActive:false,"appeal.submittedAt":{$exists:true},"appeal.decision":null}},
      {$set:{lastSuspension:{$arrayElemAt:[{$filter:{input:{$ifNull:["$lifecycleHistory",[]]},as:"entry",
        cond:{$in:["$$entry.action",["suspended","reactivated"]]}}},-1]}}},
    ],person+" appeal.message appeal.submittedAt appeal.suspensionReasonCode appeal.suspensionReason lastSuspension.action lastSuspension.reasonCode lastSuspension.reason"],
    flagged:["users",Booking,[
      {$match:{status:"cancelled",cancelledAt:{$gte:new Date(+now-30*86400000)},cancelledBy:{$ne:null}}},
      {$group:{_id:"$cancelledBy",count:{$sum:1},createdAt:{$max:"$cancelledAt"}}},
      {$match:{count:{$gte:3}}},
      {$lookup:{from:User.collection.name,localField:"_id",foreignField:"_id",as:"account"}},
      {$set:{name:{$first:"$account.name"}}},
    ],"name count createdAt",{count:-1}],
  };
}

router.get("/attention",async (req,res) => {
  const hours = Number(req.query.hours ?? 2);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) return res.sendStatus(400);
  const entries = Object.entries(queues(new Date(),hours)).filter(([, [permission]])=>can(req.user,permission));
  if (req.query.kind !== undefined) {
    const queue = entries.find(([key])=>key===req.query.kind);
    if (!queue) return res.sendStatus(403);
    const [,Model,pipeline,fields,order={createdAt:1}] = queue[1];
    const rows = await Model.aggregate([...pipeline,{$sort:{...order,_id:1}},{$skip:req.offset},{$limit:size+1},
      {$project:Object.fromEntries(fields.split(" ").map(k=>[k,1]))}]);
    return res.json({rows:rows.slice(0,size),more:rows.length>size});
  }
  const counts = await Promise.all(entries.map(async ([key,[,Model,pipeline]]) => {
    const [result] = await Model.aggregate([...pipeline,{$count:"count"}]);
    return [key,result?.count || 0];
  }));
  res.json({counts:Object.fromEntries(counts)});
});

router.get("/live",requireAccess("matching"),async (req,res) => {
  const kind = req.query.kind ?? "active";
  if (!["active","scheduled","late","requests","providers"].includes(kind)) return res.sendStatus(400);
  const now = new Date();
  const active = {status:"in-progress"};
  const scheduled = {status:"confirmed",startTime:{$gte:now}};
  const late = {status:"confirmed",startTime:{$lt:now}};
  const open = {status:"active",preferredStart:{$gt:now}};
  const page = query => query.skip(req.offset).limit(size+1).lean();

  async function presence() {
    const ids = await connectedProviders();
    if (!ids) return {count:null,rows:[]};
    const query = User.find({_id:{$in:ids},role:"provider",providerVerification:"approved",isActive:true});
    if (kind !== "providers") return {count:await query.countDocuments(),rows:[]};
    const [count,people] = await Promise.all([
      query.clone().countDocuments(),
      page(query.select("name serviceAreas serviceCategories").sort({name:1,_id:1})),
    ]);
    const paused = new Set((await Availability.distinct("provider",{
      provider:{$in:people.map(p=>p._id)},online:false,
    })).map(String));
    return {count,rows:people.map(p=>({...p,accepting:!paused.has(String(p._id))}))};
  }

  const [providers,inProgress,upcoming,pastStart,requests,byArea,records] = await Promise.all([
    presence(),
    Booking.countDocuments(active), Booking.countDocuments(scheduled), Booking.countDocuments(late),
    ServiceRequest.countDocuments(open),
    ServiceRequest.aggregate([{$match:open},{$group:{_id:"$area",count:{$sum:1}}},
      {$sort:{count:-1,_id:1}},{$limit:5}]),
    kind==="providers" ? null : kind==="requests"
      ? page(ServiceRequest.find(open).select("requestId title category area urgent preferredStart customer createdAt")
        .sort({urgent:-1,preferredStart:1,_id:1}))
      : page(Booking.find({active,scheduled,late}[kind])
        .select("jobTitle jobCategory serviceArea startTime endTime arrivedAt onTheWayAt workSubmittedAt")
        .populate("provider","name").sort({startTime:1,_id:1})),
  ]);
  const rows = records ?? providers.rows;
  res.json({asOf:now,counts:{active:inProgress,scheduled:upcoming,late:pastStart,
    requests,providers:providers.count},byArea,rows:rows.slice(0,size),more:rows.length>size});
});

router.get("/reports",requireAccess("reports"),async (req,res) => {
  const days = Number(req.query.days || 30);
  if (![7,30,90].includes(days)) return res.sendStatus(400);
  const now = new Date();
  const start = new Date(+now + 21600000);
  start.setUTCHours(-6,0,0,0);
  start.setUTCDate(start.getUTCDate()-days+1);
  const daily = (model,field,match={},metrics={}) => model.aggregate([
    {$match:{...match,[field]:{$gte:start,$lte:now}}},
    {$group:{_id:{$dateToString:{date:"$"+field,format:"%Y-%m-%d",timezone:"Asia/Dhaka"}},count:{$sum:1},...metrics}},
  ]);
  const financial = can(req.user,"finance");
  const [requests,bookings,cancellations,customers,providers,paid] = await Promise.all([
    daily(ServiceRequest,"createdAt"),daily(Booking,"createdAt"),daily(Booking,"cancelledAt",{status:"cancelled"}),
    daily(User,"createdAt",{role:"customer"}),daily(User,"createdAt",{role:"provider"}),
    financial ? daily(Booking,"paymentPaidAt",{paymentStatus:"paid"},{
      gross:{$sum:{$ifNull:["$paymentAmount","$agreedPrice"]}},
      refunds:{$sum:{$cond:[{$eq:["$refund.status","refunded"]},{$ifNull:["$paymentAmount","$agreedPrice"]},0]}},
      commission:{$sum:{$ifNull:["$payout.commission",0]}},
    }) : [],
  ]);
  const rows = Array.from({length:days},(_,i)=>{
    const date = new Date(+start+i*86400000+21600000).toISOString().slice(0,10);
    const metric = (list,key="count")=>list.find(row=>row._id===date)?.[key] || 0;
    return {date,requests:metric(requests),bookings:metric(bookings),cancellations:metric(cancellations),
      customers:metric(customers),providers:metric(providers),
      ...(financial && {gross:metric(paid,"gross"),refunds:metric(paid,"refunds"),commission:metric(paid,"commission")})};
  });
  res.json({rows});
});
export default router;

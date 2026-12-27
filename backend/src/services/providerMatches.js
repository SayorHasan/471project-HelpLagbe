import mongoose from "mongoose";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Quotation from "../models/Quotation.js";
import ServiceRequest from "../models/ServiceRequest.js";
import Availability from "../models/Availability.js";
import { buildProviderMatchFilter } from "../utils/providerNotifications.js";
import { getProviderBusyBookings, isProviderFreeForRequest } from "../utils/providerAvailability.js";
import { score, shortlist } from "../utils/jobFit.js";

const snapshot = new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  providers: [{ provider: mongoose.Schema.Types.ObjectId, position: Number, newcomer: Boolean }],
  createdAt: { type: Date, default: Date.now },
});
const MatchSnapshot = mongoose.model("MatchSnapshot", snapshot);

export async function reliability(ids) {
  const filter = { provider: { $in: ids } };
  const [jobs, responses, ratings] = await Promise.all([
    Booking.aggregate([
      { $match: { ...filter, status: { $in: ["completed", "cancelled"] } } },
      { $group: { _id: "$provider", jobs: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
    ]),
    Quotation.aggregate([
      { $match: filter },
      { $lookup: { from: ServiceRequest.collection.name, localField: "request", foreignField: "_id", as: "job" } },
      { $unwind: "$job" },
      { $group: { _id: "$provider", minutes: { $avg: { $divide: [{ $subtract: ["$createdAt", "$job.createdAt"] }, 60000] } } } },
    ]),
    Review.aggregate([{ $match: filter }, { $group: { _id: "$provider", rating: { $avg: "$rating" } } }]),
  ]);
  const stats = new Map(ids.map(id => [String(id), { jobs: 0, completed: 0 }]));
  for (const { _id, ...values } of [...jobs, ...responses, ...ratings]) Object.assign(stats.get(String(_id)), values);
  for (const row of stats.values()) {
    if (row.jobs) row.completion = row.completed / row.jobs;
    if (row.minutes != null) row.minutes = Math.max(0, row.minutes);
  }
  return stats;
}

export async function matches(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
  const job = await ServiceRequest.findOne({ _id: req.params.id, customer: req.user._id,
    status: "active", preferredStart: { $gt: new Date() } }).lean();
  const filter = job && buildProviderMatchFilter(job);
  if (!filter) return res.json({ providers: [] });
  if (job.targetProvider) filter._id = job.targetProvider;
  const candidates = await User.find(filter).select("name skills serviceLocation serviceCharges").lean();
  const ids = candidates.map(c => c._id);
  const [plans, busy] = await Promise.all([
    Availability.find({ provider: { $in: ids } }).lean(), getProviderBusyBookings(ids),
  ]);
  const schedules = new Map(plans.map(a => [String(a.provider), a]));
  const eligible = candidates.filter(p => isProviderFreeForRequest(schedules.get(String(p._id)),
    busy.filter(b => b.provider.equals(p._id)), job, p));
  if (!eligible.length) return res.json({ providers: [] });
  const stats = await reliability(eligible.map(p => p._id));
  const providers = shortlist(eligible.map(p => {
    const row = stats.get(String(p._id));
    return { _id: p._id, name: p.name, rating: row.rating, jobs: row.jobs, completed: row.completed,
      score: score(p, job, row) };
  }));
  if (!job.targetProvider) {
    await MatchSnapshot.updateOne({ _id: job._id }, { $setOnInsert: {
      providers: providers.map((p, index) => ({ provider: p._id, position: index + 1, newcomer: p.jobs < 3 })),
    } }, { upsert: true });
  }
  res.set("Cache-Control", "no-store").json({ providers });
}

export async function outcomes(req, res) {
  const rows = await MatchSnapshot.aggregate([
    { $lookup: { from: Booking.collection.name, localField: "_id", foreignField: "request", as: "booking" } },
    { $unwind: "$providers" },
    { $group: { _id: { position: "$providers.position", newcomer: "$providers.newcomer" },
      shown: { $sum: 1 }, booked: { $sum: { $cond: [{ $in: ["$providers.provider", "$booking.provider"] }, 1, 0] } },
      completed: { $sum: { $cond: [{ $in: ["$providers.provider", { $map: {
        input: { $filter: { input: "$booking", as: "b", cond: { $eq: ["$$b.status", "completed"] } } },
        as: "b", in: "$$b.provider",
      } }] }, 1, 0] } },
    } },
    { $sort: { "_id.position": 1 } },
  ]);
  res.json({ rows });
}

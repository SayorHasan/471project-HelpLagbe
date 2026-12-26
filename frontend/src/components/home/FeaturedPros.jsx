import { ArrowRight, BadgeCheck, Headset, MessagesSquare, ReceiptText, ShieldCheck, Star } from "lucide-react";
import { Link } from "react-router-dom";
import UserAvatar from "../common/UserAvatar";
import { formatRate, lowestCharge } from "./rates";

const safeguards = [
  [ShieldCheck, "NID & skill verified"],
  [ReceiptText, "Upfront price quotes"],
  [MessagesSquare, "Live job tracking & chat"],
  [Headset, "24-hour support resolution target"],
];

function ProCard({ pro }) {
  const charge = lowestCharge(pro.serviceCharges);
  const jobs = pro.completedJobs;
  return (
    <article className="home-pro">
      <div className="pro-identity">
        <UserAvatar user={pro} className="home-avatar" aria-hidden="true" />
        <div>
          <h3>{pro.name} <BadgeCheck size={17} aria-label="Verified" /></h3>
          <p>{charge?.category || pro.serviceCategories?.[0] || "Service professional"}</p>
        </div>
      </div>
      <div className="pro-record">
        {pro.rating?.reviewCount > 0 ? (
          <span><Star size={15} fill="currentColor" /> {Number(pro.rating.averageRating).toFixed(1)} ({pro.rating.reviewCount})</span>
        ) : <span>No reviews yet</span>}
        {jobs != null && <span>{jobs} {jobs === 1 ? "job" : "jobs"} completed</span>}
      </div>
      <strong>{formatRate(charge)}</strong>
      <Link to={`/professionals/${pro._id}`} aria-label={`View profile of ${pro.name}`}>View Profile</Link>
    </article>
  );
}

export default function FeaturedPros({ area, directory, onRetry }) {
  return (
    <section className="container home-section" id="why-us">
      <div className="home-heading">
        <h2>Top verified pros in {area}</h2>
        <Link to={`/professionals?area=${encodeURIComponent(area)}`}>See all <ArrowRight size={16} /></Link>
      </div>
      {!directory ? <p role="status">Finding professionals in {area}…</p>
        : directory.error ? (
          <p role="alert">We couldn’t load local profiles. <button className="home-retry" onClick={onRetry}>Try again</button></p>
        ) : directory.pros.length ? (
          <div className="home-pros">
            {directory.pros.slice(0, 4).map((pro) => <ProCard key={pro._id} pro={pro} />)}
          </div>
        ) : (
          <p role="status">No verified professionals listed in {area} yet. <Link className="home-retry" to="/#home">Choose another area</Link></p>
        )}
      <ul className="home-trust" aria-label="Trust and safety">
        {safeguards.map(([Icon, label]) => <li key={label}><Icon size={22} />{label}</li>)}
      </ul>
    </section>
  );
}

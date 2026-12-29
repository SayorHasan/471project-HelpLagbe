import { useRef } from "react";
import { BadgeCheck, Camera, Trash2, Star, MapPin, BriefcaseBusiness, Wallet, Images, Smartphone, Heart, UserRound } from "lucide-react";
import UserAvatar from "./UserAvatar";
import { T } from "../../Language";
import "./profileHeader.css";

const reviews = ["profile-reviews", "Ratings & Reviews", Star];
const phone = ["profile-verification", "Mobile verification", Smartphone];
const providerLinks = [
  ["profile-personal","Personal Information",UserRound],
  ["profile-work","Work Details",BriefcaseBusiness],
  ["profile-area","Areas you serve",MapPin],
  ["profile-prices","Pricing",Wallet],
  ["profile-portfolio","Portfolio",Images],
  reviews, phone
];
const customerLinks = [["profile-saved","Favourites & addresses",Heart], reviews, phone];

export default function ProfileHeader({profile, provider=false, busy, uploading, onChange, onRemove, children}) {
  const file = useRef(null);
  const approved = profile.providerVerification === "approved";
  function jump(id) {
    const section = document.getElementById(id);
    section?.focus({preventScroll:true});
    section?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <section className="account-hero">
    <div className="account-intro">
      <div className="account-photo">
        <UserAvatar user={profile} className="account-avatar" aria-hidden="true"/>
        <button type="button" disabled={busy} aria-label="Change photo" title="Change photo" onClick={()=>file.current.click()}><Camera size={17}/></button>
        <input hidden ref={file} type="file" accept="image/jpeg,image/png,image/webp" onChange={onChange} disabled={busy}/>
      </div>
      <div className="account-identity">
        <h2>{profile.name}</h2>
        <div className="account-meta">
          <span className={provider && approved?"account-approved":""}>{provider && approved ? <BadgeCheck size={16}/> : <UserRound size={15}/>}
            <T>{provider ? approved ? "Approved provider" : "Provider" : "Customer"}</T>
          </span>
          {provider && !approved && <small>Verification · {profile.providerVerification}</small>}
          {provider && <small>{profile.email}</small>}
          {uploading ? <small role="status"><T>Saving...</T></small> : profile.profileImage &&
            <button type="button" disabled={busy} onClick={onRemove}><Trash2 size={14}/><T>Remove photo</T></button>}
        </div>
      </div>
      <div className="account-actions">{children}</div>
    </div>
    <nav aria-label="Profile sections">
      {(provider?providerLinks:customerLinks).map(([id,label,Icon])=>
        <button type="button" key={id} onClick={()=>jump(id)}><Icon size={16}/><T>{label}</T></button>)}
    </nav>
  </section>;
}

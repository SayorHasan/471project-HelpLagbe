export const money = value => (value < 0 ? "−৳" : "৳") + Math.abs(Number(value || 0)).toLocaleString("en-BD",{maximumFractionDigits:2});
export const when = value => new Date(value).toLocaleString("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});

export function readRecent(key) {
  try {
    const rows=JSON.parse(localStorage.getItem(key) || "[]");
    return rows.filter(r=>typeof r?.id==="string" && typeof r.name==="string").slice(0,6);
  } catch { return []; }
}

export function rememberProfessional(owner,pro) {
  const key="hl-recent-"+owner;
  try {
    const rows=[{id:pro._id,name:pro.name},...readRecent(key).filter(p=>p.id!==pro._id)];
    localStorage.setItem(key,JSON.stringify(rows.slice(0,6)));
  } catch { /* Browsing still works when storage is disabled. */ }
}

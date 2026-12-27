import { SERVICE_AREAS } from "../constants/serviceOptions.js";

// Approximate neighbourhood centres for map previews and distance estimates.
export const areaCenters = {
  Badda: [23.7805, 90.4267],
  Banani: [23.7904, 90.4078],
  Bashundhara: [23.8191, 90.4526],
  Dhanmondi: [23.7465, 90.376],
  Gulshan: [23.7925, 90.4167],
  Mirpur: [23.8069, 90.3687],
  Mohakhali: [23.7806, 90.4006],
  Mohammadpur: [23.7662, 90.3587],
  Motijheel: [23.733, 90.4172],
  "Old Dhaka": [23.7104, 90.4074],
  Rampura: [23.7611, 90.4208],
  Uttara: [23.8759, 90.3795],
};

const aliases = {
  Badda: ["বাড্ডা", "Merul", "মেরুল", "Satarkul", "সাতারকুল"],
  Banani: ["বনানী", "বনানি", "Banani DOHS"],
  Bashundhara: ["বসুন্ধরা", "Basundhara", "Bashundhara R/A"],
  Dhanmondi: ["ধানমন্ডি", "ধানমণ্ডি", "Dhanmandi", "জিগাতলা", "Jigatola"],
  Gulshan: ["গুলশান", "Niketan", "নিকেতন"],
  Mirpur: ["মিরপুর", "মীরপুর", "Pallabi", "পল্লবী", "Kazipara", "কাজীপাড়া", "Shewrapara", "শেওড়াপাড়া"],
  Mohakhali: ["মহাখালী", "মহাখালি", "Mahakhali", "Wireless Gate", "ওয়্যারলেস গেট"],
  Mohammadpur: ["মোহাম্মদপুর", "মোহাম্মদ পুর", "Muhammadpur", "Adabor", "আদাবর"],
  Motijheel: ["মতিঝিল", "মতিঝীল", "Motijhil", "Arambagh", "আরামবাগ"],
  "Old Dhaka": ["Puran Dhaka", "Purana Dhaka", "পুরান ঢাকা", "পুরোনো ঢাকা", "Lalbagh", "লালবাগ", "Sadarghat", "সদরঘাট", "Chawkbazar", "চকবাজার"],
  Rampura: ["রামপুরা", "Banasree", "Banasri", "বনশ্রী"],
  Uttara: ["উত্তরা", "Uttara Model Town", "Azampur", "আজমপুর"],
};

// Keep Bengali vowel signs and viramas. Digits separate sector/block numbers.
const normalize = (text) => text.normalize("NFKC").toLowerCase()
  .replace(/[\u200c\u200d]/g, "").replace(/[^\p{L}\p{M}]+/gu, " ").trim();

const getNames = () => new Map(SERVICE_AREAS.flatMap((area) =>
  [area, ...(aliases[area] || [])].map((name) => [normalize(name), area])
));

export function detectServiceArea(location, coordinates) {
  const names = getNames();
  const address = location?.address || {};
  const fields = [address.neighbourhood, address.quarter, address.suburb,
    address.city_district, address.district, address.town, address.village,
    typeof location === "string" ? location : location?.display_name];
  for (const field of fields) {
    if (typeof field !== "string") continue;
    const text = ` ${normalize(field)} `;
    let bestIndex = Infinity;
    let match;
    for (const [name, area] of names) {
      const index = text.indexOf(` ${name} `);
      if (index >= 0 && index < bestIndex) {
        bestIndex = index;
        match = area;
      }
    }
    if (match) return match;
  }

  const { lat, lng } = coordinates || {};
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  // Local equirectangular distance in km at Dhaka's latitude.
  let nearest = "";
  let limit = 5;
  for (const area of SERVICE_AREAS) {
    if (!Array.isArray(areaCenters[area])) continue;
    const [y, x] = areaCenters[area];
    const distance = 111.195 * Math.hypot(lat - y, (lng - x) * Math.cos(lat * Math.PI / 180));
    if (distance <= limit) {
      nearest = area;
      limit = distance;
    }
  }
  return nearest;
}

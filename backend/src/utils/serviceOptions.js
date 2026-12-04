// Shared lists used by Profile Management, Service Requests and the Marketplace.
// The category names match the <option> values in frontend CreateRequest.jsx.
// If the team adds a category or area, add it here AND in
// frontend/src/constants/serviceOptions.js so both sides stay the same.

export const SERVICE_CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Cleaning",
  "Carpentry",
  "Painting",
  "Appliance Repair",
  "Other",
];

export const SERVICE_AREAS = [
  "Badda",
  "Banani",
  "Bashundhara",
  "Dhanmondi",
  "Gulshan",
  "Mirpur",
  "Mohakhali",
  "Mohammadpur",
  "Motijheel",
  "Old Dhaka",
  "Rampura",
  "Uttara",
];

export const CHARGE_UNITS = ["per hour", "per job"];
export const customerServices = [
  {
    id: "plumbing",
    name: "Plumbing",
    category: "Plumbing",
    description: "Pipes, taps & repairs",
    icon: "🔧",
  },
  {
    id: "electrical",
    name: "Electrical",
    category: "Electrical",
    description: "Wiring & installations",
    icon: "⚡",
  },
  {
    id: "cleaning",
    name: "Cleaning",
    category: "Cleaning",
    description: "Home & office cleaning",
    icon: "✨",
  },
  {
    id: "tutoring",
    name: "Tutoring",
    category: "Tutoring",
    description: "Personal learning support",
    icon: "📚",
  },
  {
    id: "photography",
    name: "Photography",
    category: "Photography",
    description: "Events & portraits",
    icon: "📷",
  },
  {
    id: "driving",
    name: "Driving",
    category: "Driving",
    description: "Personal driving services",
    icon: "🚗",
  },
  {
    id: "carpentry",
    name: "Carpentry",
    category: "Carpentry",
    description: "Furniture & woodwork",
    icon: "🪚",
  },
  {
    id: "painting",
    name: "Painting",
    category: "Painting",
    description: "Interior & exterior painting",
    icon: "🖌️",
  },
];

export const serviceRequestCategories = [
  ...customerServices.map((service) => service.category),
  "AC Repair",
  "Basic Electronics Repair",
  "Computer Repair",
  "Appliance Repair",
  "Other",
];

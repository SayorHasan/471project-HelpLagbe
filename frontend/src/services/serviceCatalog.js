import {
  BookOpen,
  Camera,
  CarFront,
  Hammer,
  Paintbrush,
  SprayCan,
  Wrench,
  Zap,
} from "lucide-react";

export const customerServices = [
  {
    id: "plumbing",
    name: "Plumbing",
    category: "Plumbing",
    description: "Pipes, taps & repairs",
    icon: Wrench,
  },
  {
    id: "electrical",
    name: "Electrical",
    category: "Electrical",
    description: "Wiring & installations",
    icon: Zap,
  },
  {
    id: "cleaning",
    name: "Cleaning",
    category: "Cleaning",
    description: "Home & office cleaning",
    icon: SprayCan,
  },
  {
    id: "tutoring",
    name: "Tutoring",
    category: "Tutoring",
    description: "Personal learning support",
    icon: BookOpen,
  },
  {
    id: "photography",
    name: "Photography",
    category: "Photography",
    description: "Events & portraits",
    icon: Camera,
  },
  {
    id: "driving",
    name: "Driving",
    category: "Driving",
    description: "Personal driving services",
    icon: CarFront,
  },
  {
    id: "carpentry",
    name: "Carpentry",
    category: "Carpentry",
    description: "Furniture & woodwork",
    icon: Hammer,
  },
  {
    id: "painting",
    name: "Painting",
    category: "Painting",
    description: "Interior & exterior painting",
    icon: Paintbrush,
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

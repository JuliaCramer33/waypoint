import {
  Gauge,
  CalendarDays,
  ShoppingCart,
  Dumbbell,
  CookingPot,
  Salad,
  BellRing,
  Users,
  ListChecks,
  type LucideIcon,
} from "lucide-react";

export type Section = {
  href: string;
  name: string; // themed section name
  subtitle: string; // plain-language subtitle
  tab?: string; // short label in the phone tab bar
  icon: LucideIcon;
  personal: boolean; // accent takes the person's crew color
  phase: number; // build phase it ships in
};

export const SECTIONS: Section[] = [
  { href: "/log", name: "Captain's Log", subtitle: "Today at a glance", tab: "Log", icon: Gauge, personal: true, phase: 3 },
  { href: "/plan", name: "Flight Plan", subtitle: "Calendar", tab: "Plan", icon: CalendarDays, personal: false, phase: 3 },
  { href: "/supply", name: "Supply Run", subtitle: "Shopping list", tab: "Supply", icon: ShoppingCart, personal: false, phase: 2 },
  { href: "/duties", name: "Duty Roster", subtitle: "To-dos, chores & homework", tab: "Duties", icon: ListChecks, personal: false, phase: 4 },
  { href: "/sims", name: "Training Sims", subtitle: "Workouts & schedule", tab: "Sims", icon: Dumbbell, personal: true, phase: 5 },
  { href: "/galley", name: "Galley", subtitle: "Dinner plan", tab: "Galley", icon: CookingPot, personal: false, phase: 6 },
  { href: "/rations", name: "Rations", subtitle: "My meal plan", icon: Salad, personal: true, phase: 7 },
  { href: "/alerts", name: "Ship's Alerts", subtitle: "Reminders", icon: BellRing, personal: false, phase: 8 },
  { href: "/crew", name: "Crew", subtitle: "Everyone's stuff", icon: Users, personal: false, phase: 10 },
];

export const sectionFor = (href: string) => SECTIONS.find((s) => s.href === href)!;

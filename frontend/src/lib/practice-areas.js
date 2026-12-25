import { Briefcase, Building2, FileText, Home, ShieldAlert, ShoppingBag, Users } from "lucide-react";

// The seven case categories used by the backend assessment
// (backend/services/classification.js). Common matters follow its keywords.
export const practiceAreas = [
  { id: "civil", category: "CIVIL", name: "Civil", icon: FileText,
    summary: "Disputes between people or organisations, usually about money, agreements or harm caused.",
    matters: ["Contract disputes", "Unpaid debts", "Negligence and damages claims"] },
  { id: "criminal", category: "CRIMINAL", name: "Criminal", icon: ShieldAlert,
    summary: "Matters involving the police, criminal charges or the courts' criminal process.",
    matters: ["Arrest and police matters", "Criminal charges", "Bail applications"] },
  { id: "family", category: "FAMILY", name: "Family", icon: Users,
    summary: "Personal and family relationships, and the arrangements that follow when they change.",
    matters: ["Divorce", "Child custody", "Maintenance", "Adoption and marriage"] },
  { id: "property", category: "PROPERTY", name: "Property", icon: Home,
    summary: "Land, buildings and the relationship between landlords and tenants.",
    matters: ["Leases and tenancy", "Landlord and tenant disputes", "Eviction", "Title deeds"] },
  { id: "corporate", category: "CORPORATE", name: "Corporate", icon: Building2,
    summary: "How companies and partnerships are run, owned and combined.",
    matters: ["Company matters", "Shareholder and director issues", "Partnerships", "Mergers"] },
  { id: "employment", category: "EMPLOYMENT", name: "Employment", icon: Briefcase,
    summary: "Problems at work between employees and employers.",
    matters: ["Dismissal and termination", "Unpaid salary", "Workplace disputes"] },
  { id: "consumer", category: "CONSUMER", name: "Consumer", icon: ShoppingBag,
    summary: "Problems with goods or services you bought.",
    matters: ["Refunds", "Defective products", "Warranty claims"] },
];

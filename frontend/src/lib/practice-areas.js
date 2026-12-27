import { Briefcase, Building2, FileText, Home, Landmark, Laptop, Receipt, Scale, ShieldAlert, ShoppingBag, Users } from "lucide-react";

// The named case categories used by the backend assessment
// (backend/services/classification.js). Common matters follow its keywords.
// Clients can also choose "Other" and name the area of law themselves; it is
// not listed here because it is not a practice area of its own.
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
  { id: "tax", category: "TAX", name: "Tax", icon: Receipt,
    summary: "Disputes and notices about income tax, sales tax and customs duties.",
    matters: ["FBR and tax notices", "Income and sales tax disputes", "Customs matters"] },
  { id: "cyber-crime", category: "CYBER_CRIME", name: "Cyber crime", icon: Laptop,
    summary: "Offences committed online or through phones and computers.",
    matters: ["Hacked accounts", "Online harassment and blackmail", "Complaints to the FIA"] },
  { id: "banking", category: "BANKING", name: "Banking", icon: Landmark,
    summary: "Problems with banks, loans, cheques and other financial services.",
    matters: ["Loan and mortgage disputes", "Dishonoured cheques", "Credit card charges"] },
  { id: "constitutional", category: "CONSTITUTIONAL", name: "Constitutional (writ)", icon: Scale,
    summary: "Petitions to the High Court when a government body affects your fundamental rights.",
    matters: ["Writ petitions", "Fundamental rights", "Actions of government departments"] },
];

export const OTHER_CATEGORY = "OTHER";

/** Label for a case category in a picker: the practice area name, or "Other". */
export function categoryLabel(category) {
  if (category === OTHER_CATEGORY) return "Other (I'll name it)";
  return practiceAreas.find((area) => area.category === category)?.name
    ?? String(category ?? "").toLowerCase().replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}

/** Error message for the client's own area of law, or "" when it is acceptable. */
export function otherAreaError(value) {
  const area = String(value ?? "").replace(/\s+/g, " ").trim();
  if (area.length < 2) return "Enter the area of law, for example Immigration or Tax appeal.";
  if (area.length > 60) return "Keep the area of law to 60 characters or fewer.";
  return "";
}

const AREA_PREFIX = "Area of law: ";

/**
 * Splits case details into the client's own area of law (saved as the first
 * line when they chose "Other") and the rest of the details.
 */
export function splitAreaOfLaw(details) {
  const text = String(details ?? "");
  if (!text.startsWith(AREA_PREFIX)) return { area: "", rest: text };
  const end = text.indexOf("\n");
  return { area: text.slice(AREA_PREFIX.length, end === -1 ? undefined : end).trim(), rest: end === -1 ? "" : text.slice(end).trim() };
}

/** Category for display: "Other: Tax appeal" when the client named it. */
export function categoryText(category, details) {
  const { area } = category === OTHER_CATEGORY ? splitAreaOfLaw(details) : { area: "" };
  return area ? `Other: ${area}` : categoryLabel(category).replace(" (I'll name it)", "");
}

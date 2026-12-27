"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft, Info } from "lucide-react";
import { apiBase, authHeaders } from "../../../../lib/api";
import { errorMessage } from "../../../../lib/use-resource";
import { humanize } from "../../../../lib/case-status.mjs";
import { OTHER_CATEGORY, categoryLabel, otherAreaError, practiceAreas } from "../../../../lib/practice-areas";
import { Badge, Button, Input, Notice, PageHeader, Panel, Select, Textarea, useToast } from "../../../../components/ui";

const required = {
  title: "Give your case a short title, for example “Deposit not returned by landlord”.",
  description: "Describe what happened. Include who is involved and what outcome you want.",
  location: "Enter the city where the matter took place.",
  jurisdiction: "Enter the court or jurisdiction, for example “Lahore High Court” or “Punjab”. If you're not sure, enter your province.",
};

export default function NewCasePage() {
  const router = useRouter();
  const { notify } = useToast();
  const [review, setReview] = useState(null);
  const [category, setCategory] = useState("");
  const [otherArea, setOtherArea] = useState("");
  const [otherError, setOtherError] = useState("");
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);

  function collect(form) {
    const source = Object.fromEntries(new FormData(form));
    return {
      ...source,
      opposingParties: source.opposingParties.split(/[,\n]/).map((part) => part.trim()).filter(Boolean),
    };
  }

  function validate(details, includeOptional = true) {
    const next = {};
    for (const [name, message] of Object.entries(required)) if (!String(details[name] ?? "").trim()) next[name] = message;
    if (includeOptional && details.opposingParties.length > 30) next.opposingParties = "List up to 30 opposing parties.";
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) document.querySelector(`[name="${first}"]`)?.focus();
    return !first;
  }

  async function submit(event) {
    event.preventDefault();
    const isDraft = event.nativeEvent.submitter?.value === "draft";
    const details = draft || collect(event.currentTarget);
    if (!review && !validate(details)) return;
    const isOther = !!review && !isDraft && category === OTHER_CATEGORY;
    if (isOther) {
      const message = otherAreaError(otherArea);
      setOtherError(message);
      if (message) { document.querySelector('[name="categoryOther"]')?.focus(); return; }
    }
    setBusy(isDraft ? "draft" : "main");
    setError("");
    try {
      const options = { headers: authHeaders() };
      if (review || isDraft) {
        const { data } = await axios.post(`${apiBase}/api/workflow/cases`, { ...details, category, confirm: !isDraft, ...(isOther ? { categoryOther: otherArea.trim() } : {}) }, options);
        notify(isDraft ? "Draft saved. You can finish it later." : "Case submitted. Next, choose a lawyer.");
        router.push(`/dashboard/user/case/${data.id}`);
      } else {
        const { data } = await axios.post(`${apiBase}/api/workflow/assessment`, details, options);
        setDraft(details);
        setCategory(data.category);
        setReview(data);
        window.scrollTo({ top: 0 });
      }
    } catch (failure) {
      setError(errorMessage(failure, "Could not save this case. Your answers are still here."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Start a new case" breadcrumb={[{ label: "My cases", href: "/dashboard/user/cases" }, { label: "New case" }]}
        description="Describe your matter in your own words. Next, you'll review a suggested category before submitting." />
      <ol className="mb-6 flex flex-wrap gap-2 text-sm" aria-label="Steps">
        <li><Badge tone={review ? "success" : "primary"}>1. Describe your case</Badge></li>
        <li><Badge tone={review ? "primary" : "neutral"}>2. Review and submit</Badge></li>
      </ol>
      <form onSubmit={submit} noValidate className="grid max-w-3xl gap-6">
        {error && <Notice tone="danger">{error}</Notice>}
        <div hidden={!!review} className="grid gap-6">
          <Panel title="About your case">
            <fieldset className="grid gap-5" disabled={!!review || !!busy}>
              <Input label="Case title" name="title" required maxLength={160} error={errors.title} hint="A short summary you'll recognise later." />
              <Textarea label="What happened" name="description" required maxLength={10000} rows={6} error={errors.description}
                hint="Include the key events, the people or organisations involved, and the outcome you want." />
              <div className="grid gap-5 md:grid-cols-2">
                <Input label="City or location" name="location" required maxLength={100} error={errors.location} autoComplete="address-level2" />
                <Input label="Court or jurisdiction" name="jurisdiction" required maxLength={100} error={errors.jurisdiction} hint="Lawyers are matched in this jurisdiction." />
              </div>
            </fieldset>
          </Panel>
          <Panel title="More detail" description="Optional, but it helps your lawyer check for conflicts and deadlines.">
            <fieldset className="grid gap-5" disabled={!!review || !!busy}>
              <Textarea label="Opposing parties or related organisations" optional name="opposingParties" maxLength={4500} rows={2} error={errors.opposingParties} hint="Separate names with commas or new lines." />
              <Input label="Important date or deadline" optional name="importantDate" type="date" />
              <Textarea label="Additional details" optional name="details" maxLength={5000} rows={3} />
            </fieldset>
          </Panel>
        </div>
        {review && (
          <Panel title="Review the suggested category">
            <div className="grid gap-5">
              <Notice tone="info" role="note">
                <p>We suggest <strong className="inline">{humanize(review.category)}</strong> with {humanize(review.confidence).toLowerCase()} confidence and {humanize(review.urgency).toLowerCase()} urgency, based on the words you used. This is a screening estimate, not legal advice.</p>
              </Notice>
              <Select label="Case category" required value={category || review.category} onChange={(event) => { setCategory(event.target.value); setOtherError(""); }}
                hint={category === OTHER_CATEGORY ? "Choose this only if none of the categories fits." : practiceAreas.find((area) => area.category === (category || review.category))?.summary}>
                {review.categories.map((name) => <option key={name} value={name}>{categoryLabel(name)}</option>)}
              </Select>
              {category === OTHER_CATEGORY && (
                <Input label="Area of law" required name="categoryOther" maxLength={60} value={otherArea}
                  onChange={(event) => { setOtherArea(event.target.value); setOtherError(""); }} error={otherError}
                  hint="In a few words, for example Immigration, Tax appeal or Inheritance. Lawyers are matched on these words." />
              )}
              <dl className="grid gap-2 text-sm">
                <div><dt className="text-muted">Title</dt><dd className="font-semibold break-words">{draft.title}</dd></div>
                <div><dt className="text-muted">Location and jurisdiction</dt><dd className="break-words">{draft.location} · {draft.jurisdiction}</dd></div>
              </dl>
            </div>
          </Panel>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={busy === "main"} disabled={!!busy}>{review ? "Submit case" : "Continue to review"}</Button>
          {review ? <Button variant="secondary" icon={ArrowLeft} disabled={!!busy} onClick={() => { setReview(null); setDraft(null); }}>Edit case details</Button>
            : <Button type="submit" value="draft" variant="secondary" busy={busy === "draft"} disabled={!!busy}>Save as draft</Button>}
        </div>
        {!review && <p className="flex items-start gap-2 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />Saving a draft doesn&apos;t send your case to anyone.</p>}
      </form>
    </>
  );
}

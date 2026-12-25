"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import useAuthStore from "../../../../store/useAuthStore";
import useResource, { errorMessage } from "../../../../lib/use-resource";
import { readSnapshot, writeSnapshot } from "../../../../lib/dashboard-snapshots.mjs";
import { Button, Checkbox, ErrorState, FileUpload, Input, Notice, PageHeader, Panel, Skeleton, Textarea, useToast } from "../../../../components/ui";
import VerificationNotice from "../_components/verification-notice";

const formats = ["image/jpeg", "image/png", "image/webp"];
const empty = { specialization: "", qualifications: "", licenseNumber: "", jurisdiction: "", biography: "", available: false, experience: 0, location: "", profileImage: "", barIdImageUrl: "" };

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const toForm = (data) => Object.fromEntries(Object.entries(empty).map(([key, value]) => [key, data?.[key] ?? value]));

export default function LawyerProfileEditor() {
  const user = useAuthStore((state) => state.user);
  const profilePath = `/api/lawyer/profile/${user?.id}`;
  const profileUrl = `${apiBase}${profilePath}`;
  const verification = useResource("/api/lawyer/verification", { live: false });
  // Show the profile loaded earlier in this session straight away; the form is never overwritten once shown.
  const [profile, setProfile] = useState(() => {
    const saved = user?.id ? readSnapshot(profilePath) : null;
    return saved ? toForm(saved) : null;
  });
  const [idImage, setIdImage] = useState("");
  const [loadingError, setLoadingError] = useState("");
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [revision, setRevision] = useState(0);
  const { notify } = useToast();

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    axios.get(profileUrl, { signal: controller.signal, headers: authHeaders() })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (data) writeSnapshot(profilePath, data);
        setProfile((current) => current ?? toForm(data));
        setLoadingError("");
      })
      .catch((error) => { if (!controller.signal.aborted) setLoadingError(errorMessage(error, "Could not load your profile.")); });
    return () => controller.abort();
  }, [user?.id, profilePath, profileUrl, revision]);

  const set = (key) => (event) => setProfile((previous) => ({ ...previous, [key]: event.target.value }));

  async function readImage(event, field, apply) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (!formats.includes(file.type) || file.size > 1048576) {
      setErrors((previous) => ({ ...previous, [field]: "Choose a JPEG, PNG or WebP image of 1 MB or less." }));
      return;
    }
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setReading(true);
    try { apply(await readFile(file)); }
    catch { setErrors((previous) => ({ ...previous, [field]: "Could not read this image. Try another file." })); }
    finally { setReading(false); }
  }

  function validate() {
    const next = {};
    if (!profile.specialization.trim()) next.specialization = "Enter your main area of practice.";
    if (!profile.location.trim()) next.location = "Enter the city where you practise.";
    const years = Number(profile.experience);
    if (profile.experience === "" || !Number.isInteger(years) || years < 0 || years > 80) next.experience = "Enter a whole number from 0 to 80.";
    if (idImage) {
      for (const [key, message] of Object.entries({ qualifications: "Enter your qualifications before submitting your Bar ID.", licenseNumber: "Enter your Bar registration number before submitting your Bar ID.", jurisdiction: "Enter your jurisdiction before submitting your Bar ID." })) {
        if (!profile[key].trim()) next[key] = message;
      }
    }
    return next;
  }

  async function saveProfile(event) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return setSaveError("Check the highlighted fields.");
    setSaving(true);
    setSaveError("");
    try {
      const { barIdImageUrl, ...fields } = profile;
      const { data } = await axios.put(profileUrl, { ...fields, experience: Number(fields.experience), ...(idImage && { barIdImageUrl: idImage }) }, { headers: authHeaders() });
      writeSnapshot(profilePath, data);
      if (idImage) { setProfile((previous) => ({ ...previous, barIdImageUrl: data.barIdImageUrl || idImage })); setIdImage(""); verification.reload(); }
      notify(idImage ? "Profile saved. Your credentials were sent for review." : "Professional profile saved.");
    } catch (error) {
      setSaveError(errorMessage(error, "Could not save your profile. Your changes are still here."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Professional profile" description="Clients see your practice details when CaseRoute recommends you. Administrators use your credentials to verify you." />
      <div className="mb-6"><VerificationNotice verification={verification.data} /></div>
      {loadingError ? <ErrorState message={loadingError} onRetry={() => setRevision((value) => value + 1)} /> : !profile ? <Skeleton lines={10} label="Loading your profile" /> : (
        <form className="grid max-w-3xl gap-6" onSubmit={saveProfile} noValidate>
          <Panel title="Practice details" description="Used to match you with cases.">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Legal specialization" required maxLength={100} value={profile.specialization} onChange={set("specialization")} error={errors.specialization} hint="For example, family law or property disputes." />
              <Input label="City" required maxLength={100} value={profile.location} onChange={set("location")} error={errors.location} />
              <Input label="Years of experience" type="number" inputMode="numeric" min={0} max={80} required value={profile.experience} onChange={set("experience")} error={errors.experience} />
            </div>
            <div className="mt-4 grid gap-4">
              <Textarea label="Professional biography" optional rows={5} maxLength={2000} value={profile.biography} onChange={set("biography")} hint="A short introduction for clients. Up to 2,000 characters." />
              <Checkbox checked={profile.available} onChange={(event) => setProfile({ ...profile, available: event.target.checked })} label="Available for new case requests" />
            </div>
          </Panel>

          <Panel title="Verification credentials" description="Required before clients can be matched with you. Uploading a new Bar ID sends your profile for review again.">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Bar registration or license number" maxLength={100} value={profile.licenseNumber} onChange={set("licenseNumber")} error={errors.licenseNumber} />
              <Input label="Jurisdiction" maxLength={100} value={profile.jurisdiction} onChange={set("jurisdiction")} error={errors.jurisdiction} hint="The province or territory where you are enrolled." />
            </div>
            <div className="mt-4 grid gap-4">
              <Textarea label="Professional qualifications" rows={3} maxLength={400} value={profile.qualifications} onChange={set("qualifications")} error={errors.qualifications} />
              <FileUpload label="Bar ID image" accept={formats.join(",")} disabled={reading || saving} error={errors.barId}
                hint="JPEG, PNG or WebP, up to 1 MB. Only administrators reviewing your verification can see it."
                onChange={(event) => readImage(event, "barId", setIdImage)} />
              {(idImage || profile.barIdImageUrl) && (
                <figure className="grid gap-2">
                  <Image unoptimized src={idImage || profile.barIdImageUrl} width={300} height={190} className="h-auto max-w-[300px] rounded-[6px] border border-border object-contain" alt="Bar ID preview" />
                  <figcaption className="text-sm text-muted">{idImage ? "New Bar ID, not yet submitted. Save to send it for review." : "Bar ID on file."}</figcaption>
                </figure>
              )}
            </div>
          </Panel>

          <Panel title="Profile photo" description="Shown to clients next to your recommendation.">
            <div className="grid gap-4">
              <FileUpload label="Profile photo" accept={formats.join(",")} disabled={reading || saving} error={errors.photo} hint="JPEG, PNG or WebP, up to 1 MB."
                onChange={(event) => readImage(event, "photo", (image) => setProfile((previous) => ({ ...previous, profileImage: image })))} />
              {profile.profileImage && (
                <div className="flex flex-wrap items-center gap-4">
                  <Image unoptimized src={profile.profileImage} width={96} height={96} className="h-24 w-24 rounded-full border border-border object-cover" alt="Profile photo preview" />
                  <Button variant="text" size="small" disabled={saving} onClick={() => setProfile({ ...profile, profileImage: "" })}>Remove photo</Button>
                </div>
              )}
            </div>
          </Panel>

          {saveError && <Notice tone="danger" role="alert">{saveError}</Notice>}
          <div><Button type="submit" busy={saving} disabled={saving || reading}>{saving ? "Saving…" : "Save professional details"}</Button></div>
        </form>
      )}
    </>
  );
}

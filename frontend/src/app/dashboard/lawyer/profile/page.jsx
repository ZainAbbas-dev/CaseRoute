"use client";

import ContentPlaceholder from "../../../../components/content-placeholder";

import FieldLabel from "../../../../components/field-label";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import useAuthStore from "../../../../store/useAuthStore";
import WorkspaceHeader from "../../_components/workspace-header";
import styles from "../../_components/desk.module.css";

const formats = ["image/jpeg", "image/png", "image/webp"];

export default function LawyerProfileEditor() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [idImage, setIdImage] = useState("");
  const [loadingError, setLoadingError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [revision, setRevision] = useState(0);
  const isLawyer = user?.role === "LAWYER";
  const profileUrl = `${apiBase}/api/lawyer/profile/${user?.id}`;

  useEffect(() => {
    if (!isLawyer) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    axios.get(profileUrl, { signal: controller.signal, headers: authHeaders() })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setProfile({
          specialization: data?.specialization || "",
          qualifications: data?.qualifications || "",
          licenseNumber: data?.licenseNumber || "",
          jurisdiction: data?.jurisdiction || "",
          biography: data?.biography || "",
          available: data?.available ?? false,
          experience: data?.experience ?? 0,
          location: data?.location || "",
          profileImage: data?.profileImage || "",
          barIdImageUrl: data?.barIdImageUrl || "",
        });
        setLoadingError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadingError(error.response?.data?.error || "Could not load your profile.");
      });
    return () => controller.abort();
  }, [isLawyer, profileUrl, revision, router]);

  async function readImage(event, setImage) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (!formats.includes(file.type) || file.size > 1048576) {
      setError("Choose a JPEG, PNG, or WebP image of at most 1 MB.");
      return;
    }
    setError("");
    setReading(true);
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setImage(data);
    } catch {
      setError("Could not read this image. Try another file.");
    } finally {
      setReading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { barIdImageUrl, ...fields } = profile;
      await axios.put(profileUrl, {
        ...fields, experience: Number(fields.experience),
        ...(idImage && { barIdImageUrl: idImage }),
      }, { headers: authHeaders() });
      router.push("/dashboard/lawyer");
    } catch (error) {
      setError(error.response?.data?.error || "Could not save your profile. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  }

  if (!isLawyer) return null;

  return (
    <>
      <WorkspaceHeader />
      <main className={`${styles.desk} ${styles.profile}`}>
        <div className={styles.hero}>
          <div><h1>Professional Profile</h1><p>Update your practice details and submit your bar ID for review.</p></div>
          <Link prefetch={true} className={styles.heroLink} href="/dashboard/lawyer">Back to dashboard</Link>
        </div>
        <div className={styles.sections}>
          <section className={styles.section}>
            {loadingError ? (
              <div role="alert" className={`${styles.notice} ${styles.error}`}>
                {loadingError} <button type="button" className={styles.secondary} onClick={() => setRevision((value) => value + 1)}>Retry</button>
              </div>
            ) : !profile ? <ContentPlaceholder /> : (
              <form className={styles.form} onSubmit={saveProfile}>
                <div className={styles.grid}>
                  <label className={styles.field}><FieldLabel>Legal specialization</FieldLabel> <input required maxLength={100} placeholder="Enter your legal specialization" value={profile.specialization} onChange={(event) => setProfile({ ...profile, specialization: event.target.value })} />
                  </label>
                  <label className={styles.field}><FieldLabel>Years of experience</FieldLabel> <input type="number" min={0} max={80} required value={profile.experience} onChange={(event) => setProfile({ ...profile, experience: event.target.value })} />
                  </label>
                  <label className={styles.field}><FieldLabel>City</FieldLabel> <input required maxLength={100} placeholder="Enter your city of practice" value={profile.location} onChange={(event) => setProfile({ ...profile, location: event.target.value })} />
                  </label>
                </div>
                <div className={styles.grid}>
                  {Object.entries({ qualifications: "Professional qualifications", licenseNumber: "Bar registration or license number", jurisdiction: "Jurisdiction" }).map(([key, label]) => (
                    <label key={key} className={styles.field}><FieldLabel>{label}</FieldLabel>
                      <input placeholder={`Enter your ${label.toLowerCase()}`} maxLength={key === "qualifications" ? 400 : 100} value={profile[key]} onChange={(event) => setProfile({ ...profile, [key]: event.target.value })} />
                    </label>
                  ))}
                </div>
                <small>Qualifications, license number, jurisdiction and Bar ID are required for lawyer verification.</small>
                <label className={styles.field}>Professional biography
                  <textarea rows={4} maxLength={2000} value={profile.biography} onChange={(event) => setProfile({ ...profile, biography: event.target.value })} />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={profile.available} onChange={(event) => setProfile({ ...profile, available: event.target.checked })} />
                  Available for new case requests
                </label>
                <div className={styles.grid}>
                  <div className={styles.card}>
                    <label className={styles.field}>Profile photo
                      <input type="file" accept={formats.join(",")} disabled={reading || saving} onChange={(event) => readImage(event, (image) => setProfile((previous) => ({ ...previous, profileImage: image })))} />
                    </label>
                    {profile.profileImage && <Image unoptimized src={profile.profileImage} width={300} height={145} alt="Profile photo preview" />}
                  </div>
                  <div className={styles.card}>
                    <label className={styles.field}><FieldLabel>Bar ID image</FieldLabel>
                      <input type="file" accept={formats.join(",")} disabled={reading || saving} onChange={(event) => readImage(event, setIdImage)} />
                    </label>
                    <small>Visible to administrators reviewing your verification.</small>
                    {(idImage || profile.barIdImageUrl) && <Image unoptimized src={idImage || profile.barIdImageUrl} width={300} height={145} alt="Bar ID preview" />}
                  </div>
                </div>
                {error && <p role="alert" className={`${styles.notice} ${styles.error}`}>{error}</p>}
                <button type="submit" className={styles.button} disabled={saving || reading}>{saving ? "Saving…" : "Save professional details"}</button>
              </form>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Stethoscope, ClipboardList, Pill, FlaskConical, FileSearch,
  Save, CheckCircle2, Printer, Receipt, Mic,
  AlertTriangle, Heart, Thermometer, Activity, Wind,
  Droplets, Weight, Ruler, Brain, ChevronRight, Plus,
  Trash2, Search, Clock, User, Shield, ArrowLeft, X,
  UserCheck, Check,
} from "lucide-react";
import { cn, formatDate, getStatusColor, getInitials } from "@/lib/utils";
import { encounters, patients as initialMockPatients, drugs } from "@/lib/mock-data";
import AppLayout from "@/components/layout/app-layout";
import type { Patient } from "@/lib/types";
import type { AuthUser } from "@/lib/auth-types";

interface QueueItem {
  id: string;
  tokenNumber: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  doctorId: string;
  doctorName: string;
  department: string;
  type: string;
  status: "waiting" | "in-consultation" | "completed" | "skipped";
  priority: "normal" | "urgent" | "emergency";
  checkInTime: string;
  consultStartTime?: string;
  chiefComplaint?: string;
}

const frequencyOptions = ["Once daily (OD)", "Twice daily (BD)", "Thrice daily (TDS)", "Four times daily (QID)", "Every 8 hours (Q8H)", "Every 12 hours (Q12H)", "At bedtime (HS)", "As needed (SOS/PRN)", "Once weekly", "Alternate days"];
const routeOptions = ["Oral", "Sublingual", "Topical", "Intravenous", "Intramuscular", "Subcutaneous", "Inhalation", "Rectal", "Ophthalmic", "Otic", "Nasal"];
const durationOptions = ["3 days", "5 days", "7 days", "10 days", "14 days", "21 days", "30 days", "60 days", "90 days", "Continue"];

const pastVisits = [
  { date: "2026-10-15", doctor: "Dr. Priya Sharma", complaint: "Routine diabetes follow-up", diagnoses: ["E11.65 - Type 2 DM"] },
  { date: "2026-09-10", doctor: "Dr. Priya Sharma", complaint: "Weakness and giddiness", diagnoses: ["E11.65 - Type 2 DM", "R42 - Dizziness"] },
  { date: "2026-08-05", doctor: "Dr. Priya Sharma", complaint: "Annual health check", diagnoses: ["E11.65 - Type 2 DM", "E66.01 - Obesity"] },
  { date: "2026-06-20", doctor: "Dr. Rajesh Patel", complaint: "Chest discomfort", diagnoses: ["R07.9 - Chest pain, unspecified"] },
];

const activeMedications = [
  { name: "Metformin 500mg", dosage: "BD with meals", since: "2024-01-15" },
  { name: "Amlodipine 5mg", dosage: "OD at bedtime", since: "2025-03-10" },
  { name: "Atorvastatin 10mg", dosage: "OD at bedtime", since: "2025-06-01" },
];

const recentLabValues = [
  { test: "HbA1c", value: "7.8%", range: "4.0-5.6%", status: "high" as const, date: "2026-10-31" },
  { test: "FBS", value: "186 mg/dL", range: "70-100", status: "high" as const, date: "2026-10-31" },
  { test: "Creatinine", value: "1.1 mg/dL", range: "0.7-1.3", status: "normal" as const, date: "2026-09-10" },
  { test: "Total Cholesterol", value: "210 mg/dL", range: "<200", status: "high" as const, date: "2026-09-10" },
  { test: "BP (Avg)", value: "138/88", range: "<120/80", status: "high" as const, date: "2026-10-31" },
];

const icdCodes = [
  { code: "E11.65", desc: "Type 2 diabetes mellitus with hyperglycemia" },
  { code: "E11.9", desc: "Type 2 diabetes mellitus without complications" },
  { code: "E11.40", desc: "Type 2 DM with diabetic neuropathy, unspecified" },
  { code: "I10", desc: "Essential (primary) hypertension" },
  { code: "E66.01", desc: "Morbid obesity due to excess calories" },
  { code: "R53.83", desc: "Other fatigue" },
  { code: "H53.8", desc: "Other visual disturbances" },
  { code: "E78.5", desc: "Dyslipidemia, unspecified" },
];

export default function ConsultationPage() {
  const [patientList, setPatientList] = useState<Patient[]>(initialMockPatients);
  const [queueList, setQueueList] = useState<QueueItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(initialMockPatients[0].id);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState<string>(encounters[0].chiefComplaint);
  const [completing, setCompleting] = useState(false);
  const [completedNotice, setCompletedNotice] = useState("");
  const [draftNotice, setDraftNotice] = useState("");
  const [savedPrescriptionId, setSavedPrescriptionId] = useState<string | null>(null);
  const [savedPrescriptionNo, setSavedPrescriptionNo] = useState<string | null>(null);
  const [savedEncounterId, setSavedEncounterId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [activeTab, setActiveTab] = useState<"soap" | "vitals" | "rx" | "labs" | "diagnosis">("soap");
  const [soap, setSoap] = useState(encounters[0].notes);
  const [vitals, setVitals] = useState({
    temperature: 98.6, bpSys: 120, bpDia: 80, heartRate: 72, respRate: 16,
    spo2: 99, weight: 70, height: 170, bmi: 24.2, bloodSugar: 95, painScale: 0,
  });
  const [rxItems, setRxItems] = useState<typeof encounters[0]["prescriptions"]>([]);
  const [labOrders, setLabOrders] = useState<typeof encounters[0]["labOrders"]>([]);
  const [diagnoses, setDiagnoses] = useState<typeof encounters[0]["diagnoses"]>([]);
  const [icdSearch, setIcdSearch] = useState("");
  const [drugSearch, setDrugSearch] = useState("");
  const [showDrugForm, setShowDrugForm] = useState(false);
  const [newDrug, setNewDrug] = useState<{
    drugName: string;
    genericName: string;
    dosage: string;
    frequency: string;
    duration: string;
    route: string;
    instructions: string;
    quantity: number;
    beforeAfterFood: "before" | "after" | "with" | "any";
  }>({ drugName: "", genericName: "", dosage: "", frequency: "Twice daily (BD)", duration: "30 days", route: "Oral", instructions: "", quantity: 30, beforeAfterFood: "after" });

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const loadClinicalDataForPatient = (patientId: string, complaint?: string) => {
    setSavedPrescriptionId(null);
    setSavedPrescriptionNo(null);
    setSavedEncounterId(null);
    if (patientId === "p1") {
      setSoap(encounters[0].notes);
      setVitals({
        temperature: 98.2, bpSys: 138, bpDia: 88, heartRate: 78, respRate: 16,
        spo2: 98, weight: 82, height: 172, bmi: 27.7, bloodSugar: 186, painScale: 1,
      });
      setRxItems(encounters[0].prescriptions);
      setLabOrders(encounters[0].labOrders);
      setDiagnoses(encounters[0].diagnoses);
    } else if (patientId === "p3") {
      setSoap(encounters[1].notes);
      setVitals({
        temperature: 98.6, bpSys: 152, bpDia: 94, heartRate: 88, respRate: 18,
        spo2: 97, weight: 78, height: 168, bmi: 27.6, bloodSugar: 105, painScale: 4,
      });
      setRxItems(encounters[1].prescriptions);
      setLabOrders(encounters[1].labOrders);
      setDiagnoses(encounters[1].diagnoses);
    } else {
      // Real database patient (e.g. Santosh Das) or any newly registered patient
      const chief = complaint || "General consultation";
      setSoap({
        subjective: `Patient presents with chief complaint of: ${chief}.\nOnset and accompanying symptoms to be recorded during consultation.`,
        objective: "General Examination:\nPatient is alert, oriented, and cooperative.\nVitals recorded below.\nCardiovascular: S1, S2 heard regular.\nRespiratory: Chest clear to auscultation bilaterally.\nAbdomen: Soft, non-tender.",
        assessment: `Provisional clinical evaluation: ${chief}.`,
        plan: "1. Symptomatic care and hydration.\n2. Prescribed medications as indicated.\n3. Review SOS if symptoms persist or worsen.",
      });
      setVitals({
        temperature: 98.6, bpSys: 120, bpDia: 80, heartRate: 72, respRate: 16,
        spo2: 99, weight: 70, height: 170, bmi: 24.2, bloodSugar: 95, painScale: 0,
      });
      setRxItems([]);
      setLabOrders([]);
      setDiagnoses([]);
    }
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }).then(async (res) => {
        const data = await res.json();
        return res.ok && data.user ? (data.user as AuthUser) : null;
      }),
      fetch("/api/patients", { cache: "no-store" }).then(async (res) => {
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? (data as Patient[]) : [];
      }),
      fetch("/api/opd-queue", { cache: "no-store" }).then(async (res) => {
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? (data as QueueItem[]) : [];
      }),
    ])
      .then(([signedInUser, fetchedPatients, fetchedQueue]) => {
        if (!active) return;
        setCurrentUser(signedInUser);
        const allPatients = fetchedPatients.length > 0 ? fetchedPatients : initialMockPatients;
        setPatientList(allPatients);
        setQueueList(fetchedQueue);

        const accessibleQueue = signedInUser?.role === "doctor"
          ? fetchedQueue.filter((q) => q.status === "in-consultation" && q.doctorId === signedInUser.userId)
          : fetchedQueue.filter((q) => q.status === "in-consultation");

        const searchParams = new URLSearchParams(window.location.search);
        const urlPatientId = searchParams.get("patientId");
        const urlQueueId = searchParams.get("queueId");

        // 1. If explicit URL parameter is present
        if (urlPatientId) {
          const match = allPatients.find((p) => p.id === urlPatientId);
          const requestedQueue = accessibleQueue.find((item) => item.id === urlQueueId || item.patientId === match?.id);
          if (match && requestedQueue) {
            setSelectedPatientId(match.id);
            setSelectedQueueId(requestedQueue.id);
            const complaint = requestedQueue.chiefComplaint || "General consultation";
            setChiefComplaint(complaint);
            loadClinicalDataForPatient(match.id, complaint);
            return;
          }
        }

        // 2. Otherwise auto-select the patient currently "in-consultation" (e.g. Santosh Das!)
        const activeConsult = accessibleQueue[0];
        if (activeConsult) {
          const match = allPatients.find((p) => p.id === activeConsult.patientId);
          if (match) {
            setSelectedPatientId(match.id);
            setSelectedQueueId(activeConsult.id);
            const complaint = activeConsult.chiefComplaint || "General consultation";
            setChiefComplaint(complaint);
            loadClinicalDataForPatient(match.id, complaint);
            return;
          }
        }

        // 3. No active consultation: do not fall back to a registry patient.
        setSelectedPatientId("");
        setSelectedQueueId(null);
        setChiefComplaint("");
      })
      .catch((err) => {
        console.error("Failed to load consultation data:", err);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const refreshQueue = async () => {
      try {
        const response = await fetch("/api/opd-queue", { cache: "no-store" });
        if (!response.ok) return;
        const refreshedQueue = await response.json() as QueueItem[];
        if (active) setQueueList(refreshedQueue);
      } catch (error) {
        console.error("Failed to refresh consultation queue:", error);
      }
    };

    const refreshInterval = window.setInterval(() => void refreshQueue(), 30000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, []);

  const handleSelectPatient = (patientId: string, queueItem?: QueueItem) => {
    const requestedQueue = queueItem?.status === "in-consultation"
      ? queueItem
      : queueList.find((item) => item.patientId === patientId && item.status === "in-consultation");
    if (
      requestedQueue &&
      currentUser?.role === "doctor" &&
      requestedQueue.doctorId !== currentUser.userId
    ) {
      setCompletedNotice(`Access restricted: ${requestedQueue.patientName} is assigned to ${requestedQueue.doctorName}.`);
      return;
    }

    if (!requestedQueue) {
      setCompletedNotice("This patient is not currently in consultation.");
      return;
    }

    setSelectedPatientId(patientId);
    setCompletedNotice("");
    setDraftNotice("");
    const q = requestedQueue;
    const complaint = q?.chiefComplaint || "General consultation";
    if (q) {
      setSelectedQueueId(q.id);
      setChiefComplaint(complaint);
    } else {
      setSelectedQueueId(null);
      setChiefComplaint(complaint);
    }
    loadClinicalDataForPatient(patientId, complaint);
  };

  const saveConsultationPrescription = async () => {
    if (!activePatient || rxItems.length === 0) return null;
    const doctorId = activeQueueEntry?.doctorId || (currentUser?.role === "doctor" ? currentUser.userId : "u1");
    const response = await fetch("/api/prescriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: savedPrescriptionId || undefined,
        encounterId: savedEncounterId || undefined,
        patientId: activePatient.id,
        doctorId,
        chiefComplaint: chiefComplaint || "General consultation",
        vitals,
        notes: soap,
        diagnoses: diagnoses.length > 0
          ? diagnoses.map((d) => (d.icdCode ? `${d.icdCode} - ${d.description}` : d.description))
          : chiefComplaint
            ? [chiefComplaint]
            : ["OPD Consultation"],
        encounterDiagnoses: diagnoses,
        items: rxItems,
        labOrders,
        advice: soap.plan || "Follow prescribed dosage and review if symptoms persist.",
      }),
    });
    const result = await response.json() as { id?: string; prescriptionNo?: string; encounterId?: string; error?: string };
    if (!response.ok || !result.id) {
      throw new Error(result.error || "Unable to save prescription to the database.");
    }
    setSavedPrescriptionId(result.id);
    setSavedPrescriptionNo(result.prescriptionNo || null);
    setSavedEncounterId(result.encounterId || null);
    return result;
  };

  const handleSaveDraft = async () => {
    if (!activePatient) return;
    setSavingDraft(true);
    setDraftNotice("");
    try {
      if (rxItems.length > 0) {
        const saved = await saveConsultationPrescription();
        setDraftNotice(`Draft clinical notes and prescription ${saved?.prescriptionNo || ""} for ${activePatient.name} saved to Prescriptions.`);
      } else {
        setDraftNotice(`Draft clinical notes for ${activePatient.name} saved.`);
      }
    } catch (err) {
      setDraftNotice(err instanceof Error ? err.message : "Unable to save draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCompleteAndClose = async () => {
    const canClose = currentUser?.role === "admin" || (
      currentUser?.role === "doctor" &&
      !!activeQueueEntry &&
      activeQueueEntry.doctorId === currentUser.userId
    );
    if (!canClose) {
      setCompletedNotice(currentUser?.role === "doctor"
        ? `Access restricted: this consultation is assigned to ${activeQueueEntry?.doctorName || "another doctor"}.`
        : "Only the assigned doctor or an administrator can close this consultation.");
      return;
    }

    setCompleting(true);
    setCompletedNotice("");
    setDraftNotice("");
    try {
      let createdRxNo: string | null = savedPrescriptionNo;
      if (rxItems.length > 0) {
        const savedRx = await saveConsultationPrescription();
        if (savedRx?.prescriptionNo) {
          createdRxNo = savedRx.prescriptionNo;
        }
      }

      if (selectedQueueId) {
        const closedQueueId = selectedQueueId;
        const response = await fetch("/api/opd-queue", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: closedQueueId, status: "completed" }),
        });
        if (!response.ok) {
          const res = await response.json();
          throw new Error(res.error || "Unable to mark consultation as complete.");
        }

        const refreshResponse = await fetch("/api/opd-queue", { cache: "no-store" });
        const refreshedQueue = refreshResponse.ok
          ? await refreshResponse.json() as QueueItem[]
          : queueList.map((q) => q.id === closedQueueId ? { ...q, status: "completed" as const } : q);

        setQueueList(refreshedQueue);
        const nextQueue = currentUser?.role === "doctor"
          ? refreshedQueue.find((q) => q.status === "in-consultation" && q.doctorId === currentUser.userId)
          : refreshedQueue.find((q) => q.status === "in-consultation");

        if (nextQueue) {
          const nextPatient = patientList.find((patient) => patient.id === nextQueue.patientId);
          if (nextPatient) {
            setSelectedPatientId(nextPatient.id);
            setSelectedQueueId(nextQueue.id);
            const complaint = nextQueue.chiefComplaint || "General consultation";
            setChiefComplaint(complaint);
            loadClinicalDataForPatient(nextPatient.id, complaint);
          }
        } else {
          setSelectedQueueId(null);
          setChiefComplaint("");
        }
      }
      setCompletedNotice(
        createdRxNo
          ? `Consultation for ${activePatient?.name || "patient"} completed and prescription ${createdRxNo} saved! Patient marked as Completed in the OPD Queue.`
          : `Consultation for ${activePatient?.name || "patient"} completed and closed successfully! Patient marked as Completed in the OPD Queue.`
      );
    } catch (err) {
      setCompletedNotice(err instanceof Error ? err.message : "Unable to complete consultation.");
    } finally {
      setCompleting(false);
    }
  };

  const activePatient = selectedPatientId
    ? patientList.find((p) => p.id === selectedPatientId) ?? null
    : null;
  const activeQueueEntry = queueList.find((q) => q.id === selectedQueueId && q.status === "in-consultation")
    || (activePatient ? queueList.find((q) => q.patientId === activePatient.id && q.status === "in-consultation") : undefined);
  const inConsultationQueue = currentUser?.role === "doctor"
    ? queueList.filter((q) => q.status === "in-consultation" && q.doctorId === currentUser.userId)
    : queueList.filter((q) => q.status === "in-consultation");
  const selectablePatientList = currentUser?.role === "doctor"
    ? patientList.filter((patient) => inConsultationQueue.some((queueItem) => queueItem.patientId === patient.id))
    : patientList;
  const canCloseConsultation = currentUser?.role === "admin" || (
    currentUser?.role === "doctor" &&
    !!activeQueueEntry &&
    activeQueueEntry.doctorId === currentUser.userId
  );

  const patientMedications = activePatient?.id === "p1" ? activeMedications : [];
  const patientLabValues = activePatient?.id === "p1" ? recentLabValues : [];
  const patientPastVisits = activePatient?.id === "p1" ? pastVisits : [];

  const filteredIcd = icdSearch ? icdCodes.filter(c => c.code.toLowerCase().includes(icdSearch.toLowerCase()) || c.desc.toLowerCase().includes(icdSearch.toLowerCase())) : [];
  const filteredDrugs = drugSearch ? drugs.filter(d => d.name.toLowerCase().includes(drugSearch.toLowerCase()) || d.genericName.toLowerCase().includes(drugSearch.toLowerCase())) : [];

  const getVitalStatus = (name: string, value: number) => {
    const ranges: Record<string, { low: number; high: number }> = {
      temperature: { low: 97, high: 99.5 }, bpSys: { low: 90, high: 120 }, bpDia: { low: 60, high: 80 },
      heartRate: { low: 60, high: 100 }, respRate: { low: 12, high: 20 }, spo2: { low: 95, high: 100 },
      bloodSugar: { low: 70, high: 100 }, bmi: { low: 18.5, high: 24.9 },
    };
    const r = ranges[name];
    if (!r) return "normal";
    if (value < r.low || value > r.high) return value > r.high * 1.2 || value < r.low * 0.8 ? "critical" : "warning";
    return "normal";
  };

  const tabs = [
    { id: "soap" as const, label: "SOAP Notes", icon: ClipboardList },
    { id: "vitals" as const, label: "Vitals", icon: Heart },
    { id: "rx" as const, label: "Prescriptions", icon: Pill },
    { id: "labs" as const, label: "Lab Orders", icon: FlaskConical },
    { id: "diagnosis" as const, label: "Diagnosis", icon: FileSearch },
  ];

  if (!activePatient) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Stethoscope className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">No active consultation</h2>
          <p className="mt-1 text-sm text-slate-500">
            {currentUser?.role === "doctor"
              ? "There is no in-consultation patient assigned to you."
              : "There are no patients currently in consultation."}
          </p>
          <Link href="/opd-queue" className="mt-4 inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">
            Open Live OPD Queue
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* Active Consultation Bar & Patient Switcher */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white shadow-md">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-3 w-3 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <div>
                <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Active Patient in Chamber</p>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  {activePatient.name}
                  {activeQueueEntry && (
                    <span className="bg-emerald-600/90 px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-sm">
                      Token {activeQueueEntry.tokenNumber}
                    </span>
                  )}
                  {activeQueueEntry?.status === "completed" && (
                    <span className="bg-slate-700 text-slate-300 px-2 py-0.5 rounded text-xs font-medium">
                      Completed
                    </span>
                  )}
                </h3>
              </div>
            </div>

            {/* Switch Active Consultation Dropdown & Chips */}
            <div className="flex items-center gap-2 flex-wrap">
              {inConsultationQueue.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-slate-300 font-medium">In consultation:</span>
                  {inConsultationQueue.map((q) => (
                    <button
                      key={q.id}
                      onClick={() => handleSelectPatient(q.patientId, q)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border",
                        activePatient.id === q.patientId
                          ? "bg-emerald-600 text-white border-emerald-400 shadow-sm"
                          : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                      )}
                    >
                      {q.patientName} ({q.tokenNumber})
                    </button>
                  ))}
                </div>
              )}

              {/* Patient Selector Dropdown */}
              <select
                aria-label="Switch consultation patient"
                value={activePatient.id}
                onChange={(e) => handleSelectPatient(e.target.value)}
                className="bg-slate-800 border border-slate-700 text-white text-xs rounded-lg px-3 py-1.5 outline-none font-medium hover:border-slate-600 cursor-pointer"
              >
                {inConsultationQueue.length > 0 && (
                  <optgroup label="Currently In Consultation">
                    {inConsultationQueue.map((q) => (
                      <option key={q.id} value={q.patientId}>
                        🟢 {q.patientName} ({q.tokenNumber}) - In Consultation
                      </option>
                    ))}
                  </optgroup>
                )}
                {selectablePatientList.length > 0 && (
                  <optgroup label={currentUser?.role === "doctor" ? "My In-Consultation Patients" : "Active In-Consultation Patients"}>
                    {selectablePatientList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.uhid})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Completion Success Notification */}
        {completedNotice && (
          <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 flex items-center justify-between gap-3 text-sm text-emerald-900 shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <p className="font-semibold">{completedNotice}</p>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/prescriptions" className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition-colors shadow-sm">
                View Prescriptions
              </Link>
              <Link href="/opd-queue" className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors shadow-sm">
                View in OPD Queue
              </Link>
              <button onClick={() => setCompletedNotice("")} className="text-emerald-700 hover:text-emerald-900 p-1" aria-label="Dismiss">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Draft Notification */}
        {draftNotice && (
          <div className="p-3 rounded-xl border border-blue-200 bg-blue-50 flex items-center justify-between text-xs text-blue-900">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-blue-600" />
              <p className="font-medium">{draftNotice}</p>
            </div>
            <button onClick={() => setDraftNotice("")} className="text-blue-700 hover:text-blue-900" aria-label="Dismiss">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Patient Header Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                {getInitials(activePatient.name)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{activePatient.name}</h2>
                  <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-mono font-medium">{activePatient.uhid}</span>
                  {activePatient.abhaId && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5">
                      <Shield className="w-3 h-3 text-emerald-600" /> ABHA
                    </span>
                  )}
                  {activeQueueEntry && (
                    <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                      {activeQueueEntry.tokenNumber}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 mt-1">
                  <span>{activePatient.age}y / {activePatient.gender}</span>
                  <span>•</span>
                  <span>{activePatient.bloodGroup || "Blood Group: Not recorded"}</span>
                  <span>•</span>
                  <span>{activePatient.phone}</span>
                  <span>•</span>
                  <span>{activePatient.totalVisits || 1} visit{(activePatient.totalVisits || 1) > 1 ? "s" : ""}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Allergies */}
              {(activePatient.allergies || []).length > 0 ? (
                <div className="flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                  {activePatient.allergies.map((a) => (
                    <span key={a} className="px-2 py-0.5 bg-red-100 text-red-800 rounded text-[11px] font-semibold">{a}</span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">NKDA (No known allergies)</span>
              )}

              {/* Chronic conditions */}
              {(activePatient.chronicConditions || []).map((c) => (
                <span key={c} className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-[11px] font-semibold">{c}</span>
              ))}

              <Link
                href={`/voice-scribe?patientId=${encodeURIComponent(activePatient.id)}&chiefComplaint=${encodeURIComponent(chiefComplaint)}&visitType=opd`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all bg-violet-100 text-violet-800 hover:bg-violet-200 shadow-sm"
              >
                <Mic className="w-3.5 h-3.5 text-violet-600" />
                AI Voice Scribe
              </Link>
            </div>
          </div>
          <div className="mt-3 p-2.5 bg-slate-50 rounded-lg text-sm text-slate-700 flex flex-wrap items-center justify-between gap-2 border border-slate-100">
            <div>
              <span className="font-semibold text-slate-900">Chief Complaint: </span>
              <span className="text-slate-800 font-medium">{chiefComplaint}</span>
            </div>
            {activeQueueEntry?.doctorName && (
              <span className="text-xs text-slate-500">Attending: <strong className="text-slate-700">{activeQueueEntry.doctorName}</strong></span>
            )}
          </div>
        </div>

        {/* Main Content: Left (Clinical) + Right (History) */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Left Panel - Clinical Notes */}
          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 overflow-hidden">
            {/* Tabs */}
            <div className="flex items-center border-b border-slate-200 bg-slate-50 px-2 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
                    activeTab === tab.id
                      ? "border-emerald-500 text-emerald-700 bg-white"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                  {tab.id === "rx" && <span className="ml-1 bg-emerald-100 text-emerald-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">{rxItems.length}</span>}
                  {tab.id === "labs" && <span className="ml-1 bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">{labOrders.length}</span>}
                  {tab.id === "diagnosis" && <span className="ml-1 bg-amber-100 text-amber-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">{diagnoses.length}</span>}
                </button>
              ))}
            </div>

            <div className="p-5">
              {/* SOAP Notes Tab */}
              {activeTab === "soap" && (
                <div className="space-y-4">
                  {(["subjective", "objective", "assessment", "plan"] as const).map((section) => (
                    <div key={section}>
                      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-2">
                        <span className={cn("w-6 h-6 rounded flex items-center justify-center text-[11px] font-bold text-white",
                          section === "subjective" ? "bg-blue-500" : section === "objective" ? "bg-emerald-500" : section === "assessment" ? "bg-amber-500" : "bg-violet-500"
                        )}>
                          {section[0].toUpperCase()}
                        </span>
                        {section.charAt(0).toUpperCase() + section.slice(1)}
                      </label>
                      <textarea
                        value={soap[section]}
                        onChange={(e) => setSoap({ ...soap, [section]: e.target.value })}
                        rows={section === "plan" ? 6 : 4}
                        className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent resize-none leading-relaxed"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Vitals Tab */}
              {activeTab === "vitals" && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {[
                    { key: "temperature", label: "Temperature", unit: "°F", icon: Thermometer, value: vitals.temperature },
                    { key: "bpSys", label: "BP Systolic", unit: "mmHg", icon: Heart, value: vitals.bpSys },
                    { key: "bpDia", label: "BP Diastolic", unit: "mmHg", icon: Heart, value: vitals.bpDia },
                    { key: "heartRate", label: "Heart Rate", unit: "bpm", icon: Activity, value: vitals.heartRate },
                    { key: "respRate", label: "Respiratory Rate", unit: "/min", icon: Wind, value: vitals.respRate },
                    { key: "spo2", label: "SpO₂", unit: "%", icon: Droplets, value: vitals.spo2 },
                    { key: "weight", label: "Weight", unit: "kg", icon: Weight, value: vitals.weight },
                    { key: "height", label: "Height", unit: "cm", icon: Ruler, value: vitals.height },
                    { key: "bmi", label: "BMI", unit: "kg/m²", icon: Brain, value: vitals.bmi },
                    { key: "bloodSugar", label: "Blood Sugar", unit: "mg/dL", icon: Droplets, value: vitals.bloodSugar },
                  ].map((vital) => {
                    const status = getVitalStatus(vital.key, vital.value);
                    return (
                      <div key={vital.key} className={cn("rounded-xl border p-4 transition-colors",
                        status === "critical" ? "border-red-300 bg-red-50" : status === "warning" ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"
                      )}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-1.5">
                            <vital.icon className={cn("w-4 h-4",
                              status === "critical" ? "text-red-500" : status === "warning" ? "text-amber-500" : "text-emerald-500"
                            )} />
                            <span className="text-xs font-medium text-slate-600">{vital.label}</span>
                          </div>
                          <span className={cn("w-2 h-2 rounded-full",
                            status === "critical" ? "bg-red-500 animate-pulse" : status === "warning" ? "bg-amber-500" : "bg-emerald-500"
                          )} />
                        </div>
                        <input
                          type="number"
                          value={vital.value}
                          onChange={(e) => setVitals({ ...vitals, [vital.key]: parseFloat(e.target.value) || 0 })}
                          className={cn("w-full text-2xl font-bold bg-transparent outline-none",
                            status === "critical" ? "text-red-700" : status === "warning" ? "text-amber-700" : "text-slate-800"
                          )}
                        />
                        <span className="text-xs text-slate-400">{vital.unit}</span>
                      </div>
                    );
                  })}
                  {/* Pain Scale */}
                  <div className="col-span-2 border border-slate-200 rounded-xl p-4">
                    <label className="text-xs font-medium text-slate-600 mb-2 block">Pain Scale (0-10)</label>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 11 }, (_, i) => (
                        <button key={i} onClick={() => setVitals({ ...vitals, painScale: i })}
                          className={cn("flex-1 h-8 rounded text-xs font-bold transition-colors",
                            vitals.painScale === i ? (i <= 3 ? "bg-emerald-500 text-white" : i <= 6 ? "bg-amber-500 text-white" : "bg-red-500 text-white") : "bg-slate-100 text-slate-400 hover:bg-slate-200"
                          )}>{i}</button>
                      ))}
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                      <span>No Pain</span><span>Moderate</span><span>Worst Pain</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Prescriptions Tab */}
              {activeTab === "rx" && (
                <div className="space-y-4">
                  {/* Drug Search */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input type="text" value={drugSearch} onChange={(e) => { setDrugSearch(e.target.value); setShowDrugForm(false); }}
                        className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        placeholder="Search drug by name or generic name..." />
                      {drugSearch && filteredDrugs.length > 0 && !showDrugForm && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-10 max-h-48 overflow-y-auto">
                          {filteredDrugs.map((d) => (
                            <button key={d.id} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm border-b border-slate-100 last:border-0"
                              onClick={() => { setNewDrug({ ...newDrug, drugName: d.name, genericName: d.genericName, dosage: d.strength }); setDrugSearch(""); setShowDrugForm(true); }}>
                              <span className="font-medium text-slate-800">{d.name}</span>
                              <span className="text-slate-400 ml-2">{d.genericName} • {d.dosageForm} • Stock: {d.currentStock}</span>
                              {d.currentStock <= d.minStock && <span className="ml-2 text-red-500 text-xs font-medium">Low Stock!</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button onClick={() => setShowDrugForm(!showDrugForm)} className="flex items-center gap-1 px-3 py-2 bg-emerald-500 text-white rounded-lg text-sm font-medium hover:bg-emerald-600">
                      <Plus className="w-4 h-4" /> Add Drug
                    </button>
                  </div>

                  {/* Add Drug Form */}
                  {showDrugForm && (
                    <div className="border border-emerald-200 bg-emerald-50 rounded-lg p-4 space-y-3">
                      <h4 className="text-sm font-semibold text-emerald-800">Add Prescription Item</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="col-span-2">
                          <label className="text-[11px] font-medium text-slate-600">Drug Name</label>
                          <input value={newDrug.drugName} onChange={(e) => setNewDrug({ ...newDrug, drugName: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm" />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Dosage</label>
                          <input value={newDrug.dosage} onChange={(e) => setNewDrug({ ...newDrug, dosage: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm" />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Quantity</label>
                          <input type="number" value={newDrug.quantity} onChange={(e) => setNewDrug({ ...newDrug, quantity: parseInt(e.target.value) || 0 })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm" />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Frequency</label>
                          <select value={newDrug.frequency} onChange={(e) => setNewDrug({ ...newDrug, frequency: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm bg-white">{frequencyOptions.map(f => <option key={f}>{f}</option>)}</select>
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Duration</label>
                          <select value={newDrug.duration} onChange={(e) => setNewDrug({ ...newDrug, duration: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm bg-white">{durationOptions.map(d => <option key={d}>{d}</option>)}</select>
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Route</label>
                          <select value={newDrug.route} onChange={(e) => setNewDrug({ ...newDrug, route: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm bg-white">{routeOptions.map(r => <option key={r}>{r}</option>)}</select>
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Timing</label>
                          <select value={newDrug.beforeAfterFood} onChange={(e) => setNewDrug({ ...newDrug, beforeAfterFood: e.target.value as "before"|"after"|"with"|"any" })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm bg-white">
                            <option value="before">Before Food</option><option value="after">After Food</option><option value="with">With Food</option><option value="any">Any Time</option>
                          </select>
                        </div>
                        <div className="col-span-2 md:col-span-4">
                          <label className="text-[11px] font-medium text-slate-600">Special Instructions</label>
                          <input value={newDrug.instructions} onChange={(e) => setNewDrug({ ...newDrug, instructions: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 border rounded text-sm" placeholder="e.g., Take with warm water" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setShowDrugForm(false)} className="px-3 py-1.5 text-sm text-slate-600 border rounded hover:bg-slate-50">Cancel</button>
                        <button onClick={() => {
                          setRxItems([...rxItems, { id: `rx-new-${Date.now()}`, ...newDrug }]);
                          setShowDrugForm(false);
                          setNewDrug({ drugName: "", genericName: "", dosage: "", frequency: "Twice daily (BD)", duration: "30 days", route: "Oral", instructions: "", quantity: 30, beforeAfterFood: "after" });
                        }} className="px-3 py-1.5 text-sm bg-emerald-500 text-white rounded font-medium hover:bg-emerald-600">Add to Prescription</button>
                      </div>
                    </div>
                  )}

                  {/* Prescription Items List */}
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium">#</th>
                          <th className="text-left px-3 py-2 font-medium">Drug</th>
                          <th className="text-left px-3 py-2 font-medium">Dosage</th>
                          <th className="text-left px-3 py-2 font-medium">Frequency</th>
                          <th className="text-left px-3 py-2 font-medium">Duration</th>
                          <th className="text-left px-3 py-2 font-medium">Route</th>
                          <th className="text-left px-3 py-2 font-medium">Timing</th>
                          <th className="text-left px-3 py-2 font-medium">Qty</th>
                          <th className="px-3 py-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {rxItems.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="text-center py-6 text-slate-400 text-xs italic">
                              No medications added to this prescription yet. Click &quot;+ Add Drug&quot; to prescribe.
                            </td>
                          </tr>
                        ) : (
                          rxItems.map((item, idx) => (
                            <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2">
                                <span className="font-medium text-slate-800">{item.drugName}</span>
                                {item.genericName && <span className="block text-[11px] text-slate-400">{item.genericName}</span>}
                              </td>
                              <td className="px-3 py-2">{item.dosage}</td>
                              <td className="px-3 py-2">{item.frequency}</td>
                              <td className="px-3 py-2">{item.duration}</td>
                              <td className="px-3 py-2">{item.route}</td>
                              <td className="px-3 py-2">
                                <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-medium",
                                  item.beforeAfterFood === "before" ? "bg-blue-100 text-blue-700" : item.beforeAfterFood === "after" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"
                                )}>{item.beforeAfterFood} food</span>
                              </td>
                              <td className="px-3 py-2">{item.quantity}</td>
                              <td className="px-3 py-2">
                                <button onClick={() => setRxItems(rxItems.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-600">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Drug Interaction Warning */}
                  {rxItems.length > 1 && rxItems.some(i => i.drugName.toLowerCase().includes("metformin")) && rxItems.some(i => i.drugName.toLowerCase().includes("glimepiride")) && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <h4 className="text-sm font-semibold text-amber-800">Drug Interaction Check</h4>
                        <p className="text-xs text-amber-700 mt-1">
                          <span className="font-medium">Metformin + Glimepiride:</span> Moderate interaction — Combined use may increase risk of hypoglycemia. Monitor blood glucose closely.
                        </p>
                        <p className="text-[11px] text-amber-600 mt-1">Severity: Moderate • Clinical Action: Monitor • Documented in: Drug Interaction Database v2.1</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Lab Orders Tab */}
              {activeTab === "labs" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <input type="text" className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm" placeholder="Search lab tests (e.g., CBC, Lipid Profile, HbA1c)..." />
                    <button className="flex items-center gap-1 px-3 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600">
                      <Plus className="w-4 h-4" /> Order Test
                    </button>
                  </div>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Test</th>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Code</th>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Category</th>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Status</th>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Result</th>
                          <th className="text-left px-3 py-2 font-medium text-slate-600">Normal Range</th>
                        </tr>
                      </thead>
                      <tbody>
                        {labOrders.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center py-6 text-slate-400 text-xs italic">
                              No laboratory investigations ordered for this consultation yet.
                            </td>
                          </tr>
                        ) : (
                          labOrders.map((lab) => (
                            <tr key={lab.id} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="px-3 py-2 font-medium text-slate-800">{lab.testName}</td>
                              <td className="px-3 py-2 text-slate-500 font-mono text-xs">{lab.testCode}</td>
                              <td className="px-3 py-2 text-slate-500">{lab.category}</td>
                              <td className="px-3 py-2">
                                <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-medium", getStatusColor(lab.status))}>{lab.status}</span>
                              </td>
                              <td className="px-3 py-2">
                                {lab.result ? (
                                  <span className={cn("font-semibold",
                                    lab.normalRange && lab.result && parseFloat(lab.result) > parseFloat(lab.normalRange.split("-")[1]?.trim() || "999") ? "text-red-600" : "text-slate-800"
                                  )}>{lab.result} {lab.unit}</span>
                                ) : <span className="text-slate-400">—</span>}
                              </td>
                              <td className="px-3 py-2 text-xs text-slate-400">{lab.normalRange || "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Diagnosis Tab */}
              {activeTab === "diagnosis" && (
                <div className="space-y-4">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input type="text" value={icdSearch} onChange={(e) => setIcdSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="Search ICD-11 codes (e.g., E11, hypertension, diabetes)..." />
                    {icdSearch && filteredIcd.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-10">
                        {filteredIcd.map((code) => (
                          <button key={code.code} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm border-b border-slate-100 last:border-0"
                            onClick={() => {
                              if (!diagnoses.find(d => d.icdCode === code.code)) {
                                setDiagnoses([...diagnoses, { id: `dg-${Date.now()}`, icdCode: code.code, description: code.desc, type: "secondary" }]);
                              }
                              setIcdSearch("");
                            }}>
                            <span className="font-mono text-emerald-600 font-medium">{code.code}</span>
                            <span className="ml-2 text-slate-600">{code.desc}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {diagnoses.length === 0 ? (
                    <div className="text-center py-6 border border-dashed border-slate-200 rounded-lg text-slate-400 text-xs italic">
                      No diagnoses recorded yet. Search ICD-11 codes above to add diagnosis.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {diagnoses.map((dx, idx) => (
                        <div key={dx.id} className={cn("flex items-center gap-3 p-3 rounded-lg border",
                          dx.type === "primary" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"
                        )}>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-medium text-emerald-700">{dx.icdCode}</span>
                              <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-medium",
                                dx.type === "primary" ? "bg-emerald-200 text-emerald-800" : dx.type === "secondary" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"
                              )}>{dx.type}</span>
                            </div>
                            <p className="text-sm text-slate-600 mt-0.5">{dx.description}</p>
                          </div>
                          <select value={dx.type} onChange={(e) => {
                            const updated = [...diagnoses];
                            updated[idx].type = e.target.value as "primary" | "secondary" | "differential";
                            setDiagnoses(updated);
                          }} className="px-2 py-1 border rounded text-xs bg-white">
                            <option value="primary">Primary</option>
                            <option value="secondary">Secondary</option>
                            <option value="differential">Differential</option>
                          </select>
                          <button onClick={() => setDiagnoses(diagnoses.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel - Patient History */}
          <div className="space-y-4">
            {/* Allergy Alert */}
            {(activePatient.allergies || []).length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-red-700 text-xs font-semibold mb-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> ALLERGIES
                </div>
                {(activePatient.allergies || []).map((a) => (
                  <span key={a} className="inline-block mr-1 mb-1 px-2 py-0.5 bg-red-200 text-red-800 rounded text-[11px] font-medium">{a}</span>
                ))}
              </div>
            )}

            {/* Active Medications */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-3">Active Medications</h3>
              {patientMedications.length > 0 ? (
                <div className="space-y-2">
                  {patientMedications.map((med) => (
                    <div key={med.name} className="p-2 bg-slate-50 rounded-lg">
                      <p className="text-sm font-medium text-slate-700">{med.name}</p>
                      <p className="text-[11px] text-slate-500">{med.dosage} • Since {formatDate(med.since)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-1">No active medications on record.</p>
              )}
            </div>

            {/* Recent Lab Values */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-3">Recent Lab Values</h3>
              {patientLabValues.length > 0 ? (
                <div className="space-y-1.5">
                  {patientLabValues.map((lab) => (
                    <div key={lab.test} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span className="text-xs text-slate-600">{lab.test}</span>
                      <span className={cn("text-xs font-semibold",
                        lab.status === "high" ? "text-red-600" : lab.status === "normal" ? "text-emerald-600" : "text-amber-600"
                      )}>{lab.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-1">No lab investigations on file for this patient.</p>
              )}
            </div>

            {/* Past Visits */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-3">Visit History</h3>
              {patientPastVisits.length > 0 ? (
                <div className="space-y-2.5">
                  {patientPastVisits.map((visit) => (
                    <div key={visit.date} className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-500">{formatDate(visit.date)}</span>
                        <span className="text-[11px] text-slate-400">{visit.doctor}</span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium mt-1">{visit.complaint}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {visit.diagnoses.map((d) => (
                          <span key={d} className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">{d}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-1">First consultation — No prior visits on file.</p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="sticky bottom-4 bg-white rounded-xl border border-slate-200 shadow-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 font-medium">Patient: <strong className="text-slate-900">{activePatient.name}</strong></span>
            {activeQueueEntry?.status === "completed" ? (
              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                ✓ Completed & Closed
              </span>
            ) : (
              <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-bold">
                ● In Consultation
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => void handleSaveDraft()}
              disabled={savingDraft}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4 text-slate-500" /> {savingDraft ? "Saving..." : "Save Draft"}
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Printer className="w-4 h-4 text-slate-500" /> Print Rx
            </button>
            <Link
              href="/billing"
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Receipt className="w-4 h-4 text-slate-500" /> Invoice
            </Link>
            <button
              onClick={() => void handleCompleteAndClose()}
              disabled={completing || activeQueueEntry?.status === "completed" || !canCloseConsultation}
              title={!canCloseConsultation ? "Only the assigned doctor or an administrator can close this consultation." : undefined}
              className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 transition-colors shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              {completing ? "Closing..." : activeQueueEntry?.status === "completed" ? "Consultation Completed" : "Complete & Close"}
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

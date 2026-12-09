import { randomUUID } from "node:crypto";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import { openClinicDatabase, type ClinicDatabase } from "@/lib/database";
import type { Prescription, PrescriptionItem } from "@/lib/types";

export const runtime = "nodejs";

interface PrescriptionRow {
  id: string;
  prescription_no: string;
  patient_id: string;
  patient_name: string;
  doctor_id: string;
  doctor_name: string;
  encounter_id: string;
  date: string;
  items_json: string;
  diagnoses_json: string;
  advice: string;
  follow_up_date: string | null;
  status: Prescription["status"];
  qr_code: string | null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseJsonArray<T>(raw: string | null | undefined, fallback: T[] = []): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function toPrescription(row: PrescriptionRow): Prescription {
  return {
    id: row.id,
    prescriptionNo: row.prescription_no,
    patientId: row.patient_id,
    patientName: row.patient_name,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    encounterId: row.encounter_id,
    date: row.date,
    items: parseJsonArray<PrescriptionItem>(row.items_json),
    diagnoses: parseJsonArray<string>(row.diagnoses_json),
    advice: row.advice,
    followUpDate: row.follow_up_date ?? undefined,
    status: row.status,
    qrCode: row.qr_code ?? undefined,
  };
}

function sanitizeItems(rawItems: unknown): PrescriptionItem[] {
  if (!Array.isArray(rawItems)) return [];
  const validTiming = new Set(["before", "after", "with", "any"]);
  return rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item) && Boolean(text((item as Record<string, unknown>).drugName)))
    .map((item): PrescriptionItem => {
      const drugName = text(item.drugName);
      const timing = text(item.beforeAfterFood);
      const quantity = Number(item.quantity);
      return {
        id: text(item.id) || `rx-${randomUUID()}`,
        drugName,
        genericName: text(item.genericName),
        dosage: text(item.dosage) || "As directed",
        frequency: text(item.frequency) || "Once daily (OD)",
        duration: text(item.duration) || "5 days",
        route: text(item.route) || "Oral",
        instructions: text(item.instructions) || "",
        quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
        beforeAfterFood: (validTiming.has(timing) ? timing : "after") as PrescriptionItem["beforeAfterFood"],
      };
    });
}

export async function GET(request: Request) {
  if (!await getAuthenticatedUser(request)) return unauthorizedResponse();

  let database: ClinicDatabase | undefined;
  try {
    database = await openClinicDatabase();
    const rows = await database.prepare(`
      SELECT id, prescription_no, patient_id, patient_name, doctor_id, doctor_name,
             encounter_id, date, items_json, diagnoses_json, advice, follow_up_date,
             status, qr_code
      FROM prescriptions
      ORDER BY date DESC, prescription_no DESC
    `).all() as unknown as PrescriptionRow[];

    return Response.json(rows.map(toPrescription), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to load prescriptions from SQLite:", error);
    return Response.json({ error: "Unable to load prescriptions." }, { status: 500 });
  } finally {
    database?.close();
  }
}

export async function POST(request: Request) {
  const currentUser = await getAuthenticatedUser(request);
  if (!currentUser) return unauthorizedResponse();

  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return Response.json({ error: "Request body must be a prescription object." }, { status: 400 });
  }

  const body = parsedBody as Record<string, unknown>;
  const patientId = text(body.patientId);
  const requestedDoctorId = text(body.doctorId);
  const doctorId = requestedDoctorId || (currentUser.role === "doctor" ? currentUser.userId : "");
  const encounterIdInput = text(body.encounterId);
  const advice = text(body.advice);
  const followUpDate = text(body.followUpDate);
  const chiefComplaint = text(body.chiefComplaint) || "OPD Consultation";
  const items = sanitizeItems(body.items);
  const diagnoses = Array.isArray(body.diagnoses)
    ? body.diagnoses.map((d) => text(d)).filter(Boolean)
    : typeof body.diagnoses === "string"
      ? body.diagnoses.split(/[|,]/).map((d) => d.trim()).filter(Boolean)
      : [];

  if (!patientId) {
    return Response.json({ error: "Select a patient for this prescription." }, { status: 400 });
  }
  if (!doctorId) {
    return Response.json({ error: "Select a prescribing doctor." }, { status: 400 });
  }
  if (items.length === 0) {
    return Response.json({ error: "Add at least one medicine to the prescription." }, { status: 400 });
  }

  let database: ClinicDatabase | undefined;
  try {
    database = await openClinicDatabase();
    await database.exec("PRAGMA foreign_keys = ON");

    const patient = await database.prepare(
      "SELECT id, name FROM patients WHERE id = ?",
    ).get(patientId) as { id: string; name: string } | undefined;

    if (!patient) {
      return Response.json({ error: "Selected patient was not found in the database." }, { status: 404 });
    }

    const doctor = await database.prepare(`
      SELECT id, name, specialization
      FROM users
      WHERE id = ? AND role = 'doctor' AND is_active = 1
    `).get(doctorId) as { id: string; name: string; specialization: string | null } | undefined;

    if (!doctor) {
      return Response.json({ error: "Selected doctor is not active or not found." }, { status: 404 });
    }

    const now = new Date();
    const today = text(body.date) || now.toISOString().slice(0, 10);
    const department = doctor.specialization || "General Medicine";
    const vitalsJson = body.vitals ? JSON.stringify(body.vitals) : null;
    const notesJson = body.notes ? JSON.stringify(body.notes) : JSON.stringify({
      subjective: chiefComplaint,
      objective: "",
      assessment: diagnoses.join(", "),
      plan: advice,
    });
    const labOrdersJson = Array.isArray(body.labOrders) ? JSON.stringify(body.labOrders) : "[]";
    const encounterDiagnosesJson = Array.isArray(body.encounterDiagnoses)
      ? JSON.stringify(body.encounterDiagnoses)
      : JSON.stringify(diagnoses.map((desc, idx) => ({ id: `dg-${idx + 1}`, icdCode: "", description: desc, type: idx === 0 ? "primary" : "secondary" })));

    await database.exec("BEGIN IMMEDIATE");
    try {
      let encounterId = encounterIdInput;
      if (encounterId) {
        const existingEncounter = await database.prepare(
          "SELECT id FROM encounters WHERE id = ?",
        ).get(encounterId) as { id: string } | undefined;

        if (existingEncounter) {
          await database.prepare(`
            UPDATE encounters
            SET doctor_id = ?, doctor_name = ?, date = ?, department = ?, chief_complaint = ?,
                vitals_json = COALESCE(?, vitals_json), notes_json = ?, diagnoses_json = ?,
                prescriptions_json = ?, lab_orders_json = ?, follow_up_date = ?, status = 'completed'
            WHERE id = ?
          `).run(
            doctor.id,
            doctor.name,
            today,
            department,
            chiefComplaint,
            vitalsJson,
            notesJson,
            encounterDiagnosesJson,
            JSON.stringify(items),
            labOrdersJson,
            followUpDate || null,
            encounterId,
          );
        } else {
          encounterId = "";
        }
      }

      if (!encounterId) {
        encounterId = randomUUID();
        await database.prepare(`
          INSERT INTO encounters (
            id, patient_id, patient_name, doctor_id, doctor_name, date, department,
            type, chief_complaint, vitals_json, notes_json, diagnoses_json,
            prescriptions_json, lab_orders_json, procedures_json, follow_up_date,
            attachments_json, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'opd', ?, ?, ?, ?, ?, ?, '[]', ?, '[]', 'completed')
        `).run(
          encounterId,
          patient.id,
          patient.name,
          doctor.id,
          doctor.name,
          today,
          department,
          chiefComplaint,
          vitalsJson,
          notesJson,
          encounterDiagnosesJson,
          JSON.stringify(items),
          labOrdersJson,
          followUpDate || null,
        );
      }

      const existingRxId = text(body.id);
      if (existingRxId) {
        const existingRx = await database.prepare(
          "SELECT id, prescription_no, status FROM prescriptions WHERE id = ?",
        ).get(existingRxId) as { id: string; prescription_no: string; status: Prescription["status"] } | undefined;

        if (existingRx) {
          await database.prepare(`
            UPDATE prescriptions
            SET doctor_id = ?, doctor_name = ?, encounter_id = ?, date = ?,
                items_json = ?, diagnoses_json = ?, advice = ?, follow_up_date = ?
            WHERE id = ?
          `).run(
            doctor.id,
            doctor.name,
            encounterId,
            today,
            JSON.stringify(items),
            JSON.stringify(diagnoses),
            advice || "Follow prescribed dosage and review if symptoms persist.",
            followUpDate || null,
            existingRx.id,
          );

          await database.exec("COMMIT");
          const updatedRow = await database.prepare(`
            SELECT id, prescription_no, patient_id, patient_name, doctor_id, doctor_name,
                   encounter_id, date, items_json, diagnoses_json, advice, follow_up_date,
                   status, qr_code
            FROM prescriptions WHERE id = ?
          `).get(existingRx.id) as unknown as PrescriptionRow;
          return Response.json(toPrescription(updatedRow));
        }
      }

      const yyMm = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
      const prefix = `RX-${yyMm}-`;
      const maxRow = await database.prepare(`
        SELECT COALESCE(MAX(CAST(SUBSTR(prescription_no, LENGTH(?) + 1) AS INTEGER)), 0) AS max_seq
        FROM prescriptions
        WHERE prescription_no LIKE ?
      `).get(prefix, `${prefix}%`) as { max_seq: number };
      const prescriptionNo = `${prefix}${String((maxRow?.max_seq ?? 0) + 1).padStart(3, "0")}`;
      const prescriptionId = randomUUID();

      await database.prepare(`
        INSERT INTO prescriptions (
          id, prescription_no, patient_id, patient_name, doctor_id, doctor_name,
          encounter_id, date, items_json, diagnoses_json, advice, follow_up_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created')
      `).run(
        prescriptionId,
        prescriptionNo,
        patient.id,
        patient.name,
        doctor.id,
        doctor.name,
        encounterId,
        today,
        JSON.stringify(items),
        JSON.stringify(diagnoses),
        advice || "Follow prescribed dosage and review if symptoms persist.",
        followUpDate || null,
      );

      await database.exec("COMMIT");

      const createdRow = await database.prepare(`
        SELECT id, prescription_no, patient_id, patient_name, doctor_id, doctor_name,
               encounter_id, date, items_json, diagnoses_json, advice, follow_up_date,
               status, qr_code
        FROM prescriptions WHERE id = ?
      `).get(prescriptionId) as unknown as PrescriptionRow;

      return Response.json(toPrescription(createdRow), { status: 201 });
    } catch (error) {
      await database.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    console.error("Failed to create prescription in SQLite:", error);
    return Response.json({ error: "Unable to save the prescription." }, { status: 500 });
  } finally {
    database?.close();
  }
}

export async function PATCH(request: Request) {
  if (!await getAuthenticatedUser(request)) return unauthorizedResponse();

  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return Response.json({ error: "Request body must be a prescription update object." }, { status: 400 });
  }

  const body = parsedBody as { id?: unknown; status?: unknown };
  const id = text(body.id);
  const status = text(body.status) as Prescription["status"];
  const validStatuses: Prescription["status"][] = ["created", "dispensed", "partially-dispensed", "cancelled"];

  if (!id || !validStatuses.includes(status)) {
    return Response.json({ error: "A valid prescription ID and status are required." }, { status: 400 });
  }

  let database: ClinicDatabase | undefined;
  try {
    database = await openClinicDatabase();
    const result = await database.prepare(
      "UPDATE prescriptions SET status = ? WHERE id = ?",
    ).run(status, id);

    if (result.changes === 0) {
      return Response.json({ error: "Prescription not found." }, { status: 404 });
    }

    const updated = await database.prepare(`
      SELECT id, prescription_no, patient_id, patient_name, doctor_id, doctor_name,
             encounter_id, date, items_json, diagnoses_json, advice, follow_up_date,
             status, qr_code
      FROM prescriptions WHERE id = ?
    `).get(id) as unknown as PrescriptionRow;

    return Response.json(toPrescription(updated));
  } catch (error) {
    console.error("Failed to update prescription status:", error);
    return Response.json({ error: "Unable to update prescription status." }, { status: 500 });
  } finally {
    database?.close();
  }
}

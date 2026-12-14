const Admission = require('../model/admission_model');
const AdmissionUtils = require('../utils/admission_utils');
const Bed = require('../../bed/model/bed_model');
const Note = require('../../notes/model/notes_model');
const AdmissionCharge = require("../model/admission_charge_model");
const AdmissionNursingNote = require("../model/admission_nursing_note_model");

const pool = require("../../../config/db");
const { v1: uuidv1 } = require('uuid');

class AdmissionController {

    static async createAdmission(req, res) {
        try {
            const { note, order, ward, bed, created_by, insurance } = req.body;

            if (!note || !order || !ward || !bed || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (note, order, ward, bed, created_by)"
                });
            }

            const bedInfo = await Bed.findById(bed);
            if (bedInfo && bedInfo.status === 'Occupied') {
                return res.status(409).json({
                    status: false,
                    message: "Selected bed is already occupied"
                });
            }

            const id = uuidv1();
            const rawAdmission = await Admission.create({
                id,
                note,
                order,
                ward,
                bed,
                created_by,
                insurance,
                status: 'Admitted',
                admitted_at: new Date(),
            });

            // ✅ NEW: update the note admission flag/status
            try {
                await Note.update(note, {
                    admit_requested: true,
                    admit_status: "admitted",
                });
            } catch (e) {
                console.warn("Failed to update note admit_status:", e?.message || e);
            }

            await Bed.update(bed, { status: 'Occupied' });

            const populatedAdmission = await AdmissionUtils.populate(rawAdmission);

            if (global.io) {
                global.io.emit('admission_created', populatedAdmission);
                global.io.emit('bed_updated', { ...bedInfo, status: 'Occupied' });

                // optional: notify note updated (if your frontend listens)
                global.io.emit('note_updated', { id: note, admit_status: "admitted", admit_requested: true });
            }

            res.status(201).json({
                status: true,
                message: "Patient admitted successfully",
                data: populatedAdmission
            });
        } catch (error) {
            console.error("Error createAdmission:", error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getAdmissionNursingNotes(req, res) {
        try {
            const { id } = req.params;

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const notes = await AdmissionNursingNote.listByAdmission(id);

            return res.status(200).json({
                status: true,
                data: notes,
            });
        } catch (error) {
            console.error("Error getAdmissionNursingNotes:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async addAdmissionNursingNote(req, res) {
        try {
            const { id } = req.params; // admission id
            const { note, created_by } = req.body;

            if (!note || !String(note).trim() || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (note, created_by)",
                });
            }

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const saved = await AdmissionNursingNote.create({
                id: uuidv1(),
                admission: id,
                note: String(note).trim(),
                created_by,
            });

            const notes = await AdmissionNursingNote.listByAdmission(id);

            return res.status(201).json({
                status: true,
                message: "Nursing note added",
                data: {
                    note: saved,
                    notes,
                },
            });
        } catch (error) {
            console.error("Error addAdmissionNursingNote:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }



    static async getAllAdmissions(req, res) {
        try {
            const rawAdmissions = await Admission.getAll();
            const populatedAdmissions = await AdmissionUtils.populate(rawAdmissions);
            res.status(200).json({ status: true, data: populatedAdmissions });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getAdmissionById(req, res) {
        try {
            const { id } = req.params;
            const rawAdmission = await Admission.findById(id);

            if (!rawAdmission) {
                return res.status(404).json({ status: false, message: "Admission not found" });
            }

            const populatedAdmission = await AdmissionUtils.populate(rawAdmission);
            res.status(200).json({ status: true, data: populatedAdmission });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getAdmissionCharges(req, res) {
        try {
            const { id } = req.params;

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const charges = await AdmissionCharge.listByAdmission(id);

            return res.status(200).json({
                status: true,
                data: charges,
            });
        } catch (error) {
            console.error("Error getAdmissionCharges:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async addAdmissionCharge(req, res) {
        try {
            const { id } = req.params; // admission id
            const { catalog_id, units, date, created_by } = req.body;

            if (!catalog_id || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (catalog_id, created_by)",
                });
            }

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const cleanUnits = Math.max(1, Number(units || 1));
            const chargeDate = date ? new Date(date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

            // Fetch catalog price (snapshot it on charge row)
            const { rows: catRows } = await pool.query(
                `SELECT id, code, name, unit_price FROM catalog WHERE id = $1`,
                [catalog_id]
            );
            const cat = catRows[0];
            if (!cat) return res.status(404).json({ status: false, message: "Catalog item not found" });

            const unitPrice = Number(cat.unit_price || 0);
            const amount = unitPrice * cleanUnits;

            const idCharge = uuidv1();

            // Upsert behavior for daily ward charges (because of unique index):
            // If already exists same day+catalog -> add units (optional). For now we REPLACE by inserting and letting DB fail if duplicate.
            // If you prefer "increment units", tell me and I’ll adjust to ON CONFLICT DO UPDATE.
            const saved = await AdmissionCharge.create({
                id: idCharge,
                admission: id,
                catalog: catalog_id,
                units: cleanUnits,
                charge_date: chargeDate,
                unit_price: unitPrice,
                amount,
                created_by,
            });

            // Return fresh list for convenience
            const charges = await AdmissionCharge.listByAdmission(id);

            return res.status(201).json({
                status: true,
                message: "Charge added",
                data: {
                    charge: saved,
                    charges,
                },
            });
        } catch (error) {
            console.error("Error addAdmissionCharge:", error);

            // helpful message if duplicate daily charge (because of unique index)
            if (String(error?.message || "").includes("uq_admission_charge_daily")) {
                return res.status(409).json({
                    status: false,
                    message: "Charge already exists for this admission + item + date. Use a different date or change upsert behavior.",
                });
            }

            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }


    static async getAdmissionByNote(req, res) {
        try {
            const { noteId } = req.params;
            const rawAdmissions = await Admission.findByNoteId(noteId);
            const populatedAdmissions = await AdmissionUtils.populate(rawAdmissions);
            res.status(200).json({ status: true, data: populatedAdmissions });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async dischargePatient(req, res) {
        try {
            const { id } = req.params;

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            if (existing.status === 'Discharged') {
                return res.status(400).json({ status: false, message: "Patient is already discharged" });
            }

            const rawUpdated = await Admission.update(id, {
                status: 'Discharged',
                discharged_at: new Date()
            });

            await Bed.update(existing.bed, { status: 'Available' });

            const populatedUpdated = await AdmissionUtils.populate(rawUpdated);

            if (global.io) {
                global.io.emit('admission_updated', populatedUpdated);
                global.io.emit('bed_updated', { id: existing.bed, status: 'Available' });
            }

            res.status(200).json({
                status: true,
                message: "Patient discharged successfully",
                data: populatedUpdated
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async updateAdmission(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const rawUpdated = await Admission.update(id, updates);
            const populatedUpdated = await AdmissionUtils.populate(rawUpdated);

            if (global.io) global.io.emit('admission_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Admission record updated",
                data: populatedUpdated
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async deleteAdmission(req, res) {
        try {
            const { id } = req.params;
            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            await Admission.delete(id);

            if (existing.status === 'Admitted') {
                await Bed.update(existing.bed, { status: 'Available' });
            }

            if (global.io) global.io.emit('admission_deleted', { id });

            res.status(200).json({ status: true, message: "Admission deleted successfully" });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getActiveAdmissions(req, res) {
        try {
            const rawAdmissions = await Admission.getActive();
            const populatedAdmissions = await AdmissionUtils.populate(rawAdmissions);

            res.status(200).json({
                status: true,
                data: populatedAdmissions
            });
        } catch (error) {
            console.error("Error getActiveAdmissions:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getArchivedAdmissions(req, res) {
        try {
            const rawAdmissions = await Admission.getArchived();
            const populatedAdmissions = await AdmissionUtils.populate(rawAdmissions);

            res.status(200).json({
                status: true,
                data: populatedAdmissions
            });
        } catch (error) {
            console.error("Error getArchivedAdmissions:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }
    static async updateInsurance(req, res) {
        try {
            const { id } = req.params;
            const { insurance } = req.body;

            const existing = await Admission.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Admission not found" });

            const ins = insurance || {};
            const status = String(ins.status || "").toLowerCase();

            const allowed = ["pending", "approved", "rejected", "claimed", "not_required"];
            if (status && !allowed.includes(status)) {
                return res.status(400).json({ status: false, message: "Invalid insurance status" });
            }

            // ✅ support amounts (optional)
            const total = Number(ins?.amounts?.total ?? 0) || 0;
            const approved = Math.max(0, Number(ins?.amounts?.approved ?? 0) || 0);
            const patient_balance = Math.max(0, total - approved);

            const nextInsurance = {
                ...(existing.insurance || {}),
                ...ins,
                status: status || (existing.insurance?.status || "not_required"),
                checked_at: ins.checked_at || new Date().toISOString(),
                amounts: {
                    ...(existing.insurance?.amounts || {}),
                    ...(ins.amounts || {}),
                    total,
                    approved,
                    patient_balance,
                },
            };

            const rawUpdated = await Admission.update(id, { insurance: nextInsurance });
            const populatedUpdated = await AdmissionUtils.populate(rawUpdated);

            if (global.io) global.io.emit("admission_updated", populatedUpdated);

            return res.status(200).json({
                status: true,
                message: "Admission insurance updated",
                data: populatedUpdated,
            });
        } catch (error) {
            console.error("Error updateInsurance:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }




}

module.exports = AdmissionController;
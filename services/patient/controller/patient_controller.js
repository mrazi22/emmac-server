const Patient = require('../model/patient_model');
const Visit = require('../../visit/model/visit_model'); // adjust relative path if needed
const VisitUtils = require('../../visit/utils/visit_utils');
const { v1: uuidv1 } = require('uuid');

class PatientController {

    static async createPatient(req, res) {
        try {
            const { first, last, date_of_birth, sex, national_id, phone, address, emergency_contact, insurance } = req.body;

            if (!first || !last || !date_of_birth || !sex) {
                return res.status(400).json({ status: false, message: "Missing required fields" });
            }

            if (national_id) {
                const existing = await Patient.findByNationalId(national_id);
                if (existing) {
                    return res.status(409).json({ status: false, message: "National ID already exists" });
                }
            }

            const id = uuidv1();

            const newPatient = await Patient.create({
                id,
                first,
                last,
                date_of_birth,
                sex,
                national_id,
                phone,
                address,
                emergency_contact,
                insurance
            });
            global.io.emit('patient_created', newPatient);

            res.status(201).json({
                status: true,
                message: "Patient created successfully",
                data: newPatient
            });
        } catch (error) {
            console.error("Error in createPatient:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getPatientVisits(req, res) {
        try {
            const { id } = req.params;

            // optional: ensure patient exists (better error)
            const patient = await Patient.findById(id);
            if (!patient) {
                return res.status(404).json({ status: false, message: "Patient not found" });
            }

            const rawVisits = await Visit.findByPatientId(id);

            // If your populate supports arrays, keep this:
            const populated = await VisitUtils.populate(rawVisits);

            return res.status(200).json({
                status: true,
                data: populated,
            });
        } catch (error) {
            console.error("Error in getPatientVisits:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async updatePatient(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Patient.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Patient not found"
                });
            }

            if (updates.national_id && updates.national_id !== existing.national_id) {
                const conflict = await Patient.findByNationalId(updates.national_id);
                if (conflict) {
                    return res.status(409).json({ status: false, message: "National ID already in use" });
                }
            }

            const updatedPatient = await Patient.update(id, updates);

            global.io.emit('patient_updated', updatedPatient);

            res.status(200).json({
                status: true,
                message: "Patient updated successfully",
                data: updatedPatient
            });
        } catch (error) {
            console.error("Error in updatePatient:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async deletePatient(req, res) {
        try {
            const { id } = req.params;
            const result = await Patient.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Patient not found"
                });
            }

            global.io.emit('patient_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Patient deleted successfully"
            });
        } catch (error) {
            console.error("Error in deletePatient:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllPatients(req, res) {
        try {
            const patients = await Patient.getAll();
            res.status(200).json({
                status: true,
                data: patients
            });
        } catch (error) {
            console.error("Error in getAllPatients:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getPatientById(req, res) {
        try {
            const { id } = req.params;
            const patient = await Patient.findById(id);

            if (!patient) {
                return res.status(404).json({
                    status: false,
                    message: "Patient not found"
                });
            }

            res.status(200).json({
                status: true,
                data: patient
            });
        } catch (error) {
            console.error("Error in getPatientById:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getPatientByNo(req, res) {
        try {
            const { no } = req.params;
            const patientNo = decodeURIComponent(no);

            const patient = await Patient.findByPatientNo(patientNo);

            if (!patient) {
                return res.status(404).json({
                    status: false,
                    message: "Patient not found"
                });
            }

            res.status(200).json({
                status: true,
                data: patient
            });
        } catch (error) {
            console.error("Error in getPatientByNo:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }
}

module.exports = PatientController;
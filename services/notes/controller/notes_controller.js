const Note = require('../model/notes_model');
const NoteUtils = require('../utils/notes_utils');
const { v1: uuidv1 } = require('uuid');

class NoteController {
    static async createNote(req, res) {
        try {
            const {
                triage,
                doctor,
                complaint,
                assessment,
                diagnosis,
                plan,

                // ✅ new fields
                admit_requested,
                admit_reason,
                admit_status,
            } = req.body;

            if (!triage || !doctor) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (triage, doctor)",
                });
            }

            // ✅ normalize admit fields
            const wantsAdmit = admit_requested === true || String(admit_requested).toLowerCase() === "true";

            // If flagged for admission, reason should be provided (recommended)
            if (wantsAdmit && !String(admit_reason || "").trim()) {
                return res.status(400).json({
                    status: false,
                    message: "Admission reason is required when admit_requested is true",
                });
            }

            // default status
            const normalizedStatus =
                typeof admit_status === "string" && admit_status.trim()
                    ? admit_status.trim()
                    : wantsAdmit
                        ? "requested"
                        : "none";

            const id = uuidv1();
            const rawNote = await Note.create({
                id,
                triage,
                doctor,
                complaint,
                assessment,
                diagnosis,
                plan,

                // ✅ save admit flags
                admit_requested: wantsAdmit,
                admit_reason: wantsAdmit ? String(admit_reason || "").trim() : null,
                admit_status: wantsAdmit ? normalizedStatus : "none",
            });

            const populatedNote = await NoteUtils.populate(rawNote);

            if (global.io) global.io.emit('note_created', populatedNote);

            res.status(201).json({
                status: true,
                message: "Clinical note created successfully",
                data: populatedNote,
            });
        } catch (error) {
            console.error("Error createNote:", error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }

    static async getAllNotes(req, res) {
        try {
            const rawNotes = await Note.getAll();
            const populatedNotes = await NoteUtils.populate(rawNotes);

            res.status(200).json({
                status: true,
                data: populatedNotes,
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }

    static async getNoteById(req, res) {
        try {
            const { id } = req.params;
            const rawNote = await Note.findById(id);

            if (!rawNote) {
                return res.status(404).json({
                    status: false,
                    message: "Note not found",
                });
            }

            const populatedNote = await NoteUtils.populate(rawNote);

            res.status(200).json({
                status: true,
                data: populatedNote,
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }

    static async getNotesByTriage(req, res) {
        try {
            const { triageId } = req.params;
            const rawNotes = await Note.findByTriageId(triageId);
            const populatedNotes = await NoteUtils.populate(rawNotes);

            res.status(200).json({
                status: true,
                data: populatedNotes,
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }

    static async updateNote(req, res) {
        try {
            const { id } = req.params;
            const updates = { ...req.body };

            const existing = await Note.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Note not found",
                });
            }

            // ✅ normalize admit fields only if they are included in payload
            const admitRequestedProvided = updates.admit_requested !== undefined;

            if (admitRequestedProvided) {
                const wantsAdmit =
                    updates.admit_requested === true ||
                    String(updates.admit_requested).toLowerCase() === "true";

                updates.admit_requested = wantsAdmit;

                if (wantsAdmit) {
                    // if admitting, require reason (unless already exists and not being changed)
                    const reasonIncoming = updates.admit_reason !== undefined ? updates.admit_reason : existing.admit_reason;
                    if (!String(reasonIncoming || "").trim()) {
                        return res.status(400).json({
                            status: false,
                            message: "Admission reason is required when admit_requested is true",
                        });
                    }

                    // default status when requesting admission
                    if (!updates.admit_status) updates.admit_status = "requested";

                    // normalize reason string
                    if (updates.admit_reason !== undefined) {
                        updates.admit_reason = String(updates.admit_reason || "").trim();
                    }
                } else {
                    // if unflagging admission, clear related fields
                    updates.admit_reason = null;
                    updates.admit_status = "none";
                }
            }

            // If status is explicitly set to something, normalize it
            if (updates.admit_status !== undefined && updates.admit_status !== null) {
                updates.admit_status = String(updates.admit_status).trim();
            }

            const rawUpdated = await Note.update(id, updates);
            const populatedUpdated = await NoteUtils.populate(rawUpdated);

            if (global.io) global.io.emit('note_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Clinical note updated successfully",
                data: populatedUpdated,
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }

    static async deleteNote(req, res) {
        try {
            const { id } = req.params;
            const result = await Note.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Note not found",
                });
            }

            if (global.io) global.io.emit('note_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Clinical note deleted successfully",
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message,
            });
        }
    }
}

module.exports = NoteController;

const express = require('express');
const router = express.Router();
const AdmissionController = require('../controller/admission_controller');
const AdmissionVitalsController = require("../controller/admission_vitals_controller");

router.post('/', AdmissionController.createAdmission);
router.get('/', AdmissionController.getAllAdmissions);

router.get('/active', AdmissionController.getActiveAdmissions);
router.get('/archived', AdmissionController.getArchivedAdmissions);

router.get('/:id', AdmissionController.getAdmissionById);
router.get('/note/:noteId', AdmissionController.getAdmissionByNote);

router.put('/:id/discharge', AdmissionController.dischargePatient);

router.put("/:id/insurance", AdmissionController.updateInsurance); // ✅ FIXED

router.get("/:id/charges", AdmissionController.getAdmissionCharges); // ✅ NEW
router.post("/:id/charges", AdmissionController.addAdmissionCharge); // ✅ NEW

router.get("/:id/vitals", AdmissionVitalsController.list);
router.post("/:id/vitals", AdmissionVitalsController.create);

router.get("/:id/nursing-notes", AdmissionController.getAdmissionNursingNotes);
router.post("/:id/nursing-notes", AdmissionController.addAdmissionNursingNote);


router.put('/:id', AdmissionController.updateAdmission);
router.delete('/:id', AdmissionController.deleteAdmission);



module.exports = router;
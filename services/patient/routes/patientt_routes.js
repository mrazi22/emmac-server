const express = require('express');
const router = express.Router();
const { requirePermission, requireAdmin } = require('../../../middleware/auth');
const PatientController = require('../controller/patient_controller');

router.post('/', requirePermission('patients.registration.edit'), PatientController.createPatient);
router.get('/', PatientController.getAllPatients);
router.get('/no/:no', PatientController.getPatientByNo);
router.get('/:id', PatientController.getPatientById);
router.get("/:id/visits", PatientController.getPatientVisits);
router.put('/:id', requirePermission('patients.registration.edit'), PatientController.updatePatient);
router.delete('/:id', requireAdmin, PatientController.deletePatient);

module.exports = router;
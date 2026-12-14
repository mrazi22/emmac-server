const express = require('express');
const router = express.Router();
const AdmissionDayController = require('../controller/admission_day_controller');

router.post('/today', AdmissionDayController.getOrCreateToday);
router.get('/admissions/:admissionId', AdmissionDayController.getByAdmission);

module.exports = router;

const express = require('express');
const router = express.Router();
const AdmissionDayVitalsController = require('../controller/admission_day_vitals_controller');

router.post('/', AdmissionDayVitalsController.create);
router.get('/day/:admissionDayId', AdmissionDayVitalsController.getByDay);

module.exports = router;

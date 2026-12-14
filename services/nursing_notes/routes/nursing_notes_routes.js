const express = require('express');
const router = express.Router();
const NursingNotesController = require('../controller/nursing_notes_controller');

router.post('/', NursingNotesController.create);
router.get('/day/:admissionDayId', NursingNotesController.getByDay);

module.exports = router;

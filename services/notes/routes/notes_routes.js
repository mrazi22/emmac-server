const express = require('express');
const router = express.Router();
const NoteController = require('../controller/notes_controller');

router.post('/', NoteController.createNote);
router.get('/', NoteController.getAllNotes);
router.get('/:id', NoteController.getNoteById);
router.get('/triage/:triageId', NoteController.getNotesByTriage);
router.put('/:id', NoteController.updateNote);
router.delete('/:id', NoteController.deleteNote);

module.exports = router;
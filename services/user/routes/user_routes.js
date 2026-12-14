const express = require('express');
const router = express.Router();
const UserController = require('../controller/user_controller');
const { requireAdmin } = require('../../../middleware/auth');

// Public (see index.js allow-list): POST /login only.
router.post('/login', UserController.loginUser);

// Any signed-in user
router.get('/me', UserController.me);
router.get('/', UserController.getAllUsers);
router.get('/search', UserController.searchUsers);
router.get('/profile/:id', UserController.getUserProfile);   // self or admin
router.put('/:id', UserController.updateProfile);            // self (limited) or admin

// Admin only
router.post('/', requireAdmin, UserController.registerUser);
router.get('/profile/email/:email', requireAdmin, UserController.getUserByEmail);
router.delete('/:id', requireAdmin, UserController.deleteAccount);

module.exports = router;

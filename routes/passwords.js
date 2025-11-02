const express = require('express');
const router = express.Router();
const passwordController = require('../controllers/passwordController');
const auth = require('../middleware/auth');

// All routes require authentication
router.use(auth);

// @route   GET /api/passwords
// @desc    Get all passwords for user
// @access  Private
router.get('/', passwordController.getPasswords);

// @route   GET /api/passwords/:id
// @desc    Get single password
// @access  Private
router.get('/:id', passwordController.getPassword);

// @route   POST /api/passwords
// @desc    Create new password entry
// @access  Private
router.post('/', passwordController.createPassword);

// @route   PUT /api/passwords/:id
// @desc    Update password entry
// @access  Private
router.put('/:id', passwordController.updatePassword);

// @route   DELETE /api/passwords/:id
// @desc    Delete password entry
// @access  Private
router.delete('/:id', passwordController.deletePassword);

// @route   GET /api/passwords/search/:query
// @desc    Search passwords
// @access  Private
router.get('/search/:query', passwordController.searchPasswords);

module.exports = router;

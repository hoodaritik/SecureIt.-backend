const express = require('express');
const router = express.Router();
const {
  getNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
  getCategories,
  getTags,
  getConversation,
  exportNotes,
  shareNote,
  revokeShare,
  getSharedNote,
  getSharedNotes,
  updateShareSettings
} = require('../controllers/noteController');
const auth = require('../middleware/auth');

// Public route for accessing shared notes
router.get('/shared/:token', getSharedNote);

// All other routes require authentication
router.use(auth);

router.get('/', getNotes);
router.get('/shared', getSharedNotes);
router.get('/categories', getCategories);
router.get('/tags', getTags);
router.get('/export', exportNotes);
router.get('/conversation/:conversationId', getConversation);
router.get('/:id', getNote);
router.post('/', createNote);
router.put('/:id', updateNote);
router.delete('/:id', deleteNote);

// Sharing routes
router.post('/:id/share', shareNote);
router.put('/:id/share', updateShareSettings);
router.delete('/:id/share', revokeShare);

module.exports = router;


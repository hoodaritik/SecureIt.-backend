const Note = require('../models/Note');
const { generateNoteTitle, generateFallbackTitle } = require('../utils/aiService');

// @desc    Get all notes for a user
// @route   GET /api/notes
// @access  Private
const getNotes = async (req, res) => {
  try {
    const {
      category,
      tag,
      search,
      pinned,
      important,
      conversationId,
      limit = 50,
      skip = 0
    } = req.query;

    const query = { user: req.user.id };

    // Apply filters
    if (category) query.category = category;
    if (tag) query.tags = tag;
    if (pinned !== undefined) query.pinned = pinned === 'true';
    if (important !== undefined) query.important = important === 'true';
    if (conversationId) query.conversationId = conversationId;

    // Search in content
    if (search) {
      query.$or = [
        { content: { $regex: search, $options: 'i' } },
        { tags: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } }
      ];
    }

    const notes = await Note.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .lean();

    res.json({
      success: true,
      count: notes.length,
      notes
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get a single note
// @route   GET /api/notes/:id
// @access  Private
const getNote = async (req, res) => {
  try {
    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    res.json({
      success: true,
      note
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create a new note
// @route   POST /api/notes
// @access  Private
const createNote = async (req, res) => {
  try {
    const {
      title,
      content,
      type = 'note',
      codeLanguage,
      tags = [],
      category = 'general',
      pinned = false,
      important = false,
      parentNote,
      conversationId
    } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Note content is required' });
    }

    // Generate conversation ID if not provided
    const finalConversationId = conversationId || `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const noteData = {
      user: req.user.id,
      content: content.trim(),
      type,
      title: title ? title.trim() : undefined,
      tags: Array.isArray(tags) ? tags.filter(tag => tag && tag.trim()).map(tag => tag.trim().toLowerCase()) : [],
      category: category.trim().toLowerCase() || 'general',
      pinned,
      important,
      conversationId: finalConversationId
    };

    if (codeLanguage) {
      noteData.codeLanguage = codeLanguage;
    }

    if (parentNote) {
      noteData.parentNote = parentNote;
    }

    // Generate title using AI if not provided
    if (!noteData.title || !noteData.title.trim()) {
      try {
        const aiTitle = await generateNoteTitle(noteData.content);
        noteData.title = aiTitle || generateFallbackTitle();
      } catch (error) {
        console.error('Error generating title:', error);
        noteData.title = generateFallbackTitle();
      }
    }

    const note = new Note(noteData);
    note.generateSummary();
    await note.save();

    res.status(201).json({
      success: true,
      note
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update a note
// @route   PUT /api/notes/:id
// @access  Private
const updateNote = async (req, res) => {
  try {
    const {
      title,
      content,
      type,
      codeLanguage,
      tags,
      category,
      pinned,
      important
    } = req.body;

    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    // Update fields
    if (title !== undefined) {
      note.title = title ? title.trim() : '';
      
      // If title is cleared and content exists, generate new title
      if (!note.title && content !== undefined && content.trim()) {
        try {
          const aiTitle = await generateNoteTitle(content);
          note.title = aiTitle || generateFallbackTitle();
        } catch (error) {
          console.error('Error generating title:', error);
          note.title = generateFallbackTitle();
        }
      }
    }
    if (content !== undefined) note.content = content.trim();
    if (type !== undefined) note.type = type;
    if (codeLanguage !== undefined) note.codeLanguage = codeLanguage;
    if (tags !== undefined) {
      note.tags = Array.isArray(tags) 
        ? tags.filter(tag => tag && tag.trim()).map(tag => tag.trim().toLowerCase())
        : [];
    }
    if (category !== undefined) note.category = category.trim().toLowerCase();
    if (pinned !== undefined) note.pinned = pinned;
    if (important !== undefined) note.important = important;

    note.generateSummary();
    await note.save();

    res.json({
      success: true,
      note
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a note
// @route   DELETE /api/notes/:id
// @access  Private
const deleteNote = async (req, res) => {
  try {
    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    await note.deleteOne();

    res.json({
      success: true,
      message: 'Note deleted successfully'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all categories
// @route   GET /api/notes/categories
// @access  Private
const getCategories = async (req, res) => {
  try {
    const categories = await Note.distinct('category', {
      user: req.user.id
    });

    res.json({
      success: true,
      categories: categories.filter(cat => cat)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all tags
// @route   GET /api/notes/tags
// @access  Private
const getTags = async (req, res) => {
  try {
    const notes = await Note.find({ user: req.user.id }).select('tags');
    const allTags = notes.reduce((acc, note) => {
      if (note.tags && note.tags.length > 0) {
        note.tags.forEach(tag => {
          if (!acc.includes(tag)) {
            acc.push(tag);
          }
        });
      }
      return acc;
    }, []);

    res.json({
      success: true,
      tags: allTags.sort()
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get conversation/thread
// @route   GET /api/notes/conversation/:conversationId
// @access  Private
const getConversation = async (req, res) => {
  try {
    const notes = await Note.find({
      user: req.user.id,
      conversationId: req.params.conversationId
    })
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      success: true,
      count: notes.length,
      notes
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Export notes
// @route   GET /api/notes/export
// @access  Private
const exportNotes = async (req, res) => {
  try {
    const { format = 'txt', conversationId } = req.query;
    const query = { user: req.user.id };

    if (conversationId) {
      query.conversationId = conversationId;
    }

    const notes = await Note.find(query).sort({ createdAt: 1 }).lean();

    let content = '';
    
    if (format === 'md') {
      notes.forEach((note, index) => {
        content += `## Note ${index + 1} - ${new Date(note.createdAt).toLocaleString()}\n\n`;
        if (note.tags && note.tags.length > 0) {
          content += `**Tags:** ${note.tags.join(', ')}\n\n`;
        }
        if (note.codeLanguage) {
          content += `\`\`\`${note.codeLanguage}\n${note.content}\n\`\`\`\n\n`;
        } else {
          content += `${note.content}\n\n`;
        }
        content += '---\n\n';
      });
    } else {
      notes.forEach((note, index) => {
        content += `Note ${index + 1} - ${new Date(note.createdAt).toLocaleString()}\n`;
        if (note.tags && note.tags.length > 0) {
          content += `Tags: ${note.tags.join(', ')}\n`;
        }
        content += `${note.content}\n\n`;
        content += '----------------------------------------\n\n';
      });
    }

    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename=notes-${Date.now()}.${format}`);
    res.send(content);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Share a note (generate share link)
// @route   POST /api/notes/:id/share
// @access  Private
const shareNote = async (req, res) => {
  try {
    const { permissions = 'view', expiresInDays = null, sharedWithEmails = [] } = req.body;
    const noteId = req.params.id;

    const note = await Note.findOne({
      _id: noteId,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    // Generate unique share token
    const crypto = require('crypto');
    const shareToken = crypto.randomBytes(32).toString('hex');

    // Set expiry date if provided
    let shareExpiry = null;
    if (expiresInDays && expiresInDays > 0) {
      shareExpiry = new Date();
      shareExpiry.setDate(shareExpiry.getDate() + parseInt(expiresInDays));
    }

    // Update note with sharing info
    note.shareToken = shareToken;
    note.shareExpiry = shareExpiry;
    note.sharePermissions = permissions;
    note.isPubliclyShared = true;

    // Add specific users to sharedWith if emails provided
    if (sharedWithEmails && Array.isArray(sharedWithEmails) && sharedWithEmails.length > 0) {
      const User = require('../models/User');
      for (const email of sharedWithEmails) {
        const sharedUser = await User.findOne({ email: email.toLowerCase() });
        const existingShare = note.sharedWith.find(s => 
          s.email === email.toLowerCase() || (sharedUser && s.user?.toString() === sharedUser._id.toString())
        );
        
        if (!existingShare) {
          note.sharedWith.push({
            user: sharedUser ? sharedUser._id : null,
            email: email.toLowerCase(),
            permissions: permissions,
            sharedAt: new Date()
          });
        }
      }
    }

    await note.save();

    // Generate share URL
    const shareUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/shared-note/${shareToken}`;

    res.json({
      success: true,
      message: 'Note shared successfully',
      shareToken,
      shareUrl,
      expiresAt: shareExpiry,
      permissions
    });
  } catch (error) {
    console.error('Error sharing note:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Revoke sharing for a note
// @route   DELETE /api/notes/:id/share
// @access  Private
const revokeShare = async (req, res) => {
  try {
    const noteId = req.params.id;

    const note = await Note.findOne({
      _id: noteId,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    // Clear sharing fields
    note.shareToken = null;
    note.shareExpiry = null;
    note.isPubliclyShared = false;
    note.sharedWith = [];

    await note.save();

    res.json({
      success: true,
      message: 'Note sharing revoked successfully'
    });
  } catch (error) {
    console.error('Error revoking share:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get a shared note by token (public access)
// @route   GET /api/notes/shared/:token
// @access  Public
const getSharedNote = async (req, res) => {
  try {
    const { token } = req.params;

    const note = await Note.findOne({ shareToken: token });

    if (!note) {
      return res.status(404).json({ message: 'Shared note not found' });
    }

    // Check if share has expired
    if (note.shareExpiry && new Date() > note.shareExpiry) {
      return res.status(410).json({ message: 'This shared note has expired' });
    }

    // Check if share is still active
    if (!note.isPubliclyShared) {
      return res.status(403).json({ message: 'This note is no longer shared' });
    }

    // Return note with limited info
    res.json({
      success: true,
      note: {
        _id: note._id,
        title: note.title,
        content: note.content,
        type: note.type,
        codeLanguage: note.codeLanguage,
        tags: note.tags,
        category: note.category,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
        sharePermissions: note.sharePermissions,
        shareExpiry: note.shareExpiry
      }
    });
  } catch (error) {
    console.error('Error getting shared note:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get notes shared with current user
// @route   GET /api/notes/shared
// @access  Private
const getSharedNotes = async (req, res) => {
  try {
    // Get notes where current user is in sharedWith array
    const notes = await Note.find({
      'sharedWith.user': req.user.id,
      isPubliclyShared: true
    })
      .populate('user', 'username email')
      .sort({ 'sharedWith.sharedAt': -1 })
      .lean();

    // Also get notes shared via email
    const user = await require('../models/User').findById(req.user.id);
    const notesByEmail = await Note.find({
      'sharedWith.email': user.email.toLowerCase(),
      isPubliclyShared: true
    })
      .populate('user', 'username email')
      .sort({ 'sharedWith.sharedAt': -1 })
      .lean();

    // Combine and deduplicate
    const allSharedNotes = [...notes];
    notesByEmail.forEach(note => {
      if (!allSharedNotes.find(n => n._id.toString() === note._id.toString())) {
        allSharedNotes.push(note);
      }
    });

    res.json({
      success: true,
      count: allSharedNotes.length,
      notes: allSharedNotes
    });
  } catch (error) {
    console.error('Error getting shared notes:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update share settings
// @route   PUT /api/notes/:id/share
// @access  Private
const updateShareSettings = async (req, res) => {
  try {
    const { permissions, expiresInDays, sharedWithEmails } = req.body;
    const noteId = req.params.id;

    const note = await Note.findOne({
      _id: noteId,
      user: req.user.id
    });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    if (!note.isPubliclyShared || !note.shareToken) {
      return res.status(400).json({ message: 'Note is not currently shared' });
    }

    // Update permissions if provided
    if (permissions && ['view', 'edit'].includes(permissions)) {
      note.sharePermissions = permissions;
      // Update permissions for all sharedWith entries
      note.sharedWith.forEach(share => {
        share.permissions = permissions;
      });
    }

    // Update expiry if provided
    if (expiresInDays !== undefined) {
      if (expiresInDays === null || expiresInDays === 0) {
        note.shareExpiry = null;
      } else if (expiresInDays > 0) {
        const shareExpiry = new Date();
        shareExpiry.setDate(shareExpiry.getDate() + parseInt(expiresInDays));
        note.shareExpiry = shareExpiry;
      }
    }

    // Update sharedWith if emails provided
    if (sharedWithEmails && Array.isArray(sharedWithEmails)) {
      const User = require('../models/User');
      note.sharedWith = [];
      
      for (const email of sharedWithEmails) {
        const sharedUser = await User.findOne({ email: email.toLowerCase() });
        note.sharedWith.push({
          user: sharedUser ? sharedUser._id : null,
          email: email.toLowerCase(),
          permissions: permissions || note.sharePermissions,
          sharedAt: new Date()
        });
      }
    }

    await note.save();

    const shareUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/shared-note/${note.shareToken}`;

    res.json({
      success: true,
      message: 'Share settings updated successfully',
      shareToken: note.shareToken,
      shareUrl,
      expiresAt: note.shareExpiry,
      permissions: note.sharePermissions
    });
  } catch (error) {
    console.error('Error updating share settings:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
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
};


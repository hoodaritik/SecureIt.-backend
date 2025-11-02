const Password = require('../models/Password');

// @desc    Get all passwords for user
// @route   GET /api/passwords
// @access  Private
const getPasswords = async (req, res) => {
  try {
    const passwords = await Password.find({ user: req.user.id })
      .sort({ lastModified: -1 });

    res.json({ passwords });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get single password
// @route   GET /api/passwords/:id
// @access  Private
const getPassword = async (req, res) => {
  try {
    const password = await Password.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!password) {
      return res.status(404).json({ message: 'Password not found' });
    }

    res.json({ password });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create new password entry
// @route   POST /api/passwords
// @access  Private
const createPassword = async (req, res) => {
  try {
    const { title, username, password, url, notes, category, tags, isFavorite } = req.body;

    // Validation
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Title is required' });
    }

    if (!password || !password.trim()) {
      return res.status(400).json({ message: 'Password is required' });
    }

    const passwordEntry = await Password.create({
      user: req.user.id,
      title: title.trim(),
      username: username?.trim() || '',
      password: password.trim(),
      url: url?.trim() || '',
      notes: notes?.trim() || '',
      category: category?.trim() || '',
      tags: Array.isArray(tags) ? tags.filter(tag => tag && tag.trim()).map(tag => tag.trim()) : [],
      isFavorite: isFavorite === true || isFavorite === 'true'
    });

    res.status(201).json({
      message: 'Password created successfully',
      password: passwordEntry
    });
  } catch (error) {
    console.error('Error creating password:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update password entry
// @route   PUT /api/passwords/:id
// @access  Private
const updatePassword = async (req, res) => {
  try {
    const { title, username, password, url, notes, category, tags, isFavorite } = req.body;

    let passwordEntry = await Password.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!passwordEntry) {
      return res.status(404).json({ message: 'Password not found' });
    }

    // Update fields with validation
    if (title !== undefined) {
      if (!title || !title.trim()) {
        return res.status(400).json({ message: 'Title cannot be empty' });
      }
      passwordEntry.title = title.trim();
    }

    if (username !== undefined) {
      passwordEntry.username = username?.trim() || '';
    }

    if (password !== undefined) {
      if (!password || !password.trim()) {
        return res.status(400).json({ message: 'Password cannot be empty' });
      }
      passwordEntry.password = password.trim();
    }

    if (url !== undefined) {
      passwordEntry.url = url?.trim() || '';
    }

    if (notes !== undefined) {
      passwordEntry.notes = notes?.trim() || '';
    }

    if (category !== undefined) {
      passwordEntry.category = category?.trim() || '';
    }

    if (tags !== undefined) {
      passwordEntry.tags = Array.isArray(tags) 
        ? tags.filter(tag => tag && tag.trim()).map(tag => tag.trim())
        : [];
    }

    if (isFavorite !== undefined) {
      passwordEntry.isFavorite = isFavorite === true || isFavorite === 'true';
    }

    passwordEntry.lastModified = new Date();

    await passwordEntry.save();

    res.json({
      message: 'Password updated successfully',
      password: passwordEntry
    });
  } catch (error) {
    console.error('Error updating password:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete password entry
// @route   DELETE /api/passwords/:id
// @access  Private
const deletePassword = async (req, res) => {
  try {
    const password = await Password.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id
    });

    if (!password) {
      return res.status(404).json({ message: 'Password not found' });
    }

    res.json({ message: 'Password deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Search passwords
// @route   GET /api/passwords/search/:query
// @access  Private
const searchPasswords = async (req, res) => {
  try {
    const { query } = req.params;
    const searchRegex = new RegExp(query, 'i');

    const passwords = await Password.find({
      user: req.user.id,
      $or: [
        { title: searchRegex },
        { username: searchRegex },
        { url: searchRegex },
        { notes: searchRegex },
        { category: searchRegex },
        { tags: searchRegex }
      ]
    }).sort({ lastModified: -1 });

    res.json({ passwords });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  getPasswords,
  getPassword,
  createPassword,
  updatePassword,
  deletePassword,
  searchPasswords
};

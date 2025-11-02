const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  title: {
    type: String,
    trim: true,
    default: ''
  },
  content: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['note', 'code', 'query', 'response'],
    default: 'note'
  },
  codeLanguage: {
    type: String,
    default: null
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  category: {
    type: String,
    default: 'general',
    trim: true,
    lowercase: true
  },
  pinned: {
    type: Boolean,
    default: false
  },
  important: {
    type: Boolean,
    default: false
  },
  summary: {
    type: String,
    trim: true
  },
  metadata: {
    originalLength: Number,
    wordCount: Number
  },
  parentNote: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Note',
    default: null
  },
  conversationId: {
    type: String,
    default: null,
    index: true
  },
  // Sharing fields
  shareToken: {
    type: String,
    default: null,
    unique: true,
    sparse: true,
    index: true
  },
  shareExpiry: {
    type: Date,
    default: null
  },
  sharePermissions: {
    type: String,
    enum: ['view', 'edit'],
    default: 'view'
  },
  isPubliclyShared: {
    type: Boolean,
    default: false
  },
  sharedWith: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    email: {
      type: String,
      trim: true,
      lowercase: true
    },
    permissions: {
      type: String,
      enum: ['view', 'edit'],
      default: 'view'
    },
    sharedAt: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

// Indexes for efficient queries
noteSchema.index({ user: 1, createdAt: -1 });
noteSchema.index({ user: 1, tags: 1 });
noteSchema.index({ user: 1, category: 1 });
noteSchema.index({ user: 1, pinned: -1 });
noteSchema.index({ user: 1, conversationId: 1 });
noteSchema.index({ shareToken: 1 });
noteSchema.index({ 'sharedWith.user': 1 });

// Pre-save hook to calculate metadata
noteSchema.pre('save', function(next) {
  if (this.isModified('content')) {
    this.metadata = {
      originalLength: this.content.length,
      wordCount: this.content.split(/\s+/).filter(word => word.length > 0).length
    };
  }
  next();
});

// Method to generate summary (can be enhanced with AI later)
noteSchema.methods.generateSummary = function() {
  const words = this.content.split(/\s+/);
  if (words.length > 20) {
    this.summary = words.slice(0, 20).join(' ') + '...';
  } else {
    this.summary = this.content;
  }
};

module.exports = mongoose.model('Note', noteSchema);


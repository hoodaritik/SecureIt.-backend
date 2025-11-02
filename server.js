const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/database');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5003;

// Connect to database
connectDB();

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Routes

app.get('/', (req, res) => {
  res.json({ message: 'SecureIt Backend API is running!' });
});

// Auth routes (to be implemented)
app.use('/api/auth', require('./routes/auth'));

// Password routes (to be implemented)
app.use('/api/passwords', require('./routes/passwords'));

// Notes routes
app.use('/api/notes', require('./routes/notes'));

app.all('/api/*', (req, res) => {
  res.status(404).json({ message: 'API endpoint not exist' });
});
// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Something went wrong!' });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

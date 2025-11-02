# SecureIt. Backend

Backend API for SecureIt. Password Manager built with Node.js and Express.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the backend directory with the following variables:
```env
PORT=5003
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/secureIt
JWT_SECRET=your-super-secret-jwt-key-here-change-in-production
JWT_EXPIRE=7d
ENCRYPTION_KEY=your-32-character-encryption-key-here
FRONTEND_URL=http://localhost:3000
APP_NAME=SecureIt

# Email Configuration (Optional - for 2FA email OTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

3. Start the development server:
```bash
npm run dev
```

4. The server will run on `http://localhost:5003`

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user (requires auth)
- `PUT /api/auth/update-profile` - Update user profile (requires auth)

### Passwords
- `GET /api/passwords` - Get all passwords (requires auth)
- `GET /api/passwords/:id` - Get single password (requires auth)
- `POST /api/passwords` - Create new password (requires auth)
- `PUT /api/passwords/:id` - Update password (requires auth)
- `DELETE /api/passwords/:id` - Delete password (requires auth)
- `GET /api/passwords/search/:query` - Search passwords (requires auth)

## Tech Stack
- Node.js
- Express.js
- MongoDB with Mongoose
- JWT for authentication
- bcrypt for password hashing
- CORS for cross-origin requests
- Helmet for security headers

import 'dotenv/config';

export default {
  port: Number(process.env.PORT) || 3000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/canopia',
  jwtSecret: process.env.JWT_SECRET,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  smtpUrl: process.env.SMTP_URL,
  emailMittente: process.env.EMAIL_MITTENTE || 'Canopia <no-reply@canopia.example>',
  corsOrigin: process.env.CORS_ORIGIN || '*',
};

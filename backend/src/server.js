import { env } from './config/env.js';
import connectDB from './config/db.js';
import app from './app.js';
import { isEmailConfigured } from './services/emailProvider.js';

await connectDB();

app.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`CORS enabled for: ${env.FRONTEND_URL || 'http://localhost:5173'}`);
  if (!isEmailConfigured) {
    console.warn('Email is off: set BREVO_API_KEY, EMAIL_FROM and FRONTEND_URL to turn it on.');
  }
});

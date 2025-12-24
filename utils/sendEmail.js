const nodemailer = require('nodemailer');

// Create transporter
const createTransporter = () => {
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Send email
const sendEmail = async (options) => {
  try {
    const transporter = createTransporter();

    const mailOptions = {
      from: `"Hotel Management SaaS" <${process.env.EMAIL_USER}>`,
      to: options.email,
      subject: options.subject,
      html: options.html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ Email sent: ${info.messageId}`);
    return info;
  } catch (error) {
    console.error('❌ Email sending failed:', error);
    throw new Error(`Email could not be sent: ${error.message}`);
  }
};

// Send verification email
const sendVerificationEmail = async (user, otp) => {
  const subject = 'Email Verification - Hotel Management SaaS';
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #007bff; color: white; padding: 20px; text-align: center; }
        .content { background: #f4f4f4; padding: 20px; margin: 20px 0; }
        .otp { font-size: 32px; font-weight: bold; text-align: center; letter-spacing: 5px; color: #007bff; margin: 20px 0; }
        .footer { text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Hotel Management SaaS</h1>
        </div>
        <div class="content">
          <h2>Email Verification</h2>
          <p>Hello <strong>${user.name}</strong>,</p>
          <p>Thank you for registering with Hotel Management SaaS. Please use the following OTP to verify your email address:</p>
          <div class="otp">${otp}</div>
          <p>This OTP will expire in <strong>10 minutes</strong>.</p>
          <p>If you didn't create an account, please ignore this email.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} Hotel Management SaaS. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  await sendEmail({
    email: user.email,
    subject,
    html,
  });
};

// Send password reset email
const sendPasswordResetEmail = async (user, otp) => {
  const subject = 'Password Reset Request - Hotel Management SaaS';
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #dc3545; color: white; padding: 20px; text-align: center; }
        .content { background: #f4f4f4; padding: 20px; margin: 20px 0; }
        .otp { font-size: 32px; font-weight: bold; text-align: center; letter-spacing: 5px; color: #dc3545; margin: 20px 0; }
        .footer { text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Hotel Management SaaS</h1>
        </div>
        <div class="content">
          <h2>Password Reset</h2>
          <p>Hello <strong>${user.name}</strong>,</p>
          <p>You have requested to reset your password. Please use the following OTP to reset your password:</p>
          <div class="otp">${otp}</div>
          <p>This OTP will expire in <strong>10 minutes</strong>.</p>
          <p>If you didn't request this, please ignore this email and your password will remain unchanged.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} Hotel Management SaaS. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  await sendEmail({
    email: user.email,
    subject,
    html,
  });
};

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
};
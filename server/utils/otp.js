import nodemailer from 'nodemailer';

export const sendOTPEmail = async (email, otp) => {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const resendKey = process.env.RESEND_API_KEY;

  // 1. Try sending via Resend API if API Key is configured
  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${resendKey}`
        },
        body: JSON.stringify({
          from: 'Chatly <onboarding@resend.dev>',
          to: [email],
          subject: 'Chatly OTP Verification Code',
          html: `
            <div style="font-family: Arial, sans-serif; padding: 30px 20px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px; margin: 0 auto; background-color: #ffffff;">
              <h2 style="color: #10b981; text-align: center; font-size: 22px; margin-top: 0;">Welcome to Chatly!</h2>
              <p style="color: #475569; font-size: 14px; line-height: 1.5; text-align: center;">
                You requested a one-time verification code to verify your identity. Use the code below to complete your registration:
              </p>
              <div style="background-color: #f1f5f9; padding: 15px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0f172a; margin: 25px 0; border-radius: 8px; border: 1px solid #e2e8f0;">
                ${otp}
              </div>
              <p style="color: #64748b; font-size: 13px; line-height: 1.5; text-align: center;">
                This code is valid for 10 minutes. Please do not share this code with anyone.
              </p>
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
              <p style="font-size: 11px; color: #94a3b8; text-align: center; line-height: 1.6;">
                This email was sent to verify your Chatly account registration.<br>
                If you did not request this code, you can safely ignore this email.<br>
                © 2026 Chatly App. All rights reserved.
              </p>
            </div>
          `
        })
      });

      if (response.ok) {
        console.log(`OTP email sent successfully via Resend to ${email}`);
        return true;
      } else {
        const errText = await response.text();
        console.error(`Resend API failed: ${errText}`);
      }
    } catch (err) {
      console.error('Error sending via Resend API:', err);
    }
  }

  // 2. Fallback to Nodemailer/SMTP
  if (!host || !user || !pass) {
    console.log('\n------------------------------------------');
    console.log(`[DEV MODE] OTP for ${email}: ${otp}`);
    console.log('------------------------------------------\n');
    return true;
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass,
      },
    });

    const mailOptions = {
      from: `"Chatly" <${user}>`,
      to: email,
      subject: 'Chatly OTP Verification Code',
      text: `Your OTP code is ${otp}. It will expire in 10 minutes.`,
      headers: {
        'Importance': 'high',
        'X-Priority': '1',
      },
      html: `
        <div style="font-family: Arial, sans-serif; padding: 30px 20px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px; margin: 0 auto; background-color: #ffffff;">
          <h2 style="color: #10b981; text-align: center; font-size: 22px; margin-top: 0;">Welcome to Chatly!</h2>
          <p style="color: #475569; font-size: 14px; line-height: 1.5; text-align: center;">
            You requested a one-time verification code to verify your identity. Use the code below to complete your registration:
          </p>
          <div style="background-color: #f1f5f9; padding: 15px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0f172a; margin: 25px 0; border-radius: 8px; border: 1px solid #e2e8f0;">
            ${otp}
          </div>
          <p style="color: #64748b; font-size: 13px; line-height: 1.5; text-align: center;">
            This code is valid for 10 minutes. Please do not share this code with anyone.
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; line-height: 1.6;">
            This email was sent to verify your Chatly account registration.<br>
            If you did not request this code, you can safely ignore this email.<br>
            © 2026 Chatly App. All rights reserved.
          </p>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`OTP email sent successfully to ${email}`);
    return true;
  } catch (error) {
    console.error(`Error sending email to ${email}:`, error);
    // Fallback to console so the application remains testable
    console.log('\n------------------------------------------');
    console.log(`[FALLBACK DEV MODE] OTP for ${email}: ${otp}`);
    console.log('------------------------------------------\n');
    return false;
  }
};

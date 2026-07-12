import nodemailer from 'nodemailer';

// Premium high-fidelity HTML email template
const getOTPHtmlTemplate = (otp) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your Account</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0B0D14; font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0B0D14; padding: 40px 10px;">
    <tr>
      <td align="center">
        <!-- Wrapper Card -->
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 500px; background-color: #161722; border: 1px solid #252636; border-radius: 24px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.35);">
          
          <!-- Header Banner (Subtle Gradient Background) -->
          <tr>
            <td align="center" style="background: linear-gradient(135deg, #4f46e5 0%, #312e81 100%); padding: 35px 20px;">
              <!-- Glowing Logo Icon -->
              <table border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 12px;">
                <tr>
                  <td align="center" style="background-color: rgba(255, 255, 255, 0.15); border-radius: 16px; padding: 12px;">
                    <img src="https://chatly-mocha.vercel.app/assets/logo-Z7K_6JxG.svg" alt="Chatly" width="36" height="36" style="display: block; border: 0;" />
                  </td>
                </tr>
              </table>
              <h1 style="color: #ffffff; font-size: 24px; font-weight: 800; margin: 0; letter-spacing: -0.5px; text-transform: uppercase;">Verify Your Account</h1>
              <p style="color: #c7d2fe; font-size: 13px; margin: 6px 0 0 0; font-weight: 500;">Secure login request for Chatly workspace</p>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin: 0 0 25px 0; text-align: center;">
                Hello there! Welcome to the premium messaging experience. To complete your verification and securely activate your Chatly account, please enter this one-time verification code:
              </p>

              <!-- Premium OTP Display Box -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 25px 0;">
                <tr>
                  <td align="center">
                    <table border="0" cellpadding="0" cellspacing="0" style="background: rgba(99, 102, 241, 0.05); border: 2px dashed #4f46e5; border-radius: 20px; padding: 20px 40px; box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.25);">
                      <tr>
                        <td align="center" style="font-size: 40px; font-weight: 800; letter-spacing: 8px; color: #818cf8; font-family: 'Courier New', Courier, monospace; line-height: 1;">
                          ${otp}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Safety Warning Callout -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #1e1f2c; border-left: 4px solid #ef4444; border-radius: 8px; margin: 25px 0 30px 0;">
                <tr>
                  <td style="padding: 15px 18px;">
                    <h4 style="color: #fca5a5; font-size: 12px; font-weight: 700; margin: 0 0 4px 0; text-transform: uppercase; letter-spacing: 0.5px;">Security Advisory</h4>
                    <p style="color: #94a3b8; font-size: 11px; line-height: 1.5; margin: 0;">
                      This code is valid for exactly <strong>10 minutes</strong>. Do not forward or share this verification code with anyone, including Chatly support.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Direct Link Button -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center">
                    <a href="https://chatly-mocha.vercel.app" target="_blank" style="background: linear-gradient(90deg, #4f46e5 0%, #6366f1 100%); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 14px 28px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3); transition: all 0.2s ease;">
                      Go to Workspace
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #0f1017; border-top: 1px solid #252636; padding: 30px 20px; text-align: center;">
              <p style="color: #64748b; font-size: 11px; line-height: 1.6; margin: 0 0 15px 0;">
                This email was sent dynamically to verify your identity on Chatly.<br>
                If you did not request this verification code, you can safely disregard this email.
              </p>
              <table border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                <tr>
                  <td style="padding: 0 10px;">
                    <a href="#" style="color: #818cf8; text-decoration: none; font-size: 11px; font-weight: 600;">Privacy Policy</a>
                  </td>
                  <td style="color: #475569; font-size: 11px;">•</td>
                  <td style="padding: 0 10px;">
                    <a href="#" style="color: #818cf8; text-decoration: none; font-size: 11px; font-weight: 600;">Support Desk</a>
                  </td>
                </tr>
              </table>
              <p style="color: #475569; font-size: 10px; margin: 15px 0 0 0;">
                © 2026 Chatly App. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

export const sendOTPEmail = async (email, otp) => {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const resendKey = process.env.RESEND_API_KEY;

  const htmlContent = getOTPHtmlTemplate(otp);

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
          html: htmlContent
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
      html: htmlContent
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

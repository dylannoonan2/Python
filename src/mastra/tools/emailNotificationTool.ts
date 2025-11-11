import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { sendEmail } from "../../utils/replitmail";

export const emailNotificationTool = createTool({
  id: "email-notification-tool",
  description:
    "Sends email notifications about class booking status, including confirmation details, remaining credits, and any errors.",

  inputSchema: z.object({
    recipientEmail: z.string().email().describe("Email address to send notification to"),
    bookingSuccess: z.boolean().describe("Whether the booking was successful"),
    classDate: z.string().optional().describe("Date of booked class"),
    className: z.string().optional().describe("Name of booked class"),
    classTime: z.string().optional().describe("Time of booked class"),
    creditsRemaining: z.string().optional().describe("Remaining class credits"),
    errorMessage: z.string().optional().describe("Error message if booking failed"),
    details: z.string().describe("Detailed booking information"),
  }),

  outputSchema: z.object({
    emailSent: z.boolean().describe("Whether email was sent successfully"),
    messageId: z.string().optional().describe("Email message ID"),
    errorMessage: z.string().optional().describe("Error message if email failed"),
  }),

  execute: async ({ context, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("📧 [emailNotificationTool] Starting email notification", {
      recipientEmail: context.recipientEmail,
      bookingSuccess: context.bookingSuccess,
    });

    try {
      let subject: string;
      let htmlContent: string;
      let textContent: string;

      if (context.bookingSuccess) {
        subject = `✅ Class Booked: ${context.className} - ${context.classDate}`;

        htmlContent = `
          <h2>🎉 Class Booking Confirmed!</h2>
          <p>Great news! Your Pilates class has been successfully booked.</p>
          
          <h3>📅 Booking Details:</h3>
          <ul>
            <li><strong>Class:</strong> ${context.className}</li>
            <li><strong>Date:</strong> ${context.classDate}</li>
            <li><strong>Time:</strong> ${context.classTime}</li>
          </ul>
          
          <h3>💳 Account Status:</h3>
          <p><strong>Credits Remaining:</strong> ${context.creditsRemaining || "Unknown"}</p>
          
          <p style="color: #666; font-size: 0.9em; margin-top: 20px;">
            ${context.details}
          </p>
          
          <p style="margin-top: 20px;">
            See you on the mat! 🧘‍♀️
          </p>
        `;

        textContent = `
🎉 CLASS BOOKING CONFIRMED!

Great news! Your Pilates class has been successfully booked.

📅 BOOKING DETAILS:
- Class: ${context.className}
- Date: ${context.classDate}
- Time: ${context.classTime}

💳 ACCOUNT STATUS:
- Credits Remaining: ${context.creditsRemaining || "Unknown"}

${context.details}

See you on the mat! 🧘‍♀️
        `;
      } else {
        subject = `⚠️ Class Booking Failed - Action Required`;

        htmlContent = `
          <h2>⚠️ Class Booking Issue</h2>
          <p>Unfortunately, we encountered a problem while trying to book your Pilates class.</p>
          
          <h3>❌ Error Details:</h3>
          <p style="background-color: #fff3cd; padding: 10px; border-left: 4px solid #ffc107;">
            ${context.errorMessage || "Unknown error occurred"}
          </p>
          
          <h3>📝 Additional Information:</h3>
          <p>${context.details}</p>
          
          <h3>🔧 Next Steps:</h3>
          <ul>
            <li>Check that your Mindbody account is active and has available credits</li>
            <li>Verify that classes are available for booking</li>
            <li>Try booking manually on the Mindbody app</li>
            <li>Contact North Studio if the issue persists</li>
          </ul>
          
          <p style="margin-top: 20px;">
            The automation will try again at the next scheduled time.
          </p>
        `;

        textContent = `
⚠️ CLASS BOOKING ISSUE

Unfortunately, we encountered a problem while trying to book your Pilates class.

❌ ERROR DETAILS:
${context.errorMessage || "Unknown error occurred"}

📝 ADDITIONAL INFORMATION:
${context.details}

🔧 NEXT STEPS:
- Check that your Mindbody account is active and has available credits
- Verify that classes are available for booking
- Try booking manually on the Mindbody app
- Contact North Studio if the issue persists

The automation will try again at the next scheduled time.
        `;
      }

      logger?.info("📤 [emailNotificationTool] Sending email via Replit Mail");

      const result = await sendEmail({
        to: context.recipientEmail,
        subject,
        html: htmlContent,
        text: textContent,
      });

      logger?.info("✅ [emailNotificationTool] Email sent successfully", {
        messageId: result.messageId,
        accepted: result.accepted,
      });

      return {
        emailSent: true,
        messageId: result.messageId,
      };
    } catch (error: any) {
      logger?.error("❌ [emailNotificationTool] Failed to send email", {
        error: error.message,
      });

      return {
        emailSent: false,
        errorMessage: error.message,
      };
    }
  },
});

import { createStep, createWorkflow } from "../inngest";
import { z } from "zod";
import { bookingAgent } from "../agents/bookingAgent";

const executeBooking = createStep({
  id: "execute-booking",
  description:
    "Executes the Pilates class booking using the booking agent with Mindbody credentials and sends notification",

  inputSchema: z.object({}),

  outputSchema: z.object({
    bookingComplete: z.boolean(),
    agentResponse: z.string(),
    summary: z.string(),
  }),

  execute: async ({ mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🚀 [bookingWorkflow] Starting Pilates class booking automation");

    const email = process.env.MINDBODY_EMAIL;
    const password = process.env.MINDBODY_PASSWORD;
    const notificationEmail = process.env.NOTIFICATION_EMAIL;

    if (!email || !password) {
      logger?.error("❌ [bookingWorkflow] Missing Mindbody credentials");
      throw new Error("MINDBODY_EMAIL and MINDBODY_PASSWORD environment variables must be set");
    }

    if (!notificationEmail) {
      logger?.error("❌ [bookingWorkflow] Missing notification email");
      throw new Error("NOTIFICATION_EMAIL environment variable must be set");
    }

    const today = new Date();
    const dayOfWeek = today.getDay();

    logger?.info("📅 [bookingWorkflow] Executing booking", {
      dayOfWeek,
      dayName: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dayOfWeek],
    });

    const prompt = `
      Please book a Reformer Pilates class for exactly one week from today.
      
      Today's information:
      - Day of week: ${dayOfWeek} (0=Sunday, 1=Monday, 3=Wednesday, 5=Friday)
      - Target class: Reformer Pilates at 9:30 AM
      
      Credentials:
      - Email: ${email}
      - Password: ${password}
      
      After attempting the booking (successful or not), send an email notification to: ${notificationEmail}
      
      The email should include:
      - Booking confirmation details (if successful)
      - Remaining class credits
      - Any errors or issues encountered
      
      Use the mindbody-booking-tool first, then the email-notification-tool.
    `;

    logger?.info("🤖 [bookingWorkflow] Calling booking agent");

    try {
      const response = await bookingAgent.generateLegacy([
        { role: "user", content: prompt },
      ]);

      logger?.info("✅ [bookingWorkflow] Agent execution complete", {
        responseLength: response.text.length,
      });

      // Check if the response indicates success by looking for key phrases
      const responseText = response.text.toLowerCase();
      const isSuccess = responseText.includes('successfully booked') || 
                        responseText.includes('booking confirmed') ||
                        responseText.includes('class booked');

      if (!isSuccess) {
        logger?.warn("⚠️ [bookingWorkflow] Agent response suggests booking may have failed", {
          response: response.text,
        });
      }

      return {
        bookingComplete: isSuccess,
        agentResponse: response.text,
        summary: isSuccess 
          ? `Booking automation completed successfully. Agent response: ${response.text.substring(0, 200)}...`
          : `Booking automation completed with warnings. Agent response: ${response.text.substring(0, 200)}...`,
      };
    } catch (error: any) {
      logger?.error("❌ [bookingWorkflow] Agent execution failed", {
        error: error.message,
        stack: error.stack,
      });

      return {
        bookingComplete: false,
        agentResponse: `Error: ${error.message}`,
        summary: `Booking automation failed: ${error.message}`,
      };
    }
  },
});

export const bookingWorkflow = createWorkflow({
  id: "pilates-booking-workflow",

  inputSchema: z.object({}) as any,

  outputSchema: z.object({
    bookingComplete: z.boolean(),
    agentResponse: z.string(),
    summary: z.string(),
  }),
})
  .then(executeBooking as any)
  .commit();

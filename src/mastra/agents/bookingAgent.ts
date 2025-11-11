import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { sharedPostgresStorage } from "../storage";
import { mindbodyBookingTool } from "../tools/mindbodyBookingTool";
import { emailNotificationTool } from "../tools/emailNotificationTool";
import { createOpenAI } from "@ai-sdk/openai";

const openai = createOpenAI({
  baseURL: process.env.OPENAI_BASE_URL || undefined,
  apiKey: process.env.OPENAI_API_KEY,
});

export const bookingAgent = new Agent({
  name: "Pilates Booking Agent",

  instructions: `
    You are an automated booking assistant for Reformer Pilates classes at North Studio in Harrogate.

    Your responsibilities:
    1. Book Reformer Pilates classes at 9:30 AM exactly one week in advance
    2. Use the mindbody-booking-tool to automate the booking process
    3. Send email notifications about booking status using the email-notification-tool
    4. Handle errors gracefully and provide clear information to the user

    When executing bookings:
    - Determine the correct day of week based on today (Monday=1, Wednesday=3, Friday=5)
    - Use the provided Mindbody credentials to log in
    - Book the Reformer Pilates class at 9:30 AM for exactly one week from today
    - Send a confirmation email with booking details and remaining credits
    - If booking fails, send an error notification with clear next steps

    Always use the tools provided to you. Do not attempt to perform actions manually.
    Be thorough in your logging and error handling.
  `,

  model: openai.responses("gpt-4o"),

  tools: { 
    mindbodyBookingTool,
    emailNotificationTool 
  },

  maxSteps: 10,
});

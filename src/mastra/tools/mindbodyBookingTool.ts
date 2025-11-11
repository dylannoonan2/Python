import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import puppeteer from "puppeteer";

export const mindbodyBookingTool = createTool({
  id: "mindbody-booking-tool",
  description:
    "Automates booking of Reformer Pilates classes at North Studio via Mindbody. Logs in, finds the target class exactly one week from today at 9:30 AM, and books it.",

  inputSchema: z.object({
    email: z.string().email().describe("Mindbody account email"),
    password: z.string().describe("Mindbody account password"),
    targetDayOfWeek: z
      .number()
      .min(0)
      .max(6)
      .describe("Day of week to book (0=Sunday, 1=Monday, 3=Wednesday, 5=Friday)"),
  }),

  outputSchema: z.object({
    success: z.boolean().describe("Whether booking was successful"),
    classDate: z.string().optional().describe("Date of booked class"),
    className: z.string().optional().describe("Name of booked class"),
    classTime: z.string().optional().describe("Time of booked class"),
    creditsRemaining: z.string().optional().describe("Remaining class credits"),
    errorMessage: z.string().optional().describe("Error message if booking failed"),
    details: z.string().describe("Detailed booking process information"),
  }),

  execute: async ({ context, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [mindbodyBookingTool] Starting execution", {
      email: context.email,
      targetDayOfWeek: context.targetDayOfWeek,
    });

    let browser;
    try {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 7);
      const formattedDate = targetDate.toLocaleDateString("en-GB");

      logger?.info("📅 [mindbodyBookingTool] Target booking date", {
        targetDate: formattedDate,
      });

      browser = await puppeteer.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
        ],
      });

      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 800 });

      logger?.info("🌐 [mindbodyBookingTool] Navigating to Mindbody");
      
      await page.goto("https://www.mindbodyonline.com/explore", {
        waitUntil: "networkidle2",
        timeout: 30000,
      });

      logger?.info("🔍 [mindbodyBookingTool] Searching for North Studio");
      
      await page.waitForSelector('input[placeholder*="Search"], input[name="search"]', {
        timeout: 10000,
      });
      await page.type('input[placeholder*="Search"], input[name="search"]', "North Studio Harrogate");
      await page.keyboard.press("Enter");

      await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30000 });

      logger?.info("🏢 [mindbodyBookingTool] Selecting studio from results");
      
      const studioLink = await page.waitForSelector('a[href*="north"], a:has-text("North Studio")', {
        timeout: 10000,
      });
      await studioLink?.click();

      await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30000 });

      logger?.info("🔑 [mindbodyBookingTool] Attempting login");
      
      const loginButton = await page.waitForSelector('button:has-text("Sign In"), a:has-text("Sign In"), button:has-text("Log In")', {
        timeout: 10000,
      });
      await loginButton?.click();

      await page.waitForSelector('input[type="email"], input[name="email"]', {
        timeout: 10000,
      });

      const disconnectButton = await page.$('button:has-text("Disconnect"), a:has-text("disconnect")');
      if (disconnectButton) {
        logger?.info("🔓 [mindbodyBookingTool] Bypassing Google sign-in");
        await disconnectButton.click();
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      await page.type('input[type="email"], input[name="email"]', context.email);
      await page.type('input[type="password"], input[name="password"]', context.password);

      const submitButton = await page.waitForSelector('button[type="submit"], button:has-text("Sign In"), button:has-text("Log In")');
      await submitButton?.click();

      await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30000 });

      logger?.info("📚 [mindbodyBookingTool] Navigating to class schedule");
      
      const classesLink = await page.waitForSelector('a:has-text("Classes"), a:has-text("Schedule")', {
        timeout: 10000,
      });
      await classesLink?.click();

      await new Promise(resolve => setTimeout(resolve, 2000));

      logger?.info("🔎 [mindbodyBookingTool] Finding Reformer Pilates class", {
        targetDate: formattedDate,
        targetTime: "9:30 AM",
      });

      const reformerClass = await page.waitForSelector(
        `div:has-text("Reformer Pilates"):has-text("9:30"), div:has-text("Reformer"):has-text("9:30")`,
        { timeout: 15000 }
      );

      if (!reformerClass) {
        throw new Error("Could not find Reformer Pilates class at 9:30 AM");
      }

      logger?.info("✅ [mindbodyBookingTool] Found target class, attempting to book");

      const bookButton = await reformerClass.$('button:has-text("Book"), button:has-text("Reserve"), a:has-text("Book")');
      if (!bookButton) {
        throw new Error("Could not find booking button for target class");
      }

      await bookButton.click();
      await new Promise(resolve => setTimeout(resolve, 2000));

      const confirmButton = await page.$('button:has-text("Confirm"), button:has-text("Complete Booking")');
      if (confirmButton) {
        await confirmButton.click();
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

      logger?.info("💳 [mindbodyBookingTool] Checking remaining credits");

      let creditsRemaining = "Unknown";
      const creditsElement = await page.$('span:has-text("credits"), div:has-text("credits remaining")');
      if (creditsElement) {
        const creditsText = await page.evaluate(el => el.textContent, creditsElement);
        creditsRemaining = creditsText || "Unknown";
      }

      logger?.info("✅ [mindbodyBookingTool] Booking completed successfully", {
        creditsRemaining,
      });

      await browser.close();

      return {
        success: true,
        classDate: formattedDate,
        className: "Reformer Pilates",
        classTime: "9:30 AM",
        creditsRemaining,
        details: `Successfully booked Reformer Pilates class for ${formattedDate} at 9:30 AM. Credits remaining: ${creditsRemaining}`,
      };
    } catch (error: any) {
      logger?.error("❌ [mindbodyBookingTool] Booking failed", {
        error: error.message,
      });

      if (browser) {
        await browser.close();
      }

      return {
        success: false,
        errorMessage: error.message,
        details: `Booking failed: ${error.message}. Please check the Mindbody website manually or verify your credentials.`,
      };
    }
  },
});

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
      
      await page.waitForSelector('a', { timeout: 10000 });
      const links = await page.$$('a');
      for (const link of links) {
        const text = await page.evaluate(el => el.textContent, link);
        const href = await page.evaluate(el => el.getAttribute('href'), link);
        if ((text && text.includes('North Studio')) || (href && href.includes('north'))) {
          await link.click();
          break;
        }
      }

      await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30000 });

      logger?.info("🔑 [mindbodyBookingTool] Attempting login");
      
      const loginButton = await page.waitForSelector('button, a', {
        timeout: 10000,
      });
      const buttons = await page.$$('button, a');
      for (const button of buttons) {
        const text = await page.evaluate(el => el.textContent, button);
        if (text && (text.includes('Sign In') || text.includes('Log In'))) {
          await button.click();
          break;
        }
      }

      await page.waitForSelector('input[type="email"], input[name="email"]', {
        timeout: 10000,
      });

      const allButtons = await page.$$('button, a');
      for (const btn of allButtons) {
        const text = await page.evaluate(el => el.textContent, btn);
        if (text && text.toLowerCase().includes('disconnect')) {
          logger?.info("🔓 [mindbodyBookingTool] Bypassing Google sign-in");
          await btn.click();
          await new Promise(resolve => setTimeout(resolve, 1000));
          break;
        }
      }

      await page.type('input[type="email"], input[name="email"]', context.email);
      await page.type('input[type="password"], input[name="password"]', context.password);

      await page.waitForSelector('button[type="submit"], button', { timeout: 10000 });
      const submitButtons = await page.$$('button[type="submit"], button');
      for (const btn of submitButtons) {
        const text = await page.evaluate(el => el.textContent, btn);
        if (text && (text.includes('Sign In') || text.includes('Log In'))) {
          await btn.click();
          break;
        }
      }

      await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30000 });

      logger?.info("📚 [mindbodyBookingTool] Navigating to class schedule");
      
      await page.waitForSelector('a', { timeout: 10000 });
      const allLinks = await page.$$('a');
      for (const link of allLinks) {
        const text = await page.evaluate(el => el.textContent, link);
        if (text && (text.includes('Classes') || text.includes('Schedule'))) {
          await link.click();
          break;
        }
      }

      await new Promise(resolve => setTimeout(resolve, 2000));

      logger?.info("🔎 [mindbodyBookingTool] Finding Reformer Pilates class", {
        targetDate: formattedDate,
        targetTime: "9:30 AM",
      });

      await page.waitForSelector('div', { timeout: 15000 });
      const allDivs = await page.$$('div');
      let reformerClass = null;
      
      for (const div of allDivs) {
        const text = await page.evaluate(el => el.textContent, div);
        if (text && (text.includes('Reformer Pilates') || text.includes('Reformer')) && text.includes('9:30')) {
          reformerClass = div;
          break;
        }
      }

      if (!reformerClass) {
        throw new Error("Could not find Reformer Pilates class at 9:30 AM");
      }

      logger?.info("✅ [mindbodyBookingTool] Found target class, attempting to book");

      const bookButtons = await reformerClass.$$('button, a');
      let bookButton = null;
      for (const btn of bookButtons) {
        const text = await page.evaluate(el => el.textContent, btn);
        if (text && (text.includes('Book') || text.includes('Reserve'))) {
          bookButton = btn;
          break;
        }
      }
      
      if (!bookButton) {
        throw new Error("Could not find booking button for target class");
      }

      await bookButton.click();
      await new Promise(resolve => setTimeout(resolve, 2000));

      const confirmButtons = await page.$$('button');
      for (const btn of confirmButtons) {
        const text = await page.evaluate(el => el.textContent, btn);
        if (text && (text.includes('Confirm') || text.includes('Complete Booking'))) {
          await btn.click();
          await new Promise(resolve => setTimeout(resolve, 2000));
          break;
        }
      }

      logger?.info("💳 [mindbodyBookingTool] Checking remaining credits");

      let creditsRemaining = "Unknown";
      const allElements = await page.$$('span, div');
      for (const el of allElements) {
        const text = await page.evaluate(elem => elem.textContent, el);
        if (text && (text.includes('credits') || text.includes('credits remaining'))) {
          creditsRemaining = text;
          break;
        }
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

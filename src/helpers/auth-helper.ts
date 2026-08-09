import puppeteer, { Page, Frame } from "puppeteer"
import * as dotenv from "dotenv"
import fs from "fs/promises"
import path from "path"
import readline from "readline"

dotenv.config()

const COOKIE_PATH = path.join(process.cwd(), "espn-cookies.json")

export async function getStoredCookies() {
  try {
    const content = await fs.readFile(COOKIE_PATH, "utf-8")
    return JSON.parse(content) as { espn_s2: string; swid: string }
  } catch {
    return null
  }
}

export async function getValidCookies(forceRefresh = false) {
  if (!forceRefresh) {
    const stored = await getStoredCookies()
    if (stored) {
      return stored
    }
  }
  console.log(
    "No stored cookies found or refresh forced. Initializing headless authentication..."
  )
  return await getEspnCookies()
}

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })
  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close()
      resolve(ans)
    })
  )
}

function getLoginFrame(page: Page) {
  const frames = page.frames()
  return frames.find(
    (f: Frame) =>
      f !== page.mainFrame() &&
      (f.url().includes("disney") ||
        f.url().includes("login") ||
        f.name() === "disneyid-iframe")
  )
}

export async function getEspnCookies() {
  const browser = await puppeteer.launch({ headless: true })
  const page = await browser.newPage()

  await page.goto("https://www.espn.com/login", { waitUntil: "networkidle0" })
  await new Promise((r) => setTimeout(r, 2000))

  const frame = getLoginFrame(page)

  if (frame) {
    console.log("Login frame found, typing credentials...")
    await frame.waitForSelector('input[type="email"], input[type="text"]', {
      timeout: 15000,
    })
    const emailSelector = (await frame.$('input[type="email"]'))
      ? 'input[type="email"]'
      : 'input[type="text"]'

    await frame.type(emailSelector, process.env.ESPN_USERNAME || "")
    await frame.type('input[type="password"]', process.env.ESPN_PASSWORD || "")
    await frame.click('button[type="submit"]')

    console.log("Submitted credentials. Waiting for page to respond...")
    await new Promise((r) => setTimeout(r, 6000))

    const currentUrl = page.url()
    console.log("Current Page URL:", currentUrl)

    // If we are no longer on the login page, we logged in successfully!
    if (!currentUrl.includes("/login")) {
      console.log(
        "Successfully navigated away from login page! Syncing cookies with fantasy.espn.com..."
      )
      await page.goto("https://fantasy.espn.com/", {
        waitUntil: "networkidle2",
      })
      await new Promise((r) => setTimeout(r, 3000))

      const finalCookies = await page.cookies()
      const sync_espn_s2 = finalCookies.find(
        (c) => c.name.toLowerCase() === "espn_s2"
      )?.value
      const sync_swid = finalCookies.find(
        (c) => c.name.toLowerCase() === "swid"
      )?.value

      if (sync_espn_s2 && sync_swid) {
        console.log("Cookies synced successfully from fantasy.espn.com!")
      } else {
        console.log(
          "Failed to sync cookies from fantasy.espn.com. Found cookies:",
          finalCookies.map((c) => c.name).join(", ")
        )
        await page.screenshot({ path: "debug-login-failed.png" })
        throw new Error(
          "Successfully logged in but could not find espn_s2 or swid cookies on fantasy.espn.com."
        )
      }
    } else {
      // We are still on the login page, so we need to check for OTP
      const activeFrame = getLoginFrame(page)

      if (!activeFrame) {
        console.log(
          "Still on login page, but login frame disappeared. Saving debug screenshot..."
        )
        await page.screenshot({ path: "debug-login-failed.png" })
        throw new Error("Login frame detached and cookies were not found.")
      }

      // Check if we are prompted for a code (more specific selectors to avoid matching regular inputs)
      const isOtpScreen = await activeFrame.evaluate(() => {
        const hasCodeInput = !!document.querySelector(
          'input[name="code"], input[autocomplete="one-time-code"]'
        )
        const text = document.body.innerText.toLowerCase()
        const hasOtpText =
          text.includes("passcode") ||
          text.includes("verification code") ||
          text.includes("one-time")

        return (
          hasCodeInput ||
          (hasOtpText &&
            !!document.querySelector('input[type="text"], input[type="tel"]'))
        )
      })

      if (isOtpScreen) {
        console.log("Saving OTP screen screenshot to debug-otp.png...")
        await page.screenshot({ path: "debug-otp.png" })

        console.log("\n==========================================")
        console.log("ONE-TIME PASSCODE DETECTED!")
        console.log("Please check your email for the ESPN verification code.")
        console.log("==========================================\n")

        const code = await askQuestion("Enter the passcode: ")
        console.log(`Submitting passcode: ${code}...`)

        // Re-fetch active frame again just in case typing took too long and it reloaded
        const codeFrame = getLoginFrame(page) || activeFrame
        const codeSelector =
          'input[name="code"], input[autocomplete="one-time-code"], input[type="tel"], input[type="text"]'
        await codeFrame.waitForSelector(codeSelector)
        await codeFrame.type(codeSelector, code)

        const submitButtonSelector =
          'button[type="submit"], button.btn-submit, button.submit'
        await codeFrame.click(submitButtonSelector)

        console.log(
          "Submitting passcode, waiting for navigation and session to resolve..."
        )
        // Wait for navigation up to 15 seconds, but catch timeout so script doesn't crash
        await page
          .waitForNavigation({ waitUntil: "networkidle2", timeout: 15000 })
          .catch(() => null)
        await new Promise((r) => setTimeout(r, 3000))

        console.log("Navigating to fantasy.espn.com to sync cookies...")
        await page.goto("https://fantasy.espn.com/", {
          waitUntil: "networkidle2",
        })
        await new Promise((r) => setTimeout(r, 3000))
      } else {
        console.log("No OTP screen detected. Current frame text:")
        const frameText = await activeFrame.evaluate(
          () => document.body.innerText
        )
        console.log(frameText.substring(0, 300) + "...")
        await page.screenshot({ path: "debug-login-failed.png" })
      }
    }
  } else {
    console.log("No nested login frame found")
  }

  console.log("Final URL:", page.url())
  const cookies = await page.cookies()
  console.log("Found cookies:", cookies.map((c) => c.name).join(", "))

  const espn_s2 = cookies.find((c) => c.name.toLowerCase() === "espn_s2")?.value
  const swid = cookies.find((c) => c.name.toLowerCase() === "swid")?.value

  if (!espn_s2 || !swid) {
    console.log("Failed to find espn_s2 or swid. Saving debug screenshot...")
    await page.screenshot({ path: "debug-login-failed.png" })
  }

  await browser.close()

  if (espn_s2 && swid) {
    await fs.writeFile(COOKIE_PATH, JSON.stringify({ espn_s2, swid }))
    return { espn_s2, swid }
  }

  throw new Error("Failed to retrieve cookies")
}

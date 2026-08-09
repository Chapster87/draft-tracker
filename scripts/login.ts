import { getEspnCookies } from "../src/helpers/auth-helper"

async function runLogin() {
  console.log("\n==========================================")
  console.log("🏈 ESPN HEADLESS LOGIN ACTIVE")
  console.log("==========================================\n")
  try {
    console.log("Starting secure browser connection...")
    const cookies = await getEspnCookies()
    console.log("\n==========================================")
    console.log("✅ LOGIN SUCCESSFUL!")
    console.log("Tokens cached successfully to: espn-cookies.json")
    console.log("SWID:", cookies.swid)
    console.log("You are now fully connected to ESPN!")
    console.log("==========================================\n")
  } catch (error: any) {
    console.error("\n❌ LOGIN FAILED:", error.message || error)
    console.log(
      "Please double-check your credentials in your .env file and try again.\n"
    )
  }
}

runLogin()

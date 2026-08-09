import { getEspnCookies } from "./src/helpers/auth-helper"

async function main() {
  try {
    const cookies = await getEspnCookies()
    console.log("Cookies retrieved successfully:", cookies)
  } catch (error) {
    console.error("Error retrieving cookies:", error)
  }
}

main()
